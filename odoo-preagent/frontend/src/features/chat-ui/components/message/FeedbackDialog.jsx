import React, { useId, useState } from "react";
import { ThumbsUp, ThumbsDown } from "lucide-react";
import { Dialog } from "../ui/Dialog";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";

export function FeedbackDialog({
  isOpen,
  onClose,
  type = "up", // "up" | "down"
  onSubmit,
  saving = false,
}) {
  const commentId = useId();
  const [selectedTags, setSelectedTags] = useState([]);
  const [comment, setComment] = useState("");

  const isPositive = type === "up";

  const positiveTags = [
    "Accurate ERP Data",
    "Clear & Concise",
    "Detailed Reasoning",
    "Helpful Action Preview",
    "Great Operational Insight",
  ];

  const negativeTags = [
    "Factually Inaccurate",
    "Too Wordy",
    "Ignored Prompt Context",
    "Formatting Error",
    "Unhelpful Recommendation",
    "Other",
  ];

  const availableTags = isPositive ? positiveTags : negativeTags;

  const toggleTag = (tag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async () => {
    const saved = await onSubmit?.({
      type,
      tags: selectedTags,
      comment: comment.trim(),
      timestamp: new Date().toISOString(),
    });
    if (saved === false) return;
    setSelectedTags([]);
    setComment("");
    onClose();
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={isPositive ? "Provide Positive Feedback" : "Help Us Improve"}
      description={
        isPositive
          ? "What did you like about this response?"
          : "What was wrong? Reasons and comments are optional. Your feedback is linked to this reply."
      }
    >
      <div className="space-y-4">
        {/* Rating Banner */}
        <div className="flex items-center gap-2">
          {isPositive ? (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
              <ThumbsUp className="h-4 w-4" />
              <span>Helpful Response</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-400">
              <ThumbsDown className="h-4 w-4" />
              <span>Needs Improvement</span>
            </div>
          )}
        </div>

        {/* Tag Pills */}
        <div className="flex flex-wrap gap-1.5">
          {availableTags.map((tag) => {
            const isSelected = selectedTags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
              disabled={saving}
              aria-pressed={isSelected}
                onClick={() => toggleTag(tag)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors border",
                  isSelected
                    ? isPositive
                      ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/40"
                      : "bg-rose-500/20 text-rose-400 border-rose-500/40"
                    : "bg-muted/40 text-slate-700 dark:text-cyan-300 border-sky-border/40 hover:bg-muted/70"
                )}
              >
                {tag}
              </button>
            );
          })}
        </div>

        {/* Optional text notes */}
        <div>
          <label htmlFor={commentId} className="block text-xs font-medium text-slate-700 dark:text-cyan-300 mb-1">
            Additional comments (optional)
          </label>
          <textarea
            id={commentId}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            disabled={saving}
            maxLength={1000}
            placeholder="Tell us what stood out..."
            rows={3}
            className="w-full rounded-xl border border-sky-border bg-muted/20 p-2.5 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          />
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={isPositive ? "default" : "danger"}
            size="sm"
            onClick={handleSubmit}
            loading={saving}
          >
            Submit Feedback
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
