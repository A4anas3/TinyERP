import { createElement, useId, useState } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  ChevronDown,
  Circle,
  Database,
  FileText,
  Globe,
  Loader2,
  PenLine,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { cn } from '@/lib/cn';

function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const seconds = ms / 1000;
  return seconds < 10 ? `${seconds.toFixed(1)}s` : `${Math.round(seconds)}s`;
}

function stepIcon({ kind, tool = '' }) {
  if (kind === 'skill') return Sparkles;
  if (tool.startsWith('erp_')) return Database;
  if (tool.startsWith('ask_')) return Bot;
  if (tool === 'generate_svg') return PenLine;
  if (tool === 'create_pdf') return FileText;
  if (tool === 'tavily_web_search') return Globe;
  return Wrench;
}

function summarize(steps) {
  const done = new Set();
  for (const { kind, tool = '', status } of steps) {
    if (status !== 'completed') continue;
    if (kind === 'skill') done.add('loaded skill');
    else if (tool.startsWith('erp_')) done.add('checked records');
    else done.add('used tools');
  }
  const text = [...done].join(', ') || 'worked on your request';
  return text[0].toUpperCase() + text.slice(1);
}

function StatusIcon({ status }) {
  if (status === 'completed') return <CheckCircle2 className="size-3.5 text-emerald-600" aria-label="Done" />;
  if (status === 'running' || status === 'in_progress') {
    return <Loader2 className="size-3.5 animate-spin text-indigo-600" aria-label="Running" />;
  }
  if (status === 'pending') return <Circle className="size-3.5 text-zinc-700" aria-label="To do" />;
  return <AlertCircle className="size-3.5 text-rose-600" aria-label={status === 'cancelled' ? 'Stopped' : 'Failed'} />;
}

export function TaskChecklist({ todos }) {
  const completed = todos.filter((todo) => todo.status === 'completed').length;
  return (
    <div className="px-3 py-2">
      <p className="mb-1.5 text-[11px] font-semibold text-zinc-700">
        Task progress {completed}/{todos.length}
      </p>
      <ul className="space-y-1">
        {todos.map((todo, index) => (
          <li key={index} className="flex items-start gap-2 text-xs text-black">
            <span className="mt-0.5 shrink-0">
              <StatusIcon status={todo.status} />
            </span>
            {todo.status === 'in_progress' ? todo.activeForm : todo.content}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StepRow({ step }) {
  return (
    <div
      className={cn(
        'animate-in fade-in slide-in-from-top-1 flex items-center gap-2 px-3 py-1.5 text-xs transition-colors duration-300',
        step.status === 'running' && 'bg-indigo-50',
      )}
    >
      {createElement(stepIcon(step), { className: 'size-3.5 shrink-0 text-indigo-600', 'aria-hidden': true })}
      <span className="min-w-0 flex-1 truncate font-medium text-black">
        {step.title}
        {step.detail && <span className="font-normal text-zinc-700"> · {step.detail}</span>}
      </span>
      <span className="font-mono text-[10px] text-zinc-700">{formatDuration(step.durationMs)}</span>
      <StatusIcon status={step.status} />
    </div>
  );
}

/** Collapsible card with every skill and tool the answer used. Open while running, then collapsed. */
export function StepsCard({ steps, running, durationMs, children }) {
  const [userChoice, setUserChoice] = useState(null);
  const contentId = useId();

  const open = userChoice ?? running;
  const finished = steps.filter((step) => step.status !== 'running').length;
  const current = steps.findLast((step) => step.status === 'running');
  const failed = steps.some((step) => step.status === 'failed');
  const count = running
    ? `${finished}/${steps.length}`
    : [`${steps.length} ${steps.length === 1 ? 'step' : 'steps'}`, formatDuration(durationMs)].filter(Boolean).join(' • ');

  return (
    <div className="overflow-hidden rounded-xl border border-indigo-200 bg-white shadow-xs">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setUserChoice(!open)}
        className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-xs hover:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none focus-visible:ring-inset"
      >
        <StatusIcon status={running ? 'running' : failed ? 'failed' : 'completed'} />
        <span className="min-w-0 truncate font-medium text-black">
          {running ? (current?.title ?? 'Working on your request...') : summarize(steps)}
        </span>
        {steps.length > 0 && (
          <span className="shrink-0 rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-indigo-800">
            {count}
          </span>
        )}
        <ChevronDown
          className={cn('ml-auto size-3.5 shrink-0 text-indigo-600 transition-transform', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
      {running && (
        <div className="h-0.5 overflow-hidden bg-indigo-100" aria-hidden="true">
          <div className="tinyai-progress h-full rounded-full bg-indigo-600" />
        </div>
      )}
      {open && (
        <div id={contentId} className="divide-y divide-slate-200 border-t border-slate-200 bg-slate-50">
          {children}
        </div>
      )}
    </div>
  );
}
