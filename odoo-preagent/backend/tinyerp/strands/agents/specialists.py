"""TinyERP Strands Specialist Agent Factory & Agents-as-Tools Wrappers."""

from __future__ import annotations

import asyncio
import inspect
from contextlib import nullcontext
from typing import Any, Callable, Dict, List, Optional

from strands import Agent, ToolContext, tool
from strands.tools.executors import ConcurrentToolExecutor

from tinyerp.core.disclosure_policy import DISCLOSURE_PRIVACY_POLICY
from tinyerp.strands.agents.execution_hooks import ExecutionHooks
from tinyerp.strands.agents.images import with_images
from tinyerp.strands.agents.run_lifecycle import check_result
from tinyerp.strands.config.settings import StrandsEngineSettings, StrandsSpecialistConfig, get_strands_settings
from tinyerp.strands.memory import (
    StrandsMemoryBundle,
    build_strands_conversation_manager,
    compose_system_prompt_with_memory,
)
from tinyerp.strands.models.factory import build_strands_litellm_model
from tinyerp.strands.tools import resolve_strands_tools


def extract_agent_result_text(result: Any) -> str:
    """Safely extracts plain text from a Strands AgentResult / SwarmResult / GraphResult."""
    if result is None:
        return ""
    if isinstance(result, str):
        return result.strip()
    if hasattr(result, "results") and isinstance(getattr(result, "results"), dict):
        texts = [extract_agent_result_text(node.result) for node in result.results.values() if hasattr(node, "result")]
        return "\n\n".join(t for t in texts if t).strip()
    msg = getattr(result, "message", None)
    if isinstance(msg, dict):
        parts = [str(b.get("text", "")) for b in (msg.get("content") or []) if isinstance(b, dict) and b.get("text")]
        if parts:
            return "\n".join(parts).strip()
    return str(result).strip()


def build_specialist_agent(
    specialist_id: str,
    spec: StrandsSpecialistConfig,
    *,
    settings: Optional[StrandsEngineSettings] = None,
    model_override: Any = None,
    session_manager: Any = None,
    memory_manager: Any = None,
    memory_bundle: Optional[StrandsMemoryBundle] = None,
    skill_catalog_prompt: str = "",
    allow_summarizing: bool = True,
) -> Agent:
    """Builds one ERP department specialist Agent from YAML configuration."""
    cfg = settings or get_strands_settings()
    model = model_override or build_strands_litellm_model(
        model_id=spec.model_id or cfg.model.model_id,
        settings=cfg,
    )
    tools = resolve_strands_tools(spec.tools, allow_all=False)
    system_prompt = cfg.render_prompt(spec.system_prompt)
    if skill_catalog_prompt:
        system_prompt = f"{system_prompt}\n\n{skill_catalog_prompt}".strip()
    if memory_bundle is not None and cfg.memory.inject_memory_prompt:
        system_prompt = compose_system_prompt_with_memory(system_prompt, memory_bundle)
    system_prompt = f"{system_prompt}\n\n{DISCLOSURE_PRIVACY_POLICY}".strip()
    hooks = ExecutionHooks()
    agent = Agent(
        agent_id=specialist_id,
        name=specialist_id,
        description=spec.description or spec.name,
        model=model,
        tools=tools,
        system_prompt=system_prompt,
        callback_handler=None,
        conversation_manager=build_strands_conversation_manager(
            settings=cfg,
            model_override=model_override,
            allow_summarizing=allow_summarizing,
        ),
        session_manager=session_manager,
        memory_manager=memory_manager,
        tool_executor=ConcurrentToolExecutor(),
        hooks=[hooks],
    )
    hooks.attach_steering(agent)
    if session_manager is not None:
        agent.system_prompt = system_prompt
    return agent


def build_specialist_agent_tools(
    *,
    settings: Optional[StrandsEngineSettings] = None,
    model_override: Any = None,
    memory_bundle: Optional[StrandsMemoryBundle] = None,
    skill_catalog_prompt: str = "",
    on_step: Optional[Callable[[str, str, str], Any]] = None,
) -> List[Any]:
    """Wraps each configured ERP specialist as a callable Strands @tool."""
    cfg = settings or get_strands_settings()
    wrapped: List[Any] = []

    for specialist_id, spec in cfg.specialists.items():
        def _make_tool(sid: str, sp: StrandsSpecialistConfig):
            @tool(name=sp.tool_name, description=sp.description or sp.name, context=True)
            async def _run_specialist(task: str, tool_context: ToolContext) -> str:
                state = getattr(tool_context, "invocation_state", None) or {}
                slots = state.get("specialist_slots")
                sem = slots if isinstance(slots, asyncio.Semaphore) else nullcontext()
                if on_step:
                    maybe = on_step(sp.tool_name, f"Consulting {sp.name}...", "running")
                    if inspect.isawaitable(maybe):
                        await maybe
                async with sem:
                    agent = build_specialist_agent(
                        sid,
                        sp,
                        settings=cfg,
                        model_override=model_override,
                        memory_bundle=memory_bundle,
                        skill_catalog_prompt=skill_catalog_prompt,
                        allow_summarizing=False,
                    )
                    payload = with_images(task, state.get("image_blocks") or [])
                    res = await agent.invoke_async(payload, invocation_state=state)
                    check_result(res)
                    text = extract_agent_result_text(res)
                if on_step:
                    maybe = on_step(sp.tool_name, f"Completed {sp.name}", "completed")
                    if inspect.isawaitable(maybe):
                        await maybe
                return text

            return _run_specialist

        wrapped.append(_make_tool(specialist_id, spec))
    return wrapped
