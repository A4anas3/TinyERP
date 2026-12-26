import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { lessonProposal } from '../components/lessonProposal';
import { SchedulingRequests } from '../components/SchedulingRequests';
import { LearnerContact } from '../components/LearnerContact';
import { CalendarPlus, CheckCircle2, PhoneCall, Plus } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { addDaysDateOnly, todayIst } from '@/lib/datetime';
import { useAuth } from '@/context/AuthContext';
import { canPerformAction } from '@/permissions/permissions';
import { useToast } from '@/context/ToastContext';
import { AppError } from '@/types/api';
import {
  DataTable,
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
import { Tabs } from '@/components/ui/tabs';
import { staffApi } from '../api';
import { useListParams } from '../hooks/useDebounce';
import { PageSizeSelector, ReasonConfirmDialog, StatusBadge } from '../components/StaffShared';
import { datetimeLocalToIstIso, enumLabel, errorDescription, isoToIstDatetimeLocal } from '../utils';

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
  const [altSlots, setAltSlots] = useState([]);

  // Slot Finder & Plan
  const [slotPackageId, setSlotPackageId] = useState(packageIdParam);
  const [slotFrom, setSlotFrom] = useState(todayIst());
  const [slotTo, setSlotTo] = useState(addDaysDateOnly(todayIst(), 6));
  const [womanOnly, setWomanOnly] = useState(false);
  const [acceptExtraCharge, setAcceptExtraCharge] = useState(false);
  const [previewResult, setPlanPreview] = useState(null);
  const [planCount, setPlanCount] = useState('5');
  const [planTime, setPlanTime] = useState('07:00');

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
  const [bookLearnerId, setBookLearnerId] = useState('');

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

  const packagesQuery = useQuery({
    queryKey: queryKeys.scheduling.packages({ status: 'ACTIVE', size: 100 }),
    queryFn: ({ signal }) => staffApi.listPackages({ status: 'ACTIVE', page: 0, size: 100 }, signal),
    enabled: activeTab === 'slots',
  });

  const selectedPkg = packagesQuery.data?.items.find((p) => p.id === (slotPackageId || packageIdParam));

  const slotsQuery = useQuery({
    refetchOnWindowFocus: 'always',
    queryKey: queryKeys.scheduling.slots({
      learnerId: selectedPkg?.learnerId,
      vehicleType: selectedPkg?.vehicleType,
      from: slotFrom,
      to: slotTo,
      womanOnly,
    }),
    queryFn: ({ signal }) =>
      staffApi.findSlots(
        {
          learnerId: selectedPkg?.learnerId,
          vehicleType: selectedPkg?.vehicleType,
          from: slotFrom,
          to: slotTo,
          womanOnly: womanOnly || undefined,
        },
        signal,
      ),
    enabled: activeTab === 'slots' && Boolean(selectedPkg),
  });

  const instructorsQuery = useQuery({
    queryKey: queryKeys.instructors.list({ active: true, size: 100 }),
    queryFn: ({ signal }) => staffApi.listInstructors({ active: true, page: 0, size: 100 }, signal),
    enabled: reassignOpen,
  });

  const bookableVehiclesQuery = useQuery({
    queryKey: queryKeys.scheduling.bookableVehicles({ date: dateParam }),
    queryFn: ({ signal }) => staffApi.listBookableVehicles({ date: dateParam }, signal),
    enabled: reassignOpen,
  });

  const classesQuery = useQuery({
    queryKey: queryKeys.classes.list({ page: list.page, size: list.size }),
    queryFn: ({ signal }) => staffApi.listClasses({ page: list.page, size: list.size }, signal),
    enabled: activeTab === 'classes',
  });

  const classBookingsQuery = useQuery({
    queryKey: queryKeys.classes.bookings(selectedClassId ?? ''),
    queryFn: ({ signal }) => staffApi.listClassBookings(selectedClassId, { page: 0, size: 50 }, signal),
    enabled: Boolean(selectedClassId),
  });

  const refreshSchedule = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.scheduling.timetable(dateParam) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.scheduling.lessons(lessonParams) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.scheduling.needsAttention() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.scheduling.unconfirmed(dateParam) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.calls.all() });
    if (selectedLessonId) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.scheduling.lessonDetail(selectedLessonId) });
    }
    if (selectedPkg) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.scheduling.packages({ status: 'ACTIVE', size: 100 }) });
      void slotsQuery.refetch();
    }
  };

  const handleSlotTaken = (err) => {
    if (err instanceof AppError && err.code === 'SLOT_TAKEN' && err.alternativeSlots.length > 0) {
      setAltSlots(err.alternativeSlots);
      void slotsQuery.refetch();
    }
    pushToast({ tone: 'error', title: 'Scheduling error', description: errorDescription(err) });
  };

  const bookMutation = useMutation({
    mutationFn: (vars) => {
      if (!selectedPkg) throw new Error('Select a package first.');
      return staffApi.bookLesson({
        packageId: selectedPkg.id,
        fromAt: vars.fromAt,
        instructorId: vars.instructorId,
        vehicleId: vars.vehicleId,
        acceptExtraCharge,
        confirmedWithLearner: true,
      });
    },
    onSuccess: (res) => {
      setAltSlots([]);
      pushToast({
        tone: res.warnings.length ? 'warning' : 'success',
        title: `Lesson booked: ${res.lesson.lessonNo}`,
        description: res.warnings.join(' ') || undefined,
      });
      refreshSchedule();
    },
    onError: handleSlotTaken,
  });

  const planKey = JSON.stringify([selectedPkg?.id, slotFrom, planTime, planCount, womanOnly]);
  const planPreview = previewResult?.key === planKey ? previewResult.plan : null;
  const planPreviewMutation = useMutation({
    mutationFn: () => {
      if (!selectedPkg) throw new Error('Select a package first.');
      return staffApi.previewLessonPlan({
        packageId: selectedPkg.id,
        startOn: slotFrom,
        daysOfWeek: [1, 2, 3, 4, 5, 6],
        preferredTime: planTime,
        womanOnly: womanOnly || undefined,
        count: Number(planCount) || 5,
      });
    },
    onSuccess: (plan, key) => setPlanPreview({ plan, key }),
    onError: (err) => pushToast({ tone: 'error', title: 'Preview failed', description: errorDescription(err) }),
  });

  const bookPlanMutation = useMutation({
    mutationFn: () => {
      if (!selectedPkg || !planPreview) throw new Error('Preview a plan first.');
      const slots = planPreview.days
        .filter((d) => d.available && d.fromAt)
        .map((d) => ({ fromAt: d.fromAt, instructorId: d.instructorId, vehicleId: d.vehicleId }));
      return staffApi.bookLessonPlan({
        packageId: selectedPkg.id,
        confirmedWithLearner: true,
        acceptExtraCharge,
        slots,
      });
    },
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Lesson plan booked' });
      setPlanPreview(null);
      refreshSchedule();
    },
    onError: handleSlotTaken,
  });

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
      setAltSlots([]);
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
    mutationFn: () =>
      staffApi.bookClassPlace(selectedClassId, {
        learnerId: bookLearnerId.trim(),
        vehicleType: 'CAR',
      }),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Seat booked' });
      setBookLearnerId('');
      void queryClient.invalidateQueries({ queryKey: queryKeys.classes.bookings(selectedClassId) });
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Seat booking failed', description: errorDescription(err) }),
  });

  const markAttendanceMutation = useMutation({
    mutationFn: (vars) =>
      staffApi.markClassAttendance(selectedClassId, [vars]),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Attendance saved' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.classes.bookings(selectedClassId) });
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Attendance failed', description: errorDescription(err) }),
  });

  const lessonColumns = [
    { key: 'lessonNo', header: 'Lesson #', sortField: 'lessonNo', render: (r) => <span className="font-mono font-semibold text-indigo-800">{r.lessonNo}</span> },
    { key: 'fromAt', header: 'Time (IST)', sortField: 'fromAt', render: (r) => <DateTime value={r.fromAt} mode="datetime" /> },
    { key: 'learner', header: 'Learner', render: (r) => r.learnerName || enumLabel(r.kind) },
    { key: 'instructor', header: 'Instructor', render: (r) => r.instructorName || 'Unassigned' },
    { key: 'vehicle', header: 'Vehicle', render: (r) => r.vehicleCode || 'Unassigned' },
    { key: 'status', header: 'Status', sortField: 'status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'confirmation', header: 'Confirm', render: (r) => <StatusBadge status={r.confirmationStatus || 'PENDING'} /> },
  ];

  const lessonDetail = lessonDetailQuery.data;

  const proposeBooking = (fromAt, match) => setReview({
    learnerId: selectedPkg.learnerId, phone: selectedPkg.learnerPhone,
    proposal: lessonProposal(fromAt, match?.vehicleCode, match?.instructorName),
    save: () => bookMutation.mutate({ fromAt, instructorId: match?.instructorId, vehicleId: match?.vehicleId }),
  });

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="Scheduling"
        subtitle="IST calendar by instructor or vehicle, slot finder, lesson actions, and classroom sessions"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link to="/staff/calls">
                <PhoneCall className="h-3.5 w-3.5" /> Calls
              </Link>
            </Button>
            {canBackfillPackage && (
              <Button asChild variant="secondary" size="sm">
                <Link to="/owner/packages/backfill">Backfill Package</Link>
              </Button>
            )}
          </div>
        }
      />

      <div className="rounded-lg border border-slate-200 bg-white shadow-xs">
        <Tabs
          activeId={activeTab}
          onChange={(tab) => list.updateParams({ tab, page: 0 })}
          items={[
            { id: 'calendar', label: 'Calendar' },
            { id: 'lessons', label: 'Lessons List' },
            { id: 'slots', label: 'Find Slots & Book' },
            { id: 'attention', label: 'Attention & Unconfirmed' },
            { id: 'classes', label: 'Theory & Simulator' },
          ]}
        />

        <div className="p-3">
          {activeTab === 'calendar' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant={calGroupBy === 'instructor' ? 'primary' : 'secondary'} onClick={() => setCalGroupBy('instructor')}>By Instructor</Button>
                  <Button size="sm" variant={calGroupBy === 'vehicle' ? 'primary' : 'secondary'} onClick={() => setCalGroupBy('vehicle')}>By Vehicle</Button>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant={calView === 'day' ? 'primary' : 'secondary'} onClick={() => setCalView('day')}>Day</Button>
                  <Button size="sm" variant={calView === 'agenda' ? 'primary' : 'secondary'} onClick={() => setCalView('agenda')}>Agenda</Button>
                </div>
              </div>
              {timetableQuery.isLoading ? (
                <LoadingSkeleton rows={5} />
              ) : timetableQuery.isError ? (
                <ErrorState error={timetableQuery.error} onRetry={() => void timetableQuery.refetch()} />
              ) : timetableQuery.data ? (
                <TimetableBoard
                  timetable={timetableQuery.data}
                  groupBy={calGroupBy}
                  view={calView}
                  onDateChange={(d) => list.updateParams({ date: d })}
                  onSelectLesson={(lesson) => setSelectedLessonId(lesson.id)}
                />
              ) : null}
            </div>
          )}

          {activeTab === 'lessons' && (
            <>
              <FilterBar>
                <Input type="date" aria-label="From date" value={list.getParam('fromDate')} onChange={(e) => list.updateParams({ fromDate: e.target.value || null }, true)} className="w-auto" />
                <Input type="date" aria-label="To date" value={list.getParam('toDate')} onChange={(e) => list.updateParams({ toDate: e.target.value || null }, true)} className="w-auto" />
                <Select aria-label="Lesson status" value={list.getParam('status')} onChange={(e) => list.updateParams({ status: e.target.value || null }, true)} className="w-auto min-w-36">
                  <option value="">All statuses</option>
                  {(['BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'LATE_CANCELLED', 'NO_SHOW']).map((s) => (
                    <option key={s} value={s}>{enumLabel(s)}</option>
                  ))}
                </Select>
                <PageSizeSelector size={list.size} onChange={list.setSize} />
              </FilterBar>
              {lessonsQuery.isError && !lessonsQuery.data ? (
                <ErrorState error={lessonsQuery.error} onRetry={() => void lessonsQuery.refetch()} />
              ) : (
                <DataTable
                  columns={lessonColumns}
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
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <Field label="Active Package" className="sm:col-span-2">
                  <Select value={slotPackageId || packageIdParam} onChange={(e) => { setSlotPackageId(e.target.value); setPlanPreview(null); }}>
                    <option value="">Select learner package…</option>
                    {(packagesQuery.data?.items ?? []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.learnerName} — {p.courseName} ({p.lessonsLeftToBook} left)
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="From">
                  <Input type="date" value={slotFrom} onChange={(e) => setSlotFrom(e.target.value)} />
                </Field>
                <Field label="To (max 7 days)">
                  <Input type="date" value={slotTo} onChange={(e) => setSlotTo(e.target.value)} />
                </Field>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <CheckboxField label="Woman instructor only" checked={womanOnly} onChange={(e) => setWomanOnly(e.target.checked)} />
                <CheckboxField label="Accept extra charge if 0 lessons left" checked={acceptExtraCharge} onChange={(e) => setAcceptExtraCharge(e.target.checked)} />
              </div>

              {altSlots.length > 0 && (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                  <p className="font-semibold">Selected slot was just taken! Alternative slots:</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {altSlots.map((iso) => (
                      <Button key={iso} size="sm" variant="secondary" onClick={() => proposeBooking(iso)}>
                        <DateTime value={iso} mode="datetime" />
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              {selectedPkg && (
                <div className="rounded-md border border-indigo-200 bg-indigo-50/40 p-3 text-xs">
                  <strong>{selectedPkg.learnerName}</strong> · Total {selectedPkg.lessonsTotal}, Used {selectedPkg.lessonsUsed}, Booked {selectedPkg.lessonsBooked},{' '}
                  <strong>Left to book: {selectedPkg.lessonsLeftToBook}</strong>
                </div>
              )}

              {selectedPkg && <>
                <LearnerContact phone={selectedPkg.learnerPhone} />
                <SchedulingRequests key={selectedPkg.learnerId} learnerId={selectedPkg.learnerId} />
              </>}

              {/* Multi-day Plan preview */}
              {selectedPkg && (
                <div className="flex flex-wrap items-end gap-2 rounded-md border border-slate-200 p-3">
                  <Field label="Plan Count">
                    <Input type="number" min={1} max={30} value={planCount} onChange={(e) => setPlanCount(e.target.value)} className="w-24" />
                  </Field>
                  <Field label="Preferred Time">
                    <Input type="time" value={planTime} onChange={(e) => setPlanTime(e.target.value)} />
                  </Field>
                  <Button variant="secondary" size="sm" loading={planPreviewMutation.isPending} onClick={() => planPreviewMutation.mutate(planKey)}>
                    <CalendarPlus className="h-3.5 w-3.5" /> Preview Multi-day Plan
                  </Button>
                  {planPreview && (
                    <Button variant="primary" size="sm" loading={bookPlanMutation.isPending} onClick={() => setReview({
                      learnerId: selectedPkg.learnerId, phone: selectedPkg.learnerPhone,
                      proposal: planPreview.days.filter(d => d.available && d.fromAt)
                        .map(d => lessonProposal(d.fromAt, d.vehicleCode, d.instructorName)).join('\n'),
                      save: () => bookPlanMutation.mutate(),
                    })}>
                      Book Available ({planPreview.days.filter((d) => d.available).length})
                    </Button>
                  )}
                </div>
              )}

              {planPreview && (
                <div className="divide-y divide-slate-100 rounded-md border border-slate-200 text-xs">
                  {planPreview.days.map((d) => (
                    <div key={d.date} className="flex items-center justify-between px-3 py-2">
                      <span><DateTime value={d.date} mode="dateOnly" /> {d.fromAt ? <DateTime value={d.fromAt} mode="time" /> : ''}</span>
                      {d.available ? (
                        <Badge tone="success">{d.instructorName} · {d.vehicleCode}</Badge>
                      ) : (
                        <Badge tone="danger">{d.reason || 'Unavailable'}</Badge>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {slotsQuery.isLoading ? (
                <LoadingSkeleton rows={4} />
              ) : slotsQuery.isError ? (
                <ErrorState error={slotsQuery.error} onRetry={() => void slotsQuery.refetch()} />
              ) : !selectedPkg ? (
                <EmptyState title="Select a package" description="Choose an active learner package to search real server-calculated free slots." />
              ) : !slotsQuery.data?.length ? (
                <EmptyState title="No free slots" description="Try another date range or relax filters." />
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {slotsQuery.data.slice(0, 30).map((slot) => {
                    const best = slot.options[0];
                    return (
                      <div key={slot.fromAt} className="flex items-center justify-between gap-2 rounded-md border border-slate-200 p-2.5 text-xs">
                        <div>
                          <p className="font-semibold text-black">
                            <DateTime value={slot.fromAt} mode="datetime" />
                          </p>
                          {best && (
                            <p className="text-slate-700">
                              {best.instructorName} · {best.vehicleCode}
                              {slot.recommended && <Badge tone="success" className="ml-1">Best</Badge>}
                            </p>
                          )}
                        </div>
                        <Button
                          size="sm"
                          variant="primary"
                          loading={bookMutation.isPending}
                          onClick={() =>
                            proposeBooking(slot.fromAt, best)
                          }
                        >
                          Book
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'attention' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase text-rose-800">Needs Reassignment</h3>
                {attentionQuery.isLoading ? <LoadingSkeleton rows={3} /> :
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
                <h3 className="text-xs font-bold uppercase text-amber-800">Unconfirmed ({dateParam})</h3>
                {unconfirmedQuery.isLoading ? <LoadingSkeleton rows={3} /> :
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
              <div className="flex justify-end">
                <Button size="sm" variant="primary" onClick={() => setClassCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> New Class Session
                </Button>
              </div>
              {classesQuery.isLoading ? <LoadingSkeleton rows={3} /> :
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
                        <Button size="sm" variant="secondary" onClick={() => setSelectedClassId(cls.id)}>Roster & Attendance</Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Lesson Detail & Operations Dialog */}
      <Dialog open={Boolean(selectedLessonId)} onOpenChange={(o) => !o && setSelectedLessonId(null)}>
        <DialogContent title={lessonDetail ? `${lessonDetail.lessonNo} — ${lessonDetail.learnerName || lessonDetail.kind}` : 'Lesson'} size="lg">
          {lessonDetailQuery.isLoading || !lessonDetail ? <LoadingSkeleton rows={4} /> : (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={lessonDetail.status} />
                <StatusBadge status={lessonDetail.confirmationStatus || 'PENDING'} />
                <Badge tone="neutral">{enumLabel(lessonDetail.kind)}</Badge>
              </div>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div><dt className="text-slate-600">Time</dt><dd className="font-semibold"><DateTime value={lessonDetail.fromAt} mode="datetime" /></dd></div>
                <div><dt className="text-slate-600">Instructor</dt><dd className="font-semibold">{lessonDetail.instructorName || 'Unassigned'}</dd></div>
                <div><dt className="text-slate-600">Vehicle</dt><dd className="font-semibold">{lessonDetail.vehicleCode || 'Unassigned'}</dd></div>
                <div className="col-span-full"><dt className="mb-1 text-slate-600">Contact learner</dt>
                  <dd><LearnerContact phone={lessonDetail.learnerPhone}
                    proposal={lessonProposal(lessonDetail.fromAt, lessonDetail.vehicleCode, lessonDetail.instructorName)} /></dd>
                </div>
                <div><dt className="text-slate-600">Pickup</dt><dd>{lessonDetail.pickupRequired ? lessonDetail.pickupAddress || 'Yes' : 'No'}</dd></div>
                <div><dt className="text-slate-600">Start / End KM</dt><dd>{lessonDetail.startKm ?? '—'} / {lessonDetail.endKm ?? '—'}</dd></div>
              </dl>
              <SchedulingRequests key={lessonDetail.learnerId} learnerId={lessonDetail.learnerId} />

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
        <DialogContent title="Does the learner agree?" size="sm">
          {review && <div className="space-y-4">
            <p className="max-h-48 overflow-auto whitespace-pre-line text-sm font-medium">{review.proposal}</p>
            <LearnerContact phone={review.phone} proposal={review.proposal} />
            <SchedulingRequests key={review.learnerId} learnerId={review.learnerId} />
            <p className="text-sm text-slate-600">Wait for a yes before saving. If the learner declines or hasn't replied, go back without saving.</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setReview(null)}>Go back</Button>
              {(review.recordChannel ? ['CALL', 'WHATSAPP'] : ['BOOKING']).map(via => (
                <Button key={via} variant="success" disabled={!review.proposal}
                  onClick={() => { setReview(null); review.save(via); }}>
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
            <div className="flex gap-2">
              <Input placeholder="Learner ID (UUID) to reserve seat" value={bookLearnerId} onChange={(e) => setBookLearnerId(e.target.value)} />
              <Button variant="primary" size="sm" disabled={!bookLearnerId.trim()} loading={bookPlaceMutation.isPending} onClick={() => bookPlaceMutation.mutate()}>Book Seat</Button>
            </div>
            {classBookingsQuery.isLoading ? <LoadingSkeleton rows={3} /> :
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
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
