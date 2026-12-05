import pytest

from app.errors import AppError
from app.services.game import MAX_POINTS, ROUND_SECONDS, WRONG_PENALTY, Game, claim_points, points_at

TRACK = {"name": "Song", "artists": "Band", "image": None, "uri": "spotify:track:1"}


class FakeMusic:
    def __init__(self):
        self.calls = []
        self.fail_pause = False

    def load(self, playlist_id):
        self.calls.append("load")
        return "My playlist"

    def next_track(self):
        self.calls.append("next")
        return TRACK

    def pause(self):
        self.calls.append("pause")
        if self.fail_pause:
            raise RuntimeError("spotify down")

    def resume(self):
        self.calls.append("resume")

    def devices(self):
        return [{"id": "pi", "name": "Pi", "type": "Speaker", "is_restricted": False}]

    def select(self, device_id):
        self.calls.append(f"select {device_id}")
        return "Pi"


class Clock:
    t = 100.0

    def __call__(self):
        return self.t


@pytest.fixture
def setup():
    music, clock = FakeMusic(), Clock()
    g = Game(music, clock)
    a, b = g.join("Alice"), g.join("Bob")
    g.set_playlist(a, "x")
    return g, music, clock, a, b


def err(fn, status):
    with pytest.raises(AppError) as e:
        fn()
    assert e.value.status == status


def test_points_at():
    assert [points_at(s) for s in (0, 4.99, 5, 9.9, 10, 59.9, 60, 99)] == [MAX_POINTS, 12, 11, 11, 10, 1, 0, 0]


def test_join_validates_and_rejoin_keeps_player():
    g = Game(FakeMusic())
    err(lambda: g.join("   "), 400)
    err(lambda: g.join("x" * 21), 400)
    pid = g.join(" Alice ")
    assert g.join("alice") == pid
    assert g.state(pid)["players"] == [{"name": "Alice", "score": 0, "you": True}]


def test_unknown_player_rejected(setup):
    g, *_ = setup
    err(lambda: g.next_round("nope"), 401)
    assert g.state("nope")["joined"] is False


def test_correct_guess_scores_points_at_buzz_time(setup):
    g, music, clock, a, b = setup
    g.next_round(a)
    s = g.state(b)
    assert s["phase"] == "playing" and s["track"] is None and s["playlist"] == "My playlist"
    clock.t += 7.3
    g.buzz(b)
    err(lambda: g.buzz(a), 409)  # second buzz loses
    clock.t += 20  # time while answering doesn't count
    assert g.state(b)["track"] is None  # buzzer can't read the answer
    s = g.state(a)
    assert s["track"] == TRACK and s["buzzer"] == "Bob" and s["buzz_points"] == 11 and s["elapsed"] == 7.3
    err(lambda: g.judge(b, True), 403)  # can't judge yourself
    g.judge(a, True)
    s = g.state(b)
    assert s["phase"] == "revealed" and s["result"] == "correct" and s["track"] == TRACK
    assert s["players"][0] == {"name": "Bob", "score": 11, "you": True}
    assert music.calls == ["load", "next", "pause", "resume"]


def test_wrong_guess_costs_penalty(setup):
    g, _, clock, a, b = setup
    g.next_round(a)
    g.buzz(a)
    g.judge(b, False)
    assert {p["name"]: p["score"] for p in g.state(a)["players"]}["Alice"] == -WRONG_PENALTY
    assert g.state(a)["result"] == "wrong"


def test_timeout_reveals_without_points(setup):
    g, _, clock, a, b = setup
    g.next_round(a)
    clock.t += ROUND_SECONDS
    err(lambda: g.buzz(b), 409)
    s = g.state(a)
    assert s["phase"] == "revealed" and s["result"] == "timeout" and s["track"] == TRACK
    assert all(p["score"] == 0 for p in s["players"])
    g.next_round(b)  # next round can start after a timeout
    assert g.state(a)["phase"] == "playing" and g.state(a)["round"] == 2


def test_round_rules(setup):
    g, _, _, a, b = setup
    err(lambda: g.buzz(a), 409)  # nothing playing
    err(lambda: g.judge(a, True), 409)
    g.next_round(a)
    err(lambda: g.next_round(b), 409)
    err(lambda: g.set_playlist(b, "y"), 409)


def test_needs_playlist_and_solo_player_judges_self():
    g = Game(FakeMusic(), Clock())
    a = g.join("Solo")
    err(lambda: g.next_round(a), 409)
    g.set_playlist(a, "x")
    g.next_round(a)
    g.buzz(a)
    assert g.state(a)["track"] == TRACK  # alone, so they need the answer to judge
    g.judge(a, True)
    assert g.state(a)["players"][0]["score"] == MAX_POINTS


def test_pause_failure_does_not_break_buzz(setup):
    g, music, _, a, b = setup
    music.fail_pause = True
    g.next_round(a)
    g.buzz(b)
    assert g.state(a)["phase"] == "buzzed"


def test_new_game_resets_scores_but_keeps_players_and_playlist(setup):
    g, _, _, a, b = setup
    g.next_round(a)
    err(lambda: g.new_game(a), 409)  # not mid-round
    g.buzz(b)
    err(lambda: g.new_game(a), 409)
    g.judge(a, True)
    g.new_game(b)
    s = g.state(a)
    assert s["phase"] == "idle" and s["round"] == 0 and s["track"] is None and s["playlist"] == "My playlist"
    assert sorted((p["name"], p["score"]) for p in s["players"]) == [("Alice", 0), ("Bob", 0)]
    err(lambda: g.new_game("nope"), 401)


def test_everyone_passing_reveals_the_song(setup):
    g, music, clock, a, b = setup
    err(lambda: g.pass_round(a), 409)  # nothing playing
    g.next_round(a)
    clock.t += 12
    g.pass_round(a)
    g.pass_round(a)  # pressing twice is harmless
    s = g.state(b)
    assert s["phase"] == "playing" and s["passed"] == 1 and s["you_passed"] is False and s["track"] is None
    assert g.state(a)["you_passed"] is True
    err(lambda: g.buzz(a), 409)  # gave up, can't buzz any more
    g.pass_round(b)
    s = g.state(a)
    assert s["phase"] == "revealed" and s["result"] == "passed" and s["track"] == TRACK and s["elapsed"] == 12
    assert all(p["score"] == 0 for p in s["players"])
    assert "pause" not in music.calls  # the song keeps playing so everyone hears it
    g.next_round(b)
    assert g.state(a)["passed"] == 0 and g.state(a)["you_passed"] is False


def test_other_player_can_still_buzz_after_a_pass(setup):
    g, _, clock, a, b = setup
    g.next_round(a)
    g.pass_round(a)
    clock.t += 3
    g.buzz(b)
    g.judge(a, True)
    assert g.state(a)["players"][0] == {"name": "Bob", "score": MAX_POINTS, "you": False}


def test_claim_points():
    assert [claim_points(p, "both") for p in (12, 1)] == [12, 1]
    assert [claim_points(p, c) for p in (12, 11, 1) for c in ("title", "artist")] == [6, 6, 6, 6, 1, 1]


@pytest.mark.parametrize("claim,expected", [("title", 6), ("artist", 6), ("both", 12)])
def test_claim_sets_points_and_is_shown(setup, claim, expected):
    g, _, clock, a, b = setup
    g.next_round(a)
    clock.t += 2
    g.buzz(b, claim)
    s = g.state(a)
    assert s["claim"] == claim and s["buzz_points"] == expected
    g.judge(a, True)
    assert g.state(a)["players"][0] == {"name": "Bob", "score": expected, "you": False}
    g.next_round(a)
    assert g.state(a)["claim"] is None


def test_set_device_between_rounds_only(setup):
    g, music, _, a, b = setup
    assert g.state(a)["device"] is None and g.devices()[0]["id"] == "pi"
    g.set_device(a, "pi")
    assert g.state(b)["device"] == {"id": "pi", "name": "Pi"} and "select pi" in music.calls
    g.next_round(a)
    err(lambda: g.set_device(a, "pi"), 409)
    err(lambda: g.set_device("nope", "pi"), 401)
