"""Synced lyrics from LRCLIB, with Genius annotations matched to their lines."""

import difflib
import re
import unicodedata
import requests
import yaml

from app.cache import MISS, Cache, Store

LRCLIB = "https://lrclib.net/api"
GENIUS = "https://api.genius.com"
HEADERS = {"User-Agent": "spotify-guess"}
TIMEOUT = 8
CACHE_SIZE = 100
MAX_REFERENT_PAGES = 5
# Genius marks community annotations nobody has checked as "unreviewed"; only show checked ones.
SHOWN_CLASSIFICATIONS = {"accepted", "verified"}

MAX_RELATED = 10
# Strict 11-character id: it ends up in an iframe URL.
YOUTUBE_ID = re.compile(r"(?:youtube\.com/watch\?(?:.*&)?v=|youtu\.be/)([\w-]{11})(?![\w-])")
RELATION_LABELS = {
    "samples": "Samples",
    "sampled_in": "Sampled in",
    "interpolates": "Interpolates",
    "interpolated_by": "Interpolated by",
    "cover_of": "Cover of",
    "covered_by": "Covered by",
    "remix_of": "Remix of",
    "remixed_by": "Remixed by",
    "live_version_of": "Live version of",
    "performed_live_as": "Performed live as",
}
# Translations are separate Genius pages of the same lyrics, not other music.
HIDDEN_RELATIONS = {"translations", "translation_of", "unknown"}

LRC_TAG = re.compile(r"\[(\d+):(\d+(?:\.\d+)?)\]")
# LRC marks an instrumental break with a blank line; LRCLIB's word-timed file doesn't, so a pause this long gets one.
INSTRUMENTAL_GAP_MS = 10_000


def parse_lrc(text: str) -> list[dict]:
    """Turn LRC text into lines sorted by time; a line with several tags repeats at each time."""
    lines = []
    for raw in text.splitlines():
        tags = LRC_TAG.findall(raw)
        if not tags:
            continue
        words = LRC_TAG.sub("", raw).strip()
        lines += [{"t_ms": round((int(m) * 60 + float(s)) * 1000), "text": words} for m, s in tags]
    return sorted(lines, key=lambda line: line["t_ms"])


def parse_lyricsfile(text: str) -> list[dict] | None:
    """Lines with each word's start time from LRCLIB's word-timed lyrics file (YAML); None if it can't be read."""
    try:
        rows = sorted(yaml.safe_load(text)["lines"], key=lambda row: row["start_ms"])
        lines = []
        for row, after in zip(rows, rows[1:] + [None]):
            words = [{"t_ms": int(w["start_ms"]), "text": str(w["text"])} for w in row.get("words") or []]
            lines.append({"t_ms": int(row["start_ms"]), "text": str(row["text"]).strip(), "words": words})
            end = row.get("end_ms")
            if after and end is not None and after["start_ms"] - end >= INSTRUMENTAL_GAP_MS:
                lines.append({"t_ms": int(end), "text": ""})
        return lines or None
    except (yaml.YAMLError, KeyError, TypeError, ValueError, AttributeError):
        return None


def normalize(text: str) -> str:
    """Lowercase, accent-free, punctuation-free text for comparing lyric lines."""
    text = unicodedata.normalize("NFKD", text.casefold())
    text = "".join(c for c in text if not unicodedata.combining(c))
    return " ".join(re.sub(r"[^\w\s]", " ", text).split())


def clean_title(title: str) -> str:
    """Drop Spotify's version suffixes: "Song (feat. X) - Remastered 2011" -> "Song"."""
    return re.sub(r"\s*[(\[].*?[)\]]", "", title).split(" - ")[0].strip()


# Share of a fragment's words that must match the lyrics, in order, for it to count as found there.
MATCH_RATIO = 0.8
BRACKETED = re.compile(r"\(.*?\)|\[.*?\]")


def _best_spans(words: list[str], fragment: list[str]) -> list[tuple[int, int]]:
    """Word ranges (first, last) where the fragment matches, best first and never overlapping."""
    n = len(fragment)
    candidates = []
    for i in range(max(1, len(words) - n + 1)):
        m = difflib.SequenceMatcher(None, fragment, words[i : i + n], autojunk=False)
        if m.ratio() >= MATCH_RATIO:
            blocks = [b for b in m.get_matching_blocks() if b.size]
            candidates.append((m.ratio(), i + blocks[0].b, i + blocks[-1].b + blocks[-1].size - 1))
    spans = []
    for _, first, last in sorted(candidates, reverse=True):
        if all(last < f or first > l for f, l in spans):
            spans.append((first, last))
    return sorted(spans)


def match_annotations(lines: list[str], referents: list[dict]) -> tuple[list[dict], list[dict]]:
    """Place each annotation on every run of lines its fragment matches; return (placed, unplaced).

    Matching is by words, so a fragment may start or end mid-line and cross line breaks, and a few
    differing words (Genius and LRCLIB transcribe separately) still match.
    """
    words, line_of = [], []
    for i, line in enumerate(lines):
        for w in normalize(line).split():
            words.append(w)
            line_of.append(i)
    placed, unplaced = [], []
    for i, ref in enumerate(referents):
        spans = []
        # Second try without the "(ooh, yeah)" ad-libs and "[Chorus]" labels Genius adds and LRCLIB often leaves out.
        for text in (ref["fragment"], BRACKETED.sub(" ", ref["fragment"])):
            fragment = normalize(text).split()
            # One or two words ("yeah", "oh no") match all over a song; such notes go to the list below.
            if len(fragment) >= 3 and (spans := _best_spans(words, fragment)):
                break
        if spans:  # a chorus annotation shows at every repeat
            placed += [
                {"id": i, "start": line_of[f], "end": line_of[l], "text": ref["text"], "url": ref["url"]}
                for f, l in spans
            ]
        else:
            unplaced.append({"id": i, "fragment": ref["fragment"], "text": ref["text"], "url": ref["url"]})
    return placed, unplaced


class Lyrics:
    """Looks up and caches lyrics and annotations per Spotify track."""

    def __init__(self, genius_token: str | None, session: requests.Session | None = None, store: Store | None = None):
        self.genius_token = genius_token
        self.http = session or requests.Session()
        self.cache = Cache("lyrics-v2", CACHE_SIZE, store)  # v2: per-word times
        self.bios = Cache("bio", CACHE_SIZE, store)

    def cached(self, track_id: str) -> dict | None:
        hit = self.cache.get(track_id)
        return None if hit is MISS else hit

    def get(self, track_id: str, artists: list[str], title: str, album: str, duration_ms: int) -> dict:
        if (hit := self.cached(track_id)) is not None:
            return hit
        failed = False
        try:
            lines, synced, lrclib_url = self._lrclib(artists[0], title, album, duration_ms / 1000)
        except requests.RequestException:
            lines, synced, lrclib_url, failed = [], False, None, True
        result = {
            "lines": lines,
            "synced": synced,
            "lrclib_url": lrclib_url,
            "annotations": [],
            "other_notes": [],
            "description": None,
            "genius_url": None,
            "credits": [],
            "released": None,
            "relations": [],
            "youtube_id": None,
        }
        if self.genius_token:
            try:
                song = self._genius_song(artists, title)
                if song:
                    placed, unplaced = match_annotations([line["text"] for line in lines], self._referents(song["id"]))
                    result |= {"annotations": placed, "other_notes": unplaced, "genius_url": song["url"]}
                    result |= self._song_details(song["id"])
            except requests.RequestException:
                failed = True
        if not failed:  # a network hiccup shouldn't stick for the rest of the session
            self.cache.put(track_id, result)
        return result

    def artist_bio(self, name: str) -> dict | None:
        """The artist's Genius bio and page, or None without a token, a match or a bio. Raises on network errors."""
        key = normalize(name)
        if not self.genius_token:
            return None
        if (hit := self.bios.get(key)) is not MISS:
            return hit
        # Genius search finds songs; the artist is the primary artist of a hit with exactly this name.
        hits = self._genius("/search", q=name)["hits"]
        artist = next(
            (h["result"]["primary_artist"] for h in hits if normalize(h["result"].get("primary_artist", {}).get("name", "")) == key),
            None,
        )
        bio = None
        if artist:
            a = self._genius(f"/artists/{artist['id']}", text_format="plain")["artist"]
            text = ((a.get("description") or {}).get("plain") or "").strip()
            if text and text != "?":
                bio = {"bio": text, "genius_artist_url": a.get("url")}
        self.bios.put(key, bio)
        return bio

    def _lrclib(self, artist: str, title: str, album: str, duration_s: float) -> tuple[list[dict], bool, str | None]:
        r = self.http.get(
            f"{LRCLIB}/get",
            params={"artist_name": artist, "track_name": title, "album_name": album, "duration": round(duration_s)},
            headers=HEADERS,
            timeout=TIMEOUT,
        )
        found = r.json() if r.status_code == 200 else None
        if not found:
            r = self.http.get(
                f"{LRCLIB}/search",
                params={"artist_name": artist, "track_name": clean_title(title)},
                headers=HEADERS,
                timeout=TIMEOUT,
            )
            r.raise_for_status()
            found = next(
                (
                    x
                    # Word-timed lyrics first, when several versions fit.
                    for x in sorted(r.json(), key=lambda x: not x.get("hasWordSync"))
                    if abs((x.get("duration") or 0) - duration_s) <= 2 and (x.get("syncedLyrics") or x.get("plainLyrics"))
                ),
                None,
            )
        if not found:
            return [], False, None
        url = f"https://lrclib.net/tracks/{found['id']}" if found.get("id") else None
        if found.get("hasWordSync") and found.get("lyricsfile") and (lines := parse_lyricsfile(found["lyricsfile"])):
            return lines, True, url
        if found.get("syncedLyrics"):
            return parse_lrc(found["syncedLyrics"]), True, url
        plain = found.get("plainLyrics") or ""
        return [{"t_ms": None, "text": line.strip()} for line in plain.splitlines()], False, url

    def _genius(self, path: str, **params) -> dict:
        r = self.http.get(
            f"{GENIUS}{path}",
            params=params,
            headers={**HEADERS, "Authorization": f"Bearer {self.genius_token}"},
            timeout=TIMEOUT,
        )
        r.raise_for_status()
        return r.json()["response"]

    def _genius_song(self, artists: list[str], title: str) -> dict | None:
        """The Genius song for this track, only when artist and title really match."""
        want_title = normalize(clean_title(title))
        want_artists = {normalize(a) for a in artists}
        for hit in self._genius("/search", q=f"{artists[0]} {clean_title(title)}")["hits"]:
            song = hit.get("result") or {}
            if hit.get("type") != "song":
                continue
            got_title = normalize(clean_title(song.get("title", "")))
            got_artist = normalize(song.get("primary_artist", {}).get("name", ""))
            if got_artist in want_artists and got_title == want_title:
                return song
        return None

    def _referents(self, song_id: int) -> list[dict]:
        out = []
        for page in range(1, MAX_REFERENT_PAGES + 1):
            refs = self._genius("/referents", song_id=song_id, text_format="plain", per_page=50, page=page)["referents"]
            for ref in refs:
                note = (ref.get("annotations") or [{}])[0]
                text = (note.get("body") or {}).get("plain", "").strip()
                if ref.get("classification") in SHOWN_CLASSIFICATIONS and text and ref.get("fragment"):
                    out.append({"fragment": ref["fragment"], "text": text, "url": note.get("url") or ref.get("url")})
            if len(refs) < 50:
                break
        return out

    def _song_details(self, song_id: int) -> dict:
        """Description, credits, original release date, and samples / covers from the Genius song page."""
        song = self._genius(f"/songs/{song_id}", text_format="plain")["song"]
        text = ((song.get("description") or {}).get("plain") or "").strip()
        names = lambda artists: [a["name"] for a in artists or [] if a.get("name")]  # noqa: E731
        credits = [("Written by", names(song.get("writer_artists"))), ("Produced by", names(song.get("producer_artists")))]
        credits += [(c.get("label", ""), names(c.get("artists"))) for c in song.get("custom_performances") or []]
        relations = [
            {
                "type": RELATION_LABELS.get(r["relationship_type"], r["relationship_type"].replace("_", " ").capitalize()),
                "songs": [{"title": x["full_title"], "url": x.get("url")} for x in r["songs"][:MAX_RELATED]],
            }
            for r in song.get("song_relationships") or []
            if r.get("songs") and r.get("relationship_type") not in HIDDEN_RELATIONS
        ]
        video = next(
            (m.group(1) for x in song.get("media") or [] if x.get("provider") == "youtube" and (m := YOUTUBE_ID.search(x.get("url") or ""))),
            None,
        )
        return {
            "description": text if text not in ("", "?") else None,
            "credits": [{"label": label, "names": n} for label, n in credits if label and n],
            # Genius's date is the song's first release, unlike Spotify's date of the edition playing.
            "released": {"date": song.get("release_date_for_display"), "year": song["release_date"][:4]}
            if song.get("release_date")
            else None,
            "relations": relations,
            "youtube_id": video if video and self._embeddable(video) else None,
        }

    def _embeddable(self, video_id: str) -> bool:
        """YouTube's oEmbed answers 4xx for a removed, private or not-embeddable video, so the page can search instead."""
        try:
            r = self.http.get(
                "https://www.youtube.com/oembed",
                params={"url": f"https://www.youtube.com/watch?v={video_id}", "format": "json"},
                headers=HEADERS,
                timeout=TIMEOUT,
            )
        except requests.RequestException:
            return True  # an outage isn't proof the video is gone; results are cached for weeks
        return not 400 <= r.status_code < 500
