import React from "react";
import {
  ComposerPrimitive,
  AuiIf,
} from "@assistant-ui/react";
import {
  ArrowUp,
  Square,
  Quote,
  X,
  Mic,
} from "lucide-react";
import { paper, inkButton } from "./surfaces";
import { ModelSelectorPopover } from "./ModelSelectorPopover";
import { cn } from "../../lib/utils";

import {
  ComposerAttachmentsRow,
  AddAttachmentButton,
} from "./ComposerAttachments";
import { FollowUpActions, FollowUpTray } from "./FollowUps";
import { VoiceActions } from "./VoiceActions";
import { useFollowUps } from "./useFollowUps";
import { MobileComposer } from "./MobileComposer";

/**
 * ChatComposer: Official assistant-ui Unified Composer element
 * Seamlessly adapts between Desktop Unified Composer and Mobile Bottom-Sheet Composer.
 */
export function ChatComposer({
  placeholder = "Message TinyERP Copilot...",
  activeRun,
  isMobile = false,
  selectedModel = "high",
  onSelectModel,
  className,
}) {
  const controls = useFollowUps(activeRun);
  if (isMobile) {
    return (
      <MobileComposer
        controls={controls}
        placeholder={placeholder}
        selectedModel={selectedModel}
        onSelectModel={onSelectModel}
        className={className}
      />
    );
  }

  return (
    <div
      data-slot="composer"
      className={cn("relative w-full max-w-[calc(var(--chat-column)+2rem)] mx-auto px-3 sm:px-4 pb-3 sm:pb-4", className)}
    >
      {/* Official Assistant-UI Dropzone and Composer Root */}
      <ComposerPrimitive.AttachmentDropzone asChild>
        <ComposerPrimitive.Root
          onSubmit={controls.submit}
          onKeyDownCapture={controls.keyDown}
          data-slot="composer-bar"
          className={cn(
            paper,
            "flex w-full flex-col gap-1.5 p-2.5 transition-all data-[dragging=true]:border-emerald-500 data-[dragging=true]:ring-2 data-[dragging=true]:ring-emerald-500/60"
          )}
        >
          {/* data-slot="composer-quote": Official Assistant-UI Composer Quote Element */}
          <ComposerPrimitive.Quote
            data-slot="composer-quote"
            className="mx-1 mt-1 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <Quote className="h-3.5 w-3.5 shrink-0 text-emerald-400 mt-0.5" />
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                  Quoting context
                </span>
                <p className="truncate text-foreground/85 italic font-sans text-xs">
                  "<ComposerPrimitive.QuoteText />"
                </p>
              </div>
            </div>

            <ComposerPrimitive.QuoteDismiss
              className="shrink-0 rounded-lg p-1 text-muted-foreground hover:bg-muted/80 hover:text-foreground transition-colors cursor-pointer"
              title="Dismiss quote"
            >
              <X className="h-3.5 w-3.5" />
            </ComposerPrimitive.QuoteDismiss>
          </ComposerPrimitive.Quote>

          {/* data-slot="composer-attachments": Staged Files */}
          <FollowUpTray controls={controls} />
          <ComposerAttachmentsRow />

          {/* data-slot="composer-dictation": Live Partial Dictation Transcript */}
          <AuiIf condition={(s) => s.composer.dictation != null}>
            <div className="mx-1 mt-1 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300">
              <Mic className="h-3.5 w-3.5 animate-pulse text-rose-400 shrink-0" />
              <span className="font-mono text-[10px] uppercase font-bold text-rose-400">Listening:</span>
              <p className="truncate italic font-sans text-xs">
                <ComposerPrimitive.DictationTranscript />
              </p>
            </div>
          </AuiIf>

          {/* data-slot="composer-input": Official Assistant-UI Auto-resizing Input */}
          <ComposerPrimitive.Input
            data-slot="composer-input"
            minRows={1}
            maxRows={8}
            autoFocus
            placeholder={controls.running ? "Add a correction or queue a follow-up..." : placeholder}
            className="placeholder:text-muted-foreground/60 min-h-11 w-full resize-none bg-transparent px-3 text-[14.5px] outline-none leading-relaxed text-foreground max-h-48"
          />

          {/* data-slot="composer-toolbar": Toolbar Underneath */}
          <div data-slot="composer-toolbar" className="flex items-center justify-between gap-2 px-1 pt-1">
            {/* Left side: Single + options trigger (Upload, Camera, Commands) & Model Selector */}
            <div className="flex items-center gap-1.5 min-w-0">
              {/* data-slot="composer-attach": Official Assistant-UI Composer Options Button */}
              <AddAttachmentButton className="size-8 rounded-full border border-sky-border/60 bg-muted/50 text-foreground hover:bg-muted/80" />

              {/* Model selection (High / Low) synced with Assistant-UI composer.runConfig */}
              <ModelSelectorPopover
                selectedModel={selectedModel}
                onSelectModel={onSelectModel}
              />
            </div>

            {/* Right side: Voice and Send/Stop actions */}
            <div data-slot="composer-actions" className="flex items-center gap-1.5 shrink-0">

              <VoiceActions />
              <FollowUpActions controls={controls} />

              {/* Official Assistant-UI Send and Stop (AuiIf Swapping) */}
              <AuiIf condition={(s) => !s.thread.isRunning}>
                <ComposerPrimitive.Send
                  data-slot="composer-send"
                  aria-label="Send message"
                  className={cn(inkButton, "grid size-8 place-items-center rounded-full")}
                  title="Send message (Enter)"
                >
                  <ArrowUp className="size-4 stroke-[2.5]" />
                </ComposerPrimitive.Send>
              </AuiIf>

              <AuiIf condition={(s) => s.thread.isRunning}>
                <ComposerPrimitive.Cancel
                  data-slot="composer-cancel"
                  aria-label="Stop generating"
                  className={cn(
                    "grid size-8 place-items-center rounded-full bg-foreground text-background hover:opacity-85 transition-opacity shadow-sm active:scale-95 cursor-pointer"
                  )}
                  title="Stop generating"
                >
                  <Square className="size-3 fill-current" />
                </ComposerPrimitive.Cancel>
              </AuiIf>
            </div>
          </div>
        </ComposerPrimitive.Root>
      </ComposerPrimitive.AttachmentDropzone>

      <div className="mt-1.5 text-center">
        <span className="text-[10px] text-muted-foreground/60 select-none">
          TinyERP Copilot can make mistakes. Verify critical ERP figures before approving actions.
        </span>
      </div>
    </div>
  );
}

export default ChatComposer;
