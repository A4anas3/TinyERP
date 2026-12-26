"""
Customer & Admin ERP REST endpoints guarded by odoo-Auth RS256 JWT.

Customer routes (`/api/erp/*`): any valid JWT (USER or ADMIN).
Admin routes (`/api/admin/*`): strictly require ADMIN role via `require_admin_role`.
"""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from security.jwt_auth import (
    extract_roles,
    get_current_user_payload,
    is_admin_payload,
    require_admin_role,
)
from security.tenant import resolve_tenant_id
from tinyerp.erp.store import VALID_ORDER_STATUSES, erp_store, load_erp_tools_config

erp_router = APIRouter(prefix="/api/erp", tags=["ERP Customer API"])
admin_erp_router = APIRouter(
    prefix="/api/admin",
    tags=["ERP Admin API"],
    dependencies=[Depends(require_admin_role)],
)


class CreateOrderRequest(BaseModel):
    item: str = Field(..., min_length=2, max_length=200)
    qty: int = Field(default=1, ge=1, le=1000)
    unit_price: float = Field(default=1000.0, ge=0.0, le=10_000_000.0)
    customer_name: Optional[str] = Field(default=None, max_length=150)
    notes: Optional[str] = Field(default="", max_length=500)


class UpdateOrderStatusRequest(BaseModel):
    status: Literal["PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"]
    tracking_number: Optional[str] = Field(default=None, max_length=80)
    notes: Optional[str] = Field(default=None, max_length=500)


class ApprovalDecisionRequest(BaseModel):
    decision: Literal["approve", "reject"]
    note: Optional[str] = Field(default="", max_length=500)


def _caller_identity(claims: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(claims.get("sub") or ""),
        "email": str(claims.get("email") or "").strip().lower(),
        "roles": sorted(r.upper() for r in extract_roles(claims)) or ["USER"],
        "is_admin": is_admin_payload(claims),
        "tenant_id": resolve_tenant_id(claims),
    }


# ── Customer / Authenticated User Endpoints ───────────────────────────────────

@erp_router.get("/me")
async def get_caller_profile(claims: dict = Depends(get_current_user_payload)) -> Dict[str, Any]:
    return _caller_identity(claims)


@erp_router.get("/tools")
async def list_configured_tools(claims: dict = Depends(get_current_user_payload)) -> Dict[str, Any]:
    cfg = load_erp_tools_config()
    caller_roles = extract_roles(claims)
    is_admin = is_admin_payload(claims)
    visible = {}
    for name, meta in (cfg.get("tools") or {}).items():
        if not isinstance(meta, dict) or not meta.get("enabled", True):
            continue
        allowed = {str(r).lower() for r in (meta.get("roles") or [])}
        if is_admin or not allowed or (caller_roles & allowed):
            visible[name] = meta
    return {"version": cfg.get("version", "1.0"), "tools": visible}


@erp_router.get("/orders")
async def list_customer_orders(
    order_status: Optional[str] = Query(default=None, alias="status"),
    q: Optional[str] = Query(default=None, max_length=120),
    limit: int = Query(default=50, ge=1, le=200),
    claims: dict = Depends(get_current_user_payload),
) -> Dict[str, Any]:
    caller = _caller_identity(claims)
    orders = await erp_store.list_orders(
        tenant_id=caller["tenant_id"],
        user_id=caller["id"],
        user_email=caller["email"],
        is_admin=caller["is_admin"],
        status=order_status,
        q=q,
        limit=limit,
    )
    return {"caller": caller, "orders": orders, "total": len(orders)}


@erp_router.get("/orders/{order_id}")
async def get_customer_order(
    order_id: str,
    claims: dict = Depends(get_current_user_payload),
) -> Dict[str, Any]:
    caller = _caller_identity(claims)
    order = await erp_store.get_order(order_id, tenant_id=caller["tenant_id"])
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    owner = str(order.get("owner_id") or "")
    email = str(order.get("customer_email") or "").lower()
    if not caller["is_admin"] and owner not in {"demo", caller["id"]} and email != caller["email"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied to this order.")
    return order


@erp_router.post("/orders", status_code=status.HTTP_201_CREATED)
async def create_customer_order(
    req: CreateOrderRequest,
    claims: dict = Depends(get_current_user_payload),
) -> Dict[str, Any]:
    caller = _caller_identity(claims)
    return await erp_store.create_order(
        owner_id=caller["id"],
        customer_name=req.customer_name or caller["email"].split("@")[0].title() or "Customer",
        customer_email=caller["email"] or f"{caller['id']}@local",
        item=req.item,
        qty=req.qty,
        unit_price=req.unit_price,
        notes=req.notes or "",
        tenant_id=caller["tenant_id"],
    )


@erp_router.get("/summary")
async def get_customer_summary(claims: dict = Depends(get_current_user_payload)) -> Dict[str, Any]:
    caller = _caller_identity(claims)
    orders = await erp_store.list_orders(
        tenant_id=caller["tenant_id"],
        user_id=caller["id"],
        user_email=caller["email"],
        is_admin=caller["is_admin"],
        limit=200,
    )
    counts = {s: 0 for s in VALID_ORDER_STATUSES}
    total_spend = 0.0
    for o in orders:
        st = str(o.get("status", "PENDING")).upper()
        counts[st] = counts.get(st, 0) + 1
        if st != "CANCELLED":
            total_spend += float(o.get("amount", 0.0))
    return {
        "caller": caller,
        "total_orders": len(orders),
        "total_amount": round(total_spend, 2),
        "currency": "INR",
        "counts_by_status": counts,
        "recent_orders": orders[:5],
    }


# ── Admin-Only Endpoints (ADMIN role enforced by router dependency) ───────────

@admin_erp_router.get("/overview")
async def admin_overview(admin_claims: dict = Depends(require_admin_role)) -> Dict[str, Any]:
    tenant_id = resolve_tenant_id(admin_claims)
    kpis = await erp_store.compute_kpi_snapshot(tenant_id=tenant_id)
    audit = await erp_store.list_audit_logs(tenant_id=tenant_id, limit=15)
    return {
        "caller": _caller_identity(admin_claims),
        "snapshot": kpis,
        "recent_audit": audit,
    }


@admin_erp_router.get("/orders")
async def admin_list_orders(
    order_status: Optional[str] = Query(default=None, alias="status"),
    q: Optional[str] = Query(default=None, max_length=120),
    limit: int = Query(default=100, ge=1, le=200),
    admin_claims: dict = Depends(require_admin_role),
) -> Dict[str, Any]:
    caller = _caller_identity(admin_claims)
    orders = await erp_store.list_orders(
        tenant_id=caller["tenant_id"],
        is_admin=True,
        status=order_status,
        q=q,
        limit=limit,
    )
    return {"caller": caller, "orders": orders, "total": len(orders)}


@admin_erp_router.patch("/orders/{order_id}/status")
async def admin_update_order_status(
    order_id: str,
    req: UpdateOrderStatusRequest,
    admin_claims: dict = Depends(require_admin_role),
) -> Dict[str, Any]:
    caller = _caller_identity(admin_claims)
    updated = await erp_store.update_order_status(
        order_id=order_id,
        new_status=req.status,
        actor_user_id=caller["id"],
        tenant_id=caller["tenant_id"],
        tracking_number=req.tracking_number,
        notes=req.notes,
    )
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    return updated


@admin_erp_router.get("/purchase-orders")
async def admin_list_purchase_orders(
    po_status: str = Query(default="all", alias="status"),
    limit: int = Query(default=50, ge=1, le=100),
    admin_claims: dict = Depends(require_admin_role),
) -> Dict[str, Any]:
    tenant_id = resolve_tenant_id(admin_claims)
    items = await erp_store.list_purchase_orders(tenant_id=tenant_id, status=po_status, limit=limit)
    return {"items": items, "total": len(items), "total_amount": round(sum(float(p.get("amount", 0.0)) for p in items), 2)}


@admin_erp_router.get("/invoices")
async def admin_list_invoices(
    aging_bucket: str = Query(default="all"),
    limit: int = Query(default=50, ge=1, le=100),
    admin_claims: dict = Depends(require_admin_role),
) -> Dict[str, Any]:
    tenant_id = resolve_tenant_id(admin_claims)
    items = await erp_store.list_invoices(tenant_id=tenant_id, aging_bucket=aging_bucket, limit=limit)
    return {"items": items, "total": len(items)}


@admin_erp_router.get("/inventory")
async def admin_list_inventory(
    severity: str = Query(default="all"),
    warehouse_code: Optional[str] = Query(default=None),
    admin_claims: dict = Depends(require_admin_role),
) -> Dict[str, Any]:
    tenant_id = resolve_tenant_id(admin_claims)
    alerts = await erp_store.list_inventory_alerts(
        tenant_id=tenant_id,
        warehouse_code=warehouse_code,
        severity=severity,
    )
    return {"alerts": alerts, "total": len(alerts)}


@admin_erp_router.get("/approvals")
async def admin_list_approvals(admin_claims: dict = Depends(require_admin_role)) -> Dict[str, Any]:
    tenant_id = resolve_tenant_id(admin_claims)
    items = await erp_store.list_approvals(tenant_id=tenant_id)
    return {"items": items, "total": len(items)}


@admin_erp_router.post("/approvals/{proposal_id}/decision")
async def admin_decide_approval(
    proposal_id: str,
    req: ApprovalDecisionRequest,
    admin_claims: dict = Depends(require_admin_role),
) -> Dict[str, Any]:
    caller = _caller_identity(admin_claims)
    result = await erp_store.decide_approval(
        proposal_id=proposal_id,
        decision=req.decision,
        actor_user_id=caller["id"],
        note=req.note or "",
        tenant_id=caller["tenant_id"],
    )
    if not result:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Approval proposal not found.")
    return result


@admin_erp_router.get("/audit-logs")
async def admin_list_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    admin_claims: dict = Depends(require_admin_role),
) -> Dict[str, Any]:
    tenant_id = resolve_tenant_id(admin_claims)
    logs = await erp_store.list_audit_logs(tenant_id=tenant_id, limit=limit)
    return {"items": logs, "total": len(logs)}
