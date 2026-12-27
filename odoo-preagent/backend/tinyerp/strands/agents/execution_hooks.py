"""Native Strands lifecycle monitoring for the master and specialist agents."""

import asyncio
import json

from strands.hooks import (
    AfterInvocationEvent,
    AfterModelCallEvent,
    AfterToolCallEvent,
    BeforeInvocationEvent,
    BeforeModelCallEvent,
    BeforeToolCallEvent,
    HookProvider,
    HookRegistry,
)
from strands.middleware import InvokeModelStage

from tinyerp.core.steering import STALE_TOOL, Superseded, commits_artifact
from tinyerp.strands.agents.todos import valid_plan


def _report_tool_error(event: AfterToolCallEvent):
    """Expose explicit error payloads from existing JSON tools to the SDK's next turn."""
    result = event.result
    if not isinstance(result, dict) or result.get("status") == "error":
        return
    for block in result.get("content") or []:
        if not isinstance(block, dict):
            continue
        payload = block.get("json")
        text = block.get("text")
        if payload is None and isinstance(text, str) and text.lstrip().startswith("{"):
            try:
                payload = json.loads(text)
            except (ValueError, RecursionError):
                continue
        if isinstance(payload, dict) and (
            payload.get("status") in ("error", "failed", "registry_not_initialized")
            or (payload.get("error") and not payload.get("status"))
        ):
            event.result = {**result, "status": "error"}
            return


def _count(event, name):
    # Only counters cross the API boundary. Never retain tool arguments, model
    # responses, invocation state, exception text or credentials in telemetry.
    counts = event.invocation_state.get("execution_counts")
    if isinstance(counts, dict):
        counts[name] = counts.get(name, 0) + 1


class ExecutionHooks(HookProvider):
    def __init__(self, track_todos=False):
        self.track_todos = track_todos
        self.todo_run_id = None
        # Each constructed agent owns a separate hook and message history.
        self.version = 0
        self.recipient = None

    def attach_steering(self, agent):
        agent.add_middleware(InvokeModelStage, self.stream_model)

    async def stream_model(self, context, next_fn):
        control = context.invocation_state.get("steering")
        if not control or control.closed:
            async for event in next_fn(context):
                yield event
            return

        # Isolate just the provider stream. Cancelling agent.stream_async()
        # would also tear down its tools, conversation and invocation budget.
        events = asyncio.Queue(maxsize=32)
        ready = asyncio.Event()

        async def pump():
            async for event in next_fn(context):
                # Only committed messages should start tool progress. A
                # preempted partial tool name has no corresponding result.
                if "current_tool_use" not in event:
                    await events.put(event)
                    ready.set()

        task = asyncio.create_task(control.infer(self.version, pump, self.recipient))
        task.add_done_callback(lambda _: ready.set())
        try:
            while True:
                await ready.wait()
                ready.clear()
                while not events.empty():
                    yield events.get_nowait()
                if task.done():
                    break
            await task
        finally:
            if not task.done():
                task.cancel()
            await asyncio.gather(task, return_exceptions=True)

    def register_hooks(self, registry: HookRegistry, **kwargs):
        registry.add_callback(BeforeInvocationEvent, self.before_invocation)
        registry.add_callback(AfterInvocationEvent, self.after_invocation)
        registry.add_callback(BeforeModelCallEvent, self.before_model)
        registry.add_callback(AfterModelCallEvent, self.after_model)
        registry.add_callback(BeforeToolCallEvent, self.before_tool)
        registry.add_callback(AfterToolCallEvent, self.after_tool)

    def before_invocation(self, event):
        run_id = event.invocation_state.get("run_id")
        if self.track_todos and run_id and run_id != self.todo_run_id:
            # Conversation snapshots may contain a previous run's unfinished list.
            event.agent.state.delete("todos")
            self.todo_run_id = run_id
        _count(event, "invocations")

    def after_invocation(self, event):
        _count(event, "invocations_ended")
        if event.result is None:
            _count(event, "invocations_without_result")

    async def before_model(self, event):
        _count(event, "model_calls")
        self.recipient = event.invocation_state.get("steering_recipient")
        control = event.invocation_state.get("steering")
        if control and self.version < control.version:
            updates = control.updates(self.version, self.recipient)
            self.version = control.version
            for entry in updates:
                event.agent.messages.append({"role": "user", "content": [{"text": entry["text"]}]})
                await control.acknowledge(entry["version"], event.invocation_state.get("specialist_id", "orchestrator"))

    def after_model(self, event):
        control = event.invocation_state.get("steering")
        if control:
            if isinstance(event.exception, Superseded) or control.changed(self.version, self.recipient):
                event.retry = True
                _count(event, "steering_retries")
                return
            if (not event.invocation_state.get("specialist_id") and event.stop_response
                    and event.stop_response.stop_reason in ("end_turn", "stop_sequence")):
                control.closed = True
        _count(event, "model_errors" if event.exception else "model_responses")

    async def before_tool(self, event):
        _count(event, "tool_calls")
        control = event.invocation_state.get("steering")
        if control and control.changed(self.version, self.recipient):
            event.cancel_tool = STALE_TOOL
        elif self.track_todos and event.tool_use["name"] == "todo_write":
            args = event.tool_use.get("input")
            if not isinstance(args, dict) or not valid_plan(args.get("todos")):
                event.cancel_tool = "Use up to 24 short tasks with content, activeForm and at most one in_progress."
        elif control and (event.tool_use["name"] == "generate_svg" or commits_artifact(event.tool_use["name"])):
            await control.close()

    async def after_tool(self, event):
        _report_tool_error(event)
        result = event.result
        failed = event.exception or not isinstance(result, dict) or result.get("status") == "error"
        _count(event, "tool_errors" if failed else "tool_results")
        actions = event.invocation_state.get("run_actions")
        if actions and not failed:
            actions.add(event.tool_use["name"], event.tool_use.get("input"), result)
        if self.track_todos and not failed and event.tool_use["name"] == "todo_write":
            progress = event.invocation_state.get("run_todos")
            if progress:
                await progress.update(event.agent)
