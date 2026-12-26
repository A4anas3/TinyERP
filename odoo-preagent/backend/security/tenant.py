"""Tenant selection for authenticated requests."""

from typing import Any, Dict, Optional

from fastapi import HTTPException


def resolve_tenant_id(caller_claims: Optional[Dict[str, Any]] = None) -> str:
    """
    Extract tenant_id from verified JWT claims with safe 'default' fallback.
    odoo-Auth emits minimal claims (sub, email, roles, iss, iat, exp), so 'default'
    is used unless a custom tenant_id/org_id claim is added.
    """
    if isinstance(caller_claims, dict):
        for key in ("tenant_id", "tenantId", "org_id", "orgId"):
            val = caller_claims.get(key)
            if isinstance(val, str) and val.strip():
                return val.strip()
    return "default"


def verified_tenant(claims: dict, requested: Optional[str]) -> str:
    """Ensure a client-requested tenant does not cross the authenticated account's tenant."""
    tenant = resolve_tenant_id(claims)
    if requested not in (None, "", "default", tenant):
        raise HTTPException(
            status_code=403,
            detail="Tenant does not match the authenticated account.",
        )
    return tenant
