import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarClock,
  Car,
  FileCheck2,
  IdCard,
  PhoneCall,
  RefreshCw,
} from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { todayIst } from '@/lib/datetime';
import {
  DateTime,
  EmptyState,
  ErrorState,
  KpiCard,
  LoadingSkeleton,
  ModuleHeader,
  StaleBanner,
} from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { staffApi } from '../api';
import { StatusBadge } from '../components/StaffShared';
import { enumLabel } from '../utils';

export function TodayPage() {
  const today = todayIst();

  const todayQuery = useQuery({
    queryKey: queryKeys.today.staff(),
    queryFn: ({ signal }) => staffApi.getToday(signal),
  });

  const callsSummaryQuery = useQuery({
    queryKey: queryKeys.calls.summary(today),
    queryFn: ({ signal }) => staffApi.getCallTaskSummary(today, signal),
  });

  const attentionQuery = useQuery({
    queryKey: queryKeys.scheduling.needsAttention(),
    queryFn: ({ signal }) => staffApi.getNeedsAttentionLessons(signal),
  });

  const unconfirmedQuery = useQuery({
    queryKey: queryKeys.scheduling.unconfirmed(today),
    queryFn: ({ signal }) => staffApi.getUnconfirmedLessons(today, signal),
  });

  const remindersQuery = useQuery({
    queryKey: queryKeys.fleet.reminders(),
    queryFn: ({ signal }) => staffApi.getFleetReminders(signal),
  });

  const isLoading = todayQuery.isLoading && !todayQuery.data;
  const isRefreshing =
    todayQuery.isFetching ||
    callsSummaryQuery.isFetching ||
    attentionQuery.isFetching ||
    unconfirmedQuery.isFetching ||
    remindersQuery.isFetching;

  const refreshAll = () => {
    void todayQuery.refetch();
    void callsSummaryQuery.refetch();
    void attentionQuery.refetch();
    void unconfirmedQuery.refetch();
    void remindersQuery.refetch();
  };

  if (isLoading) {
    return (
      <div>
        <ModuleHeader title="Today" subtitle="Daily operations queue across enquiries, calls, RTO, and fleet" />
        <LoadingSkeleton rows={8} />
      </div>
    );
  }

  if (todayQuery.isError && !todayQuery.data) {
    return (
      <div>
        <ModuleHeader title="Today" subtitle="Daily operations queue" />
        <ErrorState error={todayQuery.error} title="Could not load today's queue" onRetry={refreshAll} />
      </div>
    );
  }

  const data = todayQuery.data;
  const callCounts = callsSummaryQuery.data;
  const dueCalls = callCounts
    ? callCounts.pending + callCounts.noAnswer + callCounts.callback + callCounts.called
    : 0;
  const attentionLessons = attentionQuery.data ?? [];
  const unconfirmedLessons = unconfirmedQuery.data ?? [];
  const fleetReminders = remindersQuery.data ?? [];

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="Today"
        subtitle={`Operations queue for ${today} (IST)`}
        actions={
          <Button type="button" variant="secondary" size="sm" loading={isRefreshing} onClick={refreshAll}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      {todayQuery.isError && todayQuery.data && (
        <StaleBanner onRefresh={refreshAll} refreshing={isRefreshing} />
      )}

      {/* Primary KPI row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link to="/staff/enquiries?followUpDue=true" className="block focus-visible:outline-2 focus-visible:outline-indigo-600 rounded-lg">
          <KpiCard
            label="Follow-ups Due"
            value={data?.followUpsDue.length ?? 0}
            icon={<PhoneCall className="h-4 w-4" />}
            tone={(data?.followUpsDue.length ?? 0) > 0 ? 'warning' : 'success'}
            sublabel="Open enquiry follow-ups"
          />
        </Link>
        <Link to="/staff/calls?view=DUE" className="block focus-visible:outline-2 focus-visible:outline-indigo-600 rounded-lg">
          <KpiCard
            label="Calls Due"
            value={dueCalls}
            icon={<PhoneCall className="h-4 w-4" />}
            tone={callCounts && callCounts.overdue > 0 ? 'danger' : dueCalls > 0 ? 'primary' : 'success'}
            sublabel={callCounts ? `${callCounts.overdue} overdue` : 'Operator call list'}
          />
        </Link>
        <Link to="/staff/scheduling?tab=attention" className="block focus-visible:outline-2 focus-visible:outline-indigo-600 rounded-lg">
          <KpiCard
            label="Needs Reassignment"
            value={attentionLessons.length}
            icon={<AlertTriangle className="h-4 w-4" />}
            tone={attentionLessons.length > 0 ? 'danger' : 'success'}
            sublabel={`${unconfirmedLessons.length} unconfirmed today`}
          />
        </Link>
        <Link to="/staff/vehicles?tab=reminders" className="block focus-visible:outline-2 focus-visible:outline-indigo-600 rounded-lg">
          <KpiCard
            label="Fleet Reminders"
            value={fleetReminders.length}
            icon={<Car className="h-4 w-4" />}
            tone={fleetReminders.length > 0 ? 'warning' : 'success'}
            sublabel="Papers & service alerts"
          />
        </Link>
      </div>

      {/* Secondary KPI row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link to="/staff/licence?tab=tests" className="block rounded-lg focus-visible:outline-2 focus-visible:outline-indigo-600">
          <KpiCard
            label="Tests (7 Days)"
            value={data?.upcomingTestsIn7Days.length ?? 0}
            icon={<CalendarClock className="h-4 w-4" />}
            tone="primary"
          />
        </Link>
        <Link to="/staff/licence?tab=tests" className="block rounded-lg focus-visible:outline-2 focus-visible:outline-indigo-600">
          <KpiCard
            label="Tests Without Car"
            value={data?.testsWithoutCar.length ?? 0}
            icon={<Car className="h-4 w-4" />}
            tone={(data?.testsWithoutCar.length ?? 0) > 0 ? 'danger' : 'success'}
          />
        </Link>
        <Link to="/staff/licence?expiringInDays=30" className="block rounded-lg focus-visible:outline-2 focus-visible:outline-indigo-600">
          <KpiCard
            label="Licences Expiring (30d)"
            value={data?.licencesExpiringIn30Days.length ?? 0}
            icon={<IdCard className="h-4 w-4" />}
            tone={(data?.licencesExpiringIn30Days.length ?? 0) > 0 ? 'warning' : 'success'}
          />
        </Link>
        <Link to="/staff/learners" className="block rounded-lg focus-visible:outline-2 focus-visible:outline-indigo-600">
          <KpiCard
            label="Docs to Verify"
            value={data?.documentsToVerifyCount ?? 0}
            icon={<FileCheck2 className="h-4 w-4" />}
            tone={(data?.documentsToVerifyCount ?? 0) > 0 ? 'warning' : 'success'}
          />
        </Link>
      </div>

      {/* Queues grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Follow-ups due */}
        <Card>
          <CardHeader>
            <CardTitle>Enquiry Follow-ups Due</CardTitle>
            <Link to="/staff/enquiries?followUpDue=true" className="text-xs font-semibold text-indigo-700 hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {!data?.followUpsDue.length ? (
              <div className="p-4">
                <EmptyState title="All caught up" description="No follow-ups due right now." />
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.followUpsDue.slice(0, 6).map((enq) => (
                  <li key={enq.id}>
                    <Link
                      to={`/staff/enquiries/${enq.id}`}
                      className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-indigo-50/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-black">
                          {enq.fullName}{' '}
                          <span className="font-normal text-slate-600">({enq.enquiryNo})</span>
                        </p>
                        <p className="text-slate-700">
                          {enq.phone} · {enq.courseName || enq.vehicleType}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <StatusBadge status={enq.status} />
                        {enq.nextFollowUpAt && (
                          <div className="mt-0.5">
                            <DateTime value={enq.nextFollowUpAt} mode="datetime" highlightOverdue />
                          </div>
                        )}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Lessons needing reassignment */}
        <Card>
          <CardHeader>
            <CardTitle>Lessons Needing Attention</CardTitle>
            <Link to="/staff/scheduling?tab=attention" className="text-xs font-semibold text-indigo-700 hover:underline">
              Open queue
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {attentionQuery.isError ? (
              <div className="p-4">
                <ErrorState error={attentionQuery.error} onRetry={() => void attentionQuery.refetch()} />
              </div>
            ) : attentionLessons.length === 0 ? (
              <div className="p-4">
                <EmptyState title="No reassignment alerts" description="All scheduled lessons have an instructor and vehicle." />
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {attentionLessons.slice(0, 6).map((lesson) => (
                  <li key={lesson.id}>
                    <Link
                      to="/staff/scheduling?tab=attention"
                      className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-indigo-50/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-black">
                          {lesson.lessonNo} · {lesson.learnerName || lesson.kind}
                        </p>
                        <p className="text-rose-800">{lesson.attentionReason || 'Needs reassignment'}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <DateTime value={lesson.fromAt} mode="datetime" />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Upcoming tests & tests without car */}
        <Card>
          <CardHeader>
            <CardTitle>Upcoming RTO Tests (7 Days)</CardTitle>
            <Link to="/staff/licence?tab=tests" className="text-xs font-semibold text-indigo-700 hover:underline">
              View tests
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {!data?.upcomingTestsIn7Days.length ? (
              <div className="p-4">
                <EmptyState title="No upcoming tests" description="No RTO tests booked in the next 7 days." />
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.upcomingTestsIn7Days.slice(0, 6).map((test) => (
                  <li key={test.id}>
                    <Link
                      to={`/staff/licence/${test.licenceCaseId}`}
                      className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-indigo-50/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-black">
                          {test.learnerName} · {enumLabel(test.testType)}
                        </p>
                        <p className="text-slate-700">
                          {test.rtoOffice || 'RTO'} · Car: {test.vehicleCode || 'None assigned'}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <DateTime value={test.slotAt} mode="datetime" />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Documents to verify */}
        <Card>
          <CardHeader>
            <CardTitle>Documents Awaiting Verification</CardTitle>
            <span className="text-xs font-semibold text-slate-700">
              {data?.documentsToVerifyCount ?? 0} pending
            </span>
          </CardHeader>
          <CardContent className="p-0">
            {!data?.documentsToVerify.length ? (
              <div className="p-4">
                <EmptyState title="No pending documents" description="Every uploaded learner document is reviewed." />
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.documentsToVerify.slice(0, 6).map((doc) => (
                  <li key={doc.id}>
                    <Link
                      to={`/staff/learners/${doc.learnerId}?tab=documents`}
                      className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-indigo-50/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-black">
                          {doc.learnerName || 'Learner'} · {enumLabel(doc.docType)}
                        </p>
                        <p className="truncate text-slate-700">{doc.fileName}</p>
                      </div>
                      <StatusBadge status={doc.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Expiring licences */}
        <Card>
          <CardHeader>
            <CardTitle>Licences Expiring in 30 Days</CardTitle>
            <Link to="/staff/licence?expiringInDays=30" className="text-xs font-semibold text-indigo-700 hover:underline">
              View cases
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {!data?.licencesExpiringIn30Days.length ? (
              <div className="p-4">
                <EmptyState title="No expiring licences" description="No learner licences expire within 30 days." />
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.licencesExpiringIn30Days.slice(0, 6).map((lc) => (
                  <li key={lc.id}>
                    <Link
                      to={`/staff/licence/${lc.id}`}
                      className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-indigo-50/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-black">
                          {lc.learnerName} ({enumLabel(lc.vehicleType)})
                        </p>
                        <p className="text-slate-700">LL: {lc.llNumber || 'Pending'}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <DateTime value={lc.llExpiresOn} mode="dateOnly" />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Fleet reminders */}
        <Card>
          <CardHeader>
            <CardTitle>Fleet Reminders</CardTitle>
            <Link to="/staff/vehicles?tab=reminders" className="text-xs font-semibold text-indigo-700 hover:underline">
              Open fleet
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {remindersQuery.isError ? (
              <div className="p-4">
                <ErrorState error={remindersQuery.error} onRetry={() => void remindersQuery.refetch()} />
              </div>
            ) : fleetReminders.length === 0 ? (
              <div className="p-4">
                <EmptyState title="Fleet compliant" description="No expiring vehicle papers or overdue services." />
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {fleetReminders.slice(0, 6).map((rem, idx) => (
                  <li key={`${rem.vehicleId}-${rem.category}-${idx}`}>
                    <Link
                      to={`/staff/vehicles/${rem.vehicleId}`}
                      className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-indigo-50/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-black">
                          {rem.vehicleCode} · {enumLabel(rem.category)}
                        </p>
                        <p className="truncate text-slate-700">{rem.message}</p>
                      </div>
                      <StatusBadge status={rem.severity === 'CRITICAL' || rem.severity === 'EXPIRED' ? 'EXPIRED' : 'PENDING'} label={rem.severity} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
