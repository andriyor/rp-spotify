"""What routes ask for: the services built at startup (kept on app.state), the logged-in host, and rooms."""

from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, Request

from app.config import Settings
from app.services.artists import GenreInfo, MusicBrainz
from app.services.hosts import Host, Hosts, Room
from app.services.lyrics import Lyrics


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_hosts(request: Request) -> Hosts:
    return request.app.state.hosts


def get_lyrics(request: Request) -> Lyrics:
    return request.app.state.lyrics


def get_musicbrainz(request: Request) -> MusicBrainz:
    return request.app.state.musicbrainz


def get_genre_info(request: Request) -> GenreInfo:
    return request.app.state.genre_info


SettingsDep = Annotated[Settings, Depends(get_settings)]
HostsDep = Annotated[Hosts, Depends(get_hosts)]
LyricsDep = Annotated[Lyrics, Depends(get_lyrics)]
MusicBrainzDep = Annotated[MusicBrainz, Depends(get_musicbrainz)]
GenreInfoDep = Annotated[GenreInfo, Depends(get_genre_info)]


def current_host(hosts: HostsDep, session: Annotated[str | None, Cookie()] = None) -> Host:
    host = hosts.by_session(session)
    if not host:
        raise HTTPException(401, "Log in with Spotify first")
    return host


CurrentHost = Annotated[Host, Depends(current_host)]


def host_between_rounds(host: CurrentHost) -> Host:
    """The host, while their room has no round on: Now playing would give the answer away."""
    if host.room and host.room.game.round_active():
        raise HTTPException(423, "A round is in progress. Lyrics come back after the answer.")
    return host


HostBetweenRounds = Annotated[Host, Depends(host_between_rounds)]


def room_or_404(code: str, hosts: HostsDep) -> Room:
    room = hosts.room(code)
    if not room:
        raise HTTPException(404, "This room has ended. Ask the host for the new link.")
    return room


RoomDep = Annotated[Room, Depends(room_or_404)]


def own_room(room: RoomDep, host: CurrentHost) -> Room:
    """The room, for its own host only: the playlist and speaker use the host's Spotify."""
    if room.host_id != host.user_id:
        raise HTTPException(403, "Only the host can change this")
    return room


OwnRoom = Annotated[Room, Depends(own_room)]
