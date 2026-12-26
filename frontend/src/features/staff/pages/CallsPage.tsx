import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Phone, PhoneCall, PhoneForwarded, Plus, Unlock, XCircle } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { todayIst } from '@/lib/datetime';
import { generateRequestKey } from '@/lib/requestKey';
import { useToast } from '@/context/ToastContext';
import { AppError } from '@/types/api';
import {
  DataTable,
  DateTime,
  EmptyState,
  ErrorState,
  FilterBar,
  KpiCard,
  LoadingSkeleton,
  ModuleHeader,
  type DataTableColumn,
} from '@/components/erp';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { CheckboxField, Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Tabs } from '@/components/ui/Tabs';
import { staffApi } from '../api';
import { useListParams } from '../hooks/useDebounce';
import { PageSizeSelector, ReasonConfirmDialog, StatusBadge } from '../components/StaffShared';
import { datetimeLocalToIstIso, enumLabel, errorDescription, isoToIstDatetimeLocal } from '../utils';
import type {
  CallLogResponse,
  CallOutcome,
  CallSpokeTo,
  CallTaskDetailResponse,
  CallTaskStatus,
  CallTaskSummaryResponse,
  CallTaskType,
} from '../types';

const CALL_OUTCOMES: CallOutcome[] = [
  'CONFIRMED',
  'NO_ANSWER',
  'BUSY',
  'SWITCHED_OFF',
  'WRONG_NUMBER',
  'CALLBACK',
  'UNDECIDED',
  'RESCHEDULED',
  'CANCELLED',
];

const SPOKE_TO_OPTIONS: CallSpokeTo[] = ['LEARNER', 'PARENT', 'OTHER', 'NOBODY'];

export function CallsPage() {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const list = useListParams('calls', { size: 20 });

  const activeTab = list.getParam('tab') || 'queue';
  const viewFilter = list.getParam('view') || 'DUE';
  const dateFilter = list.getParam('date') || '';
  const statusFilter = list.getParam('status') as CallTaskStatus | '';
  const typeFilter = list.getParam('type') as CallTaskType | '';

  const [selectedTask, setSelectedTask] = useState<CallTaskDetailResponse | null>(null);
  const [requestKey, setRequestKey] = useState(() => generateRequestKey('call'));
  const [outcome, setOutcome] = useState<CallOutcome>('CONFIRMED');
  const [spokeTo, setSpokeTo] = useState<CallSpokeTo>('LEARNER');
  const [note, setNote] = useState('');
  const [callbackAt, setCallbackAt] = useState('');
  const [newFromAt, setNewFromAt] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [waiveLate, setWaiveLate] = useState(false);
  const [waiveReason, setWaiveReason] = useState('');
  const [acceptExtraCharge, setAcceptExtraCharge] = useState(false);
  const [acceptLateCount, setAcceptLateCount] = useState(false);

  const [closeDialogOpen, setCloseDialogOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualLessonId, setManualLessonId] = useState('');
  const [manualReason, setManualReason] = useState('');
  const [manualDueAt, setManualDueAt] = useState('');

  const taskParams = useMemo(
    () => ({
      view: viewFilter || undefined,
      date: dateFilter || undefined,
      status: statusFilter || undefined,
      type: typeFilter || undefined,
      page: list.page,
      size: list.size,
      sort: list.sortParam,
    }),
    [viewFilter, dateFilter, statusFilter, typeFilter, list.page, list.size, list.sortParam],
  );

  const tasksQuery = useQuery({
    queryKey: queryKeys.calls.list(taskParams),
    queryFn: ({ signal }) => staffApi.listCallTasks(taskParams, signal),
    enabled: activeTab === 'queue',
    placeholderData: (prev) => prev,
  });

  const summaryQuery = useQuery({
    queryKey: queryKeys.calls.summary(dateFilter || todayIst()),
    queryFn: ({ signal }) => staffApi.getCallTaskSummary(dateFilter || undefined, signal),
  });

  const unconfirmedQuery = useQuery({
    queryKey: queryKeys.scheduling.unconfirmed(dateFilter || todayIst()),
    queryFn: ({ signal }) => staffApi.getUnconfirmedLessons(dateFilter || undefined, signal),
    enabled: activeTab === 'unconfirmed',
  });

  const logsQuery = useQuery({
    queryKey: queryKeys.calls.logs({ page: list.page, size: list.size }),
    queryFn: ({ signal }) => staffApi.listCallLogs({ page: list.page, size: list.size }, signal),
    enabled: activeTab === 'logs',
    placeholderData: (prev) => prev,
  });

  const resetCallForm = () => {
    setRequestKey(generateRequestKey('call'));
    setOutcome('CONFIRMED');
    setSpokeTo('LEARNER');
    setNote('');
    setCallbackAt('');
    setNewFromAt('');
    setCancelReason('');
    setWaiveLate(false);
    setWaiveReason('');
    setAcceptExtraCharge(false);
    setAcceptLateCount(false);
  };

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.calls.all() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.calls.summary(dateFilter || todayIst()) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.scheduling.unconfirmed(dateFilter || todayIst()) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.scheduling.timetable(todayIst()) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.today.staff() });
  };

  const handleTaskConflict = (err: unknown) => {
    if (err instanceof AppError && (err.code === 'CALL_TASK_TAKEN' || err.code === 'CALL_TASK_CLOSED')) {
      setSelectedTask(null);
      refreshAll();
    }
    pushToast({ tone: 'error', title: 'Call task action failed', description: errorDescription(err) });
  };

  const nextMutation = useMutation({
    mutationFn: () => staffApi.claimNextCallTask(),
    onSuccess: (task) => {
      if (!task) {
        pushToast({ tone: 'info', title: 'No calls waiting', description: 'The due call queue is currently clear.' });
        return;
      }
      resetCallForm();
      setSelectedTask(task);
      refreshAll();
    },
    onError: handleTaskConflict,
  });

  const claimMutation = useMutation({
    mutationFn: (taskId: string) => staffApi.claimCallTask(taskId),
    onSuccess: (task) => {
      resetCallForm();
      setSelectedTask(task);
      refreshAll();
    },
    onError: handleTaskConflict,
  });

  const openDetailMutation = useMutation({
    mutationFn: (taskId: string) => staffApi.getCallTask(taskId),
    onSuccess: (task) => {
      resetCallForm();
      setSelectedTask(task);
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Could not open task', description: errorDescription(err) }),
  });

  const releaseMutation = useMutation({
    mutationFn: (taskId: string) => staffApi.releaseCallTask(taskId),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Call task released' });
      setSelectedTask(null);
      refreshAll();
    },
    onError: handleTaskConflict,
  });

  const recordCallMutation = useMutation({
    mutationFn: () => {
      if (!selectedTask) throw new Error('No task selected.');
      return staffApi.recordCall(selectedTask.id, {
        outcome,
        spokeTo,
        note: note.trim() || null,
        callbackAt: outcome === 'CALLBACK' && callbackAt ? datetimeLocalToIstIso(callbackAt) : null,
        newFromAt: outcome === 'RESCHEDULED' && newFromAt ? datetimeLocalToIstIso(newFromAt) : null,
        cancelReason: outcome === 'CANCELLED' ? cancelReason.trim() || null : null,
        waiveLate,
        waiveReason: waiveLate ? waiveReason.trim() || null : null,
        acceptExtraCharge,
        acceptLateCount,
        lessonVersion: selectedTask.lessonVersion,
        requestKey,
      });
    },
    onSuccess: (res) => {
      pushToast({
        tone: 'success',
        title: `Call saved: ${enumLabel(outcome)}`,
        description: res.task.nextCallAt
          ? 'Next call scheduled by server.'
          : 'Call outcome and associated lesson update applied.',
      });
      setSelectedTask(null);
      resetCallForm();
      refreshAll();
    },
    onError: handleTaskConflict,
  });

  const closeMutation = useMutation({
    mutationFn: (reason: string) => {
      if (!selectedTask) throw new Error('No task selected.');
      return staffApi.closeCallTask(selectedTask.id, reason);
    },
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Call task closed' });
      setCloseDialogOpen(false);
      setSelectedTask(null);
      refreshAll();
    },
    onError: handleTaskConflict,
  });

  const createTaskMutation = useMutation({
    mutationFn: () =>
      staffApi.createCallTask({
        lessonId: manualLessonId.trim(),
        reasonText: manualReason.trim(),
        dueAt: manualDueAt ? datetimeLocalToIstIso(manualDueAt) : null,
      }),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Manual call task created' });
      setManualOpen(false);
      setManualLessonId('');
      setManualReason('');
      setManualDueAt('');
      refreshAll();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Create task failed', description: errorDescription(err) }),
  });

  const canSubmitCall = (() => {
    if (outcome === 'CALLBACK' && !callbackAt) return false;
    if (outcome === 'UNDECIDED' && !note.trim()) return false;
    if (outcome === 'RESCHEDULED' && !newFromAt) return false;
    if (outcome === 'CANCELLED' && !cancelReason.trim()) return false;
    if (waiveLate && !waiveReason.trim()) return false;
    return true;
  })();

  const taskColumns: DataTableColumn<CallTaskSummaryResponse>[] = [
    {
      key: 'priority',
      header: 'Pri',
      render: (r) => (
        <Badge tone={r.overdue ? 'danger' : r.priority >= 80 ? 'warning' : 'neutral'}>
          P{r.priority}
        </Badge>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (r) => (
        <div>
          <p className="font-semibold text-black">{r.contactName}</p>
          <p className="text-xs text-indigo-800">{r.contactPhone}</p>
        </div>
      ),
    },
    {
      key: 'lesson',
      header: 'Lesson',
      render: (r) => (
        <div className="text-xs">
          <p className="font-mono font-semibold text-black">{r.lessonNo}</p>
          <p className="text-slate-700"><DateTime value={r.lessonFromAt} mode="datetime" /></p>
          <p className="text-slate-600">{r.instructorName || '—'} · {r.vehicleCode || '—'}</p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: (r) => enumLabel(r.taskType),
    },
    {
      key: 'dueAt',
      header: 'Due / Attempts',
      render: (r) => (
        <div className="text-xs">
          <DateTime value={r.dueAt} mode="datetime" highlightOverdue />
          <p className="text-slate-600">{r.attempts} attempt(s)</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <div className="space-y-1">
          <StatusBadge status={r.status} />
          {r.claimedByEmail && (
            <p className="text-[11px] text-amber-800">
              Claimed: {r.claimedByEmail}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="primary" onClick={() => claimMutation.mutate(r.id)}>
            Claim & Call
          </Button>
          <Button size="sm" variant="secondary" onClick={() => openDetailMutation.mutate(r.id)}>
            View
          </Button>
        </div>
      ),
    },
  ];

  const logColumns: DataTableColumn<CallLogResponse>[] = [
    { key: 'calledAt', header: 'Called At', render: (r) => <DateTime value={r.calledAt} mode="datetime" /> },
    { key: 'lessonNo', header: 'Lesson', render: (r) => <span className="font-mono">{r.lessonNo || '—'}</span> },
    { key: 'contact', header: 'Contact', render: (r) => `${r.contactName || '—'} (${r.phoneCalled || '—'})` },
    { key: 'spokeTo', header: 'Spoke To', render: (r) => enumLabel(r.spokeTo) },
    { key: 'outcome', header: 'Outcome', render: (r) => <StatusBadge status={r.outcome} /> },
    { key: 'note', header: 'Note', render: (r) => r.note || '—' },
    { key: 'calledByEmail', header: 'By', hideOnCard: true, render: (r) => r.calledByEmail || '—' },
  ];

  const counts = summaryQuery.data;

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="Operator Calls"
        subtitle="Confirm upcoming lessons, claim tasks safely, and record single-source outcomes"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link to="/staff/scheduling">Calendar</Link>
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setManualOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> New Task
            </Button>
            <Button variant="primary" size="sm" loading={nextMutation.isPending} onClick={() => nextMutation.mutate()}>
              <PhoneForwarded className="h-3.5 w-3.5" /> Next Call
            </Button>
          </div>
        }
      />

      {counts && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
          <KpiCard label="Pending" value={counts.pending} tone="primary" />
          <KpiCard label="Overdue" value={counts.overdue} tone={counts.overdue > 0 ? 'danger' : 'success'} />
          <KpiCard label="Callback" value={counts.callback} tone="warning" />
          <KpiCard label="No Answer" value={counts.noAnswer} tone="warning" />
          <KpiCard label="Confirmed" value={counts.confirmed} tone="success" />
        </div>
      )}

      <div className="rounded-lg border border-slate-200 bg-white shadow-xs">
        <Tabs
          activeId={activeTab}
          onChange={(tab) => list.updateParams({ tab, page: 0 })}
          items={[
            { id: 'queue', label: 'Call Queue', count: tasksQuery.data?.totalItems },
            { id: 'unconfirmed', label: 'Unconfirmed Lessons', count: unconfirmedQuery.data?.length },
            { id: 'logs', label: 'Call Logs' },
          ]}
        />

        <div className="p-3">
          {activeTab === 'queue' && (
            <>
              <FilterBar>
                <Select
                  aria-label="View queue"
                  value={viewFilter}
                  onChange={(e) => list.updateParams({ view: e.target.value }, true)}
                  className="w-auto min-w-32"
                >
                  <option value="DUE">Due</option>
                  <option value="ALL">All</option>
                  <option value="OPEN">Open</option>
                  <option value="OVERDUE">Overdue</option>
                  <option value="MINE">My Claims</option>
                </Select>
                <Input
                  type="date"
                  aria-label="Filter by date"
                  value={dateFilter}
                  onChange={(e) => list.updateParams({ date: e.target.value || null }, true)}
                  className="w-auto"
                />
                <Select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => list.updateParams({ status: e.target.value || null }, true)}
                  className="w-auto min-w-36"
                >
                  <option value="">All statuses</option>
                  {(['PENDING', 'NO_ANSWER', 'CALLBACK', 'CALLED', 'CONFIRMED', 'RESCHEDULED', 'CANCELLED', 'CLOSED'] as CallTaskStatus[]).map((s) => (
                    <option key={s} value={s}>{enumLabel(s)}</option>
                  ))}
                </Select>
                <Select
                  aria-label="Filter by task type"
                  value={typeFilter}
                  onChange={(e) => list.updateParams({ type: e.target.value || null }, true)}
                  className="w-auto min-w-40"
                >
                  <option value="">All types</option>
                  {(['BOOKING_CONFIRM', 'NEXT_DAY_CONFIRM', 'CHANGE_NOTICE', 'NEW_TIME_NEEDED', 'MANUAL'] as CallTaskType[]).map((t) => (
                    <option key={t} value={t}>{enumLabel(t)}</option>
                  ))}
                </Select>
                <PageSizeSelector size={list.size} onChange={list.setSize} />
              </FilterBar>

              {tasksQuery.isError && !tasksQuery.data ? (
                <ErrorState error={tasksQuery.error} onRetry={() => void tasksQuery.refetch()} />
              ) : (
                <DataTable
                  columns={taskColumns}
                  data={tasksQuery.data?.items ?? []}
                  rowKey={(r) => r.id}
                  loading={tasksQuery.isLoading || tasksQuery.isFetching}
                  emptyTitle="No call tasks"
                  emptyDescription="Try switching the queue filter or click Next Call."
                  pageInfo={tasksQuery.data}
                  onPageChange={list.setPage}
                />
              )}
            </>
          )}

          {activeTab === 'unconfirmed' && (
            unconfirmedQuery.isLoading ? (
              <LoadingSkeleton rows={4} />
            ) : unconfirmedQuery.isError ? (
              <ErrorState error={unconfirmedQuery.error} onRetry={() => void unconfirmedQuery.refetch()} />
            ) : !unconfirmedQuery.data?.length ? (
              <EmptyState title="All lessons confirmed" description="Every lesson for this date is confirmed." />
            ) : (
              <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
                {unconfirmedQuery.data.map((ls) => (
                  <div key={ls.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                    <div>
                      <p className="font-semibold text-black">{ls.lessonNo} · {ls.learnerName || ls.kind} ({ls.learnerPhone || '—'})</p>
                      <p className="text-slate-700">
                        <DateTime value={ls.fromAt} mode="datetime" /> · {ls.instructorName || 'No instructor'} · {ls.vehicleCode || 'No vehicle'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={ls.confirmationStatus || 'PENDING'} />
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setManualLessonId(ls.id);
                          setManualReason('Unconfirmed lesson follow-up');
                          setManualOpen(true);
                        }}
                      >
                        Add Call Task
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {activeTab === 'logs' && (
            logsQuery.isError && !logsQuery.data ? (
              <ErrorState error={logsQuery.error} onRetry={() => void logsQuery.refetch()} />
            ) : (
              <DataTable
                columns={logColumns}
                data={logsQuery.data?.items ?? []}
                rowKey={(r) => r.id}
                loading={logsQuery.isLoading || logsQuery.isFetching}
                pageInfo={logsQuery.data}
                onPageChange={list.setPage}
              />
            )
          )}
        </div>
      </div>

      {/* Claimed / Active Call Panel Dialog */}
      <Dialog open={Boolean(selectedTask)} onOpenChange={(o) => !o && setSelectedTask(null)}>
        <DialogContent
          title={selectedTask ? `Call: ${selectedTask.contactName}` : 'Call Panel'}
          description={selectedTask ? `${selectedTask.lessonNo} · ${enumLabel(selectedTask.taskType)}` : undefined}
          size="xl"
        >
          {selectedTask && (
            <div className="space-y-4">
              {/* Contact & claim info */}
              <div className="grid grid-cols-1 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-2">
                <div>
                  <p className="font-semibold text-black">Primary Contact</p>
                  <a href={`tel:${selectedTask.contactPhone}`} className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-bold text-indigo-700 hover:underline">
                    <Phone className="h-4 w-4" /> {selectedTask.contactPhone}
                  </a>
                  {selectedTask.otherContactPhone && (
                    <p className="mt-1 text-slate-700">
                      Other: {selectedTask.otherContactName || 'Contact'}{' '}
                      <a href={`tel:${selectedTask.otherContactPhone}`} className="font-semibold text-indigo-700 hover:underline">
                        {selectedTask.otherContactPhone}
                      </a>
                    </p>
                  )}
                  {selectedTask.pickupAddress && (
                    <p className="mt-1 text-slate-700">Pickup: {selectedTask.pickupAddress}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <p><strong className="text-black">Lesson:</strong> <DateTime value={selectedTask.lessonFromAt} mode="datetime" /></p>
                  <p><strong className="text-black">Instructor / Car:</strong> {selectedTask.instructorName || '—'} · {selectedTask.vehicleCode || '—'}</p>
                  <p><strong className="text-black">Lessons left to book:</strong> {selectedTask.lessonsLeftToBook ?? '—'}</p>
                  {selectedTask.claimedByEmail && (
                    <p className="text-amber-900">
                      <strong>Claimed by {selectedTask.claimedByEmail}</strong>{' '}
                      {selectedTask.claimedUntil && <>until <DateTime value={selectedTask.claimedUntil} mode="time" /></>}
                    </p>
                  )}
                </div>
              </div>

              {selectedTask.licenceWarning && (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs font-medium text-amber-950">
                  Licence warning: {selectedTask.licenceWarning}
                </div>
              )}
              {selectedTask.countsIfCancelled && (
                <div className="rounded-md border border-rose-300 bg-rose-50 p-2.5 text-xs font-medium text-rose-950">
                  Within late-cancel window: cancelling or rescheduling will count against the package unless waived.
                </div>
              )}

              {/* Record Call Outcome form — backend handles associated lesson changes atomically */}
              <div className="space-y-3 rounded-md border border-slate-200 p-3">
                <h3 className="text-xs font-bold uppercase tracking-wide text-black">Record Call Outcome</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Spoke To" required>
                    <Select value={spokeTo} onChange={(e) => setSpokeTo(e.target.value as CallSpokeTo)}>
                      {SPOKE_TO_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>{enumLabel(opt)}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Outcome" required>
                    <Select value={outcome} onChange={(e) => setOutcome(e.target.value as CallOutcome)}>
                      {CALL_OUTCOMES.map((opt) => (
                        <option key={opt} value={opt}>{enumLabel(opt)}</option>
                      ))}
                    </Select>
                  </Field>
                </div>

                {outcome === 'CALLBACK' && (
                  <Field label="Callback Date & Time (IST, before lesson start)" required>
                    <Input type="datetime-local" value={callbackAt} onChange={(e) => setCallbackAt(e.target.value)} />
                  </Field>
                )}

                {outcome === 'RESCHEDULED' && (
                  <div className="space-y-2">
                    <Field label="New Lesson Start (IST)" required>
                      <Input type="datetime-local" value={newFromAt} onChange={(e) => setNewFromAt(e.target.value)} />
                    </Field>
                    {selectedTask.alternativeMoveSlots.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedTask.alternativeMoveSlots.slice(0, 6).map((slot) => (
                          <Button
                            key={slot.fromAt}
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => setNewFromAt(isoToIstDatetimeLocal(slot.fromAt))}
                          >
                            <DateTime value={slot.fromAt} mode="datetime" />
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {outcome === 'CANCELLED' && (
                  <Field label="Cancellation Reason" required>
                    <Textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} rows={2} />
                  </Field>
                )}

                <Field label={outcome === 'UNDECIDED' ? 'Note (required)' : 'Note'} required={outcome === 'UNDECIDED'}>
                  <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
                </Field>

                {(outcome === 'CANCELLED' || outcome === 'RESCHEDULED') && (
                  <div className="space-y-2 border-t border-slate-100 pt-2">
                    {selectedTask.countsIfCancelled && (
                      <CheckboxField
                        label="Learner accepts late count"
                        checked={acceptLateCount}
                        onChange={(e) => setAcceptLateCount(e.target.checked)}
                      />
                    )}
                    <CheckboxField
                      label="Accept extra charge if applicable"
                      checked={acceptExtraCharge}
                      onChange={(e) => setAcceptExtraCharge(e.target.checked)}
                    />
                    <CheckboxField
                      label="Waive late count (requires reason)"
                      checked={waiveLate}
                      onChange={(e) => setWaiveLate(e.target.checked)}
                    />
                    {waiveLate && (
                      <Field label="Waive Reason" required>
                        <Input value={waiveReason} onChange={(e) => setWaiveReason(e.target.value)} />
                      </Field>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={releaseMutation.isPending}
                      onClick={() => releaseMutation.mutate(selectedTask.id)}
                    >
                      <Unlock className="h-3.5 w-3.5" /> Release
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => setCloseDialogOpen(true)}
                    >
                      <XCircle className="h-3.5 w-3.5" /> Close Manually
                    </Button>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!canSubmitCall}
                    loading={recordCallMutation.isPending}
                    onClick={() => recordCallMutation.mutate()}
                  >
                    <PhoneCall className="h-3.5 w-3.5" /> Save Call Result
                  </Button>
                </div>
              </div>

              {/* Earlier calls & other open tasks */}
              {selectedTask.earlierCalls.length > 0 && (
                <div>
                  <h4 className="mb-1.5 text-xs font-bold uppercase text-black">Earlier Calls</h4>
                  <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 text-xs">
                    {selectedTask.earlierCalls.map((c) => (
                      <li key={c.id} className="flex flex-wrap justify-between gap-2 px-3 py-2">
                        <span><strong>{enumLabel(c.outcome)}</strong> · {enumLabel(c.spokeTo)} {c.note ? `— ${c.note}` : ''}</span>
                        <DateTime value={c.calledAt} mode="datetime" />
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedTask.otherOpenTasksForPhone.length > 0 && (
                <div>
                  <h4 className="mb-1.5 text-xs font-bold uppercase text-black">Other Open Tasks for This Phone</h4>
                  <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 text-xs">
                    {selectedTask.otherOpenTasksForPhone.map((t) => (
                      <li key={t.id} className="flex justify-between gap-2 px-3 py-2">
                        <span>{t.lessonNo} · {enumLabel(t.taskType)}</span>
                        <StatusBadge status={t.status} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ReasonConfirmDialog
        open={closeDialogOpen}
        onOpenChange={setCloseDialogOpen}
        title="Manually Close Call Task?"
        description="Closing manually is separate from recording a call outcome."
        reasonLabel="Close reason"
        confirmLabel="Close Task"
        tone="warning"
        loading={closeMutation.isPending}
        onConfirm={(reason) => closeMutation.mutate(reason)}
      />

      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent title="Create Manual Call Task" size="sm">
          <div className="space-y-3">
            <Field label="Lesson ID (UUID)" required>
              <Input value={manualLessonId} onChange={(e) => setManualLessonId(e.target.value)} />
            </Field>
            <Field label="Reason" required>
              <Textarea value={manualReason} onChange={(e) => setManualReason(e.target.value)} rows={2} />
            </Field>
            <Field label="Due At (IST, optional)">
              <Input type="datetime-local" value={manualDueAt} onChange={(e) => setManualDueAt(e.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setManualOpen(false)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!manualLessonId.trim() || !manualReason.trim()}
                loading={createTaskMutation.isPending}
                onClick={() => createTaskMutation.mutate()}
              >
                Create Task
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
