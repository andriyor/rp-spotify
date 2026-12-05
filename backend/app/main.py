import os
import re
import secrets
from typing import Annotated, Literal

import requests
import spotipy
from dotenv import load_dotenv
from fastapi import Cookie, Depends, FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from spotipy.oauth2 import SpotifyOauthError

from app.cache import MAX_AGE_S, Store
from app.game import Claim, GameError
from app.genres import GenreInfo, MusicBrainz
from app.hosts import Host, Hosts, Room
from app.lyrics import Lyrics

load_dotenv()

# Looked-up lyrics, artists, genres, original versions and login sessions, kept across restarts.
store = Store(os.getenv("CACHE_PATH", ".cache.db"))
hosts = Hosts(os.getenv("TOKEN_DIR", ".tokens"), store)
hosts.load()
lyrics = Lyrics(os.getenv("GENIUS_TOKEN"), store=store)
musicbrainz = MusicBrainz(store=store)
genre_info = GenreInfo(store=store)

# Cookies only over https when the site is served over https (the Pi's domain); local development is plain http.
SECURE_COOKIES = os.getenv("SPOTIPY_REDIRECT_URI", "").startswith("https://")

app = FastAPI()

TRACK_ID_RE = re.compile(r"^[A-Za-z0-9]{22}$")
PLAYLIST_RE = re.compile(
    r"^(?:spotify:playlist:|https?://open\.spotify\.com/(?:intl-[\w-]+/)?playlist/)([A-Za-z0-9]{22})(?:[/?#].*)?$"
)


def parse_playlist_id(url: str) -> str | None:
    m = PLAYLIST_RE.match(url.strip())
    return m.group(1) if m else None


@app.exception_handler(GameError)
def game_error(_: Request, e: GameError):
    return JSONResponse({"detail": e.detail}, status_code=e.status)


def current_host(session: Annotated[str | None, Cookie()] = None) -> Host:
    host = hosts.by_session(session)
    if not host:
        raise HTTPException(401, "Log in with Spotify first")
    return host


CurrentHost = Annotated[Host, Depends(current_host)]


def room_or_404(code: str) -> Room:
    room = hosts.room(code)
    if not room:
        raise HTTPException(404, "This room has ended. Ask the host for the new link.")
    return room


def room_host(code: str, host: CurrentHost) -> Room:
    """The room, for its own host only: the playlist and speaker use the host's Spotify."""
    room = room_or_404(code)
    if room.host_id != host.user_id:
        raise HTTPException(403, "Only the host can change this")
    return room


def require_no_round(host: Host):
    if host.room and host.room.game.round_active():
        raise HTTPException(423, "A round is in progress. Lyrics come back after the answer.")


def set_cookie(response, name: str, value: str, max_age: int):
    response.set_cookie(name, value, max_age=max_age, httponly=True, samesite="lax", secure=SECURE_COOKIES)


# Host login with Spotify. Spotify development mode only lets in accounts added in the Spotify dashboard.


@app.get("/api/login")
def login():
    state = secrets.token_urlsafe(16)  # checked on the way back, so nobody can log a browser into their account
    response = RedirectResponse(hosts.authorize_url(state))
    set_cookie(response, "oauth_state", state, 600)
    return response


@app.get("/api/callback")
def callback(
    code: str | None = None,
    error: str | None = None,
    state: str | None = None,
    oauth_state: Annotated[str | None, Cookie()] = None,
):
    if not code:  # Spotify sends ?error=... when the login is refused or fails on its side
        raise HTTPException(400, f"Spotify login failed: {error or 'no code returned'}. Try /api/login again.")
    if not state or not oauth_state or not secrets.compare_digest(state, oauth_state):
        raise HTTPException(400, "This login link expired. Try /api/login again.")
    try:
        session = hosts.login(code)
    except (spotipy.SpotifyException, SpotifyOauthError, requests.RequestException) as e:
        raise HTTPException(403, "Spotify didn't accept this account. The app owner has to add it in the Spotify dashboard.") from e
    response = RedirectResponse("/")
    set_cookie(response, "session", session, MAX_AGE_S)
    response.delete_cookie("oauth_state")
    return response


@app.get("/api/me")
def me(host: CurrentHost):
    return {"name": host.name, "image": host.image, "room": host.room.code if host.room else None}


@app.post("/api/logout")
def logout(session: Annotated[str | None, Cookie()] = None):
    if session:
        hosts.logout(session)
    response = JSONResponse({"ok": True})
    response.delete_cookie("session")
    return response


@app.post("/api/room")
def new_room(host: CurrentHost):
    return {"code": hosts.new_room(host).code}


class JoinRequest(BaseModel):
    name: str


class PlayerRequest(BaseModel):
    player_id: str


class PlaylistRequest(PlayerRequest):
    url: str


class DeviceRequest(PlayerRequest):
    device_id: str


class BuzzRequest(PlayerRequest):
    claim: Claim


class JudgeRequest(PlayerRequest):
    correct: bool


class TransferRequest(BaseModel):
    device_id: str


class PlayInAlbumRequest(BaseModel):
    track_uri: str = Field(pattern=r"^spotify:track:[A-Za-z0-9]{22}$")
    album_uri: str = Field(pattern=r"^spotify:album:[A-Za-z0-9]{22}$")


class SeekRequest(BaseModel):
    position_ms: int = Field(ge=0)


# A room: anyone with its link plays; the playlist and speaker belong to the host.


@app.get("/api/rooms/{code}/state")
def state(code: str, player_id: str | None = None, session: Annotated[str | None, Cookie()] = None):
    room = room_or_404(code)
    host = hosts.by_session(session)
    return {**room.game.state(player_id), "is_host": host is not None and host.user_id == room.host_id}


@app.post("/api/rooms/{code}/join")
def join(code: str, req: JoinRequest):
    return {"player_id": room_or_404(code).game.join(req.name)}


@app.post("/api/rooms/{code}/playlist")
def set_playlist(room: Annotated[Room, Depends(room_host)], req: PlaylistRequest):
    playlist_id = parse_playlist_id(req.url)
    if not playlist_id:
        raise HTTPException(400, "Not a Spotify playlist link")
    room.game.set_playlist(req.player_id, playlist_id)
    return {"ok": True}


@app.post("/api/rooms/{code}/device")
def set_device(room: Annotated[Room, Depends(room_host)], req: DeviceRequest):
    room.game.set_device(req.player_id, req.device_id)
    return {"ok": True}


@app.post("/api/rooms/{code}/next")
def next_round(code: str, req: PlayerRequest):
    room_or_404(code).game.next_round(req.player_id)
    return {"ok": True}


@app.post("/api/rooms/{code}/new-game")
def new_game(code: str, req: PlayerRequest):
    room_or_404(code).game.new_game(req.player_id)
    return {"ok": True}


@app.post("/api/rooms/{code}/buzz")
def buzz(code: str, req: BuzzRequest):
    room_or_404(code).game.buzz(req.player_id, req.claim)
    return {"ok": True}


@app.post("/api/rooms/{code}/pass")
def pass_round(code: str, req: PlayerRequest):
    room_or_404(code).game.pass_round(req.player_id)
    return {"ok": True}


@app.post("/api/rooms/{code}/judge")
def judge(code: str, req: JudgeRequest):
    room_or_404(code).game.judge(req.player_id, req.correct)
    return {"ok": True}


# The "Now playing" tab: the host's own Spotify. Hidden while their room has a round on.


@app.get("/api/now-playing")
def now_playing(host: CurrentHost):
    if host.room and host.room.game.round_active():
        return {"hidden": True}
    return {"hidden": False, **host.music.now_playing()}


@app.get("/api/devices")
def devices(host: CurrentHost):
    return {"devices": host.music.devices()}


@app.get("/api/lyrics")
def get_lyrics(track_id: str, host: CurrentHost):
    if not TRACK_ID_RE.match(track_id):
        raise HTTPException(400, "Not a Spotify track id")
    require_no_round(host)
    if (hit := lyrics.cached(track_id)) is not None:
        return hit
    t = host.music.track(track_id)
    return lyrics.get(track_id, t["artists"], t["name"], t["album"], t["duration_ms"])


@app.get("/api/original")
def get_original(track_id: str, host: CurrentHost):
    """The song's first studio release, when a compilation or later edition is playing; null otherwise."""
    if not TRACK_ID_RE.match(track_id):
        raise HTTPException(400, "Not a Spotify track id")
    require_no_round(host)
    return {"original": host.music.original(track_id)}


@app.post("/api/play-in-album")
def play_in_album(req: PlayInAlbumRequest, host: CurrentHost):
    require_no_round(host)
    host.music.play_in_album(req.track_uri, req.album_uri)
    return {"ok": True}


@app.get("/api/artist")
def get_artist(host: CurrentHost, name: str = Query(min_length=1, max_length=200)):
    """Genres, where from, active years and members (MusicBrainz), and a bio (Genius)."""
    require_no_round(host)  # facts about the artist narrow down the answer
    facts = musicbrainz.artist(name)
    if facts is None:
        raise HTTPException(502, "MusicBrainz didn't answer, try again")
    try:
        bio = lyrics.artist_bio(name)
    except (requests.RequestException, KeyError, ValueError):
        bio = None  # the facts are still worth showing
    return {"name": name, **facts, **(bio or {})}


@app.get("/api/genre")
def describe_genre(_: CurrentHost, name: str = Query(min_length=1, max_length=100)):
    try:
        info = genre_info.describe(name)
    except (requests.RequestException, KeyError, ValueError):
        raise HTTPException(502, "Wikipedia didn't answer, try again") from None
    if info is None:
        raise HTTPException(404, f"No Wikipedia article found for {name}")
    return info


@app.post("/api/player/{action}")
def player(action: Literal["play-pause", "next", "previous"], host: CurrentHost):
    require_no_round(host)
    if action == "play-pause":
        host.music.play_pause()
    else:
        host.music.skip(forward=action == "next")
    return {"ok": True}


@app.post("/api/seek")
def seek(req: SeekRequest, host: CurrentHost):
    require_no_round(host)
    host.music.seek(req.position_ms)
    return {"ok": True}


@app.post("/api/transfer")
def transfer(req: TransferRequest, host: CurrentHost):
    require_no_round(host)
    host.music.transfer(req.device_id)
    return {"ok": True}


# Built frontend (present in the Docker image); mounted last so /api routes win.
if os.path.isdir("static"):
    app.mount("/", StaticFiles(directory="static", html=True), name="static")
