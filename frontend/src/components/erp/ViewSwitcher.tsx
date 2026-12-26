import { CalendarDays, Kanban as KanbanIcon, List, Rows3 } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ErpViewMode = 'list' | 'kanban' | 'calendar' | 'agenda';

const VIEW_META: Record<ErpViewMode, { label: string; icon: typeof List }> = {
  list: { label: 'List', icon: List },
  kanban: { label: 'Kanban', icon: KanbanIcon },
  calendar: { label: 'Calendar', icon: CalendarDays },
  agenda: { label: 'Agenda', icon: Rows3 },
};

export interface ViewSwitcherProps {
  views: readonly ErpViewMode[];
  value: ErpViewMode;
  onChange: (next: ErpViewMode) => void;
  className?: string;
}

export function ViewSwitcher({ views, value, onChange, className }: ViewSwitcherProps) {
  if (views.length <= 1) return null;
  return (
    <div
      role="group"
      aria-label="Switch view"
      className={cn(
        'inline-flex items-center rounded-md border border-slate-300 bg-white p-0.5 shadow-xs',
        className,
      )}
    >
      {views.map((view) => {
        const meta = VIEW_META[view];
        const Icon = meta.icon;
        const active = value === view;
        return (
          <button
            key={view}
            type="button"
            aria-pressed={active}
            aria-label={meta.label}
            title={meta.label}
            onClick={() => onChange(view)}
            className={cn(
              'inline-flex min-h-10 min-w-10 sm:min-h-8 sm:min-w-8 items-center justify-center gap-1 rounded px-2 text-xs font-medium transition-colors cursor-pointer',
              active
                ? 'bg-indigo-600 text-white'
                : 'text-slate-700 hover:bg-slate-100 hover:text-black',
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">{meta.label}</span>
          </button>
        );
      })}
    </div>
  );
}
