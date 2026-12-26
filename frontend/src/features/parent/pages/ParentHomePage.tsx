import { Baby, CalendarClock, ClipboardCheck, IdCard, Receipt } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatInr } from '@/lib/money';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DateTime } from '@/components/erp/DateTime';
import { KpiCard } from '@/components/erp/KpiCard';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { Money } from '@/components/erp/Money';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { ChildSelectorBar, useSelectedChild } from '../useSelectedChild';

export function ParentHomePage() {
  const { childrenQuery, children, selectedChild, selectChild, revokedUrlChild } =
    useSelectedChild();

  if (childrenQuery.isLoading) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="My Children" />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (childrenQuery.isError) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="My Children" />
        <ErrorState error={childrenQuery.error} onRetry={() => void childrenQuery.refetch()} />
      </div>
    );
  }

  if (children.length === 0) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="My Children" subtitle="Read-only parent portal" />
        <EmptyState
          title="No linked child with active consent"
          description="Ask the learner or FirstGear Driving School office to link your email address with parent viewing permission."
          icon={<Baby className="h-5 w-5" aria-hidden="true" />}
        />
      </div>
    );
  }

  const query = selectedChild
    ? `?learnerId=${encodeURIComponent(selectedChild.learnerId)}`
    : '';

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="My Children"
        count={children.length}
        subtitle="Track your child's driving lessons, skill progress, licence dates, and fee receipts."
      />

      {revokedUrlChild && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
          The requested child record is unavailable or consent has been removed. Showing your
          linked child instead.
        </div>
      )}

      <ChildSelectorBar
        childrenList={children}
        selectedChild={selectedChild}
        onSelect={selectChild}
      />

      {selectedChild && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard
              label="Lessons Left"
              value={selectedChild.lessonsRemaining}
              sublabel={`${selectedChild.lessonsUsed} of ${selectedChild.lessonsTotal} used`}
              icon={<CalendarClock className="h-4 w-4" aria-hidden="true" />}
              to={`/parent/lessons${query}`}
              tone="primary"
            />
            <KpiCard
              label="Mock Readiness"
              value={selectedChild.mockReady ? 'Ready' : 'In Progress'}
              sublabel={
                selectedChild.mockLastScore !== null
                  ? `Last score: ${selectedChild.mockLastScore}%`
                  : 'No mocks yet'
              }
              icon={<ClipboardCheck className="h-4 w-4" aria-hidden="true" />}
              to={`/parent/progress${query}`}
              tone={selectedChild.mockReady ? 'success' : 'warning'}
            />
            <KpiCard
              label="Licence Stage"
              value={
                selectedChild.licenceStage
                  ? selectedChild.licenceStage.replace(/_/g, ' ')
                  : 'Pending'
              }
              sublabel={
                selectedChild.nextTestAt ? 'Next test scheduled' : 'View licence timeline'
              }
              icon={<IdCard className="h-4 w-4" aria-hidden="true" />}
              to={`/parent/licence${query}`}
            />
            <KpiCard
              label="Fee Due"
              value={formatInr(selectedChild.feeDue)}
              sublabel="View receipts & invoices"
              icon={<Receipt className="h-4 w-4" aria-hidden="true" />}
              to={`/parent/account${query}`}
              tone={Number(selectedChild.feeDue) > 0 ? 'danger' : 'success'}
            />
          </div>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">{selectedChild.fullName}</CardTitle>
                <CardDescription>
                  {selectedChild.learnerNo} · {selectedChild.currentCourseName ?? 'No active course'}
                </CardDescription>
              </div>
              <Badge tone="primary">{selectedChild.status}</Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-xs sm:text-sm">
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <dt className="text-slate-600">Learner&apos;s Licence Expiry</dt>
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
                      'Not scheduled'
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-600">Pending Balance</dt>
                  <dd><Money value={selectedChild.feeDue} className="font-bold" /></dd>
                </div>
              </dl>

              <div className="flex flex-wrap gap-2 pt-2">
                <Button asChild variant="primary" size="sm">
                  <Link to={`/parent/lessons${query}`}>View Lessons</Link>
                </Button>
                <Button asChild variant="secondary" size="sm">
                  <Link to={`/parent/progress${query}`}>View Progress</Link>
                </Button>
                <Button asChild variant="secondary" size="sm">
                  <Link to={`/parent/account${query}`}>Account &amp; Receipts</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
