"""Integration tests for saved-result privacy, Google-identity user scoping, and team roles."""

from __future__ import annotations

import asyncio
from collections.abc import Generator
from typing import Any, cast

import pytest
from httpx import ASGITransport, AsyncClient, Response
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.auth import current_user
from app.db import Base, get_db
from app.factor_catalog import ALL_FACTORS
from app.main import app
from app.saved_models import User
from app.saved_schemas import AuthenticatedUser


@pytest.fixture
def saved_api() -> Any:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    users = {
        "owner": AuthenticatedUser(id="owner-1", email="owner@example.test", display_name="Owner"),
        "member": AuthenticatedUser(id="member-1", email="member@example.test", display_name="Member"),
        "outsider": AuthenticatedUser(id="outsider-1", email="outsider@example.test", display_name="Outsider"),
    }
    with Session(engine) as session:
        for key, user in users.items():
            session.add(
                User(
                    id=user.id,
                    google_sub=f"google-{key}",
                    email=user.email,
                    display_name=user.display_name,
                    email_verified=True,
                )
            )
        session.commit()

    active = {"user": users["owner"]}

    def override_user() -> AuthenticatedUser:
        return active["user"]

    def override_db() -> Generator[Session, None, None]:
        with Session(engine, expire_on_commit=False) as session:
            yield session

    app.dependency_overrides[current_user] = override_user
    app.dependency_overrides[get_db] = override_db

    def request(
        method: str,
        path: str,
        payload: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ) -> Response:
        async def send() -> Response:
            async with AsyncClient(
                transport=ASGITransport(app=app), base_url="http://testserver"
            ) as client:
                return await client.request(method, path, json=payload, headers=headers)

        return asyncio.run(send())

    try:
        yield {"users": users, "active": active, "request": request}
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def _result_payload() -> dict[str, Any]:
    factor = ALL_FACTORS[0]
    response = asyncio.run(_calculate(factor.id))
    assert response.status_code == 200
    return cast(dict[str, Any], response.json())


async def _calculate(factor_id: str) -> Response:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
        return await client.post(
            "/api/v1/process-estimates",
            json={"processes": [{"factor_id": factor_id, "quantity": "0.5"}]},
        )


def test_owner_can_create_result_only_team_share_and_member_can_view_export(saved_api: Any) -> None:
    request = saved_api["request"]
    active = saved_api["active"]
    users = saved_api["users"]

    team_response = request("POST", "/api/v1/teams", {"name": "Sample team"})
    assert team_response.status_code == 201
    team_id = team_response.json()["id"]

    invite = request(
        "POST",
        f"/api/v1/teams/{team_id}/invitations",
        {"email": users["member"].email},
    )
    assert invite.status_code == 201
    invitation = invite.json()
    assert "claim_token" in invitation

    active["user"] = users["member"]
    accept = request("POST", "/api/v1/team-invitations/accept", {"claim_token": invitation["claim_token"]})
    assert accept.status_code == 200
    assert accept.json()["role"] == "member"
    assert request("POST", "/api/v1/team-invitations/accept", {"claim_token": invitation["claim_token"]}).status_code == 404

    active["user"] = users["owner"]
    result = _result_payload()
    saved = request(
        "POST",
        "/api/v1/estimates",
        {
            "title": "Sample footwear estimate",
            "visibility": "team",
            "team_id": team_id,
            "result": result,
        },
        headers={"Idempotency-Key": "test-team-result-key-001"},
    )
    assert saved.status_code == 201
    saved_json = saved.json()
    assert saved_json["visibility"] == "team"
    assert saved_json["result"]["source_version"] == "1.1.0"
    assert "processes" not in saved_json["result"]
    assert "input_required_kg_per_reference_unit" in saved_json["result"]["results"][0]
    replay = request(
        "POST",
        "/api/v1/estimates",
        {"title": "Sample footwear estimate", "visibility": "team", "team_id": team_id, "result": result},
        headers={"Idempotency-Key": "test-team-result-key-001"},
    )
    assert replay.status_code == 201
    assert replay.json()["id"] == saved_json["id"]

    active["user"] = users["member"]
    member_list = request("GET", "/api/v1/estimates")
    assert member_list.status_code == 200
    assert [row["id"] for row in member_list.json()] == [saved_json["id"]]
    assert request("GET", f"/api/v1/estimates/{saved_json['id']}").status_code == 200
    assert request("DELETE", f"/api/v1/estimates/{saved_json['id']}").status_code == 403

    member_share = request(
        "POST",
        "/api/v1/estimates",
        {
            "title": "Member cannot team-share",
            "visibility": "team",
            "team_id": team_id,
            "result": result,
        },
        headers={"Idempotency-Key": "test-member-result-key-002"},
    )
    assert member_share.status_code == 403

    active["user"] = users["outsider"]
    assert request("GET", "/api/v1/estimates").json() == []
    assert request("GET", f"/api/v1/estimates/{saved_json['id']}").status_code == 404

    active["user"] = users["owner"]
    assert request("DELETE", f"/api/v1/estimates/{saved_json['id']}").status_code == 200


def test_private_estimate_does_not_accept_raw_inputs(saved_api: Any) -> None:
    request = saved_api["request"]
    payload = {
        "title": "Private sample",
        "visibility": "private",
        "result": _result_payload(),
        "material_names": ["Should not be accepted"],
    }
    response = request(
        "POST", "/api/v1/estimates", payload,
        headers={"Idempotency-Key": "test-private-result-key-003"},
    )
    assert response.status_code == 422

    payload.pop("material_names")
    saved = request(
        "POST", "/api/v1/estimates", payload,
        headers={"Idempotency-Key": "test-private-result-key-003"},
    )
    assert saved.status_code == 201
    assert saved.json()["visibility"] == "private"
