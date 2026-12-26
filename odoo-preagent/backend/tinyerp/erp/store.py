"""
ERP demo & operational data store with MongoDB persistence and seamless in-memory fallback.

Provides realistic seeded orders, purchase orders, invoices, inventory alerts,
two-phase PO approval proposals, and append-only audit logs so the hackathon demo
works out of the box with ZERO external ERP or database setup.

When MongoDB is initialized (via `tinyerp.core.database.mongodb`), operations
automatically persist to `erp_*` collections; otherwise they run cleanly in memory.
"""

from __future__ import annotations

import copy
import logging
import os
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import yaml

logger = logging.getLogger(__name__)

VALID_ORDER_STATUSES = ("PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED")
VALID_PO_STATUSES = ("pending_approval", "approved", "received", "closed", "rejected", "hold")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _date_offset(days: int) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days)).date().isoformat()


def _build_seed_orders() -> List[Dict[str, Any]]:
    return [
        {
            "id": "ord-1001",
            "order_number": "SO-2026-1001",
            "customer_name": "Demo Customer",
            "customer_email": "alice@example.com",
            "owner_id": "demo",
            "tenant_id": "default",
            "item": "Mechanical Keyboard Pro",
            "items": [
                {"sku": "KB-MECH-01", "name": "Mechanical Keyboard Pro", "qty": 2, "unit_price": 4500.0},
                {"sku": "WR-REST-02", "name": "Ergonomic Wrist Rest", "qty": 2, "unit_price": 750.0},
            ],
            "status": "SHIPPED",
            "amount": 10500.0,
            "currency": "INR",
            "tracking_number": "TRK-IND-884210",
            "expected_delivery": _date_offset(2),
            "created_at": (datetime.now(timezone.utc) - timedelta(days=3)).isoformat(),
            "updated_at": (datetime.now(timezone.utc) - timedelta(hours=6)).isoformat(),
            "notes": "Dispatched from Bengaluru Fulfillment Hub.",
        },
        {
            "id": "ord-1002",
            "order_number": "SO-2026-1002",
            "customer_name": "Demo Customer",
            "customer_email": "alice@example.com",
            "owner_id": "demo",
            "tenant_id": "default",
            "item": "USB-C Thunderbolt Dock",
            "items": [
                {"sku": "DK-USBC-09", "name": "USB-C Thunderbolt Dock", "qty": 1, "unit_price": 6990.0},
            ],
            "status": "PROCESSING",
            "amount": 6990.0,
            "currency": "INR",
            "tracking_number": None,
            "expected_delivery": _date_offset(5),
            "created_at": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat(),
            "updated_at": (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat(),
            "notes": "Packing in progress at Mumbai West Warehouse.",
        },
        {
            "id": "ord-1003",
            "order_number": "SO-2026-1003",
            "customer_name": "Aarav Mehta",
            "customer_email": "aarav@acme.in",
            "owner_id": "demo",
            "tenant_id": "default",
            "item": "27-inch 4K IPS Monitor (x3)",
            "items": [
                {"sku": "MN-4K27-03", "name": "27-inch 4K IPS Monitor", "qty": 3, "unit_price": 24500.0},
            ],
            "status": "DELIVERED",
            "amount": 73500.0,
            "currency": "INR",
            "tracking_number": "TRK-IND-771094",
            "expected_delivery": _date_offset(-2),
            "created_at": (datetime.now(timezone.utc) - timedelta(days=10)).isoformat(),
            "updated_at": (datetime.now(timezone.utc) - timedelta(days=2)).isoformat(),
            "notes": "Signed and received by front desk.",
        },
        {
            "id": "ord-1004",
            "order_number": "SO-2026-1004",
            "customer_name": "Neha Kapoor",
            "customer_email": "neha@northstar.co",
            "owner_id": "demo",
            "tenant_id": "default",
            "item": "Smart Barcode Scanner Kit",
            "items": [
                {"sku": "BC-SCAN-11", "name": "Smart Barcode Scanner Kit", "qty": 4, "unit_price": 3200.0},
            ],
            "status": "PENDING",
            "amount": 12800.0,
            "currency": "INR",
            "tracking_number": None,
            "expected_delivery": _date_offset(7),
            "created_at": (datetime.now(timezone.utc) - timedelta(hours=4)).isoformat(),
            "updated_at": (datetime.now(timezone.utc) - timedelta(hours=4)).isoformat(),
            "notes": "Awaiting warehouse allocation.",
        },
        {
            "id": "ord-1005",
            "order_number": "SO-2026-1005",
            "customer_name": "Rohan Sharma",
            "customer_email": "rohan@vertexops.in",
            "owner_id": "demo",
            "tenant_id": "default",
            "item": "Thermal Label Printer Bundle",
            "items": [
                {"sku": "PR-THRM-05", "name": "Thermal Label Printer", "qty": 2, "unit_price": 8400.0},
                {"sku": "LB-ROLL-50", "name": "Thermal Label Rolls (50-pack)", "qty": 5, "unit_price": 650.0},
            ],
            "status": "SHIPPED",
            "amount": 20050.0,
            "currency": "INR",
            "tracking_number": "TRK-IND-901235",
            "expected_delivery": _date_offset(1),
            "created_at": (datetime.now(timezone.utc) - timedelta(days=4)).isoformat(),
            "updated_at": (datetime.now(timezone.utc) - timedelta(hours=12)).isoformat(),
            "notes": "Express courier — out for regional transit.",
        },
    ]


def _build_seed_purchase_orders() -> List[Dict[str, Any]]:
    return [
        {
            "po_number": "PO-1001",
            "vendor": "Precision Components Pvt Ltd",
            "department": "Procurement",
            "status": "pending_approval",
            "amount": 148000.0,
            "currency": "INR",
            "requested_by": "ops@tinyerp.local",
            "created_at": _date_offset(-2),
            "notes": "Q4 replenishment for thermal printers & scanners.",
            "tenant_id": "default",
        },
        {
            "po_number": "PO-1002",
            "vendor": "Apex Displays India",
            "department": "IT & Hardware",
            "status": "pending_approval",
            "amount": 294000.0,
            "currency": "INR",
            "requested_by": "it@tinyerp.local",
            "created_at": _date_offset(-1),
            "notes": "12x 27-inch 4K monitors for new engineering hires.",
            "tenant_id": "default",
        },
        {
            "po_number": "PO-1003",
            "vendor": "CloudPackaging Solutions",
            "department": "Warehouse",
            "status": "approved",
            "amount": 62500.0,
            "currency": "INR",
            "requested_by": "warehouse@tinyerp.local",
            "created_at": _date_offset(-6),
            "notes": "Corrugated shipping cartons & tamper-evident tape.",
            "tenant_id": "default",
        },
        {
            "po_number": "PO-1004",
            "vendor": "Kaveri Logistics Corp",
            "department": "Operations",
            "status": "received",
            "amount": 91000.0,
            "currency": "INR",
            "requested_by": "ops@tinyerp.local",
            "created_at": _date_offset(-14),
            "notes": "Monthly freight retainer and pallet handling.",
            "tenant_id": "default",
        },
    ]


def _build_seed_invoices() -> List[Dict[str, Any]]:
    return [
        {
            "invoice_number": "INV-2026-401",
            "vendor_or_customer": "NorthStar Retail Co.",
            "type": "AR",
            "status": "overdue",
            "amount": 185000.0,
            "paid_amount": 0.0,
            "currency": "INR",
            "due_date": _date_offset(-18),
            "days_overdue": 18,
            "aging_bucket": "0-30",
            "tenant_id": "default",
        },
        {
            "invoice_number": "INV-2026-402",
            "vendor_or_customer": "Meridian Traders LLP",
            "type": "AR",
            "status": "overdue",
            "amount": 312000.0,
            "paid_amount": 50000.0,
            "currency": "INR",
            "due_date": _date_offset(-44),
            "days_overdue": 44,
            "aging_bucket": "31-60",
            "tenant_id": "default",
        },
        {
            "invoice_number": "INV-2026-403",
            "vendor_or_customer": "Apex Displays India",
            "type": "AP",
            "status": "pending",
            "amount": 98000.0,
            "paid_amount": 0.0,
            "currency": "INR",
            "due_date": _date_offset(9),
            "days_overdue": 0,
            "aging_bucket": "0-30",
            "tenant_id": "default",
        },
        {
            "invoice_number": "INV-2026-404",
            "vendor_or_customer": "Vertex Ops Systems",
            "type": "AR",
            "status": "overdue",
            "amount": 74500.0,
            "paid_amount": 0.0,
            "currency": "INR",
            "due_date": _date_offset(-72),
            "days_overdue": 72,
            "aging_bucket": "61-90",
            "tenant_id": "default",
        },
        {
            "invoice_number": "INV-2026-405",
            "vendor_or_customer": "CloudPackaging Solutions",
            "type": "AP",
            "status": "paid",
            "amount": 62500.0,
            "paid_amount": 62500.0,
            "currency": "INR",
            "due_date": _date_offset(-5),
            "days_overdue": 0,
            "aging_bucket": "0-30",
            "tenant_id": "default",
        },
    ]


def _build_seed_inventory() -> List[Dict[str, Any]]:
    return [
        {
            "sku": "BC-SCAN-11",
            "name": "Smart Barcode Scanner Kit",
            "warehouse_code": "BLR-WH1",
            "on_hand": 6,
            "reorder_point": 20,
            "reorder_qty": 40,
            "severity": "critical",
            "unit_cost": 2400.0,
            "currency": "INR",
            "tenant_id": "default",
        },
        {
            "sku": "LB-ROLL-50",
            "name": "Thermal Label Rolls (50-pack)",
            "warehouse_code": "MUM-WH2",
            "on_hand": 14,
            "reorder_point": 30,
            "reorder_qty": 60,
            "severity": "critical",
            "unit_cost": 480.0,
            "currency": "INR",
            "tenant_id": "default",
        },
        {
            "sku": "DK-USBC-09",
            "name": "USB-C Thunderbolt Dock",
            "warehouse_code": "BLR-WH1",
            "on_hand": 19,
            "reorder_point": 25,
            "reorder_qty": 30,
            "severity": "warning",
            "unit_cost": 5200.0,
            "currency": "INR",
            "tenant_id": "default",
        },
        {
            "sku": "KB-MECH-01",
            "name": "Mechanical Keyboard Pro",
            "warehouse_code": "DEL-WH3",
            "on_hand": 22,
            "reorder_point": 30,
            "reorder_qty": 50,
            "severity": "warning",
            "unit_cost": 3100.0,
            "currency": "INR",
            "tenant_id": "default",
        },
    ]


def load_erp_tools_config() -> Dict[str, Any]:
    """Load declarative ERP tool/A2A metadata from erp_tools.yaml."""
    cfg_path = Path(__file__).resolve().parents[1] / "core" / "config" / "erp_tools.yaml"
    if not cfg_path.exists():
        return {"version": "1.0", "default_currency": "INR", "tools": {}, "a2a": {}}
    try:
        with open(cfg_path, "r", encoding="utf-8") as fh:
            data = yaml.safe_load(fh)
            return data if isinstance(data, dict) else {}
    except Exception as exc:
        logger.warning("[ERPStore] Could not parse erp_tools.yaml: %s", exc)
        return {"version": "1.0", "default_currency": "INR", "tools": {}, "a2a": {}}


class ErpDemoStore:
    """Thread/async-friendly ERP store with MongoDB persistence and automatic in-memory fallback."""

    def __init__(self) -> None:
        self._orders: List[Dict[str, Any]] = []
        self._purchase_orders: List[Dict[str, Any]] = []
        self._invoices: List[Dict[str, Any]] = []
        self._inventory: List[Dict[str, Any]] = []
        self._approvals: List[Dict[str, Any]] = []
        self._audit_logs: List[Dict[str, Any]] = []
        self._seeded_memory = False
        self._seeded_mongo = False
        self.reset_seed_data()

    def reset_seed_data(self) -> None:
        if os.getenv("ERP_DEMO_SEED", "true").strip().lower() in {"0", "false", "no"}:
            self._orders = []
            self._purchase_orders = []
            self._invoices = []
            self._inventory = []
        else:
            self._orders = _build_seed_orders()
            self._purchase_orders = _build_seed_purchase_orders()
            self._invoices = _build_seed_invoices()
            self._inventory = _build_seed_inventory()
        self._approvals = []
        self._audit_logs = [
            {
                "audit_id": "aud_seed_init",
                "action": "erp.seed.initialized",
                "actor_user_id": "system",
                "tenant_id": "default",
                "timestamp": _now_iso(),
                "summary": {"orders": len(self._orders), "purchase_orders": len(self._purchase_orders)},
            }
        ]
        self._seeded_memory = True

    def _get_mongo_db(self):
        try:
            from tinyerp.core.database import mongodb as mongo_mod
            return getattr(mongo_mod, "_db", None)
        except Exception:
            return None

    async def ensure_mongo_seeded(self) -> bool:
        """Seed Mongo collections once if MongoDB is connected and empty. Returns True if Mongo active."""
        db = self._get_mongo_db()
        if db is None:
            return False
        if self._seeded_mongo:
            return True
        if os.getenv("ERP_DEMO_SEED", "true").strip().lower() in {"0", "false", "no"}:
            self._seeded_mongo = True
            return True
        try:
            if await db["erp_orders"].count_documents({}) == 0:
                await db["erp_orders"].insert_many(copy.deepcopy(self._orders))
            if await db["erp_purchase_orders"].count_documents({}) == 0:
                await db["erp_purchase_orders"].insert_many(copy.deepcopy(self._purchase_orders))
            if await db["erp_invoices"].count_documents({}) == 0:
                await db["erp_invoices"].insert_many(copy.deepcopy(self._invoices))
            if await db["erp_inventory_alerts"].count_documents({}) == 0:
                await db["erp_inventory_alerts"].insert_many(copy.deepcopy(self._inventory))
            self._seeded_mongo = True
            logger.info("[ERPStore] MongoDB ERP demo collections ready.")
            return True
        except Exception as exc:
            logger.warning("[ERPStore] MongoDB unavailable (%s); using in-memory store.", type(exc).__name__)
            return False

    @staticmethod
    def _clean(doc: Dict[str, Any]) -> Dict[str, Any]:
        return {k: v for k, v in doc.items() if k != "_id"}

    # ── Orders ────────────────────────────────────────────────────────────────

    async def list_orders(
        self,
        *,
        tenant_id: str = "default",
        user_id: Optional[str] = None,
        user_email: Optional[str] = None,
        is_admin: bool = False,
        status: Optional[str] = None,
        q: Optional[str] = None,
        limit: int = 50,
    ) -> List[Dict[str, Any]]:
        safe_limit = max(1, min(int(limit), 200))
        norm_status = (status or "").strip().upper()
        norm_q = (q or "").strip().lower()
        norm_email = (user_email or "").strip().lower()

        if await self.ensure_mongo_seeded():
            db = self._get_mongo_db()
            raw = await db["erp_orders"].find({"tenant_id": tenant_id}).to_list(length=500)
            source = [self._clean(d) for d in raw]
        else:
            source = [copy.deepcopy(o) for o in self._orders if o.get("tenant_id", "default") == tenant_id]

        results: List[Dict[str, Any]] = []
        for order in source:
            if not is_admin:
                owner = str(order.get("owner_id") or "")
                c_email = str(order.get("customer_email") or "").lower()
                if owner not in {"demo", str(user_id or "")} and (not norm_email or c_email != norm_email):
                    continue
            if norm_status and norm_status != "ALL" and str(order.get("status", "")).upper() != norm_status:
                continue
            if norm_q:
                haystack = " ".join([
                    str(order.get("id", "")),
                    str(order.get("order_number", "")),
                    str(order.get("item", "")),
                    str(order.get("customer_name", "")),
                    str(order.get("customer_email", "")),
                ]).lower()
                if norm_q not in haystack:
                    continue
            results.append(order)

        results.sort(key=lambda o: str(o.get("created_at", "")), reverse=True)
        return results[:safe_limit]

    async def get_order(self, order_id: str, tenant_id: str = "default") -> Optional[Dict[str, Any]]:
        target = (order_id or "").strip().lower()
        if await self.ensure_mongo_seeded():
            db = self._get_mongo_db()
            doc = await db["erp_orders"].find_one({
                "tenant_id": tenant_id,
                "$or": [{"id": order_id}, {"order_number": order_id}],
            })
            return self._clean(doc) if doc else None
        for order in self._orders:
            if order.get("tenant_id", "default") != tenant_id:
                continue
            if str(order.get("id", "")).lower() == target or str(order.get("order_number", "")).lower() == target:
                return copy.deepcopy(order)
        return None

    async def create_order(
        self,
        *,
        owner_id: str,
        customer_name: str,
        customer_email: str,
        item: str,
        qty: int = 1,
        unit_price: float = 0.0,
        notes: str = "",
        tenant_id: str = "default",
    ) -> Dict[str, Any]:
        safe_qty = max(1, int(qty))
        safe_price = max(0.0, float(unit_price))
        seq = 1001 + len(self._orders) + 1
        order_id = f"ord-{seq}-{uuid.uuid4().hex[:4]}"
        now = _now_iso()
        order = {
            "id": order_id,
            "order_number": f"SO-2026-{seq}",
            "customer_name": (customer_name or customer_email or "Customer").strip(),
            "customer_email": (customer_email or "").strip().lower(),
            "owner_id": str(owner_id),
            "tenant_id": tenant_id,
            "item": item.strip(),
            "items": [{"sku": f"CUSTOM-{uuid.uuid4().hex[:4].upper()}", "name": item.strip(), "qty": safe_qty, "unit_price": safe_price}],
            "status": "PENDING",
            "amount": round(safe_qty * safe_price, 2),
            "currency": "INR",
            "tracking_number": None,
            "expected_delivery": _date_offset(7),
            "created_at": now,
            "updated_at": now,
            "notes": notes.strip() or "Created via TinyERP Copilot portal.",
        }
        if await self.ensure_mongo_seeded():
            db = self._get_mongo_db()
            await db["erp_orders"].insert_one(copy.deepcopy(order))
        self._orders.insert(0, copy.deepcopy(order))
        await self.append_audit("order.created", owner_id, tenant_id, {"order_id": order_id, "order_number": order["order_number"], "amount": order["amount"]})
        return order

    async def update_order_status(
        self,
        *,
        order_id: str,
        new_status: str,
        actor_user_id: str,
        tenant_id: str = "default",
        tracking_number: Optional[str] = None,
        notes: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        norm_status = new_status.strip().upper()
        if norm_status not in VALID_ORDER_STATUSES:
            raise ValueError(f"Invalid order status '{new_status}'. Allowed: {', '.join(VALID_ORDER_STATUSES)}")
        now = _now_iso()
        updated: Optional[Dict[str, Any]] = None

        if await self.ensure_mongo_seeded():
            db = self._get_mongo_db()
            updates: Dict[str, Any] = {"status": norm_status, "updated_at": now}
            if tracking_number is not None:
                updates["tracking_number"] = tracking_number.strip() or None
            if notes is not None:
                updates["notes"] = notes.strip()
            await db["erp_orders"].update_one(
                {"tenant_id": tenant_id, "$or": [{"id": order_id}, {"order_number": order_id}]},
                {"$set": updates},
            )
            doc = await db["erp_orders"].find_one({
                "tenant_id": tenant_id,
                "$or": [{"id": order_id}, {"order_number": order_id}],
            })
            if doc:
                updated = self._clean(doc)

        for order in self._orders:
            if order.get("tenant_id", "default") != tenant_id:
                continue
            if order.get("id") == order_id or order.get("order_number") == order_id:
                order["status"] = norm_status
                order["updated_at"] = now
                if tracking_number is not None:
                    order["tracking_number"] = tracking_number.strip() or None
                if notes is not None:
                    order["notes"] = notes.strip()
                if updated is None:
                    updated = copy.deepcopy(order)
                break

        if updated:
            await self.append_audit(
                "order.status.updated",
                actor_user_id,
                tenant_id,
                {"order_id": updated["id"], "status": norm_status, "tracking_number": updated.get("tracking_number")},
            )
        return updated

    # ── Purchase Orders ───────────────────────────────────────────────────────

    async def list_purchase_orders(
        self,
        *,
        tenant_id: str = "default",
        status: str = "all",
        limit: int = 20,
    ) -> List[Dict[str, Any]]:
        safe_limit = max(1, min(int(limit), 100))
        norm = (status or "all").strip().lower()
        if await self.ensure_mongo_seeded():
            db = self._get_mongo_db()
            raw = await db["erp_purchase_orders"].find({"tenant_id": tenant_id}).to_list(length=200)
            source = [self._clean(d) for d in raw]
        else:
            source = [copy.deepcopy(p) for p in self._purchase_orders if p.get("tenant_id", "default") == tenant_id]
        if norm != "all":
            source = [p for p in source if str(p.get("status", "")).lower() == norm]
        return source[:safe_limit]

    async def update_po_status(
        self,
        *,
        po_number: str,
        action: str,
        actor_user_id: str,
        tenant_id: str = "default",
        reason: str = "",
    ) -> Optional[Dict[str, Any]]:
        action_to_status = {"approve": "approved", "reject": "rejected", "hold": "hold"}
        new_status = action_to_status.get(action.strip().lower(), action.strip().lower())
        if new_status not in VALID_PO_STATUSES:
            raise ValueError(f"Unsupported PO status/action: {action}")
        target = po_number.strip().upper()
        updated = None

        if await self.ensure_mongo_seeded():
            db = self._get_mongo_db()
            await db["erp_purchase_orders"].update_one(
                {"tenant_id": tenant_id, "po_number": target},
                {"$set": {"status": new_status, "last_decision_reason": reason, "updated_at": _now_iso()}},
            )
            doc = await db["erp_purchase_orders"].find_one({"tenant_id": tenant_id, "po_number": target})
            if doc:
                updated = self._clean(doc)

        for po in self._purchase_orders:
            if po.get("tenant_id", "default") == tenant_id and str(po.get("po_number", "")).upper() == target:
                po["status"] = new_status
                po["last_decision_reason"] = reason
                po["updated_at"] = _now_iso()
                if updated is None:
                    updated = copy.deepcopy(po)
                break

        if updated:
            await self.append_audit(f"po.{action}", actor_user_id, tenant_id, {"po_number": target, "new_status": new_status, "reason": reason})
        return updated

    # ── Invoices ──────────────────────────────────────────────────────────────

    async def list_invoices(
        self,
        *,
        tenant_id: str = "default",
        invoice_number: Optional[str] = None,
        aging_bucket: str = "all",
        limit: int = 25,
    ) -> List[Dict[str, Any]]:
        safe_limit = max(1, min(int(limit), 100))
        norm_inv = (invoice_number or "").strip().upper()
        norm_bucket = (aging_bucket or "all").strip()
        if await self.ensure_mongo_seeded():
            db = self._get_mongo_db()
            raw = await db["erp_invoices"].find({"tenant_id": tenant_id}).to_list(length=200)
            source = [self._clean(d) for d in raw]
        else:
            source = [copy.deepcopy(i) for i in self._invoices if i.get("tenant_id", "default") == tenant_id]
        if norm_inv:
            source = [i for i in source if norm_inv in str(i.get("invoice_number", "")).upper()]
        if norm_bucket != "all":
            source = [i for i in source if str(i.get("aging_bucket", "")) == norm_bucket]
        return source[:safe_limit]

    # ── Inventory Alerts ──────────────────────────────────────────────────────

    async def list_inventory_alerts(
        self,
        *,
        tenant_id: str = "default",
        warehouse_code: Optional[str] = None,
        severity: str = "all",
    ) -> List[Dict[str, Any]]:
        norm_wh = (warehouse_code or "").strip().upper()
        norm_sev = (severity or "all").strip().lower()
        if await self.ensure_mongo_seeded():
            db = self._get_mongo_db()
            raw = await db["erp_inventory_alerts"].find({"tenant_id": tenant_id}).to_list(length=200)
            source = [self._clean(d) for d in raw]
        else:
            source = [copy.deepcopy(a) for a in self._inventory if a.get("tenant_id", "default") == tenant_id]
        if norm_wh:
            source = [a for a in source if str(a.get("warehouse_code", "")).upper() == norm_wh]
        if norm_sev != "all":
            source = [a for a in source if str(a.get("severity", "")).lower() == norm_sev]
        return source

    # ── KPI Snapshot ──────────────────────────────────────────────────────────

    async def compute_kpi_snapshot(self, tenant_id: str = "default", period: str = "current_month") -> Dict[str, Any]:
        orders = await self.list_orders(tenant_id=tenant_id, is_admin=True, limit=200)
        pos = await self.list_purchase_orders(tenant_id=tenant_id, status="all", limit=100)
        invoices = await self.list_invoices(tenant_id=tenant_id, limit=100)
        alerts = await self.list_inventory_alerts(tenant_id=tenant_id)

        order_revenue = sum(float(o.get("amount", 0.0)) for o in orders if o.get("status") != "CANCELLED")
        pending_pos = [p for p in pos if p.get("status") == "pending_approval"]
        pending_po_total = sum(float(p.get("amount", 0.0)) for p in pending_pos)
        overdue_ar = sum(
            float(i.get("amount", 0.0)) - float(i.get("paid_amount", 0.0))
            for i in invoices
            if i.get("type") == "AR" and i.get("status") == "overdue"
        )
        open_ap = sum(
            float(i.get("amount", 0.0)) - float(i.get("paid_amount", 0.0))
            for i in invoices
            if i.get("type") == "AP" and i.get("status") != "paid"
        )
        stock_value = sum(float(a.get("on_hand", 0)) * float(a.get("unit_cost", 0.0)) for a in alerts)
        critical_alerts = sum(1 for a in alerts if a.get("severity") == "critical")

        status_counts: Dict[str, int] = {s: 0 for s in VALID_ORDER_STATUSES}
        for o in orders:
            st = str(o.get("status", "PENDING")).upper()
            status_counts[st] = status_counts.get(st, 0) + 1

        return {
            "period": period,
            "currency": "INR",
            "source": "mongodb" if await self.ensure_mongo_seeded() else "in_memory_demo",
            "kpis": [
                {"key": "order_revenue", "label": "Order Revenue", "value": round(order_revenue, 2), "unit": "INR"},
                {"key": "pending_po_value", "label": "Pending PO Value", "value": round(pending_po_total, 2), "unit": "INR", "count": len(pending_pos)},
                {"key": "overdue_receivables", "label": "Overdue Receivables", "value": round(overdue_ar, 2), "unit": "INR"},
                {"key": "open_payables", "label": "Open Payables", "value": round(open_ap, 2), "unit": "INR"},
                {"key": "at_risk_stock_value", "label": "Tracked Alert Stock Value", "value": round(stock_value, 2), "unit": "INR"},
                {"key": "critical_stock_alerts", "label": "Critical Stock Alerts", "value": critical_alerts, "unit": "SKUs"},
            ],
            "order_counts": status_counts,
            "total_orders": len(orders),
            "pending_approvals": len([a for a in self._approvals if a.get("status") == "pending"]),
        }

    # ── Two-Phase PO Approvals & Audit Logs ───────────────────────────────────

    async def record_approval_proposal(self, proposal: Dict[str, Any]) -> Dict[str, Any]:
        entry = {
            **copy.deepcopy(proposal),
            "proposal_id": proposal.get("idempotency_key") or f"prop_{uuid.uuid4().hex[:10]}",
            "status": "pending",
            "created_at": _now_iso(),
        }
        self._approvals.insert(0, entry)
        if await self.ensure_mongo_seeded():
            db = self._get_mongo_db()
            await db["erp_approvals"].insert_one(copy.deepcopy(entry))
        return entry

    async def list_approvals(self, tenant_id: str = "default") -> List[Dict[str, Any]]:
        if await self.ensure_mongo_seeded():
            db = self._get_mongo_db()
            raw = await db["erp_approvals"].find({}).sort("created_at", -1).to_list(length=100)
            return [self._clean(d) for d in raw if (d.get("scope") or {}).get("tenant_id", "default") == tenant_id]
        return [copy.deepcopy(a) for a in self._approvals if (a.get("scope") or {}).get("tenant_id", "default") == tenant_id]

    async def decide_approval(
        self,
        *,
        proposal_id: str,
        decision: str,
        actor_user_id: str,
        note: str = "",
        tenant_id: str = "default",
    ) -> Optional[Dict[str, Any]]:
        norm_decision = decision.strip().lower()
        if norm_decision not in {"approve", "reject"}:
            raise ValueError("Decision must be 'approve' or 'reject'.")

        target: Optional[Dict[str, Any]] = None
        for item in self._approvals:
            if item.get("proposal_id") == proposal_id or item.get("idempotency_key") == proposal_id:
                target = item
                break
        if target is None and await self.ensure_mongo_seeded():
            db = self._get_mongo_db()
            doc = await db["erp_approvals"].find_one({"proposal_id": proposal_id})
            if doc:
                target = self._clean(doc)
        if target is None:
            return None

        # Idempotent if already decided
        if target.get("status") != "pending":
            return copy.deepcopy(target)

        decided_at = _now_iso()
        target["status"] = "approved" if norm_decision == "approve" else "rejected"
        target["decided_by"] = actor_user_id
        target["decided_at"] = decided_at
        target["decision_note"] = note.strip()

        po_num = ((target.get("target") or {}).get("po_number") or "").strip()
        po_action = ((target.get("proposed_change") or {}).get("action") or "approve").strip()
        if norm_decision == "approve" and po_num:
            await self.update_po_status(
                po_number=po_num,
                action=po_action,
                actor_user_id=actor_user_id,
                tenant_id=tenant_id,
                reason=note or ((target.get("proposed_change") or {}).get("reason") or ""),
            )

        if await self.ensure_mongo_seeded():
            db = self._get_mongo_db()
            await db["erp_approvals"].update_one(
                {"proposal_id": target["proposal_id"]},
                {"$set": {
                    "status": target["status"],
                    "decided_by": actor_user_id,
                    "decided_at": decided_at,
                    "decision_note": target["decision_note"],
                }},
            )
        await self.append_audit(
            f"approval.{target['status']}",
            actor_user_id,
            tenant_id,
            {"proposal_id": target["proposal_id"], "po_number": po_num, "note": target["decision_note"]},
        )
        return copy.deepcopy(target)

    async def append_audit(
        self,
        action: str,
        actor_user_id: str,
        tenant_id: str,
        summary: Dict[str, Any],
    ) -> Dict[str, Any]:
        record = {
            "audit_id": f"aud_{uuid.uuid4().hex[:12]}",
            "action": action,
            "actor_user_id": str(actor_user_id),
            "tenant_id": tenant_id,
            "timestamp": _now_iso(),
            "summary": summary,
        }
        self._audit_logs.insert(0, record)
        self._audit_logs = self._audit_logs[:250]
        if await self.ensure_mongo_seeded():
            db = self._get_mongo_db()
            try:
                await db["erp_audit_logs"].insert_one(copy.deepcopy(record))
            except Exception:
                pass
        return record

    async def list_audit_logs(self, tenant_id: str = "default", limit: int = 50) -> List[Dict[str, Any]]:
        safe_limit = max(1, min(int(limit), 200))
        if await self.ensure_mongo_seeded():
            db = self._get_mongo_db()
            raw = await db["erp_audit_logs"].find({"tenant_id": tenant_id}).sort("timestamp", -1).to_list(length=safe_limit)
            if raw:
                return [self._clean(d) for d in raw]
        return [copy.deepcopy(a) for a in self._audit_logs if a.get("tenant_id", "default") == tenant_id][:safe_limit]


erp_store = ErpDemoStore()
