"""TinyAI per role: which tools each role is given, and that nobody reaches another person's records."""

from __future__ import annotations

import json

import pytest

from security.jwt_auth import primary_role
from test_tinyai_erp import LEARNER, LEARNER_ID, OWNER, STAFF, ScriptedModel, api, call, erp, finish, published  # noqa: F401 (fixtures)
from tinyerp.core.auth_context import caller_auth_context
from tinyerp.rag import knowledge
from tinyerp.strands.agents.actions import RunActions
from tinyerp.strands.config.settings import get_strands_settings
from tinyerp.strands.tools import resolve_strands_tools
from tinyerp.strands.tools.erp_tools import ERP_TOOL_ROLES

INSTRUCTOR = {"sub": "u-inst", "email": "inst@example.test", "roles": ["INSTRUCTOR", "USER"]}
PARENT = {"sub": "u-parent", "email": "parent@example.test", "roles": ["PARENT"]}
OTHER_ID = "11111111-2222-4333-8444-555555555555"

SHARED = {"erp_list_courses", "erp_list_notifications", "search_coaching_knowledge"}
LEARNER_TOOLS = {
    "erp_my_profile", "erp_my_lessons", "erp_my_packages", "erp_my_free_slots", "erp_my_progress",
    "erp_my_classes", "erp_my_mock_tests", "erp_my_account", "erp_my_documents",
}
INSTRUCTOR_TOOLS = {
    "erp_my_timetable", "erp_my_notes_to_write", "erp_my_earnings", "erp_my_breakdown_reports",
    "erp_my_learner_progress",
}
PARENT_TOOLS = {"erp_my_children", "erp_child_lessons", "erp_child_progress", "erp_child_account"}
PERSONAL = LEARNER_TOOLS | INSTRUCTOR_TOOLS | PARENT_TOOLS

PAGE = {"page": "0", "size": "20"}
CALLS = [
    (LEARNER, "erp_my_profile", {}, "/me/learner", {}),
    (LEARNER, "erp_my_lessons", {}, "/me/lessons", PAGE),
    (LEARNER, "erp_my_packages", {}, "/me/packages", {}),
    (LEARNER, "erp_my_free_slots", {"from_date": "2026-12-28", "to_date": "2026-12-30"}, "/me/slots",
     {"from": "2026-12-28", "to": "2026-12-30"}),
    (LEARNER, "erp_my_progress", {"vehicle_type": "CAR"}, "/me/progress", {"vehicleType": "CAR"}),
    (LEARNER, "erp_my_classes", {"from_date": "2026-12-28"}, "/me/classes", {"from": "2026-12-27T18:30:00Z", **PAGE}),
    (LEARNER, "erp_my_mock_tests", {}, "/me/mock-tests", PAGE),
    (LEARNER, "erp_my_account", {}, "/me/account", {}),
    (INSTRUCTOR, "erp_my_timetable", {"from_date": "2026-12-28"}, "/me/timetable", {"from": "2026-12-28"}),
    (INSTRUCTOR, "erp_my_notes_to_write", {}, "/me/notes-to-write", PAGE),
    (INSTRUCTOR, "erp_my_earnings", {"month": "2026-12"}, "/me/earnings", {"month": "2026-12"}),
    (INSTRUCTOR, "erp_my_breakdown_reports", {}, "/breakdowns/mine", {}),
    (PARENT, "erp_my_children", {}, "/me/children", {}),
    (PARENT, "erp_child_lessons", {"child_id": LEARNER_ID}, f"/me/children/{LEARNER_ID}/lessons", PAGE),
    (PARENT, "erp_child_progress", {"child_id": LEARNER_ID}, f"/me/children/{LEARNER_ID}/progress", {}),
    (PARENT, "erp_child_account", {"child_id": LEARNER_ID}, f"/me/children/{LEARNER_ID}/account", {}),
]


def offered(claims):
    with caller_auth_context(claims=claims, token="t"):
        return {tool.tool_name for tool in resolve_strands_tools(get_strands_settings().orchestrator.tools)}


def test_each_role_is_given_only_its_own_tools():
    assert offered(LEARNER) == LEARNER_TOOLS | SHARED
    assert offered(PARENT) == PARENT_TOOLS | SHARED
    assert offered(INSTRUCTOR) == INSTRUCTOR_TOOLS | SHARED | {"erp_list_skills"}
    school = set(get_strands_settings().orchestrator.tools) - PERSONAL
    assert offered(OWNER) == school
    assert offered(STAFF) == {name for name in school if ERP_TOOL_ROLES.get(name) != ("owner",)}
    assert offered({"sub": "x", "roles": ["USER"]}) == {"search_coaching_knowledge"}


def test_highest_role_wins_and_aliases_follow_the_erp(monkeypatch):
    assert primary_role({"roles": ["LEARNER", "STAFF"]}) == "staff"
    assert primary_role({"roles": ["USER"]}) is None and primary_role(None) is None
    monkeypatch.setenv("AUTH_ROLE_MAP_USER", "LEARNER")
    assert primary_role({"roles": ["USER"]}) == "learner"
    monkeypatch.setenv("AUTH_ROLE_MAP_USER", "STAFF")
    assert primary_role({"roles": ["LEARNER", "USER"]}) == "learner"  # a real role is never raised by an alias
    monkeypatch.setenv("AUTH_ROLE_MAP_USER", "SUPERUSER")
    assert primary_role({"roles": ["USER"]}) is None


@pytest.mark.asyncio
@pytest.mark.parametrize("claims, name, kwargs, path, query", CALLS, ids=[row[1] for row in CALLS])
async def test_own_record_tools_use_the_callers_token_and_one_role(erp, claims, name, kwargs, path, query):
    assert "data" in await call(name, claims=claims, **kwargs)
    [request] = erp["requests"]
    assert request.method == "GET" and request.headers["authorization"] == "Bearer user-jwt"
    assert request.url.path == f"/api/v1{path}" and dict(request.url.params) == query
    for other in (OWNER, STAFF, INSTRUCTOR, LEARNER, PARENT):
        if other is not claims:
            assert (await call(name, claims=other, **kwargs))["status_code"] == 403
    assert len(erp["requests"]) == 1


@pytest.mark.asyncio
async def test_learner_documents_use_the_id_the_erp_gives_for_this_login(erp):
    erp["body"] = {"id": LEARNER_ID}
    await call("erp_my_documents", claims=LEARNER)
    assert [r.url.path for r in erp["requests"]] == ["/api/v1/me/learner", f"/api/v1/learners/{LEARNER_ID}/documents"]


@pytest.mark.asyncio
@pytest.mark.parametrize("lesson, allowed", [
    ({"learnerId": LEARNER_ID, "status": "COMPLETED"}, True),
    ({"learnerId": LEARNER_ID, "status": "CANCELLED"}, False),
    ({"learnerId": OTHER_ID, "status": "BOOKED"}, False),
])
async def test_instructor_opens_progress_of_own_learners_only(erp, lesson, allowed):
    # The match is the last of many rows: the check must not run on a shortened list.
    erp["body"] = [{"learnerId": OTHER_ID, "status": "BOOKED"}] * 80 + [lesson]
    result = await call("erp_my_learner_progress", claims=INSTRUCTOR, learner_id=LEARNER_ID.upper())
    paths = [r.url.path for r in erp["requests"]]
    if allowed:
        assert "data" in result and paths[1] == f"/api/v1/learners/{LEARNER_ID}/progress"
    else:
        assert result["status_code"] == 403 and paths == ["/api/v1/me/timetable"]


@pytest.mark.asyncio
@pytest.mark.parametrize("claims, name, arg", [
    (INSTRUCTOR, "erp_my_learner_progress", "learner_id"),
    (PARENT, "erp_child_lessons", "child_id"),
    (PARENT, "erp_child_progress", "child_id"),
    (PARENT, "erp_child_account", "child_id"),
])
async def test_ids_must_be_uuids(erp, claims, name, arg):
    assert (await call(name, claims=claims, **{arg: "../../payroll"}))["status_code"] == 400
    assert erp["requests"] == []


class RecordingModel(ScriptedModel):
    """Remembers what the model was offered."""

    async def stream(self, messages, tool_specs=None, system_prompt=None, **kwargs):
        self.offered = {spec["name"] for spec in tool_specs or []}
        self.system_prompt = str(system_prompt)
        async for event in super().stream(messages, tool_specs, system_prompt, **kwargs):
            yield event


@pytest.mark.parametrize("claims, tool, path, wording", [
    (LEARNER, "erp_my_account", "/api/v1/me/account", "Your user is a learner"),
    (INSTRUCTOR, "erp_my_timetable", "/api/v1/me/timetable", "one of the instructors"),
    (PARENT, "erp_my_children", "/api/v1/me/children", "parent of one or more learners"),
    (STAFF, "erp_list_dues", "/api/v1/dues", "owner and office staff"),
])
def test_run_works_as_the_callers_role(api, erp, claims, tool, path, wording):
    api["claims"], api["model"] = claims, RecordingModel(tool)
    client = api["client"]
    started = client.post("/tinyerp/runs", json={"prompt": "hello", "conversation_id": claims["sub"]})
    run = finish(client, started.json()["run_id"])
    assert run["status"] == "completed", run
    assert [r.url.path for r in erp["requests"]] == [path]
    assert wording in api["model"].system_prompt
    assert ("erp-reporting" in api["model"].system_prompt) is (claims is STAFF)
    assert {n for n in api["model"].offered if n.startswith("erp_")} == {n for n in offered(claims) if n.startswith("erp_")}


@pytest.mark.parametrize("extra", [
    {"mode": "agents_as_tools"}, {"mode": "swarm"}, {"mode": "graph"}, {"target_agent": "finance_analyst"},
])
def test_learner_cannot_reach_office_agents_or_tools(api, erp, extra):
    api["claims"], api["model"] = LEARNER, RecordingModel("erp_list_dues")
    client = api["client"]
    started = client.post("/tinyerp/runs", json={"prompt": "Who owes money?", "conversation_id": "x", **extra})
    assert started.json()["mode"] == "single"
    assert "no tool" in finish(client, started.json()["run_id"])["final_text"]
    assert not {n for n in api["model"].offered if n.startswith("ask_")}
    assert erp["requests"] == []


def test_a2a_stays_with_the_office(api, erp):
    for claims in (LEARNER, INSTRUCTOR, PARENT):
        api["claims"] = claims
        assert api["client"].post("/a2a", json={"skill": "erp_my_account"}).status_code == 403
    assert erp["requests"] == []


def _result(data):
    return {"status": "success", "content": [{"text": json.dumps({"source": "tinyerp", "data": data})}]}


def test_links_stay_in_the_callers_workspace():
    actions = RunActions("instructor")
    actions.add("erp_list_courses", {}, _result([{"name": "Car"}]))
    assert actions.build("Car")["links"] == []
    actions.add("erp_my_timetable", {}, _result([
        {"id": LEARNER_ID, "learnerName": "Asha", "learnerPhone": "98"}, {"id": OTHER_ID, "learnerName": "Ravi"},
    ]))
    built = actions.build("Asha at 9, Ravi at 10")
    assert [row["title"] for row in built["rows"]] == ["Asha"]  # no phone, no button
    assert built["links"][0]["path"] == "/instructor/timetable"


def test_learners_and_parents_get_only_public_guidance():
    documents = {role: {c.doc_id for c in knowledge.load_chunks() if role in c.audience}
                 for role in ("learner", "parent", "instructor", "staff")}
    assert documents["learner"] == documents["parent"] == {"02-licence-process-rto-pune", "07-faqs"}
    assert documents["instructor"] == documents["staff"]
