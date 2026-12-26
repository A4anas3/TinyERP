import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { ClipboardCheck, Save, Search } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { AppError } from '@/types/api';
import { useToast } from '@/context/ToastContext';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Tabs } from '@/components/ui/Tabs';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { DateTime } from '@/components/erp/DateTime';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { ProgressSummary } from '@/components/shared/ProgressSummary';
import { instructorApi } from '../api';
import type {
  ClassBookingStatus,
  LessonNoteResponse,
  TrainingVehicleType,
} from '../types';

export function InstructorProgressPage() {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = searchParams.get('tab') ?? 'queue';
  const paramLessonId = searchParams.get('lessonId') ?? '';
  const paramLearnerId = searchParams.get('learnerId') ?? '';
  const paramVehicleType = (searchParams.get('vehicleType') as TrainingVehicleType) || 'CAR';

  // Notes queue pagination
  const [queuePage, setQueuePage] = useState(0);
  const [queuePageSize, setQueuePageSize] = useState(10);

  // Note editor state (overlay draft keyed by lessonId so switching notes resets cleanly)
  const [selectedNoteLessonId, setSelectedNoteLessonId] = useState('');
  const noteLessonId = selectedNoteLessonId || paramLessonId;
  const [noteDrafts, setNoteDrafts] = useState<
    Record<
      string,
      {
        practised?: string;
        overallRating?: number;
        nextFocus?: string;
        staffNote?: string;
        skills?: Record<string, number>;
      }
    >
  >({});
  const [noteError, setNoteError] = useState<string | null>(null);

  // Learner progress lookup
  const [learnerIdDraft, setLearnerIdDraft] = useState<string | null>(null);
  const learnerIdInput = learnerIdDraft ?? paramLearnerId;
  const [learnerVehicleType, setLearnerVehicleType] = useState<TrainingVehicleType>(paramVehicleType);

  // Mock readiness pagination
  const [readyVehicleFilter, setReadyVehicleFilter] = useState('');
  const [readyOnlyFilter, setReadyOnlyFilter] = useState('');
  const [readyPage, setReadyPage] = useState(0);
  const [readyPageSize, setReadyPageSize] = useState(10);

  // Class attendance lookup by known class ID
  const [classIdInput, setClassIdInput] = useState('');
  const [activeClassId, setActiveClassId] = useState('');
  const [attendanceDraft, setAttendanceDraft] = useState<Record<string, ClassBookingStatus>>({});

  const queueQuery = useQuery({
    queryKey: ['me', 'notes-to-write', { page: queuePage, size: queuePageSize }],
    queryFn: ({ signal }) =>
      instructorApi.getNotesToWrite({ page: queuePage, size: queuePageSize }, signal),
    enabled: activeTab === 'queue',
  });

  const noteQuery = useQuery({
    queryKey: noteLessonId ? queryKeys.training.lessonNote(noteLessonId) : ['note', 'none'],
    queryFn: ({ signal }) => instructorApi.getLessonNote(noteLessonId, signal),
    enabled: activeTab === 'note' && Boolean(noteLessonId),
  });

  const skillsQuery = useQuery({
    queryKey: noteQuery.data
      ? queryKeys.training.skills({ vehicleType: noteQuery.data.vehicleType, active: true })
      : ['skills', 'none'],
    queryFn: ({ signal }) => instructorApi.listSkills(noteQuery.data!.vehicleType, signal),
    enabled: activeTab === 'note' && Boolean(noteQuery.data),
  });

  const currentDraft = noteDrafts[noteLessonId] ?? {};
  const baseSkillMap: Record<string, number> = {};
  for (const s of noteQuery.data?.skills ?? []) {
    baseSkillMap[s.skillCode] = s.rating;
  }
  const practised = currentDraft.practised ?? noteQuery.data?.practised ?? '';
  const overallRating = currentDraft.overallRating ?? noteQuery.data?.overallRating ?? 3;
  const nextFocus = currentDraft.nextFocus ?? noteQuery.data?.nextFocus ?? '';
  const staffNote = currentDraft.staffNote ?? noteQuery.data?.staffNote ?? '';
  const skillRatings = currentDraft.skills ?? baseSkillMap;

  const updateNoteDraft = (patch: {
    practised?: string;
    overallRating?: number;
    nextFocus?: string;
    staffNote?: string;
    skills?: Record<string, number>;
  }) => {
    setNoteDrafts((prev) => ({
      ...prev,
      [noteLessonId]: { ...(prev[noteLessonId] ?? {}), ...patch },
    }));
  };

  const learnerProgressQuery = useQuery({
    queryKey: learnerIdInput
      ? queryKeys.learners.progress(learnerIdInput, learnerVehicleType)
      : ['learner-progress', 'none'],
    queryFn: ({ signal }) =>
      instructorApi.getLearnerProgress(learnerIdInput, learnerVehicleType, signal),
    enabled: activeTab === 'learner' && Boolean(learnerIdInput.trim()),
  });

  const readinessQuery = useQuery({
    queryKey: queryKeys.training.readiness({
      vehicleType: readyVehicleFilter || undefined,
      ready: readyOnlyFilter === '' ? undefined : readyOnlyFilter === 'true',
      page: readyPage,
      size: readyPageSize,
    }),
    queryFn: ({ signal }) =>
      instructorApi.listMockReadiness(
        {
          vehicleType: (readyVehicleFilter || undefined) as TrainingVehicleType | undefined,
          ready: readyOnlyFilter === '' ? undefined : readyOnlyFilter === 'true',
          page: readyPage,
          size: readyPageSize,
        },
        signal,
      ),
    enabled: activeTab === 'readiness',
  });

  const classDetailQuery = useQuery({
    queryKey: activeClassId ? queryKeys.classes.detail(activeClassId) : ['class', 'none'],
    queryFn: ({ signal }) => instructorApi.getClassDetail(activeClassId, signal),
    enabled: activeTab === 'class' && Boolean(activeClassId),
  });

  const classBookingsQuery = useQuery({
    queryKey: activeClassId ? queryKeys.classes.bookings(activeClassId, 0) : ['class-b', 'none'],
    queryFn: ({ signal }) =>
      instructorApi.listClassBookings(activeClassId, { page: 0, size: 100 }, signal),
    enabled: activeTab === 'class' && Boolean(activeClassId),
  });

  const saveNoteMutation = useMutation({
    mutationFn: () => {
      if (!noteQuery.data) throw new Error('Note not loaded');
      const trimmedPractised = practised.trim();
      const skills = Object.entries(skillRatings).map(([skillCode, rating]) => ({
        skillCode,
        rating,
      }));
      if (!trimmedPractised) {
        throw new Error('Describe what was practised during the lesson.');
      }
      if (skills.length === 0) {
        throw new Error('Rate at least one skill (1–4).');
      }
      return instructorApi.writeLessonNote(noteLessonId, {
        practised: trimmedPractised,
        overallRating,
        nextFocus: nextFocus.trim() || undefined,
        staffNote: staffNote.trim() || undefined,
        skills,
        version: noteQuery.data.version,
      });
    },
    onSuccess: () => {
      setNoteError(null);
      setNoteDrafts((prev) => {
        const next = { ...prev };
        delete next[noteLessonId];
        return next;
      });
      pushToast({ title: 'Lesson note saved', tone: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['me', 'notes-to-write'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.training.lessonNote(noteLessonId) });
      void queryClient.invalidateQueries({ queryKey: ['learners', 'progress'] });
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Could not save lesson note.';
      setNoteError(msg);
      if (err instanceof AppError && err.code === 'VERSION_CONFLICT') {
        void noteQuery.refetch();
      }
      pushToast({ title: 'Save failed', description: msg, tone: 'error' });
    },
  });

  const attendanceMutation = useMutation({
    mutationFn: () => {
      const rows = classBookingsQuery.data?.items ?? [];
      const items = rows.map((row) => ({
        bookingId: row.id,
        status: attendanceDraft[row.id] ?? row.status,
      }));
      return instructorApi.markClassAttendance(activeClassId, { items });
    },
    onSuccess: () => {
      pushToast({ title: 'Attendance saved', tone: 'success' });
      void classBookingsQuery.refetch();
    },
    onError: (err) => {
      pushToast({
        title: 'Could not save attendance',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const queueColumns: DataTableColumn<LessonNoteResponse>[] = [
    {
      key: 'lesson',
      header: 'Lesson',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-black">{r.lessonNo}</p>
          <p className="text-[11px] text-slate-600">
            <DateTime value={r.lessonOn} mode="dateOnly" />
          </p>
        </div>
      ),
    },
    {
      key: 'learner',
      header: 'Learner',
      render: (r) => r.learnerName ?? '—',
    },
    {
      key: 'vehicle',
      header: 'Type',
      render: (r) => <Badge tone="info">{r.vehicleType}</Badge>,
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (r) => (
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={() => {
            setSelectedNoteLessonId(r.lessonId);
            setNoteError(null);
            setSearchParams({ tab: 'note', lessonId: r.lessonId });
          }}
        >
          Write Note
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="Notes, Progress & Attendance"
        subtitle="Complete lesson notes within 48 hours, review learner skills, and mark class attendance."
      />

      <Tabs
        items={[
          { id: 'queue', label: 'Notes to Write', count: queueQuery.data?.totalItems },
          { id: 'note', label: 'Write Note' },
          { id: 'learner', label: 'Learner Progress' },
          { id: 'readiness', label: 'Mock Readiness' },
          { id: 'class', label: 'Class Attendance' },
        ]}
        activeId={activeTab}
        onChange={(id) => setSearchParams({ tab: id })}
      />

      {/* TAB 1: Notes queue */}
      {activeTab === 'queue' && (
        <div className="space-y-3">
          <div className="flex justify-end gap-2 text-xs">
            <label htmlFor="notes-size" className="self-center text-slate-700">
              Rows per page
            </label>
            <Select
              id="notes-size"
              value={String(queuePageSize)}
              onChange={(e) => {
                setQueuePageSize(Number(e.target.value));
                setQueuePage(0);
              }}
              className="w-20"
            >
              <option value="10">10</option>
              <option value="20">20</option>
              <option value="50">50</option>
            </Select>
          </div>
          {queueQuery.isError ? (
            <ErrorState error={queueQuery.error} onRetry={() => void queueQuery.refetch()} />
          ) : (
            <DataTable
              columns={queueColumns}
              data={queueQuery.data?.items ?? []}
              rowKey={(r) => r.id}
              loading={queueQuery.isLoading}
              pageInfo={queueQuery.data}
              onPageChange={setQueuePage}
              emptyTitle="All caught up!"
              emptyDescription="You have no pending lesson notes to write."
            />
          )}
        </div>
      )}

      {/* TAB 2: Write Lesson Note */}
      {activeTab === 'note' && (
        <div className="space-y-4">
          {!noteLessonId ? (
            <EmptyState
              title="Select a lesson from Notes to Write or My Timetable"
              description="Open a completed lesson to rate skills and record feedback."
              icon={<ClipboardCheck className="h-5 w-5" aria-hidden="true" />}
              action={
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => setSearchParams({ tab: 'queue' })}
                >
                  Open Notes Queue
                </Button>
              }
            />
          ) : noteQuery.isLoading ? (
            <LoadingSkeleton rows={6} />
          ) : noteQuery.isError ? (
            <ErrorState error={noteQuery.error} onRetry={() => void noteQuery.refetch()} />
          ) : noteQuery.data ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Lesson Note — {noteQuery.data.lessonNo}
                </CardTitle>
                <CardDescription>
                  {noteQuery.data.learnerName ?? 'Learner'} · {noteQuery.data.vehicleType} ·{' '}
                  <DateTime value={noteQuery.data.lessonOn} mode="dateOnly" />
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs sm:text-sm">
                {noteError && (
                  <p
                    role="alert"
                    className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-rose-900"
                  >
                    {noteError}
                  </p>
                )}

                <Field label="What was practised?" htmlFor="note-practised" required>
                  <Textarea
                    id="note-practised"
                    rows={3}
                    value={practised}
                    onChange={(e) => updateNoteDraft({ practised: e.target.value })}
                    placeholder="e.g. Reverse parking, hill start clutch control, city traffic merging"
                    maxLength={1000}
                  />
                </Field>

                <Field label="Overall Lesson Rating (1–4)" htmlFor="note-overall" required>
                  <Select
                    id="note-overall"
                    value={String(overallRating)}
                    onChange={(e) => updateNoteDraft({ overallRating: Number(e.target.value) })}
                  >
                    <option value="1">1 — Needs Help</option>
                    <option value="2">2 — Developing</option>
                    <option value="3">3 — Good</option>
                    <option value="4">4 — Confident</option>
                  </Select>
                </Field>

                {/* Skill ratings 1-4 */}
                <div className="space-y-2">
                  <p className="font-semibold text-black">
                    Skills Practised (1–4) <span className="text-rose-600">*</span>
                  </p>
                  {skillsQuery.isLoading ? (
                    <LoadingSkeleton rows={3} />
                  ) : (
                    <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                      {(skillsQuery.data?.items ?? []).map((skill) => {
                        const selectedRating = skillRatings[skill.code];
                        return (
                          <div
                            key={skill.code}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                          >
                            <span className="font-medium text-black">{skill.name}</span>
                            <div className="flex gap-1">
                              {[1, 2, 3, 4].map((r) => (
                                <button
                                  key={r}
                                  type="button"
                                  onClick={() => {
                                    const next = { ...skillRatings };
                                    if (next[skill.code] === r) {
                                      delete next[skill.code];
                                    } else {
                                      next[skill.code] = r;
                                    }
                                    updateNoteDraft({ skills: next });
                                  }}
                                  className={`min-h-10 min-w-10 rounded-md border text-xs font-bold transition-colors cursor-pointer ${
                                    selectedRating === r
                                      ? 'border-indigo-600 bg-indigo-600 text-white'
                                      : 'border-slate-300 bg-white text-black hover:bg-slate-50'
                                  }`}
                                >
                                  {r}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <Field label="Next Focus (visible to learner & parent)" htmlFor="note-next">
                  <Textarea
                    id="note-next"
                    rows={2}
                    value={nextFocus}
                    onChange={(e) => updateNoteDraft({ nextFocus: e.target.value })}
                    placeholder="What should the learner practise next lesson?"
                    maxLength={1000}
                  />
                </Field>

                <Field
                  label="Internal Staff Note (private — NEVER shown to learner or parent)"
                  htmlFor="note-staff"
                >
                  <Textarea
                    id="note-staff"
                    rows={2}
                    value={staffNote}
                    onChange={(e) => updateNoteDraft({ staffNote: e.target.value })}
                    placeholder="Optional internal note for instructors and office staff"
                    maxLength={1000}
                  />
                </Field>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="success"
                    loading={saveNoteMutation.isPending}
                    onClick={() => saveNoteMutation.mutate()}
                  >
                    <Save className="h-4 w-4" aria-hidden="true" />
                    Save Lesson Note
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      )}

      {/* TAB 3: Learner Progress */}
      {activeTab === 'learner' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-3">
            <Field label="Learner ID" htmlFor="inst-learner-id" className="min-w-56 flex-1">
              <Input
                id="inst-learner-id"
                value={learnerIdInput}
                onChange={(e) => setLearnerIdDraft(e.target.value.trim())}
                placeholder="Open from Timetable or paste permitted learner UUID"
              />
            </Field>
            <Field label="Vehicle Type" htmlFor="inst-prog-vehicle">
              <Select
                id="inst-prog-vehicle"
                value={learnerVehicleType}
                onChange={(e) => setLearnerVehicleType(e.target.value as TrainingVehicleType)}
              >
                <option value="CAR">Car</option>
                <option value="SCOOTER">Scooter</option>
              </Select>
            </Field>
          </div>

          {!learnerIdInput ? (
            <EmptyState
              title="Pick a learner from My Timetable"
              description="Click Progress on any assigned lesson to inspect the learner's skills and notes."
            />
          ) : learnerProgressQuery.isLoading ? (
            <LoadingSkeleton rows={5} />
          ) : learnerProgressQuery.isError ? (
            <ErrorState
              error={learnerProgressQuery.error}
              onRetry={() => void learnerProgressQuery.refetch()}
            />
          ) : learnerProgressQuery.data ? (
            <ProgressSummary progress={learnerProgressQuery.data} showStaffNotes />
          ) : null}
        </div>
      )}

      {/* TAB 4: Mock Readiness */}
      {activeTab === 'readiness' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5">
            <div className="flex flex-wrap gap-2">
              <Select
                value={readyVehicleFilter}
                onChange={(e) => {
                  setReadyVehicleFilter(e.target.value);
                  setReadyPage(0);
                }}
                className="w-36"
              >
                <option value="">All vehicles</option>
                <option value="CAR">Car</option>
                <option value="SCOOTER">Scooter</option>
              </Select>
              <Select
                value={readyOnlyFilter}
                onChange={(e) => {
                  setReadyOnlyFilter(e.target.value);
                  setReadyPage(0);
                }}
                className="w-36"
              >
                <option value="">All learners</option>
                <option value="true">Ready only</option>
                <option value="false">Not ready</option>
              </Select>
            </div>
            <Select
              value={String(readyPageSize)}
              onChange={(e) => {
                setReadyPageSize(Number(e.target.value));
                setReadyPage(0);
              }}
              className="w-24"
            >
              <option value="10">10 / pg</option>
              <option value="20">20 / pg</option>
            </Select>
          </div>
          {readinessQuery.isError ? (
            <ErrorState error={readinessQuery.error} onRetry={() => void readinessQuery.refetch()} />
          ) : (
            <DataTable
              columns={[
                { key: 'name', header: 'Learner', render: (r) => r.learnerName ?? r.learnerId },
                { key: 'type', header: 'Vehicle', render: (r) => <Badge tone="info">{r.vehicleType}</Badge> },
                {
                  key: 'ready',
                  header: 'Readiness',
                  render: (r) => (
                    <Badge tone={r.mockReady ? 'success' : 'warning'}>
                      {r.mockReady ? 'Ready' : 'Not Ready'}
                    </Badge>
                  ),
                },
                {
                  key: 'score',
                  header: 'Last Score',
                  align: 'right',
                  render: (r) => `${r.lastScorePercent ?? '—'}%`,
                },
                {
                  key: 'streak',
                  header: 'Good Streak',
                  align: 'right',
                  render: (r) => r.goodInARow,
                },
              ]}
              data={readinessQuery.data?.items ?? []}
              rowKey={(r) => `${r.learnerId}-${r.vehicleType}`}
              loading={readinessQuery.isLoading}
              pageInfo={readinessQuery.data}
              onPageChange={setReadyPage}
              emptyTitle="No readiness records yet"
            />
          )}
        </div>
      )}

      {/* TAB 5: Class Attendance by known Class ID */}
      {activeTab === 'class' && (
        <div className="space-y-4">
          <form
            className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-3"
            onSubmit={(e) => {
              e.preventDefault();
              setActiveClassId(classIdInput.trim());
            }}
          >
            <Field
              label="Assigned Class ID"
              htmlFor="inst-class-id"
              hint="Enter the class UUID from your assigned class notification"
              className="min-w-64 flex-1"
            >
              <Input
                id="inst-class-id"
                value={classIdInput}
                onChange={(e) => setClassIdInput(e.target.value)}
                placeholder="Paste class UUID…"
              />
            </Field>
            <Button type="submit" variant="primary" disabled={!classIdInput.trim()}>
              <Search className="h-4 w-4" aria-hidden="true" />
              Open Roster
            </Button>
          </form>

          {activeClassId && classDetailQuery.isError && (
            <ErrorState
              error={classDetailQuery.error}
              onRetry={() => void classDetailQuery.refetch()}
            />
          )}

          {classDetailQuery.data && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{classDetailQuery.data.title}</CardTitle>
                <CardDescription>
                  {classDetailQuery.data.sessionType} ·{' '}
                  <DateTime value={classDetailQuery.data.startsAt} mode="datetime" showTz /> · Room{' '}
                  {classDetailQuery.data.room ?? '—'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {classBookingsQuery.isLoading ? (
                  <LoadingSkeleton rows={4} />
                ) : (classBookingsQuery.data?.items ?? []).length === 0 ? (
                  <EmptyState title="No learners booked in this class" />
                ) : (
                  <>
                    <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                      {(classBookingsQuery.data?.items ?? []).map((b) => (
                        <div
                          key={b.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs sm:text-sm"
                        >
                          <div>
                            <p className="font-semibold text-black">{b.learnerName}</p>
                            {b.learnerPhone && (
                              <p className="text-xs text-slate-600">{b.learnerPhone}</p>
                            )}
                          </div>
                          <Select
                            aria-label={`Attendance for ${b.learnerName}`}
                            value={attendanceDraft[b.id] ?? b.status}
                            onChange={(e) =>
                              setAttendanceDraft((prev) => ({
                                ...prev,
                                [b.id]: e.target.value as ClassBookingStatus,
                              }))
                            }
                            className="w-36"
                          >
                            <option value="BOOKED">Booked</option>
                            <option value="ATTENDED">Attended</option>
                            <option value="MISSED">Missed</option>
                          </Select>
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="success"
                        loading={attendanceMutation.isPending}
                        onClick={() => attendanceMutation.mutate()}
                      >
                        <Save className="h-4 w-4" aria-hidden="true" />
                        Save Attendance
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
