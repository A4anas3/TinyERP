import { CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface PipelineStage {
  key: string;
  label: string;
  tone?: 'default' | 'danger' | 'success';
}

export interface StatusPipelineProps {
  stages: PipelineStage[];
  currentStage: string;
  onSelectStage?: (stageKey: string) => void;
  className?: string;
}

/**
 * Odoo-style status pipeline bar showing current progress and completed steps.
 */
export function StatusPipeline({
  stages,
  currentStage,
  onSelectStage,
  className,
}: StatusPipelineProps) {
  const currentIndex = stages.findIndex((s) => s.key === currentStage);

  return (
    <ol
      aria-label="Record status"
      className={cn(
        'erp-scroll flex items-center gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-white p-1.5',
        className,
      )}
    >
      {stages.map((stage, idx) => {
        const isCurrent = stage.key === currentStage;
        const isCompleted = currentIndex >= 0 && idx < currentIndex && stage.tone !== 'danger';
        const clickable = Boolean(onSelectStage) && !isCurrent;

        const baseClasses = cn(
          'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold whitespace-nowrap transition-colors',
          isCurrent && stage.tone === 'danger' && 'border-rose-500 bg-rose-600 text-white',
          isCurrent && stage.tone === 'success' && 'border-emerald-600 bg-emerald-600 text-white',
          isCurrent && (!stage.tone || stage.tone === 'default') && 'border-indigo-600 bg-indigo-600 text-white',
          !isCurrent && isCompleted && 'border-emerald-300 bg-emerald-50 text-emerald-900',
          !isCurrent && !isCompleted && 'border-slate-200 bg-slate-50 text-slate-700',
          clickable && 'cursor-pointer hover:border-indigo-400 hover:bg-indigo-50',
        );

        return (
          <li key={stage.key} className="flex items-center gap-1">
            {clickable ? (
              <button
                type="button"
                onClick={() => onSelectStage?.(stage.key)}
                className={baseClasses}
              >
                {isCompleted && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                {stage.label}
              </button>
            ) : (
              <span
                aria-current={isCurrent ? 'step' : undefined}
                className={baseClasses}
              >
                {isCompleted && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                {stage.label}
              </span>
            )}
            {idx < stages.length - 1 && (
              <span className="text-slate-400 select-none" aria-hidden="true">
                ›
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
