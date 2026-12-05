"""Text helpers for matching songs, artists and lyric lines across Spotify, LRCLIB, Genius and MusicBrainz."""

import re
import unicodedata


def normalize(text: str) -> str:
    """Lowercase, accent-free, punctuation-free text for comparing lyric lines."""
    text = unicodedata.normalize("NFKD", text.casefold())
    text = "".join(c for c in text if not unicodedata.combining(c))
    return " ".join(re.sub(r"[^\w\s]", " ", text).split())


def clean_title(title: str) -> str:
    """Drop Spotify's version suffixes: "Song (feat. X) - Remastered 2011" -> "Song"."""
    return re.sub(r"\s*[(\[].*?[)\]]", "", title).split(" - ")[0].strip()
