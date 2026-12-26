import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, Settings2, X } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from '@/context/AuthContext';
import { canPerformAction } from '@/permissions/permissions';
import { EmptyState, ErrorState, LoadingSkeleton, ModuleHeader, Money } from '@/components/erp';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { CheckboxField } from '@/components/ui/Field';
import { staffApi } from '../api';
import { enumLabel } from '../utils';

function Inclusion({ label, included }: { label: string; included: boolean | null }) {
  return (
    <li className="flex items-center gap-1.5 text-xs">
      {included ? (
        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
      ) : (
        <X className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
      )}
      <span className={included ? 'text-black' : 'text-slate-500'}>{label}</span>
    </li>
  );
}

export function CoursesPage() {
  const { user } = useAuth();
  const [activeOnly, setActiveOnly] = useState(true);
  const canManage = canPerformAction(user, 'manageCourses');

  const coursesQuery = useQuery({
    queryKey: queryKeys.courses.list(activeOnly),
    queryFn: ({ signal }) => staffApi.listCourses(activeOnly, signal),
  });

  return (
    <div>
      <ModuleHeader
        title="Courses"
        subtitle="Active driving school courses, pricing models, and inclusions"
        count={coursesQuery.data?.length}
        actions={
          <div className="flex items-center gap-3">
            <CheckboxField
              label="Active only"
              checked={activeOnly}
              onChange={(e) => setActiveOnly(e.target.checked)}
            />
            {canManage && (
              <Button asChild variant="primary" size="sm">
                <Link to="/owner/courses">
                  <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Manage Courses
                </Link>
              </Button>
            )}
          </div>
        }
      />

      {coursesQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : coursesQuery.isError ? (
        <ErrorState error={coursesQuery.error} onRetry={() => void coursesQuery.refetch()} />
      ) : !coursesQuery.data?.length ? (
        <EmptyState title="No courses found" description="No courses match the current filter." />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {coursesQuery.data.map((course) => (
            <Card key={course.id}>
              <CardHeader>
                <div>
                  <CardTitle>{course.name}</CardTitle>
                  <p className="mt-0.5 font-mono text-xs text-slate-600">
                    {course.code} · {enumLabel(course.vehicleType)} · Min age {course.minAge ?? 18}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge tone={course.active ? 'success' : 'neutral'}>
                    {course.active ? 'Active' : 'Inactive'}
                  </Badge>
                  <Badge tone="primary">{enumLabel(course.pricingType)}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <Money value={course.price} className="text-xl font-bold text-black" />
                    <span className="ml-1 text-xs text-slate-600">
                      {course.pricingType === 'PER_LESSON' ? 'per lesson' : 'package price'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-700">
                    {course.drivingLessons ?? 0} lessons × {course.lessonMinutes ?? 0} min
                    {course.simulatorSessions ? ` · ${course.simulatorSessions} simulator` : ''}
                  </div>
                </div>

                <ul className="grid grid-cols-2 gap-1.5 border-t border-slate-100 pt-3">
                  <Inclusion label="Theory classes" included={course.includesTheory} />
                  <Inclusion label="Road signs class" included={course.includesRoadSigns} />
                  <Inclusion label="Home pick-up" included={course.includesPickup} />
                  <Inclusion label="Licence help" included={course.includesLicenceHelp} />
                  <Inclusion label="School car on test day" included={course.includesTestCar} />
                </ul>

                <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 pt-2 text-xs text-slate-700">
                  {Number(course.licenceServiceAmount ?? 0) > 0 && (
                    <span>
                      Licence service: <Money value={course.licenceServiceAmount} />
                    </span>
                  )}
                  {course.extraLessonPrice && (
                    <span>
                      Extra lesson: <Money value={course.extraLessonPrice} />
                    </span>
                  )}
                  {course.nextCourseCode && <span>Next course: {course.nextCourseCode}</span>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
