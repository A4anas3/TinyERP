/**
 * chat-ui-v2 Type Definitions & Constants
 * Fully typed schemas for messages, parts, reasoning, tools, and runtime state.
 */

export const MessageRole = {
  USER: "user",
  ASSISTANT: "assistant",
  SYSTEM: "system",
};

export const MessagePartType = {
  TEXT: "text",
  MARKDOWN: "markdown",
  REASONING: "reasoning",
  TOOL_CALL: "tool_call",
  TERMINAL: "terminal",
  DIFF: "diff",
  ERROR: "error",
};

export const ToolStatus = {
  PENDING: "pending",
  RUNNING: "running",
  COMPLETED: "completed",
  FAILED: "failed",
  AWAITING_APPROVAL: "awaiting_approval",
};

export const RunStatus = {
  IDLE: "idle",
  STARTING: "starting",
  STREAMING: "streaming",
  STOPPED: "stopped",
  COMPLETED: "completed",
  ERROR: "error",
};

export const ReasoningEffort = {
  LOW: "low",
  MEDIUM: "medium",
  HIGH: "high",
};

export const AvailableModels = [
  {
    id: "high",
    name: "TinyERP Copilot High",
    engine: "strands",
    description: "Advanced assistance with tools, skills and memory",
    badge: "High",
    ctxBadge: "High",
    effortSupport: true,
  },
  {
    id: "low",
    name: "TinyERP Copilot Low",
    engine: "core",
    description: "Fast assistance with tools, skills and memory",
    badge: "Low",
    ctxBadge: "Low",
    effortSupport: true,
  },
];

export const MODEL_TIER_STORAGE_KEY = "tinyerp_selected_model_tier";

export function getInitialModelTier(fallback = "high") {
  if (typeof window === "undefined") return fallback;
  try {
    const saved = window.localStorage.getItem(MODEL_TIER_STORAGE_KEY);
    if (saved && AvailableModels.some((m) => m.id === saved)) {
      return saved;
    }
  } catch {
    // ignore storage access issues
  }
  return fallback;
}
