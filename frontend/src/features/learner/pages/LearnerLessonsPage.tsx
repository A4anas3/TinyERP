import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  RefreshCw,
  Star,
  XCircle,
} from 'lucide-react';
import { addDaysDateOnly, formatIstDateTime, formatIstTime, todayIst } from '@/lib/datetime';
import { queryKeys } from '@/lib/queryKeys';
import { AppError } from '@/types/api';
import { useToast } from '@/context/ToastContext';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { ConfirmDialog, Dialog, DialogContent } from '@/components/ui/Dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Tabs } from '@/components/ui/Tabs';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { DateTime } from '@/components/erp/DateTime';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { Money } from '@/components/erp/Money';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { learnerApi } from '../api';
import { lessonStatusTone, useDebounce } from '../hooks';
import type {
  ClassSessionType,
  MyClassResponse,
  MyFreeSlotResponse,
  MyLessonResponse,
  TrainingVehicleType,
} from '../types';

export function LearnerLessonsPage() {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = searchParams.get('tab') ?? 'lessons';
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  // Booking / Slot Finder state (at most 7 days)
  const packagesQuery = useQuery({
    queryKey: queryKeys.me.packages(),
    queryFn: ({ signal }) => learnerApi.getMyPackages(signal),
  });
  const activePackages = useMemo(
    () => (packagesQuery.data ?? []).filter((p) => p.status === 'ACTIVE'),
    [packagesQuery.data],
  );
  const paramPackageId = searchParams.get('packageId') ?? '';
  const [selectedPackageId, setSelectedPackageId] = useState<string>(paramPackageId);
  const resolvedPackage =
    activePackages.find((p) => p.id === selectedPackageId) ?? activePackages[0] ?? null;

  const [slotFrom, setSlotFrom] = useState(todayIst());
  const [slotTo, setSlotTo] = useState(addDaysDateOnly(todayIst(), 6));
  const debouncedFrom = useDebounce(slotFrom, 300);
  const debouncedTo = useDebounce(slotTo, 300);
  const [slotWarning, setSlotWarning] = useState<string | null>(null);
  const [extraChargePrompt, setExtraChargePrompt] = useState<{
    fromAt: string;
    instructorId?: string;
    message: string;
  } | null>(null);
  const [alternativeSlots, setAlternativeSlots] = useState<string[]>([]);

  // Move / Cancel / Confirm dialog state
  const [cancelTarget, setCancelTarget] = useState<MyLessonResponse | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [acceptLateCancel, setAcceptLateCancel] = useState(false);

  const [moveTarget, setMoveTarget] = useState<MyLessonResponse | null>(null);
  const [moveFrom, setMoveFrom] = useState(todayIst());
  const [moveTo, setMoveTo] = useState(addDaysDateOnly(todayIst(), 6));
  const [acceptLateMove, setAcceptLateMove] = useState(false);
  const [moveAlternatives, setMoveAlternatives] = useState<string[]>([]);

  // Classes tab state
  const [classTypeFilter, setClassTypeFilter] = useState<string>('');
  const [classPage, setClassPage] = useState(0);
  const [classPageSize, setClassPageSize] = useState(10);
  const [cancelClassTarget, setCancelClassTarget] = useState<MyClassResponse | null>(null);

  const lessonsQuery = useQuery({
    queryKey: ['me', 'lessons', { page, pageSize }],
    queryFn: ({ signal }) =>
      learnerApi.getMyLessons({ page, size: pageSize, sort: 'fromAt,desc' }, signal),
  });

  const dateRangeValid = useMemo(() => {
    const start = new Date(`${debouncedFrom}T00:00:00Z`).getTime();
    const end = new Date(`${debouncedTo}T00:00:00Z`).getTime();
    if (Number.isNaN(start) || Number.isNaN(end) || end < start) return false;
    const days = Math.round((end - start) / 86_400_000) + 1;
    return days >= 1 && days <= 7;
  }, [debouncedFrom, debouncedTo]);

  const slotsQuery = useQuery({
    queryKey: queryKeys.me.slots({
      vehicleType: resolvedPackage?.vehicleType,
      from: debouncedFrom,
      to: debouncedTo,
    }),
    queryFn: ({ signal }) =>
      learnerApi.getMySlots(
        {
          vehicleType: resolvedPackage?.vehicleType as TrainingVehicleType | undefined,
          from: debouncedFrom,
          to: debouncedTo,
        },
        signal,
      ),
    enabled: activeTab === 'book' && Boolean(resolvedPackage) && dateRangeValid,
  });

  const moveSlotsQuery = useQuery({
    queryKey: queryKeys.me.slots({
      moveFor: moveTarget?.id,
      vehicleType: moveTarget?.vehicleType,
      from: moveFrom,
      to: moveTo,
    }),
    queryFn: ({ signal }) =>
      learnerApi.getMySlots(
        {
          vehicleType: moveTarget?.vehicleType,
          from: moveFrom,
          to: moveTo,
        },
        signal,
      ),
    enabled: Boolean(moveTarget),
  });

  const classesQuery = useQuery({
    queryKey: queryKeys.me.classes({
      sessionType: classTypeFilter || undefined,
      page: classPage,
      size: classPageSize,
    }),
    queryFn: ({ signal }) =>
      learnerApi.getMyClasses(
        {
          sessionType: (classTypeFilter || undefined) as ClassSessionType | undefined,
          page: classPage,
          size: classPageSize,
          sort: 'startsAt,asc',
        },
        signal,
      ),
    enabled: activeTab === 'classes',
  });

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['me', 'lessons'] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.me.packages() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.me.learner() }),
      queryClient.invalidateQueries({ queryKey: ['me', 'slots'] }),
    ]);
  };

  const confirmMutation = useMutation({
    mutationFn: (lessonId: string) => learnerApi.confirmLesson(lessonId),
    onSuccess: () => {
      pushToast({ title: 'Lesson confirmed', tone: 'success' });
      void refreshAll();
    },
    onError: (err) => {
      pushToast({
        title: 'Could not confirm lesson',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const bookMutation = useMutation({
    mutationFn: (vars: {
      packageId: string;
      fromAt: string;
      instructorId?: string;
      acceptExtraCharge: boolean;
    }) => learnerApi.bookLesson(vars),
    onSuccess: (res) => {
      setExtraChargePrompt(null);
      setAlternativeSlots([]);
      setSlotWarning(res.warnings.length > 0 ? res.warnings.join(' ') : null);
      pushToast({
        title: 'Lesson booked',
        description: `${res.lesson.lessonNo} scheduled for ${formatIstDateTime(res.lesson.fromAt)}`,
        tone: 'success',
      });
      void refreshAll();
      setSearchParams({ tab: 'lessons' });
    },
    onError: (err, vars) => {
      if (err instanceof AppError) {
        if (err.code === 'EXTRA_CHARGE_REQUIRED') {
          setExtraChargePrompt({
            fromAt: vars.fromAt,
            instructorId: vars.instructorId,
            message: err.message,
          });
          return;
        }
        if (err.code === 'SLOT_TAKEN') {
          setAlternativeSlots(err.alternativeSlots);
          void slotsQuery.refetch();
        }
      }
      pushToast({
        title: 'Booking failed',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (vars: { id: string; reason?: string; acceptLateCount: boolean; version: number }) =>
      learnerApi.cancelLesson(vars.id, {
        reason: vars.reason,
        acceptLateCount: vars.acceptLateCount,
        version: vars.version,
      }),
    onSuccess: (res) => {
      setCancelTarget(null);
      setCancelReason('');
      setAcceptLateCancel(false);
      pushToast({
        title: res.status === 'LATE_CANCELLED' ? 'Lesson late-cancelled' : 'Lesson cancelled',
        description:
          res.status === 'LATE_CANCELLED'
            ? 'This counted toward your package balance.'
            : 'No lesson was deducted from your package.',
        tone: 'success',
      });
      void refreshAll();
    },
    onError: (err) => {
      if (err instanceof AppError && err.code === 'VERSION_CONFLICT') {
        void refreshAll();
      }
      pushToast({
        title: 'Could not cancel lesson',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const moveMutation = useMutation({
    mutationFn: (vars: {
      id: string;
      newFromAt: string;
      instructorId?: string;
      acceptLateCount: boolean;
      version: number;
    }) =>
      learnerApi.moveLesson(vars.id, {
        newFromAt: vars.newFromAt,
        instructorId: vars.instructorId,
        acceptLateCount: vars.acceptLateCount,
        version: vars.version,
      }),
    onSuccess: (res) => {
      setMoveTarget(null);
      setMoveAlternatives([]);
      setAcceptLateMove(false);
      pushToast({
        title: 'Lesson moved',
        description:
          res.warnings.length > 0
            ? res.warnings.join(' ')
            : `New time: ${formatIstDateTime(res.lesson.fromAt)}`,
        tone: 'success',
      });
      void refreshAll();
    },
    onError: (err) => {
      if (err instanceof AppError) {
        if (err.code === 'SLOT_TAKEN') {
          setMoveAlternatives(err.alternativeSlots);
          void moveSlotsQuery.refetch();
        } else if (err.code === 'VERSION_CONFLICT') {
          void refreshAll();
        }
      }
      pushToast({
        title: 'Could not move lesson',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const bookClassMutation = useMutation({
    mutationFn: (cls: MyClassResponse) =>
      learnerApi.bookClass(cls.id, cls.vehicleType ?? undefined),
    onSuccess: () => {
      pushToast({ title: 'Class seat booked', tone: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['me', 'classes'] });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not book class',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const cancelClassMutation = useMutation({
    mutationFn: (bookingId: string) => learnerApi.cancelClassBooking(bookingId),
    onSuccess: () => {
      setCancelClassTarget(null);
      pushToast({ title: 'Class booking cancelled', tone: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['me', 'classes'] });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not cancel class booking',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const lessonColumns: DataTableColumn<MyLessonResponse>[] = [
    {
      key: 'lessonNo',
      header: 'Lesson',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-black">{row.lessonNo}</p>
          <p className="text-[11px] text-slate-600">
            {row.kind}
            {row.packageLessonNo ? ` #${row.packageLessonNo}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'when',
      header: 'Date & Time (IST)',
      render: (row) => (
        <div>
          <DateTime value={row.fromAt} mode="datetime" showTz />
          {row.pickupRequired && row.pickupAt && (
            <p className="text-[11px] text-slate-600">
              Pick-up <DateTime value={row.pickupAt} mode="time" />
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'instructor',
      header: 'Instructor & Vehicle',
      render: (row) => (
        <div>
          <p className="font-medium text-black">{row.instructorName ?? 'TBA'}</p>
          <p className="text-[11px] text-slate-600">
            {row.vehicleCode ?? row.vehicleType}
            {row.chargeAmount && Number(row.chargeAmount) > 0 && (
              <>
                {' '}· Extra <Money value={row.chargeAmount} />
              </>
            )}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          <Badge tone={lessonStatusTone(row.status)}>{row.status.replace(/_/g, ' ')}</Badge>
          {row.confirmationStatus && row.status === 'BOOKED' && (
            <Badge tone={row.confirmationStatus === 'CONFIRMED' ? 'success' : 'warning'}>
              {row.confirmationStatus}
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => {
        const isOpen = row.status === 'BOOKED' || row.status === 'NEEDS_REASSIGNMENT';
        if (!isOpen) return <span className="text-xs text-slate-500">—</span>;
        return (
          <div className="flex flex-wrap justify-end gap-1.5">
            {row.canConfirm && (
              <Button
                type="button"
                variant="success"
                size="sm"
                loading={confirmMutation.isPending && confirmMutation.variables === row.id}
                onClick={(e) => {
                  e.stopPropagation();
                  confirmMutation.mutate(row.id);
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Confirm
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                setMoveTarget(row);
                setMoveFrom(todayIst());
                setMoveTo(addDaysDateOnly(todayIst(), 6));
                setAcceptLateMove(false);
                setMoveAlternatives([]);
              }}
            >
              Move
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                setCancelTarget(row);
                setCancelReason('');
                setAcceptLateCancel(false);
              }}
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </Button>
          </div>
        );
      },
    },
  ];

  const groupedSlots = useMemo(() => {
    const map = new Map<string, MyFreeSlotResponse[]>();
    for (const slot of slotsQuery.data ?? []) {
      const key = slot.fromAt.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(slot);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [slotsQuery.data]);

  const classColumns: DataTableColumn<MyClassResponse>[] = [
    {
      key: 'title',
      header: 'Class',
      render: (row) => (
        <div>
          <p className="font-semibold text-black">{row.title}</p>
          <p className="text-[11px] text-slate-600">
            {row.sessionType.replace(/_/g, ' ')}
            {row.room ? ` · Room ${row.room}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'time',
      header: 'When (IST)',
      render: (row) => (
        <div>
          <DateTime value={row.startsAt} mode="datetime" showTz />
          <p className="text-[11px] text-slate-600">
            Ends <DateTime value={row.endsAt} mode="time" />
          </p>
        </div>
      ),
    },
    {
      key: 'teacher',
      header: 'Teacher & Seats',
      render: (row) => (
        <div>
          <p className="font-medium text-black">{row.teacherName ?? 'TBA'}</p>
          <p className="text-[11px] text-slate-600">
            {row.placesLeft} / {row.capacity} seats left
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Booking',
      render: (row) =>
        row.myBookingStatus ? (
          <Badge tone={row.myBookingStatus === 'BOOKED' ? 'success' : 'neutral'}>
            {row.myBookingStatus}
          </Badge>
        ) : (
          <Badge tone="neutral">{row.status}</Badge>
        ),
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (row) => {
        if (row.myBookingId && row.myBookingStatus === 'BOOKED') {
          return (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setCancelClassTarget(row)}
            >
              Cancel Seat
            </Button>
          );
        }
        if (row.status === 'SCHEDULED' && row.placesLeft > 0) {
          return (
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={bookClassMutation.isPending && bookClassMutation.variables?.id === row.id}
              onClick={() => bookClassMutation.mutate(row)}
            >
              Book Seat
            </Button>
          );
        }
        return <span className="text-xs text-slate-500">Full</span>;
      },
    },
  ];

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="Lessons & Classes"
        count={activeTab === 'lessons' ? lessonsQuery.data?.totalItems : undefined}
        subtitle="Manage driving lessons, browse free slots, and book theory or simulator sessions."
        actions={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void refreshAll()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      <Tabs
        items={[
          { id: 'lessons', label: 'My Lessons', count: lessonsQuery.data?.totalItems },
          { id: 'book', label: 'Book Free Slot' },
          { id: 'classes', label: 'Theory & Simulator', count: classesQuery.data?.totalItems },
        ]}
        activeId={activeTab}
        onChange={(id) => setSearchParams({ tab: id })}
      />

      {slotWarning && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{slotWarning}</span>
        </div>
      )}

      {/* TAB 1: My Lessons */}
      {activeTab === 'lessons' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
            <label htmlFor="learner-lessons-size" className="text-slate-700">
              Rows per page
            </label>
            <Select
              id="learner-lessons-size"
              value={String(pageSize)}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(0);
              }}
              className="w-20"
            >
              <option value="5">5</option>
              <option value="10">10</option>
              <option value="20">20</option>
              <option value="50">50</option>
            </Select>
          </div>

          {lessonsQuery.isError ? (
            <ErrorState
              error={lessonsQuery.error}
              onRetry={() => void lessonsQuery.refetch()}
            />
          ) : (
            <DataTable
              columns={lessonColumns}
              data={lessonsQuery.data?.items ?? []}
              rowKey={(r) => r.id}
              loading={lessonsQuery.isLoading}
              emptyTitle="No lessons yet"
              emptyDescription="Book your first lesson from the Book Free Slot tab."
              pageInfo={lessonsQuery.data}
              onPageChange={setPage}
            />
          )}
        </div>
      )}

      {/* TAB 2: Book Free Slot */}
      {activeTab === 'book' && (
        <div className="space-y-4">
          {packagesQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : activePackages.length === 0 ? (
            <EmptyState
              title="No active lesson package"
              description="Once your enrolment is activated, free slots will appear here."
              icon={<CalendarClock className="h-5 w-5" aria-hidden="true" />}
            />
          ) : (
            <>
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm sm:text-base">Find Free Slots</CardTitle>
                  <CardDescription>
                    Search up to 7 days at a time. Times are shown in IST (Asia/Kolkata).
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Field label="Course Package" htmlFor="slot-pkg">
                    <Select
                      id="slot-pkg"
                      value={resolvedPackage?.id ?? ''}
                      onChange={(e) => setSelectedPackageId(e.target.value)}
                    >
                      {activePackages.map((pkg) => (
                        <option key={pkg.id} value={pkg.id}>
                          {pkg.courseName} ({pkg.lessonsLeftToBook} left)
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="From Date" htmlFor="slot-from">
                    <Input
                      id="slot-from"
                      type="date"
                      value={slotFrom}
                      onChange={(e) => {
                        const next = e.target.value;
                        setSlotFrom(next);
                        if (next && next > slotTo) {
                          setSlotTo(addDaysDateOnly(next, 6));
                        }
                      }}
                    />
                  </Field>
                  <Field label="To Date (max 7 days)" htmlFor="slot-to">
                    <Input
                      id="slot-to"
                      type="date"
                      value={slotTo}
                      onChange={(e) => setSlotTo(e.target.value)}
                    />
                  </Field>
                </CardContent>
              </Card>

              {resolvedPackage && resolvedPackage.lessonsLeftToBook <= 0 && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                  <strong>All package lessons are used or booked.</strong> Additional bookings will
                  be charged as extra lessons at <Money value={resolvedPackage.extraLessonPrice} />{' '}
                  each (you will be asked to confirm before booking).
                </div>
              )}

              {!dateRangeValid && (
                <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900">
                  Please choose a valid date range of 1 to 7 days.
                </div>
              )}

              {alternativeSlots.length > 0 && (
                <Card className="border-amber-300 bg-amber-50">
                  <CardHeader>
                    <CardTitle className="text-sm text-amber-950">
                      That slot was just taken — pick an alternative
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-2">
                    {alternativeSlots.map((iso) => (
                      <Button
                        key={iso}
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={!resolvedPackage || bookMutation.isPending}
                        onClick={() =>
                          resolvedPackage &&
                          bookMutation.mutate({
                            packageId: resolvedPackage.id,
                            fromAt: iso,
                            acceptExtraCharge: false,
                          })
                        }
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {formatIstDateTime(iso)}
                      </Button>
                    ))}
                  </CardContent>
                </Card>
              )}

              {dateRangeValid && slotsQuery.isLoading ? (
                <LoadingSkeleton rows={4} />
              ) : dateRangeValid && slotsQuery.isError ? (
                <ErrorState error={slotsQuery.error} onRetry={() => void slotsQuery.refetch()} />
              ) : groupedSlots.length === 0 ? (
                <EmptyState
                  title="No free slots in this range"
                  description="Try shifting your dates forward or adjusting your preferences."
                />
              ) : (
                <div className="space-y-3">
                  {groupedSlots.map(([dateKey, daySlots]) => (
                    <Card key={dateKey}>
                      <CardHeader className="py-3">
                        <CardTitle className="text-sm">
                          <DateTime value={dateKey} mode="dateOnly" />
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {daySlots.map((slot) => (
                          <div
                            key={slot.fromAt}
                            className={`flex flex-col justify-between gap-2 rounded-lg border p-3 text-xs ${
                              slot.recommended
                                ? 'border-indigo-300 bg-indigo-50/40'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-bold text-black tabular-nums">
                                  {formatIstTime(slot.fromAt)} – {formatIstTime(slot.toAt)}
                                </p>
                                {slot.pickupAt && (
                                  <p className="text-[11px] text-slate-600">
                                    Pick-up at {formatIstTime(slot.pickupAt)}
                                  </p>
                                )}
                              </div>
                              {slot.recommended && (
                                <Badge tone="primary" icon={<Star className="h-3 w-3" />}>
                                  Best
                                </Badge>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {slot.instructors.map((inst) => (
                                <Button
                                  key={inst.instructorId}
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  loading={
                                    bookMutation.isPending &&
                                    bookMutation.variables?.fromAt === slot.fromAt &&
                                    bookMutation.variables?.instructorId === inst.instructorId
                                  }
                                  onClick={() =>
                                    resolvedPackage &&
                                    bookMutation.mutate({
                                      packageId: resolvedPackage.id,
                                      fromAt: slot.fromAt,
                                      instructorId: inst.instructorId,
                                      acceptExtraCharge: false,
                                    })
                                  }
                                >
                                  {inst.instructorName}
                                </Button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: Theory & Simulator Classes */}
      {activeTab === 'classes' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5">
            <div className="flex items-center gap-2">
              <label htmlFor="class-type-filter" className="text-xs font-medium text-slate-700">
                Session Type
              </label>
              <Select
                id="class-type-filter"
                value={classTypeFilter}
                onChange={(e) => {
                  setClassTypeFilter(e.target.value);
                  setClassPage(0);
                }}
                className="w-40"
              >
                <option value="">All types</option>
                <option value="THEORY">Theory</option>
                <option value="ROAD_SIGNS">Road Signs</option>
                <option value="SIMULATOR">Simulator</option>
              </Select>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="classes-page-size" className="text-slate-700">
                Rows
              </label>
              <Select
                id="classes-page-size"
                value={String(classPageSize)}
                onChange={(e) => {
                  setClassPageSize(Number(e.target.value));
                  setClassPage(0);
                }}
                className="w-20"
              >
                <option value="10">10</option>
                <option value="20">20</option>
                <option value="50">50</option>
              </Select>
            </div>
          </div>

          {classesQuery.isError ? (
            <ErrorState error={classesQuery.error} onRetry={() => void classesQuery.refetch()} />
          ) : (
            <DataTable
              columns={classColumns}
              data={classesQuery.data?.items ?? []}
              rowKey={(r) => r.id}
              loading={classesQuery.isLoading}
              hasFilters={Boolean(classTypeFilter)}
              onClearFilters={() => setClassTypeFilter('')}
              emptyTitle="No upcoming classes"
              emptyDescription="Theory, road signs, and simulator sessions will appear here when scheduled."
              pageInfo={classesQuery.data}
              onPageChange={setClassPage}
            />
          )}
        </div>
      )}

      {/* Extra charge consent dialog */}
      <ConfirmDialog
        open={Boolean(extraChargePrompt)}
        onOpenChange={(open) => !open && setExtraChargePrompt(null)}
        title="Confirm extra lesson charge"
        description={extraChargePrompt?.message ?? ''}
        consequences={
          <p>
            Proceeding will book an <strong>EXTRA</strong> lesson billed separately at your
            course&apos;s extra lesson rate.
          </p>
        }
        confirmLabel="Accept Charge & Book"
        dismissLabel="Cancel"
        tone="primary"
        loading={bookMutation.isPending}
        onConfirm={() => {
          if (extraChargePrompt && resolvedPackage) {
            bookMutation.mutate({
              packageId: resolvedPackage.id,
              fromAt: extraChargePrompt.fromAt,
              instructorId: extraChargePrompt.instructorId,
              acceptExtraCharge: true,
            });
          }
        }}
      />

      {/* Cancel lesson dialog */}
      <Dialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => !open && setCancelTarget(null)}
      >
        <DialogContent
          title="Cancel lesson"
          description={
            cancelTarget
              ? `${cancelTarget.lessonNo} on ${formatIstDateTime(cancelTarget.fromAt)}`
              : undefined
          }
        >
          <div className="space-y-3 text-xs sm:text-sm">
            {cancelTarget?.countsIfCancelled ? (
              <div className="rounded-md border border-rose-300 bg-rose-50 p-3 text-rose-950">
                <p className="font-semibold">Less than 3 hours before start</p>
                <p className="mt-1">
                  Cancelling now will count as a used lesson (or incur your extra lesson charge).
                </p>
                <label className="mt-2 flex cursor-pointer items-start gap-2">
                  <input
                    type="checkbox"
                    checked={acceptLateCancel}
                    onChange={(e) => setAcceptLateCancel(e.target.checked)}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>I understand this late cancellation counts as used.</span>
                </label>
              </div>
            ) : (
              <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-emerald-950">
                This cancellation is free — no lesson will be deducted.
              </div>
            )}
            <Field label="Reason (optional)" htmlFor="cancel-reason">
              <Textarea
                id="cancel-reason"
                rows={2}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Optional reason for cancellation"
                maxLength={500}
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setCancelTarget(null)}
                disabled={cancelMutation.isPending}
              >
                Keep Lesson
              </Button>
              <Button
                type="button"
                variant="danger"
                loading={cancelMutation.isPending}
                disabled={Boolean(cancelTarget?.countsIfCancelled && !acceptLateCancel)}
                onClick={() => {
                  if (!cancelTarget) return;
                  cancelMutation.mutate({
                    id: cancelTarget.id,
                    reason: cancelReason.trim() || undefined,
                    acceptLateCount: cancelTarget.countsIfCancelled ? acceptLateCancel : false,
                    version: cancelTarget.version,
                  });
                }}
              >
                Confirm Cancellation
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Move lesson dialog */}
      <Dialog
        open={Boolean(moveTarget)}
        onOpenChange={(open) => !open && setMoveTarget(null)}
      >
        <DialogContent
          title="Move lesson"
          description={
            moveTarget
              ? `Current slot: ${formatIstDateTime(moveTarget.fromAt)} (${moveTarget.lessonNo})`
              : undefined
          }
          size="lg"
        >
          <div className="space-y-3 text-xs sm:text-sm">
            {moveTarget?.countsIfCancelled && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-950">
                <p className="font-semibold">Late move warning</p>
                <p className="mt-1">
                  Moving less than 3 hours before start counts the old slot as used.
                </p>
                <label className="mt-2 flex cursor-pointer items-start gap-2">
                  <input
                    type="checkbox"
                    checked={acceptLateMove}
                    onChange={(e) => setAcceptLateMove(e.target.checked)}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>I accept that this late move counts as a used lesson.</span>
                </label>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <Field label="From" htmlFor="move-from">
                <Input
                  id="move-from"
                  type="date"
                  value={moveFrom}
                  onChange={(e) => setMoveFrom(e.target.value)}
                />
              </Field>
              <Field label="To" htmlFor="move-to">
                <Input
                  id="move-to"
                  type="date"
                  value={moveTo}
                  onChange={(e) => setMoveTo(e.target.value)}
                />
              </Field>
            </div>

            {moveAlternatives.length > 0 && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3">
                <p className="mb-2 font-semibold text-amber-950">
                  Selected slot was taken. Try one of these:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {moveAlternatives.map((iso) => (
                    <Button
                      key={iso}
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={Boolean(moveTarget?.countsIfCancelled && !acceptLateMove)}
                      onClick={() =>
                        moveTarget &&
                        moveMutation.mutate({
                          id: moveTarget.id,
                          newFromAt: iso,
                          acceptLateCount: moveTarget.countsIfCancelled ? acceptLateMove : false,
                          version: moveTarget.version,
                        })
                      }
                    >
                      {formatIstDateTime(iso)}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {moveSlotsQuery.isLoading ? (
              <LoadingSkeleton rows={3} />
            ) : (moveSlotsQuery.data ?? []).length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-600">
                No free slots found in this date range.
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {(moveSlotsQuery.data ?? []).slice(0, 20).map((slot) => (
                  <div
                    key={slot.fromAt}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-2.5"
                  >
                    <div>
                      <p className="font-semibold text-black">
                        <DateTime value={slot.fromAt} mode="datetime" showTz />
                      </p>
                      <p className="text-[11px] text-slate-600">
                        {slot.instructors.map((i) => i.instructorName).join(', ')}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      loading={moveMutation.isPending}
                      disabled={Boolean(moveTarget?.countsIfCancelled && !acceptLateMove)}
                      onClick={() =>
                        moveTarget &&
                        moveMutation.mutate({
                          id: moveTarget.id,
                          newFromAt: slot.fromAt,
                          instructorId: slot.instructors[0]?.instructorId,
                          acceptLateCount: moveTarget.countsIfCancelled ? acceptLateMove : false,
                          version: moveTarget.version,
                        })
                      }
                    >
                      Select
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Cancel class seat confirmation */}
      <ConfirmDialog
        open={Boolean(cancelClassTarget)}
        onOpenChange={(open) => !open && setCancelClassTarget(null)}
        title="Cancel class booking?"
        description={
          cancelClassTarget
            ? `Release your seat for ${cancelClassTarget.title}?`
            : 'Release this class seat?'
        }
        confirmLabel="Cancel Seat"
        dismissLabel="Keep Seat"
        tone="danger"
        loading={cancelClassMutation.isPending}
        onConfirm={() => {
          if (cancelClassTarget?.myBookingId) {
            cancelClassMutation.mutate(cancelClassTarget.myBookingId);
          }
        }}
      />
    </div>
  );
}
