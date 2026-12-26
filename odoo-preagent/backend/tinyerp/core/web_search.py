"""Shared web search for Low and High. Keep provider images out of model messages."""

import asyncio
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass, field
import json
import re
from urllib.parse import urlsplit
import uuid

MAX_GALLERY_IMAGES = 6


@dataclass
class _SearchState:
    images: dict[str, dict] = field(default_factory=dict)
    rows: list[dict] = field(default_factory=list)
    searches: dict[tuple, asyncio.Task] = field(default_factory=dict)


_gallery: ContextVar[_SearchState | None] = ContextVar("chat_search_images", default=None)


@contextmanager
def search_image_scope():
    """One ordered gallery shared with this run's child tasks only."""
    token = _gallery.set(_SearchState())
    try:
        yield
    finally:
        _gallery.reset(token)


def _public_url(value):
    if not isinstance(value, str) or len(value) > 2048 or re.search(r"[\s\\\x00-\x1f]", value):
        return None
    try:
        parts = urlsplit(value)
        host = (parts.hostname or "").rstrip(".")
        if parts.scheme != "https" or parts.username is not None or parts.port not in (443, None):
            return None
        if "." not in host or host.endswith((".local", ".internal", ".localhost", ".home", ".lan")):
            return None
        if not re.fullmatch(r"[a-z0-9.-]+\.[a-z]{2,63}", host):
            return None
        if re.search(r"(?:^|&)(?:token|api[_-]?key|access_token|signature|x-amz-signature|x-goog-signature)=", parts.query, re.I):
            return None
        return parts._replace(fragment="").geturl()
    except ValueError:
        return None


def _collect_images(items, limit):
    state = _gallery.get()
    images = state.images if state else {}
    max_count = min(MAX_GALLERY_IMAGES, len(images) + limit)
    for item in items:
        if len(images) >= max_count:
            break
        if isinstance(item, str):
            item = {"url": item}
        if not isinstance(item, dict):
            continue
        src = _public_url(item.get("url"))
        if not src or src in images:
            continue
        description = item.get("description")
        caption = " ".join(description.split())[:240] if isinstance(description, str) else ""
        source = _public_url(item.get("source_url"))
        images[src] = {"src": src, "alt": caption or "Web search image"}
        if caption:
            images[src]["caption"] = caption
        if source:
            images[src]["source"] = source
    return len(images)


def append_search_gallery(tool_calls):
    """Use the same persisted function call shape for SSE, replay and history."""
    state = _gallery.get()
    if not state or not (state.images or state.rows):
        return
    tool_calls.append({
        "id": f"gallery_{uuid.uuid4().hex[:12]}",
        "type": "function",
        "function": {
            "name": "show_image_results",
            "arguments": json.dumps({
                "images": list(state.images.values()),
                **({"rows": state.rows} if state.rows else {}),
            }, ensure_ascii=False),
        },
    })


async def execute_web_search(args):
    if isinstance(args, str):
        try:
            args = json.loads(args)
        except ValueError:
            args = None
    if not isinstance(args, dict):
        return {"error": "Invalid search arguments.", "results": []}
    topics = args.get("illustrations")
    if topics and args.get("include_images") is True and _gallery.get():
        return await _illustrate(topics, _gallery.get())
    queries = []
    batch = args.get("queries")
    for value in [args.get("query"), *(batch if isinstance(batch, list) else [])]:
        query = value.strip() if isinstance(value, str) else ""
        if query and query not in queries:
            queries.append(query)
        if len(queries) == 5:
            break
    if not queries:
        return {"error": "Provide 'query' or 'queries' for tavily_web_search.", "results": []}
    try:
        limit = max(1, min(int(args.get("max_results") or 5), 10))
    except (TypeError, ValueError, OverflowError):
        limit = 5

    include_images = args.get("include_images") is True
    state = _gallery.get()
    if not state or not include_images:
        return await _search(queries, limit, include_images)

    # Concurrent specialists can ask for the same pictures. Share only within this run.
    key = (tuple(q.casefold() for q in queries), limit)
    if key not in state.searches:
        state.searches[key] = asyncio.create_task(_search(queries, limit, True))
    return await state.searches[key]


async def _topic_search(query):
    # Each concurrent query gets its own image pool, even when a neighbour fails.
    with search_image_scope():
        result = await _search([query], 3, True)
        return result["results"], list(_gallery.get().images.values())


async def _illustrate(topics, state):
    if not isinstance(topics, list):
        return {"error": "Expected an illustrations list.", "results": []}
    results, queries = [], []
    for topic in topics[:5]:
        if not isinstance(topic, dict) or len(state.rows) >= 5:
            continue
        fields = [topic.get(k) for k in ("query", "title", "explanation")]
        if not all(isinstance(v, str) and v.strip() for v in fields):
            continue
        query, title, explanation = (v.strip() for v in fields)
        key = ("illustration", query.casefold())
        if key in state.searches:
            continue
        state.searches[key] = asyncio.create_task(_topic_search(query))
        queries.append(query)
        state.rows.append({"title": title[:100], "explanation": explanation[:600]})
    if queries:
        rows = state.rows[-len(queries):]
        batches = await asyncio.gather(*(state.searches[("illustration", q.casefold())] for q in queries))
        used = {row.get("src") for row in state.rows}
        for row, (hits, images) in zip(rows, batches):
            results.extend(hits)
            for image in images:
                if image["src"] not in used:
                    row.update(image)
                    used.add(image["src"])
                    break
    return {"queries": queries, "results": results, "total_results": len(results),
            "illustrated_titles": [row["title"] for row in state.rows],
            "gallery_image_count": sum("src" in row for row in state.rows)}


async def _search(queries, limit, include_images):
    from lecturette_prep.tools import atavily_search_batch

    options = {"images": []} if include_images else {}
    results = await atavily_search_batch(queries, max_results=limit, **options)
    output = {"queries": queries, "total_results": len(results), "results": results}
    if options:
        output["gallery_image_count"] = _collect_images(options["images"], limit)
    return output
