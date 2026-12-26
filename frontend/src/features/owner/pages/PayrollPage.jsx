import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, CreditCard, History, Printer, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import { DataTable } from '@/components/erp/DataTable';
import { SearchBar } from '@/components/erp/SearchBar';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { Money } from '@/components/erp/Money';
import { ErrorState } from '@/components/erp/States';
import { StatusPipeline } from '@/components/erp/StatusPipeline';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/context/ToastContext';
import { formatDateOnly, todayIst } from '@/lib/datetime';
import { addMoney, subMoney, toDecimal } from '@/lib/money';
import { queryKeys } from '@/lib/queryKeys';
import { AppError } from '@/types/api';
import { ownerApi } from '../api';
import { OwnerGuard } from '../components/OwnerGuard';
import { OwnerSubNav } from '../components/OwnerSubNav';
import { PayrollStatusBadge } from '../components/StatusBadges';
import { getMonthValue } from '../config/reportsConfig';

const PAYROLL_STAGES = [
  { key: 'DRAFT', label: 'Draft' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'PAID', label: 'Paid', tone: 'success' },
];

const PAYMENT_MODES = ['BANK', 'UPI', 'CASH', 'CARD'];

const monthFormatter = new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const monthLabel = month => monthFormatter.format(new Date(`${getMonthValue(month)}-01T00:00:00Z`));
const duration = minutes => `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ''}`;

function PayrollContent() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const [month, setMonth] = useState(getMonthValue(todayIst()));
  const [history, setHistory] = useState(null);
  const openHistory = row => setHistory({
    instructor: row ? { id: row.instructorId, name: row.instructorName } : null,
    q: '', status: '', page: 0,
  });
  const filterHistory = patch => setHistory(prev => ({ ...prev, page: 0, ...patch }));
  const refreshPayroll = () => void qc.invalidateQueries({ queryKey: ['billing', 'payroll'] });

  const [adjustTarget, setAdjustTarget] = useState(null);
  const [addAmt, setAddAmt] = useState('0');
  const [dedAmt, setDedAmt] = useState('0');
  const [adjNote, setAdjNote] = useState('');

  const [payTarget, setPayTarget] = useState(null);
  const [paidOn, setPaidOn] = useState(todayIst());
  const [paymentMode, setPaymentMode] = useState('BANK');
  const [paymentRef, setPaymentRef] = useState('');
  const isDraft = payTarget?.status === 'DRAFT';
  const openPayment = row => {
    setPayTarget(row);
    setPaidOn(todayIst());
    setPaymentMode('BANK');
    setPaymentRef('');
  };

  const historyParams = history && {
    page: history.page,
    size: 20,
    instructorId: history.instructor?.id,
    q: history.q || undefined,
    status: history.status || undefined,
  };
  const payrollQuery = useQuery({
    queryKey: history ? queryKeys.billing.payrollHistory(historyParams) : queryKeys.billing.payroll(month),
    queryFn: ({ signal }) => history ? ownerApi.payrollHistory(historyParams, signal) : ownerApi.listPayroll(month, signal),
    enabled: Boolean(history || month),
  });

  const generateMut = useMutation({
    mutationFn: (selectedMonth) => ownerApi.generatePayroll(selectedMonth),
    onSuccess: (rows) => {
      pushToast({
        title: `Payroll generated (${rows.length} instructor${rows.length === 1 ? '' : 's'})`,
        tone: 'success',
      });
      refreshPayroll();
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
      ownerApi.adjustPayroll(adjustTarget.id, {
        version: adjustTarget.version,
        additionAmount: Number(addAmt || 0),
        deductionAmount: Number(dedAmt || 0),
        note: adjNote.trim() || undefined,
      }),
    onSuccess: () => {
      pushToast({ title: 'Payroll adjustment saved', tone: 'success' });
      setAdjustTarget(null);
      refreshPayroll();
    },
    onError: (err) => {
      pushToast({
        title: 'Adjustment failed',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  const savePayroll = useMutation({
    mutationFn: (recordPayment) => {
      if (!recordPayment) return ownerApi.approvePayroll(payTarget.id);
      const payment = {
        version: payTarget.version,
        paidOn,
        paymentMode,
        paymentRef: paymentRef.trim() || undefined,
      };
      return isDraft
        ? ownerApi.approveAndPayPayroll(payTarget.id, payment)
        : ownerApi.payPayroll(payTarget.id, payment);
    },
    onSuccess: (_, recordPayment) => {
      if (recordPayment) {
        pushToast({ title: 'Payment recorded', description: 'Salary expense added.', tone: 'success' });
        void qc.invalidateQueries({ queryKey: ['billing', 'expenses'] });
        void qc.invalidateQueries({ queryKey: ['owner', 'dashboard'] });
      } else {
        pushToast({ title: 'Payroll approved', description: 'Payment is still pending.', tone: 'success' });
      }
      setPayTarget(null);
      refreshPayroll();
    },
    onError: (err) => {
      pushToast({
        title: 'Could not save payroll',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
      if (err instanceof AppError && err.isConflict) {
        setPayTarget(null);
        refreshPayroll();
      }
    },
  });

  const rows = useMemo(() => (history ? payrollQuery.data?.items : payrollQuery.data) ?? [], [history, payrollQuery.data]);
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
    return { gross, net, paid, unpaid: subMoney(net, paid), hours: duration(minutes) };
  }, [rows]);

  const columns = [
    history && {
      key: 'month',
      header: 'Payroll month',
      render: r => (
        <button
          type="button"
          className="cursor-pointer font-semibold whitespace-nowrap text-primary hover:underline"
          onClick={() => { setMonth(getMonthValue(r.month)); setHistory(null); }}
        >
          {monthLabel(r.month)}
        </button>
      ),
    },
    {
      key: 'instructor',
      header: 'Instructor',
      render: r => history ? <strong>{r.instructorName}</strong> : (
        <button
          type="button"
          aria-label={`Payroll history for ${r.instructorName}`}
          onClick={() => openHistory(r)}
          className="inline-flex cursor-pointer items-center gap-1.5 text-left font-semibold text-primary hover:underline"
        >
          {r.instructorName} <History className="size-3.5 shrink-0 no-print" aria-hidden="true" />
        </button>
      ),
    },
    {
      key: 'teaching',
      header: 'Teaching',
      render: r => <span>{r.lessonsCount} {r.lessonsCount === 1 ? 'lesson' : 'lessons'} · {duration(r.totalMinutes)}</span>,
    },
    {
      key: 'gross',
      header: 'Gross',
      align: 'right',
      render: (r) => <Money value={r.grossAmount} />,
    },
    {
      key: 'adjustments',
      header: 'Adjustments',
      align: 'right',
      render: r => (
        <div className="text-xs tabular-nums">
          {toDecimal(r.additionAmount).gt(0) && <p>+<Money value={r.additionAmount} className="text-emerald-700" /></p>}
          {toDecimal(r.deductionAmount).gt(0) && <p>−<Money value={r.deductionAmount} className="text-rose-700" /></p>}
          {toDecimal(r.additionAmount).isZero() && toDecimal(r.deductionAmount).isZero() && '—'}
          {r.adjustmentNote && <p className="max-w-44 text-wrap wrap-anywhere text-muted-foreground">{r.adjustmentNote}</p>}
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
      render: r => (
        <div className="space-y-0.5">
          <PayrollStatusBadge status={r.status} />
          {r.paidOn && (
            <p className="text-xs wrap-anywhere text-muted-foreground">
              {formatDateOnly(r.paidOn)} · {r.paymentMode}{r.paymentRef && ` · ${r.paymentRef}`}
            </p>
          )}
        </div>
      ),
    },
    !history && {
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
              <Button size="sm" variant="primary" onClick={() => openPayment(r)}>
                <ClipboardList aria-hidden="true" />
                Review
              </Button>
            </>
          )}
          {r.status === 'APPROVED' && (
            <Button size="sm" variant="success" onClick={() => openPayment(r)}>
              <CreditCard className="h-3.5 w-3.5" />
              Mark Paid
            </Button>
          )}
        </div>
      ),
    },
  ].filter(Boolean);

  const needsAdjNote = toDecimal(addAmt || 0).gt(0) || toDecimal(dedAmt || 0).gt(0);
  const filtered = Boolean(history?.instructor || history?.q || history?.status);
  const count = history ? payrollQuery.data?.totalItems : payrollQuery.data?.length;

  return (
    <div>
      <OwnerSubNav />
      <ModuleHeader
        compact
        title="Instructor Payroll"
        count={count}
        countLabel={history ? (count === 1 ? 'record' : 'records') : (count === 1 ? 'instructor' : 'instructors')}
        actions={
          <div className="no-print flex items-center gap-2">
            <Button variant="ghost" size="sm" aria-label="Refresh payroll" title="Refresh payroll"
              onClick={() => void payrollQuery.refetch()} disabled={payrollQuery.isFetching || (!month && !history)}>
              <RefreshCw className={payrollQuery.isFetching ? 'animate-spin' : ''} />
            </Button>
            {!history && (
              <>
                <Button variant="secondary" size="sm" onClick={() => window.print()} disabled={!rows.length}>
                  <Printer aria-hidden="true" /> Print
                </Button>
                <Button size="sm" loading={generateMut.isPending} disabled={!month || payrollQuery.isLoading}
                  onClick={() => generateMut.mutate(month)}>
                  Generate draft{month && ` · ${monthLabel(month)}`}
                </Button>
              </>
            )}
          </div>
        }
      />

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 p-2 sm:px-3 sm:py-2.5">
          <Tabs value={history ? 'history' : 'month'} className="max-sm:w-full"
            onValueChange={tab => tab === 'history' ? openHistory() : setHistory(null)}>
            <TabsList aria-label="Payroll views" className="w-full">
              <TabsTrigger className="flex-1 px-2 data-[state=active]:text-primary" value="month">Monthly payroll</TabsTrigger>
              <TabsTrigger className="flex-1 px-2 data-[state=active]:text-primary" value="history">
                <History aria-hidden="true" /> Payroll history
              </TabsTrigger>
            </TabsList>
          </Tabs>
          {history ? (
            <div className="flex flex-1 flex-wrap items-center justify-end gap-2 max-sm:basis-full">
              {history.instructor && (
                <Button size="sm" variant="secondary" onClick={() => filterHistory({ instructor: null })}
                  aria-label="Show all instructors">
                  {history.instructor.name} <X aria-hidden="true" />
                </Button>
              )}
              <SearchBar value={history.q} onChange={q => filterHistory({ q })}
                className="min-w-48 sm:max-w-xs" aria-label="Search payroll history"
                placeholder={history.instructor ? 'Search payment reference' : 'Search instructor or reference'} />
              <Select aria-label="Payroll status" className="w-auto sm:text-[13px]" value={history.status}
                onChange={e => filterHistory({ status: e.target.value })}>
                <option value="">All statuses</option>
                {PAYROLL_STAGES.map(stage => <option key={stage.key} value={stage.key}>{stage.label}</option>)}
              </Select>
            </div>
          ) : (
            <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground max-sm:w-full">
              Payroll month
              <Input type="month" className="w-auto max-sm:flex-1" value={month}
                onChange={e => setMonth(e.target.value)} />
            </label>
          )}
        </div>

        {!history && month && <p className="hidden print:block">{monthLabel(month)}</p>}
        {!history && rows.length > 0 && (
          <dl className="grid grid-cols-2 gap-y-2 border-t border-border py-3 sm:grid-cols-5 sm:divide-x sm:divide-border">
            {[
              ['Teaching time', totals.hours],
              ['Gross pay', <Money key="gross" value={totals.gross} />],
              ['Net pay', <Money key="net" value={totals.net} />],
              ['Paid', <Money key="paid" value={totals.paid} className="text-emerald-700" />],
              ['Unpaid', <Money key="unpaid" value={totals.unpaid} className="font-bold" />],
            ].map(([label, value]) => (
              <div key={label} className="px-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 text-sm font-semibold tabular-nums lg:text-base">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {payrollQuery.isError ? (
          <ErrorState error={payrollQuery.error} onRetry={() => void payrollQuery.refetch()} />
        ) : (
          <DataTable
            compact
            columns={columns}
            data={rows}
            rowKey={r => r.id}
            loading={payrollQuery.isLoading}
            pageInfo={history ? payrollQuery.data : undefined}
            onPageChange={page => filterHistory({ page })}
            hasFilters={filtered}
            onClearFilters={() => openHistory()}
            emptyTitle={history ? 'No payroll history yet' : month ? 'No payroll for this month' : 'Choose a payroll month'}
            emptyDescription={history ? 'Generated payroll records will appear here.' : month ? 'Generate a draft for unpaid lessons through the end of this month.' : ''}
            mobileCardRender={r => (
              <dl className="space-y-1.5">
                {columns.map(col => col.key === 'actions' ? (
                  r.status !== 'PAID' && <div key={col.key}>{col.render(r)}</div>
                ) : (
                  <div key={col.key} className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">{col.header}</dt>
                    <dd className="min-w-0 text-right">{col.render(r)}</dd>
                  </div>
                ))}
              </dl>
            )}
          />
        )}
      </div>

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

      <Dialog
        open={Boolean(payTarget)}
        onOpenChange={open => { if (!open && !savePayroll.isPending) setPayTarget(null); }}
      >
        <DialogContent
          title={`${isDraft ? 'Review payroll' : 'Record payment'} · ${payTarget?.instructorName ?? ''}`}
          description={payTarget && `${monthLabel(payTarget.month)} · ${payTarget.lessonsCount} ${payTarget.lessonsCount === 1 ? 'lesson' : 'lessons'} · ${duration(payTarget.totalMinutes)}`}
          size="md"
          showCloseButton={!savePayroll.isPending}
        >
          {payTarget && (
            <fieldset className="min-w-0 space-y-4" disabled={savePayroll.isPending}>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between"><dt>Gross pay</dt><dd><Money value={payTarget.grossAmount} /></dd></div>
                {toDecimal(payTarget.additionAmount).gt(0) && (
                  <div className="flex justify-between"><dt>Addition</dt><dd>+<Money value={payTarget.additionAmount} /></dd></div>
                )}
                {toDecimal(payTarget.deductionAmount).gt(0) && (
                  <div className="flex justify-between"><dt>Deduction</dt><dd>−<Money value={payTarget.deductionAmount} /></dd></div>
                )}
                {payTarget.adjustmentNote && <div className="text-xs wrap-anywhere text-muted-foreground"><dt className="sr-only">Note</dt><dd>{payTarget.adjustmentNote}</dd></div>}
                <div className="flex justify-between border-t pt-2 font-semibold"><dt>Net pay</dt><dd><Money className="font-bold" value={payTarget.netAmount} /></dd></div>
              </dl>
              <div className="space-y-3 border-t pt-3">
                <p className="text-xs leading-5 text-muted-foreground">
                  {isDraft && 'Approval locks these lessons. '}Only mark paid if you’ve already paid the instructor.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Paid on" htmlFor="payroll-paid-on">
                    <Input id="payroll-paid-on" type="date" value={paidOn} max={todayIst()} onChange={e => setPaidOn(e.target.value)} />
                  </Field>
                  <Field label="Payment method" htmlFor="payroll-method">
                    <Select id="payroll-method" value={paymentMode} onChange={e => setPaymentMode(e.target.value)}>
                      {PAYMENT_MODES.map(mode => <option key={mode} value={mode}>{mode}</option>)}
                    </Select>
                  </Field>
                </div>
                {paidOn > todayIst() && <p role="alert" className="text-xs text-rose-700">Choose today or an earlier payment date.</p>}
                <Field label="Reference (optional)" htmlFor="payroll-reference">
                  <Input id="payroll-reference" value={paymentRef} maxLength={120} onChange={e => setPaymentRef(e.target.value)} placeholder="NEFT, UTR or cheque number" />
                </Field>
              </div>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                <Button type="button" variant="ghost" className="sm:mr-auto" onClick={() => setPayTarget(null)}>
                  Cancel
                </Button>
                {isDraft && (
                  <Button type="button" variant="secondary" loading={savePayroll.isPending && !savePayroll.variables}
                    onClick={() => savePayroll.mutate(false)}>
                    Approve only
                  </Button>
                )}
                <Button type="button" variant="success" loading={savePayroll.isPending && savePayroll.variables}
                  disabled={!paidOn || paidOn > todayIst()} onClick={() => savePayroll.mutate(true)}>
                  {isDraft ? 'Approve & mark paid' : 'Record payment'}
                </Button>
              </div>
            </fieldset>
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
