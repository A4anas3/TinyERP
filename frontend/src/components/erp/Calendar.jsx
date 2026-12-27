import { useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, format, parseISO, startOfWeek } from 'date-fns';
import { cn } from '@/lib/utils';
import { addDaysDateOnly, formatIstDate, formatIstTime, todayIst } from '@/lib/datetime';
import { Button } from '@/components/ui/button';
import { Calendar as DatePickerCalendar } from '@/components/ui/calendar';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SearchBar } from './SearchBar';
import { EmptyState, ErrorState, LoadingSkeleton, StaleBanner } from './States';

const tones = {
  success: 'border-l-teal-500 bg-teal-50/70 text-teal-800',
  warning: 'border-l-amber-500 bg-amber-50/80 text-amber-900',
  danger: 'border-l-rose-500 bg-rose-50/80 text-rose-800',
  info: 'border-l-sky-500 bg-sky-50/80 text-sky-800',
  primary: 'border-l-primary bg-accent text-primary',
  muted: 'border-l-slate-400 bg-muted/60 text-muted-foreground',
};

function CalendarDate({ date, onDateChange }) {
  const [open, setOpen] = useState(false);
  const parsed = parseISO(date);
  const selected = Number.isNaN(parsed.getTime()) ? undefined : parsed;
  const today = todayIst();

  return (
    <div className="flex w-full items-center gap-2 @3xl:w-auto">
      <div className="flex min-w-0 flex-1 items-center divide-x rounded-lg border bg-card shadow-xs">
        <Button type="button" variant="ghost" size="icon" className="min-w-9 rounded-r-none"
          aria-label="Previous day" onClick={() => onDateChange(addDaysDateOnly(date, -1))}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button type="button" variant="ghost" className="min-w-0 flex-1 gap-1 rounded-none px-1 @md:gap-2 @md:px-3"
              aria-label={`Pick date, ${selected ? format(selected, 'EEEE d MMMM yyyy') : date}, IST`}>
              <CalendarDays className="hidden size-5 text-primary @md:inline" aria-hidden="true" />
              <span aria-live="polite" className="text-sm font-semibold tracking-tight @md:text-base">
                {selected ? format(selected, 'EEE, d MMM yyyy') : 'Pick date'}
              </span>
              <span className="hidden text-[11px] font-medium text-muted-foreground @sm:inline">IST</span>
              <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" aria-label="Select schedule date"
            className="max-h-[var(--radix-popover-content-available-height)] w-auto overflow-y-auto p-0">
            <DatePickerCalendar
              mode="single"
              today={parseISO(today)}
              selected={selected}
              defaultMonth={selected}
              onSelect={next => {
                if (next) onDateChange(format(next, 'yyyy-MM-dd'));
                setOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
        <Button type="button" variant="ghost" size="icon" className="min-w-9 rounded-l-none"
          aria-label="Next day" onClick={() => onDateChange(addDaysDateOnly(date, 1))}>
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <Button type="button" variant="ghost" size="sm" disabled={date === today}
        className="px-1 text-primary @sm:px-2" onClick={() => onDateChange(today)}>
        Go to today
      </Button>
    </div>
  );
}

function ScheduleWeek({ date, onDateChange }) {
  const monday = startOfWeek(parseISO(date), { weekStartsOn: 1 });
  if (Number.isNaN(monday.getTime())) return null;
  const today = todayIst();
  return (
    <div role="group" aria-label="Schedule week" className="grid grid-cols-7 gap-1 border-b px-2 pb-2 @md:gap-2 @md:px-4 @md:pb-3">
      {Array.from({ length: 7 }, (_, index) => {
        const day = addDays(monday, index);
        const value = format(day, 'yyyy-MM-dd');
        return (
          <button key={value} type="button" aria-label={format(day, 'EEEE d MMMM yyyy')}
            aria-pressed={value === date} aria-current={value === today ? 'date' : undefined}
            className={cn(
              'flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border text-xs focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring @lg:flex-row @lg:gap-2',
              value === date ? 'border-primary bg-primary text-primary-foreground shadow-xs' :
                value === today ? 'border-primary bg-accent text-primary' : 'border-transparent bg-muted/60 text-muted-foreground hover:bg-accent hover:text-primary',
            )}
            onClick={() => onDateChange(value)}>
            <span className="text-[11px] font-medium @lg:text-xs">{format(day, 'EEE')}</span>
            <span className="text-sm font-semibold tabular-nums">{format(day, 'd')}<span className="hidden @md:inline"> {format(day, 'MMM')}</span></span>
          </button>
        );
      })}
    </div>
  );
}

function eventLabel(event) {
  return event.confirmationLabel || event.statusLabel;
}

function DayFilters({ events, status, onStatusChange, search, onSearchChange }) {
  const counts = new Map();
  for (const event of events) {
    const label = eventLabel(event);
    if (!label) continue;
    if (!counts.has(label)) counts.set(label, { label, tone: event.tone, priority: event.needsAction ? 1 : 0, count: 0 });
    counts.get(label).count++;
  }
  // Keep the active filter visible even if the search has no matches for it.
  if (status && !counts.has(status)) counts.set(status, { label: status, priority: 0, count: 0 });
  const options = [
    { label: '', count: events.length },
    ...Array.from(counts.values()).sort((a, b) =>
      b.priority - a.priority || b.count - a.count || a.label.localeCompare(b.label)),
  ];
  const shortcuts = options.length > 5 ? options.slice(0, 4) : options;
  const inMenu = !shortcuts.some(option => option.label === status);
  const selected = status ? counts.get(status) : options[0];

  return (
    <div className="flex items-center gap-2 border-b bg-muted/45 px-3 py-2 @md:px-4">
      <div className="hidden flex-wrap items-center gap-1 @4xl:flex" role="group" aria-label="Filter this day">
        {shortcuts.map(({ label, count, tone }) => (
          <Button type="button" key={label} variant="ghost" size="sm" aria-pressed={status === label}
            className="gap-1.5 border border-transparent px-2.5 text-muted-foreground hover:bg-card aria-pressed:border-border aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-xs"
            onClick={() => onStatusChange(label)}>
            {tone && <span aria-hidden="true" className={cn('size-2 rounded-full border-l-8', tones[tone])} />}
            {label || 'All events'} <span className="font-semibold tabular-nums">{count}</span>
          </Button>
        ))}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" size="sm" aria-label={`Filter by status, ${status || 'All events'}`}
            className={cn('max-w-[46%] justify-between gap-1.5 px-2', shortcuts.length === options.length && '@4xl:hidden')}>
            <span className={cn('truncate', !inMenu && '@4xl:hidden')}>{status || 'All events'} ({selected.count})</span>
            {!inMenu && <span className="hidden @4xl:inline">More</span>}
            <ChevronDown aria-hidden="true" className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup value={status} onValueChange={onStatusChange}>
            {options.map(({ label, count }) => (
              <DropdownMenuRadioItem key={label} value={label} className="min-h-11 justify-between gap-4 sm:min-h-9">
                {label || 'All events'} <span className="text-muted-foreground tabular-nums">{count}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <SearchBar value={search} onChange={onSearchChange} placeholder="Search this day"
        aria-label="Search this day by learner, instructor, vehicle or lesson number"
        className="ml-auto min-w-0 @4xl:max-w-60 [&_input]:text-xs [&_input:placeholder-shown]:pr-1" />
    </div>
  );
}


function TimeRange({ event: { fromAt, toAt } }) {
  const start = formatIstTime(fromAt).replace(/^0/, '');
  const end = formatIstTime(toAt).replace(/^0/, '');
  if (!toAt) return start;
  if (formatIstDate(fromAt) !== formatIstDate(toAt)) {
    return `${formatIstDate(fromAt)}, ${start} – ${formatIstDate(toAt)}, ${end}`;
  }
  return `${start} – ${end}`;
}

function EventStatus({ event }) {
  const Icon = event.statusIcon;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium">
      {Icon && <Icon className="size-3.5" aria-hidden="true" />}
      {eventLabel(event)}
    </span>
  );
}

function EventDetail({ event }) {
  const Icon = event.detailIcon;
  return event.subtitle && (
    <span className="inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
      {Icon && <Icon className="size-3.5 shrink-0" aria-hidden="true" />}
      <span className="wrap-anywhere">{event.subtitle}</span>
    </span>
  );
}

function CalendarEvent({ event, agenda }) {
  const Item = event.onClick ? 'button' : 'div';
  const isLesson = event.kind === 'lesson';
  const time = (
    <span className={cn('text-[13px] font-semibold text-slate-800 tabular-nums', event.cancelled && 'text-muted-foreground line-through')}>
      <TimeRange event={event} />
    </span>
  );
  const title = (
    <span className={cn('min-w-0 text-sm font-semibold wrap-anywhere text-foreground', event.cancelled && 'text-muted-foreground')}>
      {event.title}
    </span>
  );
  const booking = event.confirmationLabel && (
    <span className="text-[11px] font-medium text-muted-foreground">{event.statusLabel}</span>
  );

  return (
    <Item type={event.onClick ? 'button' : undefined} title={event.reference} onClick={event.onClick}
      className={cn(
        'flex w-full min-w-0 flex-col gap-1 rounded-md border-l-[3px] px-3 py-2 text-left',
        tones[event.tone] ?? tones.info,
        event.onClick && 'cursor-pointer transition-shadow hover:shadow-sm hover:ring-1 hover:ring-current/40 focus-visible:ring-2 focus-visible:ring-ring',
        agenda && 'grid grid-cols-[minmax(0,1fr)_fit-content(45%)] items-center gap-x-2 @3xl:grid-cols-[10rem_1fr_1fr_11rem]',
        !agenda && !isLesson && 'col-span-full flex-row flex-wrap items-center gap-x-4 py-3',
      )}>
      {agenda ? (
        <>
          {time}
          <span className="col-start-1 flex min-w-0 flex-col @3xl:col-start-auto">
            {title}
            {event.reference && <span className="text-xs text-muted-foreground">{event.reference}</span>}
          </span>
          <span className="col-span-full flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 @3xl:col-span-1 @3xl:flex-col @3xl:items-start">
            <span className="text-xs font-semibold wrap-anywhere text-foreground">{event.lane}</span>
            <EventDetail event={event} />
          </span>
          <span className="col-start-2 row-span-2 row-start-1 flex flex-col items-end gap-0.5 @3xl:col-auto @3xl:row-auto">
            {booking}
            <EventStatus event={event} />
          </span>
        </>
      ) : isLesson ? (
        <>
          <span className="flex flex-wrap items-center justify-between gap-x-1">{time}{booking}</span>
          {title}
          <span className="mt-auto flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1">
            <EventDetail event={event} />
            <EventStatus event={event} />
          </span>
          <span className="sr-only">{event.lane} {event.reference}</span>
        </>
      ) : (
        <>
          <EventStatus event={event} />
          {time}
          {event.title && <span className="text-xs wrap-anywhere text-muted-foreground">{event.title}</span>}
        </>
      )}
    </Item>
  );
}

function DaySchedule({ events, laneLabel }) {
  const groups = new Map();
  for (const event of events) {
    const id = event.laneId || event.lane;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(event);
  }
  const lanes = [...groups.values()].sort((a, b) => a[0].lane.localeCompare(b[0].lane, undefined, { numeric: true }));

  return (
    <div className="divide-y">
      {lanes.map(items => {
        const { laneId, lane, laneIcon: Icon } = items[0];
        const count = items.filter(item => item.kind === 'lesson' && !item.cancelled).length;
        const cancelled = items.filter(item => item.cancelled).length;
        const summary = [
          count > 0 && `${count} ${count === 1 ? 'lesson' : 'lessons'}`,
          cancelled > 0 && `${cancelled} cancelled`,
        ].filter(Boolean).join(' · ');
        return (
          <section key={laneId || lane} aria-label={lane} className="grid @3xl:grid-cols-[12.75rem_minmax(0,1fr)]">
            <div className="flex items-center gap-2.5 bg-muted/30 px-3 py-2 @3xl:border-r @3xl:px-4">
              <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-primary">
                {Icon ? <Icon className="size-4" /> : lane.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}
              </span>
              <div className="flex flex-1 items-center justify-between gap-1 @3xl:block">
                <h2 className="text-[13px] font-semibold wrap-anywhere text-foreground"
                  aria-label={items[0].kind === 'hold' ? lane : `${laneLabel} ${lane}`}>{lane}</h2>
                {summary && <span className="text-xs text-muted-foreground @3xl:block">{summary}</span>}
              </div>
            </div>
            <div className="grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,13.5rem),1fr))] gap-2 px-3 py-2.5">
              {items.map(event => <CalendarEvent key={event.id} event={event} />)}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function CalendarResults({ events, view, laneLabel }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const query = search.trim().toLowerCase();
  const matches = events.filter(event => !query || [event.title, event.subtitle, event.lane, event.reference]
    .some(value => value?.toLowerCase().includes(query)));
  const visible = matches
    .filter(event => !status || eventLabel(event) === status)
    .sort((a, b) => Date.parse(a.fromAt) - Date.parse(b.fromAt));

  return (
    <>
      <DayFilters events={matches} status={status} onStatusChange={setStatus} search={search} onSearchChange={setSearch} />
      <span className="sr-only" role="status">{visible.length} matching events</span>
      {!visible.length ? (
        <div className="p-3">
          <EmptyState title="No matching events" action={
            <Button size="sm" variant="secondary" onClick={() => { setSearch(''); setStatus(''); }}>Clear filters</Button>
          } />
        </div>
      ) : view === 'agenda' ? (
        <ol aria-label="Daily agenda" className="space-y-1.5 p-3">
          {visible.map(event => (
            <li key={event.id}><CalendarEvent event={event} agenda /></li>
          ))}
        </ol>
      ) : <DaySchedule events={visible} laneLabel={laneLabel} />}
    </>
  );
}

export function Calendar({
  date,
  onDateChange,
  events,
  view = 'day',
  laneLabel = 'Schedule',
  controls,
  loading,
  error,
  onRetry,
  className,
}) {
  return (
    <div className={cn('@container bg-card', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-2 @xs:px-3 @md:px-4 @md:py-3">
        <CalendarDate date={date} onDateChange={onDateChange} />
        {controls && <div className="flex w-full justify-between gap-2 @3xl:w-auto @3xl:gap-4">{controls}</div>}
      </div>
      <ScheduleWeek date={date} onDateChange={onDateChange} />
      {loading ? (
        <div className="p-3"><LoadingSkeleton rows={5} /></div>
      ) : error && (!events.length || error.status === 401 || error.status === 403) ? (
        <div className="p-3"><ErrorState title="Could not load the schedule" error={error} onRetry={onRetry} /></div>
      ) : events.length ? (
        <>
          {error && <StaleBanner onRefresh={onRetry} />}
          <CalendarResults key={date + laneLabel} events={events} view={view} laneLabel={laneLabel} />
        </>
      ) : (
        <div className="p-3">
          <EmptyState title="Nothing scheduled for this day" description="Use Find Slots & Book to check availability." />
        </div>
      )}
    </div>
  );
}
