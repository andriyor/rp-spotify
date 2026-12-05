"""Request bodies."""

from pydantic import BaseModel, Field

from app.services.game import Claim


class JoinRequest(BaseModel):
    name: str


class PlayerRequest(BaseModel):
    player_id: str


class PlaylistRequest(PlayerRequest):
    url: str


class DeviceRequest(PlayerRequest):
    device_id: str


class BuzzRequest(PlayerRequest):
    claim: Claim


class JudgeRequest(PlayerRequest):
    correct: bool


class TransferRequest(BaseModel):
    device_id: str


CONTEXT_URI = r"^spotify:(album|playlist):[A-Za-z0-9]{22}$"


class PlayInContextRequest(BaseModel):
    context_uri: str = Field(pattern=CONTEXT_URI)
    track_uri: str | None = Field(None, pattern=r"^spotify:track:[A-Za-z0-9]{22}$")


class SeekRequest(BaseModel):
    position_ms: int = Field(ge=0)
