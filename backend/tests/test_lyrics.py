import requests

from app.services.lyrics import Lyrics, match_annotations, parse_lrc, parse_lyricsfile
from app.services.text import clean_title, normalize


def ref(fragment, text="meaning"):
    return {"fragment": fragment, "text": text, "url": "https://genius.com/1"}


def test_parse_lrc_sorts_and_repeats_multi_tag_lines():
    lines = parse_lrc("[00:12.50]Second\n[00:01.00][00:20.00]Hook\nnot a lyric line\n[00:05]")
    assert lines == [
        {"t_ms": 1000, "text": "Hook"},
        {"t_ms": 5000, "text": ""},
        {"t_ms": 12500, "text": "Second"},
        {"t_ms": 20000, "text": "Hook"},
    ]


WORD_FILE = """
lines:
- text: Second line
  start_ms: 30000
  end_ms: 31000
  words: [{text: 'Second ', start_ms: 30000}, {text: line, start_ms: 30500}]
- text: 'Ticking away '
  start_ms: 1000
  end_ms: 2000
  words: [{text: 'Ticking ', start_ms: 1000}, {text: away, start_ms: 1400}]
- text: Close after
  start_ms: 5000
  end_ms: 6000
  words: [{text: Close after, start_ms: 5000}]
"""


def test_parse_lyricsfile_keeps_word_times_and_marks_long_breaks():
    lines = parse_lyricsfile(WORD_FILE)
    assert lines == [
        {
            "t_ms": 1000,
            "text": "Ticking away",
            "words": [{"t_ms": 1000, "text": "Ticking "}, {"t_ms": 1400, "text": "away"}],
        },
        {"t_ms": 5000, "text": "Close after", "words": [{"t_ms": 5000, "text": "Close after"}]},
        {"t_ms": 6000, "text": ""},  # 24 s until the next line: an instrumental break
        {
            "t_ms": 30000,
            "text": "Second line",
            "words": [{"t_ms": 30000, "text": "Second "}, {"t_ms": 30500, "text": "line"}],
        },
    ]


def test_parse_lyricsfile_gives_up_on_unreadable_files():
    assert parse_lyricsfile("lines: [{text: no times}]") is None
    assert parse_lyricsfile("::: not yaml [") is None
    assert parse_lyricsfile("") is None


def test_word_timed_lyrics_are_preferred_over_lrc():
    lrclib = {
        "id": 7,
        "hasWordSync": True,
        "lyricsfile": WORD_FILE,
        "syncedLyrics": "[00:01.00]Ticking away",
    }
    lyrics = Lyrics(None, session=FakeHttp({"/api/get": FakeResponse(lrclib)}))
    data = lyrics.get("t1", ["Pink Floyd"], "Time", "The Dark Side of the Moon", 423000)
    assert data["synced"] is True
    assert data["lines"][0]["words"][1] == {"t_ms": 1400, "text": "away"}


def test_normalize_ignores_case_quotes_punctuation_and_accents():
    assert normalize("I’m  Gonna — Café, “Yeah!”") == normalize("i'm gonna cafe yeah")
    assert normalize("Спи собі сама!") == normalize("спи собі сама")


def test_clean_title_drops_version_suffixes():
    assert clean_title("Song (feat. X) - Remastered 2011") == "Song"
    assert clean_title("Where The Streets Have No Name - Remastered") == "Where The Streets Have No Name"


def test_annotation_on_one_line():
    placed, unplaced = match_annotations(
        ["Intro", "I wrote your name across the water", "Outro"], [ref("I wrote your name across the water")]
    )
    assert [(a["start"], a["end"]) for a in placed] == [(1, 1)] and unplaced == []


def test_annotation_over_two_lines_with_different_punctuation():
    lines = ["We left the lights on in the harbour,", "so the boats could find their way!", "next"]
    placed, _ = match_annotations(
        lines, [ref("We left the lights on in the harbour\nSo the boats could find their way")]
    )
    assert [(a["start"], a["end"]) for a in placed] == [(0, 1)]


def test_two_genius_lines_inside_one_lrc_line():
    placed, _ = match_annotations(
        ["Hold on hold on to the slow tide it always brings the good things home"],
        [ref("Hold on, hold on to the slow tide\nIt always brings the good things home")],
    )
    assert [(a["start"], a["end"]) for a in placed] == [(0, 0)]


def test_chorus_annotation_shows_at_every_repeat():
    lines = ["Hold on to the slow tide", "verse", "", "Hold on to the slow tide"]
    placed, _ = match_annotations(lines, [ref("Hold on to the slow tide")])
    assert [a["start"] for a in placed] == [0, 3]


def test_short_line_inside_long_fragment_is_not_a_match():
    placed, unplaced = match_annotations(["yeah", "something else entirely"], [ref("yeah I am coming home tonight")])
    assert placed == [] and len(unplaced) == 1


def test_unmatched_annotation_goes_to_other_notes():
    placed, unplaced = match_annotations(["a line"], [ref("A lyric that isn't in this transcription")])
    assert placed == [] and unplaced[0]["fragment"] == "A lyric that isn't in this transcription"


class FakeResponse:
    def __init__(self, data, status=200):
        self.data, self.status_code = data, status

    def json(self):
        return self.data

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(str(self.status_code))


class FakeHttp:
    """Answers by URL path; counts calls so caching can be checked."""

    def __init__(self, routes, fail=False):
        self.routes, self.fail, self.calls = routes, fail, []

    def get(self, url, params=None, headers=None, timeout=None):
        self.calls.append(url)
        if self.fail:
            raise requests.ConnectionError("offline")
        for suffix, answer in self.routes.items():
            if url.endswith(suffix):
                return answer(params) if callable(answer) else answer
        return FakeResponse({}, 404)


def song(title="Slow Tide", artist="Mara Vale", id_=7):
    return {
        "type": "song",
        "result": {"id": id_, "title": title, "url": "https://genius.com/song", "primary_artist": {"name": artist}},
    }


def routes(hits):
    return {
        "/oembed": FakeResponse({}),
        "/api/get": FakeResponse(
            {"id": 42, "syncedLyrics": "[00:01.00]I wrote your name across the water\n[00:04.00]Other line"}
        ),
        "/search": FakeResponse({"response": {"hits": hits}}),
        "/referents": FakeResponse(
            {
                "response": {
                    "referents": [
                        {
                            "fragment": "I wrote your name across the water",
                            "classification": "accepted",
                            "annotations": [
                                {"body": {"plain": "About writing in water."}, "url": "https://genius.com/a"}
                            ],
                        },
                        {
                            "fragment": "Other line",
                            "classification": "unreviewed",
                            "annotations": [{"body": {"plain": "Unchecked."}}],
                        },
                    ]
                }
            }
        ),
        "/songs/7": FakeResponse(
            {
                "response": {
                    "song": {
                        "description": {"plain": "A song about patience."},
                        "writer_artists": [{"name": "Mara Vale"}, {"name": "Ines Roe"}],
                        "producer_artists": [],
                        "custom_performances": [{"label": "Bass", "artists": [{"name": "Tom Lark"}]}],
                        "release_date": "2001-08-06",
                        "media": [
                            {"provider": "spotify", "url": "https://open.spotify.com/track/x"},
                            {"provider": "youtube", "url": "https://www.youtube.com/watch?v=ZIka1GZXZUc"},
                        ],
                        "release_date_for_display": "August 6, 2001",
                        "song_relationships": [
                            {
                                "relationship_type": "samples",
                                "songs": [{"full_title": "Old Tune by Someone", "url": "https://genius.com/old"}],
                            },
                            {"relationship_type": "covered_by", "songs": []},
                            {
                                "relationship_type": "translations",
                                "songs": [{"full_title": "Slow Tide (Deutsch)", "url": "u"}],
                            },
                        ],
                    }
                }
            }
        ),
    }


def test_lyrics_with_matched_annotations_and_description():
    lyr = Lyrics("token", FakeHttp(routes([song()])))
    out = lyr.get("t1", ["Mara Vale"], "Slow Tide - Remastered", "Album", 200000)
    assert out["synced"] and out["lines"][0] == {"t_ms": 1000, "text": "I wrote your name across the water"}
    assert out["lrclib_url"] == "https://lrclib.net/tracks/42"
    assert [(a["start"], a["text"]) for a in out["annotations"]] == [
        (0, "About writing in water.")
    ]  # unreviewed one dropped
    assert out["description"] == "A song about patience." and out["genius_url"] == "https://genius.com/song"
    assert out["credits"] == [
        {"label": "Written by", "names": ["Mara Vale", "Ines Roe"]},
        {"label": "Bass", "names": ["Tom Lark"]},
    ]
    assert out["released"] == {"date": "August 6, 2001", "year": "2001"}
    assert out["youtube_id"] == "ZIka1GZXZUc"
    # empty relations and translations are left out
    assert out["relations"] == [
        {"type": "Samples", "songs": [{"title": "Old Tune by Someone", "url": "https://genius.com/old"}]}
    ]


def test_genius_hit_by_another_artist_is_rejected():
    out = Lyrics("token", FakeHttp(routes([song(artist="Cover Band")]))).get(
        "t1", ["Mara Vale"], "Slow Tide", "A", 200000
    )
    assert out["annotations"] == [] and out["genius_url"] is None and out["lines"]


def test_no_genius_token_means_lyrics_only():
    http = FakeHttp(routes([song()]))
    out = Lyrics(None, http).get("t1", ["Mara Vale"], "Slow Tide", "A", 200000)
    assert out["lines"] and out["annotations"] == [] and not any("genius" in c for c in http.calls)


def test_falls_back_to_search_within_two_seconds():
    http = FakeHttp(
        {
            "/api/get": FakeResponse({}, 404),
            "/api/search": FakeResponse(
                [
                    {"duration": 150, "plainLyrics": "wrong length"},
                    {"duration": 201, "plainLyrics": "Line one\nLine two"},
                ]
            ),
        }
    )
    out = Lyrics(None, http).get("t1", ["A"], "T", "Al", 200000)
    assert not out["synced"] and [line["text"] for line in out["lines"]] == ["Line one", "Line two"]


def test_results_are_cached_including_not_found():
    http = FakeHttp({"/api/get": FakeResponse({}, 404), "/api/search": FakeResponse([])})
    lyr = Lyrics(None, http)
    assert lyr.get("t1", ["A"], "T", "Al", 1000)["lines"] == []
    calls = len(http.calls)
    lyr.get("t1", ["A"], "T", "Al", 1000)
    assert len(http.calls) == calls


def test_network_errors_are_not_cached():
    http = FakeHttp({}, fail=True)
    lyr = Lyrics(None, http)
    assert lyr.get("t1", ["A"], "T", "Al", 1000)["lines"] == []
    assert lyr.cached("t1") is None


def test_one_genius_line_split_over_two_lrc_lines():
    placed, _ = match_annotations(
        ["intro words here", "I wanna take shelter", "From the poison rain"],
        [ref("I wanna take shelter from the poison rain")],
    )
    assert [(a["start"], a["end"]) for a in placed] == [(1, 2)]


def test_a_few_different_words_still_match():
    lines = [
        "We're still building and burning down love",
        "Burning down love",
        "And when I go there",
        "I go there with you",
        "(It's all I can do)",
    ]
    frag = (
        "We’re still building, then burning down love\nBurning down love\n"
        "And when I go there\nI go there with you\nIt’s all I can do"
    )
    placed, _ = match_annotations(lines, [ref(frag)])
    assert [(a["start"], a["end"]) for a in placed] == [(0, 4)]


def test_genius_ad_libs_in_brackets_are_ignored_when_needed():
    placed, _ = match_annotations(
        ["verse", "I'm just a poor boy, I need no sympathy"],
        [ref("I’m just a poor boy, I need no sympathy (Ooh, poor boy)")],
    )
    assert [(a["start"], a["end"]) for a in placed] == [(1, 1)]


def test_artist_bio_only_for_the_exact_artist():
    hits = [
        {"type": "song", "result": {"primary_artist": {"id": 8, "name": "Mara Vale Tribute"}}},
        {"type": "song", "result": {"primary_artist": {"id": 9, "name": "Mara Vale"}}},
    ]
    http = FakeHttp(
        {
            "/search": FakeResponse({"response": {"hits": hits}}),
            "/artists/9": FakeResponse(
                {
                    "response": {
                        "artist": {
                            "description": {"plain": "A duo from Leeds."},
                            "url": "https://genius.com/artists/Mara-Vale",
                        }
                    }
                }
            ),
        }
    )
    lyr = Lyrics("token", http)
    assert lyr.artist_bio("Mara Vale") == {
        "bio": "A duo from Leeds.",
        "genius_artist_url": "https://genius.com/artists/Mara-Vale",
    }
    calls = len(http.calls)
    lyr.artist_bio("mara vale")
    assert len(http.calls) == calls
    assert Lyrics(None, http).artist_bio("Mara Vale") is None


def test_youtube_id_only_from_a_well_formed_link():
    from app.services.lyrics import YOUTUBE_ID

    assert YOUTUBE_ID.search("https://youtu.be/ZIka1GZXZUc").group(1) == "ZIka1GZXZUc"
    assert YOUTUBE_ID.search("http://www.youtube.com/watch?feature=x&v=ZIka1GZXZUc").group(1) == "ZIka1GZXZUc"
    assert YOUTUBE_ID.search('https://www.youtube.com/watch?v=ZIka1GZXZUc"><script>').group(1) == "ZIka1GZXZUc"
    assert YOUTUBE_ID.search("https://www.youtube.com/watch?v=short") is None


def test_unplayable_video_is_dropped():
    r = routes([song()])
    r["/oembed"] = FakeResponse({}, 401)  # embedding turned off by the uploader
    out = Lyrics("token", FakeHttp(r)).get("t1", ["Mara Vale"], "Slow Tide", "Album", 200000)
    assert out["youtube_id"] is None and out["genius_url"] == "https://genius.com/song"
