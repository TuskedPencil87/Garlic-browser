"""Pequeñas utilidades sin dependencias de la interfaz."""

from __future__ import annotations


def format_duration(seconds: float | None) -> str:
    """Formatea segundos como ``m:ss`` o ``h:mm:ss``."""
    if seconds is None:
        return "--:--"
    try:
        total = int(seconds)
    except (TypeError, ValueError):
        return "--:--"
    if total < 0:
        return "--:--"

    hours, remainder = divmod(total, 3600)
    minutes, secs = divmod(remainder, 60)
    if hours:
        return f"{hours}:{minutes:02d}:{secs:02d}"
    return f"{minutes}:{secs:02d}"


def clamp_volume(value: float) -> int:
    """Limita el volumen al rango que entiende VLC (0-100)."""
    try:
        numeric = int(value)
    except (TypeError, ValueError):
        return 80
    return max(0, min(100, numeric))
