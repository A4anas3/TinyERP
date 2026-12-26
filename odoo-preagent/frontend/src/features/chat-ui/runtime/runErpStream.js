import { mergeSteering } from "./steering.js";
import { updateTodoProgress } from "./todoProgress.js";
import { chatErrorNotice } from "./chatNotices.js";
import { resumeRunEvents } from "./resumeRunEvents.js";
import { placeInlineSurfaces } from "../lib/inlineSurfaces.js";
import {
  cancelAgentRun,
  createStrandsAgentRun,
  createResponseError,
  getStrandsAgentRunDetails,
  extractServerErrorMessage,
  streamStrandsAgentRunEvents,
} from "@/services/chatService";

export function buildErrorResult(errorMessage, statusCode, existingContent = []) {
  return {
    content: existingContent.filter((part) => part.toolName !== "__agent_step__"),
    status: {
      type: "incomplete",
      reason: "error",
      error: {
        code: "provider",
        message: chatErrorNotice(errorMessage, statusCode),
        ...(statusCode ? { statusCode } : {}),
      },
    },
  };
}

function normalizeSuggestions(items) {
  return Array.isArray(items)
    ? items
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter(Boolean)
        .slice(0, 3)
    : [];
}

/**
 * Streams a live TinyERP Strands multi-agent execution (/tinyerp/runs), or resumes an existing runId.
 * Shared between ChatModelAdapter.run() and ThreadHistoryAdapter.resume().
 */
export async function* runErpStream({
  prompt,
  images = [],
  conversationId,
  existingRunId = null,
  abortSignal,
  onActiveRunChange,
}) {
  let onAbort;
  let active = null;
  const closeSteering = () => onActiveRunChange?.(null, abortSignal);

  try {
    const createPayload = {
      prompt,
      conversation_id: conversationId,
      mode: "agents_as_tools",
      ...(images.length > 0 ? { images } : {}),
    };

    const createRes = existingRunId
      ? { run_id: existingRunId }
      : await createStrandsAgentRun(createPayload);

    if (!createRes || !createRes.run_id) {
      const createMsg = extractServerErrorMessage(createRes);
      if (createMsg) yield buildErrorResult(createMsg);
      return;
    }

    const runId = createRes.run_id;
    active = { runId, conversationId, signal: abortSignal };
    onAbort = () => {
      closeSteering();
      cancelAgentRun(runId).catch(() => console.warn("Could not cancel the active agent run."));
    };
    if (abortSignal?.aborted) {
      onAbort();
      return;
    }
    abortSignal?.addEventListener("abort", onAbort, { once: true });

    let updates = [];
    let drafting = false;
    let accumulated = "";
    let toolParts = [];
    let stepParts = [];
    let followUpSuggestions = [];
    let runCompleted = false;
    let hasStructuredSubagentStep = false;

    const buildYieldContent = (streaming = true) =>
      placeInlineSurfaces(
        [
          ...stepParts,
          ...(accumulated ? [{ type: "text", text: accumulated }] : []),
          ...toolParts,
        ],
        streaming
      );

    const buildYieldResult = (streaming = true) => ({
      content: buildYieldContent(streaming),
      metadata: {
        custom: {
          suggestions: followUpSuggestions,
          steering: updates,
          ...(runCompleted ? { feedbackRunId: runId, feedbackSessionId: conversationId } : {}),
        },
      },
    });

    const upsertStepPart = ({
      stepId,
      kind = "tool",
      toolName = "",
      title = "",
      status = "running",
      detail = "",
    }) => {
      const rawId = String(stepId || "").trim();
      if (!rawId || !title) return false;
      const id = rawId.startsWith("pdf_") ? `step_${rawId}` : rawId;
      const now = Date.now();
      const existingIdx = stepParts.findIndex((p) => p.toolCallId === id);
      const prev = existingIdx !== -1 ? stepParts[existingIdx] : null;
      const startedAt = prev?.args?.startedAt || now;
      const normStatus =
        status === "failed" || status === "error"
          ? "failed"
          : status === "completed" || status === "done"
            ? "completed"
            : "running";
      const nextPart = {
        type: "tool-call",
        toolName: "__agent_step__",
        toolCallId: id,
        args: {
          stepId: id,
          kind: kind || prev?.args?.kind || "tool",
          sourceTool: toolName || prev?.args?.sourceTool || "",
          title,
          status: normStatus,
          detail: detail || prev?.args?.detail || "",
          startedAt,
          ...(normStatus !== "running" ? { durationMs: Math.max(0, now - startedAt) } : {}),
        },
        ...(normStatus !== "running"
          ? {
              result: { status: normStatus, title },
              isError: normStatus === "failed",
            }
          : {}),
      };
      if (existingIdx !== -1) {
        if (id.startsWith("synth_") && !id.startsWith("synth_tc_") && normStatus !== "running") {
          stepParts.splice(existingIdx, 1);
          stepParts.push(nextPart);
        } else {
          stepParts[existingIdx] = nextPart;
        }
      } else {
        stepParts.push(nextPart);
      }
      if (accumulated.trim() === "Thinking...") accumulated = "";
      return true;
    };

    const finalizeRunningSteps = () => {
      let changed = false;
      const now = Date.now();
      stepParts = stepParts.map((part) => {
        if (part.result !== undefined) return part;
        changed = true;
        const startedAt = part.args?.startedAt || now;
        return {
          ...part,
          args: { ...part.args, status: "completed", durationMs: Math.max(0, now - startedAt) },
          result: { status: "completed", title: part.args?.title || "Completed" },
        };
      });
      return changed;
    };

    const appendToolPartIfNew = (tc) => {
      const fn = tc?.function || tc;
      let args = fn?.arguments || tc?.args || {};
      if (typeof args === "string") {
        try {
          args = JSON.parse(args);
        } catch {
          // keep raw string args if not JSON
        }
      }
      const toolName = fn?.name || tc?.toolName || tc?.name;
      if (!toolName) return false;
      const callId = tc?.id || tc?.toolCallId;
      if (toolName === "render_pdf_download" && accumulated.trim() === "Thinking...") {
        accumulated = "";
      }
      const existingIdx = callId ? toolParts.findIndex((p) => p.toolCallId === callId) : -1;
      if (existingIdx !== -1) {
        const prevArgs =
          toolParts[existingIdx].args && typeof toolParts[existingIdx].args === "object"
            ? toolParts[existingIdx].args
            : {};
        const nextArgs = args && typeof args === "object" ? args : {};
        toolParts[existingIdx] = {
          ...toolParts[existingIdx],
          args: { ...prevArgs, ...nextArgs },
        };
        return true;
      }
      toolParts.push({
        type: "tool-call",
        toolName,
        toolCallId: callId || `tc_${Date.now()}_${toolParts.length}`,
        args,
      });
      return true;
    };

    try {
      for await (const parsed of resumeRunEvents({
        runId,
        connect: streamStrandsAgentRunEvents,
        getDetails: getStrandsAgentRunDetails,
        responseError: createResponseError,
        signal: abortSignal,
      })) {
        const eventType = parsed.event_type;
        const payload = parsed.payload || {};

        if (eventType === "run.started") {
          if (!existingRunId && payload.can_steer !== false) {
            onActiveRunChange?.(active, abortSignal);
          }
        } else if (eventType === "run.steering") {
          if (payload.status === "closed") {
            closeSteering();
          } else if (payload.status === "targets") {
            active = { ...active, targets: payload.targets };
            onActiveRunChange?.(active, abortSignal);
          } else {
            if (drafting && payload.status === "received") {
              accumulated = "";
              drafting = false;
            }
            updates = mergeSteering(updates, payload);
            yield buildYieldResult();
          }
        } else if (eventType === "task.progress") {
          if (payload.kind === "todos") {
            stepParts = updateTodoProgress(stepParts, payload);
            yield { content: buildYieldContent() };
            continue;
          }
          const rawStepId = String(payload.step_id || "");
          if (payload.kind === "subagent" || rawStepId.startsWith("step_") || rawStepId.startsWith("sec_")) {
            hasStructuredSubagentStep = true;
            stepParts = stepParts.filter((p) => !String(p.toolCallId || "").startsWith("task_"));
          }
          if (
            upsertStepPart({
              stepId: rawStepId || `progress_${parsed.task_id || Date.now()}`,
              kind: payload.kind || "tool",
              toolName: payload.tool_name || "",
              title: payload.title || payload.stage || "Working...",
              status: payload.status || "running",
              detail: payload.detail || "",
            })
          ) {
            yield { content: buildYieldContent() };
          }
        } else if (eventType === "task.started") {
          if (hasStructuredSubagentStep) continue;
          const tid = parsed.task_id || payload.task_id;
          const agentLabel = payload.agent_type || "specialist";
          if (tid) {
            upsertStepPart({
              stepId: `task_${tid}`,
              kind: "subagent",
              toolName: agentLabel,
              title: `Running ${agentLabel}...`,
              status: "running",
            });
            yield { content: buildYieldContent() };
          }
        } else if (eventType === "task.completed" || eventType === "task.failed") {
          const tid = parsed.task_id || payload.task_id;
          if (tid) {
            const existing = stepParts.find((p) => p.toolCallId === `task_${tid}`);
            if (existing) {
              upsertStepPart({
                stepId: `task_${tid}`,
                kind: existing.args?.kind || "subagent",
                toolName: existing.args?.sourceTool || "",
                title:
                  eventType === "task.failed"
                    ? `${existing.args?.sourceTool || "Task"} failed`
                    : (existing.args?.title || "Completed step").replace("Running ", "").replace("...", ""),
                status: eventType === "task.failed" ? "failed" : "completed",
              });
              yield { content: buildYieldContent() };
            }
          }
        } else if (eventType === "assistant.delta" && payload.delta) {
          if (payload.delta.trim() === "Thinking..." && accumulated.trim() === "") continue;
          if (!drafting && !accumulated) closeSteering();
          accumulated += payload.delta;
          yield { content: buildYieldContent() };
        } else if (eventType === "assistant.tool_call" || eventType === "tool.called") {
          if (appendToolPartIfNew(payload.tool_call || payload)) {
            yield { content: buildYieldContent() };
          }
        } else if (eventType === "assistant.message") {
          drafting = payload.draft === true;
          if (!drafting) closeSteering();
          if (Array.isArray(payload.steering)) {
            updates = payload.steering.map(({ text, version }) => ({ text, version, delivered: true }));
          }
          if (Array.isArray(payload.tool_calls)) {
            payload.tool_calls.forEach((tc) => appendToolPartIfNew(tc));
          }
          if (Array.isArray(payload.suggestions) && payload.suggestions.length > 0) {
            followUpSuggestions = normalizeSuggestions(payload.suggestions);
          }
          if (payload.content) accumulated = payload.content;
          if (payload.content || toolParts.length > 0 || stepParts.length > 0 || followUpSuggestions.length > 0) {
            yield buildYieldResult();
          }
        } else if (eventType === "run.completed") {
          runCompleted = true;
          finalizeRunningSteps();
          yield buildYieldResult(false);
          break;
        } else if (eventType === "run.cancelled") {
          return;
        } else if (eventType === "run.failed" || eventType === "error") {
          const serverErr =
            extractServerErrorMessage(payload) || extractServerErrorMessage(parsed);
          yield buildErrorResult(serverErr || "An unexpected error occurred.", undefined, buildYieldContent());
          return;
        }
      }
    } catch (error) {
      if (abortSignal?.aborted) return;
      yield buildErrorResult(error.detail || error.message, error.status, buildYieldContent());
      return;
    }

    if (finalizeRunningSteps()) {
      yield buildYieldResult();
    }
  } catch (erpErr) {
    if (erpErr?.name === "AbortError" || abortSignal?.aborted) return;
    yield buildErrorResult(erpErr?.detail || erpErr?.message, erpErr?.status);
  } finally {
    closeSteering();
    if (onAbort) abortSignal?.removeEventListener("abort", onAbort);
  }
}
