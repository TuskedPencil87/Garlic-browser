"""Reproductor basado en libVLC.

El módulo no importa ``vlc`` al cargarse: así la aplicación puede arrancar,
buscar y mostrar un error accionable incluso si VLC no está instalado.
"""

from __future__ import annotations

import logging
import os
import sys
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from radioyt.services.errors import PlaybackError, VlcNotFoundError
from radioyt.utils import clamp_volume

logger = logging.getLogger(__name__)

VLC_INSTALL_HELP = (
    "VLC/libVLC no está disponible. "
    "En Windows instala VLC de 64 bits desde https://www.videolan.org/vlc/ "
    "(debe coincidir con la arquitectura de Python). "
    "En Linux instala libvlc, por ejemplo: sudo apt install vlc."
)

_DLL_HANDLES: list[Any] = []
_VLC_PREPARED = False


def _windows_vlc_candidates() -> list[Path]:
    candidates: list[Path] = []

    home = os.environ.get("VLC_HOME")
    if home:
        candidates.append(Path(home))

    for variable in ("ProgramFiles", "ProgramFiles(x86)"):
        base = os.environ.get(variable)
        if base:
            candidates.append(Path(base) / "VideoLAN" / "VLC")

    for entry in os.environ.get("PATH", "").split(os.pathsep):
        if entry:
            candidates.append(Path(entry))

    return candidates


def _prepare_windows_vlc() -> None:
    """Hace visible libvlc.dll para python-vlc en Windows."""
    global _VLC_PREPARED
    if _VLC_PREPARED or sys.platform != "win32":
        return
    _VLC_PREPARED = True

    for directory in _windows_vlc_candidates():
        dll = directory / "libvlc.dll"
        if not dll.is_file():
            continue

        try:
            _DLL_HANDLES.append(os.add_dll_directory(str(directory)))
        except OSError:
            logger.debug("No se pudo registrar %s como directorio DLL", directory, exc_info=True)

        os.environ.setdefault("PYTHON_VLC_LIB_PATH", str(dll))
        plugins = directory / "plugins"
        if plugins.is_dir():
            os.environ.setdefault("PYTHON_VLC_MODULE_PATH", str(plugins))

        current_path = os.environ.get("PATH", "")
        if str(directory) not in current_path.split(os.pathsep):
            os.environ["PATH"] = str(directory) + os.pathsep + current_path
        return


def _load_vlc() -> Any:
    _prepare_windows_vlc()
    try:
        import vlc  # type: ignore[import-not-found]
    except Exception as exc:  # ImportError o fallo al cargar la DLL
        raise VlcNotFoundError(VLC_INSTALL_HELP) from exc
    return vlc


_STATE_NAMES = {
    "NothingSpecial": "stopped",
    "Opening": "opening",
    "Buffering": "buffering",
    "Playing": "playing",
    "Paused": "paused",
    "Stopped": "stopped",
    "Ended": "ended",
    "Error": "error",
}


@dataclass(frozen=True, slots=True)
class PlaybackStatus:
    state: str
    position_ms: int
    duration_ms: int
    volume: int
    has_media: bool


class Player:
    """Envoltorio mínimo y seguro de ``vlc.MediaPlayer``."""

    def __init__(self, volume: int = 80, network_cache_ms: int = 1000) -> None:
        self._vlc: Any = None
        self._instance: Any = None
        self._player: Any = None
        self._lock = threading.RLock()
        self._volume = clamp_volume(volume)
        self._network_cache_ms = max(100, network_cache_ms)
        self._track = None
        self._fallback_duration_ms = 0
        self._last_state: Any = None
        self._ended = False
        self._error: str | None = None

    @property
    def track(self):
        return self._track

    @property
    def volume(self) -> int:
        return self._volume

    def ensure_loaded(self) -> None:
        if self._player is not None:
            return

        vlc = _load_vlc()
        arguments = [
            "--no-video",
            "--quiet",
            "--intf=dummy",
            "--no-video-title-show",
            f"--network-caching={self._network_cache_ms}",
        ]
        try:
            instance = vlc.Instance(*arguments)
            if instance is None:
                raise RuntimeError("libVLC devolvió una instancia nula")
            player = instance.media_player_new()
            if player is None:
                raise RuntimeError("libVLC no creó un reproductor")
        except Exception as exc:
            raise VlcNotFoundError(f"{VLC_INSTALL_HELP}\nDetalle: {exc}") from exc

        self._vlc = vlc
        self._instance = instance
        self._player = player
        player.audio_set_volume(self._volume)

    def _state_name(self, state: Any) -> str:
        if self._vlc is None:
            return "stopped"
        for attr, name in _STATE_NAMES.items():
            if getattr(self._vlc.State, attr, None) == state:
                return name
        return "unknown"

    def _start_media(self, track, media: Any, duration_ms: int) -> None:
        self.ensure_loaded()
        with self._lock:
            try:
                self._player.stop()
                self._track = track
                self._fallback_duration_ms = max(0, int(duration_ms))
                self._last_state = None
                self._ended = False
                self._error = None
                media.add_option(f":network-caching={self._network_cache_ms}")
                self._player.set_media(media)
                self._player.audio_set_volume(self._volume)
                self._player.play()
            except Exception as exc:
                raise PlaybackError(f"No se pudo iniciar la reproducción: {exc}") from exc

    def play(self, track, source) -> None:
        self.ensure_loaded()
        media = self._instance.media_new(source.url)
        if media is None:
            raise PlaybackError("VLC no pudo crear el medio a partir de la URL.")

        for key, value in source.headers.items():
            lowered = key.lower()
            if lowered == "user-agent":
                media.add_option(f":http-user-agent={value}")
            elif lowered in ("referer", "referrer"):
                media.add_option(f":http-referrer={value}")

        duration = source.duration or track.duration or 0
        self._start_media(track, media, int(duration) * 1000)

    def play_file(self, track, path: Path) -> None:
        self.ensure_loaded()
        media = self._instance.media_new_path(str(path))
        if media is None:
            raise PlaybackError("VLC no pudo abrir el archivo de audio.")
        duration = track.duration or 0
        self._start_media(track, media, int(duration) * 1000)

    def status(self) -> PlaybackStatus:
        with self._lock:
            if self._player is None:
                return PlaybackStatus(
                    state="stopped",
                    position_ms=0,
                    duration_ms=0,
                    volume=self._volume,
                    has_media=False,
                )

            try:
                state = self._player.get_state()
                position = self._player.get_time()
                duration = self._player.get_length()
            except Exception:
                logger.debug("No se pudo consultar el estado de VLC", exc_info=True)
                return PlaybackStatus(
                    state="error",
                    position_ms=0,
                    duration_ms=0,
                    volume=self._volume,
                    has_media=self._track is not None,
                )

            if state != self._last_state:
                if state == self._vlc.State.Ended:
                    self._ended = True
                elif state == self._vlc.State.Error:
                    self._error = "VLC no pudo reproducir el stream."
                self._last_state = state

            if duration is None or duration <= 0:
                duration = self._fallback_duration_ms
            if position is None or position < 0:
                position = 0

            return PlaybackStatus(
                state=self._state_name(state),
                position_ms=int(position),
                duration_ms=int(duration),
                volume=self._volume,
                has_media=self._track is not None,
            )

    def take_ended(self) -> bool:
        with self._lock:
            ended = self._ended
            self._ended = False
            return ended

    def take_error(self) -> str | None:
        with self._lock:
            error = self._error
            self._error = None
            return error

    def toggle_pause(self) -> str:
        with self._lock:
            if self._player is None:
                return "stopped"
            state = self._player.get_state()
            if state == self._vlc.State.Playing:
                self._player.pause()
                return "paused"
            if state == self._vlc.State.Paused:
                self._player.play()
                return "playing"
            if state in (self._vlc.State.Ended, self._vlc.State.Stopped):
                self._player.stop()
                self._player.play()
                self._last_state = None
                self._ended = False
                self._error = None
                return "playing"
            return self._state_name(state)

    def replay(self) -> None:
        with self._lock:
            if self._player is None:
                return
            self._player.stop()
            self._player.play()
            self._last_state = None
            self._ended = False
            self._error = None

    def seek_relative(self, seconds: int) -> None:
        with self._lock:
            if self._player is None:
                return
            position = self._player.get_time()
            length = self._player.get_length()
            if position is None or position < 0:
                position = 0
            target = max(0, int(position) + seconds * 1000)
            if length is not None and length > 0:
                target = min(int(length), target)
            self._player.set_time(target)

    def set_volume(self, value: int) -> int:
        self._volume = clamp_volume(value)
        with self._lock:
            if self._player is not None:
                self._player.audio_set_volume(self._volume)
        return self._volume

    def change_volume(self, delta: int) -> int:
        return self.set_volume(self._volume + delta)

    def stop(self) -> None:
        with self._lock:
            if self._player is not None:
                self._player.stop()
            self._last_state = None
            self._ended = False
            self._error = None

    def shutdown(self) -> None:
        with self._lock:
            if self._player is not None:
                try:
                    self._player.stop()
                    self._player.release()
                except Exception:
                    logger.debug("Error liberando el reproductor", exc_info=True)
                self._player = None
            if self._instance is not None:
                try:
                    self._instance.release()
                except Exception:
                    logger.debug("Error liberando la instancia de VLC", exc_info=True)
                self._instance = None
