"""Reconcile shared chat turns with an SDK-restored agent before invocation."""

_CURSOR = "tinyerp_last_shared_run"


def _missing_turns(agent, window):
    rows = window.get("recent_turns") or window.get("recent_messages") or []
    turns = [row if isinstance(row, dict) else row.model_dump() for row in rows]
    if not getattr(agent, "messages", None):
        return turns

    state = getattr(agent, "state", None)
    cursor = state.get(_CURSOR) if state is not None else None
    previous_ids = set(state.get("tinyerp_imported_runs") or []) if state is not None else set()
    # Keep the cursor in the native snapshot alongside its messages.
    for i in reversed(range(len(turns))):
        row = turns[i]
        if row["role"] != "assistant":
            continue
        row_id = (row.get("metadata") or {}).get("run_id")
        if row_id and (row_id == cursor or row_id in previous_ids):
            return turns[i + 1 :]
    # Snapshots from earlier versions have no cursor.
    previous = [m for m in agent.messages if m.get("role") == "assistant"]
    if previous and not cursor:
        last = "".join(b.get("text", "") for b in previous[-1].get("content", []))
        for i in reversed(range(len(turns))):
            if turns[i]["role"] == "assistant" and last.strip() == turns[i]["content"].strip():
                return turns[i + 1 :]
    return turns


def reconcile_turns(agent, window, run_id, prompt):
    """Preserve native tool history and summarization. Import only missing messages."""
    if agent is not None and isinstance(getattr(agent, "messages", None), list):
        missing = _missing_turns(agent, window)
        if not agent.messages and window.get("summary"):
            agent.messages.append(
                {"role": "user", "content": [{"text": "Earlier conversation summary: " + window["summary"]}]}
            )
        for row in missing:
            content = row.get("content")
            if content:
                role = "user" if row["role"] in ("user", "candidate", "human") else "assistant"
                agent.messages.append({"role": role, "content": [{"text": content}]})
        if getattr(agent, "state", None) is not None:
            # An interrupted invocation can save its snapshot without committing
            # a matching shared answer. Remember the IDs already imported too.
            prior = list(agent.state.get("tinyerp_imported_runs") or [])
            cursor = agent.state.get(_CURSOR)
            if cursor:
                prior.append(cursor)
            prior.extend(
                row["metadata"]["run_id"]
                for row in missing
                if row["role"] == "assistant" and (row.get("metadata") or {}).get("run_id")
            )
            agent.state.set("tinyerp_imported_runs", prior[-30:])
            agent.state.set(_CURSOR, run_id)
        if agent.messages or missing:
            return prompt

    # Multi-agent entry points accept a task rather than an Agent message list.
    history = window.get("formatted_history")
    if not history and window.get("recent_messages"):
        history = "\n".join(
            f"{m['role']}: {m['content']}" if isinstance(m, dict) else f"{m.role}: {m.content}"
            for m in window["recent_messages"]
        )
    if history:
        return f"[PREVIOUS CONVERSATION CONTEXT]:\n{history}\n\nCurrent User Request: {prompt}"
    return prompt
