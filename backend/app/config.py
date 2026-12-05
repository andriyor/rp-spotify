"""Settings from the environment, and from a .env file in local development."""

import os
from dataclasses import dataclass

from dotenv import load_dotenv

# spotipy reads SPOTIPY_CLIENT_ID, SPOTIPY_CLIENT_SECRET and SPOTIPY_REDIRECT_URI from the environment itself.
load_dotenv()


@dataclass(frozen=True)
class Settings:
    cache_path: str
    token_dir: str
    genius_token: str | None
    # Cookies only over https when the site is served over https (the Pi's domain); local development is plain http.
    secure_cookies: bool


def get_settings() -> Settings:
    return Settings(
        cache_path=os.getenv("CACHE_PATH", ".cache.db"),
        token_dir=os.getenv("TOKEN_DIR", ".tokens"),
        genius_token=os.getenv("GENIUS_TOKEN"),
        secure_cookies=os.getenv("SPOTIPY_REDIRECT_URI", "").startswith("https://"),
    )
