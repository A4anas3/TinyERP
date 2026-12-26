import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import { readViewPref, writeViewPref } from '@/lib/viewPrefs';
import { useToast } from '@/context/ToastContext';
import {
  DataTable,
  DateTime,
  ErrorState,
  FilterBar,
  Kanban,
  LoadingSkeleton,
  ModuleHeader,
  Pagination,
} from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Tabs } from '@/components/ui/tabs';
import { staffApi } from '../api';
import { useListParams } from '../hooks/useDebounce';
import { PageSizeSelector, StatusBadge } from '../components/StaffShared';
import { enumLabel, errorDescription } from '../utils';

const LICENCE_STAGES = [
  { key: 'DOCS_PENDING', label: 'Docs Pending', tone: 'warning' },
  { key: 'DOCS_COLLECTED', label: 'Docs Collected', tone: 'primary' },
  { key: 'LL_APPLIED', label: 'LL Applied', tone: 'primary' },
  { key: 'LL_TEST_BOOKED', label: 'LL Test Booked', tone: 'warning' },
  { key: 'LL_ISSUED', label: 'LL Issued', tone: 'primary' },
  { key: 'DL_TEST_BOOKED', label: 'DL Test Booked', tone: 'warning' },
  { key: 'PASSED', label: 'Passed', tone: 'success' },
  { key: 'DL_ISSUED', label: 'DL Issued', tone: 'success' },
  { key: 'RETEST_NEEDED', label: 'Retest Needed', tone: 'danger' },
  { key: 'LL_EXPIRED', label: 'LL Expired', tone: 'danger' },
  { key: 'CLOSED', label: 'Closed', tone: 'neutral' },
];

export function LicencePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const list = useListParams('licence', { size: 50, sortField: 'updatedAt', sortDir: 'desc' });
  const activeTab = list.getParam('tab') || 'cases';
  const [view, setView] = useState(() => readViewPref('licence:view', 'kanban'));

  const [resultTest, setResultTest] = useState(null);
  const [resStatus, setResStatus] = useState('PASSED');
  const [resNote, setResNote] = useState('');
  const [llNumber, setLlNumber] = useState('');
  const [llIssuedOn, setLlIssuedOn] = useState('');

  const caseParams = useMemo(
    () => ({
      q: list.q || undefined,
      stage: list.getParam('stage') || undefined,
      expiringInDays: list.getParam('expiringInDays') || undefined,
      page: list.page,
      size: list.size,
      sort: list.sortParam,
    }),
    [list],
  );

  const casesQuery = useQuery({
    queryKey: queryKeys.licenceCases.list(caseParams),
    queryFn: ({ signal }) => staffApi.listLicenceCases(caseParams, signal),
    enabled: activeTab === 'cases',
    placeholderData: (prev) => prev,
  });

  const testsQuery = useQuery({
    queryKey: queryKeys.rtoTests.list({ page: list.page, size: list.size, status: list.getParam('testStatus') }),
    queryFn: ({ signal }) =>
      staffApi.listRtoTests(
        { status: list.getParam('testStatus') || undefined, page: list.page, size: list.size },
        signal,
      ),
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

  const handleViewChange = (next) => {
    setView(next);
    writeViewPref('licence:view', next);
  };

  const caseCols = [
    { key: 'learnerName', header: 'Learner', sortField: 'learnerName', render: (r) => <div><p className="font-semibold text-black">{r.learnerName}</p><p className="text-xs text-slate-600">{r.learnerPhone}</p></div> },
    { key: 'vehicleType', header: 'Type', render: (r) => enumLabel(r.vehicleType) },
    { key: 'stage', header: 'Stage', sortField: 'stage', render: (r) => <StatusBadge status={r.stage} /> },
    { key: 'dlEligibleOn', header: 'DL Eligible', sortField: 'dlEligibleOn', render: (r) => <DateTime value={r.dlEligibleOn} mode="dateOnly" /> },
    { key: 'llExpiresOn', header: 'LL Expiry', sortField: 'llExpiresOn', render: (r) => <DateTime value={r.llExpiresOn} mode="dateOnly" /> },
    { key: 'testVehicleCode', header: 'Test Car', render: (r) => r.testVehicleCode || 'â€”' },
  ];

  const testCols = [
    { key: 'slotAt', header: 'Slot (IST)', sortField: 'slotAt', render: (r) => <DateTime value={r.slotAt} mode="datetime" /> },
    { key: 'learnerName', header: 'Learner', sortField: 'learnerName', render: (r) => r.learnerName },
    { key: 'testType', header: 'Test', render: (r) => `${enumLabel(r.testType)} #${r.attemptNo}` },
    { key: 'rtoOffice', header: 'Office', render: (r) => r.rtoOffice || 'â€”' },
    { key: 'vehicleCode', header: 'Car', render: (r) => r.vehicleCode || 'None' },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (r) =>
        r.status === 'BOOKED' ? (
          <Button size="sm" variant="primary" onClick={(e) => { e.stopPropagation(); setResultTest(r); setResStatus('PASSED'); setResNote(''); setLlNumber(''); setLlIssuedOn(''); }}>
            Record Result
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="Licence & RTO"
        subtitle="Track every learner from document collection to DL issued, waiting periods, and test cars"
        count={activeTab === 'cases' ? casesQuery.data?.totalItems : testsQuery.data?.totalItems}
        views={activeTab === 'cases' ? ['kanban', 'list'] : undefined}
        activeView={activeTab === 'cases' ? view : undefined}
        onViewChange={handleViewChange}
      />

      <div className="rounded-lg border border-slate-200 bg-white shadow-xs">
        <Tabs
          activeId={activeTab}
          onChange={(tab) => list.updateParams({ tab, page: 0 })}
          items={[
            { id: 'cases', label: 'Licence Cases' },
            { id: 'tests', label: 'RTO Tests' },
          ]}
        />
        <div className="p-3">
          {activeTab === 'cases' && (
            <>
              <FilterBar search={list.q} onSearchChange={list.setQuery} searchPlaceholder="Search by learner name">
                <Select value={list.getParam('stage')} onChange={(e) => list.updateParams({ stage: e.target.value || null }, true)} className="w-auto min-w-40">
                  <option value="">All stages</option>
                  {LICENCE_STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </Select>
                <Select value={list.getParam('expiringInDays')} onChange={(e) => list.updateParams({ expiringInDays: e.target.value || null }, true)} className="w-auto min-w-40">
                  <option value="">Any expiry</option>
                  <option value="7">Expiring in 7 days</option>
                  <option value="30">Expiring in 30 days</option>
                  <option value="60">Expiring in 60 days</option>
                </Select>
                <PageSizeSelector size={list.size} onChange={list.setSize} />
              </FilterBar>
              {casesQuery.isLoading && !casesQuery.data ? <LoadingSkeleton rows={6} /> :
              casesQuery.isError && !casesQuery.data ? <ErrorState error={casesQuery.error} onRetry={() => void casesQuery.refetch()} /> :
              view === 'kanban' ? (
                <>
                  {casesQuery.data && (
                    <Pagination page={casesQuery.data.page} pageSize={casesQuery.data.size}
                      totalItems={casesQuery.data.totalItems} totalPages={casesQuery.data.totalPages}
                      itemCount={casesQuery.data.items.length} onPageChange={list.setPage} className="mb-3" />
                  )}
                  {!casesQuery.data?.items.length ? <p role="status">No matching licence cases.</p> : (
                    <Kanban
                      className="flex-wrap items-start [&>section]:w-full sm:[&>section]:w-80"
                      columns={LICENCE_STAGES.filter(st => !caseParams.stage || st.key === caseParams.stage).map((st) => ({
                        key: st.key,
                        label: st.label,
                        tone: st.tone,
                        items: (casesQuery.data?.items ?? []).filter((c) => c.stage === st.key),
                        countIsPageLocal: (casesQuery.data?.totalPages ?? 0) > 1,
                      })).filter(column => !caseParams.q || column.items.length > 0)}
                      itemKey={(c) => c.id}
                      onOpenItem={(c) => navigate(`/staff/licence/${c.id}`)}
                      renderCard={(c) => ({
                        title: c.learnerName,
                        subtitle: `${enumLabel(c.vehicleType)} Â· ${c.courseName || 'Licence'}`,
                        dateLabel: c.stage === 'LL_TEST_BOOKED' && c.llTestAt
                          ? <>LL test Â· <DateTime value={c.llTestAt} /></>
                          : c.stage === 'DL_TEST_BOOKED' && c.dlTestAt
                            ? <>DL test Â· <DateTime value={c.dlTestAt} /></>
                            : c.llExpiresOn ? `LL expiry Â· ${c.llExpiresOn}` : undefined,
                        nextAction: c.missingDocuments.length ? `Collect ${c.missingDocuments.map(enumLabel).join(', ')}` : undefined,
                      })}
                    />
                  )}
                </>
              ) : (
                <DataTable columns={caseCols} data={casesQuery.data?.items ?? []} rowKey={(r) => r.id} loading={casesQuery.isFetching} onRowClick={(r) => navigate(`/staff/licence/${r.id}`)} sortField={list.sortField} sortDir={list.sortDir} onSortChange={list.setSort} pageInfo={casesQuery.data} onPageChange={list.setPage} />
              )}
            </>
          )}

          {activeTab === 'tests' && (
            <>
              <FilterBar>
                <Select value={list.getParam('testStatus')} onChange={(e) => list.updateParams({ testStatus: e.target.value || null }, true)} className="w-auto min-w-36">
                  <option value="">All statuses</option>
                  {(['BOOKED', 'PASSED', 'FAILED', 'ABSENT', 'RESCHEDULED', 'CANCELLED']).map((s) => <option key={s} value={s}>{enumLabel(s)}</option>)}
                </Select>
                <PageSizeSelector size={list.size} onChange={list.setSize} />
              </FilterBar>
              {testsQuery.isError && !testsQuery.data ? <ErrorState error={testsQuery.error} onRetry={() => void testsQuery.refetch()} /> : (
                <DataTable columns={testCols} data={testsQuery.data?.items ?? []} rowKey={(r) => r.id} loading={testsQuery.isLoading || testsQuery.isFetching} onRowClick={(r) => navigate(`/staff/licence/${r.licenceCaseId}`)} pageInfo={testsQuery.data} onPageChange={list.setPage} />
              )}
            </>
          )}
        </div>
      </div>

      <Dialog open={Boolean(resultTest)} onOpenChange={(o) => !o && setResultTest(null)}>
        <DialogContent title="Record RTO Test Result" size="sm">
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
