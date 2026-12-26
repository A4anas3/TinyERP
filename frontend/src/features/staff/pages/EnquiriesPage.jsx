import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { readViewPref, writeViewPref } from '@/lib/viewPrefs';
import { useToast } from '@/context/ToastContext';
import {
  DataTable,
  DateTime,
  ErrorState,
  FilterBar,
  Kanban,
  Pagination,
  LoadingSkeleton,
  ModuleHeader,
  StaleBanner,
} from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { CheckboxField, Field, Input, Select } from '@/components/ui/field';
import { staffApi } from '../api';
import { useDebounce, useListParams } from '../hooks/useDebounce';
import { PageSizeSelector, StatusBadge } from '../components/StaffShared';
import { datetimeLocalToIstIso, enumLabel, errorDescription, extractFieldErrors, focusFirstInvalidField } from '../utils';

const ENQUIRY_STAGES = [
  { key: 'NEW', label: 'New', tone: 'primary' },
  { key: 'CONTACTED', label: 'Contacted', tone: 'info' },
  { key: 'TRIAL_BOOKED', label: 'Trial Booked', tone: 'warning' },
  { key: 'TRIAL_DONE', label: 'Trial Done', tone: 'neutral' },
  { key: 'CONVERTED', label: 'Converted', tone: 'success' },
  { key: 'LOST', label: 'Lost', tone: 'danger' },
];

const INITIAL_FORM = {
  fullName: '',
  phone: '',
  email: '',
  dateOfBirth: '',
  enquirerName: '',
  enquirerRelation: '',
  enquirerPhone: '',
  source: 'CALL',
  vehicleType: 'CAR',
  courseCode: '',
  hasLearnerLicence: false,
  preferredDays: [],
  preferredTimeFrom: '',
  preferredTimeTo: '',
  pickupRequired: false,
  pickupAddress: '',
  pickupArea: '',
  wantsWomanInstructor: false,
  trialRequested: false,
  nextFollowUpAt: '',
  assignedToEmail: '',
};

export function EnquiriesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const formRef = useRef(null);

  const list = useListParams('enquiries', { size: 20, sortField: 'createdAt', sortDir: 'desc' });
  const statusFilter = list.getParam('status');
  const followUpDueFilter = list.getParam('followUpDue') === 'true';

  const [view, setView] = useState(() =>
    readViewPref('enquiries:view', 'kanban'),
  );
  const [groupBy, setGroupBy] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState({});

  const debouncedQuery = useDebounce(list.q, 300);
  const debouncedDupCheck = useDebounce(form.phone || form.fullName, 300);

  const queryParams = useMemo(
    () => ({
      status: statusFilter || undefined,
      q: debouncedQuery || undefined,
      followUpDue: followUpDueFilter || undefined,
      page: list.page,
      size: list.size,
      sort: list.sortParam,
    }),
    [statusFilter, debouncedQuery, followUpDueFilter, list.page, list.size, list.sortParam],
  );

  const enquiriesQuery = useQuery({
    queryKey: queryKeys.enquiries.list(queryParams),
    queryFn: ({ signal }) => staffApi.listEnquiries(queryParams, signal),
    placeholderData: (prev) => prev,
  });

  const coursesQuery = useQuery({
    queryKey: queryKeys.courses.list(true),
    queryFn: ({ signal }) => staffApi.listCourses(true, signal),
  });

  const dupSearchQuery = useQuery({
    queryKey: queryKeys.search.query(debouncedDupCheck),
    queryFn: ({ signal }) => staffApi.quickSearch(debouncedDupCheck, signal),
    enabled: createOpen && debouncedDupCheck.trim().length >= 3,
  });

  const createMutation = useMutation({
    mutationFn: (payload) => staffApi.createEnquiry(payload),
    onSuccess: (created) => {
      pushToast({ tone: 'success', title: 'Enquiry created', description: `${created.enquiryNo} saved.` });
      void queryClient.invalidateQueries({ queryKey: queryKeys.enquiries.all() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.today.staff() });
      setCreateOpen(false);
      setForm(INITIAL_FORM);
      setFieldErrors({});
      navigate(`/staff/enquiries/${created.id}`);
    },
    onError: (err) => {
      const mapped = extractFieldErrors(err);
      setFieldErrors(mapped);
      focusFirstInvalidField(formRef.current, mapped);
      pushToast({ tone: 'error', title: 'Could not create enquiry', description: errorDescription(err) });
    },
  });

  const handleViewChange = (next) => {
    setView(next);
    writeViewPref('enquiries:view', next);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.fullName.trim()) errs.fullName = 'Learner name is required.';
    if (!form.phone.trim()) errs.phone = 'Phone number is required.';
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      focusFirstInvalidField(formRef.current, errs);
      return;
    }
    setFieldErrors({});
    createMutation.mutate({
      ...form,
      fullName: form.fullName.trim(),
      phone: form.phone.trim(),
      email: form.email?.trim() || null,
      dateOfBirth: form.dateOfBirth || null,
      enquirerName: form.enquirerName?.trim() || null,
      enquirerRelation: form.enquirerRelation?.trim() || null,
      enquirerPhone: form.enquirerPhone?.trim() || null,
      courseCode: form.courseCode || null,
      preferredTimeFrom: form.preferredTimeFrom || null,
      preferredTimeTo: form.preferredTimeTo || null,
      pickupAddress: form.pickupAddress?.trim() || null,
      pickupArea: form.pickupArea?.trim() || null,
      nextFollowUpAt: form.nextFollowUpAt ? datetimeLocalToIstIso(form.nextFollowUpAt) : null,
      assignedToEmail: form.assignedToEmail?.trim() || null,
    });
  };

  const chips = [];
  if (statusFilter) {
    chips.push({
      key: 'status',
      label: 'Status',
      value: enumLabel(statusFilter),
      onRemove: () => list.updateParams({ status: null }, true),
    });
  }
  if (followUpDueFilter) {
    chips.push({
      key: 'followUpDue',
      label: 'Follow-up',
      value: 'Due today / overdue',
      onRemove: () => list.updateParams({ followUpDue: null }, true),
    });
  }

  const columns = [
    {
      key: 'enquiryNo',
      header: 'Enquiry #',
      sortField: 'enquiryNo',
      render: (r) => <span className="font-mono font-semibold text-indigo-800">{r.enquiryNo}</span>,
    },
    {
      key: 'fullName',
      header: 'Learner',
      sortField: 'fullName',
      render: (r) => (
        <div>
          <p className="font-semibold text-black">{r.fullName}</p>
          <p className="text-xs text-slate-600">{r.phone}</p>
        </div>
      ),
    },
    {
      key: 'course',
      header: 'Course / Type',
      render: (r) => (
        <span>{r.courseName || enumLabel(r.vehicleType)}</span>
      ),
    },
    {
      key: 'source',
      header: 'Source',
      render: (r) => enumLabel(r.source),
    },
    {
      key: 'status',
      header: 'Status',
      sortField: 'status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'nextFollowUpAt',
      header: 'Next Follow-up',
      sortField: 'nextFollowUpAt',
      render: (r) => <DateTime value={r.nextFollowUpAt} mode="datetime" highlightOverdue />,
    },
    {
      key: 'assignedToEmail',
      header: 'Owner',
      hideOnCard: true,
      render: (r) => r.assignedToEmail || 'Unassigned',
    },
  ];

  const items = enquiriesQuery.data?.items ?? [];
  const visibleStages = statusFilter
    ? ENQUIRY_STAGES.filter(stage => stage.key === statusFilter)
    : ENQUIRY_STAGES;
  const pageColumns = visibleStages.map((stage) => ({
    key: stage.key,
    label: stage.label,
    tone: stage.tone,
    items: items.filter((it) => it.status === stage.key),
    countIsPageLocal: (enquiriesQuery.data?.totalPages ?? 0) > 1,
  }));
  // Pagination happens before grouping. Only show stages represented on this page.
  const kanbanColumns = pageColumns.filter(column => column.items.length > 0);

  return (
    <div>
      <ModuleHeader
        title="Enquiries"
        subtitle="Capture leads, schedule trials, log follow-ups, and convert without retyping"
        count={enquiriesQuery.data?.totalItems}
        newLabel="New Enquiry"
        onNew={() => setCreateOpen(true)}
        views={['kanban', 'list']}
        activeView={view}
        onViewChange={handleViewChange}
      />

      {enquiriesQuery.isError && enquiriesQuery.data && (
        <div className="mb-3">
          <StaleBanner onRefresh={() => void enquiriesQuery.refetch()} refreshing={enquiriesQuery.isFetching} />
        </div>
      )}

      <FilterBar
        search={list.q}
        onSearchChange={list.setQuery}
        searchPlaceholder="Search name, phone, enquiry #"
        chips={chips}
        onClearAll={() => list.updateParams({ status: null, followUpDue: null, q: null }, true)}
        groupByOptions={
          view === 'list'
            ? [
                { value: 'status', label: 'Status' },
                { value: 'source', label: 'Source' },
                { value: 'vehicleType', label: 'Vehicle Type' },
              ]
            : undefined
        }
        groupBy={groupBy}
        onGroupByChange={setGroupBy}
        localGroupingNote
      >
        <Select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => list.updateParams({ status: e.target.value || null }, true)}
          className="w-auto min-w-36"
        >
          <option value="">All statuses</option>
          {ENQUIRY_STAGES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </Select>
        <CheckboxField
          label="Follow-up due"
          checked={followUpDueFilter}
          onChange={(e) => list.updateParams({ followUpDue: e.target.checked ? 'true' : null }, true)}
        />
        <PageSizeSelector size={list.size} onChange={list.setSize} />
      </FilterBar>

      {enquiriesQuery.isLoading && !enquiriesQuery.data ? (
        <LoadingSkeleton rows={6} />
      ) : enquiriesQuery.isError && !enquiriesQuery.data ? (
        <ErrorState error={enquiriesQuery.error} onRetry={() => void enquiriesQuery.refetch()} />
      ) : view === 'kanban' ? (
        <div className="space-y-3">
          {(enquiriesQuery.data?.totalPages ?? 0) > 1 && (
            <Pagination
              page={enquiriesQuery.data.page}
              pageSize={enquiriesQuery.data.size}
              totalItems={enquiriesQuery.data.totalItems}
              totalPages={enquiriesQuery.data.totalPages}
              itemCount={items.length}
              onPageChange={list.setPage}
            />
          )}
          {kanbanColumns.length === 0 ? (
            <p role="status" className="p-6 text-center text-slate-600">
              {enquiriesQuery.isFetching ? 'Loading enquiries...' : 'No enquiries match these filters.'}
            </p>
          ) : (
            <Kanban
              className={kanbanColumns.length === 1
                ? '[&>section]:w-full [&>section>div]:grid sm:[&>section>div]:grid-cols-2 xl:[&>section>div]:grid-cols-3 [&>section>div]:content-start'
                : 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] items-start [&>section]:w-full [&>section]:min-w-0'}
              columns={kanbanColumns}
              itemKey={(item) => item.id}
              onOpenItem={(item) => navigate(`/staff/enquiries/${item.id}`)}
              renderCard={(item) => ({
                title: item.fullName,
                subtitle: `${item.enquiryNo} · ${item.phone}`,
                owner: item.assignedToEmail ?? undefined,
                dateLabel: item.nextFollowUpAt ? undefined : enumLabel(item.source),
                nextAction: item.lastNote ?? (item.trialAt ? 'Trial scheduled' : undefined),
                badges: (
                  <>
                    <StatusBadge status={item.vehicleType} />
                    {item.courseName && <StatusBadge status="ACTIVE" label={item.courseName} />}
                  </>
                ),
                meta: item.nextFollowUpAt ? (
                  <DateTime value={item.nextFollowUpAt} mode="datetime" highlightOverdue />
                ) : null,
              })}
            />
          )}
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={items}
          rowKey={(r) => r.id}
          loading={enquiriesQuery.isFetching}
          hasFilters={Boolean(statusFilter || followUpDueFilter || list.q)}
          onClearFilters={() => list.updateParams({ status: null, followUpDue: null, q: null }, true)}
          onRowClick={(r) => navigate(`/staff/enquiries/${r.id}`)}
          sortField={list.sortField}
          sortDir={list.sortDir}
          onSortChange={list.setSort}
          pageInfo={enquiriesQuery.data}
          onPageChange={list.setPage}
          groupBy={
            groupBy
              ? (row) => String((row)[groupBy] ?? 'Unspecified')
              : undefined
          }
          groupByLabel="This page"
        />
      )}

      {/* New Enquiry Dialog with duplicate quick-search */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent
          title="New Enquiry"
          description="Check for existing learners or enquiries before creating a duplicate."
          size="lg"
        >
          <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
            {dupSearchQuery.data && dupSearchQuery.data.length > 0 && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                <p className="flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="h-4 w-4 text-amber-700" aria-hidden="true" />
                  Possible existing matches found:
                </p>
                <ul className="mt-1.5 space-y-1">
                  {dupSearchQuery.data.slice(0, 5).map((match) => (
                    <li key={`${match.type}-${match.id}`} className="flex items-center justify-between gap-2">
                      <span>
                        <strong>{match.name}</strong> ({match.phone || 'no phone'}) — {match.type}
                      </span>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        onClick={() => {
                          setCreateOpen(false);
                          navigate(
                            match.type === 'LEARNER'
                              ? `/staff/learners/${match.id}`
                              : `/staff/enquiries/${match.id}`,
                          );
                        }}
                      >
                        Open
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Learner Full Name" required error={fieldErrors.fullName}>
                <Input
                  name="fullName"
                  value={form.fullName}
                  onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                  hasError={Boolean(fieldErrors.fullName)}
                />
              </Field>
              <Field label="Learner Phone" required error={fieldErrors.phone}>
                <Input
                  name="phone"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  hasError={Boolean(fieldErrors.phone)}
                />
              </Field>
              <Field label="Email" error={fieldErrors.email}>
                <Input
                  name="email"
                  type="email"
                  value={form.email ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                />
              </Field>
              <Field label="Date of Birth" error={fieldErrors.dateOfBirth}>
                <Input
                  name="dateOfBirth"
                  type="date"
                  value={form.dateOfBirth ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
                />
              </Field>
              <Field label="Source" required>
                <Select
                  name="source"
                  value={form.source}
                  onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
                >
                  {(['CALL', 'WALK_IN', 'WHATSAPP', 'WEBSITE', 'REFERRAL']).map((s) => (
                    <option key={s} value={s}>{enumLabel(s)}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Vehicle Type" required>
                <Select
                  name="vehicleType"
                  value={form.vehicleType}
                  onChange={(e) => setForm((f) => ({ ...f, vehicleType: e.target.value }))}
                >
                  <option value="CAR">Car</option>
                  <option value="SCOOTER">Scooter</option>
                  <option value="ANY">Any</option>
                </Select>
              </Field>
              <Field label="Course">
                <Select
                  name="courseCode"
                  value={form.courseCode ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, courseCode: e.target.value }))}
                >
                  <option value="">Select course…</option>
                  {(coursesQuery.data ?? []).map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.name} (₹{c.price})
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Next Follow-up (IST)">
                <Input
                  name="nextFollowUpAt"
                  type="datetime-local"
                  value={form.nextFollowUpAt ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, nextFollowUpAt: e.target.value }))}
                />
              </Field>
            </div>

            <div className="border-t border-slate-200 pt-3">
              <p className="mb-2 text-xs font-semibold uppercase text-slate-600">
                Caller / Enquirer (if different from learner)
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field label="Caller Name">
                  <Input
                    value={form.enquirerName ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, enquirerName: e.target.value }))}
                  />
                </Field>
                <Field label="Relation">
                  <Input
                    placeholder="e.g. Father, Mother, Spouse"
                    value={form.enquirerRelation ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, enquirerRelation: e.target.value }))}
                  />
                </Field>
                <Field label="Caller Phone">
                  <Input
                    value={form.enquirerPhone ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, enquirerPhone: e.target.value }))}
                  />
                </Field>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <CheckboxField
                label="Already has Learner's Licence"
                checked={form.hasLearnerLicence}
                onChange={(e) => setForm((f) => ({ ...f, hasLearnerLicence: e.target.checked }))}
              />
              <CheckboxField
                label="Trial lesson requested"
                checked={form.trialRequested}
                onChange={(e) => setForm((f) => ({ ...f, trialRequested: e.target.checked }))}
              />
              <CheckboxField
                label="Prefers woman instructor"
                checked={form.wantsWomanInstructor}
                onChange={(e) => setForm((f) => ({ ...f, wantsWomanInstructor: e.target.checked }))}
              />
              <CheckboxField
                label="Home pickup required"
                checked={form.pickupRequired}
                onChange={(e) => setForm((f) => ({ ...f, pickupRequired: e.target.checked }))}
              />
            </div>

            {form.pickupRequired && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Pickup Address">
                  <Input
                    value={form.pickupAddress ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, pickupAddress: e.target.value }))}
                  />
                </Field>
                <Field label="Pickup Area">
                  <Input
                    value={form.pickupArea ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, pickupArea: e.target.value }))}
                  />
                </Field>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={createMutation.isPending}>
                Create Enquiry
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
