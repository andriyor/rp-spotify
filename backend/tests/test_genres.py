import requests

from app.services.artists import MusicBrainz, distinct_genres


class Resp:
    def __init__(self, data, status=200):
        self.data, self.status_code = data, status

    def json(self):
        return self.data

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(str(self.status_code))


class FakeHttp:
    def __init__(self, artists, genres=None, fail=False):
        self.artists, self.genres, self.fail, self.calls = artists, genres or [], fail, []

    def get(self, url, params=None, headers=None, timeout=None):
        self.calls.append(url)
        if self.fail:
            raise requests.ConnectionError("offline")
        if url.endswith("/artist/"):
            return Resp({"artists": self.artists})
        return Resp({"genres": self.genres, **getattr(self, "detail", {})})


def make(http):
    t = [0.0]
    slept = []
    g = MusicBrainz(http, sleep=lambda s: (slept.append(s), t.__setitem__(0, t[0] + s)), clock=lambda: t[0])
    return g, slept


def test_top_three_genres_by_votes():
    http = FakeHttp(
        [{"id": "z7", "name": "Zero 7", "score": 100}],
        [
            {"name": "soul", "count": 1},
            {"name": "downtempo", "count": 9},
            {"name": "trip hop", "count": 5},
            {"name": "lounge", "count": 3},
        ],
    )
    g, _ = make(http)
    assert g.artist("Zero 7")["genres"] == ["downtempo", "trip hop", "lounge"]


def test_artist_facts_and_members():
    http = FakeHttp([{"id": "z7", "name": "Zero 7", "score": 100}])
    http.detail = {
        "type": "Group",
        "area": {"name": "United Kingdom"},
        "begin-area": {"name": "London"},
        "life-span": {"begin": "1997", "end": None, "ended": False},
        "relations": [
            {"type": "member of band", "direction": "backward", "artist": {"name": "Henry Binns"}, "begin": "1997"},
            {"type": "member of band", "direction": "forward", "artist": {"name": "A band they joined"}},
            {"type": "producer", "direction": "backward", "artist": {"name": "Not a member"}},
        ],
    }
    info, _ = make(http)
    a = info.artist("Zero 7")
    assert (a["type"], a["area"], a["begin_area"], a["begin"], a["ended"]) == (
        "Group",
        "United Kingdom",
        "London",
        "1997",
        False,
    )
    assert a["members"] == [{"name": "Henry Binns", "begin": "1997", "end": None, "ended": False}]
    assert a["musicbrainz_url"] == "https://musicbrainz.org/artist/z7"


def test_only_an_exact_name_match_counts():
    g, _ = make(FakeHttp([{"id": "x", "name": "Zero 7 Tribute Band", "score": 95}], [{"name": "pop", "count": 1}]))
    assert g.artist("Zero 7") == {}


def test_requests_are_a_second_apart_and_results_cached():
    http = FakeHttp([{"id": "z7", "name": "Zero 7", "score": 100}], [{"name": "downtempo", "count": 1}])
    g, slept = make(http)
    g.artist("Zero 7")
    assert slept == [1.0]  # search, then the artist lookup a second later
    g.artist("zero 7")
    assert len(http.calls) == 2


def test_network_errors_are_not_cached():
    http = FakeHttp([], fail=True)
    g, _ = make(http)
    assert g.artist("Zero 7") is None
    assert g.cache.memory == {}


from app.services.artists import GenreInfo  # noqa: E402


class WikiHttp:
    def __init__(self, search):
        self.search, self.calls = search, []

    def get(self, url, params=None, headers=None, timeout=None):
        self.calls.append(url)
        params = params or {}
        if params.get("action") == "wbsearchentities":
            return Resp({"search": self.search})
        if params.get("action") == "wbgetentities":
            return Resp(
                {
                    "entities": {
                        params["ids"]: {
                            "sitelinks": {
                                "enwiki": {"title": "Trip hop", "url": "https://en.wikipedia.org/wiki/Trip_hop"}
                            }
                        }
                    }
                }
            )
        assert url.endswith("/page/summary/Trip_hop")
        return Resp({"extract": "Trip hop is a genre from Bristol."})


def test_genre_description_from_wikipedia():
    http = WikiHttp(
        [
            {"id": "Q1", "description": "village in Poland"},
            {"id": "Q205560", "description": "genre of electronic music"},
        ]
    )
    info = GenreInfo(http).describe("trip hop")
    assert info == {
        "name": "trip hop",
        "summary": "Trip hop is a genre from Bristol.",
        "url": "https://en.wikipedia.org/wiki/Trip_hop",
    }


def test_non_music_hits_are_ignored_and_the_miss_is_cached():
    http = WikiHttp([{"id": "Q8063", "description": "naturally occurring solid aggregate of minerals"}])
    g = GenreInfo(http)
    assert g.describe("rock") is None
    g.describe("Rock")
    assert len(http.calls) == 1


def test_a_busy_answer_is_retried():
    class Busy(FakeHttp):
        def get(self, url, params=None, headers=None, timeout=None):
            if len(self.calls) == 0:
                self.calls.append(url)
                return Resp({}, 503)
            return super().get(url, params, headers, timeout)

    http = Busy([{"id": "z7", "name": "Zero 7", "score": 100}], [{"name": "downtempo", "count": 1}])
    g, slept = make(http)
    assert g.artist("Zero 7")["genres"] == ["downtempo"]
    assert slept == [1.0, 1.0]  # the retry and the follow-up lookup each wait a second


def test_broad_genre_is_dropped_beside_a_narrower_one():
    assert distinct_genres(["progressive rock", "psychedelic rock", "rock"]) == ["progressive rock", "psychedelic rock"]
    assert distinct_genres(["Pop", "synth-pop", "dance pop"]) == ["synth-pop", "dance pop"]
    # Whole words only.
    assert distinct_genres(["downtempo", "electronic", "electronica"]) == ["downtempo", "electronic", "electronica"]
    assert distinct_genres([]) == []
