"""
AWS Strands Execution Engine Orchestrator (`tinyerp_Strands`).
Runs ReAct multi-agent workflows via Strands `Agent` (Agents-as-Tools), `Swarm`,
`GraphBuilder`, or `single` mode, with per-run SSE streaming and RunWorkspace PDFs.
"""

from __future__ import annotations

import asyncio
import inspect
import json
import logging
import threading
import time
import uuid
from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Any, AsyncIterator, Dict, List, Optional

from strands import Agent
from strands.multiagent import GraphBuilder, Swarm
from strands.tools.executors import ConcurrentToolExecutor
from strands.vended_plugins.todos import Todos

from tinyerp.core.steering import RunSteering
from tinyerp.core.user_messages import CAPACITY_NOTICE, MODEL_UNAVAILABLE_NOTICE, TIMEOUT_NOTICE
from tinyerp.core.media import (
    extract_pdf_title,
    scrub_secrets,
)
from tinyerp.core.persistence.service import save_uploaded_images
from tinyerp.core.history import recent_history
from tinyerp.core.storage import private_object_store
from tinyerp.core.skill_loader import load_skill_instructions
from security.jwt_auth import primary_role
from tinyerp.core.auth_context import caller_auth_context, get_caller_claims
from tinyerp.core.web_search import append_search_gallery, search_image_scope
from tinyerp.strands.agents.images import PreparedImages, prepare_images, with_images
from tinyerp.strands.agents.actions import RunActions, result_detail
from tinyerp.strands.agents.execution_hooks import ExecutionHooks
from tinyerp.strands.agents.todos import RunTodos
from tinyerp.strands.agents.run_lifecycle import (
    CancelledRun, InterruptedRun, RunLimits, RunUsage, check_result,
)
from tinyerp.strands.memory.shared_turns import reconcile_turns
from tinyerp.core.disclosure_policy import DISCLOSURE_PRIVACY_POLICY
from tinyerp.core.reply_format import CHAT_REPLY_FORMAT
from tinyerp.core.pdf.gcs_pdf_store import gcs_pdf_store
from tinyerp.core.pdf.pdf_builder import pdf_builder
from tinyerp.strands.diagrams.generator import DiagramSession
from tinyerp.strands.diagrams.pdf import DiagramWorkspace
from tinyerp.core.pdf.weasyprint_builder import weasyprint_builder
from tinyerp.strands.agents.specialists import (
    build_specialist_agent,
    build_specialist_agent_tools,
    extract_agent_result_text,
)
from tinyerp.strands.config.settings import StrandsEngineSettings, get_strands_settings
from tinyerp.strands.memory import (
    StrandsMemoryBundle,
    build_strands_conversation_manager,
    build_strands_long_term_memory_manager,
    build_strands_session_manager,
    compose_system_prompt_with_memory,
    queue_post_run_memories,
    load_soul_and_user_memory,
    resolve_tenant_id,
)
from tinyerp.strands.models.factory import build_strands_litellm_model, is_model_unavailable
from tinyerp.strands.tools.erp_tools import SCHOOL_ROLES
from tinyerp.strands.tools import STRANDS_TOOL_MAP, load_skill_catalog_prompt, resolve_strands_tools

logger = logging.getLogger(__name__)
TERMINAL = {"completed", "failed", "cancelled"}
TERMINAL_EVENTS = {f"run.{status}" for status in TERMINAL}


@dataclass
class StrandsRunRecord:
    run_id: str
    user_id: str
    prompt: str
    mode: str
    conversation_id: str = "default"
    tenant_id: str = "default"
    status: str = "pending"
    final_response: str = ""
    error_message: Optional[str] = None
    tool_calls: List[Dict[str, Any]] = field(default_factory=list)
    steps: List[Dict[str, Any]] = field(default_factory=list)
    pdf_meta: Optional[Dict[str, Any]] = None
    actions: Optional[Dict[str, Any]] = None
    pdf_builder: str = "reportlab"
    pdf_mode: str = "standard"
    memory_meta: Optional[Dict[str, Any]] = None
    events: List[Dict[str, Any]] = field(default_factory=list)
    subscribers: List[asyncio.Queue] = field(default_factory=list)
    created_at: float = field(default_factory=time.time)
    completed_at: Optional[float] = None
    steering: RunSteering = field(default_factory=RunSteering, repr=False)
    cancel_signal: threading.Event = field(default_factory=threading.Event, repr=False)
    task: Optional[asyncio.Task] = field(default=None, repr=False)
    total_tokens: int = 0
    execution_counts: Dict[str, int] = field(default_factory=dict)
    todo_revision: int = 0


_STRANDS_TOOL_LABELS: Dict[str, tuple[str, str]] = {
    "erp_search_people": ("Searching people...", "Searched people"),
    "erp_list_learners": ("Reading learners...", "Read learners"),
    "erp_get_learner": ("Opening learner record...", "Opened learner record"),
    "erp_get_learner_progress": ("Reading training progress...", "Read training progress"),
    "erp_list_packages": ("Reading lesson packages...", "Read lesson packages"),
    "erp_list_enquiries": ("Reading enquiries...", "Read enquiries"),
    "erp_list_licence_cases": ("Reading licence cases...", "Read licence cases"),
    "erp_list_rto_tests": ("Reading RTO tests...", "Read RTO tests"),
    "erp_get_today_queue": ("Reading today's queue...", "Read today's queue"),
    "erp_list_courses": ("Reading courses...", "Read courses"),
    "erp_get_timetable": ("Reading timetable...", "Read timetable"),
    "erp_list_lessons": ("Reading lessons...", "Read lessons"),
    "erp_find_free_slots": ("Finding free slots...", "Checked free slots"),
    "erp_list_instructors": ("Reading instructors...", "Read instructors"),
    "erp_get_fleet_overview": ("Checking fleet...", "Checked fleet"),
    "erp_list_vehicles": ("Reading vehicles...", "Read vehicles"),
    "erp_list_fleet_reminders": ("Checking papers and services...", "Checked papers and services"),
    "erp_list_breakdowns": ("Reading breakdowns...", "Read breakdowns"),
    "erp_list_fines": ("Reading fines...", "Read fines"),
    "erp_list_dues": ("Reading dues...", "Read dues"),
    "erp_list_invoices": ("Reading invoices...", "Read invoices"),
    "erp_list_payments": ("Reading payments...", "Read payments"),
    "erp_get_business_dashboard": ("Reading business totals...", "Read business totals"),
    "erp_get_report": ("Reading report...", "Read report"),
    "erp_my_profile": ("Reading your record...", "Read your record"),
    "erp_my_lessons": ("Reading your lessons...", "Read your lessons"),
    "erp_my_packages": ("Reading your packages...", "Read your packages"),
    "erp_my_free_slots": ("Reading free slots...", "Read free slots"),
    "erp_my_progress": ("Reading your progress...", "Read your progress"),
    "erp_my_classes": ("Reading classes...", "Read classes"),
    "erp_my_mock_tests": ("Reading your mock tests...", "Read your mock tests"),
    "erp_my_account": ("Reading your account...", "Read your account"),
    "erp_my_documents": ("Reading your documents...", "Read your documents"),
    "erp_my_timetable": ("Reading your timetable...", "Read your timetable"),
    "erp_my_notes_to_write": ("Reading notes to write...", "Read notes to write"),
    "erp_my_earnings": ("Reading your earnings...", "Read your earnings"),
    "erp_my_breakdown_reports": ("Reading your breakdown reports...", "Read your breakdown reports"),
    "erp_my_learner_progress": ("Reading learner progress...", "Read learner progress"),
    "erp_my_children": ("Reading your children's records...", "Read your children's records"),
    "erp_child_lessons": ("Reading your child's lessons...", "Read your child's lessons"),
    "erp_child_progress": ("Reading your child's progress...", "Read your child's progress"),
    "erp_child_account": ("Reading your child's account...", "Read your child's account"),
    "erp_list_notifications": ("Reading notifications...", "Read notifications"),
    "search_coaching_knowledge": ("Searching coaching guide...", "Searched coaching guide"),
    "generate_svg": ("Drawing vector diagram...", "Drew vector diagram"),
    "tavily_web_search": ("Searching the web...", "Searched the web"),
    "view_skill": ("Loading skill...", "Loaded skill"),
    "write_workspace_file": ("Writing draft to workspace...", "Saved draft to workspace"),
    "create_pdf": ("Building PDF document...", "Built PDF document"),
    "render_a2ui_surface": ("Rendering interactive view...", "Rendered interactive view"),
}


def _format_strands_tool_label(tool_name: str, status: str) -> str:
    """Returns concise human-readable running/completed step titles for Strands tool calls."""
    clean = str(tool_name or "tool").strip()
    if status in ("failed", "error"):
        return f"Could not finish: {_STRANDS_TOOL_LABELS.get(clean, (clean, clean))[0].rstrip('.')}"
    if clean in _STRANDS_TOOL_LABELS:
        run_lbl, done_lbl = _STRANDS_TOOL_LABELS[clean]
        return run_lbl if status == "running" else done_lbl
    return f"Running {clean}..." if status == "running" else f"Completed {clean}"


class StrandsExecutionEngine:
    """Standalone AWS Strands multi-agent execution engine for TinyERP Copilot."""

    def __init__(self, settings: Optional[StrandsEngineSettings] = None) -> None:
        self._settings = settings or get_strands_settings()
        self._limits = RunLimits(self._settings.runtime)
        self._runs: "OrderedDict[str, StrandsRunRecord]" = OrderedDict()

    @property
    def settings(self) -> StrandsEngineSettings:
        return self._settings

    def _register_run(self, record: StrandsRunRecord) -> None:
        run_id = record.run_id
        record.steering.publish = lambda payload: self._publish_event(run_id, "run.steering", payload)
        record.steering.closed = record.mode not in ("agents_as_tools", "single")
        self._runs[record.run_id] = record
        self._trim_history()

    def _trim_history(self):
        # Never evict a pending/running run or break a connected stream.
        if len(self._runs) > self._settings.runtime.max_run_history:
            for run_id, prior in list(self._runs.items()):
                if prior.status in TERMINAL and not prior.subscribers:
                    self._runs.pop(run_id, None)
                if len(self._runs) <= self._settings.runtime.max_run_history:
                    break

    def _expire(self, run_id, created_at):
        record = self._runs.get(run_id)
        if record and record.created_at == created_at and record.status in TERMINAL:
            self._runs.pop(run_id, None)

    async def _finish(self, record, status, **payload):
        if record.status in TERMINAL:
            return
        if status in ("failed", "cancelled"):
            for step in record.steps:
                if step["status"] == "running":
                    step.update(status=status, title=f"{status.capitalize()} {step['tool_name']}")
                    await self._publish_event(record.run_id, "task.progress", step.copy())
        record.status = status
        record.completed_at = time.time()
        warnings = (record.memory_meta or {}).get("persistence_warnings")
        if warnings:
            payload["persistence_warnings"] = list(warnings)
        await self._publish_event(record.run_id, f"run.{status}", {"status": status, **payload})
        asyncio.get_running_loop().call_later(
            self._settings.runtime.completed_run_ttl_seconds, self._expire, record.run_id, record.created_at
        )

    async def cancel(self, record):
        if record.status in TERMINAL or record.cancel_signal.is_set():
            return
        record.steering.closed = True
        record.cancel_signal.set()
        task = record.task
        if record.status == "pending":
            if task and not task.done() and task is not asyncio.current_task():
                task.cancel()
            record.task = None
            await self._finish(record, "cancelled")
        elif task and not task.done():
            # Let cooperative native tools stop first. Bound the wait for blocking calls.
            def stop_if_running():
                if record.task is task and not task.done():
                    task.cancel()
            asyncio.get_running_loop().call_later(0.5, stop_if_running)
        else:
            await self._finish(record, "cancelled")

    def get_run(self, run_id: str) -> Optional[StrandsRunRecord]:
        return self._runs.get(run_id)

    def list_active_runs(self, user_id: str, tenant_id: str) -> List[Dict[str, Any]]:
        """Lists non-terminal runs owned by the authenticated user and tenant."""
        active = [
            {
                "run_id": rec.run_id,
                "conversation_id": rec.conversation_id,
                "status": rec.status,
                "engine": "high",
                "created_at": rec.created_at,
            }
            for rec in list(self._runs.values())
            if rec.user_id == user_id
            and rec.tenant_id == tenant_id
            and rec.status not in TERMINAL
        ]
        active.sort(key=lambda item: item["created_at"], reverse=True)
        return active

    def init_pending_run(
        self,
        *,
        run_id: str,
        user_id: str,
        prompt: str,
        mode: str,
        conversation_id: str = "default",
    ) -> StrandsRunRecord:
        """Registers a pending run synchronously before background execution starts."""
        record = StrandsRunRecord(
            run_id=run_id,
            user_id=user_id,
            prompt=prompt,
            mode=mode,
            conversation_id=conversation_id,
            status="pending",
        )
        self._register_run(record)
        return record

    async def _publish_event(self, run_id: str, event_type: str, payload: Dict[str, Any]) -> None:
        rec = self._runs.get(run_id)
        if rec is None:
            return
        evt_id = f"{len(rec.events) + 1}"
        event_obj = {
            "id": evt_id,
            "run_id": run_id,
            "event_type": event_type,
            "timestamp": time.time(),
            "payload": payload,
        }
        rec.events.append(event_obj)
        for q in list(rec.subscribers):
            await q.put(event_obj)

    async def stream_events(self, run_id: str, last_event_id: Optional[str] = None) -> AsyncIterator[str]:
        """Yields SSE-formatted chunks with `Last-Event-ID` replay support."""
        rec = self._runs.get(run_id)
        if rec is None:
            return

        start_idx = 0
        if last_event_id and str(last_event_id).isdigit():
            start_idx = max(0, int(last_event_id))

        queue: asyncio.Queue = asyncio.Queue()
        rec.subscribers.append(queue)
        try:
            for existing in rec.events[start_idx:]:
                yield f"id: {existing['id']}\nevent: {existing['event_type']}\ndata: {json.dumps(existing)}\n\n"
                if existing["event_type"] in TERMINAL_EVENTS:
                    return

            if rec.status in TERMINAL and queue.empty():
                return

            while True:
                try:
                    evt = await asyncio.wait_for(queue.get(), timeout=15.0)
                    yield f"id: {evt['id']}\nevent: {evt['event_type']}\ndata: {json.dumps(evt)}\n\n"
                    if evt["event_type"] in TERMINAL_EVENTS:
                        break
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
                    if rec.status in TERMINAL and queue.empty():
                        break
        finally:
            if queue in rec.subscribers:
                rec.subscribers.remove(queue)

    def _build_orchestrator_agent(
        self,
        *,
        mode: str,
        target_agent: Optional[str],
        model_override: Any,
        step_cb: Any,
        session_manager: Any = None,
        memory_manager: Any = None,
        memory_bundle: Optional[StrandsMemoryBundle] = None,
        skill_catalog_prompt: str = "",
    ) -> Agent:
        cfg = self._settings
        model = model_override or build_strands_litellm_model(
            model_id=cfg.orchestrator.model_id or cfg.model.model_id,
            settings=cfg,
        )
        direct_tools = resolve_strands_tools(
            cfg.orchestrator.tools or STRANDS_TOOL_MAP.keys(),
            allow_all=bool(cfg.runtime.allow_all_tools),
        )
        if mode == "agents_as_tools":
            specialist_tools = build_specialist_agent_tools(
                settings=cfg,
                model_override=model_override,
                skill_catalog_prompt=skill_catalog_prompt,
            )
            tools = specialist_tools + direct_tools
        else:
            tools = direct_tools

        if target_agent and target_agent in cfg.specialists:
            spec = cfg.specialists[target_agent]
            return build_specialist_agent(
                target_agent,
                spec,
                settings=cfg,
                model_override=model_override,
                session_manager=session_manager,
                memory_manager=memory_manager,
                memory_bundle=memory_bundle,
                skill_catalog_prompt=skill_catalog_prompt,
            )

        role = primary_role(get_caller_claims())
        system_prompt = cfg.render_prompt(cfg.orchestrator.role_prompts.get(role) or cfg.orchestrator.system_prompt)
        if skill_catalog_prompt:
            system_prompt = f"{system_prompt}\n\n{skill_catalog_prompt}".strip()
        if memory_bundle is not None and cfg.memory.inject_memory_prompt:
            system_prompt = compose_system_prompt_with_memory(system_prompt, memory_bundle)
        system_prompt = f"{system_prompt}\n\n{CHAT_REPLY_FORMAT}\n\n{DISCLOSURE_PRIVACY_POLICY}".strip()

        hooks = ExecutionHooks(track_todos=True)
        agent = Agent(
            plugins=[Todos()],
            agent_id=cfg.orchestrator.agent_id,
            name=cfg.orchestrator.agent_id,
            description=cfg.orchestrator.description or cfg.orchestrator.name,
            model=model,
            tools=tools,
            system_prompt=system_prompt,
            callback_handler=None,
            conversation_manager=build_strands_conversation_manager(
                settings=cfg,
                model_override=model_override,
            ),
            session_manager=session_manager,
            memory_manager=memory_manager,
            tool_executor=ConcurrentToolExecutor(),
            hooks=[hooks],
        )
        hooks.attach_steering(agent)

        # The snapshot includes an older system prompt. Use this turn's profile and skills.
        if session_manager is not None:
            agent.system_prompt = system_prompt
        return agent

    def build_swarm(
        self,
        *,
        model_override: Any = None,
        session_manager: Any = None,
        memory_manager: Any = None,
        memory_bundle: Optional[StrandsMemoryBundle] = None,
        skill_catalog_prompt: str = "",
    ) -> Swarm:
        """Builds a Strands Swarm of Master Orchestrator + YAML specialists."""
        cfg = self._settings
        orch = self._build_orchestrator_agent(
            mode="single",
            target_agent=None,
            model_override=model_override,
            step_cb=None,
            memory_manager=memory_manager,
            memory_bundle=memory_bundle,
            skill_catalog_prompt=skill_catalog_prompt,
        )
        nodes: List[Agent] = [orch]
        for sid, spec in cfg.specialists.items():
            nodes.append(
                build_specialist_agent(
                    sid,
                    spec,
                    settings=cfg,
                    model_override=model_override,
                    skill_catalog_prompt=skill_catalog_prompt,
                    allow_summarizing=False,
                )
            )

        return Swarm(
            nodes=nodes,
            entry_point=orch,
            max_handoffs=int(cfg.runtime.swarm_max_handoffs or 12),
            max_iterations=int(cfg.runtime.swarm_max_iterations or 16),
            execution_timeout=float(cfg.runtime.swarm_execution_timeout_seconds or 300.0),
            node_timeout=float(cfg.runtime.swarm_node_timeout_seconds or 90.0),
            session_manager=session_manager,
            id="tinyerp_strands_swarm",
        )

    def build_research_graph(
        self,
        *,
        model_override: Any = None,
        session_manager: Any = None,
        memory_manager: Any = None,
        memory_bundle: Optional[StrandsMemoryBundle] = None,
        skill_catalog_prompt: str = "",
    ):
        """Builds a parallel-research -> synthesizer Strands Graph."""
        cfg = self._settings
        builder = GraphBuilder()
        synthesizer = self._build_orchestrator_agent(
            mode="single",
            target_agent=None,
            model_override=model_override,
            step_cb=None,
            memory_manager=memory_manager,
            memory_bundle=memory_bundle,
            skill_catalog_prompt=skill_catalog_prompt,
        )
        builder.add_node(synthesizer, "synthesizer")

        entry_nodes = [
            sid for sid in ("finance_analyst", "schedule_planner", "fleet_manager") if sid in cfg.specialists
        ]
        if not entry_nodes:
            builder.set_entry_point("synthesizer")
            if session_manager is not None:
                builder.set_session_manager(session_manager)
            return builder.build()

        for sid in entry_nodes:
            spec = cfg.specialists[sid]
            agent = build_specialist_agent(
                sid,
                spec,
                settings=cfg,
                model_override=model_override,
                skill_catalog_prompt=skill_catalog_prompt,
                allow_summarizing=False,
            )
            builder.add_node(agent, sid)
            builder.add_edge(sid, "synthesizer")

        builder.set_entry_point(entry_nodes[0])
        builder.set_execution_timeout(float(cfg.runtime.graph_execution_timeout_seconds or 300.0))
        builder.set_node_timeout(float(cfg.runtime.graph_node_timeout_seconds or 90.0))
        if session_manager is not None:
            builder.set_session_manager(session_manager)
        return builder.build()

    async def execute_run(
        self,
        *,
        prompt: str,
        user_id: str = "default",
        user_email: Optional[str] = None,
        conversation_id: str = "default",
        run_id: Optional[str] = None,
        mode: Optional[str] = None,
        target_agent: Optional[str] = None,
        task_mode: Optional[str] = None,
        images: Optional[List[Any] | PreparedImages] = None,
        practice_attempt_id: Optional[str] = None,
        notebook_pages: Optional[List[str]] = None,
        caller_claims: Optional[Dict[str, Any]] = None,
        caller_jwt: Optional[str] = None,
        model_override: Any = None,
    ) -> StrandsRunRecord:
        """Executes a full Strands ReAct/multi-agent run with SSE events and optional PDF output."""
        active_run_id = run_id or f"strands_{uuid.uuid4().hex[:12]}"
        effective_mode = (mode or self._settings.runtime.default_mode or "agents_as_tools").strip().lower()
        if effective_mode not in ("agents_as_tools", "swarm", "graph", "single"):
            effective_mode = "agents_as_tools"

        existing = self._runs.get(active_run_id)
        if existing is not None:
            record = existing
            if record.status != "pending" or record.user_id != user_id or (
                record.task is not None and record.task is not asyncio.current_task()
            ):
                raise ValueError("Run already started or unavailable")
            record.mode = effective_mode
        else:
            record = StrandsRunRecord(
                run_id=active_run_id,
                user_id=user_id,
                prompt=prompt,
                mode=effective_mode,
                conversation_id=conversation_id,
                status="pending",
            )
            self._register_run(record)
        record.tenant_id = resolve_tenant_id(caller_claims)
        if practice_attempt_id or effective_mode not in ("agents_as_tools", "single"):
            record.steering.closed = True
        record.task = asyncio.current_task()
        usage = RunUsage()
        status, payload = "completed", {"mode": effective_mode}
        try:
            async with self._limits.slot(record):
                record.status = "running"
                # Tools read the caller only from this context, never from model arguments.
                with search_image_scope(), caller_auth_context(claims=caller_claims, token=caller_jwt):
                    await self._execute_registered(
                        record, user_email, target_agent, task_mode, images, caller_claims, caller_jwt,
                        model_override, usage, practice_attempt_id, notebook_pages,
                    )
        except asyncio.CancelledError:
            record.cancel_signal.set()
            raise
        except CancelledRun:
            record.cancel_signal.set()
        except Exception as exc:
            logger.error("[StrandsEngine] Run %s failed (%s)", active_run_id, type(exc).__name__)
            status = "failed"
            if is_model_unavailable(exc):
                record.error_message = MODEL_UNAVAILABLE_NOTICE
            elif isinstance(exc, TimeoutError):
                record.error_message = TIMEOUT_NOTICE
            elif isinstance(exc, InterruptedRun):
                record.error_message = "This request was interrupted. Please try again."
            else:
                record.error_message = CAPACITY_NOTICE
            payload = {"error": record.error_message}
        finally:
            record.steering.closed = True
            record.task = None
            if record.cancel_signal.is_set():
                status, payload = "cancelled", {}
                record.error_message = None
            try:
                record.total_tokens = await usage.save(user_id)
            finally:
                await self._finish(record, status, **payload)
        return record

    async def _execute_registered(
        self, record, user_email, target_agent, task_mode, images, caller_claims, caller_jwt,
        model_override, usage, practice_attempt_id, notebook_pages,
    ):
        active_run_id, effective_mode = record.run_id, record.mode
        tenant_id, user_id, conversation_id = record.tenant_id, record.user_id, record.conversation_id
        prompt = record.prompt
        await self._publish_event(active_run_id, "run.started", {
            "mode": effective_mode, "engine": "aws_strands", "can_steer": not record.steering.closed,
        })

        async def _record_step(step_id: str, tool_name: str, title: str, status: str, detail: str = "") -> None:
            if tool_name == "todo_write":
                return  # The native hook publishes one evolving checklist.
            now = time.time()
            step_item = {
                "step_id": step_id,
                "kind": "skill" if tool_name == "view_skill" else "tool",
                "tool_name": tool_name,
                "title": title,
                "status": status,
                "timestamp": now,
                "started_at": now,
            }
            if detail:
                step_item["detail"] = detail
            existing_idx = next(
                (idx for idx, item in enumerate(record.steps) if item.get("step_id") == step_id),
                -1,
            )
            if existing_idx != -1:
                step_item["started_at"] = record.steps[existing_idx]["started_at"]
                if status != "running":
                    step_item["duration_ms"] = max(1, round((now - step_item["started_at"]) * 1000))
                record.steps[existing_idx] = step_item
            else:
                record.steps.append(step_item)
            await self._publish_event(active_run_id, "task.progress", step_item.copy())

        async def _pdf_progress(p_title: str, p_status: str, p_stage: str, p_pct: int) -> None:
            # Mirror tinyerp emit_pdf_progress_event on id=`pdf_<run_id>` (for PdfDownloadCard),
            # while keeping step_id distinct (`step_pdf_<run_id>`) so GroupedParts never collides on toolCallId.
            tool_call = {
                "id": f"pdf_{active_run_id}",
                "type": "function",
                "function": {
                    "name": "render_pdf_download",
                    "arguments": json.dumps({
                        "runId": active_run_id,
                        "title": p_title,
                        "status": p_status,
                        "stage": p_stage,
                        "progress": p_pct,
                    }),
                },
            }
            await self._publish_event(active_run_id, "assistant.tool_call", {"tool_call": tool_call})
            await _record_step(
                f"step_pdf_{active_run_id}",
                "create_pdf",
                p_stage or "Building PDF...",
                "completed" if p_status == "ready" else "running",
            )

        def persistence_warning(stage, error):
            logger.warning("[StrandsEngine] Run %s persistence issue (%s, %s)",
                           active_run_id, stage, type(error).__name__)
            if record.memory_meta is not None:
                record.memory_meta.setdefault("persistence_warnings", []).append(stage)

        session_mgr = None
        diagrams = DiagramSession()
        workspace = DiagramWorkspace(
            diagrams=diagrams,
            run_id=active_run_id,
            user_id=user_id,
            reportlab_builder=pdf_builder,
            weasyprint_builder=weasyprint_builder,
            gcs_store=gcs_pdf_store,
            default_title=extract_pdf_title("", {"domain": "ERP"}),
            default_domain="General",
            default_mode="standard",
            scrub_fn=scrub_secrets,
            progress_callback=_pdf_progress,
        )

        try:
            async def _load_skills() -> str:
                if not self._settings.runtime.enable_skill_catalog_prompt or primary_role(caller_claims) not in SCHOOL_ROLES:
                    return ""
                return await load_skill_catalog_prompt()

            memory_bundle, skill_catalog_prompt, shared = await asyncio.gather(
                load_soul_and_user_memory(
                    tenant_id=tenant_id,
                    user_id=user_id,
                    agent_id=target_agent,
                    settings=self._settings,
                ),
                _load_skills(),
                recent_history(tenant_id, user_id, conversation_id, native=True),
            )
            practice_ctx = None
            # Judge notes and transcripts must never be included in native session snapshots.
            session_mgr = None if practice_ctx else build_strands_session_manager(
                tenant_id=tenant_id,
                user_id=user_id,
                conversation_id=conversation_id,
                settings=self._settings,
            )
            strands_mem_mgr = None if practice_ctx else build_strands_long_term_memory_manager(
                tenant_id=tenant_id,
                user_id=user_id,
                preloaded_bundle=memory_bundle,
                settings=self._settings,
            )
            record.memory_meta = {
                "tenant_id": tenant_id,
                "source": memory_bundle.source,
                "soul_loaded": memory_bundle.has_soul,
                "versions": dict(memory_bundle.versions),
                "session_id": getattr(session_mgr, "session_id", None),
                "session_backend": self._settings.memory.session_backend,
                "session_manager": type(session_mgr).__name__ if session_mgr is not None else "disabled",
                "conversation_manager": self._settings.memory.conversation_manager_type,
            }

            if isinstance(images, PreparedImages):
                validated_images, blocks = images
            elif images:
                validated_images, blocks = await asyncio.to_thread(prepare_images, images)
            else:
                validated_images, blocks = [], []
            run_todos = RunTodos(record, self._publish_event, self._settings.runtime.completed_run_ttl_seconds)
            run_actions = RunActions(primary_role(caller_claims))
            invocation_state: Dict[str, Any] = {
                "run_actions": run_actions,
                "run_id": active_run_id,
                "tenant_id": tenant_id,
                "user_id": user_id,
                "user_email": user_email,
                "conversation_id": conversation_id,
                "task_mode": task_mode,
                "caller_claims": caller_claims,
                "caller_jwt": caller_jwt,
                "workspace": workspace,
                "diagrams": diagrams,
                "memory_versions": dict(memory_bundle.versions),
                "viewed_skill_cache": {},
                "selected_skill_versions": {},
                "ui_tool_calls": [],
                "image_blocks": blocks,
                "specialist_slots": asyncio.Semaphore(self._settings.runtime.max_parallel_specialists),
                "cancel_signal": record.cancel_signal,
                "execution_counts": record.execution_counts,
                "run_todos": run_todos,
            }

            if not record.steering.closed:
                invocation_state["steering"] = record.steering

            if effective_mode in ("swarm", "graph") and not target_agent:
                agent_input = with_images(reconcile_turns(None, shared, active_run_id, prompt), blocks)
            final_text = ""
            if effective_mode == "swarm" and not target_agent:
                swarm = self.build_swarm(
                    model_override=model_override,
                    session_manager=session_mgr,
                    memory_manager=strands_mem_mgr,
                    memory_bundle=memory_bundle,
                    skill_catalog_prompt=skill_catalog_prompt,
                )
                usage.watch(swarm, multi=True)
                swarm_res = await swarm.invoke_async(agent_input, invocation_state=invocation_state)
                usage.observe(swarm_res)
                check_result(swarm_res)
                final_text = extract_agent_result_text(swarm_res)
            elif effective_mode == "graph" and not target_agent:
                graph = self.build_research_graph(
                    model_override=model_override,
                    session_manager=session_mgr,
                    memory_manager=strands_mem_mgr,
                    memory_bundle=memory_bundle,
                    skill_catalog_prompt=skill_catalog_prompt,
                )
                usage.watch(graph, multi=True)
                graph_res = await graph.invoke_async(agent_input, invocation_state=invocation_state)
                usage.observe(graph_res)
                check_result(graph_res)
                final_text = extract_agent_result_text(graph_res)
            else:
                agent = self._build_orchestrator_agent(
                    mode=effective_mode,
                    target_agent=target_agent,
                    model_override=model_override,
                    step_cb=_record_step,
                    session_manager=session_mgr,
                    memory_manager=strands_mem_mgr,
                    memory_bundle=memory_bundle,
                    skill_catalog_prompt=skill_catalog_prompt,
                )
                usage.watch(agent)
                agent_input = (
                    practice_ctx["stage_b_prompt"] if practice_ctx
                    else with_images(reconcile_turns(agent, shared, active_run_id, prompt), blocks)
                )
                seen_tools: Dict[str, str] = {}
                skill_ids: Dict[str, str] = {}
                completed_tools: set[str] = set()
                turn_chunks: List[str] = []
                last_result = None
                max_turns = max(1, int(self._settings.runtime.max_iterations or 100))
                stream_kwargs: Dict[str, Any] = {"invocation_state": invocation_state}
                try:
                    sig = inspect.signature(agent.stream_async)
                    if "cancel_signal" in sig.parameters:
                        stream_kwargs["cancel_signal"] = record.cancel_signal
                    if "limits" in sig.parameters or any(
                        p.kind == inspect.Parameter.VAR_KEYWORD for p in sig.parameters.values()
                    ):
                        stream_kwargs["limits"] = {"turns": max_turns}
                except (TypeError, ValueError):
                    pass
                async for event in agent.stream_async(agent_input, **stream_kwargs):
                    if not isinstance(event, dict):
                        continue
                    chunk = event.get("data")
                    if isinstance(chunk, str) and chunk:
                        # Buffer per-turn text until we know whether this turn ends with a tool call
                        turn_chunks.append(chunk)
                    cur_tool = event.get("current_tool_use")
                    if isinstance(cur_tool, dict):
                        tu_id = str(cur_tool.get("toolUseId") or cur_tool.get("name") or "")
                        tu_name = str(cur_tool.get("name") or "")
                        if tu_name and tu_id:
                            turn_chunks.clear()
                            if tu_id not in seen_tools:
                                seen_tools[tu_id] = tu_name
                                await _record_step(
                                    tu_id,
                                    tu_name,
                                    _format_strands_tool_label(tu_name, "running"),
                                    "running",
                                )
                    msg_obj = event.get("message")
                    if isinstance(msg_obj, dict):
                        msg_role = str(msg_obj.get("role") or "").lower()
                        msg_blocks = msg_obj.get("content") if isinstance(msg_obj.get("content"), list) else []
                        if msg_role == "assistant":
                            if any(isinstance(b, dict) and "toolUse" in b for b in msg_blocks):
                                turn_chunks.clear()
                                for b in msg_blocks:
                                    if isinstance(b, dict) and isinstance(b.get("toolUse"), dict):
                                        tu = b["toolUse"]
                                        tu_id = str(tu.get("toolUseId") or tu.get("name") or "")
                                        tu_name = str(tu.get("name") or "")
                                        if tu_name == "view_skill" and isinstance(tu.get("input"), dict):
                                            skill_ids[tu_id] = str(tu["input"].get("skill_id") or "")[:64]
                                        if tu_id and tu_name and tu_id not in seen_tools:
                                            seen_tools[tu_id] = tu_name
                                            await _record_step(
                                                tu_id,
                                                tu_name,
                                                _format_strands_tool_label(tu_name, "running"),
                                                "running",
                                            )
                        elif msg_role == "user":
                            for b in msg_blocks:
                                if isinstance(b, dict) and isinstance(b.get("toolResult"), dict):
                                    tr = b["toolResult"]
                                    tr_id = str(tr.get("toolUseId") or "")
                                    tr_status = str(tr.get("status") or "success").lower()
                                    if tr_id and tr_id not in completed_tools:
                                        completed_tools.add(tr_id)
                                        tr_name = seen_tools.get(tr_id, "tool")
                                        step_status = "failed" if tr_status == "error" else "completed"
                                        title = _format_strands_tool_label(tr_name, step_status)
                                        if step_status == "completed" and skill_ids.get(tr_id):
                                            title = f"{title}: {skill_ids[tr_id]}"
                                        await _record_step(tr_id, tr_name, title, step_status, result_detail(tr))
                                        if tr_name == "generate_svg" and step_status == "completed":
                                            await _record_step(
                                                f"skill_{tr_id}", "view_skill", "Loaded skill: generate-svg", "completed",
                                            )
                    if "result" in event:
                        last_result = event["result"]
                        usage.observe(last_result)

                if record.cancel_signal.is_set():
                    raise CancelledRun()
                check_result(last_result)
                for tool_id, name in seen_tools.items():
                    if tool_id in completed_tools:
                        continue
                    # A saved PDF or emitted UI is independently observable.
                    ready = (name == "generate_svg" and bool(diagrams.drawings)) or (
                        name == "create_pdf" and workspace.pdf_ready
                    ) or (
                        name == "render_a2ui_surface"
                        and any(call["function"]["name"] == name for call in invocation_state["ui_tool_calls"])
                    )
                    step_status = "completed" if ready else "failed"
                    await _record_step(tool_id, name, _format_strands_tool_label(name, step_status), step_status)
                    if not ready:
                        raise RuntimeError("Tool ended without a result")

                final_text = extract_agent_result_text(last_result)
                if not final_text and not record.execution_counts.get("steering_retries"):
                    final_text = "".join(turn_chunks)

            if record.cancel_signal.is_set():
                raise CancelledRun()
            record.steering.closed = True
            prompt = record.steering.prompt(prompt)
            append_search_gallery(invocation_state["ui_tool_calls"])
            final_text = scrub_secrets(final_text).strip()
            if not final_text and not workspace.pdf_ready and not invocation_state["ui_tool_calls"]:
                raise RuntimeError("Strands returned no final answer or artifact")
            if final_text:
                # Stream clean final response after tool execution finishes (matching tinyerp UX without glued tool narration)
                await self._publish_event(active_run_id, "assistant.delta", {"delta": final_text})

            if strands_mem_mgr is not None:
                try:
                    await strands_mem_mgr.flush()
                except Exception as mem_flush_err:
                    persistence_warning("explicit_memory", mem_flush_err)

            if workspace.pdf_ready and workspace.pdf_meta:
                record.pdf_meta = dict(workspace.pdf_meta)
                record.pdf_builder = workspace.effective_builder
                record.pdf_mode = workspace.effective_mode
                if isinstance(workspace.pdf_args, dict):
                    workspace.pdf_args["downloadPath"] = f"/strands/runs/{active_run_id}/pdf"
                render_tc = workspace.to_render_tool_call()
                if render_tc:
                    record.tool_calls.append(render_tc)
                    await self._publish_event(active_run_id, "assistant.tool_call", {"tool_call": render_tc})

            for ui_tc in list(invocation_state.get("ui_tool_calls") or []):
                record.tool_calls.append(ui_tc)
                await self._publish_event(active_run_id, "assistant.tool_call", {"tool_call": ui_tc})

            record.final_response = final_text
            record.actions = run_actions.build(final_text)
            saved_images = await save_uploaded_images(
                object_store_ref=private_object_store, validated_images=validated_images,
                user_id=user_id, conversation_id=conversation_id, run_id=active_run_id,
            )
            if record.cancel_signal.is_set():
                raise CancelledRun()

            # Sync completed Strands turn + PDF artifacts into shared MongoDB/Redis session history
            # so sidebar history & High <-> Low engine switches stay seamless.
            try:
                from tinyerp.core.persistence.service import persist_conversation_and_artifacts
                from tinyerp.core.context_cache import conversation_context_cache

                saved = await persist_conversation_and_artifacts(
                    context_cache_ref=conversation_context_cache,
                    streaming_gateway_ref=None,
                    tenant_id=tenant_id,
                    user_id=user_id,
                    conversation_id=conversation_id,
                    run_id=active_run_id,
                    prompt=prompt,
                    final_text=workspace.final_markdown or final_text,
                    display_text=final_text,
                    synth_tool_calls=list(record.tool_calls),
                    follow_up_suggestions=[],
                    saved_input_images=saved_images,
                    pdf_ready=bool(workspace.pdf_ready),
                    pdf_builder_used=workspace.effective_builder,
                    pdf_mode_used=workspace.effective_mode,
                    workspace=workspace,
                    run_url_prefix="/strands/runs",
                    extra_metadata={
                        "engine": "aws_strands",
                        "mode": effective_mode,
                        "agent_steps": run_todos.history_steps(),
                    },
                )
                if saved is False:
                    persistence_warning("history", RuntimeError())
            except Exception as hist_err:
                persistence_warning("history", hist_err)

            try:
                extraction = await queue_post_run_memories(
                    tenant_id=tenant_id, user_id=user_id, conversation_id=conversation_id,
                    run_id=active_run_id, prompt=prompt, settings=self._settings,
                    saved_facts=memory_bundle.saved_facts,
                )
            except Exception as exc:
                persistence_warning("memory_queue", exc)
                extraction = {"status": "unavailable"}
            if record.memory_meta is not None:
                record.memory_meta["post_run_extraction"] = extraction

            await self._publish_event(
                active_run_id,
                "assistant.message",
                {
                    "content": final_text,
                    "steering": record.steering.entries,
                    "tool_calls": record.tool_calls,
                    "actions": record.actions,
                    "input_images": [
                        {k: v for k, v in item.items() if k in (
                            "image_id", "filename", "mime_type", "width", "height", "size_bytes", "url"
                        )} for item in saved_images
                    ],
                },
            )
        finally:
            try:
                store = getattr(session_mgr, "snapshot_store", None)
                if store is not None and not await store.flush_background_writes():
                    persistence_warning("session_snapshot", RuntimeError())
            except Exception as exc:
                persistence_warning("session_snapshot", exc)
            finally:
                workspace.cleanup()


strands_engine = StrandsExecutionEngine()
