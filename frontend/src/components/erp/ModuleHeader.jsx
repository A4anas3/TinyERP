import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ViewSwitcher } from './ViewSwitcher';

export function ModuleHeader({
  title,
  subtitle,
  count,
  countLabel,
  newLabel = 'New',
  onNew,
  views,
  activeView,
  onViewChange,
  actions,
  compact = false,
}) {
  return (
    <div className={cn(
      'flex gap-2.5',
      compact
        ? 'mb-2 flex-wrap items-center justify-between'
        : 'mb-3 flex-col border-b border-slate-200 pb-3 sm:mb-4 sm:flex-row sm:items-center sm:justify-between',
    )}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-bold tracking-tight text-black sm:text-xl">{title}</h1>
          {typeof count === 'number' && (
            <span
              aria-label={`${count} ${countLabel ?? 'records'}`}
              className="rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-zinc-900 tabular-nums"
            >
              {count.toLocaleString('en-IN')}
              {countLabel ? ` ${countLabel}` : ''}
            </span>
          )}
        </div>
        {subtitle && <p className="mt-0.5 text-xs text-slate-700">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        {views && activeView && onViewChange && (
          <ViewSwitcher views={views} value={activeView} onChange={onViewChange} />
        )}
        {onNew && (
          <Button type="button" variant="primary" size="md" onClick={onNew}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {newLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
