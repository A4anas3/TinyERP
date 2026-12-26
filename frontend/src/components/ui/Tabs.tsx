import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
  'aria-label'?: string;
}

export function Tabs({ items, activeId, onChange, className, 'aria-label': ariaLabel }: TabsProps) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel ?? 'Section tabs'}
      className={cn(
        'erp-scroll flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-2',
        className,
      )}
    >
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={active}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            className={cn(
              'inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1.5 border-b-2 px-3 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
              active
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-700 hover:border-slate-300 hover:text-black',
            )}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[11px] font-semibold',
                  active ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-100 text-slate-700',
                )}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({
  id,
  activeId,
  children,
  className,
}: {
  id: string;
  activeId: string;
  children: ReactNode;
  className?: string;
}) {
  if (id !== activeId) return null;
  return (
    <div role="tabpanel" className={cn('pt-3', className)}>
      {children}
    </div>
  );
}
