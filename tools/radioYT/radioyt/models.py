"""Modelos de datos compartidos por la aplicación."""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Track:
    """Un video de YouTube, reducido a lo necesario para reproducir su audio."""

    video_id: str
    title: str
    channel: str = ""
    duration: int | None = None
    webpage_url: str = ""
    thumbnail: str | None = None

    @property
    def url(self) -> str:
        if self.webpage_url:
            return self.webpage_url
        return f"https://www.youtube.com/watch?v={self.video_id}"


class PlayQueue:
    """Cola de reproducción basada en la lista de resultados.

    Mantiene el índice actual y centraliza la lógica de avance, incluido el
    modo de repetición, para que sea fácil de probar sin la interfaz.
    """

    def __init__(self, tracks: Iterable[Track] = ()) -> None:
        self._tracks: list[Track] = list(tracks)
        self._index: int | None = 0 if self._tracks else None

    def __len__(self) -> int:
        return len(self._tracks)

    @property
    def tracks(self) -> list[Track]:
        return self._tracks

    @property
    def index(self) -> int | None:
        return self._index

    @property
    def current(self) -> Track | None:
        if self._index is None:
            return None
        if 0 <= self._index < len(self._tracks):
            return self._tracks[self._index]
        return None

    def replace(self, tracks: Iterable[Track], keep_id: str | None = None) -> None:
        """Sustituye la lista conservando la pista actual si sigue presente."""
        self._tracks = list(tracks)

        if not self._tracks:
            self._index = None
            return

        if keep_id is not None:
            for index, track in enumerate(self._tracks):
                if track.video_id == keep_id:
                    self._index = index
                    return
            # La pista actual ya no está en los resultados nuevos.
            self._index = None
            return

        self._index = 0

    def select(self, index: int) -> Track | None:
        if 0 <= index < len(self._tracks):
            self._index = index
            return self._tracks[index]
        return None

    def select_id(self, video_id: str) -> Track | None:
        for index, track in enumerate(self._tracks):
            if track.video_id == video_id:
                self._index = index
                return track
        return None

    def next(self, wrap: bool = True) -> Track | None:
        if not self._tracks:
            return None

        if self._index is None:
            self._index = 0
            return self._tracks[0]

        candidate = self._index + 1
        if candidate >= len(self._tracks):
            if not wrap:
                return None
            candidate = 0

        self._index = candidate
        return self._tracks[candidate]

    def previous(self, wrap: bool = True) -> Track | None:
        if not self._tracks:
            return None

        if self._index is None:
            self._index = len(self._tracks) - 1
            return self._tracks[self._index]

        candidate = self._index - 1
        if candidate < 0:
            if not wrap:
                return None
            candidate = len(self._tracks) - 1

        self._index = candidate
        return self._tracks[candidate]

    def advance_after_end(self, repeat: str) -> Track | None:
        """Devuelve la pista que debe sonar al terminar la actual.

        ``None`` significa que la reproducción debe detenerse.
        """
        if not self._tracks:
            return None

        if repeat == "one":
            return self.current

        if repeat == "all":
            return self.next(wrap=True)

        # repeat == "off"
        if self._index is None:
            return None
        if self._index + 1 >= len(self._tracks):
            return None
        self._index += 1
        return self._tracks[self._index]
