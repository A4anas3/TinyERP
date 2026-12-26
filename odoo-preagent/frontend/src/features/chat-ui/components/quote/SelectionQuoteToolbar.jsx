import React from "react";
import { SelectionToolbarPrimitive } from "@assistant-ui/react";
import { Quote } from "lucide-react";

/**
 * SelectionQuoteToolbar: Official @assistant-ui/react Quote Element implementation.
 * https://www.assistant-ui.com/elements/quote
 * Uses SelectionToolbarPrimitive.Root and SelectionToolbarPrimitive.Quote.
 */
export function SelectionQuoteToolbar() {
  return (
    <SelectionToolbarPrimitive.Root className="floating-quote-toolbar flex items-center gap-1 rounded-xl border border-sky-border/80 bg-slate-900/95 dark:bg-slate-900/95 px-1.5 py-1 shadow-xl backdrop-blur-md text-foreground z-50 animate-in fade-in zoom-in-95 duration-150">
      <SelectionToolbarPrimitive.Quote className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20 hover:text-emerald-300 transition-colors cursor-pointer select-none">
        <Quote className="h-3.5 w-3.5 stroke-[2.5]" />
        <span>Quote</span>
      </SelectionToolbarPrimitive.Quote>
    </SelectionToolbarPrimitive.Root>
  );
}
