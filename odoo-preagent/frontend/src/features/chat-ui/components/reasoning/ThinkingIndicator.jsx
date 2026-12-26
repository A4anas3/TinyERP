import React, { useState, useEffect } from "react";
import { Sparkles } from "lucide-react";
import { formatDuration } from "../../lib/utils";

export function ThinkingIndicator({ status = "Generating response", startTime, isStreaming = true }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!startTime || !isStreaming) return;

    const interval = setInterval(() => {
      setElapsed(Date.now() - startTime);
    }, 100);

    return () => clearInterval(interval);
  }, [startTime, isStreaming]);

  return (
    <div className="flex items-center gap-2.5 py-2 px-1 text-xs">
      <div className="relative flex h-5 w-5 items-center justify-center">
        <span className="absolute h-full w-full animate-ping rounded-full bg-emerald-400/30 opacity-75" />
        <span className="relative flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
          <Sparkles className="h-2.5 w-2.5 animate-spin" style={{ animationDuration: "3s" }} />
        </span>
      </div>

      <div className="flex items-center gap-2 font-medium">
        <span className="text-emerald-400 dark:text-emerald-300">
          {status}…
        </span>
        {startTime && (
          <span className="rounded-md bg-muted/60 px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
            {formatDuration(elapsed)}
          </span>
        )}
      </div>
    </div>
  );
}
