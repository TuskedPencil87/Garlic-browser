"""Errores de dominio con mensajes pensados para mostrarse en la TUI."""

from __future__ import annotations


class RadioYTError(Exception):
    """Error base de la aplicación."""


class SearchError(RadioYTError):
    """Falló la búsqueda en YouTube."""


class ResolveError(RadioYTError):
    """No se pudo obtener la URL del stream de audio."""


class PlaybackError(RadioYTError):
    """Falló la reproducción."""


class VlcNotFoundError(PlaybackError):
    """libVLC no está instalada o no se puede cargar."""
