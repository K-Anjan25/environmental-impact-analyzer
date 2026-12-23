"""Google ID-token authentication; estimates are never authenticated by email alone."""

from __future__ import annotations

import os
from typing import Annotated, cast

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from google.auth.exceptions import GoogleAuthError
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import id_token
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .db import get_db
from .saved_models import User
from .saved_schemas import AuthenticatedUser

_bearer = HTTPBearer(auto_error=False)
_google_request = GoogleRequest()


def current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    session: Annotated[Session, Depends(get_db)],
) -> AuthenticatedUser:
    """Verify an ID token's signature, issuer, expiry, audience, and verified email."""

    client_id = os.getenv("GOOGLE_CLIENT_ID")
    if not client_id:
        raise HTTPException(status_code=503, detail="Google sign-in is not configured.")
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Sign in with Google to access saved estimates.")

    try:
        claims = id_token.verify_oauth2_token(
            credentials.credentials,
            _google_request,
            audience=client_id,
            clock_skew_in_seconds=30,
        )  # type: ignore[no-untyped-call]  # google-auth's verification function lacks type annotations.
    except (GoogleAuthError, ValueError, KeyError) as error:
        raise HTTPException(status_code=401, detail="Google sign-in token is invalid or expired.") from error

    subject = claims.get("sub")
    email = claims.get("email")
    if not isinstance(subject, str) or not subject or not isinstance(email, str):
        raise HTTPException(status_code=401, detail="Google sign-in token is missing required claims.")
    if claims.get("email_verified") is not True:
        raise HTTPException(status_code=403, detail="Use a verified Google email address.")

    user = session.scalar(select(User).where(User.google_sub == subject))
    if user is None:
        user = User(
            google_sub=subject,
            email=email.lower(),
            display_name=cast(str | None, claims.get("name")),
            email_verified=True,
        )
        session.add(user)
        try:
            session.commit()
        except IntegrityError:
            # A simultaneous first request may have inserted this Google subject already.
            session.rollback()
            user = session.scalar(select(User).where(User.google_sub == subject))
            if user is None:
                raise
    else:
        user.email = email.lower()
        user.display_name = cast(str | None, claims.get("name"))
        user.email_verified = True
        session.commit()

    return AuthenticatedUser(id=user.id, email=user.email, display_name=user.display_name)
