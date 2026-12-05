"""The Now playing tab: the host's own Spotify, with lyrics and facts. Hidden while their room has a round on."""

import re
from typing import Literal

import requests
from fastapi import APIRouter, HTTPException, Query

from app.dependencies import (
    CurrentHost,
    GenreInfoDep,
    HostBetweenRounds,
    LyricsDep,
    MusicBrainzDep,
)
from app.schemas import CONTEXT_URI, PlayInContextRequest, SeekRequest, TransferRequest

router = APIRouter(prefix="/api", tags=["now playing"])

TRACK_ID_RE = re.compile(r"^[A-Za-z0-9]{22}$")


def check_track_id(track_id: str):
    if not TRACK_ID_RE.match(track_id):
        raise HTTPException(400, "Not a Spotify track id")


@router.get("/now-playing")
def now_playing(host: CurrentHost):
    if host.room and host.room.game.round_active():
        return {"hidden": True}
    return {"hidden": False, **host.music.now_playing()}


@router.get("/devices")
def devices(host: CurrentHost):
    return {"devices": host.music.devices()}


@router.get("/lyrics")
def get_lyrics(track_id: str, host: HostBetweenRounds, lyrics: LyricsDep):
    check_track_id(track_id)
    if (hit := lyrics.cached(track_id)) is not None:
        return hit
    t = host.music.track(track_id)
    return lyrics.get(track_id, t["artists"], t["name"], t["album"], t["duration_ms"])


@router.get("/original")
def get_original(track_id: str, host: HostBetweenRounds):
    """The song's first studio release, when a compilation or later edition is playing; null otherwise."""
    check_track_id(track_id)
    return {"original": host.music.original(track_id)}


@router.post("/play-in-context")
def play_in_context(req: PlayInContextRequest, host: HostBetweenRounds):
    host.music.play_in_context(req.context_uri, req.track_uri)
    return {"ok": True}


@router.get("/library")
def library(host: HostBetweenRounds):
    return host.music.library()


@router.get("/library/tracks")
def library_tracks(host: HostBetweenRounds, uri: str = Query(pattern=CONTEXT_URI)):
    return {"tracks": host.music.context_tracks(uri)}


@router.get("/artist")
def get_artist(
    _: HostBetweenRounds,  # facts about the artist narrow down the answer
    musicbrainz: MusicBrainzDep,
    lyrics: LyricsDep,
    name: str = Query(min_length=1, max_length=200),
):
    """Genres, where from, active years and members (MusicBrainz), and a bio (Genius)."""
    facts = musicbrainz.artist(name)
    if facts is None:
        raise HTTPException(502, "MusicBrainz didn't answer, try again")
    try:
        bio = lyrics.artist_bio(name)
    except requests.RequestException, KeyError, ValueError:
        bio = None  # the facts are still worth showing
    return {"name": name, **facts, **(bio or {})}


@router.get("/genre")
def describe_genre(_: CurrentHost, genre_info: GenreInfoDep, name: str = Query(min_length=1, max_length=100)):
    try:
        info = genre_info.describe(name)
    except requests.RequestException, KeyError, ValueError:
        raise HTTPException(502, "Wikipedia didn't answer, try again") from None
    if info is None:
        raise HTTPException(404, f"No Wikipedia article found for {name}")
    return info


@router.post("/player/{action}")
def player(action: Literal["play-pause", "next", "previous"], host: HostBetweenRounds):
    if action == "play-pause":
        host.music.play_pause()
    else:
        host.music.skip(forward=action == "next")
    return {"ok": True}


@router.post("/seek")
def seek(req: SeekRequest, host: HostBetweenRounds):
    host.music.seek(req.position_ms)
    return {"ok": True}


@router.post("/transfer")
def transfer(req: TransferRequest, host: HostBetweenRounds):
    host.music.transfer(req.device_id)
    return {"ok": True}
