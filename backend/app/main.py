import os
import re
from typing import Literal

import requests
import spotipy
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from spotipy.oauth2 import CacheFileHandler, SpotifyOAuth

from app.cache import Store
from app.game import Claim, Game, GameError
from app.genres import GenreInfo, MusicBrainz
from app.lyrics import Lyrics
from app.music import SpotifyMusic

load_dotenv()

SCOPE = "user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative"

# Reads SPOTIPY_CLIENT_ID / SPOTIPY_CLIENT_SECRET / SPOTIPY_REDIRECT_URI from env.
auth = SpotifyOAuth(
    scope=SCOPE, cache_handler=CacheFileHandler(os.getenv("TOKEN_PATH", ".spotify_token")), open_browser=False
)
sp = spotipy.Spotify(auth_manager=auth)
# Looked-up lyrics, artists, genres and original versions, kept across restarts (next to the Spotify token in Docker).
store = Store(os.getenv("CACHE_PATH", ".cache.db"))
music = SpotifyMusic(sp, store=store)
game = Game(music)
lyrics = Lyrics(os.getenv("GENIUS_TOKEN"), store=store)
musicbrainz = MusicBrainz(store=store)
genre_info = GenreInfo(store=store)

app = FastAPI()

TRACK_ID_RE = re.compile(r"^[A-Za-z0-9]{22}$")
PLAYLIST_RE = re.compile(
    r"^(?:spotify:playlist:|https?://open\.spotify\.com/(?:intl-[\w-]+/)?playlist/)([A-Za-z0-9]{22})(?:[/?#].*)?$"
)


def parse_playlist_id(url: str) -> str | None:
    m = PLAYLIST_RE.match(url.strip())
    return m.group(1) if m else None


def spotify_ready() -> bool:
    return bool(auth.validate_token(auth.cache_handler.get_cached_token()))


def require_spotify():
    if not spotify_ready():
        raise HTTPException(503, "The server isn't logged in to Spotify")


def require_no_round():
    if game.round_active():
        raise HTTPException(423, "A round is in progress. Lyrics come back after the answer.")


@app.exception_handler(GameError)
def game_error(_: Request, e: GameError):
    return JSONResponse({"detail": e.detail}, status_code=e.status)


@app.get("/api/login")
def login():
    return RedirectResponse(auth.get_authorize_url())


@app.get("/api/callback")
def callback(code: str | None = None, error: str | None = None):
    if not code:  # Spotify sends ?error=... when the login is refused or fails on its side
        raise HTTPException(400, f"Spotify login failed: {error or 'no code returned'}. Try /api/login again.")
    auth.get_access_token(code, as_dict=False, check_cache=False)
    return RedirectResponse("/")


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


@app.get("/api/state")
def state(player_id: str | None = None):
    return {**game.state(player_id), "spotify_ready": spotify_ready()}


@app.post("/api/join")
def join(req: JoinRequest):
    return {"player_id": game.join(req.name)}


@app.post("/api/playlist")
def set_playlist(req: PlaylistRequest):
    playlist_id = parse_playlist_id(req.url)
    if not playlist_id:
        raise HTTPException(400, "Not a Spotify playlist link")
    require_spotify()
    game.set_playlist(req.player_id, playlist_id)
    return {"ok": True}


@app.post("/api/next")
def next_round(req: PlayerRequest):
    require_spotify()
    game.next_round(req.player_id)
    return {"ok": True}


@app.get("/api/devices")
def devices():
    require_spotify()
    return {"devices": game.devices()}


@app.post("/api/device")
def set_device(req: DeviceRequest):
    require_spotify()
    game.set_device(req.player_id, req.device_id)
    return {"ok": True}


@app.post("/api/new-game")
def new_game(req: PlayerRequest):
    game.new_game(req.player_id)
    return {"ok": True}


@app.post("/api/buzz")
def buzz(req: BuzzRequest):
    game.buzz(req.player_id, req.claim)
    return {"ok": True}


@app.post("/api/pass")
def pass_round(req: PlayerRequest):
    game.pass_round(req.player_id)
    return {"ok": True}


@app.post("/api/judge")
def judge(req: JudgeRequest):
    game.judge(req.player_id, req.correct)
    return {"ok": True}


# The "Now playing" tab. Hidden while a round runs, so it can't give the answer away.


@app.get("/api/now-playing")
def now_playing():
    require_spotify()
    if game.round_active():
        return {"hidden": True}
    return {"hidden": False, **music.now_playing()}


@app.get("/api/lyrics")
def get_lyrics(track_id: str):
    if not TRACK_ID_RE.match(track_id):
        raise HTTPException(400, "Not a Spotify track id")
    require_spotify()
    require_no_round()
    if (hit := lyrics.cached(track_id)) is not None:
        return hit
    t = music.track(track_id)
    return lyrics.get(track_id, t["artists"], t["name"], t["album"], t["duration_ms"])


@app.get("/api/original")
def get_original(track_id: str):
    """The song's first studio release, when a compilation or later edition is playing; null otherwise."""
    if not TRACK_ID_RE.match(track_id):
        raise HTTPException(400, "Not a Spotify track id")
    require_spotify()
    require_no_round()
    return {"original": music.original(track_id)}


@app.post("/api/play-in-album")
def play_in_album(req: PlayInAlbumRequest):
    require_spotify()
    require_no_round()
    music.play_in_album(req.track_uri, req.album_uri)
    return {"ok": True}


@app.get("/api/artist")
def get_artist(name: str = Query(min_length=1, max_length=200)):
    """Genres, where from, active years and members (MusicBrainz), and a bio (Genius)."""
    require_no_round()  # facts about the artist narrow down the answer
    facts = musicbrainz.artist(name)
    if facts is None:
        raise HTTPException(502, "MusicBrainz didn't answer, try again")
    try:
        bio = lyrics.artist_bio(name)
    except (requests.RequestException, KeyError, ValueError):
        bio = None  # the facts are still worth showing
    return {"name": name, **facts, **(bio or {})}


@app.get("/api/genre")
def describe_genre(name: str = Query(min_length=1, max_length=100)):
    try:
        info = genre_info.describe(name)
    except (requests.RequestException, KeyError, ValueError):
        raise HTTPException(502, "Wikipedia didn't answer, try again") from None
    if info is None:
        raise HTTPException(404, f"No Wikipedia article found for {name}")
    return info


@app.post("/api/player/{action}")
def player(action: Literal["play-pause", "next", "previous"]):
    require_spotify()
    require_no_round()
    if action == "play-pause":
        music.play_pause()
    else:
        music.skip(forward=action == "next")
    return {"ok": True}


@app.post("/api/seek")
def seek(req: SeekRequest):
    require_spotify()
    require_no_round()
    music.seek(req.position_ms)
    return {"ok": True}


@app.post("/api/transfer")
def transfer(req: TransferRequest):
    require_spotify()
    require_no_round()
    music.transfer(req.device_id)
    return {"ok": True}


# Built frontend (present in the Docker image); mounted last so /api routes win.
if os.path.isdir("static"):
    app.mount("/", StaticFiles(directory="static", html=True), name="static")
