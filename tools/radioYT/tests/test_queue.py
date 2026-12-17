from __future__ import annotations

import pytest

from radioyt.models import PlayQueue, Track
from radioyt.utils import clamp_volume, format_duration


def make_tracks() -> list[Track]:
    return [
        Track("a", "Alpha", duration=60),
        Track("b", "Beta", duration=120),
        Track("c", "Gamma", duration=180),
    ]


def test_queue_starts_at_first_track() -> None:
    queue = PlayQueue(make_tracks())
    assert queue.current is not None
    assert queue.current.video_id == "a"
    assert queue.index == 0


def test_empty_queue() -> None:
    queue = PlayQueue()
    assert queue.current is None
    assert queue.index is None
    assert queue.next() is None
    assert queue.previous() is None
    assert queue.advance_after_end("all") is None


def test_next_and_previous_wrap() -> None:
    queue = PlayQueue(make_tracks())

    assert queue.next().video_id == "b"
    assert queue.next().video_id == "c"
    assert queue.next().video_id == "a"
    assert queue.previous().video_id == "c"


def test_next_without_wrap_stops_at_end() -> None:
    queue = PlayQueue(make_tracks())
    queue.select(2)
    assert queue.next(wrap=False) is None
    assert queue.index == 2


def test_advance_after_end_off_stops_at_last() -> None:
    queue = PlayQueue(make_tracks())
    assert queue.advance_after_end("off").video_id == "b"
    assert queue.advance_after_end("off").video_id == "c"
    assert queue.advance_after_end("off") is None


def test_advance_after_end_all_wraps() -> None:
    queue = PlayQueue(make_tracks())
    queue.select(2)
    assert queue.advance_after_end("all").video_id == "a"


def test_advance_after_end_one_repeats_current() -> None:
    queue = PlayQueue(make_tracks())
    queue.select(1)
    assert queue.advance_after_end("one").video_id == "b"
    assert queue.index == 1


def test_replace_keeps_current_track() -> None:
    queue = PlayQueue(make_tracks())
    queue.select(1)
    queue.replace([Track("x", "X"), Track("b", "Beta")], keep_id="b")
    assert queue.index == 1
    assert queue.current.video_id == "b"


def test_replace_with_missing_track_clears_index() -> None:
    queue = PlayQueue(make_tracks())
    queue.select(1)
    queue.replace([Track("x", "X")], keep_id="b")
    assert queue.index is None
    assert queue.current is None
    assert queue.next().video_id == "x"


def test_format_duration() -> None:
    assert format_duration(None) == "--:--"
    assert format_duration(-1) == "--:--"
    assert format_duration(0) == "0:00"
    assert format_duration(65) == "1:05"
    assert format_duration(3725) == "1:02:05"
    assert format_duration("bad") == "--:--"


def test_clamp_volume() -> None:
    assert clamp_volume(80) == 80
    assert clamp_volume(-10) == 0
    assert clamp_volume(150) == 100
    assert clamp_volume("bad") == 80


@pytest.mark.parametrize(
    ("value", "expected"),
    [(0, "0:00"), (59, "0:59"), (60, "1:00"), (3599, "59:59"), (3600, "1:00:00")],
)
def test_format_duration_boundaries(value: int, expected: str) -> None:
    assert format_duration(value) == expected
