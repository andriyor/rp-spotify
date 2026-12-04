"""An artist's genres from MusicBrainz (Spotify no longer returns genres to development-mode apps)."""

import threading
import time
from collections import OrderedDict
from urllib.parse import quote

import requests

from lyrics import normalize

MUSICBRAINZ = "https://musicbrainz.org/ws/2"
# MusicBrainz asks every client for a descriptive User-Agent and at most one request per second.
HEADERS = {"User-Agent": "spotify-guess (https://github.com/andriyor/spotify-guess)"}
MIN_INTERVAL_S = 1.0
TIMEOUT = 8
CACHE_SIZE = 500
TOP = 3


class Genres:
    def __init__(self, session: requests.Session | None = None, sleep=time.sleep, clock=time.monotonic):
        self.http = session or requests.Session()
        self.sleep, self.clock = sleep, clock
        self.lock = threading.Lock()
        self.last_call = -MIN_INTERVAL_S
        self.cache: OrderedDict[str, list[str]] = OrderedDict()

    def _get(self, path: str, **params) -> dict:
        with self.lock:  # keeps requests a second apart even when several pages ask at once
            wait = self.last_call + MIN_INTERVAL_S - self.clock()
            if wait > 0:
                self.sleep(wait)
            self.last_call = self.clock()
            r = self.http.get(f"{MUSICBRAINZ}{path}", params={**params, "fmt": "json"}, headers=HEADERS, timeout=TIMEOUT)
        r.raise_for_status()
        return r.json()

    def for_artist(self, name: str) -> list[str] | None:
        """Up to three of the artist's most-voted genres; [] if MusicBrainz doesn't know the artist, None if it failed."""
        key = normalize(name)
        if key in self.cache:
            self.cache.move_to_end(key)
            return self.cache[key]
        try:
            query = 'artist:"{}"'.format(name.replace("\\", "\\\\").replace('"', '\\"'))
            found = self._get("/artist/", query=query, limit=5)["artists"]
            # Only an exact name match: a near miss would show another band's genres.
            artist = next((a for a in found if normalize(a["name"]) == key and a.get("score", 0) >= 90), None)
            genres = []
            if artist:
                full = self._get(f"/artist/{artist['id']}", inc="genres")
                ranked = sorted(full.get("genres", []), key=lambda g: -g.get("count", 0))
                genres = [g["name"] for g in ranked[:TOP]]
        except (requests.RequestException, KeyError, ValueError):
            return None  # not cached, so asking again retries
        self.cache[key] = genres
        if len(self.cache) > CACHE_SIZE:
            self.cache.popitem(last=False)
        return genres


WIKIDATA = "https://www.wikidata.org/w/api.php"
WIKIPEDIA_SUMMARY = "https://en.wikipedia.org/api/rest_v1/page/summary/"
# A Wikidata hit only counts if its description says it's music: "rock" must not find the stone.
MUSIC_WORDS = ("genre", "music", "style")


class GenreInfo:
    """A genre's short description: Wikidata finds the genre, its English Wikipedia article gives the summary."""

    def __init__(self, session: requests.Session | None = None):
        self.http = session or requests.Session()
        self.cache: OrderedDict[str, dict | None] = OrderedDict()

    def _json(self, url: str, **params) -> dict:
        r = self.http.get(url, params=params, headers=HEADERS, timeout=TIMEOUT)
        r.raise_for_status()
        return r.json()

    def describe(self, name: str) -> dict | None:
        """{"name", "summary", "url"}, or None when Wikipedia has no article for it. Raises on network errors."""
        key = normalize(name)
        if key in self.cache:
            self.cache.move_to_end(key)
            return self.cache[key]
        found = self._json(WIKIDATA, action="wbsearchentities", search=name, language="en", type="item", limit=7, format="json")
        item = next(
            (x for x in found.get("search", []) if any(w in (x.get("description") or "").lower() for w in MUSIC_WORDS)),
            None,
        )
        info = None
        if item:
            entity = self._json(WIKIDATA, action="wbgetentities", ids=item["id"], props="sitelinks/urls", sitefilter="enwiki", format="json")
            link = entity["entities"][item["id"]].get("sitelinks", {}).get("enwiki")
            if link:
                page = self._json(WIKIPEDIA_SUMMARY + quote(link["title"].replace(" ", "_"), safe=""))
                if page.get("extract"):
                    info = {"name": name, "summary": page["extract"], "url": link.get("url")}
        self.cache[key] = info
        if len(self.cache) > CACHE_SIZE:
            self.cache.popitem(last=False)
        return info
