import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { eachDayOfInterval, format, parseISO } from 'date-fns';
import { ChevronDown, Moon, Sun, Sunrise } from 'lucide-react';
import { DateTime, EmptyState, ErrorState, LoadingSkeleton, SearchBar } from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useToast } from '@/context/ToastContext';
import { formatIstTime } from '@/lib/datetime';
import { formatInr } from '@/lib/money';
import { queryKeys } from '@/lib/queryKeys';
import { staffApi } from '../api';
import { isoToIstDatetimeLocal } from '../utils';
import { LearnerContact } from './LearnerContact';
import { LessonDateRange } from './LessonDateRange';
import { SchedulingRequests } from './SchedulingRequests';
import { lessonProposal } from './lessonProposal';

async function activePackages(signal) {
  const params = { status: 'ACTIVE', size: 100 };
  const first = await staffApi.listPackages({ ...params, page: 0 }, signal);
  const items = [...first.items];
  for (let page = 1; page < first.totalPages; page++) {
    const next = await staffApi.listPackages({ ...params, page }, signal);
    items.push(...next.items);
  }
  return items;
}

function PackagePicker({ pkg, onSelect }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const packages = useQuery({
    queryKey: queryKeys.scheduling.packages({ status: 'ACTIVE', allPages: true }),
    queryFn: ({ signal }) => activePackages(signal),
    enabled: open,
  });
  const matches = packages.data?.filter(p =>
    [p.learnerName, p.learnerPhone, p.courseName, p.enrolmentNo].some(value =>
      value?.toLowerCase().includes(search.trim().toLowerCase())));
  return (
    <Field label="Learner & course" htmlFor="slot-learner" className="min-w-0">
      <Popover open={open} onOpenChange={next => { setOpen(next); setSearch(''); }}>
        <PopoverTrigger asChild>
          <Button id="slot-learner" variant="secondary" className="w-full justify-between px-3 font-normal">
            <span className="truncate">{pkg ? `${pkg.learnerName} · ${pkg.courseName}` : 'Choose a learner'}</span>
            <ChevronDown aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-64 space-y-2 p-2">
          <SearchBar aria-label="Search learner packages" placeholder="Name, phone or course" value={search} onChange={setSearch} />
          <div className="max-h-64 overflow-y-auto">
            {packages.isLoading ? <LoadingSkeleton rows={3} /> : packages.isError ? (
              <ErrorState error={packages.error} onRetry={() => packages.refetch()} />
            ) : matches?.length ? matches.map(p => (
              <button key={p.id} type="button" aria-pressed={pkg?.id === p.id}
                className="block w-full cursor-pointer rounded-md p-2 text-left text-xs hover:bg-muted aria-pressed:bg-accent"
                onClick={() => { setOpen(false); onSelect(p.id); }}>
                <span className="font-semibold">{p.learnerName}</span> · {p.learnerPhone}
                <span className="block text-muted-foreground">{p.courseName} · {p.lessonsLeftToBook} left</span>
              </button>
            )) : <p className="p-2 text-xs">No matching active packages.</p>}
          </div>
        </PopoverContent>
      </Popover>
    </Field>
  );
}

const periods = [
  { label: 'Morning', icon: Sunrise },
  { label: 'Afternoon', icon: Sun },
  { label: 'Evening', icon: Moon },
];

function DailyTimes({ dates, slots, instructorId, womanOnly, onChoose, busy }) {
  const [chosenDay, setChosenDay] = useState('');
  const [periodIndex, setPeriodIndex] = useState(0);
  const days = new Map(dates.map(date => [date, []]));
  for (const slot of slots) {
    const match = slot.options.find(o => (!instructorId || o.instructorId === instructorId) && (!womanOnly || o.woman));
    if (!match) continue;
    const [day, time] = isoToIstDatetimeLocal(slot.fromAt).split('T');
    const period = time < '12:00' ? 0 : time < '17:00' ? 1 : 2;
    days.get(day)?.push({ ...slot, match, period });
  }
  const first = dates.find(day => days.get(day).length);
  if (!first) return <EmptyState title="No free times" description="Choose another instructor or date range." />;
  const selected = days.get(chosenDay)?.length ? chosenDay : first;
  const times = days.get(selected);
  const activePeriod = times.some(t => t.period === periodIndex) ? periodIndex : times[0].period;
  const visible = times.filter(t => t.period === activePeriod);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1" role="group" aria-label="Lesson day">
        {dates.map(day => {
          const date = parseISO(day);
          const count = days.get(day).length;
          return (
            <button type="button" key={day} disabled={!count} aria-pressed={selected === day}
              className="min-w-[4.4rem] flex-1 cursor-pointer rounded-md border border-border px-1 py-2 text-center text-xs hover:bg-accent disabled:cursor-default disabled:bg-muted/50 disabled:text-muted-foreground aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              onClick={() => setChosenDay(day)}>
              <span className="block whitespace-nowrap font-semibold">{format(date, 'EEE d MMM')}</span>
              <span className="mt-0.5 block text-[11px]">{count ? `${count} free` : 'No slots'}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-lg bg-muted p-1" role="group" aria-label="Time of day">
          {periods.map(({ label, icon: Icon }, index) => (
            <button type="button" key={label} aria-pressed={activePeriod === index}
              disabled={!times.some(t => t.period === index)}
              onClick={() => setPeriodIndex(index)}
              className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground disabled:cursor-default disabled:opacity-50 aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-xs sm:min-h-8">
              <Icon aria-hidden="true" className="hidden size-3.5 sm:block" />{label}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">Choose a start time (IST)</span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-1.5">
        {visible.map(({ fromAt, match }) => (
          <Button key={fromAt} size="sm" variant="secondary" disabled={busy}
            title={`${match.instructorName} · ${match.vehicleCode}`}
            className="px-1 font-medium tabular-nums hover:border-primary hover:bg-accent hover:text-primary"
            onClick={() => onChoose([{ fromAt, ...match }])}>
            {formatIstTime(fromAt)}
          </Button>
        ))}
      </div>
    </div>
  );
}

function LessonPlan({ params, dates, onChoose, busy }) {
  const [time, setTime] = useState('07:00');
  const request = {
    ...params, startOn: dates[0], preferredTime: time,
    daysOfWeek: [1, 2, 3, 4, 5, 6, 7], count: dates.length,
  };
  const preview = useMutation({ mutationFn: body => staffApi.previewLessonPlan(body) });
  const current = JSON.stringify(preview.variables) === JSON.stringify(request);
  const days = current ? preview.data?.days : null;
  const available = days?.filter(d => d.available && d.fromAt && (!params.instructorId || d.instructorId === params.instructorId));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Start time (IST)" htmlFor="plan-time">
          <Input id="plan-time" type="time" value={time} onChange={e => setTime(e.target.value)} />
        </Field>
        <Button variant="secondary" disabled={!time || busy} loading={preview.isPending} onClick={() => preview.mutate(request)}>
          Check {dates.length} {dates.length === 1 ? 'day' : 'days'}
        </Button>
        {available?.length > 0 && (
          <Button loading={busy} onClick={() => onChoose(available)}>Review {available.length} {available.length === 1 ? 'lesson' : 'lessons'}</Button>
        )}
      </div>
      {current && preview.isError && <p role="alert" className="text-sm text-rose-700">{preview.error.message}</p>}
      {days && (
        <ul className="divide-y divide-border text-xs">
          {days.map(d => (
            <li className="flex items-center justify-between gap-2 py-2" key={d.date}>
              <DateTime value={d.date} mode="dateOnly" />
              {available.includes(d) ? <span>{formatIstTime(d.fromAt)} · {d.instructorName} · {d.vehicleCode}</span>
                : <span className="text-muted-foreground">Unavailable</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function LessonSlotFinder({ packageId, onPackageChange, singleRange, setSingleRange, instructors, onReview, onBooked, onViewDate }) {
  const { pushToast } = useToast();
  const [receipt, setReceipt] = useState(null);
  const [planRange, setPlanRange] = useState(null);
  const multiple = Boolean(planRange);
  const range = planRange ?? singleRange;
  const [instructor, setInstructor] = useState('');
  const [planVersion, setPlanVersion] = useState(0);
  const packageQuery = useQuery({
    queryKey: queryKeys.scheduling.packageDetail(packageId),
    queryFn: ({ signal }) => staffApi.getPackage(packageId, signal),
    enabled: Boolean(packageId),
  });
  const pkg = packageQuery.data;
  const instructorId = instructor && instructor !== 'women' ? instructor : undefined;
  const womanOnly = Boolean(pkg?.wantsWomanInstructor || instructor === 'women');
  const eligible = (instructors.data?.items ?? []).filter(person =>
    (!pkg?.wantsWomanInstructor || person.gender === 'FEMALE') &&
    (pkg?.vehicleType === 'SCOOTER' ? person.canTeachScooter !== false : person.canTeachCar !== false));
  const preference = { instructorId, womanOnly: womanOnly || undefined };
  const params = { learnerId: pkg?.learnerId, vehicleType: pkg?.vehicleType, ...range, ...preference };
  const dates = eachDayOfInterval({ start: parseISO(range.from), end: parseISO(range.to) }).map(date => format(date, 'yyyy-MM-dd'));
  const active = pkg?.status === 'ACTIVE';
  const slots = useQuery({
    queryKey: queryKeys.scheduling.slots(params),
    queryFn: ({ signal }) => staffApi.findSlots(params, signal),
    enabled: active && !multiple,
    refetchOnWindowFocus: 'always',
  });
  const booking = useMutation({
    mutationFn: ({ choices, acceptExtraCharge }) => {
      const common = { packageId, confirmedWithLearner: true, acceptExtraCharge };
      return choices.length === 1
        ? staffApi.bookLesson({ ...common, ...choices[0] })
        : staffApi.bookLessonPlan({ ...common, slots: choices });
    },
    onMutate: () => setReceipt(null),
    onSuccess: (result, { choices }) => {
      const saved = result.days?.filter(day => day.bookedLessonId);
      const date = saved ? saved[0]?.date : isoToIstDatetimeLocal(choices[0].fromAt).split('T')[0];
      if (date) setReceipt({ date, count: saved?.length ?? 1 });
      if (result.days) {
        const booked = result.days.filter(d => d.bookedLessonId).length;
        const failed = result.days.filter(d => !d.bookedLessonId);
        pushToast({
          tone: failed.length ? 'warning' : 'success',
          title: `${booked} of ${result.days.length} lessons booked`,
          description: failed.length ? `Check availability again for ${failed.map(d => format(parseISO(d.date), 'd MMM')).join(', ')}.` : undefined,
        });
      } else {
        pushToast({ tone: result.warnings?.length ? 'warning' : 'success', title: `Lesson booked · ${result.lesson.lessonNo}`, description: result.warnings?.join(' ') });
      }
    },
    onError: err => pushToast({
      tone: 'error',
      title: err.code === 'SLOT_TAKEN' ? 'That time was just taken. Choose another available time.' : 'Booking failed',
      description: err.code === 'SLOT_TAKEN' ? undefined : err.message,
    }),
    onSettled: () => {
      setPlanVersion(value => value + 1);
      onBooked();
    },
  });

  function review(lessons) {
    const choices = lessons.map(({ fromAt, instructorId, vehicleId }) => ({ fromAt, instructorId, vehicleId }));
    const extra = lessons.length - Math.max(0, pkg.lessonsLeftToBook);
    const price = pkg.extraLessonPrice != null ? ` at ${formatInr(pkg.extraLessonPrice)} each` : '';
    onReview({
      learnerId: pkg.learnerId,
      learnerName: pkg.learnerName,
      phone: pkg.learnerPhone,
      proposal: lessons.map(d => lessonProposal(d.fromAt, d.vehicleCode, d.instructorName)).join('\n'),
      extraCharge: extra > 0 ? `Accept the charge for ${extra} extra ${extra === 1 ? 'lesson' : 'lessons'}${price}` : null,
      save: (_, acceptExtraCharge) => booking.mutate({ choices, acceptExtraCharge }),
    });
  }

  return (
    <div className="@container/booking space-y-3">
      <div className="grid gap-3 @min-[36rem]/booking:grid-cols-2 @min-[52rem]/booking:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(17rem,1fr)]">
        <PackagePicker pkg={pkg} onSelect={onPackageChange} />
        <Field label="Instructor" htmlFor="slot-instructor">
          <Select id="slot-instructor" disabled={!active} value={instructor} onChange={e => setInstructor(e.target.value)}>
            <option value="">{pkg?.wantsWomanInstructor ? 'Any woman instructor' : 'Any available instructor'}</option>
            {!pkg?.wantsWomanInstructor && <option value="women">Women instructors only</option>}
            {eligible.map(person => <option key={person.id} value={person.id}>{person.fullName} · {person.code}</option>)}
          </Select>
        </Field>
        <div className="space-y-1 @min-[36rem]/booking:col-span-2 @min-[52rem]/booking:col-span-1">
          <p className="text-xs font-medium">Dates</p>
          <LessonDateRange range={range} onChange={multiple ? setPlanRange : setSingleRange} maxDays={multiple ? 30 : 7} />
        </div>
      </div>
      {receipt && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          <span><strong>{receipt.count === 1 ? 'Lesson booked' : receipt.count + ' lessons booked'}</strong> for {pkg?.learnerName} &middot; {receipt.count > 1 && 'First lesson '}{format(parseISO(receipt.date), 'EEE, d MMM yyyy')}</span>
          <Button size="sm" variant="secondary" onClick={() => onViewDate(receipt.date)}>View in calendar</Button>
        </div>
      )}
      {instructors.isError && <p role="alert" className="text-xs text-rose-700">Could not load instructors. <button className="underline" onClick={() => instructors.refetch()}>Retry</button></p>}
      {packageQuery.isLoading ? <LoadingSkeleton rows={3} /> : packageQuery.isError ? (
        <ErrorState error={packageQuery.error} onRetry={() => packageQuery.refetch()} />
      ) : !active ? (
        <p className="border-t pt-4 pb-2 text-sm text-muted-foreground">
          {pkg ? 'This package is no longer active. Choose another learner or course.' : 'Choose a learner to see available times.'}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
              <strong className="text-foreground">{pkg.lessonsLeftToBook} of {pkg.lessonsTotal} lessons left</strong>
              <span>· {pkg.lessonMinutes} min{pkg.pickupRequired && ' · Home pickup'}</span>
              <details>
                <summary className="cursor-pointer font-medium text-primary">Contact &amp; requests</summary>
                <div className="mt-2">
                  <LearnerContact phone={pkg.learnerPhone} />
                  <SchedulingRequests learnerId={pkg.learnerId} />
                </div>
              </details>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setPlanRange(multiple ? null : singleRange)}>
              {multiple ? 'Back to single lesson' : 'Plan multiple lessons'}
            </Button>
          </div>
          {multiple ? (
            <LessonPlan key={planVersion} params={{ packageId, ...preference }} dates={dates} busy={booking.isPending} onChoose={review} />
          ) : slots.isLoading ? <LoadingSkeleton rows={4} /> : slots.isError ? (
            <ErrorState error={slots.error} onRetry={() => slots.refetch()} />
          ) : (
            <DailyTimes key={JSON.stringify(params)} slots={slots.data ?? []} dates={dates}
              instructorId={instructorId} womanOnly={womanOnly} onChoose={review} busy={booking.isPending} />
          )}
        </>
      )}
    </div>
  );
}
