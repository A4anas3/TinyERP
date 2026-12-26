"""Owner-scoped submission IDs for both engines. Local fallback assumes one worker."""

import asyncio
import hashlib
import json
import logging
import time
import uuid
from collections import OrderedDict
from typing import Annotated, Literal
from weakref import WeakValueDictionary

from fastapi import HTTPException
from pydantic import Field

from tinyerp.core.runtime_settings import agent_settings

logger = logging.getLogger(__name__)
_locks = WeakValueDictionary()
_recent = OrderedDict()
_MAX_LOCAL = 4096
SubmissionId = Annotated[str, Field(min_length=1, max_length=128, pattern=r"^[a-zA-Z0-9_.:-]+$")]


def _digest(data):
    return hashlib.sha256(json.dumps(data, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def _match(value, fingerprint, prefix):
    if isinstance(value, bytes):
        value = value.decode("ascii")
    saved, _, run_id = value.partition(":")
    if saved != fingerprint or not run_id.startswith(prefix):
        raise HTTPException(status_code=409, detail="This request ID was already used for different input.")
    return run_id


def _cached(key):
    now = time.monotonic()
    while _recent and next(iter(_recent.values()))[0] <= now:
        _recent.popitem(last=False)
    expires, value = _recent.get(key, (0, None))
    return value if expires > now else None


async def reserve_submission(
    req,
    tenant_id,
    user_id,
    validate,
    redis_factory,
    *,
    engine: Literal["low", "high"] = "low",
    execution_mode: str | None = None,
):
    """Return (run_id, should_launch). Only the winner of SET NX dispatches the run."""
    prefix = "strands_" if engine == "high" else "run_"
    if not req.request_id:
        await validate(user_id)
        return prefix + uuid.uuid4().hex[:12], True

    key = f"{engine}:request:" + _digest(
        [tenant_id, user_id, req.conversation_id or "default", req.request_id]
    )
    inputs = {
        "prompt": req.prompt,
        "agent": req.target_agent,
        "mode": req.task_mode,
        "images": req.images if req.images is not None else req.photos,
    }
    if engine == "high":
        inputs["execution_mode"] = execution_mode
    else:
        inputs["direct"] = req.force_direct  # Preserve fingerprints for existing Low reservations.
    fingerprint = _digest(inputs)
    cfg = agent_settings.runtime
    timeout = cfg.run_timeout_seconds
    if engine != "high":
        timeout = max(timeout, cfg.document_timeout_seconds)
    ttl = max(cfg.request_dedup_ttl_seconds, int(timeout) + 30)
    async with _locks.setdefault((asyncio.get_running_loop(), key), asyncio.Lock()):
        existing = _cached(key)
        if existing:
            return _match(existing, fingerprint, prefix), False
        redis = None
        try:
            redis = redis_factory()
            if redis is not None:
                existing = await redis.get(key)
        except Exception as exc:
            logger.warning("%s request lookup unavailable (%s)", engine, type(exc).__name__)
        if existing:
            return _match(existing, fingerprint, prefix), False

        await validate(user_id)
        run_id = prefix + uuid.uuid4().hex[:12]
        value = fingerprint + ":" + run_id
        if redis is not None:
            try:
                claimed = await redis.set(key, value, nx=True, ex=ttl)
            except Exception as exc:
                logger.warning("%s request reservation using process cache (%s)", engine, type(exc).__name__)
            else:
                if not claimed:
                    # Redis confirmed a different writer won. A failed lookup must never launch another run.
                    try:
                        existing = await redis.get(key)
                    except Exception as exc:
                        raise HTTPException(
                            status_code=503, detail="Please retry with the same request ID."
                        ) from exc
                    if not existing:
                        raise HTTPException(status_code=503, detail="Please retry with the same request ID.")
                    return _match(existing, fingerprint, prefix), False
        _recent[key] = (time.monotonic() + ttl, value)
        while len(_recent) > _MAX_LOCAL:
            _recent.popitem(last=False)
        return run_id, True
