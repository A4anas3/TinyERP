import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Wallet } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { todayIst } from '@/lib/datetime';
import { useAuth } from '@/context/AuthContext';
import { canPerformAction } from '@/permissions/permissions';
import { useToast } from '@/context/ToastContext';
import {
  DataTable,
  DateTime,
  EmptyState,
  ErrorState,
  FilterBar,
  LoadingSkeleton,
  ModuleHeader,
  type DataTableColumn,
} from '@/components/erp';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog, DialogContent } from '@/components/ui/Dialog';
import { CheckboxField, Field, Input, Select } from '@/components/ui/Field';
import { staffApi } from '../api';
import { useDebounce, useListParams } from '../hooks/useDebounce';
import { PageSizeSelector, StatusBadge } from '../components/StaffShared';
import { datetimeLocalToIstIso, enumLabel, errorDescription } from '../utils';
import type {
  CreateInstructorRequest,
  InstructorGender,
  InstructorSummaryResponse,
  LeaveType,
  ShiftItem,
  ShiftName,
} from '../types';

const DAYS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function InstructorsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { pushToast } = useToast();
  const canViewRates = canPerformAction(user, 'manageInstructorRates');

  const list = useListParams('instructors', { size: 20, sortField: 'code', sortDir: 'asc' });
  const activeFilter = list.getParam('active');
  const debouncedQ = useDebounce(list.q, 300);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateInstructorRequest>({
    code: '',
    fullName: '',
    phone: '',
    email: '',
    gender: 'MALE',
    canTeachCar: true,
    canTeachScooter: false,
    maxMinutesPerDay: 480,
    joinedOn: todayIst(),
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [shiftsDraft, setShiftsDraft] = useState<ShiftItem[]>([]);
  const [confirmReplaceShifts, setConfirmReplaceShifts] = useState(false);

  const [leaveType, setLeaveType] = useState<LeaveType>('LEAVE');
  const [leaveFrom, setLeaveFrom] = useState('');
  const [leaveTo, setLeaveTo] = useState('');
  const [leaveNote, setLeaveNote] = useState('');
  const [cancelLeaveId, setCancelLeaveId] = useState<string | null>(null);
  const [lastLeaveResult, setLastLeaveResult] = useState<{ affected: number; moved: number; pending: number } | null>(null);

  const queryParams = useMemo(
    () => ({
      active: activeFilter === 'true' ? true : activeFilter === 'false' ? false : undefined,
      q: debouncedQ || undefined,
      page: list.page,
      size: list.size,
      sort: list.sortParam,
    }),
    [activeFilter, debouncedQ, list.page, list.size, list.sortParam],
  );

  const listQuery = useQuery({
    queryKey: queryKeys.instructors.list(queryParams),
    queryFn: ({ signal }) => staffApi.listInstructors(queryParams, signal),
    placeholderData: (prev) => prev,
  });

  const detailQuery = useQuery({
    queryKey: queryKeys.instructors.detail(selectedId ?? ''),
    queryFn: ({ signal }) => staffApi.getInstructor(selectedId!, signal),
    enabled: Boolean(selectedId),
  });

  const leaveQuery = useQuery({
    queryKey: queryKeys.instructors.leave(selectedId ?? ''),
    queryFn: ({ signal }) => staffApi.listInstructorLeave(selectedId!, signal),
    enabled: Boolean(selectedId),
  });

  const createMutation = useMutation({
    mutationFn: () => staffApi.createInstructor(createForm),
    onSuccess: (res) => {
      pushToast({ tone: 'success', title: 'Instructor added', description: res.fullName });
      void queryClient.invalidateQueries({ queryKey: queryKeys.instructors.all() });
      setCreateOpen(false);
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Create failed', description: errorDescription(err) }),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (inst: InstructorSummaryResponse) =>
      staffApi.updateInstructor(inst.id, { active: !inst.active, version: inst.version }),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Instructor updated' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.instructors.all() });
      if (selectedId) void queryClient.invalidateQueries({ queryKey: queryKeys.instructors.detail(selectedId) });
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Update failed', description: errorDescription(err) }),
  });

  const shiftsMutation = useMutation({
    mutationFn: () => staffApi.setInstructorShifts(selectedId!, shiftsDraft),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Shifts replaced' });
      setConfirmReplaceShifts(false);
      void queryClient.invalidateQueries({ queryKey: queryKeys.instructors.detail(selectedId!) });
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Could not save shifts', description: errorDescription(err) }),
  });

  const addLeaveMutation = useMutation({
    mutationFn: () =>
      staffApi.addInstructorLeave(selectedId!, {
        leaveType,
        fromAt: datetimeLocalToIstIso(leaveFrom),
        toAt: datetimeLocalToIstIso(leaveTo),
        note: leaveNote.trim() || null,
      }),
    onSuccess: (res) => {
      setLastLeaveResult({
        affected: res.lessonsAffected,
        moved: res.lessonsMoved,
        pending: res.lessonsPending,
      });
      pushToast({
        tone: res.lessonsPending > 0 ? 'warning' : 'success',
        title: 'Leave saved',
        description: `Affected: ${res.lessonsAffected}, Moved: ${res.lessonsMoved}, Pending: ${res.lessonsPending}`,
      });
      setLeaveFrom('');
      setLeaveTo('');
      setLeaveNote('');
      void queryClient.invalidateQueries({ queryKey: queryKeys.instructors.leave(selectedId!) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.scheduling.needsAttention() });
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Could not add leave', description: errorDescription(err) }),
  });

  const cancelLeaveMutation = useMutation({
    mutationFn: (leaveId: string) => staffApi.cancelLeave(leaveId),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Leave removed' });
      setCancelLeaveId(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.instructors.leave(selectedId!) });
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Cancel leave failed', description: errorDescription(err) }),
  });

  const openInstructor = (inst: InstructorSummaryResponse) => {
    setSelectedId(inst.id);
    setLastLeaveResult(null);
    setShiftsDraft([]);
  };

  const columns: DataTableColumn<InstructorSummaryResponse>[] = [
    { key: 'code', header: 'Code', sortField: 'code', render: (r) => <span className="font-mono font-semibold text-indigo-800">{r.code}</span> },
    {
      key: 'fullName',
      header: 'Instructor',
      sortField: 'fullName',
      render: (r) => (
        <div>
          <p className="font-semibold text-black">{r.fullName}</p>
          <p className="text-xs text-slate-600">{r.phone} · {enumLabel(r.gender)}</p>
        </div>
      ),
    },
    {
      key: 'capabilities',
      header: 'Teaches',
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          {r.canTeachCar && <Badge tone="primary">Car</Badge>}
          {r.canTeachScooter && <Badge tone="info">Scooter</Badge>}
        </div>
      ),
    },
    { key: 'maxMinutesPerDay', header: 'Daily Limit', render: (r) => `${r.maxMinutesPerDay} min` },
    {
      key: 'hasRate',
      header: 'Rate Set',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <Badge tone={r.hasRate ? 'success' : 'warning'}>{r.hasRate ? 'Yes' : 'Not set'}</Badge>
          {canViewRates && (
            <Link
              to={`/owner/instructors/${r.id}/rates`}
              onClick={(e) => e.stopPropagation()}
              className="text-xs font-semibold text-indigo-700 hover:underline"
            >
              Rates
            </Link>
          )}
        </div>
      ),
    },
    {
      key: 'active',
      header: 'Status',
      sortField: 'active',
      render: (r) => <StatusBadge status={r.active ? 'ACTIVE' : 'DROPPED'} label={r.active ? 'Active' : 'Inactive'} />,
    },
  ];

  const detail = detailQuery.data;

  return (
    <div>
      <ModuleHeader
        title="Instructors"
        subtitle="Manage instructor profiles, teaching capabilities, shifts, and leave (rates are owner-only)"
        count={listQuery.data?.totalItems}
        newLabel="New Instructor"
        onNew={() => setCreateOpen(true)}
      />

      <FilterBar search={list.q} onSearchChange={list.setQuery} searchPlaceholder="Search name, code, phone">
        <Select
          aria-label="Filter active"
          value={activeFilter}
          onChange={(e) => list.updateParams({ active: e.target.value || null }, true)}
          className="w-auto min-w-32"
        >
          <option value="">All</option>
          <option value="true">Active only</option>
          <option value="false">Inactive</option>
        </Select>
        <PageSizeSelector size={list.size} onChange={list.setSize} />
      </FilterBar>

      {listQuery.isError && !listQuery.data ? (
        <ErrorState error={listQuery.error} onRetry={() => void listQuery.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={listQuery.data?.items ?? []}
          rowKey={(r) => r.id}
          loading={listQuery.isLoading || listQuery.isFetching}
          onRowClick={openInstructor}
          sortField={list.sortField}
          sortDir={list.sortDir}
          onSortChange={list.setSort}
          pageInfo={listQuery.data}
          onPageChange={list.setPage}
        />
      )}

      {/* Create Instructor */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent title="New Instructor" size="md">
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Code" required>
                <Input value={createForm.code} onChange={(e) => setCreateForm((f) => ({ ...f, code: e.target.value }))} placeholder="INST-11" />
              </Field>
              <Field label="Full Name" required>
                <Input value={createForm.fullName} onChange={(e) => setCreateForm((f) => ({ ...f, fullName: e.target.value }))} />
              </Field>
              <Field label="Phone" required>
                <Input value={createForm.phone} onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))} />
              </Field>
              <Field label="Email" required>
                <Input type="email" value={createForm.email} onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))} />
              </Field>
              <Field label="Gender" required>
                <Select value={createForm.gender} onChange={(e) => setCreateForm((f) => ({ ...f, gender: e.target.value as InstructorGender }))}>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </Select>
              </Field>
              <Field label="Max Minutes / Day">
                <Input type="number" min={60} max={960} value={createForm.maxMinutesPerDay ?? 480} onChange={(e) => setCreateForm((f) => ({ ...f, maxMinutesPerDay: Number(e.target.value) }))} />
              </Field>
            </div>
            <div className="flex flex-wrap gap-4">
              <CheckboxField label="Can teach Car" checked={createForm.canTeachCar} onChange={(e) => setCreateForm((f) => ({ ...f, canTeachCar: e.target.checked }))} />
              <CheckboxField label="Can teach Scooter" checked={createForm.canTeachScooter} onChange={(e) => setCreateForm((f) => ({ ...f, canTeachScooter: e.target.checked }))} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button variant="primary" loading={createMutation.isPending} onClick={() => createMutation.mutate()}>
                Create Instructor
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Instructor Detail Dialog (Shifts & Leave — NO rate calls!) */}
      <Dialog open={Boolean(selectedId)} onOpenChange={(o) => !o && setSelectedId(null)}>
        <DialogContent
          title={detail ? `${detail.fullName} (${detail.code})` : 'Instructor'}
          description="Shifts and leave management"
          size="xl"
        >
          {detailQuery.isLoading || !detail ? (
            <LoadingSkeleton rows={4} />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-slate-50 p-3 text-xs">
                <div>
                  <p><strong>Phone:</strong> {detail.phone} · <strong>Email:</strong> {detail.email}</p>
                  <p><strong>Rate configured:</strong> {detail.hasRate ? 'Yes' : 'No (owner must set rate)'}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canViewRates && (
                    <Button asChild size="sm" variant="secondary">
                      <Link to={`/owner/instructors/${detail.id}/rates`}>
                        <Wallet className="h-3.5 w-3.5" /> Manage Rates
                      </Link>
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant={detail.active ? 'warning' : 'success'}
                    loading={toggleActiveMutation.isPending}
                    onClick={() => toggleActiveMutation.mutate(detail)}
                  >
                    {detail.active ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              </div>

              {/* Shifts */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase text-black">Weekly Shifts</h3>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setShiftsDraft((prev) => [
                        ...(prev.length ? prev : detail.shifts),
                        {
                          dayOfWeek: 1,
                          shiftName: 'MORNING',
                          fromTime: '06:00',
                          toTime: '13:00',
                          validFrom: todayIst(),
                        },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Shift Row
                  </Button>
                </div>
                {(shiftsDraft.length ? shiftsDraft : detail.shifts).length === 0 ? (
                  <EmptyState title="No shifts configured" />
                ) : (
                  <div className="space-y-2">
                    {(shiftsDraft.length ? shiftsDraft : detail.shifts).map((sh, idx) => (
                      <div key={`${sh.dayOfWeek}-${idx}`} className="grid grid-cols-2 gap-2 rounded-md border border-slate-200 p-2 text-xs sm:grid-cols-6">
                        <Select
                          value={String(sh.dayOfWeek)}
                          onChange={(e) => {
                            const next = [...(shiftsDraft.length ? shiftsDraft : detail.shifts)];
                            next[idx] = { ...sh, dayOfWeek: Number(e.target.value) };
                            setShiftsDraft(next);
                          }}
                        >
                          {[1, 2, 3, 4, 5, 6, 7].map((d) => <option key={d} value={d}>{DAYS[d]}</option>)}
                        </Select>
                        <Select
                          value={sh.shiftName}
                          onChange={(e) => {
                            const next = [...(shiftsDraft.length ? shiftsDraft : detail.shifts)];
                            next[idx] = { ...sh, shiftName: e.target.value as ShiftName };
                            setShiftsDraft(next);
                          }}
                        >
                          <option value="MORNING">Morning</option>
                          <option value="EVENING">Evening</option>
                          <option value="OTHER">Other</option>
                        </Select>
                        <Input
                          type="time"
                          value={sh.fromTime.slice(0, 5)}
                          onChange={(e) => {
                            const next = [...(shiftsDraft.length ? shiftsDraft : detail.shifts)];
                            next[idx] = { ...sh, fromTime: e.target.value };
                            setShiftsDraft(next);
                          }}
                        />
                        <Input
                          type="time"
                          value={sh.toTime.slice(0, 5)}
                          onChange={(e) => {
                            const next = [...(shiftsDraft.length ? shiftsDraft : detail.shifts)];
                            next[idx] = { ...sh, toTime: e.target.value };
                            setShiftsDraft(next);
                          }}
                        />
                        <Input
                          type="date"
                          value={sh.validFrom}
                          onChange={(e) => {
                            const next = [...(shiftsDraft.length ? shiftsDraft : detail.shifts)];
                            next[idx] = { ...sh, validFrom: e.target.value };
                            setShiftsDraft(next);
                          }}
                        />
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            const next = (shiftsDraft.length ? shiftsDraft : detail.shifts).filter((_, i) => i !== idx);
                            setShiftsDraft(next);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                    {shiftsDraft.length > 0 && (
                      <div className="flex justify-end">
                        <Button variant="primary" size="sm" onClick={() => setConfirmReplaceShifts(true)}>
                          Replace All Shifts
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Leave */}
              <div className="space-y-3 border-t border-slate-200 pt-4">
                <h3 className="text-xs font-bold uppercase text-black">Leave & Sick Absence</h3>
                {lastLeaveResult && (
                  <div className="rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950">
                    Reassignment result: <strong>{lastLeaveResult.affected}</strong> affected,{' '}
                    <strong>{lastLeaveResult.moved}</strong> moved automatically,{' '}
                    <strong>{lastLeaveResult.pending}</strong> pending in Needs Attention.
                    {lastLeaveResult.pending > 0 && (
                      <Link to="/staff/scheduling?tab=attention" className="ml-2 font-semibold underline">
                        Open queue
                      </Link>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                  <Select value={leaveType} onChange={(e) => setLeaveType(e.target.value as LeaveType)}>
                    <option value="LEAVE">Planned Leave</option>
                    <option value="SICK">Sick Leave</option>
                    <option value="OTHER">Other</option>
                  </Select>
                  <Input type="datetime-local" value={leaveFrom} onChange={(e) => setLeaveFrom(e.target.value)} aria-label="Leave from" />
                  <Input type="datetime-local" value={leaveTo} onChange={(e) => setLeaveTo(e.target.value)} aria-label="Leave to" />
                  <Button
                    variant="warning"
                    size="sm"
                    disabled={!leaveFrom || !leaveTo}
                    loading={addLeaveMutation.isPending}
                    onClick={() => addLeaveMutation.mutate()}
                  >
                    Add Leave
                  </Button>
                </div>
                <Input placeholder="Optional note…" value={leaveNote} onChange={(e) => setLeaveNote(e.target.value)} />

                {leaveQuery.isLoading ? (
                  <LoadingSkeleton rows={2} />
                ) : !leaveQuery.data?.length ? (
                  <EmptyState title="No leave recorded" />
                ) : (
                  <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 text-xs">
                    {leaveQuery.data.map((lv) => (
                      <li key={lv.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5">
                        <div>
                          <p className="font-semibold text-black">
                            {enumLabel(lv.leaveType)} · <DateTime value={lv.fromAt} mode="datetime" /> → <DateTime value={lv.toAt} mode="datetime" />
                          </p>
                          <p className="text-slate-600">
                            Affected: {lv.lessonsAffected} · Moved: {lv.lessonsMoved} · Pending: {lv.lessonsPending}
                            {lv.note ? ` · ${lv.note}` : ''}
                          </p>
                        </div>
                        {lv.cancelledAt ? (
                          <Badge tone="neutral">Cancelled</Badge>
                        ) : (
                          <Button size="sm" variant="danger" onClick={() => setCancelLeaveId(lv.id)}>
                            Remove
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmReplaceShifts}
        onOpenChange={setConfirmReplaceShifts}
        title="Replace Instructor Shifts?"
        description="This replaces the instructor's active weekly shifts with the rows above."
        confirmLabel="Replace Shifts"
        tone="warning"
        loading={shiftsMutation.isPending}
        onConfirm={() => shiftsMutation.mutate()}
      />

      <ConfirmDialog
        open={Boolean(cancelLeaveId)}
        onOpenChange={(o) => !o && setCancelLeaveId(null)}
        title="Remove Leave?"
        description="Previously reassigned lessons will remain with their assigned instructors."
        confirmLabel="Remove Leave"
        tone="danger"
        loading={cancelLeaveMutation.isPending}
        onConfirm={() => { if (cancelLeaveId) cancelLeaveMutation.mutate(cancelLeaveId); }}
      />
    </div>
  );
}
