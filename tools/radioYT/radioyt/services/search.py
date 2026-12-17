"""Búsqueda de YouTube usando yt-dlp, sin API key."""

from __future__ import annotations

import logging
import re
from collections.abc import Mapping
from typing import Any

import yt_dlp

from radioyt.models import Track
from radioyt.services.errors import SearchError

logger = logging.getLogger(__name__)

_ANSI_RE = re.compile(r"\x1b\[[0-9;]*m")


def clean_ytdlp_error(error: BaseException | str) -> str:
    """Convierte los errores de yt-dlp en un mensaje breve para la interfaz."""
    message = _ANSI_RE.sub("", str(error)).strip()
    for prefix in ("ERROR:", "Error:"):
        if message.startswith(prefix):
            message = message[len(prefix) :].strip()
    return message or "YouTube no respondió."


def parse_track(entry: Mapping[str, Any]) -> Track | None:
    """Convierte una entrada de yt-dlp en un ``Track``."""
    video_id = entry.get("id") or entry.get("video_id")
    if not video_id:
        return None
    video_id = str(video_id)

    title = str(entry.get("title") or "(sin título)").strip()
    channel = str(
        entry.get("channel") or entry.get("uploader") or entry.get("creator") or ""
    ).strip()

    duration: int | None
    raw_duration = entry.get("duration")
    try:
        duration = None if raw_duration is None else int(float(raw_duration))
    except (TypeError, ValueError):
        duration = None

    webpage_url = str(entry.get("webpage_url") or entry.get("original_url") or "")

    thumbnail = entry.get("thumbnail")
    if not thumbnail:
        thumbnails = entry.get("thumbnails") or []
        if isinstance(thumbnails, list) and thumbnails:
            last = thumbnails[-1]
            if isinstance(last, Mapping):
                thumbnail = last.get("url")

    return Track(
        video_id=video_id,
        title=title,
        channel=channel,
        duration=duration,
        webpage_url=webpage_url or f"https://www.youtube.com/watch?v={video_id}",
        thumbnail=str(thumbnail) if thumbnail else None,
    )


class SearchService:
    """Busca videos y devuelve solo metadatos (no descarga nada)."""

    def __init__(self, default_limit: int = 20) -> None:
        self.default_limit = max(1, min(50, default_limit))

    def _options(self) -> dict[str, Any]:
        return {
            "quiet": True,
            "no_warnings": True,
            "extract_flat": "in_playlist",
            "skip_download": True,
            "noplaylist": True,
            "socket_timeout": 20,
        }

    def search(self, query: str, limit: int | None = None) -> list[Track]:
        text = query.strip()
        if not text:
            return []

        count = limit or self.default_limit
        count = max(1, min(50, count))
        search_term = f"ytsearch{count}:{text}"

        try:
            with yt_dlp.YoutubeDL(self._options()) as ydl:
                info = ydl.extract_info(search_term, download=False)
        except yt_dlp.utils.DownloadError as exc:
            raise SearchError(clean_ytdlp_error(exc)) from exc
        except Exception as exc:  # pragma: no cover - salvaguarda
            logger.exception("Error inesperado durante la búsqueda")
            raise SearchError(f"Error inesperado al buscar: {exc}") from exc

        if not info:
            return []

        entries = info.get("entries") or []
        tracks: list[Track] = []
        for entry in entries:
            if not isinstance(entry, Mapping):
                continue
            track = parse_track(entry)
            if track is not None:
                tracks.append(track)
        return tracks
