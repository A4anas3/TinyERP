import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';

export interface KpiCardProps {
  label: string;
  value: ReactNode;
  sublabel?: string;
  icon?: ReactNode;
  to?: string;
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'danger';
  className?: string;
}

export function KpiCard({
  label,
  value,
  sublabel,
  icon,
  to,
  tone = 'default',
  className,
}: KpiCardProps) {
  const accentBorder = {
    default: 'border-l-slate-400',
    primary: 'border-l-indigo-600',
    success: 'border-l-emerald-600',
    warning: 'border-l-amber-500',
    danger: 'border-l-rose-600',
  }[tone];

  const content = (
    <div
      className={cn(
        'flex h-full flex-col justify-between rounded-lg border border-slate-200 border-l-4 bg-white p-3.5 shadow-xs transition-colors sm:p-4',
        accentBorder,
        to && 'hover:border-indigo-300 hover:bg-indigo-50/20',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700">{label}</span>
        {icon && <span className="shrink-0 text-slate-600">{icon}</span>}
      </div>
      <div className="mt-2 text-lg font-bold tracking-tight text-black tabular-nums sm:text-2xl">
        {value}
      </div>
      {(sublabel || to) && (
        <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-700">
          <span>{sublabel ?? ''}</span>
          {to && <ArrowRight className="h-3.5 w-3.5 shrink-0 text-indigo-600" aria-hidden="true" />}
        </div>
      )}
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="block rounded-lg focus-visible:outline-2 focus-visible:outline-indigo-600">
        {content}
      </Link>
    );
  }
  return content;
}
