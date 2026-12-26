import React from "react";
import {
  MessagePrimitive,
  ActionBarPrimitive,
  ErrorPrimitive,
  AuiIf,
} from "@assistant-ui/react";
import { Quote, User, Copy, Check, AlertCircle } from "lucide-react";
import { ComposerAttachmentChip } from "../composer/ComposerAttachments";
import { AuthChatImage } from "./AuthChatImage";
import { TextWithLinks } from "../ui/MarkdownLink";
import { cn } from "../../lib/utils";

function UserAttachmentPreview({ attachment }) {
  return <ComposerAttachmentChip attachment={attachment} showRemove={false} variant="message" />;
}

export function UserMessage({ className }) {
  return (
    <MessagePrimitive.Root
      className={cn(
        "group relative flex justify-end gap-2 sm:gap-2.5 my-3.5 w-full max-w-full min-w-0",
        className
      )}
    >
      <div className="flex flex-1 min-w-0 flex-col items-end sm:flex-initial sm:max-w-[78%]">
        {/* Official Assistant-UI Message Quote Element */}
        <MessagePrimitive.Quote>
          {(quoteInfo) =>
            quoteInfo?.text ? (
              <div className="mb-1.5 flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-foreground/90 max-w-full min-w-0">
                <Quote className="h-3.5 w-3.5 shrink-0 text-emerald-400 mt-0.5" />
                <p className="min-w-0 flex-1 truncate italic text-[11px] font-sans">
                  "{quoteInfo.text}"
                </p>
              </div>
            ) : null
          }
        </MessagePrimitive.Quote>

        {/* User Attachments */}
        <div className="flex flex-wrap justify-end gap-2 empty:hidden mb-1.5">
          <MessagePrimitive.Attachments
            components={{
              Image: UserAttachmentPreview,
              Document: UserAttachmentPreview,
              File: UserAttachmentPreview,
              Attachment: UserAttachmentPreview,
            }}
          />
        </div>

        {/* Persisted / Hydrated Image Parts (shown above bubble on reload/history) */}
        <div className="flex flex-wrap justify-end gap-2 empty:hidden mb-1.5">
          <MessagePrimitive.Parts>
            {({ part }) => {
              if (part.type === "image") {
                return (
                  <AuthChatImage
                    src={part.image}
                    alt={part.filename || "Uploaded image"}
                    className="h-28 w-28 sm:h-32 sm:w-32 min-h-0 min-w-0 max-w-none rounded-2xl"
                    thumbClassName="h-28 w-28 sm:h-32 sm:w-32 object-cover"
                  />
                );
              }
              return null;
            }}
          </MessagePrimitive.Parts>
        </div>

        {/* User Message Text Bubble */}
        <div className="relative w-fit max-w-full min-w-0 rounded-2xl bg-[#fbb6ce] border border-pink-300/60 px-4 py-2 text-sm text-slate-900 dark:bg-rose-500/20 dark:border-rose-400/35 dark:text-rose-300 shadow-2xs leading-relaxed select-text font-sans break-words [word-break:break-word] [overflow-wrap:anywhere]">
          <MessagePrimitive.Parts>
            {({ part }) => {
              if (part.type === "text") {
                return (
                  <div className="min-w-0 max-w-full whitespace-pre-wrap break-words [word-break:break-word] [overflow-wrap:anywhere]">
                    <TextWithLinks text={part.text} />
                  </div>
                );
              }
              return null;
            }}
          </MessagePrimitive.Parts>
        </div>

        {/* Accessible User Message Error Display */}
        <MessagePrimitive.Error>
          <ErrorPrimitive.Root
            role="alert"
            className="mt-1.5 flex max-w-full min-w-0 items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-rose-300 text-xs"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
            <ErrorPrimitive.Message className="flex-1 min-w-0 leading-snug break-words [word-break:break-word] [overflow-wrap:anywhere]" />
          </ErrorPrimitive.Root>
        </MessagePrimitive.Error>

        {/* User Action Bar: fixed min-height reserves space so hover/copy/edit never shifts layout */}
        <div className="mt-1 flex min-h-7 items-center justify-end">
          <ActionBarPrimitive.Root
            hideWhenRunning
            className="flex items-center gap-1 text-muted-foreground opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity duration-150"
          >
            <ActionBarPrimitive.Copy
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors cursor-pointer"
              title="Copy"
              aria-label="Copy message"
            >
              <AuiIf condition={(s) => s.message.isCopied}>
                <Check size={13} className="text-emerald-500 dark:text-emerald-400" />
              </AuiIf>
              <AuiIf condition={(s) => !s.message.isCopied}>
                <Copy size={13} />
              </AuiIf>
            </ActionBarPrimitive.Copy>
          </ActionBarPrimitive.Root>
        </div>
      </div>

      {/* User Avatar */}
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-muted/60 text-muted-foreground border border-sky-border/40 text-xs mt-0.5 shadow-2xs">
        <User size={15} />
      </div>
    </MessagePrimitive.Root>
  );
}

export default UserMessage;
