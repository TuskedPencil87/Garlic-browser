"""Barra inferior con la pista actual y el progreso."""

from __future__ import annotations

from typing import Any

from rich.text import Text
from textual.widgets import Static

from radioyt.utils import format_duration

_UNSET: Any = object()

_STATE_ICONS = {
    "playing": "▶",
    "paused": "❚❚",
    "opening": "…",
    "buffering": "…",
    "ended": "■",
    "stopped": "■",
    "error": "✖",
}

_STATE_STYLES = {
    "playing": "bold green",
    "paused": "bold yellow",
    "opening": "bold cyan",
    "buffering": "bold cyan",
    "ended": "dim",
    "stopped": "dim",
    "error": "bold red",
}

_REPEAT_LABELS = {"off": "off", "one": "una", "all": "todas"}
_BAR_WIDTH = 28
_VOLUME_BAR_WIDTH = 12


class PlayerBar(Static):
    """Muestra título, tiempo, barra de progreso, volumen y cola."""

    def __init__(self, **kwargs: Any) -> None:
        super().__init__(**kwargs)
        self._title = "Sin reproducción"
        self._state = "stopped"
        self._position_ms = 0
        self._duration_ms = 0
        self._volume = 80
        self._index: int | None = None
        self._total = 0
        self._repeat = "off"

    def update_status(
        self,
        *,
        title: Any = _UNSET,
        state: Any = _UNSET,
        position_ms: Any = _UNSET,
        duration_ms: Any = _UNSET,
        volume: Any = _UNSET,
        index: Any = _UNSET,
        total: Any = _UNSET,
        repeat: Any = _UNSET,
    ) -> None:
        if title is not _UNSET:
            self._title = title or "Sin reproducción"
        if state is not _UNSET:
            self._state = state
        if position_ms is not _UNSET:
            self._position_ms = max(0, int(position_ms))
        if duration_ms is not _UNSET:
            self._duration_ms = max(0, int(duration_ms))
        if volume is not _UNSET:
            self._volume = max(0, min(100, int(volume)))
        if index is not _UNSET:
            self._index = index
        if total is not _UNSET:
            self._total = max(0, int(total))
        if repeat is not _UNSET:
            self._repeat = repeat
        self.refresh()

    def _progress_text(self) -> Text:
        duration = self._duration_ms
        position = min(self._position_ms, duration) if duration > 0 else self._position_ms
        ratio = (position / duration) if duration > 0 else 0.0
        filled = round(ratio * _BAR_WIDTH)
        filled = max(0, min(_BAR_WIDTH, filled))

        line = Text()
        line.append(format_duration(position / 1000), style="dim")
        line.append(" ")
        if duration > 0:
            line.append("━" * filled, style="bold cyan")
            line.append("─" * (_BAR_WIDTH - filled), style="dim")
        else:
            line.append("─" * _BAR_WIDTH, style="dim")
        line.append(" ")
        line.append(format_duration(duration / 1000 if duration > 0 else None), style="dim")
        return line

    def _volume_text(self) -> Text:
        volume = max(0, min(100, self._volume))
        filled = round((volume / 100) * _VOLUME_BAR_WIDTH)
        filled = max(0, min(_VOLUME_BAR_WIDTH, filled))
        percent = f"{volume:>3}%"

        if volume == 0:
            icon = "🔇"
            style = "dim"
        elif volume < 35:
            icon = "🔈"
            style = "bold"
        elif volume < 70:
            icon = "🔉"
            style = "bold"
        else:
            icon = "🔊"
            style = "bold green"

        line = Text()
        line.append(f"{icon} vol ", style="dim")
        line.append(percent, style="bold")
        line.append(" ")
        line.append("█" * filled, style=style)
        line.append("░" * (_VOLUME_BAR_WIDTH - filled), style="dim")
        return line

    def _meta_text(self) -> Text:
        if self._total:
            position = f"{self._index}/{self._total}" if self._index else f"—/{self._total}"
        else:
            position = "—"

        line = Text()
        line.append_text(self._volume_text())
        line.append("   cola ", style="dim")
        line.append(position, style="bold")
        line.append("   repetir ", style="dim")
        line.append(_REPEAT_LABELS.get(self._repeat, self._repeat), style="bold")

        if self._state == "buffering":
            line.append("   cargando…", style="cyan")
        elif self._state == "opening":
            line.append("   resolviendo…", style="cyan")
        return line

    def render(self) -> Text:
        icon = _STATE_ICONS.get(self._state, "■")
        style = _STATE_STYLES.get(self._state, "dim")

        width = self.size.width or 80
        max_title = max(20, width - 6)
        title = self._title
        if len(title) > max_title:
            title = title[: max_title - 1] + "…"

        first = Text()
        first.append(f"{icon} ", style=style)
        first.append(title, style="bold")

        combined = Text()
        combined.append_text(first)
        combined.append("\n")
        combined.append_text(self._progress_text())
        combined.append("\n")
        combined.append_text(self._meta_text())
        return combined
