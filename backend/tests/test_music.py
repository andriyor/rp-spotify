import pytest
import spotipy

from app import music
from app.game import GameError
from app.music import SpotifyMusic

PID = "p" * 22


def track(n):
    return {"type": "track", "name": f"T{n}", "uri": f"spotify:track:{n}", "artists": [{"name": "A"}], "album": {"images": []}}


class FakeSp:
    def __init__(self, items=None, forbidden=False, spotify_owned=False):
        self.items, self.forbidden, self.played, self.current = items or [], forbidden, [], None
        self.spotify_owned = spotify_owned

    devs = [
        {"id": "phone", "name": "iPhone", "type": "Smartphone"},
        {"id": "pi", "name": "Kitchen speaker", "type": "Speaker", "is_active": True},
        {"id": "tv", "name": "TV", "type": "TV", "is_restricted": True},
        {"id": None, "name": "Hidden", "type": "Speaker", "is_restricted": True},
    ]

    def devices(self):
        return {"devices": self.devs}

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
        self.device_used = device_id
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
    m = SpotifyMusic(sp)
    assert m.load(PID) == "List"
    names = {m.next_track()["name"] for _ in range(3)}
    assert names == {"T1", "T2", "T3"}
    assert len(sp.played) == 3
    m.next_track()  # refills queue after all were played


def test_unreadable_playlist_falls_back_to_spotify_shuffle():
    sp = FakeSp(forbidden=True)
    m = SpotifyMusic(sp)
    m.load(PID)
    assert m.next_track()["name"] == "T9"
    assert sp.played == [f"spotify:playlist:{PID}"]


def test_spotify_owned_playlist_plays_via_shuffle():
    sp = FakeSp(spotify_owned=True)
    m = SpotifyMusic(sp)
    assert m.load(PID) == "Spotify playlist"
    assert m.next_track()["name"] == "T9"
    assert sp.played == [f"spotify:playlist:{PID}"]


def test_empty_playlist_and_missing_device():
    with pytest.raises(GameError) as e:
        SpotifyMusic(FakeSp([{"item": {"type": "episode"}}])).load(PID)
    assert e.value.status == 400
    sp = FakeSp([{"item": track(1)}])
    # nothing picked, and the only active device can't be controlled
    sp.devs = [{**d, "is_active": d["id"] == "tv"} for d in sp.devs]
    m = SpotifyMusic(sp)
    m.load(PID)
    with pytest.raises(GameError) as e:
        m.next_track()
    assert e.value.status == 409 and "Pick a speaker" in e.value.detail


def test_device_list_and_selection():
    sp = FakeSp([{"item": track(1)}])
    m = SpotifyMusic(sp)
    assert [d["id"] for d in m.devices()] == ["phone", "pi", "tv"]  # no-id devices are dropped
    m.load(PID)
    m.next_track()
    assert sp.device_used == "pi"  # default: the active device
    with pytest.raises(GameError) as e:
        m.select("tv")
    assert e.value.status == 400
    with pytest.raises(GameError) as e:
        m.select("gone")
    assert e.value.status == 404
    assert m.select("phone") == "iPhone"
    m.next_track()
    assert sp.device_used == "phone"
    sp.devs = [d for d in sp.devs if d["id"] != "phone"]  # phone app closed
    with pytest.raises(GameError) as e:
        m.next_track()
    assert e.value.status == 404 and "iPhone is offline" in e.value.detail


class PlaybackSp:
    def __init__(self, playback):
        self.playback = playback

    def current_playback(self):
        return self.playback


def test_now_playing_track():
    item = {"id": "x" * 22, "name": "T", "artists": [{"name": "A"}, {"name": "B"}], "album": {"name": "Al", "images": [{"url": "img"}], "release_date": "2001-04-23"}, "duration_ms": 9000}
    np = SpotifyMusic(PlaybackSp({"is_playing": True, "progress_ms": 1234, "device": {"id": "pi", "name": "Pi"}, "item": item})).now_playing()
    assert np["track"]["year"] == "2001"
    assert np["track"]["artists"] == ["A", "B"] and np["progress_ms"] == 1234 and np["device"] == {"id": "pi", "name": "Pi"}


def test_now_playing_podcast_or_nothing_has_no_track():
    assert SpotifyMusic(PlaybackSp({"currently_playing_type": "episode", "item": {"id": "e"}})).now_playing()["track"] is None
    assert SpotifyMusic(PlaybackSp(None)).now_playing() == {"is_playing": False, "progress_ms": 0, "device": None, "track": None}


class CountingSp(PlaybackSp):
    def __init__(self):
        super().__init__({"is_playing": True, "progress_ms": 0})
        self.calls = 0

    def current_playback(self):
        self.calls += 1
        return super().current_playback()

    def seek_track(self, ms):
        pass


def test_now_playing_is_shared_for_two_seconds_and_refreshed_after_a_control():
    sp, t = CountingSp(), [0.0]
    m = SpotifyMusic(sp, clock=lambda: t[0])
    m.now_playing()
    t[0] = 1.9
    m.now_playing()
    assert sp.calls == 1
    t[0] = 2.0
    m.now_playing()
    assert sp.calls == 2
    m.seek(1000)  # the page refreshes right after a control and must see the new state
    m.now_playing()
    assert sp.calls == 3


class ResumeSp(PlaybackSp):
    def start_playback(self, **kwargs):
        self.started = kwargs


def test_long_pause_keeps_the_last_song_and_play_resumes_it():
    item = {"id": "t" * 22, "name": "T", "artists": [{"name": "A"}], "album": {"name": "Al", "images": []}, "duration_ms": 9000}
    sp = ResumeSp({"is_playing": True, "progress_ms": 4000, "device": {"id": "pi", "name": "Pi"}, "item": item, "context": {"uri": "spotify:album:al"}})
    m = SpotifyMusic(sp)
    m.now_playing()
    sp.playback = None  # Spotify dropped the paused session
    m._changed()
    np = m.now_playing()
    assert np["track"]["name"] == "T" and np["is_playing"] is False and np["progress_ms"] == 4000
    m.play_pause()
    assert sp.started == {"device_id": "pi", "position_ms": 4000, "context_uri": "spotify:album:al", "offset": {"uri": "spotify:track:" + "t" * 22}}
