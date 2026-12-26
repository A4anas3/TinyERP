"""A private, tool-free Strands agent. Only approved drawings leave this invocation."""

import asyncio
import json
import logging
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from uuid import uuid4

from beanie.exceptions import CollectionWasNotInitialized
from pymongo.errors import PyMongoError
from strands import Agent, ToolContext, tool

from tinyerp.core.media import scrub_secrets
from tinyerp.skills.models import SkillDefinitionDocument
from tinyerp.skills.repository import skill_repo
from tinyerp.strands.diagrams.validation import Diagram, validate_svg

SKILL_ID = "generate-svg"
logger = logging.getLogger(__name__)


@dataclass
class DiagramSession:
    """One per run, shared by the orchestrator and its agents-as-tools."""

    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    drawings: dict[str, Diagram] = field(default_factory=dict)
    requests: dict[tuple[str, str], str] = field(default_factory=dict)
    pending: dict[tuple[str, str], asyncio.Future] = field(default_factory=dict)
    attempts: int = 0
    instructions: str | None = None


@lru_cache(maxsize=1)
def _local_instructions():
    skill = Path(__file__).with_name(SKILL_ID) / "SKILL.md"
    return skill.read_text(encoding="utf-8").split("---", 2)[-1].strip()


async def _instructions(state):
    """Pin the published prompt on first use, shared only by this run's diagrams."""
    session = state["diagrams"]
    if session.instructions:
        return session.instructions
    try:
        # Beanie creates class-level query fields only after initialization.
        SkillDefinitionDocument.get_settings()
        async with asyncio.timeout(2):
            skill = await skill_repo.get_skill_or_none(SKILL_ID)
            if skill and skill.status == "published" and skill.active_version:
                parts = await skill_repo.list_components_for_skill(
                    SKILL_ID, version=skill.active_version, status="published"
                )
                content = "\n\n".join(p.content.strip() for p in parts if p.content.strip())
                if content:
                    state.setdefault("selected_skill_versions", {})[SKILL_ID] = skill.active_version
                    session.instructions = content
                    return content
    except (CollectionWasNotInitialized, PyMongoError, TimeoutError) as exc:
        logger.warning("Using bundled SVG skill after %s", type(exc).__name__)
    session.instructions = _local_instructions()
    return session.instructions


async def _draw(
    context: ToolContext,
    title: str,
    brief: str,
    complexity: str = "standard",
) -> Diagram | None:
    # The agents package initializes the tool registry on import.
    from tinyerp.strands.agents.run_lifecycle import check_result
    from tinyerp.strands.config.settings import get_strands_settings
    from tinyerp.strands.models.factory import build_strands_litellm_model

    settings = get_strands_settings()
    instructions = await _instructions(context.invocation_state)
    default_id = settings.model.svg_model_id
    complex_id = settings.model.svg_complex_model_id or default_id

    def _build_agent(model_id: str | None) -> Agent:
        svg_model = (
            build_strands_litellm_model(
                model_id=model_id,
                max_tokens=settings.model.svg_max_tokens,
                timeout_seconds=settings.model.svg_timeout_seconds,
                settings=settings,
            )
            if model_id
            else context.agent.model
        )
        return Agent(
            agent_id="svg_specialist",
            model=svg_model,
            system_prompt=instructions,
            tools=[],
            callback_handler=None,
        )

    use_complex = str(complexity or "").strip().lower() == "complex"
    attempt_models = [complex_id, complex_id] if use_complex else [default_id, complex_id]
    prompt = json.dumps({"title": title, "drawing_brief": brief}, ensure_ascii=False)
    active_model_id = None
    agent = None
    for attempt, model_id in enumerate(attempt_models):
        if context.cancel_signal.is_set():
            raise asyncio.CancelledError()
        if agent is None or model_id != active_model_id:
            agent = _build_agent(model_id)
            active_model_id = model_id
        result = await agent.invoke_async(
            prompt,
            invocation_context=context.invocation_context,
            cancel_signal=context.cancel_signal,
        )
        check_result(result)
        raw = "".join(b.get("text", "") for b in result.message["content"])
        try:
            return validate_svg(raw)
        except ValueError as error:
            logger.warning(
                "SVG attempt %d (%s) for '%s' failed validation: %s",
                attempt + 1,
                active_model_id or "parent",
                title,
                error,
            )
            prompt = f"Validation failed. {error} Return the entire corrected SVG."
    return None


def _success(marker):
    return json.dumps(
        {
            "status": "rendered",
            "marker": marker,
            "instruction": "Place this exact marker on a line by itself in chat or report Markdown. "
            "The diagram is already attached. Do not reproduce SVG or invent a link.",
        }
    )


@tool(
    name="generate_svg",
    description=(
        "Use the SVG specialist for an original labelled diagram, vector illustration, field plan "
        "or schematic. Give a short title and a self-contained drawing brief with accurate labels, "
        "orientation and relationships. Leave complexity='standard' (default, fast) for most diagrams "
        "such as courts, fields, pitch dimensions, boards, schematics and flow layouts. Set "
        "complexity='complex' only for very complex multi-layer scenes, detailed hand grips/anatomy, "
        "or intricate realistic illustrations. Returns a placement marker. Finish this before create_pdf. "
        "Use web search for actual photos."
    ),
    context=True,
)
async def generate_svg(
    tool_context: ToolContext,
    title: str,
    brief: str,
    complexity: str = "standard",
) -> str:
    """Generate a reusable diagram without returning XML to the parent model."""
    state = tool_context.invocation_state
    session = state.get("diagrams")
    if not isinstance(session, DiagramSession):
        return json.dumps({"error": "Diagram generation requires an active Strands run."})
    if (
        not all(isinstance(v, str) and v.strip() for v in (title, brief))
        or len(title) > 120
        or len(brief) > 4000
    ):
        return json.dumps({"error": "Provide a title up to 120 characters and a brief up to 4000."})
    title, brief = scrub_secrets(title.strip()), scrub_secrets(brief.strip())
    key = (title, brief)
    waiter: asyncio.Future | None = None
    owner_future: asyncio.Future | None = None
    async with session.lock:
        if key in session.requests:
            return _success(session.requests[key])
        if key in session.pending:
            waiter = session.pending[key]
        else:
            if session.attempts >= 4:
                return json.dumps({"error": "Diagram limit reached for this run. Continue with text."})
            session.attempts += 1
            owner_future = asyncio.get_running_loop().create_future()
            session.pending[key] = owner_future

    if waiter is not None:
        ok, payload = await waiter
        if ok:
            return payload
        raise payload

    try:
        diagram = await _draw(tool_context, title, brief, complexity)
        if diagram is None:
            result = json.dumps({"error": "Diagram failed validation twice. Continue with text."})
        elif tool_context.cancel_signal.is_set():
            raise asyncio.CancelledError()
        else:
            async with session.lock:
                call_id = "svg_" + uuid4().hex[:12]
                marker = f"[[diagram:{call_id}]]"
                session.requests[key] = marker
                session.drawings[marker] = diagram
                state["ui_tool_calls"].append(
                    {
                        "id": call_id,
                        "type": "function",
                        "function": {
                            "name": "render_svg",
                            "arguments": json.dumps({"title": title, "svg": diagram.svg}, ensure_ascii=False),
                        },
                    }
                )
            result = _success(marker)
    except BaseException as exc:
        async with session.lock:
            session.pending.pop(key, None)
        if not owner_future.done():
            owner_future.set_result((False, exc))
        raise
    else:
        async with session.lock:
            session.pending.pop(key, None)
        if not owner_future.done():
            owner_future.set_result((True, result))
        return result
