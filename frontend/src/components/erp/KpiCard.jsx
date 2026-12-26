import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';

export function KpiCard({
  label,
  value,
  sublabel,
  icon,
  to,
  tone = 'default',
  className,
}) {
  const accentBorder = {
    default: 'border-l-[#6487ab] bg-[#f4f8fc] text-[#31577a]',
    primary: 'border-l-brand-600 bg-brand-50 text-brand-700',
    success: 'border-l-[#008f88] bg-[#ecf9f6] text-[#006b66]',
    warning: 'border-l-amber-500 bg-[#fff8ec] text-amber-900',
    danger: 'border-l-rose-600 bg-rose-50 text-rose-800',
  }[tone];

  const content = (
    <div
      className={cn(
        'flex h-full flex-col justify-between rounded-lg border border-slate-200 border-l-4 p-3.5 shadow-xs transition-colors sm:p-4',
        accentBorder,
        to && 'hover:shadow-md hover:ring-1 hover:ring-brand-200',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700">{label}</span>
        {icon && <span className="shrink-0 rounded-md bg-white/90 p-1.5 shadow-xs">{icon}</span>}
      </div>
      <div className="mt-2 text-lg font-bold tracking-tight tabular-nums sm:text-2xl">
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
