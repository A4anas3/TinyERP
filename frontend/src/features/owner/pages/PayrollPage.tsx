import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, Printer, RefreshCw, SlidersHorizontal, Sparkles } from 'lucide-react';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { KpiCard } from '@/components/erp/KpiCard';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { Money } from '@/components/erp/Money';
import { ErrorState } from '@/components/erp/States';
import { StatusPipeline } from '@/components/erp/StatusPipeline';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog, DialogContent } from '@/components/ui/Dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { useToast } from '@/context/ToastContext';
import { formatDateOnly, todayIst } from '@/lib/datetime';
import { addMoney, toDecimal } from '@/lib/money';
import { queryKeys } from '@/lib/queryKeys';
import { AppError } from '@/types/api';
import { ownerApi } from '../api';
import { OwnerGuard } from '../components/OwnerGuard';
import { OwnerSubNav } from '../components/OwnerSubNav';
import { PayrollStatusBadge } from '../components/StatusBadges';
import { getMonthValue } from '../config/reportsConfig';
import { useDebounce } from '../hooks/useDebounce';
import type { ExpenseMode, PayrollResponse } from '../types';

const PAYROLL_STAGES = [
  { key: 'DRAFT', label: 'Draft' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'PAID', label: 'Paid', tone: 'success' as const },
];

const PAYMENT_MODES: ExpenseMode[] = ['BANK', 'UPI', 'CASH', 'CARD'];

function PayrollContent() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const [month, setMonth] = useState(getMonthValue(todayIst()));
  const debouncedMonth = useDebounce(month, 300);

  const [adjustTarget, setAdjustTarget] = useState<PayrollResponse | null>(null);
  const [addAmt, setAddAmt] = useState('0');
  const [dedAmt, setDedAmt] = useState('0');
  const [adjNote, setAdjNote] = useState('');

  const [approveTarget, setApproveTarget] = useState<PayrollResponse | null>(null);

  const [payTarget, setPayTarget] = useState<PayrollResponse | null>(null);
  const [paidOn, setPaidOn] = useState(todayIst());
  const [paymentMode, setPaymentMode] = useState<ExpenseMode>('BANK');
  const [paymentRef, setPaymentRef] = useState('');

  const payrollQuery = useQuery({
    queryKey: queryKeys.billing.payroll(debouncedMonth),
    queryFn: ({ signal }) => ownerApi.listPayroll(debouncedMonth || undefined, signal),
    placeholderData: (prev) => prev,
  });

  const generateMut = useMutation({
    mutationFn: () => ownerApi.generatePayroll(debouncedMonth),
    onSuccess: (rows) => {
      pushToast({
        title: `Payroll generated (${rows.length} instructor${rows.length === 1 ? '' : 's'})`,
        tone: 'success',
      });
      void qc.invalidateQueries({ queryKey: queryKeys.billing.payroll(debouncedMonth) });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not generate payroll',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  const adjustMut = useMutation({
    mutationFn: () =>
      ownerApi.adjustPayroll(adjustTarget!.id, {
        version: adjustTarget!.version,
        additionAmount: Number(addAmt || 0),
        deductionAmount: Number(dedAmt || 0),
        note: adjNote.trim() || undefined,
      }),
    onSuccess: () => {
      pushToast({ title: 'Payroll adjustment saved', tone: 'success' });
      setAdjustTarget(null);
      void qc.invalidateQueries({ queryKey: queryKeys.billing.payroll(debouncedMonth) });
    },
    onError: (err) => {
      pushToast({
        title: 'Adjustment failed',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  const approveMut = useMutation({
    mutationFn: (id: string) => ownerApi.approvePayroll(id),
    onSuccess: () => {
      pushToast({ title: 'Payroll approved & teaching entries locked', tone: 'success' });
      setApproveTarget(null);
      void qc.invalidateQueries({ queryKey: queryKeys.billing.payroll(debouncedMonth) });
    },
    onError: (err) => {
      pushToast({
        title: 'Approval failed',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  const payMut = useMutation({
    mutationFn: () =>
      ownerApi.payPayroll(payTarget!.id, {
        version: payTarget!.version,
        paidOn,
        paymentMode,
        paymentRef: paymentRef.trim() || undefined,
      }),
    onSuccess: () => {
      pushToast({ title: 'Payroll marked PAID & SALARY expense posted', tone: 'success' });
      setPayTarget(null);
      void qc.invalidateQueries({ queryKey: queryKeys.billing.payroll(debouncedMonth) });
      void qc.invalidateQueries({ queryKey: ['billing', 'expenses'] });
      void qc.invalidateQueries({ queryKey: ['owner', 'dashboard'] });
    },
    onError: (err) => {
      pushToast({
        title: 'Payment failed',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  const rows = useMemo(() => payrollQuery.data ?? [], [payrollQuery.data]);
  const totals = useMemo(() => {
    let gross = '0';
    let net = '0';
    let paid = '0';
    let minutes = 0;
    for (const r of rows) {
      gross = addMoney(gross, r.grossAmount);
      net = addMoney(net, r.netAmount);
      if (r.status === 'PAID') paid = addMoney(paid, r.netAmount);
      minutes += r.totalMinutes;
    }
    return { gross, net, paid, hours: (minutes / 60).toFixed(1) };
  }, [rows]);

  const columns: DataTableColumn<PayrollResponse>[] = [
    {
      key: 'instructor',
      header: 'Instructor',
      render: (r) => <span className="font-semibold text-black">{r.instructorName}</span>,
    },
    {
      key: 'lessons',
      header: 'Lessons',
      align: 'right',
      render: (r) => r.lessonsCount,
    },
    {
      key: 'hours',
      header: 'Hours',
      align: 'right',
      render: (r) => `${(r.totalMinutes / 60).toFixed(2)} hrs`,
    },
    {
      key: 'gross',
      header: 'Gross',
      align: 'right',
      render: (r) => <Money value={r.grossAmount} />,
    },
    {
      key: 'adjustments',
      header: 'Add / Deduct',
      align: 'right',
      render: (r) => (
        <div className="text-xs tabular-nums">
          <span className="text-emerald-700">+<Money value={r.additionAmount} showSymbol={false} /></span>
          {' / '}
          <span className="text-rose-700">-<Money value={r.deductionAmount} showSymbol={false} /></span>
          {r.adjustmentNote && <p className="text-[11px] text-slate-600">{r.adjustmentNote}</p>}
        </div>
      ),
    },
    {
      key: 'net',
      header: 'Net Payable',
      align: 'right',
      render: (r) => <Money value={r.netAmount} className="font-bold" />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <PayrollStatusBadge status={r.status} />,
    },
    {
      key: 'paidInfo',
      header: 'Paid Details',
      render: (r) =>
        r.paidOn ? (
          <div className="text-xs">
            <p>{formatDateOnly(r.paidOn)}</p>
            <p className="text-slate-600">
              {r.paymentMode ?? ''} {r.paymentRef ? `· ${r.paymentRef}` : ''}
            </p>
          </div>
        ) : (
          '—'
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="no-print flex flex-wrap gap-1">
          {r.status === 'DRAFT' && (
            <>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setAdjustTarget(r);
                  setAddAmt(r.additionAmount);
                  setDedAmt(r.deductionAmount);
                  setAdjNote(r.adjustmentNote ?? '');
                }}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Adjust
              </Button>
              <Button size="sm" variant="primary" onClick={() => setApproveTarget(r)}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve
              </Button>
            </>
          )}
          {r.status === 'APPROVED' && (
            <Button
              size="sm"
              variant="success"
              onClick={() => {
                setPayTarget(r);
                setPaidOn(todayIst());
                setPaymentMode('BANK');
                setPaymentRef('');
              }}
            >
              <CreditCard className="h-3.5 w-3.5" />
              Mark Paid
            </Button>
          )}
        </div>
      ),
    },
  ];

  const needsAdjNote = toDecimal(addAmt || 0).gt(0) || toDecimal(dedAmt || 0).gt(0);

  return (
    <div className="space-y-3">
      <OwnerSubNav />

      <ModuleHeader
        title="Instructor Payroll"
        subtitle="Generate monthly drafts from all unpaid teaching entries up to month end, adjust, approve, and mark paid."
        count={rows.length}
        countLabel="instructors"
        actions={
          <>
            <Button type="button" variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" />
              Print
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={generateMut.isPending}
              onClick={() => generateMut.mutate()}
              disabled={!debouncedMonth}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generate Draft ({debouncedMonth})
            </Button>
          </>
        }
      />

      {/* Month Filter */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-xs">
        <label className="flex items-center gap-2 text-xs font-semibold text-black">
          Payroll Month
          <Input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-auto"
          />
        </label>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void payrollQuery.refetch()}
          disabled={payrollQuery.isFetching}
        >
          <RefreshCw className={payrollQuery.isFetching ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
          Refresh
        </Button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Total Hours" value={`${totals.hours} hrs`} />
        <KpiCard label="Gross Amount" value={<Money value={totals.gross} />} tone="primary" />
        <KpiCard label="Net Payable" value={<Money value={totals.net} />} tone="warning" />
        <KpiCard label="Paid Out" value={<Money value={totals.paid} />} tone="success" />
      </div>

      {payrollQuery.isError ? (
        <ErrorState error={payrollQuery.error} onRetry={() => void payrollQuery.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          rowKey={(r) => r.id}
          loading={payrollQuery.isLoading}
          emptyTitle="No payroll rows for this month"
          emptyDescription="Click Generate Draft to collect all unpaid teaching entries up to the end of this month."
        />
      )}

      {/* Adjust Dialog */}
      <Dialog
        open={Boolean(adjustTarget)}
        onOpenChange={(open) => {
          if (!open) setAdjustTarget(null);
        }}
      >
        <DialogContent
          title={`Adjust Payroll · ${adjustTarget?.instructorName ?? ''}`}
          size="md"
        >
          {adjustTarget && (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (needsAdjNote && !adjNote.trim()) return;
                adjustMut.mutate();
              }}
            >
              <StatusPipeline stages={PAYROLL_STAGES} currentStage={adjustTarget.status} />
              <div className="grid grid-cols-2 gap-3">
                <Field label="Addition (INR)">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={addAmt}
                    onChange={(e) => setAddAmt(e.target.value)}
                  />
                </Field>
                <Field label="Deduction (INR)">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={dedAmt}
                    onChange={(e) => setDedAmt(e.target.value)}
                  />
                </Field>
              </div>
              <Field
                label="Adjustment Note"
                required={needsAdjNote}
                hint="Required whenever addition or deduction is greater than 0."
              >
                <Textarea
                  value={adjNote}
                  onChange={(e) => setAdjNote(e.target.value)}
                  required={needsAdjNote}
                  placeholder="Bonus, fuel advance recovery, etc."
                />
              </Field>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => setAdjustTarget(null)}>
                  Discard
                </Button>
                <Button type="submit" variant="primary" loading={adjustMut.isPending}>
                  Save Adjustment
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Approve Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(approveTarget)}
        onOpenChange={(open) => {
          if (!open) setApproveTarget(null);
        }}
        title={`Approve payroll for ${approveTarget?.instructorName ?? ''}?`}
        description="Moves status from DRAFT to APPROVED and locks included teaching entries."
        consequences={
          <span>
            Net payable: <strong><Money value={approveTarget?.netAmount ?? '0'} /></strong>. Any lessons closed after approval will wait for next month&apos;s payroll.
          </span>
        }
        confirmLabel="Approve Payroll"
        dismissLabel="Keep Draft"
        tone="primary"
        loading={approveMut.isPending}
        onConfirm={() => approveMut.mutate(approveTarget!.id)}
      />

      {/* Pay Dialog */}
      <Dialog
        open={Boolean(payTarget)}
        onOpenChange={(open) => {
          if (!open) setPayTarget(null);
        }}
      >
        <DialogContent
          title={`Mark Paid · ${payTarget?.instructorName ?? ''}`}
          description="Marks payroll as PAID and posts an OWNER-only SALARY expense automatically."
          size="md"
        >
          {payTarget && (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                payMut.mutate();
              }}
            >
              <StatusPipeline stages={PAYROLL_STAGES} currentStage={payTarget.status} />
              <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
                Paying <strong><Money value={payTarget.netAmount} /></strong> for {payTarget.month.slice(0, 7)}.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Paid Date" required>
                  <Input
                    type="date"
                    value={paidOn}
                    onChange={(e) => setPaidOn(e.target.value)}
                    required
                  />
                </Field>
                <Field label="Payment Mode" required>
                  <Select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as ExpenseMode)}>
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field label="Reference Number">
                <Input
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="NEFT / UTR / Cheque #"
                />
              </Field>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => setPayTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="success" loading={payMut.isPending}>
                  Confirm Paid
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function PayrollPage() {
  return (
    <OwnerGuard>
      <PayrollContent />
    </OwnerGuard>
  );
}
