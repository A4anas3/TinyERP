import { capacityNotice, isCapacityFallback } from "./chatNotices.js";

// Reconnect only the event GET. The caller owns run creation and keeps the rendered turn.
const terminal = new Set(["run.completed", "run.failed", "run.cancelled", "error"]);

function parseEvent(frame) {
  let id, eventType;
  const lines = [];
  for (const line of frame.split(/\r?\n/)) {
    if (line.startsWith("id:")) id = line.slice(3).trim();
    if (line.startsWith("event:")) eventType = line.slice(6).trim();
    if (line.startsWith("data:")) lines.push(line.slice(5).trimStart());
  }
  if (!lines.length) return null; // heartbeat
  const data = lines.join("\n");
  const parsed = data === "[DONE]" ? { event_type: "run.completed" } : JSON.parse(data);
  return { ...parsed, id: id || parsed.event_id || parsed.id, event_type: eventType || parsed.event_type };
}

function waitForRetry(ms, signal) {
  return new Promise((resolve) => {
    const timer = setTimeout(finish, ms);
    function finish() {
      clearTimeout(timer);
      globalThis.removeEventListener?.("online", finish);
      signal?.removeEventListener("abort", finish);
      resolve();
    }
    globalThis.addEventListener?.("online", finish, { once: true });
    signal?.addEventListener("abort", finish, { once: true });
    if (signal?.aborted) finish();
  });
}

async function* readConnection(response, controller, idleMs) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (!controller.signal.aborted) {
      // Both engines send heartbeats every 15 seconds. A half-open mobile socket may never EOF.
      const timer = setTimeout(() => controller.abort(), idleMs);
      let chunk;
      try {
        chunk = await reader.read();
      } finally {
        clearTimeout(timer);
      }
      if (chunk.done) return;
      buffer += decoder.decode(chunk.value, { stream: true });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop();
      for (const frame of frames) {
        const event = parseEvent(frame);
        if (event) yield event;
      }
    }
  } finally {
    controller.abort();
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

// Low can finish with a fallback message. Show Retry once instead of adding
// the notice as an answer, including when restoring a completed request.
export async function* resumeRunEvents(options) {
  for await (const event of readRunEvents(options)) {
    const text = event.event_type === "assistant.delta" ? event.payload?.delta
      : event.event_type === "assistant.message" ? event.payload?.content
      : event.event_type === "run.completed" ? event.payload?.final_response : undefined;
    if (isCapacityFallback(text)) {
      yield { event_type: "run.failed", payload: { error: capacityNotice } };
      return;
    }
    yield event;
  }
}

async function* readRunEvents({
  runId,
  connect,
  getDetails,
  responseError,
  signal,
  idleMs = 45000,
  maxRetries = 8,
  retryDelay = 500,
}) {
  let cursor;
  let retries = 0;
  const seen = new Set();
  while (!signal?.aborted) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, idleMs);
    try {
      const response = await connect(runId, cursor, controller.signal);
      if (!response.ok) throw await responseError(response, response.statusText);
      clearTimeout(timer);
      for await (const event of readConnection(response, controller, idleMs)) {
        if (signal?.aborted) return;
        if (event.id && seen.has(event.id)) continue;
        // Only complete, decoded frames advance the cursor. A split frame is replayed in full.
        if (event.id) {
          cursor = event.id;
          seen.add(cursor);
        }
        retries = 0;
        yield event;
        if (terminal.has(event.event_type)) return;
      }
    } catch (error) {
      if (signal?.aborted) return;
      const status = error.status;
      // Low runs may still be registering when the first GET reaches the server.
      const registering = status === 404 && !cursor && retries < 2;
      if (status && status < 500 && status !== 408 && !registering) throw error;
    } finally {
      clearTimeout(timer);
      abort();
      signal?.removeEventListener("abort", abort);
    }

    if (signal?.aborted) return;
    while (globalThis.navigator?.onLine === false && !signal?.aborted) {
      await waitForRetry(10000, signal);
    }
    if (signal?.aborted) return;
    // A finished run can outlive its replay buffer. Replace partial text with its canonical result.
    if (retries >= 2 || retries >= maxRetries) {
      const details = await getDetails(runId, signal).catch(() => null);
      if (signal?.aborted) return;
      if (details?.status === "completed" && (details.final_response || details.tool_calls?.length)) {
        for (const step of details.steps || []) {
          if (step.kind === "todos") yield { event_type: "task.progress", payload: step };
        }
        yield {
          event_type: "assistant.message",
          payload: { content: details.final_response, tool_calls: details.tool_calls, steering: details.steering },
        };
        yield { event_type: "run.completed" };
        return;
      }
      if (details?.status === "cancelled" || details?.status === "failed") {
        yield { event_type: "run." + details.status, payload: { error: details.error_message } };
        return;
      }
    }
    if (retries >= maxRetries) {
      throw new Error("Couldn’t reconnect to this run. Check chat history for the finished answer.");
    }
    await waitForRetry(Math.min(10000, retryDelay * 2 ** retries++), signal);
  }
}
