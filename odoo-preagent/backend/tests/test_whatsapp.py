"""WhatsApp button: who may send, where the number comes from, and what each bridge answer means."""

from __future__ import annotations

import functools
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from test_tinyai_erp import LEARNER, LEARNER_ID, STAFF
import main
from security.jwt_auth import get_current_user_payload
from tinyerp.strands.agents.actions import _enquiry
from tinyerp.whatsapp.bridge import whatsapp_number

SEND = f"/tinyerp/whatsapp/enquiries/{LEARNER_ID}/messages"


@pytest.fixture
def world(monkeypatch):
    state = {
        "calls": [], "claims": STAFF, "erp": (200, {"id": LEARNER_ID, "phone": "098765 43210"}),
        "auth": (200, {"connected": True, "logged_in": True}),
        "send": (200, {"success": True, "message_id": "3EB0ABCDEF"}), "status": (200, {"status": "delivered"}),
    }

    def handler(request):
        state["calls"].append(request)
        if request.url.host == "erp.test":
            reply = state["erp"]
        else:
            reply = state[{"/api/auth/status": "auth", "/api/send": "send"}.get(request.url.path, "status")]
        if isinstance(reply, Exception):
            raise reply
        return httpx.Response(reply[0], json=reply[1])

    monkeypatch.setenv("ERP_API_BASE_URL", "http://erp.test")
    monkeypatch.setenv("TINYAI_WHATSAPP_BRIDGE_URL", "http://bridge.test/")
    monkeypatch.setenv("WHATSAPP_BRIDGE_API_KEY", "k")
    monkeypatch.setattr(httpx, "AsyncClient", functools.partial(httpx.AsyncClient, transport=httpx.MockTransport(handler)))
    main.app.dependency_overrides[get_current_user_payload] = lambda: state["claims"]
    state["api"] = TestClient(main.app, headers={"Authorization": "Bearer user-jwt"})
    yield state
    main.app.dependency_overrides.pop(get_current_user_payload, None)


def sends(world):
    return [r for r in world["calls"] if r.url.path == "/api/send"]


def test_sends_to_the_enquiry_phone_and_ignores_one_from_the_browser(world):
    reply = world["api"].post(SEND, json={"message": " Hello ", "phone": "911111111111"})
    assert reply.json() == {"status": "sent", "message_id": "3EB0ABCDEF", "detail": None}
    assert world["calls"][0].headers["authorization"] == "Bearer user-jwt"
    [sent] = sends(world)
    assert sent.headers["x-api-key"] == "k" and "authorization" not in sent.headers
    assert json.loads(sent.content) == {"recipient": "919876543210", "message": "Hello", "verify_recipient": True}
    assert world["api"].get("/tinyerp/whatsapp/messages/3EB0ABCDEF").json() == {"status": "delivered"}


def test_only_office_roles_and_real_messages(world):
    assert world["api"].post(SEND, json={"message": "   "}).status_code == 422
    assert world["api"].post(SEND, json={"message": "x" * 1001}).status_code == 422
    assert world["api"].post(SEND.replace(LEARNER_ID, "nope"), json={"message": "x"}).status_code == 422
    world["claims"] = LEARNER
    assert world["api"].post(SEND, json={"message": "x"}).status_code == 403
    assert world["api"].get("/tinyerp/whatsapp/messages/3EB0ABCDEF").status_code == 403
    assert world["calls"] == []


@pytest.mark.parametrize("change, status, attempts", [
    ({"auth": httpx.ConnectError("refused")}, "offline", 0),
    ({"auth": (401, {})}, "offline", 0),
    ({"auth": (200, {"connected": True, "logged_in": False})}, "offline", 0),
    ({"send": (422, {"success": False})}, "failed", 1),
    ({"send": (500, {"success": False})}, "failed", 1),
    ({"send": httpx.ReadTimeout("slow")}, "unknown", 1),
    ({"erp": (200, {"id": LEARNER_ID, "phone": "12"})}, "failed", 0),
])
def test_bridge_answers(world, change, status, attempts):
    world.update(change)
    assert world["api"].post(SEND, json={"message": "x"}).json()["status"] == status
    assert len(sends(world)) == attempts


def test_no_bridge_url_is_offline_and_erp_refusal_sends_nothing(world, monkeypatch):
    world["erp"] = (403, {})
    assert world["api"].post(SEND, json={"message": "x"}).status_code == 403
    world["erp"] = (200, {"phone": "9876543210"})
    monkeypatch.delenv("TINYAI_WHATSAPP_BRIDGE_URL")
    assert world["api"].post(SEND, json={"message": "x"}).json()["status"] == "offline"
    assert world["api"].get("/tinyerp/whatsapp/messages/3EB0ABCDEF").json() == {"status": "unknown"}
    assert sends(world) == []


def test_numbers_and_enquiry_button():
    assert whatsapp_number("+44 7911 123456") == "447911123456"
    assert whatsapp_number("+65 9123 4567") == "6591234567"
    assert whatsapp_number(None) is None
    row = _enquiry({"id": LEARNER_ID, "fullName": "Asha", "phone": "9876543210", "status": "LOST"})
    assert next(a for a in row["actions"] if a["type"] == "whatsapp")["record_id"] == LEARNER_ID
