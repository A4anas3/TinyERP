import React, { useState } from "react";
import {
  Copy,
  Check,
  RotateCcw,
  ThumbsUp,
  ThumbsDown,
  ChevronDown,
  Sparkles,
} from "lucide-react";
import { BranchNavigator } from "./BranchNavigator";
import { FeedbackDialog } from "./FeedbackDialog";
import { DropdownMenu } from "../ui/DropdownMenu";
import { AvailableModels } from "../../types";
import { copyToClipboard } from "../../lib/utils";

export function MessageActions({
  content = "",
  currentBranch = 0,
  totalBranches = 1,
  onSwitchBranch,
  onRegenerate,
  onFeedback,
  confidence,
  className,
}) {
  const [copied, setCopied] = useState(false);
  const [feedbackModal, setFeedbackModal] = useState({ isOpen: false, type: "up" });
  const [userVote, setUserVote] = useState(null); // "up" | "down"

  const handleCopy = async () => {
    const success = await copyToClipboard(content);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleThumbClick = (type) => {
    setUserVote(type);
    setFeedbackModal({ isOpen: true, type });
  };

  const regenerateMenuItems = AvailableModels.map((m) => ({
    label: `Regenerate with ${m.name}`,
    badge: m.badge,
    onClick: () => onRegenerate && onRegenerate(m.id),
  }));

  return (
    <div className={`flex flex-wrap items-center gap-1.5 pt-2 text-xs text-muted-foreground ${className || ""}`}>
      {/* Branch Navigator if multiple versions */}
      <BranchNavigator
        currentBranch={currentBranch}
        totalBranches={totalBranches}
        onSwitchBranch={onSwitchBranch}
      />

      {/* Copy Response Button */}
      <button
        type="button"
        onClick={handleCopy}
        className="flex items-center gap-1 rounded-lg p-1.5 hover:bg-muted/60 hover:text-foreground transition-colors"
        title="Copy response"
        aria-label="Copy response"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-400" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </button>

      {/* Regenerate Action Menu */}
      {onRegenerate && (
        <DropdownMenu
          trigger={
            <button
              type="button"
              className="flex items-center gap-1 rounded-lg p-1.5 hover:bg-muted/60 hover:text-foreground transition-colors"
              title="Regenerate response"
              aria-label="Regenerate response"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <ChevronDown className="h-2.5 w-2.5 opacity-60" />
            </button>
          }
          items={regenerateMenuItems}
          align="left"
        />
      )}

      {/* Thumbs Up */}
      <button
        type="button"
        onClick={() => handleThumbClick("up")}
        className={`rounded-lg p-1.5 hover:bg-muted/60 hover:text-emerald-400 transition-colors ${
          userVote === "up" ? "text-emerald-400 bg-emerald-500/10" : ""
        }`}
        title="Helpful response"
        aria-label="Helpful response"
      >
        <ThumbsUp className="h-3.5 w-3.5" />
      </button>

      {/* Thumbs Down */}
      <button
        type="button"
        onClick={() => handleThumbClick("down")}
        className={`rounded-lg p-1.5 hover:bg-muted/60 hover:text-rose-400 transition-colors ${
          userVote === "down" ? "text-rose-400 bg-rose-500/10" : ""
        }`}
        title="Report issue"
        aria-label="Report issue"
      >
        <ThumbsDown className="h-3.5 w-3.5" />
      </button>

      {/* Backend Confidence Score if present */}
      {confidence != null && (
        <span className="ml-auto inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400 border border-emerald-500/20">
          <Sparkles className="h-2.5 w-2.5" />
          <span>{Math.round(confidence * 100)}% Confidence</span>
        </span>
      )}

      {/* Feedback Dialog */}
      <FeedbackDialog
        isOpen={feedbackModal.isOpen}
        onClose={() => setFeedbackModal((prev) => ({ ...prev, isOpen: false }))}
        type={feedbackModal.type}
        onSubmit={onFeedback}
      />
    </div>
  );
}
