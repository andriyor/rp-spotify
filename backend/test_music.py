import pytest
import spotipy

import music
from game import GameError
from music import SpotifyMusic

PID = "p" * 22


def track(n):
    return {"type": "track", "name": f"T{n}", "uri": f"spotify:track:{n}", "artists": [{"name": "A"}], "album": {"images": []}}


class FakeSp:
    def __init__(self, items=None, forbidden=False, spotify_owned=False):
        self.items, self.forbidden, self.played, self.current = items or [], forbidden, [], None
        self.spotify_owned = spotify_owned

    def devices(self):
        return {"devices": [{"id": "phone", "name": "iPhone"}, {"id": "pi", "name": "raspotify (raspberrypi)"}]}

    def playlist(self, pid, fields=None):
        if self.spotify_owned:
            raise spotipy.SpotifyException(404, -1, "Resource not found")
        return {"name": "List"}

    def playlist_items(self, pid, limit, additional_types):
        if self.forbidden:
            raise spotipy.SpotifyException(403, -1, "Forbidden")
        return {"items": self.items[:2], "next": "page2" if len(self.items) > 2 else None}

    def next(self, page):
        return {"items": self.items[2:], "next": None}

    def start_playback(self, device_id=None, uris=None, context_uri=None):
        assert device_id == "pi"
        self.played.append(uris[0] if uris else context_uri)
        if context_uri:
            self.current = {"item": track(9), "context": {"uri": context_uri}, "device": {"id": "pi"}, "progress_ms": 300}

    def transfer_playback(self, device_id, force_play):
        pass

    def shuffle(self, state, device_id):
        assert state is True

    def current_playback(self):
        return self.current


@pytest.fixture(autouse=True)
def no_sleep(monkeypatch):
    monkeypatch.setattr(music.time, "sleep", lambda s: None)


def test_random_mode_reads_all_pages_and_never_repeats_until_exhausted():
    items = [{"item": track(1)}, {"track": track(2)}, {"item": track(3), "is_local": False}, {"item": None}]
    sp = FakeSp(items)
    m = SpotifyMusic(sp, "raspotify")
    assert m.load(PID) == "List"
    names = {m.next_track()["name"] for _ in range(3)}
    assert names == {"T1", "T2", "T3"}
    assert len(sp.played) == 3
    m.next_track()  # refills queue after all were played


def test_unreadable_playlist_falls_back_to_spotify_shuffle():
    sp = FakeSp(forbidden=True)
    m = SpotifyMusic(sp, "raspotify")
    m.load(PID)
    assert m.next_track()["name"] == "T9"
    assert sp.played == [f"spotify:playlist:{PID}"]


def test_spotify_owned_playlist_plays_via_shuffle():
    sp = FakeSp(spotify_owned=True)
    m = SpotifyMusic(sp, "raspotify")
    assert m.load(PID) == "Spotify playlist"
    assert m.next_track()["name"] == "T9"
    assert sp.played == [f"spotify:playlist:{PID}"]


def test_empty_playlist_and_missing_device():
    with pytest.raises(GameError) as e:
        SpotifyMusic(FakeSp([{"item": {"type": "episode"}}]), "raspotify").load(PID)
    assert e.value.status == 400
    m = SpotifyMusic(FakeSp([{"item": track(1)}]), "kitchen")
    m.load(PID)
    with pytest.raises(GameError) as e:
        m.next_track()
    assert e.value.status == 404
