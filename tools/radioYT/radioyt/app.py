"""Aplicación Textual de radioYT."""

from __future__ import annotations

import logging
from typing import ClassVar

from textual import work
from textual.app import App, ComposeResult
from textual.binding import Binding
from textual.containers import Horizontal
from textual.widgets import DataTable, Footer, Header, Input, Static

from radioyt.config import (
    REPEAT_MODES,
    Settings,
    audio_cache_dir,
    load_settings,
    save_settings,
)
from radioyt.models import PlayQueue, Track
from radioyt.services.errors import VlcNotFoundError
from radioyt.services.player import Player
from radioyt.services.resolve import Resolver
from radioyt.services.search import SearchService
from radioyt.ui.player_bar import PlayerBar
from radioyt.utils import format_duration

logger = logging.getLogger(__name__)

_REPEAT_STATUS = {"off": "desactivada", "one": "una canción", "all": "toda la lista"}


class RadioYTApp(App[None]):
    """Busca videos de YouTube y reproduce únicamente su audio."""

    TITLE = "radioYT"
    SUB_TITLE = "solo audio de YouTube"
    CSS_PATH = "ui/app.tcss"

    BINDINGS: ClassVar[list[Binding]] = [
        Binding("slash", "focus_search", "Buscar"),
        Binding("space", "toggle_pause", "Pausa"),
        Binding("left", "seek_back", "−10s"),
        Binding("right", "seek_forward", "+10s"),
        Binding("n", "next_track", "Sig."),
        Binding("p", "previous_track", "Ant."),
        Binding("r", "cycle_repeat", "Repetir"),
        Binding("plus", "volume_up", "Vol +", show=False),
        Binding("minus", "volume_down", "Vol −", show=False),
        Binding("escape", "focus_results", "Lista", show=False),
        Binding("q", "quit_app", "Salir"),
    ]

    def __init__(self) -> None:
        super().__init__()
        self._settings = Settings()
        self._queue = PlayQueue()
        self._player = Player()
        self._search = SearchService()
        self._resolver = Resolver(audio_cache_dir())
        self._play_token = 0
        self._search_token = 0
        self._fallback_attempted = False
        self._starting = False

    def compose(self) -> ComposeResult:
        yield Header(show_clock=True)
        with Horizontal(id="search-row"):
            yield Input(
                placeholder="Busca en YouTube y pulsa Enter…",
                id="search-input",
            )
        yield Static("Listo. Escribe una búsqueda para empezar.", id="status")
        yield DataTable(id="results", cursor_type="row", zebra_stripes=True)
        yield PlayerBar(id="player")
        yield Footer()

    def on_mount(self) -> None:
        self._settings = load_settings()
        self._player = Player(
            volume=self._settings.volume,
            network_cache_ms=self._settings.network_cache_ms,
        )
        self._search = SearchService(default_limit=self._settings.search_limit)
        self._resolver = Resolver(
            audio_cache_dir(),
            network_cache_ms=self._settings.network_cache_ms,
        )

        self._results = self.query_one("#results", DataTable)
        self._status = self.query_one("#status", Static)
        self._input = self.query_one("#search-input", Input)
        self._bar = self.query_one("#player", PlayerBar)

        self._results.add_columns("#", "Título", "Canal", "Duración")
        self._input.value = self._settings.last_query
        self._input.focus()
        self._bar.update_status(volume=self._settings.volume, repeat=self._settings.repeat)

        self.set_interval(0.5, self._on_tick)
        self._resolver.purge_old_downloads()

        try:
            self._player.ensure_loaded()
            self._set_status("VLC listo. Escribe una búsqueda para empezar.")
        except VlcNotFoundError as exc:
            self._set_status("VLC no detectado: revisa el README para instalarlo.")
            self.notify(str(exc), title="VLC no disponible", severity="warning", timeout=15)

    def on_unmount(self) -> None:
        self._save_settings()
        try:
            self._player.shutdown()
        except Exception:
            logger.debug("Error cerrando el reproductor", exc_info=True)

    # ------------------------------------------------------------------ búsqueda

    def on_input_submitted(self, event: Input.Submitted) -> None:
        if event.input.id != "search-input":
            return
        self._start_search(event.value)

    def _start_search(self, query: str) -> None:
        text = query.strip()
        if not text:
            self._set_status("Escribe un término de búsqueda.")
            return

        self._settings.last_query = text
        self._search_token += 1
        token = self._search_token

        self._results.clear()
        self._bar.update_status(total=0, index=None)
        self._set_status(f"Buscando «{text}»…")
        self._search_worker(text, token)

    @work(thread=True, exclusive=True, group="search")
    def _search_worker(self, query: str, token: int) -> None:
        try:
            tracks = self._search.search(query)
        except Exception as exc:
            logger.exception("Falló la búsqueda de %r", query)
            if token == self._search_token:
                self.call_from_thread(self._on_search_failed, str(exc))
            return

        if token == self._search_token:
            self.call_from_thread(self._on_search_done, query, tracks)

    def _on_search_done(self, query: str, tracks: list[Track]) -> None:
        current_id = self._player.track.video_id if self._player.track else None
        self._queue.replace(tracks, keep_id=current_id)

        self._results.clear()
        for position, track in enumerate(tracks, start=1):
            self._results.add_row(
                str(position),
                track.title,
                track.channel or "—",
                format_duration(track.duration),
            )

        index = self._queue.index
        self._bar.update_status(
            index=index + 1 if index is not None else None,
            total=len(tracks),
        )

        if tracks:
            self._results.focus()
            self._results.move_cursor(row=0)
            self._set_status(
                f"{len(tracks)} resultados para «{query}». "
                "Enter para escuchar, / para otra búsqueda."
            )
        else:
            self._set_status(f"Sin resultados para «{query}».")

    def _on_search_failed(self, message: str) -> None:
        self._set_status(f"Error de búsqueda: {message}")
        self.notify(message, title="Error al buscar", severity="error", timeout=10)

    # -------------------------------------------------------------- reproducción

    def on_data_table_row_selected(self, event: DataTable.RowSelected) -> None:
        if event.data_table.id != "results":
            return
        self._request_play(self._results.cursor_row)

    def _request_play(self, index: int) -> None:
        track = self._queue.select(index)
        if track is None:
            return
        self._start_track(track, index)

    def _start_track(self, track: Track, index: int | None) -> None:
        try:
            self._player.ensure_loaded()
        except VlcNotFoundError as exc:
            self._starting = False
            self._set_status("VLC no detectado: no se puede reproducir audio.")
            self.notify(str(exc), title="VLC no disponible", severity="error", timeout=15)
            return

        self._play_token += 1
        token = self._play_token
        self._fallback_attempted = False
        self._starting = True

        self._player.stop()
        self._bar.update_status(
            title=track.title,
            state="opening",
            position_ms=0,
            duration_ms=(track.duration or 0) * 1000,
            index=index + 1 if index is not None else None,
            total=len(self._queue),
        )
        if index is not None and 0 <= index < self._results.row_count:
            self._results.move_cursor(row=index)
        self._set_status(f"Resolviendo audio: {track.title}")
        self._play_worker(track, token)

    @work(thread=True, exclusive=True, group="play")
    def _play_worker(self, track: Track, token: int) -> None:
        try:
            source = self._resolver.resolve(track)
        except Exception as exc:
            logger.exception("No se pudo resolver %s", track.video_id)
            if token == self._play_token:
                self.call_from_thread(self._on_play_failed, track, str(exc))
            return

        if token != self._play_token:
            return

        try:
            self._player.play(track, source)
        except Exception as exc:
            logger.exception("No se pudo iniciar la reproducción de %s", track.video_id)
            if token == self._play_token:
                self.call_from_thread(self._on_play_failed, track, str(exc))
            return

        if token == self._play_token:
            self.call_from_thread(self._on_track_started, track)

    def _on_track_started(self, track: Track) -> None:
        self._starting = False
        self._bar.update_status(
            title=track.title,
            state="playing",
            position_ms=0,
            duration_ms=(track.duration or 0) * 1000,
        )
        self._set_status(f"▶ Reproduciendo: {track.title}")

    def _on_play_failed(self, track: Track, message: str) -> None:
        self._starting = False
        self._player.stop()
        self._bar.update_status(state="stopped", position_ms=0)
        self._set_status(f"No se pudo reproducir «{track.title}»: {message}")
        self.notify(message, title="Error de reproducción", severity="error", timeout=10)

    def _on_tick(self) -> None:
        if self._player is None:
            return

        status = self._player.status()
        if not self._starting:
            self._bar.update_status(
                state=status.state,
                position_ms=status.position_ms,
                duration_ms=status.duration_ms,
                volume=status.volume,
            )

        if self._player.take_ended():
            self._handle_track_end()

        error = self._player.take_error()
        if error:
            self._handle_playback_error(error)

    def _handle_track_end(self) -> None:
        track = self._queue.current
        if track is None:
            return

        if self._settings.repeat == "one":
            self._player.replay()
            self._bar.update_status(state="playing", position_ms=0)
            self._set_status(f"↻ Repitiendo: {track.title}")
            return

        next_track = self._queue.advance_after_end(self._settings.repeat)
        if next_track is None:
            self._starting = False
            self._player.stop()
            self._bar.update_status(state="stopped", position_ms=0)
            self._set_status("Fin de la lista. Pulsa n para volver a empezar.")
            return

        index = self._queue.index
        self._start_track(next_track, index)

    def _handle_playback_error(self, message: str) -> None:
        track = self._queue.current
        if track is None:
            return

        if self._fallback_attempted:
            self._starting = False
            self._player.stop()
            self._bar.update_status(state="stopped", position_ms=0)
            self._set_status(f"No se pudo reproducir: {message}")
            self.notify(message, title="Error de reproducción", severity="error", timeout=10)
            return

        self._fallback_attempted = True
        self._starting = True
        token = self._play_token
        self._bar.update_status(state="buffering", position_ms=0)
        self._set_status("El stream directo falló; preparando audio de respaldo…")
        self._fallback_worker(track, token)

    @work(thread=True, exclusive=True, group="fallback")
    def _fallback_worker(self, track: Track, token: int) -> None:
        def progress(fraction: float) -> None:
            if token != self._play_token:
                return
            self.call_from_thread(
                self._set_status,
                f"Descargando audio de respaldo… {int(fraction * 100)}%",
            )

        try:
            path = self._resolver.download_audio(track, progress=progress)
            if token != self._play_token:
                return
            self._player.play_file(track, path)
        except Exception as exc:
            logger.exception("Falló el respaldo descargado de %s", track.video_id)
            if token == self._play_token:
                self.call_from_thread(self._on_fallback_failed, str(exc))
            return

        if token == self._play_token:
            self.call_from_thread(self._on_fallback_started, track)

    def _on_fallback_started(self, track: Track) -> None:
        self._starting = False
        self._bar.update_status(
            title=track.title,
            state="playing",
            position_ms=0,
            duration_ms=(track.duration or 0) * 1000,
        )
        self._set_status(f"▶ Reproduciendo (respaldo local): {track.title}")

    def _on_fallback_failed(self, message: str) -> None:
        self._starting = False
        self._player.stop()
        self._bar.update_status(state="stopped", position_ms=0)
        self._set_status(f"No se pudo reproducir: {message}")
        self.notify(message, title="Error de reproducción", severity="error", timeout=10)

    # ------------------------------------------------------------------- acciones

    def action_focus_search(self) -> None:
        self._input.focus()
        self._input.cursor_position = len(self._input.value)

    def action_focus_results(self) -> None:
        self._results.focus()

    def action_toggle_pause(self) -> None:
        if isinstance(self.focused, Input):
            return
        if self._starting:
            self._set_status("Cargando audio…")
            return
        if self._player.track is None:
            self._set_status("Nada en reproducción.")
            return
        state = self._player.toggle_pause()
        self._bar.update_status(state=state)

    def action_seek_back(self) -> None:
        if not isinstance(self.focused, Input):
            self._player.seek_relative(-10)

    def action_seek_forward(self) -> None:
        if not isinstance(self.focused, Input):
            self._player.seek_relative(10)

    def action_next_track(self) -> None:
        track = self._queue.next(wrap=True)
        if track is None:
            self._set_status("No hay resultados. Busca algo primero.")
            return
        self._start_track(track, self._queue.index)

    def action_previous_track(self) -> None:
        track = self._queue.previous(wrap=True)
        if track is None:
            self._set_status("No hay resultados. Busca algo primero.")
            return
        self._start_track(track, self._queue.index)

    def action_volume_up(self) -> None:
        volume = self._player.change_volume(5)
        self._settings.volume = volume
        self._bar.update_status(volume=volume)
        self._set_status(f"Volumen: {volume}%")

    def action_volume_down(self) -> None:
        volume = self._player.change_volume(-5)
        self._settings.volume = volume
        self._bar.update_status(volume=volume)
        self._set_status(f"Volumen: {volume}%")

    def action_cycle_repeat(self) -> None:
        current = self._settings.repeat
        index = REPEAT_MODES.index(current) if current in REPEAT_MODES else 0
        repeat = REPEAT_MODES[(index + 1) % len(REPEAT_MODES)]
        self._settings.repeat = repeat
        self._bar.update_status(repeat=repeat)
        self._set_status(f"Repetición: {_REPEAT_STATUS[repeat]}")

    def action_quit_app(self) -> None:
        self._save_settings()
        self._player.shutdown()
        self.exit()

    # -------------------------------------------------------------------- helpers

    def _set_status(self, message: str) -> None:
        self._status.update(message)

    def _save_settings(self) -> None:
        save_settings(self._settings)
