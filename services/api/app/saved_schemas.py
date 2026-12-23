"""Request/response schemas for saved estimates and team access."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .factor_schemas import ProcessEstimateResponse


class AuthenticatedUser(BaseModel):
    id: str
    email: str
    display_name: str | None


class CreateEstimateRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(min_length=1, max_length=120)
    visibility: Literal["private", "team"] = "private"
    team_id: str | None = Field(default=None, min_length=36, max_length=36)
    result: ProcessEstimateResponse

    @model_validator(mode="after")
    def visibility_requires_team(self) -> CreateEstimateRequest:
        if (self.visibility == "team") != (self.team_id is not None):
            raise ValueError("Choose a team only when sharing with a team.")
        return self


class EstimateSummary(BaseModel):
    id: str
    access_role: Literal["owner", "member"]
    title: str
    visibility: Literal["private", "team"]
    team_id: str | None
    source_id: str
    source_version: str
    methodology_version: str
    created_at: datetime
    updated_at: datetime


class SavedEstimateResponse(EstimateSummary):
    result: ProcessEstimateResponse


class CreateTeamRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    name: str = Field(min_length=1, max_length=120)


class TeamResponse(BaseModel):
    id: str
    name: str
    role: Literal["owner", "member"]
    created_at: datetime


class InviteTeamMemberRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    email: str = Field(min_length=3, max_length=320)

    @field_validator("email")
    @classmethod
    def normalise_email(cls, value: str) -> str:
        value = value.lower()
        if "@" not in value or value.startswith("@") or value.endswith("@"):
            raise ValueError("Enter a valid email address.")
        return value


class TeamInvitationResponse(BaseModel):
    id: str
    team_id: str
    email: str
    claim_token: str
    expires_at: datetime


class AcceptInvitationRequest(BaseModel):
    claim_token: str = Field(min_length=32, max_length=200)


class MessageResponse(BaseModel):
    status: Literal["ok"]
