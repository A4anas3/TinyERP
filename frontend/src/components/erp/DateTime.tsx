import { cn } from '@/lib/cn';
import {
  formatDateOnly,
  formatIstDate,
  formatIstDateTime,
  formatIstTime,
  isOverdue,
} from '@/lib/datetime';

export interface DateTimeProps {
  value: string | Date | null | undefined;
  mode?: 'datetime' | 'date' | 'dateOnly' | 'time';
  className?: string;
  highlightOverdue?: boolean;
  showTz?: boolean;
}

export function DateTime({
  value,
  mode = 'datetime',
  className,
  highlightOverdue = false,
  showTz = false,
}: DateTimeProps) {
  if (!value) {
    return <span className={cn('text-slate-600', className)}>—</span>;
  }

  let formatted: string;
  switch (mode) {
    case 'dateOnly':
      formatted = formatDateOnly(typeof value === 'string' ? value : undefined);
      break;
    case 'date':
      formatted = formatIstDate(value);
      break;
    case 'time':
      formatted = formatIstTime(value);
      break;
    case 'datetime':
    default:
      formatted = formatIstDateTime(value);
      break;
  }

  const overdue = highlightOverdue && mode !== 'dateOnly' && isOverdue(value);
  return (
    <time
      dateTime={value instanceof Date ? value.toISOString() : value}
      className={cn('whitespace-nowrap', overdue ? 'font-semibold text-rose-700' : 'text-zinc-900', className)}
    >
      {formatted}
      {showTz && (mode === 'datetime' || mode === 'time') ? ' IST' : ''}
    </time>
  );
}
