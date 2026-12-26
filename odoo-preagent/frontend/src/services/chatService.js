import aiApi from "@/lib/aiApi";
import { authFetch } from "@/lib/authApi";

const base = () => (aiApi.defaults.baseURL || import.meta.env.VITE_AI_BASE_URL || "http://localhost:8000").replace(/\/$/, "");

export const fetchChatHistoryPreview = async (page = 1, limit = 50, days = 7) =>
  (await aiApi.get(`/tinyerp/runs/history/sessions?days=${days}&limit=${Math.min(limit, 100)}&page=${page}`)).data;

export const fetchChatSessionDetails = async (sessionId) =>
  (await aiApi.get(`/tinyerp/runs/history/sessions/${encodeURIComponent(sessionId)}`)).data;

export const renameChatSession = async (sessionId, newTitle) =>
  (await aiApi.patch(`/tinyerp/runs/history/sessions/${encodeURIComponent(sessionId)}`, { title: newTitle })).data;

export const deleteChatSession = async (sessionId) =>
  (await aiApi.delete(`/tinyerp/runs/history/sessions/${encodeURIComponent(sessionId)}`)).data;

export const extractServerErrorMessage = (data) => {
  if (!data || typeof data !== "object") return "";
  for (const key of ["detail", "error", "message"]) {
    const val = data[key];
    if (typeof val === "string" && val.trim()) return val;
    if (val && typeof val === "object" && !Array.isArray(val)) {
      const nested = extractServerErrorMessage(val);
      if (nested) return nested;
    }
  }
  return "";
};

export const createResponseError = async (response, fallbackMessage) => {
  const errorData = await response.json().catch(() => null);
  const detail = extractServerErrorMessage(errorData);
  const error = new Error(detail || fallbackMessage || `HTTP ${response.status}`);
  error.status = response.status;
  if (detail) error.detail = detail;
  return error;
};

export const createStrandsAgentRun = async (payload) => {
  const res = await authFetch(`${base()}/tinyerp/runs`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await createResponseError(res, `HTTP ${res.status}`);
  return res.json();
};

export const createAgentRun = createStrandsAgentRun;

export const streamStrandsAgentRunEvents = async (runId, lastEventId, signal) => {
  const qs = lastEventId ? `?last_event_id=${encodeURIComponent(lastEventId)}` : "";
  return authFetch(`${base()}/tinyerp/runs/${encodeURIComponent(runId)}/events${qs}`, {
    method: "GET",
    signal,
    headers: { Accept: "text/event-stream", ...(lastEventId ? { "Last-Event-ID": lastEventId } : {}) },
  });
};

export const streamAgentRunEvents = streamStrandsAgentRunEvents;

export const getStrandsAgentRunDetails = async (runId, signal) =>
  (await aiApi.get(`/tinyerp/runs/${encodeURIComponent(runId)}`, { signal, timeout: 10000 })).data;

export const getAgentRunDetails = getStrandsAgentRunDetails;

export async function steerAgentRun({ runId, conversationId, signal }, text, target) {
  return (await aiApi.post(`/tinyerp/runs/${encodeURIComponent(runId)}/steer`, {
    text,
    target,
    conversation_id: conversationId,
    request_id: crypto.randomUUID(),
  }, { signal, timeout: 10000 })).data;
}

export const cancelAgentRun = async (runId) =>
  (await aiApi.post(`/tinyerp/runs/${encodeURIComponent(runId)}/cancel`)).data;

export const fetchActiveAgentRuns = async (signal) => {
  const res = await aiApi.get("/tinyerp/runs/active", { signal, timeout: 8000 });
  return { runs: Array.isArray(res.data?.runs) ? res.data.runs : [], ok: true, complete: true };
};

export const fetchAvailableAgents = async () =>
  (await aiApi.get("/tinyerp/runs/agents")).data;

export const fetchUserFiles = async ({ kind = "", q = "", page = 1, limit = 40 } = {}) => {
  const params = new URLSearchParams({ page: String(page), limit: String(Math.min(limit, 100)) });
  if (kind) params.set("kind", kind);
  if (q.trim()) params.set("q", q.trim());
  return (await aiApi.get(`/tinyerp/runs/history/files?${params}`)).data;
};
