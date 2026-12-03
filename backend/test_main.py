import os

os.environ.setdefault("SPOTIPY_CLIENT_ID", "x")
os.environ.setdefault("SPOTIPY_CLIENT_SECRET", "x")
os.environ.setdefault("SPOTIPY_REDIRECT_URI", "http://127.0.0.1:5173/api/callback")

from main import parse_playlist_id  # noqa: E402

ID = "37i9dQZF1DXcBWIGoYBM5M"


def test_parse_playlist_id():
    assert parse_playlist_id(f"https://open.spotify.com/playlist/{ID}?si=abc") == ID
    assert parse_playlist_id(f"https://open.spotify.com/intl-de/playlist/{ID}") == ID
    assert parse_playlist_id(f"spotify:playlist:{ID}") == ID
    assert parse_playlist_id(f"  {ID}  ") is None
    assert parse_playlist_id(f"https://open.spotify.com/album/{ID}") is None
    assert parse_playlist_id("https://evil.com/playlist/" + ID) is None
