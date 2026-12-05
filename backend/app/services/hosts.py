"""Hosts log in with Spotify and play on their own speakers; each has one room that guests join by its code."""

import os
import re
import secrets
import threading
from dataclasses import dataclass

import spotipy
from spotipy.cache_handler import CacheFileHandler, MemoryCacheHandler
from spotipy.oauth2 import SpotifyOAuth

from app.services.cache import MISS, Store
from app.services.game import Game
from app.services.music import SpotifyMusic

# What every saved token has. spotipy drops a saved token missing any of these (and then prompts on stdin), so a
# scope added later goes in LOGIN_SCOPE only: hosts get it at their next login, and old tokens keep working.
SCOPE = "user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative"
LOGIN_SCOPE = SCOPE + " user-library-read"  # saved albums


def oauth(cache_handler, scope: str = SCOPE) -> SpotifyOAuth:
    # Reads SPOTIPY_CLIENT_ID / SPOTIPY_CLIENT_SECRET / SPOTIPY_REDIRECT_URI from env.
    return SpotifyOAuth(scope=scope, cache_handler=cache_handler, open_browser=False)


def exchange(code: str) -> tuple[dict, dict]:
    """Spotify's login code -> (token, the account's profile)."""
    token = oauth(MemoryCacheHandler(), LOGIN_SCOPE).get_access_token(code, as_dict=True, check_cache=False)
    return token, spotipy.Spotify(auth=token["access_token"]).current_user()


@dataclass
class Room:
    code: str
    host_id: str
    game: Game


@dataclass
class Host:
    user_id: str
    name: str
    music: SpotifyMusic
    image: str | None = None  # Spotify profile picture
    room: Room | None = None


class Hosts:
    def __init__(self, token_dir: str, store: Store, exchange=exchange):
        self.token_dir, self.store, self.exchange = token_dir, store, exchange
        os.makedirs(token_dir, exist_ok=True)
        self.lock = threading.Lock()
        self.by_id: dict[str, Host] = {}
        self.rooms: dict[str, Room] = {}

    def _token_file(self, user_id: str) -> str:
        return os.path.join(self.token_dir, re.sub(r"[^\w.-]", "_", user_id) + ".json")

    def _spotify(self, user_id: str) -> spotipy.Spotify:
        """A client on the host's own token file, which spotipy refreshes as it goes."""
        return spotipy.Spotify(auth_manager=oauth(CacheFileHandler(self._token_file(user_id))))

    def _host(self, user_id: str, name: str, image: str | None = None) -> Host:
        if user_id not in self.by_id:
            self.by_id[user_id] = Host(user_id, name, SpotifyMusic(self._spotify(user_id), store=self.store))
        host = self.by_id[user_id]
        host.name, host.image = name, image
        return host

    def load(self):
        """Hosts who logged in before a restart stay logged in; their rooms, like games, don't survive it."""
        with self.lock:
            for f in os.listdir(self.token_dir):
                if f.endswith(".json"):
                    user_id = f.removesuffix(".json")
                    profile = self.store.get("host", user_id)
                    # Saved before profile pictures were kept: just the name.
                    profile = (
                        {"name": profile} if isinstance(profile, str) else profile if isinstance(profile, dict) else {}
                    )
                    self._host(user_id, profile.get("name") or user_id, profile.get("image"))

    def authorize_url(self, state: str) -> str:
        return oauth(MemoryCacheHandler(), LOGIN_SCOPE).get_authorize_url(state=state)

    def login(self, code: str) -> str:
        """Finish a Spotify login: keep the host's token and return a new session id for their browser."""
        token, me = self.exchange(code)
        user_id, name = me["id"], me.get("display_name") or me["id"]
        image = next((i["url"] for i in me.get("images") or [] if i.get("url")), None)
        CacheFileHandler(self._token_file(user_id)).save_token_to_cache(token)
        with self.lock:
            self._host(user_id, name, image)
        self.store.put("host", user_id, {"name": name, "image": image})
        session = secrets.token_urlsafe(32)
        self.store.put("session", session, user_id)  # sessions last as long as the store keeps rows (30 days)
        return session

    def by_session(self, session: str | None) -> Host | None:
        user_id = self.store.get("session", session) if session else MISS
        return None if user_id is MISS else self.by_id.get(user_id)

    def logout(self, session: str):
        self.store.delete("session", session)

    def new_room(self, host: Host) -> Room:
        """A fresh game with a new link; the host's old room and its link end."""
        with self.lock:
            if host.room:
                self.rooms.pop(host.room.code, None)
            host.room = Room(secrets.token_urlsafe(8), host.user_id, Game(host.music))
            self.rooms[host.room.code] = host.room
            return host.room

    def room(self, code: str) -> Room | None:
        return self.rooms.get(code)
