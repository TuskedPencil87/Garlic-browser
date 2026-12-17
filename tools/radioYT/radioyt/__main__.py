"""Punto de entrada de radioYT."""

from __future__ import annotations

import logging
from logging.handlers import RotatingFileHandler

from radioyt.config import log_dir

logger = logging.getLogger(__name__)


def configure_logging() -> None:
    root = logging.getLogger()
    if root.handlers:
        return

    root.setLevel(logging.INFO)
    try:
        directory = log_dir()
        directory.mkdir(parents=True, exist_ok=True)
        handler: logging.Handler = RotatingFileHandler(
            directory / "radioyt.log",
            maxBytes=1_000_000,
            backupCount=2,
            encoding="utf-8",
        )
    except OSError:
        handler = logging.StreamHandler()

    handler.setFormatter(
        logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s")
    )
    root.addHandler(handler)


def main() -> None:
    configure_logging()
    from radioyt.app import RadioYTApp

    app = RadioYTApp()
    try:
        app.run()
    except KeyboardInterrupt:
        logger.info("Interrumpido por el usuario")


if __name__ == "__main__":
    main()
