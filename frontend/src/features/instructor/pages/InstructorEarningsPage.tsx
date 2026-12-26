import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Clock, Wallet } from 'lucide-react';
import { formatInr } from '@/lib/money';
import { queryKeys } from '@/lib/queryKeys';
import { todayIst } from '@/lib/datetime';
import { Badge } from '@/components/ui/badge';
import { Field, Input } from '@/components/ui/field';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { DateTime } from '@/components/erp/DateTime';
import { KpiCard } from '@/components/erp/KpiCard';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { Money } from '@/components/erp/Money';
import { ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { instructorApi } from '../api';
import type { TeachingEntryResponse } from '../types';

export function InstructorEarningsPage() {
  const [month, setMonth] = useState(todayIst().slice(0, 7));

  const earningsQuery = useQuery({
    queryKey: queryKeys.me.earnings(month),
    queryFn: ({ signal }) => instructorApi.getMyEarnings(month, signal),
  });

  const data = earningsQuery.data;

  const columns: DataTableColumn<TeachingEntryResponse>[] = [
    {
      key: 'lessonNo',
      header: 'Lesson',
      render: (r) => <span className="font-mono text-xs font-semibold text-black">{r.lessonNo}</span>,
    },
    {
      key: 'taughtOn',
      header: 'Date',
      render: (r) => <DateTime value={r.taughtOn} mode="dateOnly" />,
    },
    {
      key: 'minutes',
      header: 'Minutes',
      align: 'right',
      render: (r) => `${r.minutes} min`,
    },
    {
      key: 'amount',
      header: 'Earned',
      align: 'right',
      render: (r) => <Money value={r.amount} />,
    },
    {
      key: 'paid',
      header: 'Status',
      render: (r) => <Badge tone={r.paid ? 'success' : 'warning'}>{r.paid ? 'Paid' : 'Unpaid'}</Badge>,
    },
  ];

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="My Earnings"
        subtitle="Your personal teaching hours and monthly payroll summary."
        actions={
          <Field label="Month" htmlFor="earn-month">
            <Input
              id="earn-month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-40"
            />
          </Field>
        }
      />

      {earningsQuery.isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : earningsQuery.isError ? (
        <ErrorState error={earningsQuery.error} onRetry={() => void earningsQuery.refetch()} />
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard
              label="Lessons Taught"
              value={data.lessonsCount}
              sublabel={`${data.totalMinutes} min total`}
              icon={<Clock className="h-4 w-4" aria-hidden="true" />}
              tone="primary"
            />
            <KpiCard
              label="Total Hours"
              value={String(data.totalHours)}
              sublabel={data.instructorName}
            />
            <KpiCard
              label="Gross Pay"
              value={formatInr(data.grossAmount)}
              sublabel={`+${formatInr(data.additionAmount)} / −${formatInr(data.deductionAmount)}`}
            />
            <KpiCard
              label="Net Earnings"
              value={formatInr(data.netAmount)}
              sublabel={
                data.paidOn
                  ? `Paid on ${data.paidOn}`
                  : data.payrollStatus
                    ? `Status: ${data.payrollStatus}`
                    : 'Not yet generated'
              }
              icon={<Wallet className="h-4 w-4" aria-hidden="true" />}
              tone={data.payrollStatus === 'PAID' ? 'success' : 'warning'}
            />
          </div>

          <DataTable
            columns={columns}
            data={data.entries ?? []}
            rowKey={(r) => r.id}
            emptyTitle="No teaching entries for this month"
            emptyDescription="Completed driving lessons will appear here automatically."
          />
        </>
      ) : null}
    </div>
  );
}
