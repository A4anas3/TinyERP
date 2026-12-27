import { useState } from 'react';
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
  SearchBar,
  ModuleHeader,
} from '@/components/erp';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { staffApi } from '../api';
import { useListParams } from '../hooks/useDebounce';
import { PageSizeSelector, ReasonConfirmDialog } from '../components/StaffShared';
import { enumLabel, errorDescription } from '../utils';

const sections = [
  { id: 'readiness', label: 'Mock Readiness', search: 'Search by name or phone', load: 'listMockReadiness' },
  { id: 'feedback', label: 'Lesson Feedback', search: 'Search learner, instructor or comment', load: 'listLessonFeedback' },
  { id: 'questions', label: 'Question Bank', search: 'Search question or code', load: 'listQuestions' },
  { id: 'skills', label: 'Skills Catalogue', search: 'Search skill or code', load: 'listSkills' },
];

function ReadinessStatus({ row }) {
  if (row.mockReady) return <Badge tone="success">Ready</Badge>;
  if (!row.testsTaken) return <span className="text-muted-foreground">Not started</span>;
  return <Badge tone="warning">Needs practice</Badge>;
}

function LearnerLink({ row }) {
  return (
    <Link to={`/staff/learners/${row.learnerId}?tab=progress`} className="font-semibold text-foreground hover:text-primary hover:underline">
      {row.learnerName || row.learnerId}
    </Link>
  );
}

export function TrainingPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { pushToast } = useToast();
  const canManageSkills = canPerformAction(user, 'manageSkills');

  const list = useListParams('training', { size: 20 });
  const section = sections.find(s => s.id === list.getParam('tab')) ?? sections[0];
  const activeTab = section.id;

  const [handleFeedbackId, setHandleFeedbackId] = useState(null);
  const [questionOpen, setQuestionOpen] = useState(false);
  const [editQuestion, setEditQuestion] = useState(null);
  const [qCode, setQCode] = useState('');
  const [qType, setQType] = useState('ANY');
  const [qTopic, setQTopic] = useState('ROAD_SIGN');
  const [qText, setQText] = useState('');
  const [opt1, setOpt1] = useState('');
  const [opt2, setOpt2] = useState('');
  const [opt3, setOpt3] = useState('');
  const [opt4, setOpt4] = useState('');
  const [correct, setCorrect] = useState('1');
  const [explanation, setExplanation] = useState('');

  const ready = list.getParam('ready');
  const maxRating = list.getParam('maxRating');
  const topic = list.getParam('topic');
  const filters = {
    readiness: {
      ready: ready === 'true' ? true : ready === 'false' ? false : undefined,
      attempted: ready === 'unstarted' ? false : ready === 'false' ? true : undefined,
    },
    feedback: { maxRating: maxRating || undefined },
    questions: { topic: topic || undefined, sort: list.sortParam },
    skills: {},
  };
  const params = { page: list.page, size: list.size, q: list.q || undefined, ...filters[activeTab] };
  const results = useQuery({
    queryKey: queryKeys.training[activeTab](params),
    queryFn: ({ signal }) => staffApi[section.load](params, signal),
    placeholderData: (previous, query) => query?.queryKey[1] === activeTab ? previous : undefined,
  });

  const handleFeedbackMutation = useMutation({
    mutationFn: ({ id, note }) => staffApi.handleLessonFeedback(id, note),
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

  const readinessCols = [
    { key: 'learnerName', header: 'Learner', render: (r) => <LearnerLink row={r} /> },
    { key: 'vehicleType', header: 'Vehicle', render: (r) => enumLabel(r.vehicleType) },
    { key: 'mockReady', header: 'Status', render: (r) => <ReadinessStatus row={r} /> },
    { key: 'lastScorePercent', header: 'Last score', align: 'right', render: (r) => r.lastScorePercent != null ? `${r.lastScorePercent}%` : '—' },
    { key: 'testsTaken', header: 'Attempts', align: 'right', render: (r) => r.testsTaken },
  ];

  const feedbackCols = [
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

  const questionCols = [
    { key: 'code', header: 'Code', sortField: 'code', render: (r) => <span className="font-mono font-semibold">{r.code}</span> },
    { key: 'topic', header: 'Topic', sortField: 'topic', render: (r) => enumLabel(r.topic) },
    { key: 'vehicleType', header: 'Type', render: (r) => enumLabel(r.vehicleType) },
    { key: 'questionText', header: 'Question', render: (r) => r.questionText },
    { key: 'active', header: 'Active', render: (r) => <Badge tone={r.active ? 'success' : 'neutral'}>{r.active ? 'Active' : 'Inactive'}</Badge> },
  ];

  const skillCols = [
    { key: 'code', header: 'Code', render: (r) => <span className="font-mono">{r.code}</span> },
    { key: 'name', header: 'Skill', render: (r) => r.name },
    { key: 'vehicleType', header: 'Type', render: (r) => enumLabel(r.vehicleType) },
    { key: 'sortOrder', header: 'Order', align: 'center', render: (r) => r.sortOrder },
    { key: 'active', header: 'Status', render: (r) => <Badge tone={r.active ? 'success' : 'neutral'}>{r.active ? 'Active' : 'Inactive'}</Badge> },
  ];

  const openEditQuestion = (q) => {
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

  const table = {
    readiness: {
      columns: readinessCols,
      rowKey: r => `${r.learnerId}-${r.vehicleType}`,
      mobileCardRender: r => (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <LearnerLink row={r} />
            <p className="mt-1 text-muted-foreground">
              {enumLabel(r.vehicleType)} · {r.testsTaken} {r.testsTaken === 1 ? 'attempt' : 'attempts'}
              {r.lastScorePercent != null && ` · Last score ${r.lastScorePercent}%`}
            </p>
          </div>
          <ReadinessStatus row={r} />
        </div>
      ),
      filter: 'ready',
    },
    feedback: { columns: feedbackCols, filter: 'maxRating' },
    questions: { columns: questionCols, filter: 'topic' },
    skills: { columns: skillCols },
  }[activeTab];
  const filterValue = table.filter ? list.getParam(table.filter) : '';
  const changeFilter = e => list.updateParams({ [table.filter]: e.target.value }, true);

  return (
    <div>
      <ModuleHeader
        compact
        title="Training Progress"
        count={results.data?.totalItems}
        actions={
          <div className="flex flex-wrap gap-2">
            {activeTab === 'skills' && canManageSkills && (
              <Button asChild variant="secondary" size="sm">
                <Link to="/owner/skills" state={{ returnSearch: list.searchParams.toString() }}>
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

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 p-2 sm:px-3 sm:py-2.5">
          <Tabs
            value={activeTab}
            onValueChange={tab => list.updateParams({ tab, page: 0, q: null })}
            className="min-w-0 max-sm:w-full"
          >
            <TabsList aria-label="Training section" className="gap-0 max-sm:grid max-sm:w-full max-sm:grid-cols-2">
              {sections.map(({ id, label }) => (
                <TabsTrigger key={id} value={id} className="px-2.5 data-[state=active]:text-primary sm:text-[13px]">
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="flex w-full flex-wrap items-center gap-2 sm:max-w-md sm:flex-1 sm:min-w-[22rem]">
            <SearchBar
              key={activeTab}
              value={list.q}
              onChange={value => { if (value.trim() !== list.q) list.setQuery(value); }}
              debounceMs={300}
              aria-label={section.search}
              placeholder={section.search}
              className="min-w-48"
            />
            {activeTab === 'readiness' && (
              <Select aria-label="Readiness status" value={ready} onChange={changeFilter} className="sm:w-auto sm:text-[13px]">
                <option value="">All learners</option>
                <option value="unstarted">Not started</option>
                <option value="false">Needs practice</option>
                <option value="true">Ready</option>
              </Select>
            )}
            {activeTab === 'feedback' && (
              <Select aria-label="Rating" value={maxRating} onChange={changeFilter} className="sm:w-auto sm:text-[13px]">
                <option value="">All ratings</option>
                <option value="2">2 stars &amp; below</option>
                <option value="3">3 stars &amp; below</option>
              </Select>
            )}
            {activeTab === 'questions' && (
              <Select aria-label="Topic" value={topic} onChange={changeFilter} className="sm:w-auto sm:text-[13px]">
                <option value="">All topics</option>
                {['ROAD_SIGN', 'TRAFFIC_RULE', 'SAFETY', 'LICENCE_RULE'].map(t => <option key={t} value={t}>{enumLabel(t)}</option>)}
              </Select>
            )}
          </div>
        </div>
        {results.isError && !results.data ? (
          <ErrorState error={results.error} onRetry={() => void results.refetch()} />
        ) : (
          <DataTable
            compact
            columns={table.columns}
            rowKey={table.rowKey ?? (r => r.id)}
            mobileCardRender={table.mobileCardRender}
            data={results.data?.items ?? []}
            loading={results.isFetching}
            hasFilters={Boolean(list.q || filterValue)}
            onClearFilters={() => list.updateParams({ q: null, ...(table.filter && { [table.filter]: null }) }, true)}
            onRowClick={activeTab === 'questions' ? openEditQuestion : undefined}
            sortField={list.sortField}
            sortDir={list.sortDir}
            onSortChange={list.setSort}
            pageInfo={results.data}
            pageSizeControl={<PageSizeSelector size={list.size} onChange={list.setSize} />}
            onPageChange={list.setPage}
          />
        )}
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
              <Field label="Vehicle Type"><Select value={qType} onChange={(e) => setQType(e.target.value)}><option value="ANY">Any</option><option value="CAR">Car</option><option value="SCOOTER">Scooter</option></Select></Field>
              <Field label="Topic"><Select value={qTopic} onChange={(e) => setQTopic(e.target.value)}><option value="ROAD_SIGN">Road Sign</option><option value="TRAFFIC_RULE">Traffic Rule</option><option value="SAFETY">Safety</option><option value="LICENCE_RULE">Licence Rule</option></Select></Field>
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
