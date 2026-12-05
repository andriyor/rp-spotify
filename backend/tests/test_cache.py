from app.services.cache import MAX_AGE_S, MISS, Cache, Store
from app.services.lyrics import Lyrics
from tests.test_lyrics import FakeHttp, routes, song


def test_answers_survive_a_restart(tmp_path):
    path = str(tmp_path / "cache.db")
    Cache("genre", 10, Store(path)).put("trip hop", {"summary": "Slow beats."})
    Cache("genre", 10, Store(path)).put("nothing", None)
    later = Cache("genre", 10, Store(path))  # a fresh process: empty memory, same file
    assert later.get("trip hop") == {"summary": "Slow beats."}
    assert later.get("nothing") is None  # "nothing found" is kept too
    assert later.get("unknown") is MISS
    assert Cache("artist", 10, Store(path)).get("trip hop") is MISS  # kinds don't mix


def test_old_answers_are_looked_up_again(tmp_path):
    now = [1000.0]
    store = Store(str(tmp_path / "cache.db"), clock=lambda: now[0])
    store.put("lyrics", "t1", {"lines": []})
    now[0] += MAX_AGE_S + 1
    assert store.get("lyrics", "t1") is MISS


def test_memory_keeps_only_the_latest():
    c = Cache("genre", 2)
    for k in "abc":
        c.put(k, k)
    assert c.get("a") is MISS and c.get("c") == "c"


def test_lyrics_come_from_disk_after_a_restart(tmp_path):
    path = str(tmp_path / "cache.db")
    Lyrics("token", FakeHttp(routes([song()])), store=Store(path)).get("t1", ["Mara Vale"], "Slow Tide", "A", 200000)
    offline = FakeHttp({}, fail=True)
    out = Lyrics("token", offline, store=Store(path)).get("t1", ["Mara Vale"], "Slow Tide", "A", 200000)
    assert out["lines"] and out["description"] == "A song about patience." and offline.calls == []
