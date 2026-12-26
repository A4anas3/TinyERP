"""Smoke & integration tests for TinyERP Copilot (RS256 odoo-Auth, ERP store, Admin RBAC, A2A)."""

from __future__ import annotations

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
        "learner_desk",
        "schedule_planner",
        "fleet_manager",
        "finance_analyst",
    }
    assert "erp_list_dues" in cfg.specialists["finance_analyst"].tools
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
    assert card["name"] == "TinyAI"
    assert card["authentication"]["schemes"] == ["Bearer"]
    assert any(s["id"] == "erp_list_learners" for s in card["skills"])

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
        # A plain USER or ADMIN token has no school role, so A2A is refused
        for token in (user_token, admin_token):
            assert client.post(
                "/a2a", headers={"Authorization": f"Bearer {token}"}, json={"skill": "erp_list_dues"},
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


@pytest.mark.asyncio
async def test_demo_store_two_phase_approval():
    from tinyerp.erp.store import erp_store

    erp_store.reset_seed_data()
    await erp_store.record_approval_proposal({
        "approval_required": True,
        "executed": False,
        "idempotency_key": "po_PO-1001_approve_test",
        "target": {"entity": "purchase_order", "po_number": "PO-1001"},
        "proposed_change": {"action": "approve", "reason": "Within budget"},
        "scope": {"tenant_id": "default", "user_id": "u-admin"},
    })
    decided = await erp_store.decide_approval(
        proposal_id="po_PO-1001_approve_test", decision="approve", actor_user_id="u-admin", note="ok",
    )
    assert decided["status"] == "approved"
    approved = await erp_store.list_purchase_orders(status="approved")
    assert any(p["po_number"] == "PO-1001" for p in approved)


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
