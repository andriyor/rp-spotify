"""Artist facts and genres from MusicBrainz, and genre descriptions from Wikipedia.

Spotify no longer returns genres to development-mode apps, so these come from open sources.
"""

import threading
import time
from collections import OrderedDict
from urllib.parse import quote

import requests

from lyrics import normalize

MUSICBRAINZ = "https://musicbrainz.org/ws/2"
# MusicBrainz asks every client for at most one request per second and a User-Agent in exactly the form
# "Name/version ( contact )"; without the version it answers 503.
HEADERS = {"User-Agent": "spotify-guess/0.1 ( https://github.com/andriyor/spotify-guess )"}
MIN_INTERVAL_S = 1.0
TIMEOUT = 8
CACHE_SIZE = 500
TOP = 3
TRIES = 3


class MusicBrainz:
    def __init__(self, session: requests.Session | None = None, sleep=time.sleep, clock=time.monotonic):
        self.http = session or requests.Session()
        self.sleep, self.clock = sleep, clock
        self.lock = threading.Lock()
        self.last_call = -MIN_INTERVAL_S
        self.cache: OrderedDict[str, list[str]] = OrderedDict()

    def _get(self, path: str, **params) -> dict:
        for attempt in range(TRIES):
            with self.lock:  # keeps requests a second apart even when several pages ask at once
                wait = self.last_call + MIN_INTERVAL_S - self.clock()
                if wait > 0:
                    self.sleep(wait)
                self.last_call = self.clock()
                r = self.http.get(f"{MUSICBRAINZ}{path}", params={**params, "fmt": "json"}, headers=HEADERS, timeout=TIMEOUT)
            # 503 is MusicBrainz being busy or rate limiting; the next try comes a second later.
            if r.status_code != 503 or attempt == TRIES - 1:
                break
        r.raise_for_status()
        return r.json()

    def artist(self, name: str) -> dict | None:
        """Genres (top three by votes), type, where from, active years and band members.

        {} if MusicBrainz doesn't know the artist, None if the lookup failed (not cached, so asking again retries).
        """
        key = normalize(name)
        if key in self.cache:
            self.cache.move_to_end(key)
            return self.cache[key]
        try:
            query = 'artist:"{}"'.format(name.replace("\\", "\\\\").replace('"', '\\"'))
            found = self._get("/artist/", query=query, limit=5)["artists"]
            # Only an exact name match: a near miss would show another band's facts.
            match = next((a for a in found if normalize(a["name"]) == key and a.get("score", 0) >= 90), None)
            info = {}
            if match:
                a = self._get(f"/artist/{match['id']}", inc="genres+artist-rels")
                ranked = sorted(a.get("genres", []), key=lambda g: -g.get("count", 0))
                life = a.get("life-span") or {}
                info = {
                    "genres": [g["name"] for g in ranked[:TOP]],
                    "type": a.get("type"),  # "Group", "Person", ...
                    "area": (a.get("area") or {}).get("name"),
                    "begin_area": (a.get("begin-area") or {}).get("name"),
                    "begin": life.get("begin"),
                    "end": life.get("end"),
                    "ended": bool(life.get("ended")),
                    "musicbrainz_url": f"https://musicbrainz.org/artist/{match['id']}",
                    "members": [
                        {"name": r["artist"]["name"], "begin": r.get("begin"), "end": r.get("end"), "ended": bool(r.get("ended"))}
                        for r in a.get("relations", [])
                        if r.get("type") == "member of band" and r.get("direction") == "backward"
                    ],
                }
        except (requests.RequestException, KeyError, ValueError):
            return None
        self.cache[key] = info
        if len(self.cache) > CACHE_SIZE:
            self.cache.popitem(last=False)
        return info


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
