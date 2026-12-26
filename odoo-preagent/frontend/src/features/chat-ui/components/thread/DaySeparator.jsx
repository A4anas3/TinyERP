import React from "react";

export function DaySeparator({ dateLabel, className }) {
  if (!dateLabel) return null;

  return (
    <div className={`relative flex items-center justify-center my-6 select-none ${className || ""}`}>
      <div className="absolute inset-0 flex items-center">
        <div className="w-full border-t border-sky-border/40" />
      </div>
      <div className="relative rounded-full bg-card px-3 py-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground border border-sky-border/40 shadow-2xs">
        {dateLabel}
      </div>
    </div>
  );
}
