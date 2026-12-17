"""Resolución de la URL de audio de YouTube y descarga de respaldo."""

from __future__ import annotations

import logging
import threading
import time
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yt_dlp

from radioyt.models import Track
from radioyt.services.errors import ResolveError
from radioyt.services.search import clean_ytdlp_error

DEFAULT_TTL_SECONDS = 45 * 60
logger = logging.getLogger(__name__)
_AUDIO_SUFFIXES = {".m4a", ".webm", ".opus", ".mp3", ".ogg", ".oga", ".aac", ".wav", ".flac"}


@dataclass(frozen=True, slots=True)
class AudioSource:
    url: str
    headers: dict[str, str] = field(default_factory=dict)
    ext: str = "webm"
    expires_at: float = 0.0
    duration: int | None = None


def _first_entry(info: Mapping[str, Any]) -> Mapping[str, Any]:
    entries = info.get("entries")
    if entries:
        for entry in entries:
            if isinstance(entry, Mapping):
                return entry
    return info


def _pick_format(info: Mapping[str, Any]) -> Mapping[str, Any] | None:
    if info.get("url"):
        return info

    formats = [
        fmt for fmt in (info.get("formats") or []) if isinstance(fmt, Mapping) and fmt.get("url")
    ]
    if not formats:
        return None

    audio_only = [
        fmt
        for fmt in formats
        if fmt.get("vcodec") in (None, "none") and fmt.get("acodec") not in (None, "none")
    ]
    candidates = audio_only or formats
    return max(
        candidates,
        key=lambda fmt: (
            float(fmt.get("abr") or 0),
            float(fmt.get("tbr") or 0),
            float(fmt.get("filesize") or fmt.get("filesize_approx") or 0),
        ),
    )


class Resolver:
    """Obtiene el stream de audio y, si hace falta, lo descarga en caché."""

    def __init__(
        self,
        download_dir: Path,
        cache_ttl: int = DEFAULT_TTL_SECONDS,
        network_cache_ms: int = 1000,
    ) -> None:
        self.download_dir = Path(download_dir)
        self.cache_ttl = cache_ttl
        self.network_cache_ms = network_cache_ms
        self._cache: dict[str, AudioSource] = {}
        self._lock = threading.Lock()

    def _options(self, *, download: bool = False) -> dict[str, Any]:
        return {
            "quiet": True,
            "no_warnings": True,
            "noplaylist": True,
            "skip_download": not download,
            "format": "bestaudio/best",
            "socket_timeout": 20 if not download else 30,
        }

    def resolve(self, track: Track) -> AudioSource:
        with self._lock:
            cached = self._cache.get(track.video_id)
            if cached is not None and cached.expires_at > time.monotonic():
                return cached

        try:
            with yt_dlp.YoutubeDL(self._options()) as ydl:
                info = ydl.extract_info(track.url, download=False)
        except yt_dlp.utils.DownloadError as exc:
            raise ResolveError(f"No se pudo obtener el audio: {clean_ytdlp_error(exc)}") from exc
        except Exception as exc:  # pragma: no cover - salvaguarda
            logger.exception("Error inesperado resolviendo %s", track.video_id)
            raise ResolveError(f"Error inesperado al resolver el audio: {exc}") from exc

        if not info:
            raise ResolveError("YouTube no devolvió información para este video.")

        entry = _first_entry(info)
        fmt = _pick_format(entry)
        if fmt is None or not fmt.get("url"):
            raise ResolveError("No se encontró un stream de audio para este video.")

        headers = {
            str(key): str(value)
            for key, value in (fmt.get("http_headers") or entry.get("http_headers") or {}).items()
        }

        duration = entry.get("duration")
        try:
            duration_value = int(duration) if duration is not None else track.duration
        except (TypeError, ValueError):
            duration_value = track.duration

        source = AudioSource(
            url=str(fmt["url"]),
            headers=headers,
            ext=str(fmt.get("ext") or entry.get("ext") or "webm"),
            expires_at=time.monotonic() + self.cache_ttl,
            duration=duration_value,
        )
        with self._lock:
            self._cache[track.video_id] = source
        return source

    def download_audio(
        self,
        track: Track,
        progress: Callable[[float], None] | None = None,
    ) -> Path:
        """Descarga el audio a la caché local como respaldo del stream directo."""
        existing = self._existing_download(track.video_id)
        if existing is not None:
            return existing

        self.download_dir.mkdir(parents=True, exist_ok=True)
        options = self._options(download=True)
        options["outtmpl"] = str(self.download_dir / f"{track.video_id}.%(ext)s")

        if progress is not None:
            last_report = [0.0]

            def hook(data: Mapping[str, Any]) -> None:
                if data.get("status") != "downloading":
                    return
                total = data.get("total_bytes") or data.get("total_bytes_estimate") or 0
                downloaded = data.get("downloaded_bytes") or 0
                if not total:
                    return
                fraction = max(0.0, min(1.0, float(downloaded) / float(total)))
                now = time.monotonic()
                if now - last_report[0] >= 0.5 or fraction >= 1.0:
                    last_report[0] = now
                    progress(fraction)

            options["progress_hooks"] = [hook]

        try:
            with yt_dlp.YoutubeDL(options) as ydl:
                info = ydl.extract_info(track.url, download=True)
        except yt_dlp.utils.DownloadError as exc:
            raise ResolveError(f"No se pudo descargar el audio: {clean_ytdlp_error(exc)}") from exc
        except Exception as exc:  # pragma: no cover - salvaguarda
            logger.exception("Error inesperado descargando %s", track.video_id)
            raise ResolveError(f"Error inesperado al descargar el audio: {exc}") from exc

        if info:
            requested = info.get("requested_downloads") or []
            for item in requested:
                if not isinstance(item, Mapping):
                    continue
                filepath = item.get("filepath") or item.get("_filename")
                if filepath and Path(filepath).is_file():
                    return Path(filepath)

        found = self._existing_download(track.video_id)
        if found is not None:
            return found
        raise ResolveError("La descarga terminó pero no se encontró el archivo de audio.")

    def _existing_download(self, video_id: str) -> Path | None:
        if not self.download_dir.is_dir():
            return None
        for path in self.download_dir.glob(f"{video_id}.*"):
            if path.is_file() and path.suffix.lower() in _AUDIO_SUFFIXES:
                return path
        return None

    def purge_old_downloads(self, max_age_days: int = 7) -> None:
        """Elimina descargas de respaldo antiguas para no crecer sin control."""
        if not self.download_dir.is_dir():
            return
        cutoff = time.time() - max_age_days * 86400
        for path in self.download_dir.iterdir():
            try:
                if path.is_file() and path.stat().st_mtime < cutoff:
                    path.unlink()
            except OSError:
                logger.debug("No se pudo borrar %s", path, exc_info=True)
