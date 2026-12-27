"""
odoo-Auth RS256 JWT verification dependency for FastAPI.

Verifies stateless RS256 access tokens issued by the standalone Java Spring Boot
`auth-service` microservice (default http://localhost:8081) using its public JWKS
endpoint — no shared secret and no per-request call to auth-service or its database.

Environment variables:
    AUTH_JWKS_URL   (or AUTH_JWK_SET_URI)  default: http://localhost:8081/.well-known/jwks.json
    AUTH_ISSUER                            default: http://localhost:8081
    AUTH_ALGORITHMS                        default: RS256

Expected JWT claims (from odoo-Auth README):
    iss:   matches AUTH_ISSUER exactly
    sub:   user UUID string
    email: lowercase user email
    roles: list of role names without ROLE_ prefix (e.g. ["USER"], ["ADMIN", "USER"])
    iat / exp: unix epoch seconds (15-minute access token TTL)
"""

from __future__ import annotations

import logging
import os
from typing import Dict, List, Optional, Set, Tuple

import jwt as pyjwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient

logger = logging.getLogger(__name__)

DEFAULT_AUTH_ISSUER = "http://localhost:8081"
DEFAULT_AUTH_JWKS_URL = "http://localhost:8081/.well-known/jwks.json"
DEFAULT_JWKS_CACHE_LIFESPAN_SECONDS = 900  # 15 minutes

# Strict RS256 per odoo-Auth specification
ALGORITHMS: List[str] = ["RS256"]

_jwks_client: Optional[PyJWKClient] = None
_jwks_client_url: Optional[str] = None

_bearer_scheme = HTTPBearer(auto_error=False)


def get_auth_config() -> Tuple[str, str]:
    """Return (jwks_url, issuer) from environment variables with safe local defaults."""
    jwks_url = (
        os.getenv("AUTH_JWKS_URL")
        or os.getenv("AUTH_JWK_SET_URI")
        or DEFAULT_AUTH_JWKS_URL
    ).strip()
    issuer = (os.getenv("AUTH_ISSUER") or DEFAULT_AUTH_ISSUER).strip().rstrip("/")
    return jwks_url, issuer


def _get_jwks_client() -> PyJWKClient:
    """Lazily initialize (or recreate if URL changed) the cached JWKS client."""
    global _jwks_client, _jwks_client_url
    jwks_url, _ = get_auth_config()
    if not jwks_url:
        raise RuntimeError("AUTH_JWKS_URL is not configured")
    if _jwks_client is None or _jwks_client_url != jwks_url:
        _jwks_client = PyJWKClient(
            jwks_url,
            cache_keys=True,
            lifespan=DEFAULT_JWKS_CACHE_LIFESPAN_SECONDS,
            timeout=5,
        )
        _jwks_client_url = jwks_url
        logger.info("[JWTAuth] JWKS client initialized -> %s", jwks_url)
    return _jwks_client


def init_jwks_client() -> PyJWKClient:
    """Eagerly initialize the JWKS client."""
    return _get_jwks_client()


def reset_jwks_client() -> None:
    """Clear the cached JWKS client (useful for tests or key rotation)."""
    global _jwks_client, _jwks_client_url
    _jwks_client = None
    _jwks_client_url = None


# Highest first, the same order the TinyERP frontend uses to pick a workspace.
APP_ROLES = ("owner", "staff", "instructor", "learner", "parent")


def _with_role_alias(roles: Set[str]) -> Set[str]:
    """Mirror the ERP's AUTH_ROLE_MAP_*: USER/ADMIN count as a school role only when the token has none."""
    if roles & set(APP_ROLES):
        return roles
    mapped = {(os.getenv(f"AUTH_ROLE_MAP_{name.upper()}") or "").strip().lower() for name in roles & {"user", "admin"}}
    return roles | (mapped & set(APP_ROLES))


def primary_role(payload: Optional[Dict]) -> Optional[str]:
    """The one school role TinyAI works as for this caller, or None."""
    roles = extract_roles(payload or {})
    return next((role for role in APP_ROLES if role in roles), None)


def extract_roles(payload: Dict) -> Set[str]:
    """
    Extract normalized lowercase roles from an odoo-Auth JWT payload.

    Handles `roles: ["ADMIN", "USER"]` (primary), stripping an optional `ROLE_`
    prefix. Also accepts a single `role` claim string for backward compatibility
    with internal test payloads.
    """
    if not isinstance(payload, dict):
        return set()

    normalized: Set[str] = set()
    raw_roles = payload.get("roles")
    candidates: List[str] = []

    if isinstance(raw_roles, (list, tuple, set)):
        candidates.extend(str(r) for r in raw_roles if isinstance(r, str))
    elif isinstance(raw_roles, str) and raw_roles.strip():
        candidates.extend(part.strip() for part in raw_roles.split(",") if part.strip())

    single_role = payload.get("role")
    if isinstance(single_role, str) and single_role.strip():
        candidates.append(single_role)

    for raw in candidates:
        clean = raw.strip().upper()
        if clean.startswith("ROLE_"):
            clean = clean[5:]
        if clean:
            normalized.add(clean.lower())

    return _with_role_alias(normalized)


def is_admin_payload(payload: Dict) -> bool:
    """Return True if the verified JWT payload carries the ADMIN role."""
    roles = extract_roles(payload)
    return bool(roles & {"admin", "administrator", "superuser"})


def decode_and_verify_token(token: str) -> Dict:
    """
    Verify an RS256 JWT token against AUTH_JWKS_URL and AUTH_ISSUER.
    Raises HTTPException(401) on any verification error.
    """
    if not token or not isinstance(token, str):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing authorization token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    jwks_url, issuer = get_auth_config()
    try:
        jwks_client = _get_jwks_client()
        signing_key = jwks_client.get_signing_key_from_jwt(token)
        payload = pyjwt.decode(
            token,
            signing_key.key,
            algorithms=ALGORITHMS,
            issuer=issuer or None,
            options={
                "verify_aud": False,
                "require": ["sub", "exp"],
            },
        )
    except pyjwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except pyjwt.InvalidIssuerError:
        logger.warning("[JWTAuth] JWT rejected due to issuer mismatch (expected=%s).", issuer)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token issuer",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except pyjwt.InvalidTokenError as exc:
        logger.warning("[JWTAuth] JWT validation failed (%s).", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except Exception as exc:
        logger.error("[JWTAuth] JWKS verification error (%s) against %s.", type(exc).__name__, jwks_url)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token verification failed",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = str(payload.get("sub") or "").strip()
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing 'sub' claim",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return payload


async def get_current_user_payload(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer_scheme),
) -> dict:
    """Validate an odoo-Auth RS256 Bearer JWT and return the decoded claims payload."""
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_and_verify_token(credentials.credentials)

    # Normalize convenience role list without mutating original signature source
    roles = sorted(extract_roles(payload))
    if "roles" not in payload or not isinstance(payload.get("roles"), list):
        payload = {**payload, "roles": [r.upper() for r in roles] or ["USER"]}

    try:
        from utils.usage_context import update_token_usage_context
        update_token_usage_context(user_id=str(payload["sub"]))
    except Exception:
        pass

    return payload


async def get_current_user(
    payload: dict = Depends(get_current_user_payload),
) -> str:
    """Validate an odoo-Auth JWT and return the caller's `sub` (user ID)."""
    user_id = str(payload["sub"])
    logger.debug("[JWTAuth] Authenticated user=%s roles=%s", user_id, sorted(extract_roles(payload)))
    return user_id


async def require_admin_role(
    payload: dict = Depends(get_current_user_payload),
) -> dict:
    """Require the verified caller to hold the ADMIN role."""
    if not is_admin_payload(payload):
        logger.warning("[JWTAuth] Access denied for non-admin user=%s.", payload.get("sub"))
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: ADMIN role required.",
        )
    return payload


async def require_staff_role(
    payload: dict = Depends(get_current_user_payload),
) -> dict:
    """Require the verified caller to hold ADMIN, MANAGER, or department staff role."""
    roles = extract_roles(payload)
    if not (roles & {"admin", "administrator", "superuser", "manager", "finance", "procurement", "inventory", "staff"}):
        logger.warning("[JWTAuth] Staff access denied for user=%s.", payload.get("sub"))
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: staff or ADMIN role required.",
        )
    return payload


async def require_school_role(
    payload: dict = Depends(get_current_user_payload),
) -> dict:
    """Require OWNER or STAFF, for school-wide access such as A2A delegation."""
    if not (extract_roles(payload) & {"owner", "staff"}):
        logger.warning("[JWTAuth] School-wide access denied for user=%s.", payload.get("sub"))
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This is available to OWNER and STAFF only.",
        )
    return payload


async def require_tinyai_role(
    payload: dict = Depends(get_current_user_payload),
) -> dict:
    """Require any school role. What each role can read is decided per tool."""
    if primary_role(payload) is None:
        logger.warning("[JWTAuth] TinyAI access denied for user=%s.", payload.get("sub"))
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="TinyAI needs a school role. Ask the office to set up your account.",
        )
    return payload


async def get_current_user_with_email(
    payload: dict = Depends(get_current_user_payload),
) -> dict:
    """Return user_id, email, roles, and verified JWT claims."""
    return {
        "user_id": str(payload["sub"]),
        "email": str(payload.get("email") or "").strip().lower(),
        "roles": sorted(extract_roles(payload)) or ["user"],
        "is_admin": is_admin_payload(payload),
        "claims": payload,
    }
