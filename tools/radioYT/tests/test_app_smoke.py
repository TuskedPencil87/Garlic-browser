from __future__ import annotations

import pytest
from textual.widgets import DataTable, Input, Static

from radioyt.app import RadioYTApp
from radioyt.config import Settings
from radioyt.models import Track
from radioyt.services.player import Player
from radioyt.services.resolve import AudioSource, Resolver
from radioyt.services.search import SearchService


@pytest.mark.asyncio
async def test_app_mounts_and_shows_widgets(monkeypatch) -> None:
    monkeypatch.setattr(
        "radioyt.app.load_settings",
        lambda: Settings(volume=45, repeat="all", last_query="", search_limit=5),
    )
    monkeypatch.setattr("radioyt.app.save_settings", lambda settings: None)
    monkeypatch.setattr(Player, "ensure_loaded", lambda self: None)
    monkeypatch.setattr(Resolver, "purge_old_downloads", lambda self, max_age_days=7: None)

    app = RadioYTApp()
    async with app.run_test() as pilot:
        await pilot.pause()

        table = app.query_one("#results", DataTable)
        search = app.query_one("#search-input", Input)

        assert len(table.ordered_columns) == 4
        assert table.row_count == 0
        assert search.placeholder
        assert app._settings.volume == 45
        assert app._settings.repeat == "all"


@pytest.mark.asyncio
async def test_search_and_play_flow(monkeypatch) -> None:
    tracks = [
        Track("id1", "Primera", "Canal", 60),
        Track("id2", "Segunda", "Canal", 90),
    ]

    monkeypatch.setattr(
        "radioyt.app.load_settings",
        lambda: Settings(volume=10, repeat="off", last_query="", search_limit=5),
    )
    monkeypatch.setattr("radioyt.app.save_settings", lambda settings: None)
    monkeypatch.setattr(Player, "ensure_loaded", lambda self: None)
    monkeypatch.setattr(Player, "play", lambda self, track, source: None)
    monkeypatch.setattr(Resolver, "purge_old_downloads", lambda self, max_age_days=7: None)
    monkeypatch.setattr(
        Resolver,
        "resolve",
        lambda self, track: AudioSource(
            url="https://example.invalid/audio",
            duration=track.duration,
        ),
    )
    monkeypatch.setattr(SearchService, "search", lambda self, query: tracks)

    app = RadioYTApp()
    async with app.run_test() as pilot:
        await pilot.pause()

        search = app.query_one("#search-input", Input)
        table = app.query_one("#results", DataTable)

        search.focus()
        search.value = "demo"
        await pilot.press("enter")
        await pilot.pause(0.5)

        assert table.row_count == 2
        assert app._queue.current is not None
        assert app._queue.current.video_id == "id1"

        volume_before = app._settings.volume
        await pilot.press("+")
        assert app._settings.volume == volume_before + 5

        await pilot.press("r")
        assert app._settings.repeat == "one"
        await pilot.press("r")
        assert app._settings.repeat == "all"
        await pilot.press("r")
        assert app._settings.repeat == "off"

        await pilot.press("/")
        assert isinstance(app.focused, Input)

        app._results.focus()
        await pilot.press("enter")
        await pilot.pause(0.5)

        assert app._play_token == 1
        assert app._queue.current.video_id == "id1"
        status = str(app.query_one("#status", Static).content)
        assert "Reproduciendo" in status

