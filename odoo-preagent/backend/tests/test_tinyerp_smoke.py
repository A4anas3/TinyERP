"""Smoke & integration tests for TinyERP Copilot (RS256 odoo-Auth, ERP store, Admin RBAC, A2A)."""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import jwt as pyjwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))


def _make_rsa_pair():
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_key = private_key.public_key()
    return private_key, public_key


def _mint_rs256_token(private_key, *, sub="user-1", email="alice@example.com", roles=None, iss="http://localhost:8081", ttl=900):
    now = int(time.time())
    payload = {
        "iss": iss,
        "sub": sub,
        "email": email,
        "roles": roles if roles is not None else ["USER"],
        "iat": now,
        "exp": now + ttl,
    }
    return pyjwt.encode(payload, private_key, algorithm="RS256", headers={"kid": "auth-key-1"})


def test_strands_config_and_erp_specialists():
    from tinyerp.strands.config.settings import get_strands_settings

    cfg = get_strands_settings()
    assert set(cfg.specialists.keys()) == {
        "finance_analyst",
        "procurement_agent",
        "inventory_planner",
        "hr_payroll_agent",
        "sales_crm_agent",
        "report_builder",
    }
    assert "erp_get_customer_orders" in cfg.specialists["sales_crm_agent"].tools
    assert cfg.runtime.run_timeout_seconds >= 1800


def test_fastapi_routes_include_erp_admin_and_a2a_no_ssb():
    import main

    paths = sorted(main.app.openapi()["paths"].keys())
    assert "/.well-known/agent.json" in paths
    assert "/a2a" in paths
    assert "/api/erp/orders" in paths
    assert "/api/erp/summary" in paths
    assert "/api/admin/overview" in paths
    assert "/api/admin/orders" in paths
    assert "/api/admin/approvals/{proposal_id}/decision" in paths
    assert "/tinyerp/runs" in paths
    assert "/tinyerp/runs/active" in paths
    assert "/tinyerp/runs/{run_id}/events" in paths
    assert "/tinyerp/runs/history/sessions" in paths
    assert not any("/ssbcoreai" in p or "/low/" in p for p in paths)


def test_rs256_auth_orders_admin_and_a2a_endpoints():
    import main
    from security import jwt_auth
    from tinyerp.erp.store import erp_store

    erp_store.reset_seed_data()
    priv, pub = _make_rsa_pair()
    other_priv, _ = _make_rsa_pair()

    fake_client = SimpleNamespace(get_signing_key_from_jwt=lambda _tok: SimpleNamespace(key=pub))
    user_token = _mint_rs256_token(priv, sub="u-alice", email="alice@example.com", roles=["USER"])
    admin_token = _mint_rs256_token(priv, sub="u-admin", email="admin@example.com", roles=["ADMIN", "USER"])
    expired_token = _mint_rs256_token(priv, sub="u-alice", roles=["USER"], ttl=-60)
    wrong_iss_token = _mint_rs256_token(priv, sub="u-alice", roles=["USER"], iss="http://evil.local")
    wrong_key_token = _mint_rs256_token(other_priv, sub="u-alice", roles=["USER"])

    client = TestClient(main.app)

    # Public agent card
    card_res = client.get("/.well-known/agent.json")
    assert card_res.status_code == 200
    card = card_res.json()
    assert card["name"] == "TinyERP Copilot"
    assert card["authentication"]["schemes"] == ["Bearer"]
    assert any(s["id"] == "erp_get_customer_orders" for s in card["skills"])

    with patch.object(jwt_auth, "_get_jwks_client", return_value=fake_client):
        # Missing / invalid JWT -> 401
        assert client.get("/api/erp/orders").status_code == 401
        assert client.get("/api/erp/orders", headers={"Authorization": f"Bearer {expired_token}"}).status_code == 401
        assert client.get("/api/erp/orders", headers={"Authorization": f"Bearer {wrong_iss_token}"}).status_code == 401
        assert client.get("/api/erp/orders", headers={"Authorization": f"Bearer {wrong_key_token}"}).status_code == 401
        assert client.post("/a2a", json={"prompt": "check orders"}).status_code == 401

        # USER can list customer orders & create order, cannot access admin
        orders_res = client.get("/api/erp/orders", headers={"Authorization": f"Bearer {user_token}"})
        assert orders_res.status_code == 200
        assert orders_res.json()["total"] >= 5

        created = client.post(
            "/api/erp/orders",
            headers={"Authorization": f"Bearer {user_token}"},
            json={"item": "Standing Desk", "qty": 2, "unit_price": 15000.0},
        )
        assert created.status_code == 201
        order_id = created.json()["id"]
        assert created.json()["amount"] == 30000.0

        assert client.get("/api/admin/overview", headers={"Authorization": f"Bearer {user_token}"}).status_code == 403
        assert client.get("/api/admin/orders", headers={"Authorization": f"Bearer {user_token}"}).status_code == 403
        assert client.post(
            "/a2a",
            headers={"Authorization": f"Bearer {user_token}"},
            json={"skill": "erp_get_kpi_snapshot", "prompt": "kpi snapshot"},
        ).status_code == 403

        # ADMIN can view overview & update order status
        ov = client.get("/api/admin/overview", headers={"Authorization": f"Bearer {admin_token}"})
        assert ov.status_code == 200
        assert len(ov.json()["snapshot"]["kpis"]) >= 4

        patched = client.patch(
            f"/api/admin/orders/{order_id}/status",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"status": "SHIPPED", "tracking_number": "TRK-TEST-1"},
        )
        assert patched.status_code == 200
        assert patched.json()["status"] == "SHIPPED"
        assert patched.json()["tracking_number"] == "TRK-TEST-1"

        # A2A JSON-RPC delegation works for USER (orders) and ADMIN (KPI)
        a2a_user = client.post(
            "/a2a",
            headers={"Authorization": f"Bearer {user_token}"},
            json={
                "jsonrpc": "2.0",
                "id": "rpc-1",
                "method": "message/send",
                "params": {"message": {"role": "user", "parts": [{"text": "List my orders"}]}},
            },
        )
        assert a2a_user.status_code == 200
        assert a2a_user.json()["result"]["status"]["state"] == "completed"
        task_id = a2a_user.json()["result"]["id"]
        assert client.get(f"/a2a/tasks/{task_id}", headers={"Authorization": f"Bearer {user_token}"}).status_code == 200

        a2a_admin = client.post(
            "/a2a",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"skill": "erp_get_kpi_snapshot", "prompt": "Show KPI snapshot"},
        )
        assert a2a_admin.status_code == 200
        assert a2a_admin.json()["status"]["state"] == "completed"


@pytest.mark.asyncio
async def test_erp_tools_rbac_and_two_phase_approval():
    from tinyerp.core.auth_context import caller_auth_context
    from tinyerp.erp.store import erp_store
    from tinyerp.strands.tools.erp_tools import (
        erp_get_customer_orders,
        erp_get_kpi_snapshot,
        erp_get_po_summary,
        erp_propose_po_action,
    )

    erp_store.reset_seed_data()

    # Unauthenticated fails closed (401)
    raw_unauth = await erp_get_po_summary()
    unauth = raw_unauth if isinstance(raw_unauth, dict) else json.loads(raw_unauth)
    assert unauth["status_code"] == 401

    # USER role denied KPI snapshot (403)
    user_claims = {"sub": "u-1", "email": "alice@example.com", "roles": ["USER"], "tenant_id": "default"}
    with caller_auth_context(claims=user_claims):
        raw_denied = await erp_get_kpi_snapshot()
        denied = raw_denied if isinstance(raw_denied, dict) else json.loads(raw_denied)
        assert denied["status_code"] == 403

        orders = json.loads(await erp_get_customer_orders())
        assert orders["total"] >= 5

    # ADMIN role gets seeded POs and can propose + decide two-phase approval
    admin_claims = {"sub": "u-admin", "email": "admin@example.com", "roles": ["ADMIN", "USER"], "tenant_id": "default"}
    with caller_auth_context(claims=admin_claims):
        po_res = json.loads(await erp_get_po_summary(status="pending_approval", limit=10))
        assert po_res["totals"]["count"] >= 2

        class _Ctx:
            invocation_state = {}

        proposal = json.loads(
            await erp_propose_po_action(_Ctx(), po_number="PO-1001", action="approve", reason="Within budget")
        )
        assert proposal["approval_required"] is True
        assert proposal["executed"] is False
        assert proposal["idempotency_key"].startswith("po_PO-1001_approve_")

        decided = await erp_store.decide_approval(
            proposal_id=proposal["idempotency_key"],
            decision="approve",
            actor_user_id="u-admin",
            note="Approved by admin",
        )
        assert decided["status"] == "approved"
        approved_pos = await erp_store.list_purchase_orders(status="approved")
        assert any(p["po_number"] == "PO-1001" for p in approved_pos)


def test_svg_validator_accepts_static_and_blocks_script():
    from tinyerp.strands.diagrams.validation import validate_svg

    ok = validate_svg(
        '<svg viewBox="0 0 600 400"><rect x="20" y="20" width="160" height="60" fill="#0f766e"/>'
        '<rect x="240" y="20" width="160" height="60" fill="#1d4ed8"/>'
        '<text x="100" y="55" font-size="14" text-anchor="middle" fill="#ffffff">PO Created</text></svg>'
    )
    assert ok.width == 600 and ok.height == 400
    with pytest.raises(ValueError):
        validate_svg('<svg viewBox="0 0 600 400"><script>alert(1)</script></svg>')
