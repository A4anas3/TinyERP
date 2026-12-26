import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardEdit,
  Phone,
  Play,
  RefreshCw,
  UserX,
} from 'lucide-react';
import { addDaysDateOnly, formatIstDateTime, todayIst } from '@/lib/datetime';
import { queryKeys } from '@/lib/queryKeys';
import { useToast } from '@/context/ToastContext';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { DateTime } from '@/components/erp/DateTime';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { instructorApi } from '../api';
import type { InstructorLessonResponse } from '../types';

function useDebounce<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

function statusTone(
  status: string,
): 'primary' | 'success' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'COMPLETED':
      return 'success';
    case 'IN_PROGRESS':
    case 'BOOKED':
      return 'primary';
    case 'NEEDS_REASSIGNMENT':
      return 'warning';
    case 'NO_SHOW':
    case 'CANCELLED':
    case 'LATE_CANCELLED':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function InstructorTimetablePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [fromDate, setFromDate] = useState(todayIst());
  const [toDate, setToDate] = useState(todayIst());
  const debouncedFrom = useDebounce(fromDate, 300);
  const debouncedTo = useDebounce(toDate, 300);

  // Dialog states
  const [startTarget, setStartTarget] = useState<InstructorLessonResponse | null>(null);
  const [startKm, setStartKm] = useState('');

  const [closeTarget, setCloseTarget] = useState<InstructorLessonResponse | null>(null);
  const [endKm, setEndKm] = useState('');
  const [closeAs, setCloseAs] = useState<'COMPLETED' | 'STOPPED'>('COMPLETED');
  const [stopReason, setStopReason] = useState('');
  const [trialFeedback, setTrialFeedback] = useState('');

  const [noShowTarget, setNoShowTarget] = useState<InstructorLessonResponse | null>(null);
  const [noShowNote, setNoShowNote] = useState('');
  const [noShowEndKm, setNoShowEndKm] = useState('');

  const timetableQuery = useQuery({
    queryKey: queryKeys.me.timetable(debouncedFrom, debouncedTo),
    queryFn: ({ signal }) =>
      instructorApi.getMyTimetable({ from: debouncedFrom, to: debouncedTo }, signal),
  });

  const notesQueueQuery = useQuery({
    queryKey: queryKeys.me.notesToWrite(0),
    queryFn: ({ signal }) => instructorApi.getNotesToWrite({ page: 0, size: 1 }, signal),
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['me', 'timetable'] }),
      queryClient.invalidateQueries({ queryKey: ['me', 'notes-to-write'] }),
    ]);
  };

  const startMutation = useMutation({
    mutationFn: () => {
      if (!startTarget) throw new Error('No lesson selected');
      return instructorApi.startLesson(startTarget.id, {
        startKm: startKm.trim() ? Number(startKm) : undefined,
      });
    },
    onSuccess: () => {
      setStartTarget(null);
      setStartKm('');
      pushToast({ title: 'Lesson started', tone: 'success' });
      void invalidate();
    },
    onError: (err) => {
      pushToast({
        title: 'Could not start lesson',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const closeMutation = useMutation({
    mutationFn: () => {
      if (!closeTarget) throw new Error('No lesson selected');
      return instructorApi.closeLesson(closeTarget.id, {
        endKm: endKm.trim() ? Number(endKm) : undefined,
        closeAs,
        stopReason: closeAs === 'STOPPED' ? stopReason.trim() || undefined : undefined,
        trialFeedback:
          closeTarget.kind === 'TRIAL' ? trialFeedback.trim() || undefined : undefined,
      });
    },
    onSuccess: () => {
      const closedLesson = closeTarget;
      setCloseTarget(null);
      setEndKm('');
      setCloseAs('COMPLETED');
      setStopReason('');
      setTrialFeedback('');
      pushToast({
        title: 'Lesson closed',
        description: 'Now write the lesson note and rate the practised skills.',
        tone: 'success',
      });
      void invalidate();
      if (closedLesson && closedLesson.kind !== 'TRIAL') {
        navigate(`/instructor/progress?tab=note&lessonId=${encodeURIComponent(closedLesson.id)}`);
      }
    },
    onError: (err) => {
      pushToast({
        title: 'Could not close lesson',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const noShowMutation = useMutation({
    mutationFn: () => {
      if (!noShowTarget) throw new Error('No lesson selected');
      return instructorApi.markNoShow(noShowTarget.id, {
        note: noShowNote.trim() || undefined,
        endKm: noShowEndKm.trim() ? Number(noShowEndKm) : undefined,
      });
    },
    onSuccess: () => {
      setNoShowTarget(null);
      setNoShowNote('');
      setNoShowEndKm('');
      pushToast({ title: 'Marked as no-show', tone: 'success' });
      void invalidate();
    },
    onError: (err) => {
      pushToast({
        title: 'Could not mark no-show',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const lessons = timetableQuery.data ?? [];
  const pendingNotesCount = notesQueueQuery.data?.totalItems ?? 0;

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="My Timetable"
        count={lessons.length}
        subtitle="Start, close, and log lessons assigned to you. All times in IST."
        actions={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void invalidate()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      {pendingNotesCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
          <span className="inline-flex items-center gap-2 font-semibold">
            <ClipboardEdit className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            {pendingNotesCount} unfinished lesson note{pendingNotesCount === 1 ? '' : 's'} waiting
          </span>
          <Button asChild variant="secondary" size="sm">
            <Link to="/instructor/progress">Write Notes</Link>
          </Button>
        </div>
      )}

      {/* Date range controls */}
      <div className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-xs">
        <Field label="From" htmlFor="inst-from" className="min-w-36 flex-1 sm:flex-none">
          <Input
            id="inst-from"
            type="date"
            value={fromDate}
            onChange={(e) => {
              const v = e.target.value;
              setFromDate(v);
              if (v > toDate) setToDate(v);
            }}
          />
        </Field>
        <Field label="To" htmlFor="inst-to" className="min-w-36 flex-1 sm:flex-none">
          <Input
            id="inst-to"
            type="date"
            value={toDate}
            min={fromDate}
            onChange={(e) => setToDate(e.target.value)}
          />
        </Field>
        <div className="flex gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              const t = todayIst();
              setFromDate(t);
              setToDate(t);
            }}
          >
            Today
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              const t = todayIst();
              setFromDate(t);
              setToDate(addDaysDateOnly(t, 6));
            }}
          >
            Next 7 Days
          </Button>
        </div>
      </div>

      {timetableQuery.isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : timetableQuery.isError ? (
        <ErrorState error={timetableQuery.error} onRetry={() => void timetableQuery.refetch()} />
      ) : lessons.length === 0 ? (
        <EmptyState
          title="No lessons scheduled for this range"
          description="Try choosing a wider date range above."
        />
      ) : (
        <div className="space-y-3">
          {lessons.map((lesson) => (
            <Card key={lesson.id}>
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1.5 text-xs sm:text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-black tabular-nums sm:text-base">
                      <DateTime value={lesson.fromAt} mode="time" /> –{' '}
                      <DateTime value={lesson.toAt} mode="time" />
                    </span>
                    <span className="text-xs text-slate-600">
                      (<DateTime value={lesson.lessonOn} mode="dateOnly" />)
                    </span>
                    <Badge tone={statusTone(lesson.status)}>
                      {lesson.status.replace(/_/g, ' ')}
                    </Badge>
                    {lesson.confirmationStatus && lesson.status === 'BOOKED' && (
                      <Badge
                        tone={lesson.confirmationStatus === 'CONFIRMED' ? 'success' : 'warning'}
                      >
                        {lesson.confirmationStatus}
                      </Badge>
                    )}
                  </div>

                  <p className="font-semibold text-black">
                    {lesson.learnerName || 'Trial / Learner'}{' '}
                    <span className="font-mono text-xs font-normal text-slate-600">
                      ({lesson.lessonNo} · {lesson.kind}
                      {lesson.packageLessonNo && lesson.packageLessonsTotal
                        ? ` #${lesson.packageLessonNo}/${lesson.packageLessonsTotal}`
                        : ''}
                      )
                    </span>
                  </p>

                  <p className="text-xs text-slate-700">
                    Vehicle:{' '}
                    <strong className="text-black">
                      {lesson.vehicleCode ?? lesson.vehicleType}
                    </strong>
                    {lesson.registrationNo ? ` (${lesson.registrationNo})` : ''} ·{' '}
                    {lesson.lessonMinutes} min
                  </p>

                  {lesson.pickupRequired && lesson.pickupAddress && (
                    <p className="text-xs text-indigo-800">
                      <strong>Pick-up:</strong> {lesson.pickupAddress}
                    </p>
                  )}

                  {lesson.learnerPhone && (
                    <a
                      href={`tel:${lesson.learnerPhone}`}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                    >
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      {lesson.learnerPhone}
                    </a>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap gap-2 sm:justify-end">
                  {lesson.status === 'BOOKED' && (
                    <>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setStartTarget(lesson);
                          setStartKm(lesson.startKm !== null ? String(lesson.startKm) : '');
                        }}
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Start
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setNoShowTarget(lesson);
                          setNoShowNote('');
                          setNoShowEndKm('');
                        }}
                      >
                        <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                        No-show
                      </Button>
                    </>
                  )}

                  {lesson.status === 'IN_PROGRESS' && (
                    <Button
                      type="button"
                      variant="success"
                      size="sm"
                      onClick={() => {
                        setCloseTarget(lesson);
                        setEndKm(lesson.startKm !== null ? String(lesson.startKm) : '');
                        setCloseAs('COMPLETED');
                        setStopReason('');
                        setTrialFeedback('');
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Close Lesson
                    </Button>
                  )}

                  {lesson.status === 'COMPLETED' && lesson.kind !== 'TRIAL' && (
                    <Button asChild variant="secondary" size="sm">
                      <Link
                        to={`/instructor/progress?tab=note&lessonId=${encodeURIComponent(lesson.id)}`}
                      >
                        <ClipboardEdit className="h-3.5 w-3.5" aria-hidden="true" />
                        Lesson Note
                      </Link>
                    </Button>
                  )}

                  {lesson.learnerId && (
                    <Button asChild variant="secondary" size="sm">
                      <Link
                        to={`/instructor/progress?tab=learner&learnerId=${encodeURIComponent(lesson.learnerId)}&vehicleType=${lesson.vehicleType}`}
                      >
                        Progress
                      </Link>
                    </Button>
                  )}

                  {(lesson.status === 'BOOKED' || lesson.status === 'IN_PROGRESS') &&
                    lesson.vehicleCode && (
                      <Button asChild variant="secondary" size="sm">
                        <Link
                          to={`/instructor/fleet?tab=breakdown&lessonId=${encodeURIComponent(lesson.id)}`}
                        >
                          <AlertTriangle className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                          Breakdown
                        </Link>
                      </Button>
                    )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Start lesson dialog */}
      <Dialog
        open={Boolean(startTarget)}
        onOpenChange={(open) => !open && setStartTarget(null)}
      >
        <DialogContent
          title={`Start Lesson — ${startTarget?.lessonNo ?? ''}`}
          description={
            startTarget
              ? `${startTarget.learnerName ?? ''} · ${formatIstDateTime(startTarget.fromAt)}`
              : undefined
          }
        >
          <div className="space-y-4">
            <Field label="Start Odometer (km)" htmlFor="start-km">
              <Input
                id="start-km"
                type="number"
                min={0}
                value={startKm}
                onChange={(e) => setStartKm(e.target.value)}
                placeholder="e.g. 14250"
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setStartTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                loading={startMutation.isPending}
                onClick={() => startMutation.mutate()}
              >
                Start Lesson
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Close lesson dialog (no paidMinutes override — staff/owner only!) */}
      <Dialog
        open={Boolean(closeTarget)}
        onOpenChange={(open) => !open && setCloseTarget(null)}
      >
        <DialogContent title={`Close Lesson — ${closeTarget?.lessonNo ?? ''}`}>
          <div className="space-y-3 text-xs sm:text-sm">
            <Field label="Close As" htmlFor="close-as">
              <Select
                id="close-as"
                value={closeAs}
                onChange={(e) => setCloseAs(e.target.value as 'COMPLETED' | 'STOPPED')}
              >
                <option value="COMPLETED">Completed normally</option>
                <option value="STOPPED">Stopped mid-way (does not count against package)</option>
              </Select>
            </Field>

            <Field
              label="End Odometer (km)"
              htmlFor="end-km"
              hint={
                closeTarget?.startKm !== null && closeTarget?.startKm !== undefined
                  ? `Must be ≥ start km (${closeTarget.startKm})`
                  : undefined
              }
            >
              <Input
                id="end-km"
                type="number"
                min={closeTarget?.startKm ?? 0}
                value={endKm}
                onChange={(e) => setEndKm(e.target.value)}
                placeholder="e.g. 14262"
              />
            </Field>

            {closeAs === 'STOPPED' && (
              <Field label="Stop Reason" htmlFor="stop-reason" required>
                <Textarea
                  id="stop-reason"
                  rows={2}
                  value={stopReason}
                  onChange={(e) => setStopReason(e.target.value)}
                  placeholder="Explain why the lesson had to stop early"
                />
              </Field>
            )}

            {closeTarget?.kind === 'TRIAL' && (
              <Field label="Trial Feedback" htmlFor="trial-feedback">
                <Textarea
                  id="trial-feedback"
                  rows={3}
                  value={trialFeedback}
                  onChange={(e) => setTrialFeedback(e.target.value)}
                  placeholder="Confidence level and recommended course"
                />
              </Field>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setCloseTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="success"
                loading={closeMutation.isPending}
                disabled={closeAs === 'STOPPED' && !stopReason.trim()}
                onClick={() => closeMutation.mutate()}
              >
                Close Lesson
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* No-show dialog */}
      <Dialog
        open={Boolean(noShowTarget)}
        onOpenChange={(open) => !open && setNoShowTarget(null)}
      >
        <DialogContent
          title={`Mark No-Show — ${noShowTarget?.lessonNo ?? ''}`}
          description="The learner did not arrive for this lesson."
        >
          <div className="space-y-3">
            <Field label="Note" htmlFor="noshow-note">
              <Textarea
                id="noshow-note"
                rows={2}
                value={noShowNote}
                onChange={(e) => setNoShowNote(e.target.value)}
                placeholder="Optional details (e.g. waited 15 min at pickup)"
              />
            </Field>
            <Field label="End km (if vehicle moved)" htmlFor="noshow-km">
              <Input
                id="noshow-km"
                type="number"
                min={0}
                value={noShowEndKm}
                onChange={(e) => setNoShowEndKm(e.target.value)}
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setNoShowTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={noShowMutation.isPending}
                onClick={() => noShowMutation.mutate()}
              >
                Confirm No-Show
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
