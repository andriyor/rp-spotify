import os
import tempfile

os.environ.setdefault("SPOTIPY_CLIENT_ID", "x")
os.environ.setdefault("SPOTIPY_CLIENT_SECRET", "x")
os.environ.setdefault("SPOTIPY_REDIRECT_URI", "http://127.0.0.1:5173/api/callback")
os.environ["CACHE_PATH"] = ":memory:"
os.environ["TOKEN_DIR"] = tempfile.mkdtemp()

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import main  # noqa: E402
from app.routers.rooms import parse_playlist_id  # noqa: E402

ID = "37i9dQZF1DXcBWIGoYBM5M"
TRACK = "4uLU6hMCjMI75M1A2tKUQC"


def test_parse_playlist_id():
    assert parse_playlist_id(f"https://open.spotify.com/playlist/{ID}?si=abc") == ID
    assert parse_playlist_id(f"https://open.spotify.com/intl-de/playlist/{ID}") == ID
    assert parse_playlist_id(f"spotify:playlist:{ID}") == ID
    assert parse_playlist_id(f"  {ID}  ") is None
    assert parse_playlist_id(f"https://open.spotify.com/album/{ID}") is None
    assert parse_playlist_id("https://evil.com/playlist/" + ID) is None


class FakeMusic:
    """Stands in for one host's SpotifyMusic: no real Spotify."""

    def __init__(self):
        self.loaded = None

    def load(self, playlist_id):
        self.loaded = playlist_id
        return "Mix"

    def devices(self):
        return [{"id": "pi", "name": "Pi"}]

    def select(self, device_id):
        return "Pi"

    def next_track(self):
        return {"name": "T", "artists": "A", "image": None, "uri": "spotify:track:x"}

    def pause(self):
        pass

    def resume(self):
        pass

    def now_playing(self):
        return {"is_playing": True, "track": {"id": TRACK}}

    def track(self, _id):
        return {"artists": ["A"], "name": "T", "album": "Al", "duration_ms": 1000}


@pytest.fixture
def app(monkeypatch):
    # Entering the client runs the lifespan: fresh services with no hosts or rooms. Clients made in a test share them.
    with TestClient(main.app):
        state = main.app.state
        monkeypatch.setattr(
            state.hosts,
            "exchange",
            lambda code: ({"access_token": "a", "expires_at": 9e9}, {"id": code, "display_name": code.title()}),
        )
        monkeypatch.setattr(state.hosts, "_host", wrap_host(state.hosts._host))
        monkeypatch.setattr(state.lyrics, "get", lambda *a: {"lines": [{"t_ms": 0, "text": "la"}]})
        yield main


def wrap_host(make):
    def host(user_id, name, image=None):
        h = make(user_id, name, image)
        if not isinstance(h.music, FakeMusic):
            h.music = FakeMusic()
        return h

    return host


def logged_in(code="alice") -> TestClient:
    """A browser that went through the Spotify login as the account `code`."""
    c = TestClient(main.app)
    r = c.get("/api/login", follow_redirects=False)
    assert r.status_code == 307 and "accounts.spotify.com" in r.headers["location"]
    state = c.cookies["oauth_state"]
    r = c.get(f"/api/callback?code={code}&state={state}", follow_redirects=False)
    assert r.status_code == 307 and "session" in c.cookies
    return c


def test_login_needs_the_state_it_started_with(app):
    c = TestClient(main.app)
    c.get("/api/login", follow_redirects=False)
    assert c.get("/api/callback?code=alice&state=forged", follow_redirects=False).status_code == 400
    assert "session" not in c.cookies


def test_host_routes_need_a_login(app):
    c = TestClient(main.app)
    for path in [
        "/api/me",
        "/api/now-playing",
        "/api/devices",
        f"/api/lyrics?track_id={TRACK}",
        "/api/artist?name=x",
        "/api/genre?name=x",
    ]:
        assert c.get(path).status_code == 401, path
    for path in ["/api/room", "/api/player/next", "/api/seek"]:
        assert c.post(path, json={"position_ms": 0}).status_code == 401, path


def test_host_creates_a_room_and_a_guest_joins_with_the_code(app):
    host = logged_in("alice")
    assert host.get("/api/me").json() == {"name": "Alice", "image": None, "room": None}
    code = host.post("/api/room").json()["code"]
    assert host.get("/api/me").json()["room"] == code

    guest = TestClient(main.app)
    pid = guest.post(f"/api/rooms/{code}/join", json={"name": "Bob"}).json()["player_id"]
    s = guest.get(f"/api/rooms/{code}/state", params={"player_id": pid}).json()
    assert s["joined"] and not s["is_host"]
    # The guest can't use the host's Spotify settings or the Now playing tab.
    assert (
        guest.post(f"/api/rooms/{code}/playlist", json={"player_id": pid, "url": f"spotify:playlist:{ID}"}).status_code
        == 401
    )
    assert guest.get("/api/now-playing").status_code == 401

    host_pid = host.post(f"/api/rooms/{code}/join", json={"name": "Alice"}).json()["player_id"]
    assert host.get(f"/api/rooms/{code}/state").json()["is_host"]
    assert (
        host.post(
            f"/api/rooms/{code}/playlist", json={"player_id": host_pid, "url": f"spotify:playlist:{ID}"}
        ).status_code
        == 200
    )
    # Anyone in the room plays the rounds.
    assert guest.post(f"/api/rooms/{code}/next", json={"player_id": pid}).status_code == 200


def test_another_host_cant_change_my_room(app):
    alice, carol = logged_in("alice"), logged_in("carol")
    code = alice.post("/api/room").json()["code"]
    pid = carol.post(f"/api/rooms/{code}/join", json={"name": "Carol"}).json()["player_id"]
    assert carol.post(f"/api/rooms/{code}/device", json={"player_id": pid, "device_id": "pi"}).status_code == 403
    carol_code = carol.post("/api/room").json()["code"]
    assert carol_code != code and alice.get("/api/me").json()["room"] == code


def test_a_new_room_ends_the_old_link(app):
    host = logged_in()
    old = host.post("/api/room").json()["code"]
    new = host.post("/api/room").json()["code"]
    assert TestClient(main.app).get(f"/api/rooms/{old}/state").status_code == 404
    assert TestClient(main.app).get(f"/api/rooms/{new}/state").status_code == 200


def test_now_playing_is_hidden_during_the_hosts_round(app):
    host = logged_in()
    code = host.post("/api/room").json()["code"]
    assert host.get("/api/now-playing").json()["track"]["id"] == TRACK
    assert host.get(f"/api/lyrics?track_id={TRACK}").json()["lines"][0]["text"] == "la"
    pid = host.post(f"/api/rooms/{code}/join", json={"name": "Alice"}).json()["player_id"]
    host.post(f"/api/rooms/{code}/playlist", json={"player_id": pid, "url": f"spotify:playlist:{ID}"})
    host.post(f"/api/rooms/{code}/next", json={"player_id": pid})
    assert host.get("/api/now-playing").json() == {"hidden": True}
    assert host.get(f"/api/lyrics?track_id={TRACK}").status_code == 423
    assert host.post("/api/player/next").status_code == 423


def test_lyrics_rejects_a_bad_track_id(app):
    assert logged_in().get("/api/lyrics?track_id=../etc/passwd").status_code == 400


def test_logout_ends_the_session(app):
    host = logged_in()
    host.post("/api/logout")
    assert host.get("/api/me").status_code == 401
