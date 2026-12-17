from __future__ import annotations

from radioyt.services.search import clean_ytdlp_error, parse_track


def test_parse_track_full_entry() -> None:
    track = parse_track(
        {
            "id": "abc123",
            "title": "Una canción",
            "channel": "Canal",
            "duration": 245,
            "webpage_url": "https://www.youtube.com/watch?v=abc123",
            "thumbnail": "https://img/thumb.jpg",
        }
    )
    assert track is not None
    assert track.video_id == "abc123"
    assert track.title == "Una canción"
    assert track.channel == "Canal"
    assert track.duration == 245
    assert track.url == "https://www.youtube.com/watch?v=abc123"


def test_parse_track_flat_search_entry() -> None:
    track = parse_track(
        {
            "id": "flat1",
            "title": "Resultado plano",
            "uploader": "Radio",
            "duration": None,
            "thumbnails": [{"url": "https://img/small.jpg"}, {"url": "https://img/large.jpg"}],
        }
    )
    assert track is not None
    assert track.channel == "Radio"
    assert track.duration is None
    assert track.thumbnail == "https://img/large.jpg"
    assert track.url == "https://www.youtube.com/watch?v=flat1"


def test_parse_track_without_id() -> None:
    assert parse_track({"title": "Sin id"}) is None


def test_parse_track_duration_string() -> None:
    track = parse_track({"id": "x", "title": "T", "duration": "90.5"})
    assert track is not None
    assert track.duration == 90


def test_clean_ytdlp_error_strips_prefix_and_ansi() -> None:
    message = "\x1b[31mERROR:\x1b[0m Video no disponible"
    assert clean_ytdlp_error(message) == "Video no disponible"
