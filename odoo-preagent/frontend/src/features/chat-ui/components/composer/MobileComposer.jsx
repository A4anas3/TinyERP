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
import {
  ComposerAttachmentsRow,
  AddAttachmentButton,
} from "./ComposerAttachments";
import { FollowUpActions, FollowUpTray } from "./FollowUps";
import { VoiceActions } from "./VoiceActions";
import { ModelSelectorPopover } from "./ModelSelectorPopover";
import { cn } from "../../lib/utils";

/**
 * MobileComposer: Claude/ChatGPT-inspired two-row mobile composer using official @assistant-ui/react primitives.
 * Full-width auto-growing input on top prevents text squishing on narrow viewports;
 * single + menu button, model pill, dictation, and send/stop sit cleanly underneath.
 */
export function MobileComposer({
  controls,
  placeholder = "Message TinyERP Copilot...",
  selectedModel = "high",
  onSelectModel,
  className,
}) {
  return (
    <div
      data-slot="mobile-composer"
      className={cn(
        "w-full bg-background/95 backdrop-blur-md px-2 pt-1 pb-2",
        className
      )}
    >
      <ComposerPrimitive.AttachmentDropzone asChild>
        <ComposerPrimitive.Root
          onSubmit={controls.submit}
          onKeyDownCapture={controls.keyDown}
          data-slot="mobile-composer-root"
          className={cn(
            paper,
            "flex w-full flex-col gap-1.5 p-2 shadow-xl transition-all data-[dragging=true]:border-emerald-500 data-[dragging=true]:ring-2 data-[dragging=true]:ring-emerald-500/60"
          )}
        >
          {/* Quoting context preview */}
          <ComposerPrimitive.Quote
            data-slot="composer-quote"
            className="mx-0.5 flex items-center justify-between gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs"
          >
            <div className="flex items-start gap-2 min-w-0">
              <Quote className="h-3.5 w-3.5 shrink-0 text-emerald-400 mt-0.5" />
              <div className="min-w-0">
                <span className="block text-[9px] font-semibold uppercase tracking-wider text-emerald-400">
                  Quoting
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

          {/* Staged attachments preview */}
          <FollowUpTray controls={controls} />
          <ComposerAttachmentsRow />

          {/* Live partial dictation transcript banner */}
          <AuiIf condition={(s) => s.composer.dictation != null}>
            <div className="mx-0.5 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs text-rose-300">
              <Mic className="h-3.5 w-3.5 animate-pulse text-rose-400 shrink-0" />
              <span className="font-mono text-[10px] uppercase font-bold text-rose-400">Listening:</span>
              <p className="truncate italic font-sans text-xs">
                <ComposerPrimitive.DictationTranscript />
              </p>
            </div>
          </AuiIf>

          {/* Full-width Auto-Resizing Input (never squished on narrow mobile screens) */}
          <ComposerPrimitive.Input
            data-slot="mobile-composer-input"
            minRows={1}
            maxRows={6}
            placeholder={controls.running ? "Add a correction or queue a follow-up..." : placeholder}
            unstable_insertNewlineOnTouchEnter
            className="placeholder:text-muted-foreground/60 min-h-[28px] max-h-40 w-full resize-none bg-transparent px-2.5 pt-1.5 pb-1 text-[16px] leading-6 outline-none text-foreground"
          />

          {/* Bottom Toolbar: Single (+) options menu + Model selector on left, Mic + Send/Stop on right */}
          <div data-slot="mobile-composer-toolbar" className="flex items-center justify-between gap-2 px-0.5 pt-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <AddAttachmentButton
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-sky-border/60 bg-muted/50 text-foreground hover:bg-muted/80"
              />
              {(!controls.running || controls.isEmpty) && (
                <ModelSelectorPopover
                  compact
                  selectedModel={selectedModel}
                  onSelectModel={onSelectModel}
                />
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <VoiceActions mobile />
              <FollowUpActions controls={controls} />

              {/* Thumb-sized Send / Stop Button */}
              <AuiIf condition={(s) => !s.thread.isRunning}>
                <ComposerPrimitive.Send
                  data-slot="mobile-composer-send"
                  aria-label="Send message"
                  className={cn(
                    inkButton,
                    "flex size-9 shrink-0 items-center justify-center rounded-full"
                  )}
                  title="Send message"
                >
                  <ArrowUp className="size-4 stroke-[2.5]" />
                </ComposerPrimitive.Send>
              </AuiIf>

              <AuiIf condition={(s) => s.thread.isRunning}>
                <ComposerPrimitive.Cancel
                  data-slot="mobile-composer-cancel"
                  aria-label="Stop generating"
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-foreground text-background shadow-md active:scale-95 transition-all cursor-pointer"
                  title="Stop generating"
                >
                  <Square className="size-3.5 fill-current" />
                </ComposerPrimitive.Cancel>
              </AuiIf>
            </div>
          </div>
        </ComposerPrimitive.Root>
      </ComposerPrimitive.AttachmentDropzone>

      {/* Safety notice */}
      <div className="mobile-composer-note pt-1.5 text-center">
        <span className="text-[10px] text-muted-foreground/60 select-none">
          TinyERP Copilot can make mistakes. Verify critical ERP figures before approving actions.
        </span>
      </div>
    </div>
  );
}

export default MobileComposer;
