import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { lessonProposal } from '../components/lessonProposal';
import { SchedulingRequests } from '../components/SchedulingRequests';
import { LearnerContact } from '../components/LearnerContact';
import { BellDot, BookOpen, CalendarDays, CalendarPlus, CheckCircle2, List, PhoneCall, Plus } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { addDaysDateOnly, todayIst } from '@/lib/datetime';
import { BookingInfo, BookingsTable, SeatPicker } from '../components/BookingInfo';
import { Pagination } from '@/components/erp/Pagination';
import { LessonSlotFinder } from '../components/LessonSlotFinder';
import { useAuth } from '@/context/AuthContext';
import { canPerformAction } from '@/permissions/permissions';
import { useToast } from '@/context/ToastContext';
import { AppError } from '@/types/api';
import {
  DateTime,
  EmptyState,
  ErrorState,
  FilterBar,
  LoadingSkeleton,
  ModuleHeader,
} from '@/components/erp';
import { TimetableBoard } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { CheckboxField, Field, Input, Select, Textarea } from '@/components/ui/field';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { staffApi } from '../api';
import { useListParams } from '../hooks/useDebounce';
import { PageSizeSelector, ReasonConfirmDialog, StatusBadge } from '../components/StaffShared';
import { datetimeLocalToIstIso, enumLabel, errorDescription, isoToIstDatetimeLocal } from '../utils';

const sections = [
  { id: 'calendar', label: 'Calendar', short: 'Calendar', icon: CalendarDays },
  { id: 'lessons', label: 'Bookings', short: 'Bookings', icon: List },
  { id: 'slots', label: 'Book lesson', short: 'Book', icon: CalendarPlus },
  { id: 'attention', label: 'Alerts', short: 'Alerts', icon: BellDot },
  { id: 'classes', label: 'Classes', short: 'Classes', icon: BookOpen },
];

export function SchedulingPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { pushToast } = useToast();
  const canBackfillPackage = canPerformAction(user, 'backfillPackage');

  const list = useListParams('scheduling', { size: 20, sortField: 'fromAt', sortDir: 'asc' });
  const activeTab = list.getParam('tab') || 'calendar';
  const dateParam = list.getParam('date') || todayIst();
  const packageIdParam = list.getParam('packageId') || '';

  const [calGroupBy, setCalGroupBy] = useState('instructor');
  const [calView, setCalView] = useState('day');

  // Lesson detail & actions
  const [selectedLessonId, setSelectedLessonId] = useState(null);
  const [review, setReview] = useState(null);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveFromAt, setMoveFromAt] = useState('');
  const [moveReason, setMoveReason] = useState('');
  const [moveWaive, setMoveWaive] = useState(false);
  const [moveAcceptLate, setMoveAcceptLate] = useState(false);
  const [cancelLessonOpen, setCancelLessonOpen] = useState(false);
  const [cancelBy, setCancelBy] = useState('LEARNER');
  const [cancelWaive, setCancelWaive] = useState(false);
  const [cancelAcceptLate, setCancelAcceptLate] = useState(false);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [reassignInstId, setReassignInstId] = useState('');
  const [reassignVehId, setReassignVehId] = useState('');
  const [reassignAllowOffShift, setReassignAllowOffShift] = useState(false);
  const [giveBackOpen, setGiveBackOpen] = useState(false);
  const [closeLessonOpen, setCloseLessonOpen] = useState(false);
  const [endKm, setEndKm] = useState('');
  const [closeAs, setCloseAs] = useState('COMPLETED');
  const [stopReason, setStopReason] = useState('');
  const [paidMinutes, setPaidMinutes] = useState('');
  const [paidMinutesReason, setPaidMinutesReason] = useState('');
  const [acceptExtraCharge, setAcceptExtraCharge] = useState(false);
  const [slotRange, setSlotRange] = useState(() => ({ from: todayIst(), to: addDaysDateOnly(todayIst(), 6) }));

  // Classes
  const [classCreateOpen, setClassCreateOpen] = useState(false);
  const [classTitle, setClassTitle] = useState('');
  const [classType, setClassType] = useState('THEORY');
  const [classRoom, setClassRoom] = useState('Room A');
  const [classTeacher, setClassTeacher] = useState('');
  const [classCapacity, setClassCapacity] = useState('15');
  const [classStart, setClassStart] = useState('');
  const [classEnd, setClassEnd] = useState('');
  const [selectedClassId, setSelectedClassId] = useState(null);
  const [rosterPage, setRosterPage] = useState(0);

  const timetableQuery = useQuery({
    refetchOnWindowFocus: 'always',
    queryKey: queryKeys.scheduling.timetable(dateParam),
    queryFn: ({ signal }) => staffApi.getTimetable(dateParam, signal),
    enabled: activeTab === 'calendar',
  });

  const lessonParams = useMemo(
    () => ({
      fromDate: list.getParam('fromDate') || undefined,
      toDate: list.getParam('toDate') || undefined,
      status: list.getParam('status') || undefined,
      confirmation: list.getParam('confirmation') || undefined,
      page: list.page,
      size: list.size,
      sort: list.sortParam,
    }),
    [list],
  );

  const lessonsQuery = useQuery({
    refetchOnWindowFocus: 'always',
    queryKey: queryKeys.scheduling.lessons(lessonParams),
    queryFn: ({ signal }) => staffApi.listLessons(lessonParams, signal),
    enabled: activeTab === 'lessons',
    placeholderData: (prev) => prev,
  });

  const lessonDetailQuery = useQuery({
    refetchOnWindowFocus: 'always',
    queryKey: queryKeys.scheduling.lessonDetail(selectedLessonId ?? ''),
    queryFn: ({ signal }) => staffApi.getLesson(selectedLessonId, signal),
    enabled: Boolean(selectedLessonId),
  });

  const attentionQuery = useQuery({
    refetchOnWindowFocus: 'always',
    queryKey: queryKeys.scheduling.needsAttention(),
    queryFn: ({ signal }) => staffApi.getNeedsAttentionLessons(signal),
    enabled: activeTab === 'attention',
  });

  const unconfirmedQuery = useQuery({
    refetchOnWindowFocus: 'always',
    queryKey: queryKeys.scheduling.unconfirmed(dateParam),
    queryFn: ({ signal }) => staffApi.getUnconfirmedLessons(dateParam, signal),
    enabled: activeTab === 'attention',
  });

  // Both the slot finder and lesson reassignment use the active instructor list.
  const instructorsQuery = useQuery({
    queryKey: queryKeys.instructors.list({ active: true, size: 100 }),
    queryFn: ({ signal }) => staffApi.listInstructors({ active: true, page: 0, size: 100 }, signal),
    enabled: reassignOpen || activeTab === 'slots',
  });

  const lessonDate = lessonDetailQuery.data?.lessonOn || dateParam;
  const bookableVehiclesQuery = useQuery({
    queryKey: queryKeys.scheduling.bookableVehicles({ date: lessonDate }),
    queryFn: ({ signal }) => staffApi.listBookableVehicles({ date: lessonDate }, signal),
    enabled: reassignOpen,
  });

  const classesQuery = useQuery({
    queryKey: queryKeys.classes.list({ page: list.page, size: list.size }),
    queryFn: ({ signal }) => staffApi.listClasses({ page: list.page, size: list.size }, signal),
    enabled: activeTab === 'classes',
  });

  const selectedClass = classesQuery.data?.items.find(cls => cls.id === selectedClassId);
  const classBookingsQuery = useQuery({
    queryKey: queryKeys.classes.bookings(selectedClassId ?? '', rosterPage),
    queryFn: ({ signal }) => staffApi.listClassBookings(selectedClassId, { page: rosterPage, size: 50 }, signal),
    enabled: Boolean(selectedClassId),
  });

  const refreshSchedule = () => {
    void queryClient.invalidateQueries({ queryKey: ['scheduling', 'timetable'] });
    void queryClient.invalidateQueries({ queryKey: ['scheduling', 'lessons'] });
    void queryClient.invalidateQueries({ queryKey: queryKeys.scheduling.needsAttention() });
    void queryClient.invalidateQueries({ queryKey: ['scheduling', 'unconfirmed'] });
    void queryClient.invalidateQueries({ queryKey: queryKeys.calls.all() });
    if (selectedLessonId) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.scheduling.lessonDetail(selectedLessonId) });
    }
    void queryClient.invalidateQueries({ queryKey: ['scheduling', 'packages'] });
    void queryClient.invalidateQueries({ queryKey: ['scheduling', 'package'] });
    void queryClient.invalidateQueries({ queryKey: ['scheduling', 'slots'] });
  };

  const handleSlotTaken = (err) => {
    if (err instanceof AppError && err.code === 'SLOT_TAKEN') {
      void queryClient.invalidateQueries({ queryKey: ['scheduling', 'slots'] });
    }
    pushToast({ tone: 'error', title: 'Scheduling error', description: errorDescription(err) });
  };

  const moveMutation = useMutation({
    mutationFn: () => {
      const lesson = lessonDetailQuery.data;
      if (!lesson) throw new Error('No lesson selected.');
      return staffApi.moveLesson(lesson.id, {
        newFromAt: datetimeLocalToIstIso(moveFromAt),
        reason: moveReason.trim() || null,
        waiveLate: moveWaive,
        acceptLateCount: moveAcceptLate,
        confirmedWithLearner: true,
        version: lesson.version,
      });
    },
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Lesson moved' });
      setMoveOpen(false);
      refreshSchedule();
    },
    onError: handleSlotTaken,
  });

  const cancelMutation = useMutation({
    mutationFn: (reason) => {
      const lesson = lessonDetailQuery.data;
      if (!lesson) throw new Error('No lesson selected.');
      return staffApi.cancelLesson(lesson.id, {
        cancelledBy: cancelBy,
        reason,
        waiveLate: cancelWaive,
        acceptLateCount: cancelAcceptLate,
        version: lesson.version,
      });
    },
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Lesson cancelled' });
      setCancelLessonOpen(false);
      refreshSchedule();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Cancel failed', description: errorDescription(err) }),
  });

  const confirmMutation = useMutation({
    mutationFn: (via) => staffApi.confirmLesson(selectedLessonId, { via }),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Lesson confirmed' });
      refreshSchedule();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Confirm failed', description: errorDescription(err) }),
  });

  const reassignMutation = useMutation({
    mutationFn: (agreedVia) => {
      const lesson = lessonDetailQuery.data;
      if (!lesson) throw new Error('No lesson selected.');
      return staffApi.reassignLesson(lesson.id, {
        instructorId: reassignInstId || null,
        vehicleId: reassignVehId || null,
        allowOffShift: reassignAllowOffShift,
        agreedVia,
        version: lesson.version,
      });
    },
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Lesson reassigned' });
      setReassignOpen(false);
      refreshSchedule();
    },
    onError: handleSlotTaken,
  });

  const giveBackMutation = useMutation({
    mutationFn: (reason) => staffApi.giveBackLesson(selectedLessonId, reason),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Lesson given back to package' });
      setGiveBackOpen(false);
      refreshSchedule();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Give-back failed', description: errorDescription(err) }),
  });

  const startMutation = useMutation({
    mutationFn: (id) => staffApi.startLesson(id),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Lesson started' });
      refreshSchedule();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Start failed', description: errorDescription(err) }),
  });

  const closeLessonMutation = useMutation({
    mutationFn: () =>
      staffApi.closeLesson(selectedLessonId, {
        endKm: endKm ? Number(endKm) : null,
        closeAs,
        stopReason: closeAs === 'STOPPED' ? stopReason.trim() || null : null,
        paidMinutes: paidMinutes ? Number(paidMinutes) : null,
        paidMinutesReason: paidMinutes ? paidMinutesReason.trim() || null : null,
      }),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Lesson closed' });
      setCloseLessonOpen(false);
      refreshSchedule();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Close failed', description: errorDescription(err) }),
  });

  const createClassMutation = useMutation({
    mutationFn: () =>
      staffApi.createClass({
        sessionType: classType,
        title: classTitle.trim(),
        room: classRoom.trim(),
        vehicleType: classType === 'SIMULATOR' ? 'CAR' : null,
        startsAt: datetimeLocalToIstIso(classStart),
        endsAt: datetimeLocalToIstIso(classEnd),
        teacherName: classTeacher.trim(),
        capacity: Number(classCapacity) || 15,
      }),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Class created' });
      setClassCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: queryKeys.classes.all() });
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Create class failed', description: errorDescription(err) }),
  });

  const bookPlaceMutation = useMutation({
    mutationFn: learnerId => staffApi.bookClassPlace(selectedClassId, { learnerId, vehicleType: selectedClass?.vehicleType ?? undefined }),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Seat booked' });
      setRosterPage(0);
      void queryClient.invalidateQueries({ queryKey: queryKeys.classes.all() });
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Seat booking failed', description: errorDescription(err) }),
  });

  const markAttendanceMutation = useMutation({
    mutationFn: (vars) =>
      staffApi.markClassAttendance(selectedClassId, [vars]),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Attendance saved' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.classes.bookings(selectedClassId, rosterPage) });
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Attendance failed', description: errorDescription(err) }),
  });

  const resetFilters = () => list.updateParams({ fromDate: null, toDate: null, status: null, confirmation: null }, true);
  const filtered = Boolean(lessonParams.fromDate || lessonParams.toDate || lessonParams.status || lessonParams.confirmation);
  const lessonDetail = lessonDetailQuery.data;

  return (
    <div>
      <ModuleHeader compact title="Scheduling"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link to="/staff/calls">
                <PhoneCall className="h-3.5 w-3.5" /> Calls
              </Link>
            </Button>
            {canBackfillPackage && (
              <Button asChild variant="secondary" size="sm">
                <Link to="/owner/packages" state={{ returnSearch: list.searchParams.toString() }}>Backfill Package</Link>
              </Button>
            )}
          </div>
        }
      />

      <Tabs className="@container gap-0 rounded-lg border bg-card shadow-xs" value={activeTab}
        onValueChange={tab => list.updateParams({ tab, page: 0 })}>
        <TabsList aria-label="Scheduling sections"
          className="grid w-full grid-cols-5 gap-0 rounded-none rounded-t-lg border-b bg-card p-0 @4xl:flex @4xl:justify-start @4xl:px-2">
          {sections.map(({ id, label, short, icon: Icon }) => (
            <TabsTrigger key={id} value={id} aria-label={label}
              className="min-h-12 flex-col gap-1 rounded-none border-x-0 border-t-0 border-b-2 px-0 text-[11px] hover:bg-muted/50 data-[state=active]:border-primary data-[state=active]:bg-accent data-[state=active]:text-primary data-[state=active]:shadow-none sm:min-h-11 sm:text-xs @lg:flex-row @lg:gap-2 @4xl:px-3 @4xl:text-sm">
              <Icon aria-hidden="true" className="size-4" />
              <span className="@4xl:hidden">{short}</span>
              <span className="hidden @4xl:inline">{label}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value={activeTab} className={activeTab === 'calendar' ? undefined : 'p-3'}>
          {activeTab === 'calendar' && (
            <TimetableBoard
              date={dateParam}
              timetable={timetableQuery.data}
              loading={timetableQuery.isLoading}
              error={timetableQuery.error}
              onRetry={() => void timetableQuery.refetch()}
              groupBy={calGroupBy}
              onGroupChange={setCalGroupBy}
              view={calView}
              onViewChange={setCalView}
              onDateChange={(date) => list.updateParams({ date })}
              onSelectLesson={(lesson) => setSelectedLessonId(lesson.id)}
            />
          )}

          {activeTab === 'lessons' && (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Lesson bookings</h2>
                  <p className="text-xs text-muted-foreground">Open a booking to see who made it, review changes or manage the lesson.</p>
                </div>
                <Button size="sm" onClick={() => list.updateParams({ tab: 'slots' }, true)}><CalendarPlus size={16} /> Book lesson</Button>
              </div>
              <FilterBar compact>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">From <Input type="date" aria-label="From date" value={list.getParam('fromDate')} onChange={(e) => list.updateParams({ fromDate: e.target.value || null }, true)} className="w-auto" /></label>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">To <Input type="date" aria-label="To date" value={list.getParam('toDate')} onChange={(e) => list.updateParams({ toDate: e.target.value || null }, true)} className="w-auto" /></label>
                <Select aria-label="Lesson status" value={list.getParam('status')} onChange={(e) => list.updateParams({ status: e.target.value || null }, true)} className="w-auto min-w-36">
                  <option value="">All statuses</option>
                  {(['BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'LATE_CANCELLED', 'NO_SHOW']).map((s) => (
                    <option key={s} value={s}>{enumLabel(s)}</option>
                  ))}
                </Select>
                <Select aria-label="Learner confirmation" value={list.getParam('confirmation')} onChange={e => list.updateParams({ confirmation: e.target.value }, true)} className="w-auto">
                  <option value="">All confirmations</option>
                  <option value="PENDING">Pending</option>
                  <option value="NOT_REACHED">Not reached</option>
                  <option value="CONFIRMED">Confirmed</option>
                </Select>
                {filtered && <Button size="sm" variant="secondary" onClick={resetFilters}>Clear filters</Button>}
                <PageSizeSelector size={list.size} onChange={list.setSize} />
              </FilterBar>
              {lessonsQuery.isError && !lessonsQuery.data ? (
                <ErrorState error={lessonsQuery.error} onRetry={() => void lessonsQuery.refetch()} />
              ) : (
                <BookingsTable
                  hasFilters={filtered}
                  onClearFilters={resetFilters}
                  emptyTitle="No lessons booked yet"
                  emptyDescription="Choose Book lesson to find an available time."
                  data={lessonsQuery.data?.items ?? []}
                  rowKey={(r) => r.id}
                  loading={lessonsQuery.isLoading || lessonsQuery.isFetching}
                  onRowClick={(r) => setSelectedLessonId(r.id)}
                  sortField={list.sortField}
                  sortDir={list.sortDir}
                  onSortChange={list.setSort}
                  pageInfo={lessonsQuery.data}
                  onPageChange={list.setPage}
                />
              )}
            </>
          )}

          {activeTab === 'slots' && (
            <LessonSlotFinder
              key={packageIdParam}
              packageId={packageIdParam}
              singleRange={slotRange}
              setSingleRange={setSlotRange}
              onPackageChange={packageId => list.updateParams({ packageId })}
              instructors={instructorsQuery}
              onReview={booking => { setAcceptExtraCharge(false); setReview(booking); }}
              onBooked={refreshSchedule}
              onViewDate={date => list.updateParams({ tab: 'calendar', date }, true)}
            />
          )}

          {activeTab === 'attention' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase text-rose-800">Needs reassignment</h3>
                <p className="text-xs text-muted-foreground">All dates. Open a lesson to assign a replacement instructor or vehicle.</p>
                {attentionQuery.isLoading ? <LoadingSkeleton rows={3} /> :
                attentionQuery.isError ? <ErrorState error={attentionQuery.error} onRetry={() => attentionQuery.refetch()} /> :
                !attentionQuery.data?.length ? <EmptyState title="None needing reassignment" /> : (
                  <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
                    {attentionQuery.data.map((ls) => (
                      <div key={ls.id} className="flex items-center justify-between gap-2 p-3 text-xs">
                        <div>
                          <p className="font-semibold text-black">{ls.lessonNo} · {ls.learnerName}</p>
                          <p className="text-rose-700">{ls.attentionReason || 'Missing instructor/vehicle'}</p>
                          <p className="text-slate-600"><DateTime value={ls.fromAt} mode="datetime" /></p>
                        </div>
                        <Button size="sm" variant="primary" onClick={() => setSelectedLessonId(ls.id)}>Manage</Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase text-amber-800">Waiting for confirmation</h3>
                <label className="flex flex-wrap items-center gap-2 text-xs">Lesson date
                  <Input aria-label="Unconfirmed lesson date" className="w-auto" type="date" value={dateParam} onChange={e => list.updateParams({ date: e.target.value })} />
                </label>
                {unconfirmedQuery.isLoading ? <LoadingSkeleton rows={3} /> :
                unconfirmedQuery.isError ? <ErrorState error={unconfirmedQuery.error} onRetry={() => unconfirmedQuery.refetch()} /> :
                !unconfirmedQuery.data?.length ? <EmptyState title="All confirmed" /> : (
                  <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
                    {unconfirmedQuery.data.map((ls) => (
                      <div key={ls.id} className="flex items-center justify-between gap-2 p-3 text-xs">
                        <div>
                          <p className="font-semibold text-black">{ls.lessonNo} · {ls.learnerName}</p>
                          <p className="text-slate-600"><DateTime value={ls.fromAt} mode="datetime" /> · {ls.instructorName}</p>
                        </div>
                        <Button size="sm" variant="secondary" onClick={() => setSelectedLessonId(ls.id)}>Open</Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'classes' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><h2 className="text-sm font-semibold">Theory, road signs &amp; simulator</h2>
                  <p className="text-xs text-muted-foreground">Open a roster to reserve seats and mark attendance.</p>
                </div>
                <Button size="sm" variant="primary" onClick={() => setClassCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> New Class Session
                </Button>
              </div>
              {classesQuery.isLoading ? <LoadingSkeleton rows={3} /> :
              classesQuery.isError ? <ErrorState error={classesQuery.error} onRetry={() => classesQuery.refetch()} /> :
                !classesQuery.data?.items.length ? <EmptyState title="No classes scheduled" /> : (
                <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
                  {classesQuery.data.items.map((cls) => (
                    <div key={cls.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                      <div>
                        <p className="font-semibold text-black">{cls.title} ({enumLabel(cls.sessionType)})</p>
                        <p className="text-slate-700">
                          <DateTime value={cls.startsAt} mode="datetime" /> · {cls.room} · {cls.teacherName} · {cls.bookedCount}/{cls.capacity} booked
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={cls.status} />
                        <Button size="sm" variant="secondary" onClick={() => { setRosterPage(0); setSelectedClassId(cls.id); }}>Roster & Attendance</Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {classesQuery.data?.totalPages > 1 && <Pagination page={list.page} pageSize={list.size} totalItems={classesQuery.data.totalItems} totalPages={classesQuery.data.totalPages} onPageChange={list.setPage} />}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Lesson Detail & Operations Dialog */}
      <Dialog open={Boolean(selectedLessonId)} onOpenChange={(o) => !o && setSelectedLessonId(null)}>
        <DialogContent title={lessonDetail ? `${lessonDetail.lessonNo} — ${lessonDetail.learnerName || lessonDetail.kind}` : 'Lesson'} size="lg" aria-describedby={undefined}>
          {lessonDetailQuery.isError ? (
            <ErrorState title="Could not load this lesson" error={lessonDetailQuery.error} onRetry={() => void lessonDetailQuery.refetch()} />
          ) : lessonDetailQuery.isLoading || !lessonDetail ? <LoadingSkeleton rows={4} /> : (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={lessonDetail.status} />
                {lessonDetail.status === 'BOOKED' ? (
                  <StatusBadge status={lessonDetail.confirmationStatus || 'PENDING'} />
                ) : lessonDetail.confirmationStatus !== 'PENDING' && (
                  <StatusBadge status={lessonDetail.confirmationStatus} />
                )}
                <Badge tone="neutral">{enumLabel(lessonDetail.kind)}</Badge>
              </div>
              <BookingInfo lesson={lessonDetail} />
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div><dt className="text-slate-600">Time</dt><dd className="font-semibold"><DateTime value={lessonDetail.fromAt} mode="datetime" /></dd></div>
                <div><dt className="text-slate-600">Instructor</dt><dd className="font-semibold">{lessonDetail.instructorName || 'Unassigned'}</dd></div>
                <div><dt className="text-slate-600">Vehicle</dt><dd className="font-semibold">{lessonDetail.vehicleCode || 'Unassigned'}</dd></div>
                <div className="col-span-full"><dt className="mb-1 text-slate-600">Contact learner</dt>
                  <dd><LearnerContact phone={lessonDetail.learnerPhone}
                    proposal={lessonProposal(lessonDetail.fromAt, lessonDetail.vehicleCode, lessonDetail.instructorName)} /></dd>
                </div>
                {lessonDetail.pickupRequired && <div className="col-span-full"><dt className="text-slate-600">Pickup</dt><dd>{lessonDetail.pickupAddress || 'Home pickup requested'}</dd></div>}
                {(lessonDetail.startKm != null || lessonDetail.endKm != null) && <div><dt className="text-slate-600">Start / End KM</dt><dd>{lessonDetail.startKm ?? '—'} / {lessonDetail.endKm ?? '—'}</dd></div>}
              </dl>
              <SchedulingRequests key={lessonDetail.learnerId} learnerId={lessonDetail.learnerId} collapsible />

              <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
                {lessonDetail.status === 'BOOKED' && (
                  <>
                    <Button size="sm" variant="success" onClick={() => setReview({
                      learnerId: lessonDetail.learnerId, phone: lessonDetail.learnerPhone,
                      proposal: lessonProposal(lessonDetail.fromAt, lessonDetail.vehicleCode, lessonDetail.instructorName),
                      save: via => confirmMutation.mutate(via), recordChannel: true,
                    })}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Confirm
                    </Button>
                    <Button size="sm" variant="primary" onClick={() => startMutation.mutate(lessonDetail.id)}>Start</Button>
                    <Button size="sm" variant="secondary" onClick={() => { setMoveFromAt(isoToIstDatetimeLocal(lessonDetail.fromAt)); setMoveOpen(true); }}>Move</Button>
                    <Button size="sm" variant="danger" onClick={() => setCancelLessonOpen(true)}>Cancel</Button>
                  </>
                )}
                {(lessonDetail.status === 'BOOKED' || lessonDetail.status === 'NEEDS_REASSIGNMENT') && (
                  <Button size="sm" variant="secondary" onClick={() => setReassignOpen(true)}>Reassign</Button>
                )}
                {lessonDetail.status === 'IN_PROGRESS' && (
                  <Button size="sm" variant="success" onClick={() => setCloseLessonOpen(true)}>Close Lesson</Button>
                )}
                {(lessonDetail.status === 'LATE_CANCELLED' || lessonDetail.status === 'NO_SHOW') && (
                  <Button size="sm" variant="warning" onClick={() => setGiveBackOpen(true)}>Give Back</Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent title="Move Lesson" size="sm">
          <div className="space-y-3">
            <Field label="New Start (IST)" required><Input type="datetime-local" value={moveFromAt} onChange={(e) => setMoveFromAt(e.target.value)} /></Field>
            <Field label="Reason"><Input value={moveReason} onChange={(e) => setMoveReason(e.target.value)} /></Field>
            <CheckboxField label="Accept late count if within 3h" checked={moveAcceptLate} onChange={(e) => setMoveAcceptLate(e.target.checked)} />
            <CheckboxField label="Waive late count" checked={moveWaive} onChange={(e) => setMoveWaive(e.target.checked)} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setMoveOpen(false)}>Cancel</Button>
              <Button variant="primary" loading={moveMutation.isPending} disabled={!moveFromAt} onClick={() => setReview({
                learnerId: lessonDetail.learnerId, phone: lessonDetail.learnerPhone, proposal: lessonProposal(datetimeLocalToIstIso(moveFromAt)),
                save: () => moveMutation.mutate(),
              })}>Move</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={reassignOpen} onOpenChange={setReassignOpen}>
        <DialogContent title="Reassign Instructor / Vehicle" size="sm">
          <div className="space-y-3">
            <Field label="Instructor">
              <Select value={reassignInstId} onChange={(e) => setReassignInstId(e.target.value)}>
                <option value="">Keep current</option>
                {(instructorsQuery.data?.items ?? []).map((i) => <option key={i.id} value={i.id}>{i.fullName} ({i.code})</option>)}
              </Select>
            </Field>
            <Field label="Vehicle">
              <Select value={reassignVehId} onChange={(e) => setReassignVehId(e.target.value)}>
                <option value="">Keep current</option>
                {(bookableVehiclesQuery.data ?? []).map((v) => <option key={v.vehicleId} value={v.vehicleId}>{v.code} — {v.registrationNo}</option>)}
              </Select>
            </Field>
            <CheckboxField label="Allow off-shift instructor" checked={reassignAllowOffShift} onChange={(e) => setReassignAllowOffShift(e.target.checked)} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setReassignOpen(false)}>Cancel</Button>
              <Button variant="primary" loading={reassignMutation.isPending} onClick={() => setReview({
                learnerId: lessonDetail.learnerId, phone: lessonDetail.learnerPhone,
                proposal: lessonProposal(lessonDetail.fromAt,
                  bookableVehiclesQuery.data?.find(v => v.vehicleId === reassignVehId)?.code || lessonDetail.vehicleCode,
                  instructorsQuery.data?.items.find(i => i.id === reassignInstId)?.fullName || lessonDetail.instructorName),
                save: via => reassignMutation.mutate(via), recordChannel: true,
              })}>Reassign</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ReasonConfirmDialog
        open={cancelLessonOpen}
        onOpenChange={setCancelLessonOpen}
        title="Cancel Lesson?"
        description="Cancelling less than 3 hours before start counts against the package unless cancelled by school or waived."
        reasonLabel="Cancellation reason"
        confirmLabel="Cancel Lesson"
        loading={cancelMutation.isPending}
        onConfirm={(reason) => cancelMutation.mutate(reason)}
        consequences={
          <div className="space-y-1.5">
            <Select value={cancelBy} onChange={(e) => setCancelBy(e.target.value)}>
              <option value="LEARNER">Cancelled by Learner</option>
              <option value="SCHOOL">Cancelled by School (no count)</option>
            </Select>
            <CheckboxField label="Accept late count" checked={cancelAcceptLate} onChange={(e) => setCancelAcceptLate(e.target.checked)} />
            <CheckboxField label="Waive late count" checked={cancelWaive} onChange={(e) => setCancelWaive(e.target.checked)} />
          </div>
        }
      />

      <ReasonConfirmDialog
        open={giveBackOpen}
        onOpenChange={setGiveBackOpen}
        title="Give Back Lesson?"
        description="Credits the late-cancelled/no-show lesson back to the learner's package."
        reasonLabel="Reason"
        confirmLabel="Give Back"
        tone="warning"
        loading={giveBackMutation.isPending}
        onConfirm={(reason) => giveBackMutation.mutate(reason)}
      />

      <Dialog open={Boolean(review)} onOpenChange={open => !open && setReview(null)}>
        <DialogContent title={review?.learnerName ? `Book for ${review.learnerName}` : 'Does the learner agree?'} size="sm">
          {review && <div className="space-y-4">
            {review.learnerName && user?.email && <p className="rounded-md bg-muted px-3 py-2 text-xs">Booking as <strong className="break-all">{user.email}</strong></p>}
            <p className="max-h-48 overflow-auto whitespace-pre-line text-sm font-medium">{review.proposal}</p>
            <LearnerContact phone={review.phone} proposal={review.proposal} />
            <details>
              <summary className="cursor-pointer text-xs font-semibold text-primary">Learner requests</summary>
              <SchedulingRequests key={review.learnerId} learnerId={review.learnerId} />
            </details>
            {review.extraCharge && (
              <CheckboxField label={review.extraCharge} checked={acceptExtraCharge} onChange={e => setAcceptExtraCharge(e.target.checked)} />
            )}
            <p className="text-xs text-muted-foreground">Save only after the learner agrees.</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setReview(null)}>Go back</Button>
              {(review.recordChannel ? ['CALL', 'WHATSAPP'] : ['BOOKING']).map(via => (
                <Button key={via} variant="success" disabled={!review.proposal || (Boolean(review.extraCharge) && !acceptExtraCharge)}
                  onClick={() => { setReview(null); review.save(via, Boolean(review.extraCharge) && acceptExtraCharge); }}>
                  {{ CALL: 'Agreed by phone', WHATSAPP: 'Agreed on WhatsApp', BOOKING: 'Learner agreed - Save' }[via]}
                </Button>
              ))}
            </div>
          </div>}
        </DialogContent>
      </Dialog>

      <Dialog open={closeLessonOpen} onOpenChange={setCloseLessonOpen}>
        <DialogContent title="Close Lesson" size="sm">
          <div className="space-y-3">
            <Field label="Close As">
              <Select value={closeAs} onChange={(e) => setCloseAs(e.target.value)}>
                <option value="COMPLETED">Completed</option>
                <option value="STOPPED">Stopped mid-way</option>
              </Select>
            </Field>
            <Field label="End Odometer (km)"><Input type="number" value={endKm} onChange={(e) => setEndKm(e.target.value)} /></Field>
            {closeAs === 'STOPPED' && <Field label="Stop Reason"><Textarea value={stopReason} onChange={(e) => setStopReason(e.target.value)} rows={2} /></Field>}
            {canPerformAction(user, 'overridePaidMinutes') && (
              <>
                <Field label="Paid Minutes Override (staff/owner only)"><Input type="number" value={paidMinutes} onChange={(e) => setPaidMinutes(e.target.value)} /></Field>
                {paidMinutes && <Field label="Override Reason"><Input value={paidMinutesReason} onChange={(e) => setPaidMinutesReason(e.target.value)} /></Field>}
              </>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setCloseLessonOpen(false)}>Cancel</Button>
              <Button variant="success" loading={closeLessonMutation.isPending} onClick={() => closeLessonMutation.mutate()}>Close Lesson</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={classCreateOpen} onOpenChange={setClassCreateOpen}>
        <DialogContent title="New Theory / Simulator Class" size="md">
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Type"><Select value={classType} onChange={(e) => setClassType(e.target.value)}><option value="THEORY">Theory</option><option value="ROAD_SIGNS">Road Signs</option><option value="SIMULATOR">Simulator</option></Select></Field>
              <Field label="Title" required><Input value={classTitle} onChange={(e) => setClassTitle(e.target.value)} /></Field>
              <Field label="Room" required><Input value={classRoom} onChange={(e) => setClassRoom(e.target.value)} /></Field>
              <Field label="Teacher Name" required><Input value={classTeacher} onChange={(e) => setClassTeacher(e.target.value)} /></Field>
              <Field label="Starts At (IST)" required><Input type="datetime-local" value={classStart} onChange={(e) => setClassStart(e.target.value)} /></Field>
              <Field label="Ends At (IST)" required><Input type="datetime-local" value={classEnd} onChange={(e) => setClassEnd(e.target.value)} /></Field>
              <Field label="Capacity"><Input type="number" min={1} value={classCapacity} onChange={(e) => setClassCapacity(e.target.value)} /></Field>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setClassCreateOpen(false)}>Cancel</Button>
              <Button variant="primary" loading={createClassMutation.isPending} onClick={() => createClassMutation.mutate()}>Create</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(selectedClassId)} onOpenChange={(o) => !o && setSelectedClassId(null)}>
        <DialogContent title="Class Roster & Attendance" size="lg">
          <div className="space-y-3">
            {selectedClass && <div className="text-sm">
              <strong>{selectedClass.title}</strong> &middot; <DateTime value={selectedClass.startsAt} mode="datetime" />
              <p className="text-xs text-muted-foreground">{selectedClass.room} &middot; {selectedClass.teacherName} &middot; {selectedClass.bookedCount}/{selectedClass.capacity} seats booked</p>
            </div>}
            {selectedClass?.status === 'SCHEDULED' && (selectedClass.placesLeft === 0 ? <p>Class full</p> :
              <SeatPicker key={selectedClassId + selectedClass.bookedCount} busy={bookPlaceMutation.isPending} onBook={id => bookPlaceMutation.mutate(id)} />)}
            {classBookingsQuery.isLoading ? <LoadingSkeleton rows={3} /> :
            classBookingsQuery.isError ? <ErrorState error={classBookingsQuery.error} onRetry={() => classBookingsQuery.refetch()} /> :
                !classBookingsQuery.data?.items.length ? <EmptyState title="No bookings yet" /> : (
              <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 text-xs">
                {classBookingsQuery.data.items.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5">
                    <span><strong>{b.learnerName}</strong> · {b.learnerPhone || '—'}</span>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={b.status} />
                      <Button size="sm" variant="success" onClick={() => markAttendanceMutation.mutate({ bookingId: b.id, status: 'ATTENDED' })}>Present</Button>
                      <Button size="sm" variant="danger" onClick={() => markAttendanceMutation.mutate({ bookingId: b.id, status: 'MISSED' })}>Missed</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {classBookingsQuery.data?.totalPages > 1 && <Pagination page={rosterPage} pageSize={50} totalItems={classBookingsQuery.data.totalItems} totalPages={classBookingsQuery.data.totalPages} onPageChange={setRosterPage} />}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
