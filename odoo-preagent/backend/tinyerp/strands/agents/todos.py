"""Publish snapshots of the master's native Strands Todos, scoped to one run."""

import asyncio
import hashlib
import json
import logging

from redis.exceptions import RedisError

from tinyerp.core.media import scrub_secrets
from tinyerp.core.database.redis import get_redis_client

logger = logging.getLogger(__name__)
CACHE_TIMEOUT = 0.25


def valid_plan(items):
    if not isinstance(items, list) or len(items) > 24:
        return False
    for item in items:
        if not isinstance(item, dict) or item.get("status") not in ("pending", "in_progress", "completed"):
            return False
        for key in ("content", "activeForm"):
            label = item.get(key)
            if not isinstance(label, str) or not label.strip() or len(label) > 180:
                return False
    return sum(item["status"] == "in_progress" for item in items) <= 1


def cache_key(record):
    scope = [record.tenant_id, record.user_id, record.conversation_id, record.run_id]
    digest = hashlib.sha256(json.dumps(scope).encode()).hexdigest()
    return f"tinyerp:strands:todos:{digest}"


class RunTodos:
    def __init__(self, record, publish, ttl):
        self.record = record
        self.publish = publish
        self.ttl = ttl
        self.lock = asyncio.Lock()
        self.latest = None

    def history_steps(self):
        steps = list(self.record.steps)
        if self.latest and self.latest["todos"]:
            steps.append(self.latest)
        return steps

    async def update(self, agent):
        # ConcurrentToolExecutor may finish two writes together. Read current
        # native state inside the lock so an old result cannot overwrite it.
        async with self.lock:
            items = agent.state.get("todos") or []
            if self.record.cancel_signal.is_set() or not valid_plan(items):
                return
            public = [
                {
                    "content": scrub_secrets(item["content"].strip()),
                    "activeForm": scrub_secrets(item["activeForm"].strip()),
                    "status": item["status"],
                }
                for item in items
            ]
            previous = self.latest
            if previous:
                last = previous["todos"]
                # Native clear removes reminders. Preserve explicitly completed
                # work in the transcript without inferring completion on clear.
                if public == last or (not public and all(t["status"] == "completed" for t in last)):
                    return
            elif not public:
                return
            snapshot = {
                "step_id": f"todos_{self.record.run_id}",
                "kind": "todos",
                "todos": public,
                "revision": self.record.todo_revision + 1,
            }
            try:
                await asyncio.wait_for(
                    get_redis_client().set(cache_key(self.record), json.dumps(snapshot), ex=self.ttl),
                    timeout=CACHE_TIMEOUT,
                )
            except (RedisError, OSError, RuntimeError) as exc:
                logger.warning("Todo cache write unavailable (%s)", type(exc).__name__)
            self.latest = snapshot
            self.record.todo_revision = snapshot["revision"]
            await self.publish(self.record.run_id, "task.progress", snapshot)


async def run_steps(record):
    """Owner-authorized reconnect. Fall back to SSE if Redis expired or missed a write."""
    if not record.todo_revision:
        return record.steps
    try:
        raw = await asyncio.wait_for(get_redis_client().get(cache_key(record)), timeout=CACHE_TIMEOUT)
        cached = json.loads(raw) if raw else None
    except (RedisError, OSError, RuntimeError, ValueError, TypeError) as exc:
        logger.warning("Todo cache read unavailable (%s)", type(exc).__name__)
        cached = None
    if (isinstance(cached, dict) and cached.get("kind") == "todos"
            and cached.get("revision") == record.todo_revision
            and cached.get("step_id") == f"todos_{record.run_id}"
            and valid_plan(cached.get("todos"))):
        return [*record.steps, cached]
    for event in reversed(record.events):
        if event["event_type"] == "task.progress" and event["payload"].get("kind") == "todos":
            return [*record.steps, event["payload"]]
    return record.steps
