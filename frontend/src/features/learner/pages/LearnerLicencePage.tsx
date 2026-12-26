import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, IdCard } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { DateTime } from '@/components/erp/DateTime';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { StatusPipeline } from '@/components/erp/StatusPipeline';
import { learnerApi } from '../api';
import { LICENCE_PIPELINE_STAGES } from '../hooks';
import type { MyRtoTestResponse } from '../types';

export function LearnerLicencePage() {
  const [renderedAtMs] = useState(() => Date.now());
  const learnerQuery = useQuery({
    queryKey: queryKeys.me.learner(),
    queryFn: ({ signal }) => learnerApi.getMyLearner(signal),
  });

  if (learnerQuery.isLoading) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="My Licence & RTO Tests" />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (learnerQuery.isError) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="My Licence & RTO Tests" />
        <ErrorState error={learnerQuery.error} onRetry={() => void learnerQuery.refetch()} />
      </div>
    );
  }

  const cases = learnerQuery.data?.licenceCases ?? [];
  const tests = learnerQuery.data?.rtoTests ?? [];

  const testColumns: DataTableColumn<MyRtoTestResponse>[] = [
    {
      key: 'type',
      header: 'Test',
      render: (row) => (
        <div>
          <p className="font-semibold text-black">{row.testType.replace(/_/g, ' ')}</p>
          <p className="text-[11px] text-slate-600">Attempt #{row.attemptNo}</p>
        </div>
      ),
    },
    {
      key: 'slot',
      header: 'Slot (IST)',
      render: (row) => <DateTime value={row.slotAt} mode="datetime" showTz />,
    },
    {
      key: 'office',
      header: 'RTO Office & Ref',
      render: (row) => (
        <div>
          <p className="text-black">{row.rtoOffice ?? '—'}</p>
          <p className="font-mono text-[11px] text-slate-600">{row.bookingRef ?? ''}</p>
        </div>
      ),
    },
    {
      key: 'vehicle',
      header: 'Test Vehicle',
      render: (row) => row.vehicleCode ?? '—',
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge
          tone={
            row.status === 'PASSED'
              ? 'success'
              : row.status === 'FAILED' || row.status === 'CANCELLED'
                ? 'danger'
                : 'primary'
          }
        >
          {row.status}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="My Licence & RTO Tests"
        subtitle="Track your learner's licence, 30-day waiting period, expiry, and scheduled RTO tests."
      />

      {cases.length === 0 ? (
        <EmptyState
          title="No active licence case"
          description="If your course includes licence assistance, your RTO case will appear here once created."
          icon={<IdCard className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        cases.map((lc) => {
          const llExpiringSoon =
            lc.llExpiresOn &&
            (new Date(`${lc.llExpiresOn}T23:59:59+05:30`).getTime() - renderedAtMs) / 86_400_000 <=
              30;

          return (
            <Card key={lc.id}>
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-sm sm:text-base">
                    {lc.courseName || `${lc.vehicleType} Licence Case`}
                  </CardTitle>
                  <CardDescription>
                    Stage: {lc.stage.replace(/_/g, ' ')}
                    {lc.handledBy ? ` · Handled by ${lc.handledBy}` : ''}
                  </CardDescription>
                </div>
                <Badge tone={lc.stage === 'PASSED' || lc.stage === 'DL_ISSUED' ? 'success' : 'primary'}>
                  {lc.stage.replace(/_/g, ' ')}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <StatusPipeline stages={LICENCE_PIPELINE_STAGES} currentStage={lc.stage} />

                {llExpiringSoon && (
                  <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <span>
                      Your learner&apos;s licence expires on{' '}
                      <strong>
                        <DateTime value={lc.llExpiresOn} mode="dateOnly" />
                      </strong>
                      . Contact the office to book your driving test in time.
                    </span>
                  </div>
                )}

                {lc.missingDocuments.length > 0 && (
                  <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                    <strong>Missing documents:</strong> {lc.missingDocuments.join(', ')}
                  </div>
                )}

                <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-slate-600">LL Number</dt>
                    <dd className="font-mono font-semibold text-black">{lc.llNumber ?? '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">LL Issued</dt>
                    <dd><DateTime value={lc.llIssuedOn} mode="dateOnly" /></dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">DL Eligible From</dt>
                    <dd><DateTime value={lc.dlEligibleOn} mode="dateOnly" /></dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">LL Expires</dt>
                    <dd><DateTime value={lc.llExpiresOn} mode="dateOnly" /></dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">Mock Readiness</dt>
                    <dd>
                      {lc.mockReady ? (
                        <Badge tone="success">Ready ({lc.mockLastScore ?? '—'}%)</Badge>
                      ) : (
                        <Badge tone="warning">Not Ready ({lc.mockLastScore ?? '—'}%)</Badge>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">DL Number</dt>
                    <dd className="font-mono font-semibold text-black">{lc.dlNumber ?? '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">DL Issued</dt>
                    <dd><DateTime value={lc.dlIssuedOn} mode="dateOnly" /></dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">Test Car</dt>
                    <dd className="font-medium text-black">{lc.testVehicleCode ?? '—'}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          );
        })
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm sm:text-base">RTO Test Schedule &amp; Results</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable
            columns={testColumns}
            data={tests}
            rowKey={(r) => r.id}
            emptyTitle="No RTO tests booked yet"
            emptyDescription="Your upcoming LL and DL test dates will appear here."
          />
        </CardContent>
      </Card>
    </div>
  );
}
