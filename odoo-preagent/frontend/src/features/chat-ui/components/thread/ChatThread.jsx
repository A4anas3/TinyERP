import React from "react";
import {
  ThreadPrimitive,
  useAui,
  useAuiState,
} from "@assistant-ui/react";
import { ArrowDown, Loader2 } from "lucide-react";
import { SelectionQuoteToolbar } from "../quote/SelectionQuoteToolbar";
import { ConnectionBanner } from "./ConnectionState";
import { WelcomeScreen } from "./WelcomeScreen";
import { UserMessage } from "../message/UserMessage";
import { cn } from "../../lib/utils";

const AssistantMessage = React.lazy(() =>
  import("../message/AssistantMessage").then((module) => ({
    default: module.AssistantMessage,
  }))
);

export function ChatThread({ className }) {
  const aui = useAui();
  const isEmpty = useAuiState((state) => state.thread.isEmpty);

  const handleSelectPrompt = (promptText) => {
    try {
      aui?.composer?.setText?.(promptText);
      aui?.composer?.send?.();
    } catch {
      // safe fallback
    }
  };

  return (
    <ThreadPrimitive.Root
      className={cn("relative flex-1 min-h-0 overflow-hidden flex flex-col min-w-0 bg-background", className)}
    >
      {/* Official Assistant-UI Selection Quote Floating Toolbar */}
      <SelectionQuoteToolbar />

      {/* Official Thread Viewport */}
      <ThreadPrimitive.Viewport
        autoScroll={!isEmpty}
        scrollToBottomOnRunStart={false}
        className="chat-scroll-area flex-1 min-h-0 min-w-0 overflow-x-hidden px-3 sm:px-4 pt-14 pb-3 sm:pb-6 overflow-y-auto overscroll-contain flex flex-col"
      >
        {/* Official Assistant-UI Connection State Banner */}
        <ConnectionBanner />
        {/* When Thread is Empty: Official ThreadPrimitive.Empty */}
        <ThreadPrimitive.Empty>
          <div className="flex-1 flex flex-col justify-center max-w-[var(--chat-column)] mx-auto w-full min-w-0">
            <WelcomeScreen onSelectPrompt={handleSelectPrompt} />
          </div>
        </ThreadPrimitive.Empty>

        {/* When Thread has Messages: Render Messages */}
        <ThreadPrimitive.If empty={false}>
          <div className="max-w-[var(--chat-column)] mx-auto w-full min-w-0 pb-4">
            <ThreadPrimitive.Messages>
              {({ message }) => {
                if (message.role === "user") {
                  return <UserMessage />;
                }
                return (
                  <React.Suspense
                    fallback={
                      <div
                        role="status"
                        aria-label="Loading message"
                        className="my-4 flex min-h-12 items-center gap-2 rounded-xl border border-sky-border/50 bg-muted/20 px-4 text-cyan-700 dark:text-cyan-300"
                      >
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span className="text-xs">Loading response…</span>
                      </div>
                    }
                  >
                    <AssistantMessage />
                  </React.Suspense>
                );
              }}
            </ThreadPrimitive.Messages>
          </div>
        </ThreadPrimitive.If>
      </ThreadPrimitive.Viewport>

      {!isEmpty && (
        <ThreadPrimitive.ScrollToBottom
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 grid size-8 place-items-center rounded-full border border-sky-border bg-card/95 shadow-md text-primary backdrop-blur hover:bg-muted/80 transition-colors cursor-pointer disabled:hidden"
          title="Jump to latest message"
          aria-label="Jump to latest message"
        >
          <ArrowDown className="h-4 w-4" />
        </ThreadPrimitive.ScrollToBottom>
      )}
    </ThreadPrimitive.Root>
  );
}

export default ChatThread;
