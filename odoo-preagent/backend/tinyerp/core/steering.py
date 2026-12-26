"""Same-turn input shared by a run's planner, model requests and specialists.

The active run and its SSE subscribers live on the owning worker's event loop.
Admission, version checks and closing are synchronous on that loop. Only model
requests are preemptible. Tool calls are never cancelled or replayed here.
"""

import asyncio
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager
from typing import TypeVar
from uuid import uuid4

T = TypeVar("T")
STALE_TOOL = "Skipped because the user changed the request. Reconsider the next action."


class Superseded(Exception):
    """A newer user instruction arrived during this inference."""


class RunSteering:
    def __init__(self, publish: Callable[[dict], Awaitable[None]] | None = None):
        self.publish = publish
        self.entries: list[dict] = []
        self.closed = False
        self.delivered: set[int] = set()
        self.targets: dict[str, str] = {}
        self._requests: dict[asyncio.Task, str | None] = {}

    @property
    def version(self):
        return len(self.entries)

    async def close(self):
        if not self.closed:
            self.closed = True
            if self.publish:
                await self.publish({"status": "closed"})

    @asynccontextmanager
    async def specialist(self, name: str):
        # A single specialist type may be running multiple independent tasks.
        key = uuid4().hex
        self.targets[key] = name[:100]
        try:
            if self.publish and not self.closed:
                await self.publish({"status": "targets", "targets": dict(self.targets)})
            yield key
        finally:
            self.targets.pop(key, None)
            if self.publish and not self.closed:
                await self.publish({"status": "targets", "targets": dict(self.targets)})

    def updates(self, since: int, recipient: str | None):
        # The coordinator always sees the complete request for final synthesis.
        return [item for item in self.entries[since:]
                if recipient is None or item["target"] in (None, recipient)]

    def changed(self, version: int, recipient: str | None):
        return self.version != version and bool(self.updates(version, recipient))

    def accept(self, request_id: str, text: str, target: str | None):
        entry = {"request_id": request_id, "text": text, "version": self.version + 1, "target": target}
        self.entries.append(entry)
        for task, recipient in self._requests.items():
            if recipient is not None and target not in (None, recipient):
                continue
            if not task.done() and not task.cancelling():
                task.cancel()
        return entry

    def prompt(self, original: str) -> str:
        return original + "".join("\n\nFollow-up: " + item["text"] for item in self.entries)

    async def acknowledge(self, version: int, agent: str):
        # Receipt and delivery are distinct. Only announce the first consumer
        # of each revision. Every specialist still gets its own full history.
        if version not in self.delivered:
            self.delivered.add(version)
            if self.publish:
                await self.publish({"status": "delivered", "version": version, "agent": agent})

    async def infer(self, version: int, call: Callable[[], Awaitable[T]], recipient=None) -> T:
        if self.changed(version, recipient):
            raise Superseded
        if self.closed:
            return await call()
        task = asyncio.create_task(call())
        self._requests[task] = recipient
        try:
            result = await task
        except asyncio.CancelledError:
            # A parent cancellation (Stop, disconnect policy, deadline) must
            # never turn into a retry, even if a steer raced with it.
            if asyncio.current_task().cancelling() or not self.changed(version, recipient):
                raise
            raise Superseded from None
        finally:
            self._requests.pop(task, None)
        if self.changed(version, recipient):
            raise Superseded
        return result

    async def latest(self, agent: str, call: Callable[[], Awaitable[T]], recipient=None) -> T:
        while True:
            version = self.version
            if version > len(self.delivered):
                for item in self.updates(0, recipient):
                    await self.acknowledge(item["version"], agent)
            try:
                return await self.infer(version, call, recipient)
            except Superseded:
                continue


# Low dispatches workers by run ID. Registration and cleanup follow the
# parent task's lifetime, even for timed-out or cancelled runs.
low_runs: dict[str, RunSteering] = {}


class ModelCursor:
    """One cursor per Low message history. Never consume another worker's input."""

    def __init__(self, run_id: str, agent: str, recipient=None):
        self.control = low_runs.get(run_id)
        self.agent = agent
        self.recipient = recipient
        self.version = 0

    @property
    def stale(self):
        return self.control is not None and self.control.changed(self.version, self.recipient)

    async def generate(self, generate_response, *, messages, **kwargs):
        async def request():
            if self.control:
                for entry in self.control.updates(self.version, self.recipient):
                    messages.append({"role": "user", "content": entry["text"]})
                self.version = self.control.version
            return await generate_response(messages=messages, **kwargs)

        if self.control is None:
            return await request()
        return await self.control.latest(self.agent, request, self.recipient)


def commits_artifact(name: str) -> bool:
    return name in {"create_pdf", "render_a2ui_surface", "erp_propose_po_action"}
