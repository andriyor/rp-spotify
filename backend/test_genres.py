import requests

from genres import Genres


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
        return Resp({"genres": self.genres})


def make(http):
    t = [0.0]
    slept = []
    g = Genres(http, sleep=lambda s: (slept.append(s), t.__setitem__(0, t[0] + s)), clock=lambda: t[0])
    return g, slept


def test_top_three_genres_by_votes():
    http = FakeHttp([{"id": "z7", "name": "Zero 7", "score": 100}], [{"name": "soul", "count": 1}, {"name": "downtempo", "count": 9}, {"name": "trip hop", "count": 5}, {"name": "lounge", "count": 3}])
    g, _ = make(http)
    assert g.for_artist("Zero 7") == ["downtempo", "trip hop", "lounge"]


def test_only_an_exact_name_match_counts():
    g, _ = make(FakeHttp([{"id": "x", "name": "Zero 7 Tribute Band", "score": 95}], [{"name": "pop", "count": 1}]))
    assert g.for_artist("Zero 7") == []


def test_requests_are_a_second_apart_and_results_cached():
    http = FakeHttp([{"id": "z7", "name": "Zero 7", "score": 100}], [{"name": "downtempo", "count": 1}])
    g, slept = make(http)
    g.for_artist("Zero 7")
    assert slept == [1.0]  # search, then the artist lookup a second later
    g.for_artist("zero 7")
    assert len(http.calls) == 2


def test_network_errors_are_not_cached():
    http = FakeHttp([], fail=True)
    g, _ = make(http)
    assert g.for_artist("Zero 7") is None
    assert g.cache == {}
