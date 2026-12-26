import React, { useState } from "react";
import { Terminal, Copy, Check } from "lucide-react";
import { copyToClipboard, cn } from "../../lib/utils";

export function TerminalOutput({
  command = "python -m tinyerp.agent --eval",
  output = "",
  exitCode = 0,
  className,
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const fullText = `$ ${command}\n${output}`;
    const success = await copyToClipboard(fullText);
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
      {/* Terminal Title Bar */}
      <div className="flex items-center justify-between border-b border-sky-border bg-muted/40 px-3.5 py-2">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
          </div>
          <div className="ml-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Terminal className="h-3 w-3 text-cyan-400" />
            <span>Terminal</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {exitCode === 0 ? (
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
              exit 0
            </span>
          ) : (
            <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-400">
              exit {exitCode}
            </span>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted/70 hover:text-primary"
            title="Copy terminal contents"
          >
            {copied ? (
              <Check className="h-3 w-3 text-emerald-400" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
          </button>
        </div>
      </div>

      {/* Terminal Body */}
      <div className="code-scroll-area p-3.5 space-y-1.5 max-h-64">
        {command && (
          <div className="flex items-center gap-2 text-emerald-400 font-semibold text-xs">
            <span className="text-cyan-400 select-none">$</span>
            <span>{command}</span>
          </div>
        )}
        <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-primary">
          {output}
        </pre>
      </div>
    </div>
  );
}
