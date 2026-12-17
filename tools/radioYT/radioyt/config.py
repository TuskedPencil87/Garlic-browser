"""Configuración persistente y rutas de la aplicación."""

from __future__ import annotations

import json
import logging
from dataclasses import asdict, dataclass
from pathlib import Path

import platformdirs

from radioyt.utils import clamp_volume

APP_NAME = "radioYT"
APP_AUTHOR = "radioYT"
SETTINGS_FILENAME = "settings.json"
REPEAT_MODES = ("off", "one", "all")

logger = logging.getLogger(__name__)


@dataclass(slots=True)
class Settings:
    volume: int = 80
    repeat: str = "off"
    last_query: str = ""
    search_limit: int = 20
    network_cache_ms: int = 1000

    def normalize(self) -> Settings:
        self.volume = clamp_volume(self.volume)
        if self.repeat not in REPEAT_MODES:
            self.repeat = "off"
        self.search_limit = max(1, min(50, int(self.search_limit)))
        self.network_cache_ms = max(100, min(10000, int(self.network_cache_ms)))
        return self


def config_dir() -> Path:
    return Path(platformdirs.user_config_path(APP_NAME, appauthor=False))


def cache_dir() -> Path:
    return Path(platformdirs.user_cache_path(APP_NAME, appauthor=False))


def log_dir() -> Path:
    return Path(platformdirs.user_log_path(APP_NAME, appauthor=False))


def settings_file() -> Path:
    return config_dir() / SETTINGS_FILENAME


def audio_cache_dir() -> Path:
    return cache_dir() / "audio"


def load_settings(path: Path | None = None) -> Settings:
    target = path or settings_file()
    try:
        raw = target.read_text(encoding="utf-8")
    except FileNotFoundError:
        return Settings()
    except OSError as exc:
        logger.warning("No se pudo leer la configuración %s: %s", target, exc)
        return Settings()

    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        logger.warning("Configuración inválida en %s: %s", target, exc)
        return Settings()

    if not isinstance(data, dict):
        return Settings()

    allowed = {field for field in Settings.__dataclass_fields__}
    values = {key: value for key, value in data.items() if key in allowed}
    try:
        return Settings(**values).normalize()
    except (TypeError, ValueError) as exc:
        logger.warning("Valores inválidos en la configuración: %s", exc)
        return Settings()


def save_settings(settings: Settings, path: Path | None = None) -> None:
    target = path or settings_file()
    settings.normalize()
    try:
        target.parent.mkdir(parents=True, exist_ok=True)
        temporary = target.with_suffix(".tmp")
        temporary.write_text(
            json.dumps(asdict(settings), indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        temporary.replace(target)
    except OSError as exc:
        logger.warning("No se pudo guardar la configuración %s: %s", target, exc)
