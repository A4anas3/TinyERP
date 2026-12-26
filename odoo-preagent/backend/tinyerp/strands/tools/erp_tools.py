"""ERP @tools enforcing odoo-Auth caller RBAC, tenant isolation, and two-phase write approvals.

Backed by `tinyerp.erp.erp_store` (MongoDB when connected, seeded in-memory fallback otherwise)
so demos work out of the box without an external ERP server.
NEVER accept tenant_id or user_id from LLM tool arguments — always read from verified caller claims.
"""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Literal, Optional

from strands import ToolContext, tool

from tinyerp.core.auth_context import extract_caller_roles, get_caller_claims, requires
from tinyerp.erp.store import erp_store


def _caller_scope() -> Dict[str, str]:
    claims = get_caller_claims() or {}
    return {
        "user_id": str(claims.get("sub") or ""),
        "email": str(claims.get("email") or "").strip().lower(),
        "tenant_id": str(claims.get("tenant_id") or claims.get("org_id") or "default"),
        "company_id": str(claims.get("company_id") or "default"),
        "branch_id": str(claims.get("branch_id") or "all"),
    }


def _is_admin() -> bool:
    claims = get_caller_claims() or {}
    return "admin" in extract_caller_roles(claims)


def _audit_record(action: str, scope: Dict[str, str], payload: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "audit_id": f"aud_{uuid.uuid4().hex[:12]}",
        "action": action,
        "tenant_id": scope["tenant_id"],
        "company_id": scope["company_id"],
        "actor_user_id": scope["user_id"],
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "summary": payload,
    }


@tool(
    name="erp_get_customer_orders",
    description="Look up customer sales orders, tracking numbers, and delivery status. Read-only, scoped to caller (admins see all).",
)
@requires("user", "sales", "manager", "admin")
async def erp_get_customer_orders(
    order_number: Optional[str] = None,
    status: Literal["ALL", "PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"] = "ALL",
    limit: int = 20,
) -> str:
    scope = _caller_scope()
    safe_limit = max(1, min(int(limit), 100))
    if order_number and order_number.strip():
        order = await erp_store.get_order(order_number.strip(), tenant_id=scope["tenant_id"])
        if not order:
            return json.dumps({"scope": scope, "orders": [], "note": f"Order '{order_number}' not found."})
        if not _is_admin() and str(order.get("owner_id")) not in {"demo", scope["user_id"]} and str(order.get("customer_email", "")).lower() != scope["email"]:
            return json.dumps({"error": "Forbidden: order belongs to another account.", "status_code": 403})
        return json.dumps({"source": "erp_store", "scope": scope, "orders": [order], "total": 1})

    orders = await erp_store.list_orders(
        tenant_id=scope["tenant_id"],
        user_id=scope["user_id"],
        user_email=scope["email"],
        is_admin=_is_admin(),
        status=status,
        limit=safe_limit,
    )
    return json.dumps({
        "source": "erp_store",
        "scope": scope,
        "status_filter": status,
        "orders": orders,
        "total": len(orders),
    })


@tool(
    name="erp_get_po_summary",
    description="Fetch Purchase Order (PO) summary counts and totals filtered by status. Read-only.",
)
@requires("user", "procurement", "finance", "manager", "admin")
async def erp_get_po_summary(
    status: Literal["all", "pending_approval", "approved", "received", "closed", "rejected", "hold"] = "pending_approval",
    limit: int = 20,
) -> str:
    scope = _caller_scope()
    safe_limit = max(1, min(int(limit), 100))
    items = await erp_store.list_purchase_orders(
        tenant_id=scope["tenant_id"],
        status=status,
        limit=safe_limit,
    )
    total_amount = round(sum(float(i.get("amount", 0.0)) for i in items), 2)
    return json.dumps({
        "source": "erp_store",
        "scope": scope,
        "status_filter": status,
        "limit": safe_limit,
        "items": items,
        "totals": {"count": len(items), "amount": total_amount, "currency": "INR"},
    })


@tool(
    name="erp_get_invoice_status",
    description="Look up invoice payment and reconciliation status by invoice number or aging bucket. Read-only.",
)
@requires("user", "finance", "manager", "admin")
async def erp_get_invoice_status(
    invoice_number: Optional[str] = None,
    aging_bucket: Literal["all", "0-30", "31-60", "61-90", "90+"] = "all",
    limit: int = 25,
) -> str:
    scope = _caller_scope()
    safe_limit = max(1, min(int(limit), 100))
    items = await erp_store.list_invoices(
        tenant_id=scope["tenant_id"],
        invoice_number=invoice_number,
        aging_bucket=aging_bucket,
        limit=safe_limit,
    )
    return json.dumps({
        "source": "erp_store",
        "scope": scope,
        "invoice_number": (invoice_number or "").strip() or None,
        "aging_bucket": aging_bucket,
        "limit": safe_limit,
        "items": items,
        "totals": {
            "count": len(items),
            "amount": round(sum(float(i.get("amount", 0.0)) for i in items), 2),
            "currency": "INR",
        },
    })


@tool(
    name="erp_get_inventory_alerts",
    description="List low-stock or reorder-threshold SKU alerts for the caller's tenant/branch. Read-only.",
)
@requires("user", "inventory", "procurement", "manager", "admin")
async def erp_get_inventory_alerts(
    warehouse_code: Optional[str] = None,
    severity: Literal["all", "critical", "warning"] = "all",
) -> str:
    scope = _caller_scope()
    alerts = await erp_store.list_inventory_alerts(
        tenant_id=scope["tenant_id"],
        warehouse_code=warehouse_code,
        severity=severity,
    )
    return json.dumps({
        "source": "erp_store",
        "scope": scope,
        "warehouse_code": (warehouse_code or "").strip() or None,
        "severity": severity,
        "alerts": alerts,
        "total": len(alerts),
    })


@tool(
    name="erp_get_kpi_snapshot",
    description="Fetch verified executive ERP KPI snapshot (revenue, receivables, payables, stock value). Read-only.",
)
@requires("finance", "manager", "admin")
async def erp_get_kpi_snapshot(period: str = "current_month") -> str:
    scope = _caller_scope()
    snapshot = await erp_store.compute_kpi_snapshot(
        tenant_id=scope["tenant_id"],
        period=str(period or "current_month").strip(),
    )
    return json.dumps({
        "scope": scope,
        **snapshot,
    })


@tool(
    name="erp_propose_po_action",
    description=(
        "TWO-PHASE WRITE: Propose approving, rejecting, or holding a Purchase Order. "
        "Does NOT mutate ERP state — saves a preview proposal for human ADMIN approval."
    ),
    context=True,
)
@requires("procurement", "finance", "manager", "admin")
async def erp_propose_po_action(
    tool_context: ToolContext,
    po_number: str,
    action: Literal["approve", "reject", "hold"],
    reason: str,
) -> str:
    scope = _caller_scope()
    clean_po = str(po_number or "").strip().upper()
    clean_reason = str(reason or "").strip()
    if not clean_po or not clean_reason:
        return json.dumps({"error": "Both po_number and reason are required."})

    idempotency_key = f"po_{clean_po}_{action}_{uuid.uuid4().hex[:8]}"
    preview = {
        "approval_required": True,
        "executed": False,
        "idempotency_key": idempotency_key,
        "target": {"entity": "purchase_order", "po_number": clean_po},
        "proposed_change": {"action": action, "reason": clean_reason},
        "scope": scope,
        "audit_preview": _audit_record(
            f"po.{action}.proposed",
            scope,
            {"po_number": clean_po, "reason": clean_reason, "idempotency_key": idempotency_key},
        ),
        "next_step": "Present this preview to the user. An ADMIN can confirm or reject it in the Admin Console (/admin) or via POST /api/admin/approvals/{proposal_id}/decision.",
    }
    await erp_store.record_approval_proposal(preview)
    await erp_store.append_audit(
        f"po.{action}.proposed",
        scope["user_id"],
        scope["tenant_id"],
        {"po_number": clean_po, "reason": clean_reason, "idempotency_key": idempotency_key},
    )
    return json.dumps(preview)


ERP_TOOLS: Dict[str, Any] = {
    "erp_get_customer_orders": erp_get_customer_orders,
    "erp_get_po_summary": erp_get_po_summary,
    "erp_get_invoice_status": erp_get_invoice_status,
    "erp_get_inventory_alerts": erp_get_inventory_alerts,
    "erp_get_kpi_snapshot": erp_get_kpi_snapshot,
    "erp_propose_po_action": erp_propose_po_action,
}
