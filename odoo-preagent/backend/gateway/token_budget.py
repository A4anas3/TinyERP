"""Optional, request-scoped accounting for explicit gateway attempts.

A parent and its asyncio children share a ledger. Other callers have no budget
unless they opt in. Reservations change synchronously on the run's event loop.
"""

import asyncio
import json
from contextvars import ContextVar
from dataclasses import dataclass, field
from typing import Optional


class TokenBudgetExceeded(RuntimeError):
    pass


def _count(usage, *names):
    for name in names:
        value = usage.get(name) if isinstance(usage, dict) else getattr(usage, name, None)
        if isinstance(value, (int, float)) and value >= 0:
            return int(value)
    return 0


def estimate_tokens(messages, tools=None):
    """Estimate before dispatch without loading a tokenizer or counting base64 bytes."""
    units = 0
    for msg in messages:
        content = msg.get("content")
        if isinstance(content, list):
            text = []
            for block in content:
                if isinstance(block, dict) and block.get("type") in ("image_url", "image"):
                    units += 1600
                else:
                    text.append(block)
            msg = {**msg, "content": text}
        units += 4 + len(json.dumps(msg, ensure_ascii=False).encode()) // 3
    if tools:
        units += len(json.dumps(tools, ensure_ascii=False).encode()) // 3
    return max(1, units)


@dataclass
class TokenBudget:
    limit: int
    final_reserve: int
    used: int = 0
    reserved: int = 0
    reported: int = 0
    limited: bool = False
    _changed: asyncio.Event = field(default_factory=asyncio.Event)

    async def reserve(self, prompt, requested, *, final=False):
        protected = 0 if final else min(self.final_reserve, self.limit // 2)
        while True:
            available = self.limit - protected - self.used - self.reserved - prompt
            if available >= min(requested, 64):
                output = min(requested, available)
                self.reserved += prompt + output
                return output
            # A parallel call may release its unused output reservation.
            if self.reserved and available + self.reserved >= min(requested, 64):
                await self._changed.wait()
                continue
            self.limited = True
            raise TokenBudgetExceeded("The run reached its token budget.")

    def settle(self, prompt, output, usage):
        self.reserved -= prompt + output
        tokens = max(
            _count(usage, "total_tokens", "totalTokens", "totalTokenCount"),
            _count(usage, "input_tokens", "prompt_tokens", "promptTokenCount")
            + _count(usage, "output_tokens", "completion_tokens", "candidatesTokenCount"),
        )
        self.reported += tokens
        # A failed or unmetered attempt must not allow unlimited retries.
        self.used += tokens or prompt + output
        self._changed.set()
        self._changed = asyncio.Event()


current_budget: ContextVar[Optional[TokenBudget]] = ContextVar("generation_budget", default=None)


async def completion_attempt(send, params, *, final=False):
    budget = current_budget.get()
    if budget is None:
        return await send(**params)
    prompt = estimate_tokens(params["messages"], params.get("tools"))
    allowed = await budget.reserve(prompt, params["max_tokens"], final=final)
    result = None
    try:
        result = await send(**{**params, "max_tokens": allowed})
        choices = getattr(result, "choices", None)
        if (
            allowed < params["max_tokens"]
            and choices
            and getattr(choices[0], "finish_reason", None) == "length"
        ):
            budget.limited = True
        return result
    finally:
        budget.settle(prompt, allowed, getattr(result, "usage", None))


async def decision_attempt(client, endpoint, headers, payload):
    budget = current_budget.get()
    if budget is not None:
        prompt = estimate_tokens([{"content": payload["state"]}], payload["questions"])
        prompt += 1600 * len(payload.get("images") or [])
        await budget.reserve(prompt, 0)
    data = {}
    try:
        response = await client.post(endpoint, json=payload, headers=headers)
        response.raise_for_status()
        data = response.json()
        return data
    finally:
        if budget is not None:
            budget.settle(prompt, 0, data.get("usage") if isinstance(data, dict) else None)
