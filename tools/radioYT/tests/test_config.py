from __future__ import annotations

import json

from radioyt.config import Settings, load_settings, save_settings


def test_load_missing_returns_defaults(tmp_path) -> None:
    settings = load_settings(tmp_path / "missing.json")
    assert settings.volume == 80
    assert settings.repeat == "off"


def test_roundtrip(tmp_path) -> None:
    path = tmp_path / "settings.json"
    save_settings(
        Settings(volume=55, repeat="all", last_query="jazz", search_limit=10),
        path,
    )

    loaded = load_settings(path)
    assert loaded.volume == 55
    assert loaded.repeat == "all"
    assert loaded.last_query == "jazz"
    assert loaded.search_limit == 10


def test_invalid_json_returns_defaults(tmp_path) -> None:
    path = tmp_path / "settings.json"
    path.write_text("{no es json", encoding="utf-8")
    assert load_settings(path).volume == 80


def test_values_are_normalized(tmp_path) -> None:
    path = tmp_path / "settings.json"
    path.write_text(
        json.dumps({"volume": 500, "repeat": "raro", "search_limit": 999}),
        encoding="utf-8",
    )
    loaded = load_settings(path)
    assert loaded.volume == 100
    assert loaded.repeat == "off"
    assert loaded.search_limit == 50


def test_unknown_keys_are_ignored(tmp_path) -> None:
    path = tmp_path / "settings.json"
    path.write_text(json.dumps({"volume": 30, "desconocido": True}), encoding="utf-8")
    loaded = load_settings(path)
    assert loaded.volume == 30
