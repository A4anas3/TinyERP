import { Baby } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DateTime } from '@/components/erp/DateTime';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { StatusPipeline } from '@/components/erp/StatusPipeline';
import { ChildSelectorBar, useSelectedChild } from '../useSelectedChild';

const LICENCE_STAGES = [
  { key: 'DOCS_PENDING', label: 'Docs Pending' },
  { key: 'DOCS_COLLECTED', label: 'Docs Collected' },
  { key: 'LL_APPLIED', label: 'LL Applied' },
  { key: 'LL_TEST_BOOKED', label: 'LL Test Booked' },
  { key: 'LL_ISSUED', label: 'LL Issued' },
  { key: 'DL_TEST_BOOKED', label: 'DL Test Booked' },
  { key: 'PASSED', label: 'Passed', tone: 'success' as const },
  { key: 'DL_ISSUED', label: 'DL Issued', tone: 'success' as const },
];

export function ParentLicencePage() {
  const { childrenQuery, children, selectedChild, selectChild } = useSelectedChild();

  if (childrenQuery.isLoading) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="Licence Summary" />
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (childrenQuery.isError) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="Licence Summary" />
        <ErrorState error={childrenQuery.error} onRetry={() => void childrenQuery.refetch()} />
      </div>
    );
  }

  if (children.length === 0 || !selectedChild) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="Licence Summary" />
        <EmptyState
          title="No linked child with consent"
          icon={<Baby className="h-5 w-5" aria-hidden="true" />}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="Licence Summary"
        subtitle="Read-only learner's licence status and upcoming RTO test date."
      />

      <ChildSelectorBar
        childrenList={children}
        selectedChild={selectedChild}
        onSelect={selectChild}
      />

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">{selectedChild.fullName}</CardTitle>
            <CardDescription>{selectedChild.currentCourseName ?? 'Enrolled learner'}</CardDescription>
          </div>
          <Badge tone={selectedChild.licenceStage === 'PASSED' || selectedChild.licenceStage === 'DL_ISSUED' ? 'success' : 'primary'}>
            {selectedChild.licenceStage
              ? selectedChild.licenceStage.replace(/_/g, ' ')
              : 'Not Started'}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4 text-xs sm:text-sm">
          {selectedChild.licenceStage && (
            <StatusPipeline
              stages={LICENCE_STAGES}
              currentStage={selectedChild.licenceStage}
            />
          )}

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <dt className="text-slate-600">LL Expiry Date</dt>
              <dd><DateTime value={selectedChild.llExpiresOn} mode="dateOnly" /></dd>
            </div>
            <div>
              <dt className="text-slate-600">Next RTO Test</dt>
              <dd>
                {selectedChild.nextTestAt ? (
                  <>
                    {selectedChild.nextTestType ?? 'Test'} ·{' '}
                    <DateTime value={selectedChild.nextTestAt} mode="datetime" showTz />
                  </>
                ) : (
                  'Not booked yet'
                )}
              </dd>
            </div>
            <div>
              <dt className="text-slate-600">Mock Test Readiness</dt>
              <dd>
                {selectedChild.mockReady ? (
                  <Badge tone="success">
                    Mock Ready ({selectedChild.mockLastScore ?? '—'}%)
                  </Badge>
                ) : (
                  <Badge tone="warning">
                    Not Ready ({selectedChild.mockLastScore ?? '—'}%)
                  </Badge>
                )}
              </dd>
            </div>
          </dl>

          <p className="rounded-md bg-slate-50 p-2.5 text-xs text-slate-600">
            For privacy, identity document scans and internal school notes are not shown in the
            parent portal.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
