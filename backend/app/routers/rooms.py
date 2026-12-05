"""A room: anyone with its link plays; the playlist and speaker belong to the host."""

import re
from typing import Annotated

from fastapi import APIRouter, Cookie, HTTPException

from app.dependencies import CurrentHost, HostsDep, OwnRoom, RoomDep
from app.schemas import (
    BuzzRequest,
    DeviceRequest,
    JoinRequest,
    JudgeRequest,
    PlayerRequest,
    PlaylistRequest,
)

router = APIRouter(prefix="/api", tags=["rooms"])

PLAYLIST_RE = re.compile(
    r"^(?:spotify:playlist:|https?://open\.spotify\.com/(?:intl-[\w-]+/)?playlist/)([A-Za-z0-9]{22})(?:[/?#].*)?$"
)


def parse_playlist_id(url: str) -> str | None:
    m = PLAYLIST_RE.match(url.strip())
    return m.group(1) if m else None


@router.post("/room")
def new_room(host: CurrentHost, hosts: HostsDep):
    """A new room for the host; their old room and its link end."""
    return {"code": hosts.new_room(host).code}


@router.get("/rooms/{code}/state")
def state(
    room: RoomDep, hosts: HostsDep, player_id: str | None = None, session: Annotated[str | None, Cookie()] = None
):
    host = hosts.by_session(session)
    return {**room.game.state(player_id), "is_host": host is not None and host.user_id == room.host_id}


@router.post("/rooms/{code}/join")
def join(room: RoomDep, req: JoinRequest):
    return {"player_id": room.game.join(req.name)}


@router.post("/rooms/{code}/playlist")
def set_playlist(room: OwnRoom, req: PlaylistRequest):
    playlist_id = parse_playlist_id(req.url)
    if not playlist_id:
        raise HTTPException(400, "Not a Spotify playlist link")
    room.game.set_playlist(req.player_id, playlist_id)
    return {"ok": True}


@router.post("/rooms/{code}/device")
def set_device(room: OwnRoom, req: DeviceRequest):
    room.game.set_device(req.player_id, req.device_id)
    return {"ok": True}


@router.post("/rooms/{code}/next")
def next_round(room: RoomDep, req: PlayerRequest):
    room.game.next_round(req.player_id)
    return {"ok": True}


@router.post("/rooms/{code}/new-game")
def new_game(room: RoomDep, req: PlayerRequest):
    room.game.new_game(req.player_id)
    return {"ok": True}


@router.post("/rooms/{code}/buzz")
def buzz(room: RoomDep, req: BuzzRequest):
    room.game.buzz(req.player_id, req.claim)
    return {"ok": True}


@router.post("/rooms/{code}/pass")
def pass_round(room: RoomDep, req: PlayerRequest):
    room.game.pass_round(req.player_id)
    return {"ok": True}


@router.post("/rooms/{code}/judge")
def judge(room: RoomDep, req: JudgeRequest):
    room.game.judge(req.player_id, req.correct)
    return {"ok": True}
