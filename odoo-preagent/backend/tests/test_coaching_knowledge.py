"""Coaching knowledge base: documents, ingest, search, access and agent runs, on an in-memory Qdrant."""

from __future__ import annotations

import json
from contextlib import asynccontextmanager

import httpx
import pytest
import pytest_asyncio
from qdrant_client import AsyncQdrantClient
from test_tinyai_erp import LEARNER, OWNER, STAFF, ScriptedModel, api, erp, finish  # noqa: F401 (fixtures)

from tinyerp.core.auth_context import caller_auth_context
from tinyerp.core.file_skills import chat_skill_instructions
from tinyerp.rag import embeddings, knowledge
from tinyerp.strands.config.settings import get_strands_settings
from tinyerp.strands.tools.knowledge_tools import search_coaching_knowledge


@pytest_asyncio.fixture
async def qdrant(monkeypatch):
    client = AsyncQdrantClient(":memory:")

    @asynccontextmanager
    async def shared():
        yield client

    monkeypatch.setattr(knowledge, "open_client", shared)
    yield client
    await client.close()


async def ask(query, claims=STAFF, **kwargs):
    with caller_auth_context(claims=claims, token="user-jwt"):
        raw = await search_coaching_knowledge(query=query, **kwargs)
    return raw if isinstance(raw, dict) else json.loads(raw)


def write_doc(folder, name, audience, body):
    (folder / name).write_text(f"---\ntitle: T\naudience: {audience}\nupdated: 2026-12-27\n---\n{body}", "utf-8")


def mock_proxy(monkeypatch, handler):
    real = httpx.AsyncClient
    monkeypatch.setattr(
        embeddings.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(handler), **kw)
    )


def test_every_section_becomes_a_small_unique_chunk():
    chunks = knowledge.load_chunks()
    assert len({chunk.doc_id for chunk in chunks}) == 7
    assert len({chunk.id for chunk in chunks}) == len(chunks)
    assert all(chunk.text and len(chunk.text) <= knowledge.MAX_CHUNK_CHARS for chunk in chunks)


@pytest.mark.asyncio
@pytest.mark.parametrize("query, section", [
    ("refund when a learner quits", "Refund when a learner leaves the course"),
    ("learner cancelled two hours before lesson", "Late cancellation and moving a lesson"),
    ("how do I teach hill start", "Teaching the hill start"),
    ("learner keeps stalling the car", "Teaching clutch control and stopping the car from stalling"),
    ("documents needed for licence", "Documents needed"),
    ("how long is LL valid", "Learner's licence validity and expiry"),
    ("car broke down during a lesson", "Breakdown during a lesson"),
    ("which course for someone who already has a license", "Choosing the right course for a learner"),
    ("school opening time", "What are the school timings"),
])
async def test_question_finds_the_right_section(qdrant, query, section):
    await knowledge.ingest("local")
    result = await ask(query)
    assert result["source"] == "coaching_knowledge"
    top = result["passages"][0]
    assert top["ref"] == 1 and top["citation"].endswith(f"› {section}")
    assert top["document"].endswith(".md") and top["text"] and top["updated"] == "2026-12-27"


@pytest.mark.asyncio
@pytest.mark.parametrize("query", ["best pizza restaurant", "cricket world cup winner", "president of France", "the of and"])
async def test_unrelated_question_returns_nothing(qdrant, query):
    await knowledge.ingest("local")
    result = await ask(query)
    assert result["passages"] == [] and "does not cover" in result["note"]


@pytest.mark.asyncio
async def test_only_owner_and_staff_may_search_and_audience_is_applied(qdrant, tmp_path):
    write_doc(tmp_path, "a.md", "[owner, staff]", "## Clutch care\nClutch wear.")
    write_doc(tmp_path, "b.md", "[owner]", "## Clutch budget\nClutch budget.")
    await knowledge.ingest("local", tmp_path)
    assert len((await ask("clutch", OWNER))["passages"]) == 2
    assert [p["document"] for p in (await ask("clutch", STAFF))["passages"]] == ["a.md"]
    assert (await ask("clutch", LEARNER))["status_code"] == 403
    assert (await search_coaching_knowledge(query="clutch"))["status_code"] == 401


@pytest.mark.asyncio
async def test_ingest_can_repeat_and_drops_removed_sections(qdrant, tmp_path):
    write_doc(tmp_path, "a.md", "[staff]", "## One\nClutch.\n## Two\nBrakes.")
    assert (await knowledge.ingest("local", tmp_path))["chunks"] == 2
    write_doc(tmp_path, "a.md", "[staff]", "## One\nGearbox.")
    assert (await knowledge.ingest("local", tmp_path))["chunks"] == 1
    assert (await ask("gearbox"))["passages"][0]["text"] == "Gearbox."


@pytest.mark.asyncio
async def test_litellm_embeddings_are_used_and_questions_follow_the_collection(qdrant, monkeypatch):
    calls = []

    def handler(request):
        body = json.loads(request.content)
        calls.append(body)
        rows = [{"index": i, "embedding": [1.0, float(i)]} for i in range(len(body["input"]))]
        return httpx.Response(200, json={"data": rows[::-1]})

    monkeypatch.setenv("COACHING_EMBEDDING_MODEL", "embed-x")
    await knowledge.ingest("local")
    mock_proxy(monkeypatch, handler)
    report = await knowledge.ingest()  # another vector size: the collection is rebuilt
    assert (report["embedder"], report["dimensions"]) == ("embed-x", 2)
    assert report["chunks"] == len(knowledge.load_chunks())
    calls.clear()
    assert (await ask("refund rule", limit=99))["passages"]
    assert calls == [{"model": "embed-x", "input": ["refund rule"]}]

    # The model goes down later: a clear error, never a search with another embedder.
    mock_proxy(monkeypatch, lambda request: httpx.Response(500, text="provider key sk-secret"))
    result = await ask("refund rule")
    assert result["status_code"] == 503 and "sk-secret" not in json.dumps(result)


@pytest.mark.asyncio
async def test_ingest_falls_back_to_local_only_in_auto_mode(qdrant, monkeypatch):
    mock_proxy(monkeypatch, lambda request: httpx.Response(401))
    assert (await knowledge.ingest())["embedder"] == embeddings.LOCAL
    with pytest.raises(knowledge.KnowledgeError):
        await knowledge.ingest("some-model")


@pytest.mark.asyncio
async def test_problems_become_clear_errors(qdrant, monkeypatch):
    assert (await ask("a"))["status_code"] == 400
    assert (await ask("refund"))["status_code"] == 503  # not loaded yet
    monkeypatch.undo()
    monkeypatch.setenv("QDRANT_URL", "http://127.0.0.1:9")
    result = await ask("refund")
    assert result["status_code"] == 503 and "127.0.0.1" not in result["error"]


@pytest.mark.parametrize("mode", ["single", "agents_as_tools"])
def test_agent_run_can_search_without_touching_the_erp(api, erp, monkeypatch, mode):  # noqa: F811
    async def passages(query, roles, limit):
        assert "staff" in roles
        return [{"ref": 1, "citation": "Fees › No-show", "text": "Wait 10 minutes."}]

    monkeypatch.setattr("tinyerp.strands.tools.knowledge_tools.search", passages)
    api["model"] = ScriptedModel("search_coaching_knowledge", {"query": "no-show rule"})
    client = api["client"]
    run = finish(client, client.post("/tinyerp/runs", json={"prompt": "no-show rule?", "mode": mode}).json()["run_id"])
    assert "Fees › No-show" in run["final_text"]
    assert erp["requests"] == [] and not run["actions"]["rows"]


def test_agents_are_told_when_to_search():
    settings = get_strands_settings()
    agents = [settings.orchestrator, *settings.specialists.values()]
    assert all("search_coaching_knowledge" in agent.tools for agent in agents)
    assert "erp_* tools only" in settings.render_prompt(settings.orchestrator.system_prompt)
    assert "search_coaching_knowledge" in chat_skill_instructions("coaching-knowledge")
