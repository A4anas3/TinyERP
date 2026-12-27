import { useState } from 'react';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { addDaysDateOnly, formatDateOnly, todayIst } from '@/lib/datetime';

function rangeLabel(from, to) {
  if (from === to) return formatDateOnly(from);
  const start = from.slice(0, 4) === to.slice(0, 4) ? format(parseISO(from), 'd MMM') : formatDateOnly(from);
  return `${start} – ${formatDateOnly(to)}`;
}

export function LessonDateRange({ range, onChange, maxDays }) {
  const { from, to } = range;
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState('');
  const today = todayIst();
  const length = differenceInCalendarDays(parseISO(to), parseISO(from)) + 1;
  const pick = (first, last = first) => {
    onChange({ from: first, to: last });
    setOpen(false);
  };
  const shift = direction => {
    const shifted = addDaysDateOnly(from, direction * length);
    const first = shifted < today ? today : shifted;
    pick(first, addDaysDateOnly(first, length - 1));
  };

  return (
    <div className="flex min-w-0 items-center rounded-md border border-input bg-card shadow-xs">
      <Button size="icon" variant="ghost" aria-label="Previous dates" disabled={from <= today} onClick={() => shift(-1)}>
        <ChevronLeft />
      </Button>
      <Popover open={open} onOpenChange={next => { setStart(''); setOpen(next); }}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" className="min-w-0 flex-1 px-1 sm:text-[13px]" aria-label={`Choose dates, ${rangeLabel(from, to)}`}>
            <CalendarDays /> {rangeLabel(from, to)}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="max-h-[var(--radix-popover-content-available-height)] w-auto overflow-y-auto p-2">
          <div className="flex gap-1">
            <Button size="sm" variant="secondary" onClick={() => pick(today)}>Today</Button>
            <Button size="sm" variant="secondary" onClick={() => pick(addDaysDateOnly(today, 1))}>Tomorrow</Button>
            <Button size="sm" variant="secondary" onClick={() => pick(today, addDaysDateOnly(today, 6))}>Next 7 days</Button>
          </div>
          <p className="mt-3 text-center text-xs text-muted-foreground" aria-live="polite">
            {start ? 'Choose the last day, or the same day.' : `Choose the first day (up to ${maxDays} days).`}
          </p>
          <Calendar
            mode="range"
            today={parseISO(today)}
            defaultMonth={parseISO(from)}
            startMonth={parseISO(today)}
            selected={start ? { from: parseISO(start), to: undefined } : { from: parseISO(from), to: parseISO(to) }}
            disabled={date => {
              const day = format(date, 'yyyy-MM-dd');
              return day < today || Boolean(start && day > addDaysDateOnly(start, maxDays - 1));
            }}
            onDayClick={(date, modifiers) => {
              if (modifiers.disabled) return;
              const day = format(date, 'yyyy-MM-dd');
              if (!start || day < start) setStart(day);
              else pick(start, day);
            }}
          />
          {start && <Button variant="ghost" size="sm" className="w-full" onClick={() => setStart('')}>Start over</Button>}
        </PopoverContent>
      </Popover>
      <Button size="icon" variant="ghost" aria-label="Next dates" onClick={() => shift(1)}>
        <ChevronRight />
      </Button>
    </div>
  );
}
