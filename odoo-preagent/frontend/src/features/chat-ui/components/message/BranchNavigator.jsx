import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function BranchNavigator({
  currentBranch = 0,
  totalBranches = 1,
  onSwitchBranch,
  className,
}) {
  if (totalBranches <= 1) return null;

  return (
    <div
      className={`inline-flex items-center gap-1 rounded-lg bg-muted/40 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground border border-sky-border/40 ${
        className || ""
      }`}
    >
      <button
        type="button"
        disabled={currentBranch <= 0}
        onClick={() => onSwitchBranch(currentBranch - 1)}
        className="rounded p-0.5 hover:bg-muted/80 hover:text-foreground disabled:opacity-30 transition-colors"
        title="Previous response"
        aria-label="Previous response"
      >
        <ChevronLeft className="h-3 w-3" />
      </button>

      <span className="font-mono text-[10px] px-1 select-none">
        {currentBranch + 1} / {totalBranches}
      </span>

      <button
        type="button"
        disabled={currentBranch >= totalBranches - 1}
        onClick={() => onSwitchBranch(currentBranch + 1)}
        className="rounded p-0.5 hover:bg-muted/80 hover:text-foreground disabled:opacity-30 transition-colors"
        title="Next response"
        aria-label="Next response"
      >
        <ChevronRight className="h-3 w-3" />
      </button>
    </div>
  );
}
