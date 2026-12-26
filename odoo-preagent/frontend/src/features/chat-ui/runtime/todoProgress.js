// Use the same assistant-ui part for live SSE, reconnect and saved history.
export function todoProgressPart(snapshot) {
  const { todos, step_id: id, revision } = snapshot;
  if (!id || !Array.isArray(todos) || !todos.length) return null;
  const completed = todos.filter((item) => item.status === "completed").length;
  const title = `Task progress · ${completed}/${todos.length}`;
  return {
    type: "tool-call",
    toolName: "__agent_step__",
    toolCallId: id,
    args: { kind: "todos", todos, title, revision },
    // The update itself is a result. Ending the stream must never complete open tasks.
    result: { status: completed === todos.length ? "completed" : "updated", title },
  };
}

export function updateTodoProgress(parts, snapshot) {
  const index = parts.findIndex((p) => p.toolCallId === snapshot.step_id);
  if (index >= 0 && parts[index].args.revision >= snapshot.revision) return parts;
  const next = todoProgressPart(snapshot);
  const rest = index < 0 ? parts : parts.filter((_, i) => i !== index);
  return next ? [next, ...rest] : rest;
}
