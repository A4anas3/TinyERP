import React from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";

export function ErrorStateCard({
  message = "An unexpected error occurred while generating the response.",
  onRetry,
  className,
}) {
  return (
    <div
      className={cn(
        "my-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-300",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
          <div>
            <h4 className="font-semibold text-rose-400">Generation Failed</h4>
            <p className="mt-0.5 text-[11px] text-rose-300/90 leading-relaxed">
              {message}
            </p>
          </div>
        </div>

        {onRetry && (
          <Button
            variant="outline"
            size="xs"
            onClick={onRetry}
            className="border-rose-500/30 text-rose-300 hover:bg-rose-500/20 shrink-0"
          >
            <RotateCcw className="h-3 w-3 mr-1" />
            <span>Retry</span>
          </Button>
        )}
      </div>
    </div>
  );
}
