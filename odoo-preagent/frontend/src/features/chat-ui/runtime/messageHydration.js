import { fromThreadMessageLike } from "@assistant-ui/react";
import { capacityNotice, isCapacityFallback } from "./chatNotices.js";
import { todoProgressPart } from "./todoProgress.js";
import { placeInlineSurfaces } from "../lib/inlineSurfaces.js";
import { generateId } from "../lib/utils.js";

const PLACEHOLDER_TITLES = new Set([
  "hi",
  "hello",
  "hey",
  "hii",
  "new session",
  "new chat",
  "tinyerp practice",
]);

export function normalizeStoredTitle(rawTitle, manuallySet = false) {
  const raw = (rawTitle || "").trim();
  if (!manuallySet && (!raw || PLACEHOLDER_TITLES.has(raw.toLowerCase()))) {
    return "Candidate Introduction & Guidance";
  }
  return raw || undefined;
}

export function buildInitialMessageContent(message, sessionId = "default") {
  const inlineParts =
    typeof message.content === "string"
      ? message.content
        ? [{ type: "text", text: message.content }]
        : []
      : Array.isArray(message.content)
      ? [...message.content]
      : message.content != null
      ? [{ type: "text", text: String(message.content) }]
      : [];

  if (message.role === "assistant") {
    for (const [index, part] of inlineParts.entries()) {
      if (part?.type === "text" && isCapacityFallback(part.text)) {
        inlineParts[index] = { ...part, text: capacityNotice };
      }
    }
  }

  const stepToolParts = [];
  const otherToolParts = [];
  const seenIds = new Set(
    inlineParts.filter((p) => p?.type === "tool-call" && p?.toolCallId).map((p) => p.toolCallId)
  );

  const ingestToolOrStep = (tc, idx, forceStep = false) => {
    if (forceStep && tc?.kind === "todos") {
      const plan = todoProgressPart(tc);
      if (plan && !seenIds.has(plan.toolCallId)) {
        seenIds.add(plan.toolCallId);
        stepToolParts.unshift(plan);
      }
      return;
    }
    const fn = tc?.function || tc;
    const toolName = fn?.name || tc?.toolName || tc?.name || (forceStep ? "__agent_step__" : "");
    if (!toolName) return;

    const rawId = tc?.step_id || tc?.id || tc?.toolCallId || `hist_tc_${message.id || "msg"}_${idx}`;
    const toolCallId =
      toolName === "__agent_step__" && String(rawId).startsWith("pdf_") ? `step_${rawId}` : rawId;
    if (seenIds.has(toolCallId)) return;
    seenIds.add(toolCallId);

    let args = fn?.arguments ?? tc?.args ?? {};
    if (typeof args === "string") {
      try {
        args = JSON.parse(args);
      } catch {
        // leave non-JSON args intact
      }
    }

    const hydratedPart = {
      type: "tool-call",
      toolCallId,
      toolName,
      args,
      result:
        tc?.result ??
        (toolName === "__agent_step__"
          ? { status: args?.status || "completed", title: args?.title || "Completed" }
          : { ready: true }),
      ...(tc?.isError || args?.status === "failed" ? { isError: true } : {}),
    };

    if (toolName === "__agent_step__") {
      stepToolParts.push(hydratedPart);
    } else {
      otherToolParts.push(hydratedPart);
    }
  };

  const inputImageParts = Array.isArray(message.metadata?.input_images)
    ? message.metadata.input_images
        .filter((img) => img && (img.url || img.image_id))
        .map((img, idx) => ({
          type: "image",
          image: img.url || `/runs/history/sessions/${message.sessionId || sessionId}/images/${img.image_id}`,
          filename: img.filename || `image_${idx + 1}.webp`,
        }))
    : [];

  if (Array.isArray(message.metadata?.agent_steps) && message.metadata.agent_steps.length > 0) {
    message.metadata.agent_steps.forEach((st, idx) => ingestToolOrStep(st, `meta_${idx}`, true));
  }

  if (Array.isArray(message.tool_calls) && message.tool_calls.length > 0) {
    message.tool_calls.forEach((tc, tcIdx) => ingestToolOrStep(tc, tcIdx, false));
  }

  const combined = [...inputImageParts, ...stepToolParts, ...inlineParts, ...otherToolParts];
  const parts = message.role === "assistant" ? placeInlineSurfaces(combined) : combined;
  return parts.length > 0 ? parts : [{ type: "text", text: "" }];
}

export function extractRawMessages(detailPayload) {
  const payload = detailPayload?.data && !Array.isArray(detailPayload.data)
    ? detailPayload.data
    : detailPayload || {};
  const rawMsgs = payload.messages || [];
  const rawTurns = payload.history || [];

  if (Array.isArray(rawMsgs) && rawMsgs.length > 0) {
    return {
      payload,
      rawMessages: rawMsgs.map((m) => ({
        id: m.id || generateId("msg"),
        role: m.role === "user" ? "user" : "assistant",
        content: typeof m.content === "string" ? m.content : m.content ?? "",
        ...(Array.isArray(m.tool_calls) && m.tool_calls.length > 0 ? { tool_calls: m.tool_calls } : {}),
        ...(m.metadata ? { metadata: m.metadata } : {}),
        createdAt: m.timestamp || new Date().toISOString(),
      })),
    };
  }

  const expanded = [];
  if (Array.isArray(rawTurns) && rawTurns.length > 0) {
    rawTurns.forEach((t, i) => {
      if (t.userQuery) {
        expanded.push({
          id: `u_${i}`,
          role: "user",
          content: t.userQuery,
          createdAt: t.timestamp || new Date().toISOString(),
        });
      }
      if (t.aiResponse) {
        expanded.push({
          id: `a_${i}`,
          role: "assistant",
          content: t.aiResponse,
          createdAt: t.timestamp || new Date().toISOString(),
        });
      }
    });
  }

  return { payload, rawMessages: expanded };
}

export function messagesToRepository(rawMessages = [], sessionId = "default", converter = fromThreadMessageLike) {
  let parentId = null;
  const items = [];

  for (let idx = 0; idx < rawMessages.length; idx += 1) {
    const m = rawMessages[idx];
    const suggestions = Array.isArray(m.metadata?.suggestions)
      ? m.metadata.suggestions
          .map((item) => (typeof item === "string" ? item.trim() : ""))
          .filter(Boolean)
          .slice(0, 3)
      : [];
    const id = m.id || `msg_${idx}`;
    const role = m.role === "user" ? "user" : "assistant";
    const createdAt = m.createdAt ? new Date(m.createdAt) : new Date();
    const messageLike = {
      id,
      role,
      content: buildInitialMessageContent(m, sessionId),
      createdAt: Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
      ...(role === "assistant" ? { status: { type: "complete", reason: "stop" } } : {}),
      metadata: {
        custom: {
          suggestions,
          feedbackRunId: m.metadata?.run_id,
          feedbackSessionId: sessionId,
          feedback: m.metadata?.feedback,
        },
      },
    };
    const message = converter(messageLike, id, { type: "complete", reason: "stop" });
    items.push({ parentId, message });
    parentId = message.id;
  }

  return {
    headId: parentId,
    messages: items,
  };
}
