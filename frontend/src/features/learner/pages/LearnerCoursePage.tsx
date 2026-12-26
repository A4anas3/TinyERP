import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, Edit3, Save } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { useToast } from '@/context/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { Money } from '@/components/erp/Money';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { learnerApi } from '../api';
import type { MyPackageResponse } from '../types';

const DAY_OPTIONS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;

export function LearnerCoursePage() {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const packagesQuery = useQuery({
    queryKey: queryKeys.me.packages(),
    queryFn: ({ signal }) => learnerApi.getMyPackages(signal),
  });

  const coursesQuery = useQuery({
    queryKey: queryKeys.courses.list(true),
    queryFn: ({ signal }) => learnerApi.listCourses(true, signal),
  });

  const [editingPkg, setEditingPkg] = useState<MyPackageResponse | null>(null);
  const [prefDays, setPrefDays] = useState<string[]>([]);
  const [prefFrom, setPrefFrom] = useState('');
  const [prefTo, setPrefTo] = useState('');

  const openEditor = (pkg: MyPackageResponse) => {
    setEditingPkg(pkg);
    setPrefDays(pkg.preferredDays ?? []);
    setPrefFrom(pkg.preferredTimeFrom ? pkg.preferredTimeFrom.slice(0, 5) : '');
    setPrefTo(pkg.preferredTimeTo ? pkg.preferredTimeTo.slice(0, 5) : '');
  };

  const toggleDay = (day: string) => {
    setPrefDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const prefMutation = useMutation({
    mutationFn: () => {
      if (!editingPkg) throw new Error('No package selected');
      return learnerApi.updatePreferences(editingPkg.id, {
        preferredDays: prefDays,
        preferredTimeFrom: prefFrom || null,
        preferredTimeTo: prefTo || null,
        version: editingPkg.version,
      });
    },
    onSuccess: () => {
      setEditingPkg(null);
      pushToast({ title: 'Preferences updated', tone: 'success' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me.packages() });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not save preferences',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="My Course & Preferences"
        subtitle="Your enrolled packages, inclusions, and preferred lesson days/times."
      />

      {packagesQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : packagesQuery.isError ? (
        <ErrorState error={packagesQuery.error} onRetry={() => void packagesQuery.refetch()} />
      ) : (packagesQuery.data ?? []).length === 0 ? (
        <EmptyState
          title="No enrolled packages yet"
          description="Contact FirstGear to activate your course enrolment."
          icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {(packagesQuery.data ?? []).map((pkg) => (
            <Card key={pkg.id}>
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">{pkg.courseName}</CardTitle>
                  <CardDescription>
                    {pkg.courseCode} · {pkg.vehicleType} · {pkg.lessonMinutes} min / lesson
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={pkg.status === 'ACTIVE' ? 'success' : 'neutral'}>{pkg.status}</Badge>
                  {pkg.status === 'ACTIVE' && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => openEditor(pkg)}
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      Preferences
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs sm:text-sm">
                <div className="flex flex-wrap gap-1.5">
                  {pkg.includesTheory && <Badge tone="info">Theory</Badge>}
                  {pkg.includesRoadSigns && <Badge tone="info">Road Signs</Badge>}
                  {pkg.simulatorSessions > 0 && (
                    <Badge tone="info">{pkg.simulatorSessions} Simulator</Badge>
                  )}
                  {pkg.includesTestCar && <Badge tone="success">Test Car Included</Badge>}
                  {pkg.pickupRequired && <Badge tone="primary">Home Pick-up</Badge>}
                  {pkg.wantsWomanInstructor && <Badge tone="primary">Woman Instructor</Badge>}
                </div>

                <dl className="grid grid-cols-2 gap-2 rounded-md bg-slate-50 p-3 text-xs">
                  <div>
                    <dt className="text-slate-600">Lessons Used / Total</dt>
                    <dd className="font-semibold text-black">
                      {pkg.lessonsUsed} / {pkg.lessonsTotal}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">Remaining to Book</dt>
                    <dd className="font-semibold text-emerald-800">{pkg.lessonsLeftToBook}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">Preferred Days</dt>
                    <dd className="font-medium text-black">
                      {pkg.preferredDays?.length ? pkg.preferredDays.join(', ') : 'Any'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">Preferred Time</dt>
                    <dd className="font-medium text-black">
                      {pkg.preferredTimeFrom || pkg.preferredTimeTo
                        ? `${pkg.preferredTimeFrom?.slice(0, 5) ?? '—'} – ${pkg.preferredTimeTo?.slice(0, 5) ?? '—'}`
                        : 'Any'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">Usual Instructor</dt>
                    <dd className="font-medium text-black">{pkg.usualInstructorName ?? '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">Extra Lesson Rate</dt>
                    <dd>
                      <Money value={pkg.extraLessonPrice} />
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Available courses catalog */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm sm:text-base">Active Courses at FirstGear</CardTitle>
          <CardDescription>Reference catalog of courses and inclusions</CardDescription>
        </CardHeader>
        <CardContent>
          {coursesQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : coursesQuery.isError ? (
            <ErrorState error={coursesQuery.error} onRetry={() => void coursesQuery.refetch()} />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(coursesQuery.data ?? []).map((course) => (
                <div
                  key={course.id}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-black">{course.name}</p>
                      <Badge tone="neutral">{course.vehicleType}</Badge>
                    </div>
                    <p className="mt-1 text-base font-bold text-indigo-700">
                      <Money value={course.price} />
                      {course.pricingType === 'PER_LESSON' && (
                        <span className="text-xs font-normal text-slate-600"> / lesson</span>
                      )}
                    </p>
                    <p className="mt-1 text-slate-700">
                      {course.drivingLessons} lessons × {course.lessonMinutes} min
                    </p>
                  </div>
                  <ul className="space-y-1 text-[11px] text-slate-700">
                    {course.includesRoadSigns && (
                      <li className="flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Road signs class
                      </li>
                    )}
                    {course.includesTheory && (
                      <li className="flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Theory classes
                      </li>
                    )}
                    {course.simulatorSessions > 0 && (
                      <li className="flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" />{' '}
                        {course.simulatorSessions} simulator sessions
                      </li>
                    )}
                    {course.includesPickup && (
                      <li className="flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Home pick-up
                      </li>
                    )}
                    {course.includesLicenceHelp && (
                      <li className="flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Licence/RTO help
                      </li>
                    )}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit preferences modal */}
      <Dialog
        open={Boolean(editingPkg)}
        onOpenChange={(open) => !open && setEditingPkg(null)}
      >
        <DialogContent title={`Edit Preferences — ${editingPkg?.courseName ?? ''}`}>
          <div className="space-y-4 text-xs sm:text-sm">
            <div>
              <p className="mb-2 font-semibold text-black">Preferred Days</p>
              <div className="flex flex-wrap gap-1.5">
                {DAY_OPTIONS.map((day) => {
                  const selected = prefDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={`min-h-10 rounded-md border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-300 bg-white text-black hover:bg-slate-50'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="From Time" htmlFor="pref-from">
                <Input
                  id="pref-from"
                  type="time"
                  value={prefFrom}
                  onChange={(e) => setPrefFrom(e.target.value)}
                />
              </Field>
              <Field label="To Time" htmlFor="pref-to">
                <Input
                  id="pref-to"
                  type="time"
                  value={prefTo}
                  onChange={(e) => setPrefTo(e.target.value)}
                />
              </Field>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditingPkg(null)}
                disabled={prefMutation.isPending}
              >
                Discard
              </Button>
              <Button
                type="button"
                variant="success"
                loading={prefMutation.isPending}
                onClick={() => prefMutation.mutate()}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Save Preferences
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
