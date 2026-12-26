import { useMemo, useRef } from "react";
import { useAui } from "@assistant-ui/react";
import { createAssistantStream } from "assistant-stream";
import {
  deleteChatSession,
  fetchActiveAgentRuns,
  fetchChatHistoryPreview,
  fetchChatSessionDetails,
  renameChatSession,
} from "@/services/chatService";
import { newConversationId } from "../lib/chatUrls.js";
import { generateSmartChatTitle, parseDate } from "../lib/utils.js";
import {
  extractRawMessages,
  messagesToRepository,
  normalizeStoredTitle,
} from "./messageHydration.js";
import { runErpStream } from "./runErpStream.js";

function toMetadata(item, fallbackId) {
  const remoteId = item.session_id || fallbackId;
  const manuallySet = Boolean(item.title_manually_set);
  const createdAt = item.created_at || item.updated_at || new Date().toISOString();
  const updatedAt = item.updated_at || createdAt;
  return {
    status: "regular",
    remoteId,
    title: normalizeStoredTitle(item.title, manuallySet),
    lastMessageAt: parseDate(createdAt),
    custom: {
      createdAt,
      updatedAt,
      titleManuallySet: manuallySet,
    },
  };
}

function firstUserText(messages = []) {
  const first = messages.find((m) => m?.role === "user");
  if (!first) return "";
  if (typeof first.content === "string") return first.content;
  if (Array.isArray(first.content)) {
    return first.content
      .filter((p) => p?.type === "text" && typeof p.text === "string")
      .map((p) => p.text)
      .join(" ");
  }
  return "";
}

function useErpThreadAdapters() {
  const aui = useAui();
  const pendingResumeRef = useRef(null);
  const auiRef = useRef(aui);
  auiRef.current = aui;

  const history = useMemo(
    () => ({
      async load() {
        const currentAui = auiRef.current;
        if (currentAui?.thread?.getState?.()?.isRunning) return undefined;
        const state = currentAui?.threadListItem?.getState?.();
        const remoteId = state?.remoteId;
        if (!remoteId) return { messages: [] };

        const [detailRes, activeRes] = await Promise.allSettled([
          fetchChatSessionDetails(remoteId),
          fetchActiveAgentRuns(),
        ]);

        let repo = { messages: [] };
        if (detailRes.status === "fulfilled" && detailRes.value) {
          const { rawMessages } = extractRawMessages(detailRes.value);
          repo = messagesToRepository(rawMessages, remoteId);
        }

        const activeRun =
          activeRes.status === "fulfilled"
            ? (activeRes.value?.runs || []).find((run) => run.conversation_id === remoteId)
            : null;

        if (activeRun?.run_id) {
          pendingResumeRef.current = {
            runId: activeRun.run_id,
            conversationId: remoteId,
          };
          return {
            ...repo,
            unstable_resume: true,
          };
        }

        pendingResumeRef.current = null;
        return repo;
      },

      async append() {
        // FastAPI persists every completed turn server-side when Mongo is enabled.
      },

      async *resume(options) {
        const pending = pendingResumeRef.current;
        pendingResumeRef.current = null;
        if (!pending?.runId) return;

        yield* runErpStream({
          prompt: "",
          conversationId: pending.conversationId,
          existingRunId: pending.runId,
          abortSignal: options?.abortSignal,
        });
      },
    }),
    []
  );

  return useMemo(() => ({ history }), [history]);
}

export function createErpThreadListAdapter() {
  return {
    async list() {
      try {
        const res = await fetchChatHistoryPreview(1, 50, 7);
        const list = Array.isArray(res?.sessions)
          ? res.sessions
          : Array.isArray(res?.data)
            ? res.data
            : [];
        return {
          threads: list
            .filter((item) => item?.session_id)
            .map((item) => toMetadata(item, item.session_id)),
        };
      } catch (err) {
        console.warn("[erpThreadListAdapter] Failed fetching chat history:", err);
        return { threads: [] };
      }
    },

    async fetch(threadId) {
      const detail = await fetchChatSessionDetails(threadId);
      const { payload } = extractRawMessages(detail);
      return toMetadata(payload, threadId);
    },

    async initialize() {
      return { remoteId: newConversationId() };
    },

    async rename(remoteId, newTitle) {
      await renameChatSession(remoteId, newTitle);
    },

    async archive() {
      // Backend does not currently expose thread archiving.
    },

    async unarchive() {
      // Backend does not currently expose thread archiving.
    },

    async delete(remoteId) {
      await deleteChatSession(remoteId);
    },

    async generateTitle(_remoteId, messages) {
      const smartTitle = generateSmartChatTitle(firstUserText(messages));
      return createAssistantStream((controller) => {
        if (smartTitle) controller.appendText(smartTitle);
        controller.close();
      });
    },

    unstable_useAdapters: useErpThreadAdapters,
  };
}
