import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Building2,
  CheckCircle2,
  Receipt,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Chart } from '@/components/erp/Chart';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { KpiCard } from '@/components/erp/KpiCard';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { Money } from '@/components/erp/Money';
import { ErrorState, LoadingSkeleton, StaleBanner } from '@/components/erp/States';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { addDaysDateOnly, formatDateOnly, formatIstDateTime, todayIst } from '@/lib/datetime';
import { formatInr, toDecimal } from '@/lib/money';
import { queryKeys } from '@/lib/queryKeys';
import { ownerApi } from '../api';
import { OwnerGuard } from '../components/OwnerGuard';
import { OwnerSubNav } from '../components/OwnerSubNav';
import { getMonthStart } from '../config/reportsConfig';
import { useDebounce } from '../hooks/useDebounce';
import type { DueResponse, PeriodMetrics } from '../types';

type PeriodPreset = 'today' | 'week' | 'month' | 'custom';

function calcRange(preset: PeriodPreset, customFrom: string, customTo: string): { from: string; to: string } {
  const today = todayIst();
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'week') return { from: addDaysDateOnly(today, -6), to: today };
  if (preset === 'month') return { from: getMonthStart(today), to: today };
  return { from: customFrom, to: customTo };
}

function DashboardContent() {
  const navigate = useNavigate();
  const today = todayIst();
  const [preset, setPreset] = useState<PeriodPreset>('month');
  const [customFrom, setCustomFrom] = useState(getMonthStart(today));
  const [customTo, setCustomTo] = useState(today);

  const rawRange = useMemo(
    () => calcRange(preset, customFrom, customTo),
    [preset, customFrom, customTo],
  );
  const debouncedFrom = useDebounce(rawRange.from, 300);
  const debouncedTo = useDebounce(rawRange.to, 300);
  const rangeInvalid = Boolean(debouncedFrom && debouncedTo && debouncedFrom > debouncedTo);

  const { data, isLoading, isFetching, isError, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: queryKeys.owner.dashboard(debouncedFrom, debouncedTo),
    queryFn: ({ signal }) => ownerApi.getDashboard(debouncedFrom, debouncedTo, signal),
    enabled: Boolean(debouncedFrom && debouncedTo && !rangeInvalid),
    placeholderData: (prev) => prev,
  });

  const duesColumns: DataTableColumn<DueResponse>[] = [
    {
      key: 'learner',
      header: 'Learner',
      render: (row) => (
        <div>
          <p className="font-semibold text-black">{row.learnerName}</p>
          <p className="text-xs text-slate-600">{row.learnerPhone ?? '—'}</p>
        </div>
      ),
    },
    {
      key: 'course',
      header: 'Course',
      render: (row) => row.courseName ?? '—',
    },
    {
      key: 'totalDue',
      header: 'Total Due',
      align: 'right',
      render: (row) => <Money value={row.totalDue} className="font-semibold" />,
    },
    {
      key: 'overdueAmount',
      header: 'Overdue',
      align: 'right',
      render: (row) => (
        <Money
          value={row.overdueAmount}
          className={toDecimal(row.overdueAmount).gt(0) ? 'font-semibold text-rose-700' : undefined}
        />
      ),
    },
    {
      key: 'nextDueOn',
      header: 'Next Due',
      render: (row) => formatDateOnly(row.nextDueOn),
    },
    {
      key: 'settlement',
      header: 'Status',
      render: (row) =>
        row.needsSettlement ? (
          <Badge tone="warning">Needs Settlement</Badge>
        ) : toDecimal(row.overdueAmount).gt(0) ? (
          <Badge tone="danger">Overdue</Badge>
        ) : (
          <Badge tone="info">Pending</Badge>
        ),
    },
  ];

  const metrics: PeriodMetrics | undefined = data?.selectedPeriod;

  const paymentMixData = metrics
    ? [
        {
          key: 'cash',
          label: 'Cash',
          value: toDecimal(metrics.receivedCash).toNumber(),
          displayValue: formatInr(metrics.receivedCash),
          color: '#059669',
          onClick: () => navigate('/owner/finance?tab=payments&mode=CASH'),
        },
        {
          key: 'upi',
          label: 'UPI',
          value: toDecimal(metrics.receivedUpi).toNumber(),
          displayValue: formatInr(metrics.receivedUpi),
          color: '#4f46e5',
          onClick: () => navigate('/owner/finance?tab=payments&mode=UPI'),
        },
        {
          key: 'card',
          label: 'Card',
          value: toDecimal(metrics.receivedCard).toNumber(),
          displayValue: formatInr(metrics.receivedCard),
          color: '#0284c7',
          onClick: () => navigate('/owner/finance?tab=payments&mode=CARD'),
        },
      ].filter((d) => d.value > 0)
    : [];

  return (
    <div className="space-y-4">
      <OwnerSubNav />

      <ModuleHeader
        title="Owner Dashboard"
        subtitle={
          data
            ? `Period: ${formatDateOnly(data.from)} to ${formatDateOnly(data.to)} (IST)`
            : 'Track billed income, cash collections, expenses, dues, fleet costs, and teaching performance.'
        }
        actions={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching || rangeInvalid}
          >
            <RefreshCw className={isFetching ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
            Refresh
          </Button>
        }
      />

      {/* Period selector */}
      <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-xs sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dashboard period presets">
          {(
            [
              ['today', 'Today'],
              ['week', 'This Week (7d)'],
              ['month', 'This Month'],
              ['custom', 'Custom Range'],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={preset === key ? 'primary' : 'secondary'}
              onClick={() => setPreset(key)}
            >
              {label}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
            From
            <Input
              type="date"
              value={preset === 'custom' ? customFrom : rawRange.from}
              onChange={(e) => {
                setPreset('custom');
                setCustomFrom(e.target.value);
              }}
              className="w-auto"
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
            To
            <Input
              type="date"
              value={preset === 'custom' ? customTo : rawRange.to}
              onChange={(e) => {
                setPreset('custom');
                setCustomTo(e.target.value);
              }}
              className="w-auto"
            />
          </label>
        </div>
      </div>

      {rangeInvalid && (
        <div
          role="alert"
          className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900"
        >
          Start date must be on or before end date.
        </div>
      )}

      {isError && data && (
        <StaleBanner
          updatedLabel={dataUpdatedAt ? formatIstDateTime(new Date(dataUpdatedAt)) : undefined}
          onRefresh={() => void refetch()}
          refreshing={isFetching}
        />
      )}

      {isLoading && !data ? (
        <LoadingSkeleton rows={8} />
      ) : isError && !data ? (
        <ErrorState error={error} title="Could not load owner dashboard" onRetry={() => void refetch()} />
      ) : data && metrics ? (
        <>
          {/* Billed ("earned") vs Cash Received ("cash in") */}
          <section aria-label="Billed income vs cash received" className="space-y-2">
            <h2 className="text-xs font-bold tracking-wide text-slate-700 uppercase">
              Billed Income (Earned — Excludes Government Fees)
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                label="Billed Net"
                value={<Money value={metrics.billedNet} />}
                sublabel={`${metrics.enrolments} enrolments · excl. GST`}
                icon={<Receipt className="h-4 w-4" />}
                tone="primary"
                to="/owner/finance?tab=invoices"
              />
              <KpiCard
                label="GST Billed"
                value={<Money value={metrics.gstBilled} />}
                sublabel="CGST + SGST"
                icon={<Building2 className="h-4 w-4" />}
                to="/owner/reports?type=GST"
              />
              <KpiCard
                label="Government Fees"
                value={<Money value={metrics.governmentFeesBilled} />}
                sublabel="Non-GST pass-through"
                icon={<Building2 className="h-4 w-4" />}
              />
              <KpiCard
                label="Expenses"
                value={<Money value={metrics.expenses} />}
                sublabel="Incl. fuel, service, salary"
                icon={<ArrowUpRight className="h-4 w-4" />}
                tone="warning"
                to="/owner/finance?tab=expenses"
              />
            </div>
          </section>

          <section aria-label="Cash collections and balances" className="space-y-2">
            <h2 className="text-xs font-bold tracking-wide text-slate-700 uppercase">
              Cash Received & Outstanding Balances
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <KpiCard
                label="Receipts Collected"
                value={<Money value={metrics.receivedTotal} />}
                sublabel="Cash + Card + UPI"
                icon={<ArrowDownLeft className="h-4 w-4" />}
                tone="success"
                to="/owner/finance?tab=payments"
              />
              <KpiCard
                label="Refunds"
                value={<Money value={metrics.refunds} />}
                sublabel="Reversed receipts"
                tone={toDecimal(metrics.refunds).gt(0) ? 'danger' : 'default'}
                to="/owner/finance?tab=payments&entryType=REFUND"
              />
              <KpiCard
                label="Net Received"
                value={<Money value={metrics.netReceived} />}
                sublabel="Receipts − Refunds"
                icon={<Banknote className="h-4 w-4" />}
                tone="success"
              />
              <KpiCard
                label="Total Due"
                value={<Money value={data.totalDue} />}
                sublabel="Across active learner accounts"
                tone={toDecimal(data.totalDue).gt(0) ? 'warning' : 'default'}
                to="/owner/finance?tab=dues"
              />
              <KpiCard
                label="Overdue Amount"
                value={<Money value={data.overdueAmount} />}
                sublabel="Past instalment due date"
                icon={<AlertTriangle className="h-4 w-4" />}
                tone={toDecimal(data.overdueAmount).gt(0) ? 'danger' : 'default'}
                to="/owner/finance?tab=dues"
              />
            </div>
          </section>

          {/* Conversion & Operations */}
          <section aria-label="Operational metrics" className="space-y-2">
            <h2 className="text-xs font-bold tracking-wide text-slate-700 uppercase">
              Operations & Performance
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                label="Enquiry Conversion"
                value={
                  data.conversionRatePercent !== null
                    ? `${toDecimal(data.conversionRatePercent).toFixed(1)}%`
                    : '—'
                }
                sublabel={`${metrics.enquiriesConverted} / ${metrics.enquiries} converted`}
                icon={<TrendingUp className="h-4 w-4" />}
                tone="primary"
              />
              <KpiCard
                label="First-Try Pass Rate"
                value={
                  data.firstTryPassRatePercent !== null
                    ? `${toDecimal(data.firstTryPassRatePercent).toFixed(1)}%`
                    : '—'
                }
                sublabel={`${metrics.firstTestsPassed} / ${metrics.firstTestsTaken} passed`}
                icon={<CheckCircle2 className="h-4 w-4" />}
                tone="success"
              />
              <KpiCard
                label="Lessons Completed"
                value={metrics.lessonsCompleted.toLocaleString('en-IN')}
                sublabel={`${metrics.lessonsLateCancelled} late cancel · ${metrics.lessonsNoShow} no-show`}
              />
              <KpiCard
                label="Vehicle Breakdowns"
                value={metrics.breakdowns.toLocaleString('en-IN')}
                sublabel="Reported in selected period"
                tone={metrics.breakdowns > 0 ? 'warning' : 'default'}
                to="/owner/fleet"
              />
            </div>
          </section>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Chart
              title="Income by Course (Billed Net)"
              subtitle="Click a course to open reports"
              valueHeader="Billed Net"
              data={data.incomeByCourse.map((row) => ({
                key: row.courseCode,
                label: `${row.courseName} (${row.enrolments})`,
                value: toDecimal(row.billedNet).toNumber(),
                displayValue: formatInr(row.billedNet),
                onClick: () => navigate('/owner/reports?type=INCOME_BY_COURSE'),
              }))}
            />
            <Chart
              title="Payment Mix (Cash Received)"
              subtitle="Selected period collections by payment mode"
              variant="donut"
              valueHeader="Received"
              data={paymentMixData}
            />
            <Chart
              title="Income by Type (Billed Net)"
              valueHeader="Billed Net"
              data={data.incomeByType.map((row) => ({
                key: row.incomeType,
                label: row.incomeType.replaceAll('_', ' '),
                value: toDecimal(row.billedNet).toNumber(),
                displayValue: formatInr(row.billedNet),
                onClick: () => navigate('/owner/reports?type=INCOME_BY_TYPE'),
              }))}
            />
            <Chart
              title="Vehicle Running Cost"
              subtitle="Click a bar to inspect fleet costs"
              valueHeader="Total Cost"
              data={data.costByVehicle.map((row) => ({
                key: row.vehicleCode,
                label: row.vehicleCode,
                value: toDecimal(row.totalCost).toNumber(),
                displayValue: formatInr(row.totalCost),
                color: '#d97706',
                onClick: () => navigate('/owner/fleet'),
              }))}
            />
          </div>

          <Chart
            title="Instructor Teaching Hours"
            subtitle="Hours taught and accrued teaching payout in selected period"
            valueHeader="Amount"
            data={data.instructorHours.map((row) => ({
              key: row.instructorId,
              label: `${row.instructorName} (${toDecimal(row.totalHours).toFixed(1)} hrs · ${row.lessonsCount} lessons)`,
              value: toDecimal(row.totalAmount).toNumber(),
              displayValue: formatInr(row.totalAmount),
              color: '#0d9488',
              onClick: () => navigate('/owner/payroll'),
            }))}
          />

          {/* Quick snapshot table comparing Today / Week / Month / Selected */}
          <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="mb-3 text-sm font-bold text-black">Period Comparison</h2>
            <div className="erp-scroll overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="px-3 py-2 font-semibold text-black">Metric</th>
                    <th className="px-3 py-2 text-right font-semibold text-black">Today</th>
                    <th className="px-3 py-2 text-right font-semibold text-black">This Week</th>
                    <th className="px-3 py-2 text-right font-semibold text-black">This Month</th>
                    <th className="px-3 py-2 text-right font-semibold text-indigo-800">Selected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-3 py-2 font-medium">Billed Net (Excl. GST)</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatInr(data.today.billedNet)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatInr(data.thisWeek.billedNet)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatInr(data.thisMonth.billedNet)}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-indigo-900">
                      {formatInr(metrics.billedNet)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-medium">Net Cash Received</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatInr(data.today.netReceived)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatInr(data.thisWeek.netReceived)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatInr(data.thisMonth.netReceived)}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-emerald-800">
                      {formatInr(metrics.netReceived)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-medium">Expenses</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatInr(data.today.expenses)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatInr(data.thisWeek.expenses)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatInr(data.thisMonth.expenses)}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-amber-900">
                      {formatInr(metrics.expenses)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-medium">Enrolments / Enquiries</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {data.today.enrolments} / {data.today.enquiries}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {data.thisWeek.enrolments} / {data.thisWeek.enquiries}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {data.thisMonth.enrolments} / {data.thisMonth.enquiries}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">
                      {metrics.enrolments} / {metrics.enquiries}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Top Dues */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-black">Top Outstanding Dues</h2>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => navigate('/owner/finance?tab=dues')}
              >
                View all dues
              </Button>
            </div>
            <DataTable
              columns={duesColumns}
              data={data.topDues}
              rowKey={(r) => r.learnerId}
              emptyTitle="No outstanding dues"
              emptyDescription="All learner accounts are settled."
              onRowClick={() => navigate('/owner/finance?tab=dues')}
            />
          </section>
        </>
      ) : null}
    </div>
  );
}

export function OwnerDashboardPage() {
  return (
    <OwnerGuard>
      <DashboardContent />
    </OwnerGuard>
  );
}
