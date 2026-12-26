import { chatErrorNotice } from "./chatNotices.js";
import { resumeRunEvents } from "./resumeRunEvents";
import {
  cancelAgentRun,
  createStrandsAgentRun,
  createResponseError,
  getStrandsAgentRunDetails,
  extractServerErrorMessage,
  streamStrandsAgentRunEvents,
} from "@/services/chatService";

/**
 * Live adapter connecting to the TinyERP Strands multi-agent runtime.
 * Endpoints:
 * - POST /tinyerp/runs
 * - GET  /tinyerp/runs/{run_id}/events (SSE)
 */
export class TinyERPAdapter {
  constructor() {
    this.abortController = null;
  }

  abort() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }

  async streamMultiAgentRun({
    prompt,
    conversationId,
    targetAgent,
    images = [],
    signal,
    onDelta,
    onPlan,
    onTask,
    onStatus,
    onComplete,
    onError,
  }) {
    const createPayload = {
      prompt,
      conversation_id: conversationId || "default",
      mode: "agents_as_tools",
      ...(targetAgent ? { target_agent: targetAgent } : {}),
      ...(images.length > 0 ? { images } : {}),
    };

    const runData = await createStrandsAgentRun(createPayload);
    const runId = runData.run_id;

    if (!runId) {
      const serverMsg = extractServerErrorMessage(runData);
      const err = new Error(serverMsg || "Unable to connect to the server.");
      if (serverMsg) err.detail = serverMsg;
      throw err;
    }

    onStatus?.("Connected to TinyERP Copilot");

    let accumulatedText = "";
    const onAbort = () => {
      cancelAgentRun(runId).catch(() => console.warn("Could not cancel the active agent run."));
    };
    if (signal?.aborted) {
      onAbort();
      return accumulatedText;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      for await (const parsed of resumeRunEvents({
        runId,
        connect: streamStrandsAgentRunEvents,
        getDetails: getStrandsAgentRunDetails,
        responseError: createResponseError,
        signal,
      })) {
        const eventType = parsed.event_type;
        const payload = parsed.payload || {};

        switch (eventType) {
          case "plan.created":
            if (payload.plan) onPlan?.(payload.plan);
            break;
          case "task.started":
          case "task.completed":
          case "task.failed":
            onTask?.({
              status: eventType.replace("task.", ""),
              agentType: payload.agent_type || parsed.agent_execution_id,
              taskName: payload.task_name,
              description: payload.description,
            });
            break;
          case "assistant.delta":
            if (payload.delta) {
              accumulatedText += payload.delta;
              onDelta?.(accumulatedText);
            }
            break;
          case "assistant.message":
            if (payload.content) {
              accumulatedText = payload.content;
              onDelta?.(accumulatedText);
            }
            break;
          case "run.cancelled":
          case "run.completed":
            onComplete?.({ text: accumulatedText, runId });
            break;
          case "run.failed":
          case "error": {
            const serverMsg = extractServerErrorMessage(payload) || extractServerErrorMessage(parsed);
            onError?.(chatErrorNotice(serverMsg));
            break;
          }
          default:
            break;
        }
      }
    } finally {
      signal?.removeEventListener("abort", onAbort);
    }

    return accumulatedText;
  }
}

export const erpAdapter = new TinyERPAdapter();
