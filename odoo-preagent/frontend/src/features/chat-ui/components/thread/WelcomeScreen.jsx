import React from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "../../lib/utils";
import { MagicGlow } from "../ui/MagicGlow";
import { welcomeSuggestions } from "./welcomeSuggestions.js";

function WelcomeCard({ item, onSelectPrompt }) {
  const Icon = item.icon;
  return (
    <MagicGlow glowColor={item.color} className="min-w-0">
      <button
        type="button"
        onClick={() => onSelectPrompt(item.prompt)}
        className={cn(
          "flex h-full w-full gap-2 rounded-xl p-2.5 text-left @xl:flex-col @xl:p-4",
          "cursor-pointer items-center transition-colors hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-cyan-600 @xl:items-stretch"
        )}
      >
        <span className="grid flex-1 grid-cols-[auto_1fr] content-start items-center gap-x-2 gap-y-0.5 @xl:gap-y-2">
          <span className={cn("grid size-7 place-items-center rounded-lg", item.accent)}>
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-slate-900 dark:text-emerald-300">
            <span className="@xl:hidden">{item.action}</span>
            <span className="hidden @xl:inline">{item.title}</span>
          </span>
          <span className="col-start-2 text-pretty text-xs text-slate-800 dark:text-sky-300 @xl:col-span-full @xl:leading-relaxed">
            {item.description}
          </span>
        </span>
        <span className="flex items-center gap-1.5 text-xs font-semibold text-primary dark:text-cyan-300 @xl:min-h-9">
          <span className="hidden @xl:inline">{item.action}</span>
          <ArrowRight aria-hidden="true" className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
        </span>
      </button>
    </MagicGlow>
  );
}

export function WelcomeScreen({ onSelectPrompt }) {
  return (
    <div
      data-slot="chat-welcome"
      className="@container mx-auto my-auto w-full max-w-3xl px-1 py-2 text-center sm:px-4 sm:py-6"
    >
      <div className="mb-3 @xl:mb-6">
        <div className="mb-2.5 inline-flex items-center gap-2 rounded-full border border-sky-border bg-muted/40 px-3 py-1 text-xs font-semibold text-primary dark:bg-card dark:text-emerald-300">
          <span>TinyERP Copilot</span>
        </div>
        <h2 className="text-balance text-lg font-bold tracking-tight text-primary dark:text-emerald-400 @md:text-2xl @xl:text-3xl">
          How can I help run your operations today?
        </h2>
      </div>
      <div className="grid w-full grid-cols-1 gap-2.5 @xl:grid-cols-2 @xl:gap-3">
        {welcomeSuggestions.map((item) => (
          <WelcomeCard key={item.title} item={item} onSelectPrompt={onSelectPrompt} />
        ))}
      </div>
    </div>
  );
}
