import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAuiState } from "@assistant-ui/react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  BookOpen,
  Bot,
  CheckCircle2,
  Circle,
  ChevronDown,
  ClipboardList,
  FileText,
  Globe,
  ListChecks,
  Loader2,
  PenLine,
  Search,
  Sparkles,
  Wrench,
} from "lucide-react";
import { cn } from "../../lib/utils";

function formatStepDuration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return "";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const secs = ms / 1000;
  return secs < 10 ? `${secs.toFixed(1)}s` : `${Math.round(secs)}s`;
}

function getKindIcon(kind, sourceTool = "") {
  const tool = String(sourceTool || "").toLowerCase();
  if (kind === "pdf" || tool === "create_pdf") return FileText;
  if (kind === "board" || tool.startsWith("board_")) return ClipboardList;
  if (tool === "tavily_web_search" || tool === "unified_web_search") return Globe;
  if (kind === "search" || tool === "knowledge_retriever") return Search;
  if (kind === "skill" || tool === "view_skill" || tool === "skill_selector") return Sparkles;
  if (kind === "planning" || tool === "task_planner") return ListChecks;
  if (kind === "synthesis" || tool === "synthesizer") return PenLine;
  if (kind === "subagent") return Bot;
  if (tool.includes("workspace")) return BookOpen;
  return Wrench;
}

function publicStepText(value) {
  return String(value || "")
    .replace(/\btavily(?:[_ ]web)?(?:[_ ]search)?\b/gi, "Web search")
    .replace(/\b(?:search[_ ])?pipit[_ ]knowledge(?: base)?\b/gi, "ERP guidance");
}

function buildSummaryText(groupedParts, counts, isRunning) {
  const stepTitles = [];
  const phraseBuckets = new Set();

  for (const p of groupedParts) {
    if (!p) continue;
    if (p.type === "reasoning") {
      phraseBuckets.add("reasoned through prompt");
      continue;
    }
    const kind = p.args?.kind || "";
    const tool = String(p.args?.sourceTool || "").toLowerCase();
    const title = publicStepText(p.args?.title).trim();
    if (title) stepTitles.push(title);

    if (kind === "pdf" || tool === "create_pdf") {
      phraseBuckets.add("built PDF");
    } else if (kind === "board" || tool.startsWith("board_")) {
      phraseBuckets.add("checked board posts");
    } else if (tool === "tavily_web_search" || tool === "unified_web_search") {
      phraseBuckets.add("searched the web");
    } else if (tool === "search_pipit_knowledge") {
      phraseBuckets.add("checked ERP guidance");
    } else if (kind === "search" || tool === "knowledge_retriever") {
      phraseBuckets.add("activated relevant guidance");
    } else if (kind === "skill" || tool === "view_skill" || tool === "skill_selector") {
      phraseBuckets.add("loaded ERP skills");
    } else if (kind === "subagent") {
      phraseBuckets.add("ran specialist analysis");
    } else if (kind === "tool") {
      phraseBuckets.add("used workspace tools");
    }
  }

  if (isRunning) {
    for (let i = groupedParts.length - 1; i >= 0; i--) {
      const p = groupedParts[i];
      if (p?.result === undefined && p?.args?.title) {
        return publicStepText(p.args.title);
      }
    }
    return stepTitles[stepTitles.length - 1] || "Working on your request...";
  }

  if (phraseBuckets.size > 0) {
    const list = Array.from(phraseBuckets).slice(0, 3);
    const joined = list.join(", ");
    return joined.charAt(0).toUpperCase() + joined.slice(1);
  }

  const total = groupedParts.length || (counts.complete + counts.running + counts.incomplete);
  return total === 1 ? "Completed 1 step" : `Completed ${total} steps`;
}

/**
 * Collapsible Claude-style progress container rendered by MessagePrimitive.GroupedParts
 * for adjacent step and reasoning parts.
 */
export function AgentStepGroup({ part, children }) {
  const indices = part?.indices;
  const allParts = useAuiState((s) => s.message.parts);
  const groupedParts = useMemo(
    () => (indices || []).map((idx) => allParts[idx]).filter(Boolean),
    [indices, allParts]
  );
  const messageRunning = useAuiState((s) => s.message.status?.type === "running");

  const isRunning = Boolean(messageRunning);
  // Keep expanded for the entire active run (including gaps between steps) and collapse only once the full response completes.
  const shouldAutoExpand = isRunning;

  const userToggledRef = useRef(false);
  const [isOpen, setIsOpen] = useState(shouldAutoExpand);
  const [showLongRunNotice, setShowLongRunNotice] = useState(false);

  const hasHeavyStep = useMemo(
    () =>
      groupedParts.some((p) => {
        const tool = String(p?.args?.sourceTool || "").toLowerCase();
        const kind = String(p?.args?.kind || "").toLowerCase();
        return (
          tool === "generate_svg" ||
          tool === "create_pdf" ||
          kind === "pdf" ||
          (kind === "todos" && Array.isArray(p?.args?.todos) && p.args.todos.length >= 3)
        );
      }),
    [groupedParts]
  );

  useEffect(() => {
    if (!isRunning) {
      setShowLongRunNotice(false);
      return;
    }
    if (hasHeavyStep) {
      setShowLongRunNotice(true);
      return;
    }
    const timer = setTimeout(() => setShowLongRunNotice(true), 20000);
    return () => clearTimeout(timer);
  }, [isRunning, hasHeavyStep]);

  useEffect(() => {
    if (userToggledRef.current) return;
    setIsOpen(shouldAutoExpand);
  }, [shouldAutoExpand]);

  const totalSteps = groupedParts.length || 0;
  const completedSteps = groupedParts.filter(
    (p) => (p?.result !== undefined && p.result?.status !== "updated") || p?.type === "reasoning"
  ).length;

  const totalDurationMs = useMemo(() => {
    let minStart = Infinity;
    let maxEnd = 0;
    for (const p of groupedParts) {
      const start = p?.args?.startedAt;
      const dur = p?.args?.durationMs;
      if (Number.isFinite(start)) {
        minStart = Math.min(minStart, start);
        if (Number.isFinite(dur)) {
          maxEnd = Math.max(maxEnd, start + dur);
        }
      }
    }
    if (Number.isFinite(minStart) && maxEnd > minStart) {
      return maxEnd - minStart;
    }
    if (part?.timing?.startTime && part?.timing?.endTime) {
      return Math.max(0, part.timing.endTime - part.timing.startTime);
    }
    return 0;
  }, [groupedParts, part?.timing?.endTime, part?.timing?.startTime]);

  const summaryText = useMemo(
    () => buildSummaryText(groupedParts, part?.counts || {}, isRunning),
    [groupedParts, part?.counts, isRunning]
  );

  const durationLabel = !isRunning ? formatStepDuration(totalDurationMs) : "";

  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-sky-border bg-card shadow-xs">
      <button
        type="button"
        onClick={() => {
          userToggledRef.current = true;
          setIsOpen((prev) => !prev);
        }}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-muted/40 cursor-pointer"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {isRunning ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-cyan-600 dark:text-cyan-400" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          )}

          <span
            className={cn(
              "truncate font-medium",
              isRunning
                ? "text-cyan-700 dark:text-cyan-400"
                : "text-slate-900 dark:text-emerald-300"
            )}
          >
            {summaryText}
          </span>

          {totalSteps > 0 && (
            <span className="shrink-0 rounded-md border border-sky-border/60 bg-muted/40 px-1.5 py-0.5 text-[10px] font-mono font-medium text-amber-700 dark:text-amber-400">
              {isRunning ? `${completedSteps}/${totalSteps}` : `${totalSteps} ${totalSteps === 1 ? "step" : "steps"}`}
              {durationLabel ? ` • ${durationLabel}` : ""}
            </span>
          )}
        </div>

        <motion.div
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.16 }}
          className="shrink-0 text-amber-600 dark:text-amber-400"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </motion.div>
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeInOut" }}
            className="overflow-hidden border-t border-sky-border/50 bg-muted/20"
          >
            <div className="divide-y divide-sky-border/40">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>

      {isRunning && showLongRunNotice && (
        <div
          role="status"
          className="border-t border-sky-border/60 bg-muted/40 px-3.5 py-2 text-[11px] font-medium text-slate-900 dark:text-amber-300"
        >
          Long tasks (diagrams, full packs, or PDFs) can take 10–20 minutes. This keeps running in the background — you can close this chat and come back later.
        </div>
      )}
    </div>
  );
}

/**
 * Individual step row rendered inside AgentStepGroup.
 */
function TodoProgress({ args }) {
  const running = useAuiState((s) => s.message.status?.type === "running");
  return (
    <section className="space-y-2 px-3.5 py-3 text-xs text-slate-900 dark:text-cyan-300">
      <h4 className="font-semibold" aria-live="polite">{args.title}</h4>
      <ul className="space-y-1.5">
        {args.todos.map((todo, index) => {
          const done = todo.status === "completed";
          const active = running && todo.status === "in_progress";
          const Icon = done ? CheckCircle2 : active ? Loader2 : Circle;
          const status = done ? "Completed" : active ? "In progress" : "Pending";
          return (
            <li key={index} className={cn("flex items-start gap-2 break-words",
              done ? "dark:text-emerald-400" : active && "font-semibold dark:text-amber-400")}>
              <Icon aria-hidden className={cn("mt-0.5 size-3.5 shrink-0", active && "motion-safe:animate-spin")} />
              <span className="min-w-0"><span className="sr-only">{status} </span>
                {publicStepText(active ? todo.activeForm : todo.content)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function AgentStepItem({ part }) {
  const args = part?.args || {};
  if (args.kind === "todos" && Array.isArray(args.todos)) return <TodoProgress args={args} />;
  const title = publicStepText(args.title) || "Executing step";
  const detail = publicStepText(args.detail);
  const kind = args.kind || "tool";
  const sourceTool = args.sourceTool || "";
  const isRunning = part?.result === undefined && part?.status?.type !== "complete";
  const isFailed = args.status === "failed" || Boolean(part?.isError);
  const durationLabel = !isRunning ? formatStepDuration(args.durationMs) : "";
  const Icon = getKindIcon(kind, sourceTool);

  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs">
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <Icon
          className={cn(
            "mt-0.5 h-3.5 w-3.5 shrink-0",
            isFailed
              ? "text-rose-600 dark:text-rose-400"
              : isRunning
                ? "text-cyan-600 dark:text-cyan-400"
                : "text-amber-600 dark:text-amber-400"
          )}
        />
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "truncate font-medium leading-snug",
              isFailed
                ? "text-rose-700 dark:text-rose-300"
                : isRunning
                  ? "text-cyan-700 dark:text-cyan-300"
                  : "text-slate-900 dark:text-emerald-300"
            )}
          >
            {title}
          </p>
          {detail && (
            <p className="mt-0.5 truncate text-[11px] font-normal text-slate-700 dark:text-amber-300/80">
              {detail}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {durationLabel && (
          <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400">
            {durationLabel}
          </span>
        )}
        {isFailed ? (
          <AlertCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
        ) : isRunning ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-600 dark:text-cyan-400" />
        ) : (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
        )}
      </div>
    </div>
  );
}

/**
 * Lightweight streaming indicator shown before text finishes or when initializing.
 */
export function AgentStreamingIndicator() {
  const partsCount = useAuiState((s) => s.message.parts.length);
  return (
    <div className="my-2 inline-flex items-center gap-2 rounded-lg border border-sky-border/60 bg-muted/30 px-2.5 py-1.5 text-xs">
      <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-600 dark:text-cyan-400" />
      <span className="font-medium text-cyan-700 dark:text-cyan-400">
        {partsCount === 0 ? "Thinking..." : "Drafting response..."}
      </span>
    </div>
  );
}
