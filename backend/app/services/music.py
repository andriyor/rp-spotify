"""Plays tracks on a Spotify Connect device through the Spotify Web API."""

import random
import re
import threading
import time

import requests
import spotipy
from spotipy.oauth2 import SpotifyOauthError

from app.errors import AppError
from app.services.cache import MISS, Cache, Store
from app.services.text import clean_title, normalize

# Every open Now playing page polls; within this window they all share one Spotify request.
NOW_PLAYING_TTL_S = 2.0

SPOTIFY_ERRORS = (spotipy.SpotifyException, SpotifyOauthError, requests.RequestException)


# Recordings other than the studio one; a remaster is the same recording, so it isn't listed.
OTHER_RECORDING = re.compile(
    r"\b(live|demo|take|mix|remix|edit|version|acoustic|instrumental|karaoke|session|rehearsal)\b", re.I
)
# Same song, but a few seconds longer or shorter (fades, silence) still counts.
SAME_LENGTH_MS = 20_000


def pick_original(playing: dict, found: list[dict]) -> dict | None:
    """The first studio release of the song playing among Spotify search results, or None if it's the one playing.

    Prefers albums and singles over compilations, then the earliest release date.
    """
    title, artist = normalize(clean_title(playing["name"])), playing["artists"][0]["name"].lower()
    # An "Extended Mix" playing matches other copies of that mix, but not an edit or a remix.
    version = lambda t: {w.lower() for w in OTHER_RECORDING.findall(t["name"])}  # noqa: E731

    def same_song(t: dict) -> bool:
        return (
            normalize(clean_title(t["name"])) == title
            and t["artists"][0]["name"].lower() == artist
            and version(t) <= version(playing)
            and not re.search(r"\blive\b", t["album"]["name"], re.I)
            and abs(t["duration_ms"] - playing["duration_ms"]) <= SAME_LENGTH_MS
        )

    candidates = [t for t in found if same_song(t)] + [playing]
    best = min(candidates, key=lambda t: (t["album"].get("album_type") == "compilation", t["album"]["release_date"]))
    if best["album"]["id"] == playing["album"]["id"]:
        return None
    return {
        "name": best["name"],
        "album": best["album"]["name"],
        "year": best["album"]["release_date"][:4],
        "uri": best["uri"],
        "album_uri": best["album"]["uri"],
    }


def track_info(t: dict) -> dict:
    return {
        "name": t["name"],
        "artists": ", ".join(a["name"] for a in t["artists"]),
        "image": (t["album"]["images"] or [{}])[0].get("url"),
        "uri": t["uri"],
    }


class SpotifyMusic:
    def __init__(self, sp: spotipy.Spotify, clock=time.monotonic, store: Store | None = None):
        self.sp = sp
        self.originals = Cache("original", 500, store)
        self.clock = clock
        self.np_lock = threading.Lock()
        self.np_cache: tuple[float, dict] | None = None  # (fetched at, now_playing result)
        self.device_id: str | None = None  # device used for the current round (pause/resume target)
        self.selected: dict | None = None  # {"id", "name"} picked by a player; None: use the active device
        self.playlist_id: str | None = None
        self.tracks: list[dict] | None = None  # None: playlist not readable, Spotify shuffles instead
        self.queue: list[dict] = []
        self.last_uri: str | None = None
        # The last song Spotify reported, and the album or playlist it played from.
        # shortcut: memory only, so a restart during a long pause shows nothing; save it in Store if that bites.
        self.last_played: dict | None = None

    def _call(self, fn, *args, **kwargs):
        try:
            return fn(*args, **kwargs)
        except SPOTIFY_ERRORS as e:
            raise AppError(502, f"Spotify error: {getattr(e, 'msg', e)}") from e

    def devices(self) -> list[dict]:
        return [
            {"id": d["id"], "name": d["name"], "type": d.get("type", ""), "is_restricted": bool(d.get("is_restricted"))}
            for d in self._call(self.sp.devices)["devices"]
            if d.get("id")  # restricted devices may come without an id and can't be targeted
        ]

    def select(self, device_id: str) -> str:
        for d in self.devices():
            if d["id"] == device_id:
                if d["is_restricted"]:
                    raise AppError(400, f"{d['name']} can't be controlled remotely")
                self.selected = {"id": d["id"], "name": d["name"]}
                return d["name"]
        raise AppError(404, "That device isn't available any more. Refresh the list.")

    def _device(self) -> str:
        devices = self._call(self.sp.devices)["devices"]
        if self.selected:
            if any(d.get("id") == self.selected["id"] for d in devices):
                self.device_id = self.selected["id"]
                return self.device_id
            raise AppError(404, f"{self.selected['name']} is offline. Open Spotify on it or pick another speaker.")
        for d in devices:
            if d.get("is_active") and d.get("id") and not d.get("is_restricted"):
                self.device_id = d["id"]
                return d["id"]
        raise AppError(409, "Pick a speaker in Game settings first.")

    def load(self, playlist_id: str) -> str:
        try:
            name = self.sp.playlist(playlist_id, fields="name")["name"]
        except spotipy.SpotifyException as e:
            # Spotify-owned playlists (37i9dQZF1...) 404 for API apps but still play fine via shuffle.
            if e.http_status not in (403, 404):
                raise AppError(502, f"Spotify error: {e.msg}") from e
            self.playlist_id, self.tracks, self.queue, self.last_uri = playlist_id, None, [], None
            return "Spotify playlist"
        except SPOTIFY_ERRORS as e:
            raise AppError(502, f"Spotify error: {e}") from e
        tracks: list[dict] | None = []
        try:
            page = self.sp.playlist_items(playlist_id, limit=50, additional_types=("track",))
            while page:
                for it in page["items"]:
                    t = it.get("item") or it.get("track")  # field renamed to "item" in the Feb 2026 API
                    if t and t.get("type") == "track" and not it.get("is_local") and t.get("uri"):
                        tracks.append(t)
                page = self.sp.next(page) if page.get("next") else None
        except spotipy.SpotifyException as e:
            # Tracks are only readable for playlists you own or collaborate on.
            if e.http_status not in (403, 404):
                raise AppError(502, f"Spotify error: {e.msg}") from e
            tracks = None
        except SPOTIFY_ERRORS as e:
            raise AppError(502, f"Spotify error: {e}") from e
        if tracks == []:
            raise AppError(400, "This playlist has no playable tracks")
        self.playlist_id, self.tracks, self.queue, self.last_uri = playlist_id, tracks, [], None
        return name

    def next_track(self) -> dict:
        device = self._device()
        if self.tracks:
            if not self.queue:
                self.queue = random.sample(self.tracks, len(self.tracks))  # no repeats until all were played
            t = self.queue.pop()
            self._call(self.sp.start_playback, device_id=device, uris=[t["uri"]])
            self.last_uri = t["uri"]
            return track_info(t)

        context = f"spotify:playlist:{self.playlist_id}"
        cur = self._call(self.sp.current_playback)
        if cur and (cur.get("device") or {}).get("id") == device and (cur.get("context") or {}).get("uri") == context:
            self._call(self.sp.next_track, device_id=device)
        else:
            self._call(self.sp.transfer_playback, device, force_play=False)
            self._call(self.sp.shuffle, True, device_id=device)
            self._call(self.sp.start_playback, device_id=device, context_uri=context)
        # Spotify picked the track; read it back once the new one is playing.
        for _ in range(12):
            time.sleep(0.5)
            cur = self._call(self.sp.current_playback)
            item = (cur or {}).get("item")
            if (
                item
                and item.get("type") == "track"
                and item["uri"] != self.last_uri
                and (cur.get("context") or {}).get("uri") == context
                and cur.get("progress_ms", 0) < 10_000
            ):
                self.last_uri = item["uri"]
                return track_info(item)
        raise AppError(502, "Spotify didn't report the new track, try again")

    def pause(self):
        self._call(self.sp.pause_playback, device_id=self.device_id)

    def resume(self):
        self._call(self.sp.start_playback, device_id=self.device_id)

    # The "Now playing" tab: follows and controls whatever the account plays, on any device.

    def now_playing(self) -> dict:
        with self.np_lock:  # pages polling at the same moment wait for one request instead of each sending one
            if self.np_cache and self.clock() - self.np_cache[0] < NOW_PLAYING_TTL_S:
                return self.np_cache[1]
            result = self._fetch_now_playing()
            self.np_cache = (self.clock(), result)
            return result

    def _changed(self):
        """After a control, the next now_playing asks Spotify again instead of showing the old state."""
        self.np_cache = None

    def _fetch_now_playing(self) -> dict:
        p = self._call(self.sp.current_playback) or {}
        item = p.get("item") if p.get("currently_playing_type", "track") == "track" else None
        device = p.get("device") or {}
        result = {
            "is_playing": bool(p.get("is_playing")),
            "progress_ms": p.get("progress_ms") or 0,
            "device": {"id": device["id"], "name": device["name"], "type": device.get("type", "")}
            if device.get("id")
            else None,
            "track": item
            and {
                "id": item["id"],
                "name": item["name"],
                "artists": [a["name"] for a in item["artists"]],
                "album": item["album"]["name"],
                # The album's release, so a remaster shows the remaster's year.
                "year": (item["album"].get("release_date") or "")[:4] or None,
                "image": (item["album"]["images"] or [{}])[0].get("url"),
                "duration_ms": item["duration_ms"],
            },
        }
        if result["track"]:
            self.last_played = {"result": result, "context": (p.get("context") or {}).get("uri")}
        elif not result["device"] and self.last_played:
            # Paused for long, Spotify drops the session and reports nothing: keep showing the song, paused.
            return {**self.last_played["result"], "is_playing": False}
        return result

    def original(self, track_id: str) -> dict | None:
        """The song's first studio release on Spotify when something else is playing (a compilation, a reissue)."""
        if (hit := self.originals.get(track_id)) is not MISS:
            return hit
        t = self._call(self.sp.track, track_id)
        query = f'track:"{clean_title(t["name"])}" artist:"{t["artists"][0]["name"]}"'
        # shortcut: development-mode apps get at most 10 results, so a song released very often may miss its original.
        found = self._call(self.sp.search, query, type="track", limit=10)["tracks"]["items"]
        result = pick_original(t, found)
        self.originals.put(track_id, result)
        return result

    def play_in_album(self, track_uri: str, album_uri: str):
        """Start a track within its album, so the album plays on after it."""
        self._call(self.sp.start_playback, context_uri=album_uri, offset={"uri": track_uri})
        self._changed()

    def track(self, track_id: str) -> dict:
        t = self._call(self.sp.track, track_id)
        return {
            "artists": [a["name"] for a in t["artists"]],
            "name": t["name"],
            "album": t["album"]["name"],
            "duration_ms": t["duration_ms"],
        }

    def play_pause(self):
        cur = self._call(self.sp.current_playback)
        if (cur or {}).get("is_playing"):
            self._call(self.sp.pause_playback)
        elif not cur and self.last_played:
            self._resume_last()
        else:
            self._call(self.sp.start_playback)
        self._changed()

    def _resume_last(self):
        """No session left (a long pause): start the last song again where it stopped, on its speaker."""
        r, context = self.last_played["result"], self.last_played["context"]
        uri = f"spotify:track:{r['track']['id']}"
        # Within its album or playlist, the next song follows as before; other contexts can't start at a track.
        where = (
            {"context_uri": context, "offset": {"uri": uri}}
            if context and context.split(":")[1] in ("album", "playlist")
            else {"uris": [uri]}
        )
        device_id = (r["device"] or {}).get("id")
        self._call(self.sp.start_playback, device_id=device_id, position_ms=r["progress_ms"], **where)

    def skip(self, forward: bool):
        self._call(self.sp.next_track if forward else self.sp.previous_track)
        self._changed()

    def seek(self, position_ms: int):
        self._call(self.sp.seek_track, position_ms)
        self._changed()

    def transfer(self, device_id: str):
        self._call(self.sp.transfer_playback, device_id, force_play=True)
        self._changed()
