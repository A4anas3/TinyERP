import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, History, UserRound } from 'lucide-react';
import { DataTable, DateTime, ErrorState } from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { queryKeys } from '@/lib/queryKeys';
import { staffApi } from '../api';
import { useDebounce } from '../hooks/useDebounce';
import { enumLabel } from '../utils';
import { StatusBadge } from './StaffShared';

function source(lesson) {
  return ({ APP: 'Learner app', STAFF: 'Staff portal', SYSTEM: 'System' })[lesson.bookedVia] || 'Unknown source';
}

export function BookingInfo({ lesson }) {
  const events = [...(lesson.changeLogs ?? [])].sort((a, b) => Date.parse(a.doneAt) - Date.parse(b.doneAt));
  const booking = events.find(event => event.action === 'BOOKED');
  const time = booking?.doneAt || lesson.createdAt;
  return (
    <section aria-label="Booking details" className="rounded-lg border bg-muted/40">
      <div className="grid gap-3 p-3 sm:grid-cols-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 font-semibold text-primary"><UserRound size={15} />Booked by</h3>
          <p className="my-1 break-all text-sm font-semibold">{booking?.doneByEmail || (lesson.bookedVia === 'SYSTEM' ? 'System' : 'Account not recorded')}</p>
          <p className="text-muted-foreground">{source(lesson)}{time && <> &middot; <DateTime value={time} mode="datetime" /></>}</p>
        </div>
        {lesson.confirmationStatus === 'CONFIRMED' && (
          <div className="min-w-0">
            <h3 className="font-semibold">Confirmed by</h3>
            <p className="my-1 break-all text-sm">{lesson.confirmedByEmail || 'Account not recorded'}</p>
            <p className="text-muted-foreground">{lesson.confirmedVia && enumLabel(lesson.confirmedVia)} {lesson.confirmedAt && <DateTime value={lesson.confirmedAt} mode="datetime" />}</p>
          </div>
        )}
      </div>
      {events.length > 0 && (
        <details className="border-t">
          <summary className="cursor-pointer px-3 py-2.5 font-medium text-primary"><History className="mx-1 inline" size={14} />Booking history ({events.length})</summary>
          <ol className="max-h-48 divide-y overflow-auto px-3">
            {events.reverse().map(event => (
              <li key={event.id} className="py-2">
                <div className="flex flex-wrap justify-between gap-1"><strong>{enumLabel(event.action)}</strong><DateTime value={event.doneAt} mode="datetime" /></div>
                <p className="break-all text-muted-foreground">{event.doneByEmail || 'Account not recorded'}</p>
                {event.reason && <p className="break-words">{event.reason}</p>}
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}

function Learner({ lesson }) {
  return <div><strong>{lesson.learnerName || enumLabel(lesson.kind)}</strong><p className="text-xs text-muted-foreground">{lesson.lessonNo}</p></div>;
}

function Status({ lesson }) {
  return <div className="flex flex-wrap gap-1"><StatusBadge status={lesson.status} />{lesson.status === 'BOOKED' && <StatusBadge status={lesson.confirmationStatus || 'PENDING'} />}</div>;
}

const bookingColumns = [
  { key: 'learner', header: 'Learner / lesson', sortField: 'lessonNo', render: r => <Learner lesson={r} /> },
  { key: 'fromAt', header: 'Time (IST)', sortField: 'fromAt', render: r => <DateTime value={r.fromAt} mode="datetime" /> },
  { key: 'instructor', header: 'Instructor / vehicle', render: r => <div>{r.instructorName || 'Unassigned'}<p className="text-xs text-muted-foreground">{r.vehicleCode || 'No vehicle'}</p></div> },
  { key: 'source', header: 'Booked via', render: source },
  { key: 'status', header: 'Status', sortField: 'status', render: r => <Status lesson={r} /> },
  { key: 'details', header: '', render: () => <ChevronRight size={16} className="text-primary" /> },
];

export function BookingsTable(props) {
  return <DataTable compact columns={bookingColumns} mobileCardRender={lesson => <BookingCard lesson={lesson} />} {...props} />;
}

function BookingCard({ lesson }) {
  return (
    <div className="space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2"><Learner lesson={lesson} /><ChevronRight size={16} className="text-primary" /></div>
      <p className="font-medium"><DateTime value={lesson.fromAt} mode="datetime" /> &middot; {source(lesson)}</p>
      <p className="text-muted-foreground">{lesson.instructorName || 'Unassigned'} &middot; {lesson.vehicleCode || 'No vehicle'}</p>
      <Status lesson={lesson} />
    </div>
  );
}

export function SeatPicker({ onBook, busy }) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const q = useDebounce(search.trim());
  const params = { q, page: 0, size: 10 };
  const learners = useQuery({
    queryKey: queryKeys.learners.list(params),
    queryFn: ({ signal }) => staffApi.listLearners(params, signal),
    enabled: Boolean(q) && !selected,
  });
  return (
    <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm">
      <label className="block font-medium" htmlFor="seat-search">Reserve a seat</label>
      {selected ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-auto">{selected.fullName} &middot; {selected.phone}</span>
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => setSelected(null)}>Change</Button>
          <Button size="sm" loading={busy} onClick={() => onBook(selected.id)}>Book Seat</Button>
        </div>
      ) : (
        <>
          <Input id="seat-search" placeholder="Search by learner name or phone" value={search} onChange={e => setSearch(e.target.value)} />
          {search.trim() && (search.trim() !== q || learners.isLoading ? <p role="status">Searching...</p> :
            learners.isError ? <ErrorState error={learners.error} onRetry={() => learners.refetch()} /> :
            !learners.data?.items.length ? <p role="status">No matching learners</p> :
            <div className="max-h-48 divide-y overflow-auto">
              {learners.data.items.map(person => (
                <button type="button" key={person.id} className="block w-full rounded px-2 py-2.5 text-left hover:bg-accent focus-visible:bg-accent" onClick={() => setSelected(person)}>
                  <strong>{person.fullName}</strong> &middot; {person.phone} &middot; {person.learnerNo}
                </button>
              ))}
            </div>)}
        </>
      )}
    </div>
  );
}
