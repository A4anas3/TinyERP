import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, GraduationCap, MessageSquarePlus, Play, XCircle } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { useToast } from '@/context/ToastContext';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Field, Select, Textarea } from '@/components/ui/Field';
import { Tabs } from '@/components/ui/Tabs';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { DateTime } from '@/components/erp/DateTime';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { ProgressSummary } from '@/components/shared/ProgressSummary';
import { learnerApi } from '../api';
import type {
  MockTestPaperResponse,
  MockTestResultResponse,
  MockTestStatus,
  MockTestSummaryResponse,
  ProgressVehicleType,
} from '../types';

function formatCountdown(msLeft: number): string {
  const totalSec = Math.max(0, Math.floor(msLeft / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function LearnerProgressPage() {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') ?? 'progress';

  const [vehicleType, setVehicleType] = useState<ProgressVehicleType>('CAR');
  const [mockStatusFilter, setMockStatusFilter] = useState<string>('');
  const [mockPage, setMockPage] = useState(0);
  const [mockPageSize, setMockPageSize] = useState(10);

  // Active mock test runner / result viewer
  const [activePaper, setActivePaper] = useState<MockTestPaperResponse | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [resultView, setResultView] = useState<MockTestResultResponse | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Lesson feedback dialog
  const [feedbackLesson, setFeedbackLesson] = useState<{ id: string; label: string } | null>(null);
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');

  useEffect(() => {
    if (!activePaper) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activePaper]);

  const progressQuery = useQuery({
    queryKey: queryKeys.me.progress(vehicleType),
    queryFn: ({ signal }) => learnerApi.getMyProgress(vehicleType, signal),
    enabled: activeTab === 'progress',
  });

  const mockHistoryQuery = useQuery({
    queryKey: queryKeys.me.mockTests({
      vehicleType,
      status: mockStatusFilter || undefined,
      page: mockPage,
      size: mockPageSize,
    }),
    queryFn: ({ signal }) =>
      learnerApi.listMockTests(
        {
          vehicleType,
          status: (mockStatusFilter || undefined) as MockTestStatus | undefined,
          page: mockPage,
          size: mockPageSize,
          sort: 'startedAt,desc',
        },
        signal,
      ),
    enabled: activeTab === 'mocks',
  });

  const startMockMutation = useMutation({
    mutationFn: () => learnerApi.startMockTest(vehicleType),
    onSuccess: (paper) => {
      setResultView(null);
      setAnswers({});
      setActivePaper(paper);
      setNowMs(Date.now());
      void queryClient.invalidateQueries({ queryKey: ['me', 'mock-tests'] });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not start mock test',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const openExistingMockMutation = useMutation({
    mutationFn: (id: string) => learnerApi.getMockTest(id),
    onSuccess: (data) => {
      if (data.status === 'STARTED' && 'questions' in data) {
        setResultView(null);
        setAnswers({});
        setActivePaper(data);
        setNowMs(Date.now());
      } else if (data.status === 'SUBMITTED' && 'answers' in data) {
        setActivePaper(null);
        setResultView(data);
      } else {
        pushToast({ title: 'This mock test has expired', tone: 'info' });
      }
    },
    onError: (err) => {
      pushToast({
        title: 'Could not open mock test',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const submitMockMutation = useMutation({
    mutationFn: () => {
      if (!activePaper) throw new Error('No active test');
      const payload = activePaper.questions.map((q) => ({
        questionNo: q.questionNo,
        chosenOption: answers[q.questionNo] ?? null,
      }));
      return learnerApi.submitMockTest(activePaper.id, { answers: payload });
    },
    onSuccess: (res) => {
      setActivePaper(null);
      setResultView(res);
      pushToast({
        title: res.passed ? 'Mock test passed!' : 'Mock test submitted',
        description: `Score: ${res.scorePercent ?? 0}% (${res.correctCount ?? 0}/${res.questionCount})`,
        tone: res.passed ? 'success' : 'info',
      });
      void queryClient.invalidateQueries({ queryKey: ['me', 'mock-tests'] });
      void queryClient.invalidateQueries({ queryKey: ['me', 'progress'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me.learner() });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not submit mock test',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const feedbackMutation = useMutation({
    mutationFn: () => {
      if (!feedbackLesson) throw new Error('No lesson selected');
      return learnerApi.giveFeedback(feedbackLesson.id, {
        rating: feedbackRating,
        comment: feedbackComment.trim() || undefined,
      });
    },
    onSuccess: () => {
      pushToast({ title: 'Thank you for your lesson feedback', tone: 'success' });
      setFeedbackLesson(null);
      setFeedbackComment('');
      setFeedbackRating(5);
    },
    onError: (err) => {
      pushToast({
        title: 'Could not submit feedback',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const mockColumns: DataTableColumn<MockTestSummaryResponse>[] = [
    {
      key: 'started',
      header: 'Started (IST)',
      render: (row) => <DateTime value={row.startedAt} mode="datetime" showTz />,
    },
    {
      key: 'vehicle',
      header: 'Vehicle',
      render: (row) => <Badge tone="info">{row.vehicleType}</Badge>,
    },
    {
      key: 'score',
      header: 'Score',
      align: 'right',
      render: (row) =>
        row.scorePercent !== null ? (
          <span className="font-semibold tabular-nums">
            {row.scorePercent}% ({row.correctCount ?? 0}/{row.questionCount})
          </span>
        ) : (
          <span className="text-slate-500">—</span>
        ),
    },
    {
      key: 'status',
      header: 'Result',
      render: (row) => {
        if (row.status === 'SUBMITTED') {
          return (
            <Badge tone={row.passed ? 'success' : 'danger'}>
              {row.passed ? 'Passed' : 'Needs Practice'}
            </Badge>
          );
        }
        return (
          <Badge tone={row.status === 'STARTED' ? 'warning' : 'neutral'}>{row.status}</Badge>
        );
      },
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (row) => {
        if (row.status === 'STARTED') {
          return (
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={openExistingMockMutation.isPending}
              onClick={() => openExistingMockMutation.mutate(row.id)}
            >
              Resume
            </Button>
          );
        }
        if (row.status === 'SUBMITTED') {
          return (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={openExistingMockMutation.isPending}
              onClick={() => openExistingMockMutation.mutate(row.id)}
            >
              Review
            </Button>
          );
        }
        return <span className="text-xs text-slate-500">Expired</span>;
      },
    },
  ];

  const remainingMs = activePaper ? new Date(activePaper.expiresAt).getTime() - nowMs : 0;

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="Progress & Mock Tests"
        subtitle="Track your driving skills, read lesson notes, share feedback, and practise road-sign mocks."
        actions={
          <div className="flex items-center gap-2">
            <label htmlFor="progress-vehicle" className="text-xs font-medium text-slate-700">
              Vehicle
            </label>
            <Select
              id="progress-vehicle"
              value={vehicleType}
              onChange={(e) => {
                setVehicleType(e.target.value as ProgressVehicleType);
                setMockPage(0);
              }}
              className="w-32"
            >
              <option value="CAR">Car</option>
              <option value="SCOOTER">Scooter</option>
            </Select>
          </div>
        }
      />

      <Tabs
        items={[
          { id: 'progress', label: 'Skill Progress' },
          { id: 'mocks', label: 'Mock Tests', count: mockHistoryQuery.data?.totalItems },
        ]}
        activeId={activeTab}
        onChange={(id) => setSearchParams({ tab: id })}
      />

      {/* TAB 1: Skill progress & notes (never shows staffNote!) */}
      {activeTab === 'progress' && (
        <div className="space-y-4">
          {progressQuery.isLoading ? (
            <LoadingSkeleton rows={6} />
          ) : progressQuery.isError ? (
            <ErrorState error={progressQuery.error} onRetry={() => void progressQuery.refetch()} />
          ) : progressQuery.data ? (
            <>
              <ProgressSummary
                progress={{
                  ...progressQuery.data,
                  lastNotes: progressQuery.data.lastNotes.map((n) => ({
                    ...n,
                    staffNote: undefined,
                  })),
                }}
                showStaffNotes={false}
              />

              {/* Give lesson feedback */}
              {progressQuery.data.lastNotes.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm sm:text-base">Rate Your Recent Lessons</CardTitle>
                    <CardDescription>
                      Help us improve by sharing how your latest lesson went.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {progressQuery.data.lastNotes.map((note) => (
                      <div
                        key={note.lessonId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-black">{note.lessonNo}</p>
                          <p className="text-slate-600">
                            <DateTime value={note.lessonOn} mode="dateOnly" /> ·{' '}
                            {note.instructorName ?? 'Instructor'}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setFeedbackLesson({ id: note.lessonId, label: note.lessonNo })
                          }
                        >
                          <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                          Give Feedback
                        </Button>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </>
          ) : (
            <EmptyState title="No progress recorded yet" />
          )}
        </div>
      )}

      {/* TAB 2: Mock Tests */}
      {activeTab === 'mocks' && (
        <div className="space-y-4">
          {activePaper ? (
            <Card className="border-indigo-300">
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 border-b border-slate-200">
                <div>
                  <CardTitle className="text-sm sm:text-base">
                    {activePaper.vehicleType} Practice Mock Test
                  </CardTitle>
                  <CardDescription>
                    {Object.keys(answers).length} / {activePaper.questionCount} answered · Pass
                    mark: {activePaper.passPercent}%
                  </CardDescription>
                </div>
                <Badge
                  tone={remainingMs < 120_000 ? 'danger' : 'primary'}
                  icon={<Clock className="h-3.5 w-3.5" />}
                >
                  {formatCountdown(remainingMs)} left
                </Badge>
              </CardHeader>
              <CardContent className="space-y-5 pt-4">
                {activePaper.questions.map((q) => (
                  <fieldset
                    key={q.questionNo}
                    className="space-y-2 rounded-lg border border-slate-200 p-3.5"
                  >
                    <legend className="px-1 text-xs font-bold text-black sm:text-sm">
                      Q{q.questionNo}. {q.questionText}
                    </legend>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {([1, 2, 3, 4] as const).map((optNo) => {
                        const text = q[`option${optNo}`];
                        const selected = answers[q.questionNo] === optNo;
                        return (
                          <label
                            key={optNo}
                            className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs sm:text-sm ${
                              selected
                                ? 'border-indigo-600 bg-indigo-50 font-medium text-indigo-950'
                                : 'border-slate-200 bg-white text-black hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`mock-q-${q.questionNo}`}
                              checked={selected}
                              onChange={() =>
                                setAnswers((prev) => ({ ...prev, [q.questionNo]: optNo }))
                              }
                              className="h-4 w-4 shrink-0 text-indigo-600"
                            />
                            <span>{text}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                ))}

                <div className="sticky bottom-2 flex flex-wrap justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setActivePaper(null)}
                    disabled={submitMockMutation.isPending}
                  >
                    Leave for Later
                  </Button>
                  <Button
                    type="button"
                    variant="success"
                    loading={submitMockMutation.isPending}
                    onClick={() => submitMockMutation.mutate()}
                  >
                    Submit Mock Test
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : resultView ? (
            <Card className={resultView.passed ? 'border-emerald-300' : 'border-amber-300'}>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 border-b border-slate-200">
                <div>
                  <CardTitle className="text-base sm:text-lg">
                    Result: {resultView.scorePercent ?? 0}% ({resultView.correctCount ?? 0}/
                    {resultView.questionCount})
                  </CardTitle>
                  <CardDescription>
                    Pass mark: {resultView.passPercent}% · Good in a row: {resultView.goodInARow} ·{' '}
                    {resultView.mockReady ? 'Mock Ready!' : 'Keep practising for readiness'}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={resultView.passed ? 'success' : 'danger'}>
                    {resultView.passed ? 'PASSED' : 'FAILED'}
                  </Badge>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setResultView(null)}
                  >
                    Back to History
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 pt-4">
                {resultView.answers.map((ans) => (
                  <div
                    key={ans.questionNo}
                    className={`rounded-lg border p-3 text-xs sm:text-sm ${
                      ans.isCorrect
                        ? 'border-emerald-200 bg-emerald-50/40'
                        : 'border-rose-200 bg-rose-50/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-black">
                        Q{ans.questionNo}. {ans.questionText}
                      </p>
                      {ans.isCorrect ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-800">
                      Your answer:{' '}
                      <strong>
                        {ans.chosenOption
                          ? ans[`option${ans.chosenOption as 1 | 2 | 3 | 4}`]
                          : 'Skipped'}
                      </strong>
                      {!ans.isCorrect && (
                        <>
                          {' '}· Correct:{' '}
                          <strong className="text-emerald-800">
                            {ans[`option${ans.correctOption as 1 | 2 | 3 | 4}`]}
                          </strong>
                        </>
                      )}
                    </p>
                    {ans.explanation && (
                      <p className="mt-1 text-xs text-slate-700">
                        <strong>Explanation:</strong> {ans.explanation}
                      </p>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-indigo-600" aria-hidden="true" />
                  <div className="text-xs sm:text-sm">
                    <p className="font-semibold text-black">Ready to practise?</p>
                    <p className="text-slate-600">
                      Randomized road-sign &amp; traffic-rule test for {vehicleType}.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="primary"
                  loading={startMockMutation.isPending}
                  onClick={() => startMockMutation.mutate()}
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Start / Resume Mock Test
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <label htmlFor="mock-status-filter" className="text-slate-700">
                    Status
                  </label>
                  <Select
                    id="mock-status-filter"
                    value={mockStatusFilter}
                    onChange={(e) => {
                      setMockStatusFilter(e.target.value);
                      setMockPage(0);
                    }}
                    className="w-36"
                  >
                    <option value="">All</option>
                    <option value="STARTED">In Progress</option>
                    <option value="SUBMITTED">Submitted</option>
                    <option value="EXPIRED">Expired</option>
                  </Select>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="mock-page-size" className="text-slate-700">
                    Rows
                  </label>
                  <Select
                    id="mock-page-size"
                    value={String(mockPageSize)}
                    onChange={(e) => {
                      setMockPageSize(Number(e.target.value));
                      setMockPage(0);
                    }}
                    className="w-20"
                  >
                    <option value="10">10</option>
                    <option value="20">20</option>
                  </Select>
                </div>
              </div>

              {mockHistoryQuery.isError ? (
                <ErrorState
                  error={mockHistoryQuery.error}
                  onRetry={() => void mockHistoryQuery.refetch()}
                />
              ) : (
                <DataTable
                  columns={mockColumns}
                  data={mockHistoryQuery.data?.items ?? []}
                  rowKey={(r) => r.id}
                  loading={mockHistoryQuery.isLoading}
                  hasFilters={Boolean(mockStatusFilter)}
                  onClearFilters={() => setMockStatusFilter('')}
                  emptyTitle="No mock tests taken yet"
                  emptyDescription="Take your first practice test above to check your LL readiness."
                  pageInfo={mockHistoryQuery.data}
                  onPageChange={setMockPage}
                />
              )}
            </>
          )}
        </div>
      )}

      {/* Feedback modal */}
      <Dialog
        open={Boolean(feedbackLesson)}
        onOpenChange={(open) => !open && setFeedbackLesson(null)}
      >
        <DialogContent title={`Lesson Feedback — ${feedbackLesson?.label ?? ''}`}>
          <div className="space-y-3 text-xs sm:text-sm">
            <Field label="Rating (1 to 5)" htmlFor="feedback-rating" required>
              <Select
                id="feedback-rating"
                value={String(feedbackRating)}
                onChange={(e) => setFeedbackRating(Number(e.target.value))}
              >
                <option value="5">5 — Excellent</option>
                <option value="4">4 — Good</option>
                <option value="3">3 — Okay</option>
                <option value="2">2 — Needs Improvement</option>
                <option value="1">1 — Poor</option>
              </Select>
            </Field>
            <Field label="Comment (optional)" htmlFor="feedback-comment">
              <Textarea
                id="feedback-comment"
                rows={3}
                value={feedbackComment}
                onChange={(e) => setFeedbackComment(e.target.value)}
                maxLength={500}
                placeholder="Share what went well or what could be better."
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setFeedbackLesson(null)}
                disabled={feedbackMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="success"
                loading={feedbackMutation.isPending}
                onClick={() => feedbackMutation.mutate()}
              >
                Submit Feedback
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
