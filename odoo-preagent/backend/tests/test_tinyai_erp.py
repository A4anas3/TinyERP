"""TinyAI against a mocked TinyERP: tools, roles, privacy, full runs and A2A."""

from __future__ import annotations

import functools
import json
import re
import sys
import time
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from openai import APIConnectionError
from strands.models import Model

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

import main
from security.jwt_auth import get_current_user_payload
from tinyerp.core.auth_context import caller_auth_context
from tinyerp.erp import client as erp_client
from tinyerp.erp.store import load_erp_tools_config
from tinyerp.strands.agents import actions as actions_module
from tinyerp.strands.agents import orchestrator
from tinyerp.strands.agents.actions import RunActions
from tinyerp.strands.config.settings import get_strands_settings
from tinyerp.strands.memory import session_memory
from tinyerp.strands.tools import resolve_strands_tools
from tinyerp.strands.tools.erp_tools import ERP_TOOL_ROLES, ERP_TOOLS

OWNER = {"sub": "u-owner", "email": "owner@example.test", "roles": ["OWNER"]}
STAFF = {"sub": "u-staff", "email": "staff@example.test", "roles": ["STAFF"]}
LEARNER = {"sub": "u-learner", "email": "learner@example.test", "roles": ["LEARNER"]}
LEARNER_ID = "4f9022cd-751f-41c4-a967-67a3ebc4dec8"
OWNER_ONLY = {
    "erp_get_business_dashboard", "erp_get_report", "erp_get_fleet_costs", "erp_list_payroll",
    "erp_list_payroll_history",
    "erp_list_instructor_rates", "erp_list_report_shares", "erp_list_settings",
}

# New tools: arguments -> ERP path and query. "ID" stands for a record UUID.
ENDPOINTS = [
    ("erp_get_enquiry", {"enquiry_id": "ID"}, "/enquiries/ID", {}),
    ("erp_list_enrolments", {"status": "AWAITING_SIGNATURE", "learner_id": "ID"}, "/enrolments",
     {"status": "AWAITING_SIGNATURE", "learnerId": "ID", "page": "0", "size": "20"}),
    ("erp_get_enrolment", {"enrolment_id": "ID"}, "/enrolments/ID", {}),
    ("erp_list_learner_documents", {"learner_id": "ID"}, "/learners/ID/documents", {}),
    ("erp_list_scheduling_requests", {"learner_id": "ID"}, "/learners/ID/scheduling-requests", {}),
    ("erp_get_licence_case", {"licence_case_id": "ID"}, "/licence-cases/ID", {}),
    ("erp_list_government_fees", {"licence_case_id": "ID"}, "/licence-cases/ID/government-fees", {}),
    ("erp_get_lesson", {"lesson_id": "ID"}, "/lessons/ID", {}),
    ("erp_list_lessons_needing_attention", {}, "/lessons/needs-attention", {}),
    ("erp_list_unconfirmed_lessons", {"day": "2026-12-28"}, "/lessons/unconfirmed", {"date": "2026-12-28"}),
    ("erp_get_package", {"package_id": "ID"}, "/packages/ID", {}),
    ("erp_list_bookable_vehicles", {"vehicle_type": "CAR"}, "/bookable-vehicles", {"type": "CAR"}),
    ("erp_get_instructor", {"instructor_id": "ID"}, "/instructors/ID", {}),
    ("erp_list_instructor_leave", {"instructor_id": "ID"}, "/instructors/ID/leave", {}),
    ("erp_list_instructor_rates", {"instructor_id": "ID"}, "/instructors/ID/rates", {}),
    ("erp_list_classes", {"session_type": "THEORY", "from_date": "2026-12-28", "to_date": "2026-12-28"}, "/classes",
     {"sessionType": "THEORY", "from": "2026-12-27T18:30:00Z", "to": "2026-12-28T18:29:59Z", "page": "0", "size": "20"}),
    ("erp_get_class", {"class_id": "ID"}, "/classes/ID", {}),
    ("erp_list_class_bookings", {"class_id": "ID"}, "/classes/ID/bookings", {"page": "0", "size": "20"}),
    ("erp_get_lesson_note", {"lesson_id": "ID"}, "/lessons/ID/note", {}),
    ("erp_list_lesson_feedback", {"query": "late", "max_rating": 2}, "/lesson-feedback", {"q": "late", "maxRating": "2", "page": "0", "size": "20"}),
    ("erp_list_mock_readiness", {"query": "Asha", "ready": False, "attempted": False}, "/mock-readiness",
     {"q": "Asha", "ready": "false", "attempted": "false", "page": "0", "size": "20"}),
    ("erp_list_skills", {"query": "park", "active": True}, "/skills", {"q": "park", "active": "true", "page": "0", "size": "20"}),
    ("erp_list_questions", {"topic": "SAFETY"}, "/questions", {"topic": "SAFETY", "page": "0", "size": "20"}),
    ("erp_list_call_tasks", {"task_type": "MANUAL"}, "/call-tasks",
     {"view": "DUE", "type": "MANUAL", "page": "0", "size": "20"}),
    ("erp_get_call_summary", {}, "/call-tasks/summary", {}),
    ("erp_get_call_task", {"call_task_id": "ID"}, "/call-tasks/ID", {}),
    ("erp_list_call_logs", {"from_date": "2026-12-28", "lesson_id": "ID"}, "/call-logs",
     {"from": "2026-12-27T18:30:00Z", "lessonId": "ID", "page": "0", "size": "20"}),
    ("erp_get_vehicle", {"vehicle_id": "ID"}, "/vehicles/ID", {}),
    ("erp_list_vehicle_papers", {"vehicle_id": "ID", "current_only": True}, "/vehicles/ID/documents",
     {"currentOnly": "true", "page": "0", "size": "20"}),
    ("erp_list_vehicle_services", {"vehicle_id": "ID", "service_type": "REPAIR"}, "/vehicles/ID/services",
     {"serviceType": "REPAIR", "page": "0", "size": "20"}),
    ("erp_list_vehicle_fuel", {"vehicle_id": "ID", "to_date": "2026-12-28"}, "/vehicles/ID/fuel",
     {"to": "2026-12-28T18:29:59Z", "page": "0", "size": "20"}),
    ("erp_list_vehicle_usage", {"vehicle_id": "ID", "purpose": "TEST_DAY"}, "/vehicles/ID/usage",
     {"purpose": "TEST_DAY", "page": "0", "size": "20"}),
    ("erp_get_fine", {"fine_id": "ID"}, "/fines/ID", {}),
    ("erp_get_fleet_costs", {"month": "2026-12"}, "/fleet/costs", {"month": "2026-12"}),
    ("erp_get_invoice", {"invoice_id": "ID"}, "/invoices/ID", {}),
    ("erp_get_receipt", {"payment_id": "ID"}, "/payments/ID/receipt", {"format": "json"}),
    ("erp_list_credit_notes", {"learner_id": "ID"}, "/accounts/ID/credit-notes", {}),
    ("erp_list_expenses", {"category": "FUEL", "from_date": "2026-12-01"}, "/expenses",
     {"category": "FUEL", "from": "2026-12-01", "page": "0", "size": "20"}),
    ("erp_list_payroll", {"month": "2026-12"}, "/payroll", {"month": "2026-12"}),
    ("erp_list_payroll_history", {"query": "Ravi", "instructor_id": "ID", "status": "APPROVED"}, "/payroll/history",
     {"q": "Ravi", "instructorId": "ID", "status": "APPROVED", "page": "0", "size": "20"}),
    ("erp_list_rto_tests", {"query": "Asha", "status": "BOOKED"}, "/rto-tests",
     {"q": "Asha", "status": "BOOKED", "page": "0", "size": "20"}),
    ("erp_find_free_slots", {"from_date": "2026-12-28", "to_date": "2026-12-28", "vehicle_type": "CAR", "instructor_id": "ID"},
     "/slots", {"from": "2026-12-28", "to": "2026-12-28", "vehicleType": "CAR", "instructorId": "ID"}),
    ("erp_list_report_shares", {}, "/report-shares", {"page": "0", "size": "20"}),
    ("erp_list_notifications", {"unread_only": True}, "/notifications", {"unreadOnly": "true", "page": "0", "size": "20"}),
    ("erp_list_settings", {}, "/settings", {}),
]


@pytest.fixture
def erp(monkeypatch):
    """Record ERP requests and answer them with a configurable response."""
    state = {"requests": [], "status": 200, "body": {"items": [{"learnerName": "Asha"}], "totalItems": 31}}

    def handler(request):
        state["requests"].append(request)
        if state["status"] == "offline":
            raise httpx.ConnectError("refused", request=request)
        return httpx.Response(state["status"], json=state["body"])

    monkeypatch.setattr(
        erp_client.httpx, "AsyncClient",
        functools.partial(httpx.AsyncClient, transport=httpx.MockTransport(handler)),
    )
    return state


async def call(name, claims=STAFF, token="user-jwt", **kwargs):
    with caller_auth_context(claims=claims, token=token):
        raw = await ERP_TOOLS[name](**kwargs)
    return raw if isinstance(raw, dict) else json.loads(raw)


# ── Tools ────────────────────────────────────────────────────────────────────

def test_registry_agents_and_code_agree_and_are_read_only():
    config = load_erp_tools_config()["tools"]
    assert set(config) == set(ERP_TOOLS)
    assert all(meta["read_only"] for meta in config.values())
    assert {name for name, meta in config.items() if meta["roles"] == ["owner"]} == OWNER_ONLY
    assert {name: tuple(meta["roles"]) for name, meta in config.items()} == ERP_TOOL_ROLES
    assert {name: meta["description"] for name, meta in config.items()} == {
        name: fn.tool_spec["description"] for name, fn in ERP_TOOLS.items()
    }
    assert set(actions_module._TOOLS) == set(ERP_TOOLS)
    settings = get_strands_settings()
    used = set(settings.orchestrator.tools)
    for spec in settings.specialists.values():
        used |= set(spec.tools)
    # view_skill and the coaching search only return bundled guidance.
    assert used - {"view_skill", "search_coaching_knowledge"} == set(ERP_TOOLS)  # no web search, PDF or write tool can see school data


def test_disabled_tool_is_not_given_to_agents(monkeypatch):
    monkeypatch.setattr(
        "tinyerp.strands.tools.load_erp_tools_config", lambda: {"tools": {"erp_list_dues": {"enabled": False}}}
    )
    names = [t.tool_name for t in resolve_strands_tools(["erp_list_dues", "erp_list_courses"])]
    assert names == ["erp_list_courses"]


@pytest.mark.asyncio
async def test_tool_forwards_the_callers_token_and_filters(erp):
    result = await call("erp_list_lessons", from_date="2026-12-26", learner_id=LEARNER_ID, size=500)
    assert result["data"]["totalItems"] == 31
    request = erp["requests"][0]
    assert request.method == "GET"
    assert request.headers["authorization"] == "Bearer user-jwt"
    assert dict(request.url.params) == {
        "fromDate": "2026-12-26", "learnerId": LEARNER_ID, "page": "0", "size": "50",
    }


def _with_id(values):
    return {key: LEARNER_ID if value == "ID" else value for key, value in values.items()}


@pytest.mark.asyncio
@pytest.mark.parametrize("name, kwargs, path, query", ENDPOINTS, ids=[row[0] for row in ENDPOINTS])
async def test_new_tools_call_the_right_endpoint_for_the_right_roles(erp, name, kwargs, path, query):
    assert "data" in await call(name, claims=OWNER, **_with_id(kwargs))
    request = erp["requests"][0]
    assert request.method == "GET" and request.headers["authorization"] == "Bearer user-jwt"
    assert request.url.path == "/api/v1" + path.replace("ID", LEARNER_ID)
    assert dict(request.url.params) == _with_id(query)

    assert ("data" in await call(name, claims=STAFF, **_with_id(kwargs))) is (name not in OWNER_ONLY)
    shared = name in ("erp_list_notifications",)
    assert ("data" in await call(name, claims=LEARNER, **_with_id(kwargs))) is shared
    assert len(erp["requests"]) == (1 if name in OWNER_ONLY else 3 if shared else 2)

    erp["status"] = 404
    assert (await call(name, claims=OWNER, **_with_id(kwargs)))["status_code"] == 404


@pytest.mark.asyncio
@pytest.mark.parametrize("name, kwargs", [
    (row[0], {**_with_id(row[1]), arg: "../../payroll"})
    for row in ENDPOINTS for arg, value in row[1].items() if value == "ID"
])
async def test_every_id_argument_must_be_a_uuid(erp, name, kwargs):
    assert (await call(name, claims=OWNER, **kwargs))["status_code"] == 400
    assert erp["requests"] == []


@pytest.mark.asyncio
@pytest.mark.parametrize("claims, name, allowed", [
    (OWNER, "erp_get_business_dashboard", True),
    (STAFF, "erp_get_business_dashboard", False),
    (STAFF, "erp_list_dues", True),
    (LEARNER, "erp_list_dues", False),
    ({"sub": "u-admin", "roles": ["ADMIN"]}, "erp_list_dues", False),
])
async def test_role_matrix(erp, claims, name, allowed):
    result = await call(name, claims=claims)
    assert ("data" in result) is allowed
    assert len(erp["requests"]) == int(allowed)


@pytest.mark.asyncio
async def test_unauthenticated_call_never_reaches_erp(erp):
    raw = await ERP_TOOLS["erp_list_dues"]()
    assert raw["status_code"] == 401
    assert erp["requests"] == []


@pytest.mark.asyncio
@pytest.mark.parametrize("name, kwargs", [
    ("erp_get_learner", {"learner_id": "../../payroll"}),
    ("erp_get_timetable", {"day": "tomorrow"}),
    ("erp_find_free_slots", {"from_date": "2026-12-26", "to_date": "2026-12-27"}),
    ("erp_search_people", {"query": " a "}),
    ("erp_list_classes", {"from_date": "28-12-2026"}),
])
async def test_bad_arguments_are_rejected_before_the_call(erp, name, kwargs):
    assert (await call(name, **kwargs))["status_code"] == 400
    assert erp["requests"] == []


@pytest.mark.asyncio
@pytest.mark.parametrize("status, expected", [(401, 401), (403, 403), (404, 404), (500, 500), ("offline", 503)])
async def test_erp_failures_become_clear_errors_without_internals(erp, status, expected):
    erp["status"], erp["body"] = status, {"message": "SQL state 42P01 at line 3"}
    result = await call("erp_list_dues")
    assert result["status_code"] == expected
    assert "SQL" not in result["error"]


def test_compact_hides_private_fields_converts_time_and_flags_truncation():
    out = erp_client.compact({
        "fullName": "Asha", "phone": "98", "dateOfBirth": "2001-01-01", "address": "Pune", "llNumber": "X",
        "photoDownloadUrl": "http://x", "version": 3, "feeDue": 0, "email": None,
        "fromAt": "2026-12-26T20:30:00Z", "rows": list(range(60)),
    })
    assert set(out) == {"fullName", "phone", "feeDue", "fromAt", "rows"}
    assert out["fromAt"] == "2026-12-27 02:00 IST"
    assert len(out["rows"]) == 51 and out["rows"][-1] == {"truncated": True, "shown": 50, "total": 60}


# ── Full agent runs ──────────────────────────────────────────────────────────

class ScriptedModel(Model):
    """Calls one tool, then answers with what the tool returned."""

    def __init__(self, tool_name="erp_list_dues", tool_input=None, error=None):
        self.tool_name, self.tool_input, self.error = tool_name, tool_input or {}, error

    def update_config(self, **_):
        pass

    def get_config(self):
        return {}

    async def structured_output(self, *_args, **_kwargs):
        raise NotImplementedError
        yield

    async def stream(self, messages, tool_specs=None, system_prompt=None, **_):
        if self.error:
            raise self.error
        results = [b["toolResult"] for b in messages[-1]["content"] if "toolResult" in b]
        offered = {spec["name"] for spec in tool_specs or []}
        yield {"messageStart": {"role": "assistant"}}
        if not results and self.tool_name in offered:
            yield {"contentBlockStart": {"start": {"toolUse": {"name": self.tool_name, "toolUseId": "t1"}}}}
            yield {"contentBlockDelta": {"delta": {"toolUse": {"input": json.dumps(self.tool_input)}}}}
            reason = "tool_use"
        else:
            text = results[0]["content"][0]["text"] if results else "no tool"
            yield {"contentBlockStart": {"start": {}}}
            yield {"contentBlockDelta": {"delta": {"text": f"ANSWER {text}"}}}
            reason = "end_turn"
        yield {"contentBlockStop": {}}
        yield {"messageStop": {"stopReason": reason}}


@pytest.fixture
def api(erp, monkeypatch, tmp_path):
    """HTTP client with a scripted model and a chosen caller."""
    state = {"claims": STAFF, "model": ScriptedModel()}
    for module in (orchestrator, session_memory):
        monkeypatch.setattr(module, "build_strands_litellm_model", lambda **_: state["model"])
    monkeypatch.setattr(orchestrator.strands_engine.settings.memory, "session_storage_dir", str(tmp_path))
    main.app.dependency_overrides[get_current_user_payload] = lambda: state["claims"]
    with TestClient(main.app, headers={"Authorization": "Bearer user-jwt"}) as client:
        state["client"] = client
        yield state
    main.app.dependency_overrides.clear()


def finish(client, run_id):
    for _ in range(200):
        run = client.get(f"/tinyerp/runs/{run_id}").json()
        if run["status"] in ("completed", "failed", "cancelled"):
            return run
        time.sleep(0.05)
    raise AssertionError("run did not finish")


@pytest.mark.parametrize("mode", [None, "single", "agents_as_tools"])
def test_run_reads_live_erp_data_as_the_caller(api, erp, mode):
    client = api["client"]
    started = client.post("/tinyerp/runs", json={"prompt": "Who owes money?", "mode": mode, "conversation_id": "c"})
    assert started.status_code == 202, started.text
    run = finish(client, started.json()["run_id"])
    assert run["status"] == "completed", run
    assert "Asha" in run["final_text"]
    assert erp["requests"][0].url.path == "/api/v1/dues"
    assert erp["requests"][0].headers["authorization"] == "Bearer user-jwt"

    events = client.get(f"/tinyerp/runs/{run['run_id']}/events").text
    assert "event: task.progress" in events and "event: assistant.message" in events
    assert events.rstrip().split("event: ")[-1].startswith("run.completed")


def test_specialist_mode_delegates(api, erp):
    api["model"] = ScriptedModel("ask_finance_analyst", {"task": "dues"})
    client = api["client"]
    started = client.post("/tinyerp/runs", json={"prompt": "dues", "mode": "agents_as_tools"})
    assert finish(client, started.json()["run_id"])["status"] == "completed"


def test_repeated_submission_reuses_the_run_and_rejects_changed_input(api):
    client = api["client"]
    body = {"prompt": "Who owes money?", "submission_id": f"s-{time.time_ns()}"}
    first = client.post("/tinyerp/runs", json=body).json()["run_id"]
    assert client.post("/tinyerp/runs", json=body).json()["run_id"] == first
    assert client.post("/tinyerp/runs", json={**body, "prompt": "Other"}).status_code == 409


def test_only_school_roles_and_only_own_runs(api):
    client = api["client"]
    run_id = client.post("/tinyerp/runs", json={"prompt": "dues"}).json()["run_id"]
    finish(client, run_id)
    api["claims"] = OWNER
    assert client.get(f"/tinyerp/runs/{run_id}").status_code == 404
    api["claims"] = LEARNER
    assert client.get(f"/tinyerp/runs/{run_id}").status_code == 404
    for roles in ([], ["USER"], ["ADMIN"]):
        api["claims"] = {"sub": "u-none", "roles": roles}
        assert client.post("/tinyerp/runs", json={"prompt": "dues"}).status_code == 403


def test_cancel_endpoint_responds(api):
    client = api["client"]
    run_id = client.post("/tinyerp/runs", json={"prompt": "dues"}).json()["run_id"]
    assert client.post(f"/tinyerp/runs/{run_id}/cancel").status_code == 200
    assert finish(client, run_id)["status"] in ("cancelled", "completed")


def test_missing_model_gives_a_setup_message(api):
    api["model"] = ScriptedModel(error=APIConnectionError(request=httpx.Request("POST", "http://llm")))
    client = api["client"]
    run = finish(client, client.post("/tinyerp/runs", json={"prompt": "dues"}).json()["run_id"])
    assert run["status"] == "failed"
    assert "language model is not available" in run["error_message"]


# ── Skills, steps and action buttons ─────────────────────────────────────────

def published(client, run_id):
    raw = client.get(f"/tinyerp/runs/{run_id}/events").text
    return [json.loads(line[6:]) for line in raw.splitlines() if line.startswith("data: ")]


def test_loading_a_skill_is_a_named_step(api):
    api["model"] = ScriptedModel("view_skill", {"skill_id": "erp-reporting"})
    client = api["client"]
    run = finish(client, client.post("/tinyerp/runs", json={"prompt": "month end"}).json()["run_id"])
    assert "School Reporting SOP" in run["final_text"]
    step = [e["payload"] for e in published(client, run["run_id"]) if e["event_type"] == "task.progress"][-1]
    assert (step["kind"], step["title"], step["status"]) == ("skill", "Loaded skill: erp-reporting", "completed")


def test_unknown_or_internal_skill_is_not_loaded(api):
    client = api["client"]
    for skill_id in ("generate-svg", "../../main"):
        api["model"] = ScriptedModel("view_skill", {"skill_id": skill_id})
        run = finish(client, client.post("/tinyerp/runs", json={"prompt": skill_id}).json()["run_id"])
        steps = [e["payload"] for e in published(client, run["run_id"]) if e["event_type"] == "task.progress"]
        assert steps[-1]["status"] == "failed"


@pytest.mark.parametrize("mode", ["single", "agents_as_tools"])
def test_answer_carries_timed_steps_and_actions_for_the_rows_it_names(api, erp, mode):
    erp["body"] = {"totalItems": 2, "items": [
        {"id": LEARNER_ID, "fullName": "Asha Patil", "phone": "9876543210", "status": "NEW", "enquiryNo": "E-1"},
        {"id": "not-a-uuid", "fullName": "Broken Row", "phone": "1"},
    ]}
    api["model"] = ScriptedModel("erp_list_enquiries", {"follow_up_due": True})
    client = api["client"]
    run = finish(client, client.post("/tinyerp/runs", json={"prompt": "follow ups", "mode": mode}).json()["run_id"])
    events = published(client, run["run_id"])
    step = [e["payload"] for e in events if e["event_type"] == "task.progress"][-1]
    assert step["duration_ms"] >= 1 and step["detail"] == "2 records"
    actions = next(e["payload"]["actions"] for e in events if e["event_type"] == "assistant.message")
    assert actions == run["actions"]
    assert [row["title"] for row in actions["rows"]] == ["Asha Patil"]
    assert [a["type"] for a in actions["rows"][0]["actions"]] == [
        "call", "whatsapp", "enquiry_contacted", "enquiry_callback", "navigate",
    ]
    assert actions["links"][0]["path"] == "/staff/enquiries?followUpDue=true"
    assert all(request.method == "GET" for request in erp["requests"])


def test_rto_tests_offer_car_and_learner_and_unnamed_rows_are_left_out():
    actions = RunActions()
    row = {"id": LEARNER_ID, "licenceCaseId": LEARNER_ID, "learnerId": LEARNER_ID, "learnerName": "Ravi", "status": "BOOKED"}
    data = {"testsWithoutCar": [row], "upcomingTestsIn7Days": [row], "followUpsDue": []}
    actions.add("erp_get_today_queue", {}, {"content": [{"text": json.dumps({"source": "tinyerp", "data": data})}]})
    built = actions.build("Ravi has a test tomorrow")
    assert [a["label"] for a in built["rows"][0]["actions"]] == ["Confirm car", "View learner"]
    assert len(built["rows"]) == 1
    assert actions.build("Nothing urgent")["rows"] == []
    assert RunActions().build("Hello") == {"rows": [], "more_rows": 0, "links": []}


def collected(tool, args, data):
    actions = RunActions()
    actions.add(tool, args, {"content": [{"text": json.dumps({"source": "tinyerp", "data": data})}]})
    return actions


def test_single_records_and_call_tasks_get_buttons():
    task = {"id": LEARNER_ID, "contactName": "Meera", "contactPhone": "98", "reasonText": "Confirm lesson"}
    row = collected("erp_get_call_task", {"call_task_id": LEARNER_ID}, task).build("Call Meera")["rows"][0]
    assert [a["type"] for a in row["actions"]] == ["call", "whatsapp", "navigate"]
    wrong = collected("erp_list_call_tasks", {}, {"items": [{**task, "wrongNumber": True}]}).build("Meera")["rows"][0]
    assert [a["type"] for a in wrong["actions"]] == ["navigate"]

    invoice = {"id": LEARNER_ID, "learnerId": LEARNER_ID, "learnerName": "Ravi", "invoiceNo": "INV-7"}
    row = collected("erp_get_invoice", {"invoice_id": LEARNER_ID}, invoice).build("Ravi owes")["rows"][0]
    assert row["actions"][0]["path"] == f"/staff/billing?tab=invoices&invoiceId={LEARNER_ID}"


def test_vehicle_codes_match_exactly_and_links_only_use_real_ids():
    cars = [{"id": LEARNER_ID, "code": "CAR-1"}, {"id": "11111111-1111-4111-8111-111111111111", "code": "CAR-12"}]
    actions = collected("erp_list_vehicles", {}, {"items": cars})
    assert [row["title"] for row in actions.build("CAR-12 needs insurance")["rows"]] == ["CAR-12"]
    papers = collected("erp_list_vehicle_papers", {"vehicle_id": LEARNER_ID}, {"items": []})
    assert papers.build("")["links"][0]["path"] == f"/staff/vehicles/{LEARNER_ID}?tab=papers"
    assert collected("erp_list_vehicle_papers", {"vehicle_id": "../x"}, {"items": []}).build("")["links"] == []


@pytest.mark.parametrize("tool", sorted(ERP_TOOLS))
def test_every_tool_link_opens_an_app_page(tool):
    ids = {name: LEARNER_ID for name in ERP_TOOLS[tool].tool_spec["inputSchema"]["json"]["properties"]}
    for link in collected(tool, ids, {}).links.values():
        assert re.fullmatch(r"/(staff|owner|instructor|learner|parent)(/[\w\-/]*)?(\?[^#]*)?", link["path"])


# ── A2A and health ───────────────────────────────────────────────────────────

def test_a2a_uses_live_erp_and_role_rules(api, erp):
    client = api["client"]
    rpc = client.post("/a2a", json={
        "jsonrpc": "2.0", "id": "1", "method": "message/send",
        "params": {"message": {"role": "user", "parts": [{"text": "Which learners have dues?"}]}},
    }).json()["result"]
    assert rpc["metadata"]["skill"] == "erp_list_dues"
    assert rpc["artifacts"][0]["parts"][1]["data"]["totalItems"] == 31
    assert client.get(f"/a2a/tasks/{rpc['id']}").status_code == 200

    assert client.post("/a2a", json={"skill": "erp_get_report", "arguments": {"report": "GST"}}).status_code == 403
    assert client.post("/a2a", json={"skill": "erp_list_dues", "arguments": {"nope": 1}}).status_code == 400
    assert client.post("/a2a", json={"skill": "erp_delete_everything"}).status_code == 400
    assert client.post("/a2a", json={"prompt": "xyzzy"}).status_code == 400


def test_health_reports_dependencies_without_failing(api, erp):
    assert api["client"].get("/health").json()["dependencies"] == {"erp": "up", "llm": "up", "whatsapp": "down"}
    erp["status"] = "offline"
    response = api["client"].get("/health")
    assert response.status_code == 200
    assert response.json()["dependencies"] == {"erp": "down", "llm": "down", "whatsapp": "down"}
