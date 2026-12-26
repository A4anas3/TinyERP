"""Strands execution limits and SDK completion signals."""

import asyncio
from contextlib import asynccontextmanager
from weakref import WeakValueDictionary

from strands.hooks import BeforeInvocationEvent, BeforeMultiAgentInvocationEvent

from tinyerp.core.history import conversation_lock
async def record_tokens_to_db(**_kwargs):
    return None  # Hook: persist per-user/tenant token usage to ERP billing DB


class RunLimits:
    def __init__(self, runtime):
        self.runtime = runtime
        self._limits = WeakValueDictionary()

    def _semaphore(self, key, capacity):
        scoped = (asyncio.get_running_loop(), key)
        return self._limits.setdefault(scoped, asyncio.Semaphore(capacity))

    @asynccontextmanager
    async def slot(self, record):
        cfg = self.runtime
        # Time spent waiting counts towards the deadline. A queued turn does
        # not occupy a user or global slot while its conversation is busy.
        async with asyncio.timeout(cfg.run_timeout_seconds):
            async with conversation_lock(record.tenant_id, record.user_id, record.conversation_id):
                async with self._semaphore(("user", record.user_id), cfg.max_concurrent_runs_per_user):
                    async with self._semaphore("all", cfg.max_concurrent_runs):
                        yield


class RunUsage:
    """The SDK shares a single invocation context with nested tools and summarizers."""

    def __init__(self):
        self.context = None
        self.fallback_tokens = 0

    def _capture(self, event):
        self.context = event.invocation_context

    def watch(self, agent, *, multi=False):
        # Keep the handle on failure or cancellation even if no result is returned.
        hooks = getattr(agent, "hooks", None)
        if hooks is not None:
            hooks.add_callback(
                BeforeMultiAgentInvocationEvent if multi else BeforeInvocationEvent, self._capture
            )

    def observe(self, result):
        self.context = getattr(result, "invocation_context", None) or self.context
        usage = getattr(getattr(result, "metrics", None), "accumulated_usage", None)
        if isinstance(usage, dict):
            self.fallback_tokens = int(usage.get("totalTokens") or 0)

    async def save(self, user_id):
        usage = getattr(self.context, "usage", None) or {}
        total = int(
            usage.get("totalTokens")
            or (int(usage.get("inputTokens") or 0) + int(usage.get("outputTokens") or 0))
            or self.fallback_tokens
        )
        if total > 0:
            await record_tokens_to_db(user_id=user_id, total_tokens=total, feature="tinyerp")
        return total


class CancelledRun(Exception):
    """The SDK acknowledged a cancellation."""


class InterruptedRun(Exception):
    """The SDK returned an interrupt, not a completed answer."""


def check_result(result):
    if result is None:
        raise RuntimeError("Strands returned no invocation result")
    status = getattr(result, "status", None)
    status = getattr(status, "value", status)
    reason = getattr(result, "stop_reason", None)
    if reason == "cancelled" or status == "cancelled":
        raise CancelledRun()
    if status == "interrupted" or reason in ("interrupt", "checkpoint"):
        raise InterruptedRun()
    if status is not None and status != "completed":
        raise RuntimeError("Strands returned an incomplete result")
    if reason is not None and reason not in ("end_turn", "stop_sequence"):
        raise RuntimeError("Strands stopped before completing the response")
    nodes = getattr(result, "results", None)
    if isinstance(nodes, dict):
        for node in nodes.values():
            check_result(node)
            inner = getattr(node, "result", None)
            if inner is not None:
                check_result(inner)
