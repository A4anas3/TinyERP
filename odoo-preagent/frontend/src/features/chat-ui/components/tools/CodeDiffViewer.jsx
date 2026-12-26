import React, { useState } from "react";
import { GitCommit, Copy, Check } from "lucide-react";
import { copyToClipboard, cn } from "../../lib/utils";

export function CodeDiffViewer({
  fileName = "diff.patch",
  diffContent = "",
  className,
}) {
  const [copied, setCopied] = useState(false);

  const lines = (diffContent || "").split("\n");

  const handleCopy = async () => {
    const success = await copyToClipboard(diffContent);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className={cn(
        "my-3 overflow-hidden rounded-xl border border-sky-border bg-card shadow-sm font-mono text-xs",
        className
      )}
    >
      {/* Diff Header */}
      <div className="flex items-center justify-between border-b border-sky-border bg-muted/40 px-3.5 py-2">
        <div className="flex items-center gap-2">
          <GitCommit className="h-3.5 w-3.5 text-cyan-400" />
          <span className="truncate text-[11px] font-semibold text-primary">
            {fileName}
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted/70 hover:text-primary"
          title="Copy diff"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy diff</span>
            </>
          )}
        </button>
      </div>

      {/* Diff Lines */}
      <div className="code-scroll-area p-3 max-h-72">
        <pre className="m-0 leading-snug font-mono text-[11px]">
          {lines.map((line, idx) => {
            const isAddition = line.startsWith("+");
            const isDeletion = line.startsWith("-");
            const isHunk = line.startsWith("@@");

            return (
              <div
                key={idx}
                className={cn(
                  "flex items-center px-2 py-0.5 rounded-sm select-text",
                  isAddition && "bg-emerald-500/15 text-emerald-300",
                  isDeletion && "bg-rose-500/15 text-rose-300",
                  isHunk && "bg-cyan-500/10 py-1 font-semibold text-cyan-700 dark:text-cyan-300",
                  !isAddition && !isDeletion && !isHunk && "text-muted-foreground"
                )}
              >
                <span className="w-5 shrink-0 select-none opacity-60">
                  {isAddition ? "+" : isDeletion ? "-" : " "}
                </span>
                <span className="whitespace-pre">{line.replace(/^[+-]/, "")}</span>
              </div>
            );
          })}
        </pre>
      </div>
    </div>
  );
}
