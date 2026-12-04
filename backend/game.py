"""Buzzer game shared by every device. State lives in memory; a restart starts a new game."""

import logging
import math
import threading
import time
import uuid
from typing import Literal, Protocol

STEP_SECONDS = 5
MAX_POINTS = 12
ROUND_SECONDS = STEP_SECONDS * MAX_POINTS  # points reach 0 here, so the round times out
WRONG_PENALTY = 1

Claim = Literal["title", "artist", "both"]

log = logging.getLogger(__name__)


def points_at(elapsed: float) -> int:
    return max(0, MAX_POINTS - int(elapsed // STEP_SECONDS))


def claim_points(points: int, claim: Claim) -> int:
    # Naming only the title or only the artist is worth half, rounded up.
    return points if claim == "both" else math.ceil(points / 2)


class Music(Protocol):
    def load(self, playlist_id: str) -> str: ...
    def devices(self) -> list[dict]: ...
    def select(self, device_id: str) -> str: ...
    def next_track(self) -> dict: ...
    def pause(self) -> None: ...
    def resume(self) -> None: ...


class GameError(Exception):
    def __init__(self, status: int, detail: str):
        super().__init__(detail)
        self.status = status
        self.detail = detail


class Game:
    def __init__(self, music: Music, clock=time.monotonic):
        self.music = music
        self.clock = clock
        # One lock around everything, Spotify calls included, so pause/resume/next can never interleave.
        self.lock = threading.Lock()
        self.players: dict[str, dict] = {}
        self.playlist: str | None = None
        self.phase = "idle"  # idle -> playing -> buzzed -> revealed -> playing ...
        self.round = 0
        self.track: dict | None = None
        self.started_at = 0.0
        self.end_elapsed = 0.0
        self.buzzer: str | None = None
        self.buzz_points = 0
        self.result: str | None = None  # correct | wrong | timeout | passed
        self.passed: set[str] = set()  # players who pressed "I don't know" this round
        self.claim: Claim | None = None  # what the buzzer says they know
        self.device: dict | None = None  # {"id", "name"} picked by a player; None: the default speaker

    def _tick(self):
        if self.phase == "playing" and self.clock() - self.started_at >= ROUND_SECONDS:
            self.phase, self.end_elapsed, self.result = "revealed", float(ROUND_SECONDS), "timeout"

    def round_active(self) -> bool:
        """A round whose answer isn't revealed yet: the Now playing tab must not show the song."""
        with self.lock:
            self._tick()
            return self.phase in ("playing", "buzzed")

    def _check_player(self, pid: str):
        if pid not in self.players:
            raise GameError(401, "Join the game first")

    def _try(self, action):
        try:
            action()
        except Exception:  # playback control failing must not break the round
            log.exception("playback control failed")

    def join(self, name: str) -> str:
        name = name.strip()
        if not 1 <= len(name) <= 20:
            raise GameError(400, "Name must be 1-20 characters")
        with self.lock:
            for pid, p in self.players.items():
                if p["name"].lower() == name.lower():
                    return pid  # rejoining from a reloaded or new device keeps the score
            pid = uuid.uuid4().hex
            self.players[pid] = {"name": name, "score": 0}
            return pid

    def set_playlist(self, pid: str, playlist_id: str):
        with self.lock:
            self._tick()
            self._check_player(pid)
            if self.phase in ("playing", "buzzed"):
                raise GameError(409, "Wait for the round to finish")
            self.playlist = self.music.load(playlist_id)
            self.phase, self.track, self.result, self.buzzer = "idle", None, None, None

    def devices(self) -> list[dict]:
        return self.music.devices()  # read-only, so no need to hold the game lock

    def set_device(self, pid: str, device_id: str):
        with self.lock:
            self._tick()
            self._check_player(pid)
            if self.phase in ("playing", "buzzed"):
                raise GameError(409, "Wait for the round to finish")
            self.device = {"id": device_id, "name": self.music.select(device_id)}

    def new_game(self, pid: str):
        """Zero every score and the round counter; players and playlist stay."""
        with self.lock:
            self._tick()
            self._check_player(pid)
            if self.phase in ("playing", "buzzed"):
                raise GameError(409, "Wait for the round to finish")
            for p in self.players.values():
                p["score"] = 0
            self.round = 0
            self.phase, self.track, self.result, self.buzzer = "idle", None, None, None

    def next_round(self, pid: str):
        with self.lock:
            self._tick()
            self._check_player(pid)
            if self.phase in ("playing", "buzzed"):
                raise GameError(409, "A round is already in progress")
            if not self.playlist:
                raise GameError(409, "Set a playlist first")
            self.track = self.music.next_track()
            self.phase = "playing"
            self.round += 1
            self.started_at = self.clock()
            self.end_elapsed, self.buzzer, self.buzz_points, self.result = 0.0, None, 0, None
            self.passed, self.claim = set(), None

    def buzz(self, pid: str, claim: Claim = "both"):
        with self.lock:
            self._tick()
            self._check_player(pid)
            if self.phase != "playing":
                raise GameError(409, "Too late, someone buzzed first" if self.phase == "buzzed" else "No song is playing")
            if pid in self.passed:
                raise GameError(409, "You already gave up this round")
            elapsed = self.clock() - self.started_at
            self.phase, self.buzzer, self.end_elapsed, self.claim = "buzzed", pid, elapsed, claim
            self.buzz_points = claim_points(points_at(elapsed), claim)
            self._try(self.music.pause)

    def pass_round(self, pid: str):
        """'I don't know': this player sits the round out; once everyone has, the song is revealed."""
        with self.lock:
            self._tick()
            self._check_player(pid)
            if self.phase != "playing":
                raise GameError(409, "No song is playing")
            self.passed.add(pid)
            if set(self.players) <= self.passed:
                self.phase, self.end_elapsed, self.result = "revealed", self.clock() - self.started_at, "passed"

    def judge(self, pid: str, correct: bool):
        with self.lock:
            self._tick()
            self._check_player(pid)
            if self.phase != "buzzed":
                raise GameError(409, "There is no answer to judge")
            if pid == self.buzzer and len(self.players) > 1:
                raise GameError(403, "Someone else has to judge your answer")
            self.players[self.buzzer]["score"] += self.buzz_points if correct else -WRONG_PENALTY
            self.phase, self.result = "revealed", "correct" if correct else "wrong"
            self._try(self.music.resume)

    def state(self, pid: str | None) -> dict:
        with self.lock:
            self._tick()
            solo = len(self.players) == 1
            hidden = self.phase in ("idle", "playing") or (self.phase == "buzzed" and pid == self.buzzer and not solo)
            return {
                "phase": self.phase,
                "playlist": self.playlist,
                "round": self.round,
                "elapsed": round(self.clock() - self.started_at if self.phase == "playing" else self.end_elapsed, 2),
                "buzzer": self.players[self.buzzer]["name"] if self.buzzer else None,
                "is_buzzer": pid is not None and pid == self.buzzer,
                "passed": len(self.passed),
                "you_passed": pid in self.passed,
                "buzz_points": self.buzz_points,
                "claim": self.claim,
                "device": self.device,
                "result": self.result,
                "track": None if hidden else self.track,
                "joined": pid in self.players,
                "players": sorted(
                    ({"name": p["name"], "score": p["score"], "you": k == pid} for k, p in self.players.items()),
                    key=lambda p: -p["score"],
                ),
                "config": {"step_seconds": STEP_SECONDS, "max_points": MAX_POINTS, "round_seconds": ROUND_SECONDS},
            }
