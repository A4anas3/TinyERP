import React, { useContext, useEffect, useRef, useState } from "react";
import {
  ThreadListItemMorePrimitive,
  ThreadListItemPrimitive,
  useAui,
  useAuiState,
} from "@assistant-ui/react";
import { Loader2, MessageSquare, MoreHorizontal, Edit2, Trash2, Check, X } from "lucide-react";
import { cn, formatTimestamp } from "../../lib/utils";
import { SidebarSelectContext } from "./sidebarSelectContext";

function getModuleTrack(title = "") {
  const value = title.toLowerCase();
  if (/\b(po|purchase|procurement)\b/.test(value)) return "Procurement";
  if (/\b(invoice|aging|finance|gst|kpi)\b/.test(value)) return "Finance";
  if (/\b(inventory|stock|sku|warehouse)\b/.test(value)) return "Inventory";
  if (/\b(order|shipment|tracking|delivery)\b/.test(value)) return "Orders";
  return "ERP";
}

export function ConversationItem({ className }) {
  const aui = useAui();
  const onAfterSelect = useContext(SidebarSelectContext);

  const itemId = useAuiState((s) => s.threadListItem.id);
  const rawTitle = useAuiState((s) => s.threadListItem.title);
  const isRunning = useAuiState((s) => s.threadListItem.isRunning);
  const isActive = useAuiState((s) => s.threads.mainThreadId === s.threadListItem.id);
  const createdAt = useAuiState(
    (s) => s.threadListItem.custom?.createdAt || s.threadListItem.lastMessageAt
  );

  const title = (rawTitle || "").trim() || "Candidate Introduction & Guidance";
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(title);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing]);

  useEffect(() => {
    if (!isEditing) setEditTitle(title);
  }, [title, isEditing]);

  const handleSaveRename = (event) => {
    event?.stopPropagation();
    const nextTitle = editTitle.trim();
    if (!nextTitle) return;
    aui.threadListItem.rename(nextTitle);
    setIsEditing(false);
  };

  const handleCancelRename = (event) => {
    event?.stopPropagation();
    setEditTitle(title);
    setIsEditing(false);
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      handleSaveRename(event);
    }
    if (event.key === "Escape") handleCancelRename(event);
  };

  return (
    <ThreadListItemPrimitive.Root
      key={itemId}
      className={cn(
        "erp-session-row group flex min-h-12 items-center gap-1 rounded-lg border border-transparent px-1.5 transition-colors duration-150",
        isActive && "erp-session-row-active",
        className
      )}
    >
      {isEditing ? (
        <div className="flex min-w-0 flex-1 items-center gap-1.5 py-1">
          <input
            ref={inputRef}
            type="text"
            value={editTitle}
            maxLength={100}
            onChange={(event) => setEditTitle(event.target.value)}
            onKeyDown={handleKeyDown}
            aria-label="Session title"
            className="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1.5 text-[12px] text-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <button
            type="button"
            onClick={handleSaveRename}
            disabled={!editTitle.trim()}
            className="erp-icon-button flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-emerald-600 transition-colors hover:bg-emerald-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-emerald-400"
            aria-label="Save session name"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleCancelRename}
            className="erp-icon-button flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="Cancel rename"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <>
          <ThreadListItemPrimitive.Trigger
            onClick={() => onAfterSelect?.()}
            aria-pressed={isActive}
            aria-busy={isRunning}
            title={isRunning ? `${title} (Generating...)` : title}
            className="erp-session-select flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-1.5 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
          >
            {isRunning ? (
              <Loader2
                className="h-4 w-4 shrink-0 animate-spin text-primary dark:text-cyan-400"
                aria-hidden="true"
              />
            ) : (
              <MessageSquare
                className={cn(
                  "h-4 w-4 shrink-0",
                  isActive ? "text-primary" : "text-muted-foreground"
                )}
                aria-hidden="true"
              />
            )}
            <span className="min-w-0 flex-1">
              <span
                className={cn(
                  "block truncate text-[12px] font-medium",
                  isActive ? "text-primary" : "text-primary/85"
                )}
              >
                <ThreadListItemPrimitive.Title fallback="Candidate Introduction & Guidance" />
              </span>
              <div className="flex items-center gap-1.5 mt-0.5">
                {isRunning ? (
                  <span
                    role="status"
                    className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse"
                      aria-hidden="true"
                    />
                    Generating...
                  </span>
                ) : (
                  <>
                    <span
                      className={cn(
                        "block text-[9px] font-semibold uppercase tracking-[0.1em]",
                        isActive ? "text-primary/75" : "text-muted-foreground"
                      )}
                    >
                      {getModuleTrack(title)}
                    </span>
                    {createdAt && (
                      <>
                        <span className="text-[9px] text-muted-foreground/60">•</span>
                        <span className="text-[10px] text-muted-foreground/75 tabular-nums">
                          {formatTimestamp(createdAt)}
                        </span>
                      </>
                    )}
                  </>
                )}
              </div>
            </span>
          </ThreadListItemPrimitive.Trigger>

          <div className="shrink-0 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
            <ThreadListItemMorePrimitive.Root>
              <ThreadListItemMorePrimitive.Trigger asChild>
                <button
                  type="button"
                  className="erp-icon-button flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/70 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                  title="Session options"
                  aria-label={"Options for " + title}
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </button>
              </ThreadListItemMorePrimitive.Trigger>
              <ThreadListItemMorePrimitive.Content
                side="bottom"
                align="end"
                sideOffset={4}
                className="z-[60] min-w-[12rem] rounded-xl border border-sky-border bg-card p-1.5 text-foreground shadow-xl"
              >
                <ThreadListItemMorePrimitive.Item
                  onSelect={() => setIsEditing(true)}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-foreground outline-none transition-colors hover:bg-muted/60 focus:bg-muted/60 dark:hover:bg-muted/40"
                >
                  <Edit2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span>Rename session</span>
                </ThreadListItemMorePrimitive.Item>
                <ThreadListItemMorePrimitive.Separator className="my-1 h-px bg-sky-border/50" />
                <ThreadListItemPrimitive.Delete asChild>
                  <ThreadListItemMorePrimitive.Item
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 outline-none transition-colors hover:bg-rose-500/10 focus:bg-rose-500/10 dark:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Delete session</span>
                  </ThreadListItemMorePrimitive.Item>
                </ThreadListItemPrimitive.Delete>
              </ThreadListItemMorePrimitive.Content>
            </ThreadListItemMorePrimitive.Root>
          </div>
        </>
      )}
    </ThreadListItemPrimitive.Root>
  );
}
