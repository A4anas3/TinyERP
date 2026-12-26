import { useMemo, useRef } from "react";
import {
  useAui,
  useLocalRuntime,
  WebSpeechSynthesisAdapter,
  WebSpeechDictationAdapter,
  CompositeAttachmentAdapter,
  SimpleImageAttachmentAdapter,
  SimpleTextAttachmentAdapter,
} from "@assistant-ui/react";
import aiApi from "@/lib/aiApi";
import { routeNotebook } from "./notebook.js";
import { buildErrorResult, runErpStream } from "./runErpStream.js";
import { useChatWorkspaceContext } from "./chatWorkspaceContext.js";
import { CUBE_TOOL, isCubeCommand } from "../lib/cubeCommand.js";

/**
 * Per-thread runtimeHook used by assistant-ui's useRemoteThreadListRuntime.
 * backgroundThreads stays enabled so switching chats keeps active runs streaming seamlessly.
 */
export function useChatV2Runtime() {
  const aui = useAui();
  const workspace = useChatWorkspaceContext();

  const auiRef = useRef(aui);
  auiRef.current = aui;

  const modelRef = useRef(workspace?.model || "high");
  modelRef.current = workspace?.model || "high";

  const setThreadActiveRunRef = useRef(workspace?.setThreadActiveRun);
  setThreadActiveRunRef.current = workspace?.setThreadActiveRun;

  const adapters = useMemo(() => {
    const isBrowser = typeof window !== "undefined";
    const speech =
      isBrowser && "speechSynthesis" in window ? new WebSpeechSynthesisAdapter() : undefined;
    const dictation =
      isBrowser && ("webkitSpeechRecognition" in window || "SpeechRecognition" in window)
        ? new WebSpeechDictationAdapter()
        : undefined;
    const attachments = new CompositeAttachmentAdapter([
      new SimpleImageAttachmentAdapter(),
      new SimpleTextAttachmentAdapter(),
    ]);

    return {
      ...(speech ? { speech } : {}),
      ...(dictation ? { dictation } : {}),
      attachments,
    };
  }, []);

  const adapter = useMemo(
    () => ({
      async *run({ messages, runConfig, abortSignal }) {
        const lastUserMsg = [...messages].reverse().find((m) => m.role === "user");
        let query = "";
        let quoteText = "";
        const imageAttachments = [];
        const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

        if (typeof lastUserMsg?.content === "string") {
          query = lastUserMsg.content;
        } else if (Array.isArray(lastUserMsg?.content)) {
          for (const part of lastUserMsg.content) {
            if (part.type === "text") query += part.text;
            if (part.type === "quote") quoteText = part.text;
            if (part.type === "image" && part.image) imageAttachments.push(part.image);
            if (part.type === "image_url" && part.image_url?.url) {
              imageAttachments.push(part.image_url.url);
            }
          }
        }

        if (Array.isArray(lastUserMsg?.attachments)) {
          for (const att of lastUserMsg.attachments) {
            if (att.file && att.file.size > MAX_IMAGE_BYTES) {
              console.warn(`[useChatV2Runtime] Attachment ${att.name || "image"} exceeds 5MB limit.`);
              continue;
            }
            if (att.file && att.file instanceof File) {
              try {
                const dataUrl = await new Promise((res) => {
                  const reader = new FileReader();
                  reader.onload = () => res(reader.result);
                  reader.onerror = () => res(null);
                  reader.readAsDataURL(att.file);
                });
                if (dataUrl) imageAttachments.push(dataUrl);
              } catch (e) {
                console.warn("[useChatV2Runtime] Error reading file data URI:", e);
              }
            } else if (att.url) {
              imageAttachments.push(att.url);
            } else if (typeof att.content === "string") {
              imageAttachments.push(att.content);
            } else if (Array.isArray(att.content)) {
              for (const c of att.content) {
                if (c?.type === "image" && c?.image) imageAttachments.push(c.image);
                else if (c?.image_url?.url) imageAttachments.push(c.image_url.url);
                else if (typeof c === "string") imageAttachments.push(c);
              }
            } else if (att.content?.image) {
              imageAttachments.push(att.content.image);
            }
          }
        }

        if (!query && !quoteText && imageAttachments.length === 0) {
          yield {
            content: [{ type: "text", text: "Please enter your ERP query to begin." }],
          };
          return;
        }

        const itemApi = auiRef.current?.threadListItem;
        const itemState = itemApi?.getState?.();
        const threadKey = itemState?.id;
        let currentSession = itemState?.remoteId;
        if (!currentSession && itemApi?.initialize) {
          const initialized = await itemApi.initialize();
          currentSession = initialized?.remoteId;
        }

        const promptToSend = quoteText
          ? `[Quoting: "${quoteText}"]\n\n${query}`
          : query || "Please analyze the attached image.";

        if (isCubeCommand(query, quoteText, imageAttachments, runConfig?.custom?.existingRunId)) {
          yield {
            content: [
              {
                type: "tool-call",
                toolName: CUBE_TOOL,
                toolCallId: `cube_${lastUserMsg.id}`,
                args: {},
                result: { ready: true },
              },
            ],
          };
          return;
        }

        const activeModelTier = String(
          runConfig?.custom?.model || modelRef.current || "high"
        ).toLowerCase();
        let existingRunId = runConfig?.custom?.existingRunId || null;
        let requestPrompt = promptToSend;
        let requestImages = [...new Set(imageAttachments)];

        if (!existingRunId && currentSession && !quoteText) {
          try {
            const route = await routeNotebook({
              messages,
              query,
              images: requestImages,
              session: currentSession,
              api: aiApi,
              signal: abortSignal,
            });
            existingRunId = route.runId || null;
            if (route.attemptId) {
              window.dispatchEvent(new CustomEvent("tinyerp-workflow-submitted", { detail: route }));
            }
            if (route.previous) {
              requestImages = [route.previous, ...requestImages];
              requestPrompt = "The first image is from my previous message. " + promptToSend;
            }
          } catch (error) {
            if (abortSignal?.aborted) return;
            yield buildErrorResult(
              error.response?.data?.detail || error.message,
              error.response?.status || error.status
            );
            return;
          }
        }

        yield* runErpStream({
          prompt: requestPrompt,
          images: requestImages,
          conversationId: currentSession || "default",
          existingRunId,
          abortSignal,
          onActiveRunChange: (active, signal) => {
            if (threadKey) {
              setThreadActiveRunRef.current?.(threadKey, active, signal);
            }
          },
        });
      },
    }),
    []
  );

  return useLocalRuntime(adapter, {
    unstable_enableMessageQueue: true,
    unstable_queueClearOnCancel: false,
    adapters,
  });
}
