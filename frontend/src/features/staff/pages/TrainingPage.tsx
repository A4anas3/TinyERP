import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus, Settings2 } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from '@/context/AuthContext';
import { canPerformAction } from '@/permissions/permissions';
import { useToast } from '@/context/ToastContext';
import {
  DataTable,
  DateTime,
  ErrorState,
  FilterBar,
  ModuleHeader,
  type DataTableColumn,
} from '@/components/erp';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Tabs } from '@/components/ui/Tabs';
import { staffApi } from '../api';
import { useDebounce, useListParams } from '../hooks/useDebounce';
import { PageSizeSelector, ReasonConfirmDialog } from '../components/StaffShared';
import { enumLabel, errorDescription } from '../utils';
import type {
  FeedbackResponse,
  QuestionResponse,
  QuestionTopic,
  QuestionVehicleType,
  ReadinessResponse,
  SkillResponse,
} from '../types';

export function TrainingPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { pushToast } = useToast();
  const canManageSkills = canPerformAction(user, 'manageSkills');

  const list = useListParams('training', { size: 20 });
  const activeTab = list.getParam('tab') || 'readiness';
  const debouncedQ = useDebounce(list.q, 300);

  const [handleFeedbackId, setHandleFeedbackId] = useState<string | null>(null);
  const [questionOpen, setQuestionOpen] = useState(false);
  const [editQuestion, setEditQuestion] = useState<QuestionResponse | null>(null);
  const [qCode, setQCode] = useState('');
  const [qType, setQType] = useState<QuestionVehicleType>('ANY');
  const [qTopic, setQTopic] = useState<QuestionTopic>('ROAD_SIGN');
  const [qText, setQText] = useState('');
  const [opt1, setOpt1] = useState('');
  const [opt2, setOpt2] = useState('');
  const [opt3, setOpt3] = useState('');
  const [opt4, setOpt4] = useState('');
  const [correct, setCorrect] = useState('1');
  const [explanation, setExplanation] = useState('');

  const readinessQuery = useQuery({
    queryKey: queryKeys.training.readiness({ page: list.page, size: list.size, ready: list.getParam('ready') }),
    queryFn: ({ signal }) =>
      staffApi.listMockReadiness(
        {
          ready: list.getParam('ready') === 'true' ? true : list.getParam('ready') === 'false' ? false : undefined,
          page: list.page,
          size: list.size,
        },
        signal,
      ),
    enabled: activeTab === 'readiness',
    placeholderData: (prev) => prev,
  });

  const feedbackQuery = useQuery({
    queryKey: queryKeys.training.feedback({ page: list.page, size: list.size, maxRating: list.getParam('maxRating') }),
    queryFn: ({ signal }) =>
      staffApi.listLessonFeedback(
        { maxRating: list.getParam('maxRating') || undefined, page: list.page, size: list.size },
        signal,
      ),
    enabled: activeTab === 'feedback',
    placeholderData: (prev) => prev,
  });

  const questionParams = useMemo(
    () => ({
      topic: list.getParam('topic') || undefined,
      q: debouncedQ || undefined,
      page: list.page,
      size: list.size,
      sort: list.sortParam,
    }),
    [list, debouncedQ],
  );

  const questionsQuery = useQuery({
    queryKey: queryKeys.training.questions(questionParams),
    queryFn: ({ signal }) => staffApi.listQuestions(questionParams, signal),
    enabled: activeTab === 'questions',
    placeholderData: (prev) => prev,
  });

  const skillsQuery = useQuery({
    queryKey: queryKeys.training.skills({ page: list.page, size: list.size }),
    queryFn: ({ signal }) => staffApi.listSkills({ page: list.page, size: list.size }, signal),
    enabled: activeTab === 'skills',
    placeholderData: (prev) => prev,
  });

  const handleFeedbackMutation = useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) => staffApi.handleLessonFeedback(id, note),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Feedback marked handled' });
      setHandleFeedbackId(null);
      void queryClient.invalidateQueries({ queryKey: ['training', 'feedback'] });
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Action failed', description: errorDescription(err) }),
  });

  const saveQuestionMutation = useMutation({
    mutationFn: () => {
      if (editQuestion) {
        return staffApi.updateQuestion(editQuestion.id, {
          vehicleType: qType,
          topic: qTopic,
          questionText: qText.trim(),
          option1: opt1.trim(),
          option2: opt2.trim(),
          option3: opt3.trim(),
          option4: opt4.trim(),
          correctOption: Number(correct),
          explanation: explanation.trim() || null,
          version: editQuestion.version,
        });
      }
      return staffApi.createQuestion({
        code: qCode.trim().toUpperCase(),
        vehicleType: qType,
        topic: qTopic,
        questionText: qText.trim(),
        option1: opt1.trim(),
        option2: opt2.trim(),
        option3: opt3.trim(),
        option4: opt4.trim(),
        correctOption: Number(correct),
        explanation: explanation.trim() || null,
      });
    },
    onSuccess: () => {
      pushToast({ tone: 'success', title: editQuestion ? 'Question updated' : 'Question added' });
      setQuestionOpen(false);
      setEditQuestion(null);
      void queryClient.invalidateQueries({ queryKey: ['training', 'questions'] });
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Save failed', description: errorDescription(err) }),
  });

  const readinessCols: DataTableColumn<ReadinessResponse>[] = [
    {
      key: 'learnerName',
      header: 'Learner',
      render: (r) => (
        <Link to={`/staff/learners/${r.learnerId}?tab=progress`} className="font-semibold text-indigo-800 hover:underline">
          {r.learnerName || r.learnerId}
        </Link>
      ),
    },
    { key: 'vehicleType', header: 'Type', render: (r) => enumLabel(r.vehicleType) },
    { key: 'mockReady', header: 'Ready', render: (r) => <Badge tone={r.mockReady ? 'success' : 'warning'}>{r.mockReady ? 'Ready' : 'Not Ready'}</Badge> },
    { key: 'lastScorePercent', header: 'Last Score', align: 'right', render: (r) => r.lastScorePercent !== null ? `${r.lastScorePercent}%` : '—' },
    { key: 'goodInARow', header: 'Streak', align: 'center', render: (r) => r.goodInARow },
    { key: 'testsTaken', header: 'Attempts', align: 'center', render: (r) => r.testsTaken },
  ];

  const feedbackCols: DataTableColumn<FeedbackResponse>[] = [
    { key: 'lessonOn', header: 'Date', render: (r) => <DateTime value={r.lessonOn} mode="dateOnly" /> },
    { key: 'learnerName', header: 'Learner', render: (r) => r.learnerName },
    { key: 'instructorName', header: 'Instructor', render: (r) => r.instructorName },
    { key: 'rating', header: 'Rating', render: (r) => <Badge tone={r.rating <= 2 ? 'danger' : r.rating === 3 ? 'warning' : 'success'}>{r.rating} / 5</Badge> },
    { key: 'comment', header: 'Comment', render: (r) => r.comment || '—' },
    {
      key: 'handled',
      header: 'Status',
      render: (r) =>
        r.handledAt ? (
          <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>Handled</Badge>
        ) : (
          <Button size="sm" variant="primary" onClick={() => setHandleFeedbackId(r.id)}>Handle</Button>
        ),
    },
  ];

  const questionCols: DataTableColumn<QuestionResponse>[] = [
    { key: 'code', header: 'Code', sortField: 'code', render: (r) => <span className="font-mono font-semibold">{r.code}</span> },
    { key: 'topic', header: 'Topic', sortField: 'topic', render: (r) => enumLabel(r.topic) },
    { key: 'vehicleType', header: 'Type', render: (r) => enumLabel(r.vehicleType) },
    { key: 'questionText', header: 'Question', render: (r) => r.questionText },
    { key: 'active', header: 'Active', render: (r) => <Badge tone={r.active ? 'success' : 'neutral'}>{r.active ? 'Active' : 'Inactive'}</Badge> },
  ];

  const skillCols: DataTableColumn<SkillResponse>[] = [
    { key: 'code', header: 'Code', render: (r) => <span className="font-mono">{r.code}</span> },
    { key: 'name', header: 'Skill', render: (r) => r.name },
    { key: 'vehicleType', header: 'Type', render: (r) => enumLabel(r.vehicleType) },
    { key: 'sortOrder', header: 'Order', align: 'center', render: (r) => r.sortOrder },
    { key: 'active', header: 'Status', render: (r) => <Badge tone={r.active ? 'success' : 'neutral'}>{r.active ? 'Active' : 'Inactive'}</Badge> },
  ];

  const openEditQuestion = (q: QuestionResponse) => {
    setEditQuestion(q);
    setQCode(q.code);
    setQType(q.vehicleType);
    setQTopic(q.topic);
    setQText(q.questionText);
    setOpt1(q.option1);
    setOpt2(q.option2);
    setOpt3(q.option3);
    setOpt4(q.option4);
    setCorrect(String(q.correctOption));
    setExplanation(q.explanation ?? '');
    setQuestionOpen(true);
  };

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="Training Progress"
        subtitle="Mock test readiness, learner feedback handling, and question bank administration"
        actions={
          <div className="flex flex-wrap gap-2">
            {canManageSkills && (
              <Button asChild variant="secondary" size="sm">
                <Link to="/owner/skills">
                  <Settings2 className="h-3.5 w-3.5" /> Manage Skills
                </Link>
              </Button>
            )}
            {activeTab === 'questions' && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setEditQuestion(null);
                  setQCode('');
                  setQText('');
                  setOpt1('');
                  setOpt2('');
                  setOpt3('');
                  setOpt4('');
                  setExplanation('');
                  setQuestionOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> New Question
              </Button>
            )}
          </div>
        }
      />

      <div className="rounded-lg border border-slate-200 bg-white shadow-xs">
        <Tabs
          activeId={activeTab}
          onChange={(tab) => list.updateParams({ tab, page: 0 })}
          items={[
            { id: 'readiness', label: 'Mock Readiness' },
            { id: 'feedback', label: 'Lesson Feedback' },
            { id: 'questions', label: 'Question Bank' },
            { id: 'skills', label: 'Skills Catalogue' },
          ]}
        />

        <div className="p-3">
          {activeTab === 'readiness' && (
            <>
              <FilterBar>
                <Select value={list.getParam('ready')} onChange={(e) => list.updateParams({ ready: e.target.value || null }, true)} className="w-auto min-w-36">
                  <option value="">All learners</option>
                  <option value="true">Mock ready</option>
                  <option value="false">Not ready yet</option>
                </Select>
                <PageSizeSelector size={list.size} onChange={list.setSize} />
              </FilterBar>
              {readinessQuery.isError && !readinessQuery.data ? <ErrorState error={readinessQuery.error} onRetry={() => void readinessQuery.refetch()} /> : (
                <DataTable columns={readinessCols} data={readinessQuery.data?.items ?? []} rowKey={(r) => `${r.learnerId}-${r.vehicleType}`} loading={readinessQuery.isLoading || readinessQuery.isFetching} pageInfo={readinessQuery.data} onPageChange={list.setPage} />
              )}
            </>
          )}

          {activeTab === 'feedback' && (
            <>
              <FilterBar>
                <Select value={list.getParam('maxRating')} onChange={(e) => list.updateParams({ maxRating: e.target.value || null }, true)} className="w-auto min-w-40">
                  <option value="">All ratings</option>
                  <option value="2">2 stars & below</option>
                  <option value="3">3 stars & below</option>
                </Select>
                <PageSizeSelector size={list.size} onChange={list.setSize} />
              </FilterBar>
              {feedbackQuery.isError && !feedbackQuery.data ? <ErrorState error={feedbackQuery.error} onRetry={() => void feedbackQuery.refetch()} /> : (
                <DataTable columns={feedbackCols} data={feedbackQuery.data?.items ?? []} rowKey={(r) => r.id} loading={feedbackQuery.isLoading || feedbackQuery.isFetching} pageInfo={feedbackQuery.data} onPageChange={list.setPage} />
              )}
            </>
          )}

          {activeTab === 'questions' && (
            <>
              <FilterBar search={list.q} onSearchChange={list.setQuery} searchPlaceholder="Search question text or code">
                <Select value={list.getParam('topic')} onChange={(e) => list.updateParams({ topic: e.target.value || null }, true)} className="w-auto min-w-36">
                  <option value="">All topics</option>
                  {(['ROAD_SIGN', 'TRAFFIC_RULE', 'SAFETY', 'LICENCE_RULE'] as QuestionTopic[]).map((t) => <option key={t} value={t}>{enumLabel(t)}</option>)}
                </Select>
                <PageSizeSelector size={list.size} onChange={list.setSize} />
              </FilterBar>
              {questionsQuery.isError && !questionsQuery.data ? <ErrorState error={questionsQuery.error} onRetry={() => void questionsQuery.refetch()} /> : (
                <DataTable columns={questionCols} data={questionsQuery.data?.items ?? []} rowKey={(r) => r.id} loading={questionsQuery.isLoading || questionsQuery.isFetching} onRowClick={openEditQuestion} sortField={list.sortField} sortDir={list.sortDir} onSortChange={list.setSort} pageInfo={questionsQuery.data} onPageChange={list.setPage} />
              )}
            </>
          )}

          {activeTab === 'skills' && (
            skillsQuery.isError && !skillsQuery.data ? <ErrorState error={skillsQuery.error} onRetry={() => void skillsQuery.refetch()} /> : (
              <DataTable columns={skillCols} data={skillsQuery.data?.items ?? []} rowKey={(r) => r.id} loading={skillsQuery.isLoading || skillsQuery.isFetching} pageInfo={skillsQuery.data} onPageChange={list.setPage} />
            )
          )}
        </div>
      </div>

      <ReasonConfirmDialog
        open={Boolean(handleFeedbackId)}
        onOpenChange={(o) => !o && setHandleFeedbackId(null)}
        title="Mark Feedback Handled?"
        description="Log what action staff took for this lesson feedback."
        reasonLabel="Handling note"
        confirmLabel="Mark Handled"
        tone="primary"
        loading={handleFeedbackMutation.isPending}
        onConfirm={(note) => { if (handleFeedbackId) handleFeedbackMutation.mutate({ id: handleFeedbackId, note }); }}
      />

      <Dialog open={questionOpen} onOpenChange={setQuestionOpen}>
        <DialogContent title={editQuestion ? `Edit Question ${editQuestion.code}` : 'New Question'} size="lg">
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Code" required><Input value={qCode} disabled={Boolean(editQuestion)} onChange={(e) => setQCode(e.target.value)} placeholder="RS_042" /></Field>
              <Field label="Vehicle Type"><Select value={qType} onChange={(e) => setQType(e.target.value as QuestionVehicleType)}><option value="ANY">Any</option><option value="CAR">Car</option><option value="SCOOTER">Scooter</option></Select></Field>
              <Field label="Topic"><Select value={qTopic} onChange={(e) => setQTopic(e.target.value as QuestionTopic)}><option value="ROAD_SIGN">Road Sign</option><option value="TRAFFIC_RULE">Traffic Rule</option><option value="SAFETY">Safety</option><option value="LICENCE_RULE">Licence Rule</option></Select></Field>
            </div>
            <Field label="Question Text" required><Textarea value={qText} onChange={(e) => setQText(e.target.value)} rows={2} /></Field>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Field label="Option 1" required><Input value={opt1} onChange={(e) => setOpt1(e.target.value)} /></Field>
              <Field label="Option 2" required><Input value={opt2} onChange={(e) => setOpt2(e.target.value)} /></Field>
              <Field label="Option 3" required><Input value={opt3} onChange={(e) => setOpt3(e.target.value)} /></Field>
              <Field label="Option 4" required><Input value={opt4} onChange={(e) => setOpt4(e.target.value)} /></Field>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Correct Option"><Select value={correct} onChange={(e) => setCorrect(e.target.value)}><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option></Select></Field>
              <Field label="Explanation" className="sm:col-span-2"><Input value={explanation} onChange={(e) => setExplanation(e.target.value)} /></Field>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setQuestionOpen(false)}>Cancel</Button>
              <Button variant="primary" loading={saveQuestionMutation.isPending} onClick={() => saveQuestionMutation.mutate()}>Save Question</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
