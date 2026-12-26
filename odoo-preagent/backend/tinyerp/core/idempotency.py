"""Owner-scoped submission IDs. Local fallback assumes one worker."""

import asyncio
import hashlib
import json
import logging
import time
import uuid
from collections import OrderedDict
from typing import Annotated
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
    execution_mode: str | None = None,
):
    """Return (run_id, should_launch). Only the winner of SET NX dispatches the run."""
    prefix = "strands_"
    if not req.submission_id:
        validate()
        return prefix + uuid.uuid4().hex[:12], True

    key = "strands:request:" + _digest(
        [tenant_id, user_id, req.conversation_id or "default", req.submission_id]
    )
    inputs = {
        "prompt": req.prompt,
        "agent": req.target_agent,
        "mode": req.task_mode,
        "images": req.images,
        "execution_mode": execution_mode,
    }
    fingerprint = _digest(inputs)
    cfg = agent_settings.runtime
    ttl = max(cfg.request_dedup_ttl_seconds, int(cfg.run_timeout_seconds) + 30)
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
            logger.debug("Request lookup unavailable (%s)", type(exc).__name__)
            redis = None
        if existing:
            return _match(existing, fingerprint, prefix), False

        validate()
        run_id = prefix + uuid.uuid4().hex[:12]
        value = fingerprint + ":" + run_id
        if redis is not None:
            try:
                claimed = await redis.set(key, value, nx=True, ex=ttl)
            except Exception as exc:
                logger.warning("Request reservation using process cache (%s)", type(exc).__name__)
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
