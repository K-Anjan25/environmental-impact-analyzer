"""Authenticated estimate history and team-sharing endpoints.

Calculation remains anonymous and stateless. Only its completed result/provenance is persisted.
"""

from __future__ import annotations

import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal, cast

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .auth import current_user
from .db import get_db
from .factor_schemas import ProcessEstimateResponse
from .saved_models import SavedEstimate, Team, TeamInvitation, TeamMembership, User
from .saved_schemas import (
    AcceptInvitationRequest,
    AuthenticatedUser,
    CreateEstimateRequest,
    CreateTeamRequest,
    EstimateSummary,
    InviteTeamMemberRequest,
    MessageResponse,
    SavedEstimateResponse,
    TeamInvitationResponse,
    TeamResponse,
)

router = APIRouter(prefix="/api/v1", tags=["saved estimates"])
DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[AuthenticatedUser, Depends(current_user)]


def _team_membership(session: Session, team_id: str, user_id: str) -> TeamMembership | None:
    return session.scalar(
        select(TeamMembership).where(
            TeamMembership.team_id == team_id,
            TeamMembership.user_id == user_id,
        )
    )


def _visible_estimate(session: Session, estimate_id: str, user_id: str) -> SavedEstimate:
    estimate = session.get(SavedEstimate, estimate_id)
    if estimate is None:
        raise HTTPException(status_code=404, detail="Saved estimate not found.")
    if estimate.owner_user_id == user_id:
        return estimate
    if (
        estimate.visibility == "team"
        and estimate.team_id
        and _team_membership(session, estimate.team_id, user_id)
    ):
        return estimate
    raise HTTPException(status_code=404, detail="Saved estimate not found.")


def _summary(estimate: SavedEstimate, user_id: str) -> EstimateSummary:
    return EstimateSummary(
        id=estimate.id,
        access_role="owner" if estimate.owner_user_id == user_id else "member",
        title=estimate.title,
        visibility=cast(Literal["private", "team"], estimate.visibility),
        team_id=estimate.team_id,
        source_id=estimate.source_id,
        source_version=estimate.source_version,
        methodology_version=estimate.methodology_version,
        created_at=estimate.created_at,
        updated_at=estimate.updated_at,
    )


def _result(estimate: SavedEstimate, user_id: str) -> SavedEstimateResponse:
    return SavedEstimateResponse(
        **_summary(estimate, user_id).model_dump(),
        result=ProcessEstimateResponse.model_validate(estimate.result),
    )


@router.get("/estimates", response_model=list[EstimateSummary])
def list_estimates(session: DbSession, user: CurrentUser) -> list[EstimateSummary]:
    """List the caller's private results and results shared with their teams."""

    member_teams = select(TeamMembership.team_id).where(TeamMembership.user_id == user.id)
    rows = session.scalars(
        select(SavedEstimate)
        .where(
            or_(
                SavedEstimate.owner_user_id == user.id,
                and_(SavedEstimate.visibility == "team", SavedEstimate.team_id.in_(member_teams)),
            )
        )
        .order_by(SavedEstimate.created_at.desc())
        .limit(200)
    ).all()
    return [_summary(row, user.id) for row in rows]


@router.post("/estimates", response_model=SavedEstimateResponse, status_code=status.HTTP_201_CREATED)
def save_estimate(
    payload: CreateEstimateRequest,
    session: DbSession,
    user: CurrentUser,
    idempotency_key: Annotated[str, Header(alias="Idempotency-Key", min_length=16, max_length=128)],
) -> SavedEstimateResponse:
    """Autosave a completed result, safely replaying retries; raw inputs are not accepted."""

    result = payload.result.model_dump(mode="json")
    prior = session.scalar(
        select(SavedEstimate).where(
            SavedEstimate.owner_user_id == user.id,
            SavedEstimate.idempotency_key == idempotency_key,
        )
    )
    if prior is not None:
        same_request = (
            prior.title == payload.title
            and prior.visibility == payload.visibility
            and prior.team_id == payload.team_id
            and prior.result == result
        )
        if not same_request:
            raise HTTPException(status_code=409, detail="Idempotency key was used for a different result.")
        return _result(prior, user.id)

    if payload.visibility == "team":
        membership = _team_membership(session, payload.team_id or "", user.id)
        if membership is None:
            raise HTTPException(status_code=404, detail="Team not found.")
        if membership.role != "owner":
            raise HTTPException(status_code=403, detail="Only team owners can share saved results.")

    estimate = SavedEstimate(
        owner_user_id=user.id,
        team_id=payload.team_id,
        title=payload.title,
        visibility=payload.visibility,
        idempotency_key=idempotency_key,
        result=result,
        source_id=payload.result.source_id,
        source_version=payload.result.source_version,
        methodology_version=payload.result.methodology_version,
    )
    session.add(estimate)
    try:
        session.commit()
    except IntegrityError:
        # Concurrent retries can both miss the initial lookup; the unique key settles the race.
        session.rollback()
        prior = session.scalar(
            select(SavedEstimate).where(
                SavedEstimate.owner_user_id == user.id,
                SavedEstimate.idempotency_key == idempotency_key,
            )
        )
        if prior is not None:
            same_request = (
                prior.title == payload.title
                and prior.visibility == payload.visibility
                and prior.team_id == payload.team_id
                and prior.result == result
            )
            if same_request:
                return _result(prior, user.id)
            raise HTTPException(status_code=409, detail="Idempotency key was used for a different result.")
        raise
    session.refresh(estimate)
    return _result(estimate, user.id)


@router.get("/estimates/{estimate_id}", response_model=SavedEstimateResponse)
def get_estimate(estimate_id: str, session: DbSession, user: CurrentUser) -> SavedEstimateResponse:
    """Return results/provenance to their owner or a current member of the shared team."""

    return _result(_visible_estimate(session, estimate_id, user.id), user.id)


@router.delete("/estimates/{estimate_id}", response_model=MessageResponse)
def delete_estimate(estimate_id: str, session: DbSession, user: CurrentUser) -> MessageResponse:
    """Only the estimate owner may delete a saved record, including a team-shared record."""

    estimate = _visible_estimate(session, estimate_id, user.id)
    if estimate.owner_user_id != user.id:
        raise HTTPException(status_code=403, detail="Only the estimate owner can delete it.")
    session.delete(estimate)
    session.commit()
    return MessageResponse(status="ok")


@router.post("/teams", response_model=TeamResponse, status_code=status.HTTP_201_CREATED)
def create_team(payload: CreateTeamRequest, session: DbSession, user: CurrentUser) -> TeamResponse:
    """Create a team; its creator receives the owner role."""

    team = Team(name=payload.name, created_by_user_id=user.id)
    session.add(team)
    session.flush()
    session.add(TeamMembership(team_id=team.id, user_id=user.id, role="owner"))
    session.commit()
    session.refresh(team)
    return TeamResponse(id=team.id, name=team.name, role="owner", created_at=team.created_at)


@router.get("/teams", response_model=list[TeamResponse])
def list_teams(session: DbSession, user: CurrentUser) -> list[TeamResponse]:
    """List teams in which the authenticated user is an owner or member."""

    rows = session.execute(
        select(Team, TeamMembership.role)
        .join(TeamMembership, TeamMembership.team_id == Team.id)
        .where(TeamMembership.user_id == user.id)
        .order_by(Team.name)
    ).all()
    return [
        TeamResponse(
            id=team.id,
            name=team.name,
            role=cast(Literal["owner", "member"], role),
            created_at=team.created_at,
        )
        for team, role in rows
    ]


@router.post(
    "/teams/{team_id}/invitations",
    response_model=TeamInvitationResponse,
    status_code=status.HTTP_201_CREATED,
)
def invite_team_member(
    team_id: str,
    payload: InviteTeamMemberRequest,
    session: DbSession,
    user: CurrentUser,
) -> TeamInvitationResponse:
    """Create a single-use, seven-day invite; return its bearer token only once to the owner."""

    membership = _team_membership(session, team_id, user.id)
    if membership is None:
        raise HTTPException(status_code=404, detail="Team not found.")
    if membership.role != "owner":
        raise HTTPException(status_code=403, detail="Only team owners can invite members.")

    existing_member = session.scalar(
        select(TeamMembership.id)
        .join(User, User.id == TeamMembership.user_id)
        .where(TeamMembership.team_id == team_id, User.email == payload.email)
    )
    if existing_member:
        raise HTTPException(status_code=409, detail="That person is already a team member.")

    raw_token = secrets.token_urlsafe(32)
    expiry = datetime.now(UTC) + timedelta(days=7)
    invitation = TeamInvitation(
        team_id=team_id,
        email=payload.email,
        token_hash=hashlib.sha256(raw_token.encode()).hexdigest(),
        invited_by_user_id=user.id,
        role="member",
        expires_at=expiry,
    )
    session.add(invitation)
    session.commit()
    session.refresh(invitation)
    return TeamInvitationResponse(
        id=invitation.id,
        team_id=team_id,
        email=invitation.email,
        claim_token=raw_token,
        expires_at=invitation.expires_at,
    )


@router.post("/team-invitations/accept", response_model=TeamResponse)
def accept_team_invitation(
    payload: AcceptInvitationRequest,
    session: DbSession,
    user: CurrentUser,
) -> TeamResponse:
    """Accept an invite only when its email matches the caller's verified Google email."""

    token_hash = hashlib.sha256(payload.claim_token.encode()).hexdigest()
    invitation = session.scalar(
        select(TeamInvitation)
        .where(TeamInvitation.token_hash == token_hash)
        .with_for_update()
    )
    if invitation is None or invitation.accepted_at is not None:
        raise HTTPException(status_code=404, detail="Invitation is invalid or already used.")
    expiry = invitation.expires_at
    if expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=UTC)
    if expiry <= datetime.now(UTC):
        raise HTTPException(status_code=410, detail="Invitation has expired.")
    if invitation.email != user.email.lower():
        raise HTTPException(status_code=403, detail="Sign in with the email address this invite was sent to.")

    team = session.get(Team, invitation.team_id)
    if team is None:
        raise HTTPException(status_code=404, detail="Team no longer exists.")
    if _team_membership(session, team.id, user.id):
        raise HTTPException(status_code=409, detail="You are already a team member.")
    invitation.accepted_at = datetime.now(UTC)
    session.add(TeamMembership(team_id=team.id, user_id=user.id, role="member"))
    session.commit()
    return TeamResponse(id=team.id, name=team.name, role="member", created_at=team.created_at)
