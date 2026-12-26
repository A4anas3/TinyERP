import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import { todayIst } from '@/lib/datetime';
import { queryKeys } from '@/lib/queryKeys';
import { useToast } from '@/context/ToastContext';
import {
  DataTable,
  DateTime,
  ErrorState,
  SearchBar,
  LoadingSkeleton,
  ModuleHeader,
} from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { CheckboxField, Field, Input, Select, Textarea } from '@/components/ui/field';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { staffApi } from '../api';
import { useListParams } from '../hooks/useDebounce';
import { LearnerCell, PageSizeSelector, StatusBadge } from '../components/StaffShared';
import { enumLabel, errorDescription } from '../utils';

const LICENCE_STAGES = {
  DOCS_PENDING: 'Documents pending',
  DOCS_COLLECTED: 'Documents collected',
  LL_APPLIED: 'LL applied',
  LL_TEST_BOOKED: 'LL test booked',
  LL_ISSUED: 'LL issued',
  DL_TEST_BOOKED: 'DL test booked',
  PASSED: 'Passed',
  DL_ISSUED: 'DL issued',
  RETEST_NEEDED: 'Retest needed',
  LL_EXPIRED: 'LL expired',
  CLOSED: 'Closed',
};

function CaseStage({ stage }) {
  const dot = {
    DOCS_PENDING: 'bg-amber-500',
    LL_TEST_BOOKED: 'bg-sky-500',
    DL_TEST_BOOKED: 'bg-sky-500',
    LL_ISSUED: 'bg-teal-600',
    DL_ISSUED: 'bg-teal-600',
    PASSED: 'bg-teal-600',
    RETEST_NEEDED: 'bg-rose-500',
    LL_EXPIRED: 'bg-rose-500',
  }[stage] ?? 'bg-slate-400';

  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium whitespace-nowrap text-slate-700">
      <span className={`size-2 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
      {LICENCE_STAGES[stage] ?? enumLabel(stage)}
    </span>
  );
}

function CaseAction({ item, today, showDates }) {
  const missing = item.missingDocuments ?? [];
  const bookedAt = item.stage === 'LL_TEST_BOOKED' ? item.llTestAt : item.dlTestAt;
  switch (item.stage) {
    case 'DOCS_PENDING':
      if (!missing.length) return 'Review documents';
      return (
        <span className="font-medium text-amber-800" title={missing.map(enumLabel).join(', ')}>
          {missing.length === 1 ? `Collect ${enumLabel(missing[0])}` : `Collect ${missing.length} documents`}
        </span>
      );
    case 'DOCS_COLLECTED':
      return 'Apply for LL';
    case 'LL_APPLIED':
      return 'Book LL test';
    case 'LL_TEST_BOOKED':
    case 'DL_TEST_BOOKED':
      return bookedAt ? <DateTime value={bookedAt} /> : 'Check test booking';
    case 'LL_ISSUED':
      if (item.llExpiresOn && item.llExpiresOn < today) return 'Review expired LL';
      if (!item.dlEligibleOn || !item.llExpiresOn) return 'Check DL eligibility';
      if (item.dlEligibleOn <= today) return 'Book DL test';
      return showDates ? 'Await DL eligibility' : <span>DL eligible <DateTime value={item.dlEligibleOn} mode="dateOnly" /></span>;
    case 'RETEST_NEEDED':
      return 'Arrange retest';
    case 'LL_EXPIRED':
      return 'Review expired LL';
    case 'PASSED':
      return 'Record DL details';
    case 'DL_ISSUED':
    case 'CLOSED':
      return <span className="text-muted-foreground">Complete</span>;
    default:
      return 'Review case';
  }
}

function LicenceToolbar({ list, activeTab, showDates, setShowDates }) {
  const [open, setOpen] = useState(false);
  const cases = activeTab === 'cases';
  const stage = list.getParam('stage');
  const expiry = list.getParam('expiringInDays');
  const status = list.getParam('testStatus');
  const filters = cases
    ? [['stage', LICENCE_STAGES[stage]], ['expiringInDays', expiry && `LL expiry within ${expiry} days`]]
    : [['testStatus', status && enumLabel(status)]];
  const activeFilters = filters.filter(([, value]) => value);

  return (
    <div className="space-y-2 p-2 sm:px-3 sm:py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={activeTab} onValueChange={(tab) => list.updateParams({ tab, page: 0 })} className="max-sm:w-full">
          <TabsList aria-label="Licence section" className="w-full gap-0 p-1">
            <TabsTrigger value="cases" className="flex-1 px-3 text-[13px] data-[state=active]:text-primary">Licence Cases</TabsTrigger>
            <TabsTrigger value="tests" className="flex-1 px-3 text-[13px] data-[state=active]:text-primary">RTO Tests</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex w-full items-center gap-2 sm:max-w-sm md:max-w-md">
          <SearchBar
            key={activeTab}
            value={cases ? list.q : list.getParam('testQ')}
            onChange={cases ? list.setQuery : value => list.updateParams({ testQ: value.trim() || null }, true)}
            placeholder={cases ? 'Search by learner name' : 'Search tests'}
            aria-label={cases ? 'Search by learner name' : 'Search RTO tests'}
            className="min-w-0"
          />
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button type="button" variant="secondary" className="sm:text-[13px]">
                <SlidersHorizontal aria-hidden="true" /> Filters
                {activeFilters.length > 0 && <span className="font-semibold text-primary">{activeFilters.length}</span>}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" aria-label="List filters" className="space-y-3" collisionPadding={10}>
              {cases ? (
                <>
                  <Field label="Licence stage" htmlFor="licence-stage">
                    <Select id="licence-stage" value={stage} onChange={e => list.updateParams({ stage: e.target.value }, true)}>
                      <option value="">All stages</option>
                      {Object.entries(LICENCE_STAGES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                    </Select>
                  </Field>
                  <Field label="LL expiry" htmlFor="licence-expiry">
                    <Select id="licence-expiry" value={expiry} onChange={e => list.updateParams({ expiringInDays: e.target.value }, true)}>
                      <option value="">Any expiry</option>
                      {[7, 30, 60].map(days => <option key={days} value={days}>Within {days} days</option>)}
                    </Select>
                  </Field>
                  <CheckboxField className="items-center [&>input]:mt-0" label="Show licence dates" checked={showDates}
                    onChange={e => setShowDates(e.target.checked)} />
                </>
              ) : (
                <Field label="Test status" htmlFor="test-status">
                  <Select id="test-status" value={status} onChange={e => list.updateParams({ testStatus: e.target.value }, true)}>
                    <option value="">All statuses</option>
                    {['BOOKED', 'PASSED', 'FAILED', 'ABSENT', 'RESCHEDULED', 'CANCELLED'].map(s => (
                      <option key={s} value={s}>{enumLabel(s)}</option>
                    ))}
                  </Select>
                </Field>
              )}
              <div className="flex justify-between gap-2">
                <Button size="sm" variant="ghost" onClick={() => list.updateParams(
                  cases ? { stage: null, expiringInDays: null } : { testStatus: null }, true,
                )}>Clear filters</Button>
                <Button size="sm" onClick={() => setOpen(false)}>Done</Button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>
      {activeFilters.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {activeFilters.map(([key, label]) => (
            <button key={key} type="button" className="inline-flex cursor-pointer items-center gap-2 rounded bg-accent px-2 py-1 text-xs font-medium text-primary hover:bg-indigo-100"
              aria-label={`Remove ${label} filter`} onClick={() => list.updateParams({ [key]: null }, true)}>
              {label} <X className="size-3.5" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function LicencePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const list = useListParams('licence', { size: 50, sortField: 'updatedAt', sortDir: 'desc' });
  const activeTab = list.getParam('tab') === 'tests' ? 'tests' : 'cases';
  const today = todayIst();
  const dateSort = ['dlEligibleOn', 'llExpiresOn'].includes(list.sortField);
  const showDates = list.getParam('dates') === 'true' || dateSort;
  const setShowDates = (enabled) => list.updateParams({
    dates: enabled ? 'true' : null,
    ...(!enabled && dateSort ? { sortField: null, sortDir: null } : {}),
  }, !enabled && dateSort);

  const [resultTest, setResultTest] = useState(null);
  const [resStatus, setResStatus] = useState('PASSED');
  const [resNote, setResNote] = useState('');
  const [llNumber, setLlNumber] = useState('');
  const [llIssuedOn, setLlIssuedOn] = useState('');

  const caseParams = {
    q: list.q || undefined,
    stage: list.getParam('stage') || undefined,
    expiringInDays: list.getParam('expiringInDays') || undefined,
    page: list.page,
    size: list.size,
    sort: list.sortParam,
  };

  const casesQuery = useQuery({
    queryKey: queryKeys.licenceCases.list(caseParams),
    queryFn: ({ signal }) => staffApi.listLicenceCases(caseParams, signal),
    enabled: activeTab === 'cases',
    placeholderData: (prev) => prev,
  });

  const testParams = {
    q: list.getParam('testQ') || undefined,
    status: list.getParam('testStatus') || undefined,
    page: list.page,
    size: list.size,
  };
  const testsQuery = useQuery({
    queryKey: queryKeys.rtoTests.list(testParams),
    queryFn: ({ signal }) => staffApi.listRtoTests(testParams, signal),
    enabled: activeTab === 'tests',
    placeholderData: (prev) => prev,
  });

  const resultMutation = useMutation({
    mutationFn: () =>
      staffApi.recordTestResult(resultTest.id, {
        status: resStatus,
        resultNote: resNote.trim() || null,
        llNumber: resultTest.testType === 'LEARNER_LICENCE' && resStatus === 'PASSED' ? llNumber.trim() || null : null,
        llIssuedOn: resultTest.testType === 'LEARNER_LICENCE' && resStatus === 'PASSED' ? llIssuedOn || null : null,
      }),
    onSuccess: (res) => {
      pushToast({
        tone: 'success',
        title: `Result recorded: ${enumLabel(res.status)}`,
        description: res.suggestedRetestDate ? `Suggested retest date: ${res.suggestedRetestDate}` : undefined,
      });
      setResultTest(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.rtoTests.all() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.licenceCases.all() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.today.staff() });
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Could not save result', description: errorDescription(err) }),
  });

  const caseCols = [
    {
      key: 'learnerName', header: 'Learner', sortField: 'learnerName',
      className: 'w-[22%]',
      render: (r) => (
        <>
          <p className="max-w-[20cqw] truncate font-semibold text-slate-900" title={r.learnerName}>{r.learnerName}</p>
          <p className="text-xs text-muted-foreground tabular-nums @min-[58rem]/list:hidden">{r.learnerPhone}</p>
          {showDates && (
            <p className="max-w-[22cqw] truncate text-xs text-muted-foreground @min-[58rem]/list:hidden" title={r.courseName}>
              {r.courseName || enumLabel(r.vehicleType)}
            </p>
          )}
        </>
      ),
    },
    {
      key: 'learnerPhone', header: 'Phone', className: 'w-[15%] @max-[58rem]/list:hidden',
      render: (r) => <span className="text-slate-600 tabular-nums">{r.learnerPhone}</span>,
    },
    {
      key: 'course', header: 'Course', className: showDates ? '@max-[58rem]/list:hidden' : 'w-[24%]',
      render: (r) => (
        <p className="max-w-[22cqw] truncate text-slate-700" title={r.courseName}>
          {r.courseName || enumLabel(r.vehicleType)}
        </p>
      ),
    },
    {
      key: 'stage', header: 'Stage', sortField: 'stage', className: 'w-[18%]',
      render: (r) => <CaseStage stage={r.stage} />,
    },
    ...(showDates ? [
      { key: 'dlEligibleOn', header: 'DL eligible', sortField: 'dlEligibleOn', render: (r) => <DateTime value={r.dlEligibleOn} mode="dateOnly" /> },
      { key: 'llExpiresOn', header: 'LL expiry', sortField: 'llExpiresOn', render: (r) => <DateTime value={r.llExpiresOn} mode="dateOnly" /> },
    ] : []),
    {
      key: 'next', header: 'Next step',
      render: (r) => (
        <div className="flex items-center justify-between gap-2 text-slate-700">
          <div>
            <CaseAction item={r} today={today} showDates={showDates} />
            {r.testVehicleCode && <p className="text-xs text-muted-foreground">Test car {r.testVehicleCode}</p>}
          </div>
          <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
        </div>
      ),
    },
  ];

  // Keep the current page actionable even while an older API is serving slot order.
  const testRows = [...(testsQuery.data?.items ?? [])].sort(
    (a, b) => Number(b.status === 'BOOKED') - Number(a.status === 'BOOKED'),
  );
  const recordResultButton = (test) => test.status === 'BOOKED' && (
    <Button
      size="sm"
      variant="primary"
      onClick={(event) => {
        event.stopPropagation();
        setResultTest(test);
        setResStatus('PASSED');
        setResNote('');
        setLlNumber('');
        setLlIssuedOn('');
      }}
    >
      Record Result
    </Button>
  );
  const testCols = [
    { key: 'learnerName', header: 'Learner', render: (r) => <span className="font-semibold">{r.learnerName}</span> },
    { key: 'testType', header: 'Test', render: (r) => `${enumLabel(r.testType)} #${r.attemptNo}` },
    { key: 'slotAt', header: 'Slot (IST)', render: (r) => <DateTime value={r.slotAt} /> },
    { key: 'rtoOffice', header: 'Office / Car', render: (r) => [r.rtoOffice, r.vehicleCode].filter(Boolean).join(' · ') || '—' },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'action', header: 'Action', align: 'right', render: recordResultButton },
  ];

  return (
    <div>
      <ModuleHeader
        compact
        title="Licence & RTO"
        count={activeTab === 'cases' ? casesQuery.data?.totalItems : testsQuery.data?.totalItems}
      />

      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-xs">
        <LicenceToolbar list={list} activeTab={activeTab} showDates={showDates} setShowDates={setShowDates} />
        {activeTab === 'cases' && (
          <>
            {casesQuery.isLoading && !casesQuery.data ? (
              <LoadingSkeleton rows={6} />
            ) : casesQuery.isError && !casesQuery.data ? (
              <ErrorState error={casesQuery.error} onRetry={() => void casesQuery.refetch()} />
            ) : (
              <DataTable
                compact
                columns={caseCols}
                data={casesQuery.data?.items ?? []}
                rowKey={(r) => r.id}
                loading={casesQuery.isFetching}
                emptyTitle="No licence cases yet"
                hasFilters={Boolean(caseParams.q || caseParams.stage || caseParams.expiringInDays)}
                onClearFilters={() => list.updateParams({ q: null, stage: null, expiringInDays: null }, true)}
                onRowClick={(r) => navigate(`/staff/licence/${r.id}`)}
                sortField={list.sortField}
                sortDir={list.sortDir}
                onSortChange={list.setSort}
                pageInfo={casesQuery.data}
                pageSizeControl={<PageSizeSelector size={list.size} onChange={list.setSize} />}
                onPageChange={list.setPage}
                mobileCardRender={(r) => (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <LearnerCell name={r.learnerName} phone={r.learnerPhone} />
                      <CaseStage stage={r.stage} />
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      {r.courseName || enumLabel(r.vehicleType)}
                      {r.testVehicleCode && ` · ${r.testVehicleCode}`}
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2 font-medium">
                      <CaseAction item={r} today={today} showDates={showDates} />
                      <ChevronRight className="size-4 text-slate-400" aria-hidden="true" />
                    </div>
                    {showDates && (
                      <div className="mt-1 flex flex-wrap gap-x-3">
                        {r.dlEligibleOn && <span>DL eligible <DateTime value={r.dlEligibleOn} mode="dateOnly" /></span>}
                        {r.llExpiresOn && <span>LL expiry <DateTime value={r.llExpiresOn} mode="dateOnly" /></span>}
                      </div>
                    )}
                  </>
                )}
              />
            )}
          </>
        )}

        {activeTab === 'tests' && (
          testsQuery.isError && !testsQuery.data ? (
            <ErrorState error={testsQuery.error} onRetry={() => void testsQuery.refetch()} />
          ) : (
            <DataTable
              compact
              columns={testCols}
              data={testRows}
              rowKey={(r) => r.id}
              loading={testsQuery.isLoading || testsQuery.isFetching}
              emptyTitle="No RTO tests yet"
              hasFilters={Boolean(testParams.q || testParams.status)}
              onClearFilters={() => list.updateParams({ testQ: null, testStatus: null }, true)}
              onRowClick={(r) => navigate(`/staff/licence/${r.licenceCaseId}`)}
              mobileCardRender={(r) => (
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold">{r.learnerName}</p>
                    <p>{enumLabel(r.testType)} #{r.attemptNo}</p>
                    <DateTime value={r.slotAt} />
                    <p className="truncate text-muted-foreground">{[r.rtoOffice, r.vehicleCode].filter(Boolean).join(' · ')}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StatusBadge status={r.status} />
                    {recordResultButton(r)}
                  </div>
                </div>
              )}
              pageInfo={testsQuery.data}
              pageSizeControl={<PageSizeSelector size={list.size} onChange={list.setSize} />}
              onPageChange={list.setPage}
            />
          )
        )}
      </div>

      <Dialog open={Boolean(resultTest)} onOpenChange={(o) => !o && setResultTest(null)}>
        <DialogContent
          title="Record RTO Test Result"
          description={resultTest && `${resultTest.learnerName} · ${enumLabel(resultTest.testType)} #${resultTest.attemptNo}`}
          size="sm"
        >
          <div className="space-y-3">
            <Field label="Outcome" required>
              <Select value={resStatus} onChange={(e) => setResStatus(e.target.value)}>
                <option value="PASSED">Passed</option>
                <option value="FAILED">Failed</option>
                <option value="ABSENT">Absent</option>
                <option value="CANCELLED">Cancelled</option>
              </Select>
            </Field>
            {resultTest?.testType === 'LEARNER_LICENCE' && resStatus === 'PASSED' && (
              <>
                <Field label="LL Number" required><Input value={llNumber} onChange={(e) => setLlNumber(e.target.value)} /></Field>
                <Field label="LL Issued On" required><Input type="date" value={llIssuedOn} onChange={(e) => setLlIssuedOn(e.target.value)} /></Field>
              </>
            )}
            <Field label="Note"><Textarea value={resNote} onChange={(e) => setResNote(e.target.value)} rows={2} /></Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setResultTest(null)}>Cancel</Button>
              <Button variant="primary" loading={resultMutation.isPending} onClick={() => resultMutation.mutate()}>Save Result</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
