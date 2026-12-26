import React, { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn, copyToClipboard } from "../../lib/utils";

export function CodeBlock({ language = "text", code = "", className }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const success = await copyToClipboard(code);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const cleanLang = (language || "text").toLowerCase().replace(/^language-/, "");

  return (
    <div
      className={cn(
        "my-3 overflow-hidden rounded-xl border border-sky-border bg-card font-mono text-xs shadow-sm",
        className
      )}
    >
      {/* Code Header Bar */}
      <div className="flex items-center justify-between border-b border-sky-border bg-muted/40 px-4 py-2 text-[11px] text-muted-foreground">
        <span className="font-semibold uppercase tracking-wider text-emerald-400">
          {cleanLang}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-primary transition-colors hover:bg-muted/70 hover:text-emerald-700 dark:hover:text-emerald-300"
          title="Copy code to clipboard"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span className="text-[11px] font-medium text-emerald-400">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span className="text-[11px]">Copy code</span>
            </>
          )}
        </button>
      </div>

      {/* Code Content */}
      <div className="code-scroll-area p-4">
        <pre className="m-0 whitespace-pre-wrap break-words leading-relaxed text-primary">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
}
