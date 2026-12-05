import os

os.environ.setdefault("SPOTIPY_CLIENT_ID", "x")
os.environ.setdefault("SPOTIPY_CLIENT_SECRET", "x")
os.environ.setdefault("SPOTIPY_REDIRECT_URI", "http://127.0.0.1:5173/api/callback")

from app.main import parse_playlist_id  # noqa: E402

ID = "37i9dQZF1DXcBWIGoYBM5M"


def test_parse_playlist_id():
    assert parse_playlist_id(f"https://open.spotify.com/playlist/{ID}?si=abc") == ID
    assert parse_playlist_id(f"https://open.spotify.com/intl-de/playlist/{ID}") == ID
    assert parse_playlist_id(f"spotify:playlist:{ID}") == ID
    assert parse_playlist_id(f"  {ID}  ") is None
    assert parse_playlist_id(f"https://open.spotify.com/album/{ID}") is None
    assert parse_playlist_id("https://evil.com/playlist/" + ID) is None


import pytest  # noqa: E402
from fastapi import HTTPException  # noqa: E402

from app import main  # noqa: E402

TRACK = "4uLU6hMCjMI75M1A2tKUQC"


@pytest.fixture
def tab(monkeypatch):
    """Logged in, nothing touching the real Spotify or the network."""
    monkeypatch.setattr(main, "spotify_ready", lambda: True)
    monkeypatch.setattr(main.music, "now_playing", lambda: {"is_playing": True, "track": {"id": TRACK}})
    monkeypatch.setattr(main.music, "track", lambda _id: {"artists": ["A"], "name": "T", "album": "Al", "duration_ms": 1000})
    monkeypatch.setattr(main.lyrics, "get", lambda *a: {"lines": [{"t_ms": 0, "text": "la"}]})
    monkeypatch.setattr(main.game, "phase", "idle")
    return main


@pytest.mark.parametrize("phase", ["playing", "buzzed"])
def test_now_playing_hides_the_song_during_a_round(tab, phase):
    tab.game.phase = phase
    tab.game.started_at = tab.game.clock()  # a fresh round, not timed out
    assert tab.now_playing() == {"hidden": True}
    with pytest.raises(HTTPException) as e:
        tab.get_lyrics(TRACK)
    assert e.value.status_code == 423
    with pytest.raises(HTTPException):
        tab.player("next")
    with pytest.raises(HTTPException):
        tab.seek(tab.SeekRequest(position_ms=1000))
    with pytest.raises(HTTPException):
        tab.get_artist("Zero 7")


@pytest.mark.parametrize("phase", ["idle", "revealed"])
def test_now_playing_shows_the_song_outside_a_round(tab, phase):
    tab.game.phase = phase
    assert tab.now_playing()["track"]["id"] == TRACK
    assert tab.get_lyrics(TRACK)["lines"][0]["text"] == "la"


def test_lyrics_rejects_a_bad_track_id(tab):
    with pytest.raises(HTTPException) as e:
        tab.get_lyrics("../etc/passwd")
    assert e.value.status_code == 400
