import { summarizePackages } from '../summarizePackages';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  GraduationCap,
  IdCard,
  Receipt,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { queryKeys } from '@/lib/queryKeys';
import { formatInr } from '@/lib/money';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DateTime } from '@/components/erp/DateTime';
import { KpiCard } from '@/components/erp/KpiCard';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { Money } from '@/components/erp/Money';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { learnerApi } from '../api';
import { lessonStatusTone } from '../hooks';

export function LearnerHomePage() {
  const learnerQuery = useQuery({
    queryKey: queryKeys.me.learner(),
    queryFn: ({ signal }) => learnerApi.getMyLearner(signal),
  });

  const packagesQuery = useQuery({
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    queryKey: queryKeys.me.packages(),
    queryFn: ({ signal }) => learnerApi.getMyPackages(signal),
  });

  const lessonsQuery = useQuery({
    queryKey: queryKeys.me.lessons(0),
    queryFn: ({ signal }) =>
      learnerApi.getMyLessons({ page: 0, size: 5, sort: 'fromAt,asc' }, signal),
  });

  const accountQuery = useQuery({
    queryKey: queryKeys.me.account(),
    queryFn: ({ signal }) => learnerApi.getMyAccount(signal),
  });

  const { activePackages, totals } = summarizePackages(packagesQuery.data);
  const primaryVehicle = activePackages[0]?.vehicleType;
  const progressQuery = useQuery({
    queryKey: queryKeys.me.progress(primaryVehicle),
    queryFn: ({ signal }) => learnerApi.getMyProgress(primaryVehicle, signal),
    enabled: Boolean(primaryVehicle),
  });

  if (learnerQuery.isLoading) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="My Learning Home" />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (learnerQuery.isError) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="My Learning Home" />
        <ErrorState
          error={learnerQuery.error}
          title="Could not load your learner profile"
          onRetry={() => void learnerQuery.refetch()}
        />
      </div>
    );
  }

  const learner = learnerQuery.data;
  const upcomingLessons = (lessonsQuery.data?.items ?? []).filter(
    (l) => l.status === 'BOOKED' || l.status === 'IN_PROGRESS' || l.status === 'NEEDS_REASSIGNMENT',
  );
  const nextLesson = upcomingLessons[0] ?? null;
  const feeDue = accountQuery.data?.totalDue ?? learner?.feeDue ?? 0;

  return (
    <div className="space-y-4">
      <ModuleHeader
        title={`Welcome, ${learner?.fullName ?? 'Learner'}`}
        subtitle={
          learner?.currentCourseName
            ? `${learner.learnerNo} · ${learner.currentCourseName}`
            : learner?.learnerNo
        }
        actions={
          <Button asChild variant="primary" size="sm">
            <Link to="/learner/lessons?tab=book">Book a Lesson</Link>
          </Button>
        }
      />

      {/* Document / review alerts */}
      {learner && !learner.documentsComplete && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            Some required documents are still pending upload or verification.
          </span>
          <Button asChild variant="secondary" size="sm">
            <Link to="/learner/profile">Upload Documents</Link>
          </Button>
        </div>
      )}

      {/* Next lesson hero */}
      <Card className="border-indigo-200 bg-indigo-50/30">
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-sm sm:text-base">Next Lesson</CardTitle>
            <CardDescription>
              {nextLesson ? nextLesson.courseName || nextLesson.vehicleType : 'Your upcoming slot'}
            </CardDescription>
          </div>
          {nextLesson && (
            <Badge tone={lessonStatusTone(nextLesson.status)}>{nextLesson.status}</Badge>
          )}
        </CardHeader>
        <CardContent>
          {lessonsQuery.isLoading ? (
            <LoadingSkeleton rows={2} />
          ) : nextLesson ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1 text-xs sm:text-sm">
                <p className="text-base font-bold text-black">
                  <DateTime value={nextLesson.fromAt} mode="datetime" showTz />
                </p>
                <p className="text-slate-700">
                  Instructor: <strong className="text-black">{nextLesson.instructorName ?? 'TBA'}</strong>
                  {nextLesson.vehicleCode ? ` · Vehicle ${nextLesson.vehicleCode}` : ''}
                </p>
                {nextLesson.pickupRequired && nextLesson.pickupAddress && (
                  <p className="text-slate-700">
                    Pick-up: {nextLesson.pickupAddress}
                    {nextLesson.pickupAt ? (
                      <>
                        {' '}at <DateTime value={nextLesson.pickupAt} mode="time" />
                      </>
                    ) : null}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="primary" size="sm">
                  <Link to="/learner/lessons">Manage Lesson</Link>
                </Button>
              </div>
            </div>
          ) : (
            <EmptyState
              title="No upcoming lessons booked"
              description="Browse free slots to schedule your next driving lesson."
              icon={<CalendarClock className="h-5 w-5" aria-hidden="true" />}
              action={
                <Button asChild variant="primary" size="sm">
                  <Link to="/learner/lessons?tab=book">Find Free Slots</Link>
                </Button>
              }
            />
          )}
        </CardContent>
      </Card>

      {/* KPI summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Lessons Left to Book"
          value={packagesQuery.data ? totals.left : '—'}
          sublabel={packagesQuery.data
            ? `${totals.used} of ${totals.total} used · ${totals.booked} booked`
            : packagesQuery.isError ? 'Packages unavailable' : 'Loading packages...'}
          icon={<CalendarClock className="h-4 w-4" aria-hidden="true" />}
          to="/learner/lessons"
          tone="primary"
        />
        <KpiCard
          label="Skill Progress"
          value={`${progressQuery.data?.progressPercent ?? 0}%`}
          sublabel={
            progressQuery.data?.readiness?.mockReady ? 'Mock Ready' : 'Keep practising'
          }
          icon={<GraduationCap className="h-4 w-4" aria-hidden="true" />}
          to="/learner/progress"
          tone={progressQuery.data?.readiness?.mockReady ? 'success' : 'warning'}
        />
        <KpiCard
          label="Licence Stage"
          value={learner?.licenceStage ? learner.licenceStage.replace(/_/g, ' ') : 'Not Started'}
          sublabel={learner?.llExpiresOn ? `LL exp: ${learner.llExpiresOn}` : 'View RTO timeline'}
          icon={<IdCard className="h-4 w-4" aria-hidden="true" />}
          to="/learner/licence"
        />
        <KpiCard
          label="Fee Due"
          value={formatInr(feeDue)}
          sublabel={Number(feeDue) > 0 ? 'View invoices' : 'All settled'}
          icon={<Receipt className="h-4 w-4" aria-hidden="true" />}
          to="/learner/account"
          tone={Number(feeDue) > 0 ? 'danger' : 'success'}
        />
      </div>

      {/* Active packages by course */}
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm sm:text-base">My Packages</CardTitle>
            <CardDescription>Lesson balance and preferences per enrolled course</CardDescription>
          </div>
          <Button asChild variant="secondary" size="sm">
            <Link to="/learner/course">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Course Details
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {packagesQuery.isLoading ? (
            <LoadingSkeleton rows={2} />
          ) : activePackages.length === 0 ? (
            <EmptyState
              title="No active training package"
              description="Once your enrolment is activated by the school, your lesson package appears here."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {activePackages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 p-3.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-black">{pkg.courseName}</p>
                      <p className="text-slate-600">
                        {pkg.vehicleType} · {pkg.lessonMinutes} min / lesson
                      </p>
                    </div>
                    <Badge tone={pkg.status === 'ACTIVE' ? 'success' : 'neutral'}>
                      {pkg.status}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-4 gap-2 rounded-md bg-slate-50 p-2 text-center">
                    <div>
                      <p className="font-bold text-black tabular-nums">{pkg.lessonsTotal}</p>
                      <p className="text-[10px] text-slate-600">Total</p>
                    </div>
                    <div>
                      <p className="font-bold text-black tabular-nums">{pkg.lessonsUsed}</p>
                      <p className="text-[10px] text-slate-600">Used</p>
                    </div>
                    <div>
                      <p className="font-bold text-indigo-700 tabular-nums">{pkg.lessonsBooked}</p>
                      <p className="text-[10px] text-slate-600">Booked</p>
                    </div>
                    <div>
                      <p className="font-bold text-emerald-700 tabular-nums">
                        {pkg.lessonsLeftToBook}
                      </p>
                      <p className="text-[10px] text-slate-600">Left</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-700">
                    <span>
                      Extra lesson: <Money value={pkg.extraLessonPrice} />
                    </span>
                    <Link
                      to={`/learner/lessons?tab=book&packageId=${encodeURIComponent(pkg.id)}`}
                      className="font-semibold text-indigo-700 hover:underline"
                    >
                      Book slot →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pending review prompt */}
      {(learner?.reviews ?? []).some((r) => !r.submittedAt) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            Congratulations! You have a course review request waiting.
          </span>
          <Button asChild variant="success" size="sm">
            <Link to="/learner/profile#reviews">Write Review</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
