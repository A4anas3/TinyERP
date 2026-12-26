import { useState } from 'react';
import { CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { cn } from '@/lib/utils';
import { addDaysDateOnly, formatDateOnly, formatIstTime, todayIst } from '@/lib/datetime';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar as DatePickerCalendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export interface CalendarEvent {
  id: string;
  title: string;
  subtitle?: string;
  lane: string;
  fromAt: string;
  toAt?: string | null;
  kind: 'lesson' | 'hold' | 'leave' | 'block';
  statusLabel?: string;
  confirmationLabel?: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral' | 'info';
  onClick?: () => void;
}

export interface CalendarProps {
  date: string; // YYYY-MM-DD (IST)
  onDateChange: (nextDate: string) => void;
  events: CalendarEvent[];
  view?: 'day' | 'agenda';
  laneLabel?: string;
  className?: string;
}

/**
 * IST calendar & accessible agenda view for lessons, holds, leave, and vehicle blocks.
 * Includes a shadcn/ui Popover + Calendar date jump picker.
 * Never infers free slot availability from an empty cell.
 */
export function Calendar({
  date,
  onDateChange,
  events,
  view = 'day',
  laneLabel = 'Schedule',
  className,
}: CalendarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const selectedDate = (() => {
    const parsed = parseISO(date);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  })();

  const lanes = Array.from(new Set(events.map((e) => e.lane))).sort();
  const sortedAgenda = [...events].sort(
    (a, b) => new Date(a.fromAt).getTime() - new Date(b.fromAt).getTime(),
  );

  return (
    <div className={cn('rounded-lg border border-border bg-card shadow-xs', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label="Previous day"
            onClick={() => onDateChange(addDaysDateOnly(date, -1))}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onDateChange(todayIst())}
          >
            Today
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label="Next day"
            onClick={() => onDateChange(addDaysDateOnly(date, 1))}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="font-bold text-foreground"
                aria-label="Pick date"
              >
                <CalendarIcon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                <span>
                  {formatDateOnly(date)}{' '}
                  <span className="font-normal text-muted-foreground">(IST)</span>
                </span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-auto p-0">
              <DatePickerCalendar
                mode="single"
                selected={selectedDate}
                onSelect={(next) => {
                  if (next) {
                    onDateChange(format(next, 'yyyy-MM-dd'));
                    setPickerOpen(false);
                  }
                }}
                defaultMonth={selectedDate}
              />
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {events.length === 0 ? (
        <div className="px-4 py-10 text-center text-xs text-muted-foreground">
          No scheduled events, holds, leave, or blocks for this date. Use the slot finder to check
          bookable availability.
        </div>
      ) : view === 'agenda' ? (
        <ol className="divide-y divide-border">
          {sortedAgenda.map((ev) => (
            <li key={ev.id} className="p-3">
              <div
                onClick={ev.onClick}
                onKeyDown={
                  ev.onClick
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          ev.onClick?.();
                        }
                      }
                    : undefined
                }
                role={ev.onClick ? 'button' : undefined}
                tabIndex={ev.onClick ? 0 : undefined}
                className={cn(
                  'flex flex-col gap-1 rounded-md p-1.5 sm:flex-row sm:items-center sm:justify-between',
                  ev.onClick && 'cursor-pointer hover:bg-accent/50',
                )}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-foreground tabular-nums">
                      {formatIstTime(ev.fromAt)}
                      {ev.toAt ? ` – ${formatIstTime(ev.toAt)}` : ''}
                    </span>
                    <span className="text-xs font-semibold text-primary">{ev.lane}</span>
                  </div>
                  <p className="mt-0.5 text-xs font-semibold text-foreground sm:text-sm">{ev.title}</p>
                  {ev.subtitle && <p className="text-xs text-muted-foreground">{ev.subtitle}</p>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ev.statusLabel && <Badge tone={ev.tone ?? 'neutral'}>{ev.statusLabel}</Badge>}
                  {ev.confirmationLabel && <Badge tone="info">{ev.confirmationLabel}</Badge>}
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <div className="erp-scroll overflow-x-auto">
          <div className="min-w-[520px] divide-y divide-border">
            {lanes.map((lane) => {
              const laneEvents = events
                .filter((e) => e.lane === lane)
                .sort((a, b) => new Date(a.fromAt).getTime() - new Date(b.fromAt).getTime());
              return (
                <div key={lane} className="flex">
                  <div className="w-40 shrink-0 border-r border-border bg-muted/60 p-3">
                    <p className="text-[11px] font-medium uppercase text-muted-foreground">{laneLabel}</p>
                    <p className="truncate text-xs font-bold text-foreground">{lane}</p>
                  </div>
                  <div className="flex flex-1 flex-wrap gap-2 p-2.5">
                    {laneEvents.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={ev.onClick}
                        disabled={!ev.onClick}
                        className={cn(
                          'flex min-w-44 flex-col gap-1 rounded-md border p-2.5 text-left text-xs transition-colors',
                          ev.kind === 'leave' && 'border-amber-300 bg-amber-50 text-amber-950',
                          ev.kind === 'block' && 'border-rose-300 bg-rose-50 text-rose-950',
                          ev.kind === 'hold' && 'border-sky-300 bg-sky-50 text-sky-950',
                          ev.kind === 'lesson' && 'border-indigo-200 bg-indigo-50/50 text-foreground',
                          ev.onClick && 'cursor-pointer hover:border-primary',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold tabular-nums">
                            {formatIstTime(ev.fromAt)}
                            {ev.toAt ? ` – ${formatIstTime(ev.toAt)}` : ''}
                          </span>
                          {ev.statusLabel && (
                            <Badge tone={ev.tone ?? 'neutral'}>{ev.statusLabel}</Badge>
                          )}
                        </div>
                        <span className="font-semibold text-foreground">{ev.title}</span>
                        {ev.subtitle && <span className="text-[11px] text-muted-foreground">{ev.subtitle}</span>}
                        {ev.confirmationLabel && (
                          <Badge tone="info" className="w-fit">
                            {ev.confirmationLabel}
                          </Badge>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
