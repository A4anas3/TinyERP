"""
Centralized caller JWT verification, ContextVar propagation, and role-guard decorator
for authenticated TinyERP Copilot agent tools.

Security invariants:
- JWT is verified via odoo-Auth RS256 JWKS (`security.jwt_auth.get_current_user_payload`)
  once per incoming HTTP request and bound into `_claims_var` / `_jwt_var`.
- Protected tools decorated with `@requires(...)` fail closed (401/403) if no verified
  caller claims exist in context (or explicitly verified `auth_token` fails).
- Never falls back to static service tokens and never logs raw JWTs or private claims.
"""

from __future__ import annotations

from contextlib import contextmanager
from contextvars import ContextVar, Token
import functools
import logging
from typing import Any, Callable, Dict, Iterator, Optional, Set, Tuple

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from security.jwt_auth import extract_roles, get_current_user_payload

logger = logging.getLogger(__name__)

_claims_var: ContextVar[Optional[Dict[str, Any]]] = ContextVar("caller_claims", default=None)
_jwt_var: ContextVar[Optional[str]] = ContextVar("caller_jwt", default=None)


def normalize_jwt(raw_token: Optional[str]) -> Optional[str]:
    """Normalizes a bearer token string; returns None if missing or malformed."""
    if not isinstance(raw_token, str):
        return None
    stripped = raw_token.strip()
    if not stripped:
        return None
    if stripped.lower().startswith("bearer "):
        stripped = stripped[7:].strip()
    if not stripped or any(ch.isspace() for ch in stripped):
        return None
    return stripped


def set_caller_claims(claims: Optional[Dict[str, Any]]) -> Token:
    """Binds verified caller JWT claims into the current async context."""
    return _claims_var.set(claims)


def reset_caller_claims(ctx_token: Token) -> None:
    """Restores the previous caller claims context."""
    _claims_var.reset(ctx_token)


def get_caller_claims() -> Optional[Dict[str, Any]]:
    """Reads verified caller JWT claims from the current async context, if bound."""
    return _claims_var.get()


def set_caller_jwt(token: Optional[str]) -> Token:
    """Binds the caller's raw JWT into the current async context."""
    return _jwt_var.set(normalize_jwt(token) if token else None)


def reset_caller_jwt(ctx_token: Token) -> None:
    """Restores the previous caller JWT context."""
    _jwt_var.reset(ctx_token)


def get_caller_jwt() -> Optional[str]:
    """Reads the currently bound caller JWT from async context, if any."""
    return _jwt_var.get()


@contextmanager
def caller_auth_context(
    *,
    claims: Optional[Dict[str, Any]] = None,
    token: Optional[str] = None,
) -> Iterator[None]:
    """Context manager binding verified caller claims and/or raw JWT for a single run."""
    c_tok = set_caller_claims(claims)
    j_tok = set_caller_jwt(token)
    try:
        yield
    finally:
        reset_caller_jwt(j_tok)
        reset_caller_claims(c_tok)


@contextmanager
def caller_jwt_context(token: Optional[str]) -> Iterator[None]:
    """Backwards-compatible context manager binding caller JWT (clears stale claims when None)."""
    existing_claims = None if token is None else _claims_var.get()
    c_tok = set_caller_claims(existing_claims)
    j_tok = set_caller_jwt(token)
    try:
        yield
    finally:
        reset_caller_jwt(j_tok)
        reset_caller_claims(c_tok)


def extract_caller_roles(claims: Dict[str, Any]) -> Set[str]:
    """
    Extract normalized lowercase ERP roles from verified odoo-Auth JWT claims.

    - `ADMIN` expands to {"admin", "manager", "user"} so admins can operate all ERP tools.
    - `USER` maps to {"user"} (customer/standard user).
    - Optional ERP department roles (`FINANCE`, `PROCUREMENT`, `INVENTORY`, `SALES`, `HR`, `MANAGER`)
      are preserved alongside `"user"`.
    """
    if not isinstance(claims, dict):
        return set()

    sub = str(claims.get("sub") or "").strip()
    if not sub:
        return set()

    raw_roles = extract_roles(claims)
    roles: Set[str] = set()

    for low in raw_roles:
        if low in {"admin", "administrator", "superuser"}:
            roles.update({"admin", "manager", "finance", "procurement", "inventory", "sales", "hr", "user"})
        elif low in {"manager", "finance", "procurement", "hr", "sales", "inventory"}:
            roles.update({low, "user"})
        elif low == "user":
            roles.add("user")
        else:
            roles.add(low)

    if not roles:
        roles.add("user")
    return roles


async def verify_jwt_once(token: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    """
    Verify a bearer JWT using the odoo-Auth RS256 JWKS verifier (`get_current_user_payload`).
    Returns (claims_dict, error_message) and never logs token or claims.
    """
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)
    try:
        payload = await get_current_user_payload(credentials)
    except HTTPException as exc:
        logger.warning("[AuthContext] Caller JWT rejected (status=%s).", exc.status_code)
        detail = str(exc.detail) if exc.detail else "Invalid or expired token."
        return None, detail
    except Exception:
        logger.warning("[AuthContext] Caller JWT verification failed.")
        return None, "Token verification failed."

    if not isinstance(payload, dict):
        return None, "Invalid token payload."
    user_id = str(payload.get("sub") or "").strip()
    if not user_id:
        return None, "Token missing 'sub' claim."
    return payload, None


def _build_auth_error(
    error_defaults: Dict[str, Any],
    message: str,
    status_code: int,
) -> Dict[str, Any]:
    return {
        **error_defaults,
        "error": message,
        "status_code": status_code,
    }


def requires(
    *allowed_roles: str,
    error_defaults: Optional[Dict[str, Any]] = None,
) -> Callable:
    """
    Decorator enforcing verified odoo-Auth RS256 JWT + role authorization on async tool handlers.
    Reads pre-verified `_claims_var` set at the FastAPI route boundary; if an explicit
    `auth_token` kwarg or `_jwt_var` is present without `_claims_var`, verifies it once via JWKS.
    """
    normalized_required = {r.strip().lower() for r in allowed_roles if str(r).strip()}
    defaults = dict(error_defaults or {})

    def _decorator(func: Callable) -> Callable:
        @functools.wraps(func)
        async def _wrapper(*args: Any, **kwargs: Any) -> Any:
            explicit_token = kwargs.get("auth_token")
            claims: Optional[Dict[str, Any]] = None
            raw_token: Optional[str] = None
            temp_claims_token: Optional[Token] = None
            temp_jwt_token: Optional[Token] = None

            if explicit_token is not None:
                raw_token = normalize_jwt(explicit_token)
                if not raw_token:
                    logger.warning("[AuthContext] Rejected %s (empty/invalid auth_token).", func.__name__)
                    return _build_auth_error(defaults, "Authentication required: missing JWT.", 401)
                claims, err = await verify_jwt_once(raw_token)
                if err or not claims:
                    return _build_auth_error(
                        defaults,
                        f"Authentication failed: {err or 'Invalid token.'}",
                        401,
                    )
                temp_claims_token = set_caller_claims(claims)
                temp_jwt_token = set_caller_jwt(raw_token)
            else:
                claims = _claims_var.get()
                if claims is None:
                    raw_token = normalize_jwt(_jwt_var.get())
                    if not raw_token:
                        logger.warning("[AuthContext] Rejected unauthenticated %s (missing JWT/claims).", func.__name__)
                        return _build_auth_error(defaults, "Authentication required: missing JWT.", 401)
                    claims, err = await verify_jwt_once(raw_token)
                    if err or not claims:
                        return _build_auth_error(
                            defaults,
                            f"Authentication failed: {err or 'Invalid token.'}",
                            401,
                        )
                    temp_claims_token = set_caller_claims(claims)

            try:
                user_id = str(claims.get("sub") or "").strip() if isinstance(claims, dict) else ""
                if not user_id:
                    return _build_auth_error(defaults, "Authentication failed: Token missing 'sub' claim.", 401)

                if normalized_required:
                    caller_roles = extract_caller_roles(claims)
                    if not (caller_roles & normalized_required):
                        logger.warning("[AuthContext] Forbidden %s for caller role mismatch.", func.__name__)
                        return _build_auth_error(defaults, "Forbidden: insufficient role permissions.", 403)

                return await func(*args, **kwargs)
            finally:
                if temp_jwt_token is not None:
                    reset_caller_jwt(temp_jwt_token)
                if temp_claims_token is not None:
                    reset_caller_claims(temp_claims_token)

        return _wrapper

    return _decorator
