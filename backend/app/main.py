"""The app: services built once at startup, the API routers, and the built frontend."""

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.errors import AppError, app_error_handler
from app.routers import auth, now_playing, rooms
from app.services.artists import GenreInfo, MusicBrainz
from app.services.cache import Store
from app.services.hosts import Hosts
from app.services.lyrics import Lyrics


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    # Looked-up lyrics, artists, genres, original versions and login sessions, kept across restarts.
    store = Store(settings.cache_path)
    hosts = Hosts(settings.token_dir, store)
    hosts.load()  # hosts stay logged in across restarts; rooms don't
    app.state.settings = settings
    app.state.hosts = hosts
    app.state.lyrics = Lyrics(settings.genius_token, store=store)
    app.state.musicbrainz = MusicBrainz(store=store)
    app.state.genre_info = GenreInfo(store=store)
    yield


app = FastAPI(lifespan=lifespan)
app.add_exception_handler(AppError, app_error_handler)
app.include_router(auth.router)
app.include_router(rooms.router)
app.include_router(now_playing.router)

# Built frontend (present in the Docker image); mounted last so /api routes win.
if os.path.isdir("static"):
    app.mount("/", StaticFiles(directory="static", html=True), name="static")
