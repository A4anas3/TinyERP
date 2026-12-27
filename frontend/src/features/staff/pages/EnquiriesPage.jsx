import { useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ChevronRight, CircleHelp, Clock3 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { queryKeys } from '@/lib/queryKeys';
import { useToast } from '@/context/ToastContext';
import {
  DataTable,
  DateTime,
  ErrorState,
  FilterBar,
  LoadingSkeleton,
  ModuleHeader,
  StaleBanner,
} from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { CheckboxField, Field, Input, Select } from '@/components/ui/field';
import { staffApi } from '../api';
import { useDebounce, useListParams } from '../hooks/useDebounce';
import { CourseCell, LearnerCell, PageSizeSelector, StatusBadge } from '../components/StaffShared';
import { datetimeLocalToIstIso, enumLabel, errorDescription, extractFieldErrors, focusFirstInvalidField } from '../utils';

const ENQUIRY_STAGES = [
  { key: 'NEW', label: 'New' },
  { key: 'CONTACTED', label: 'Contacted' },
  { key: 'TRIAL_BOOKED', label: 'Trial Booked' },
  { key: 'TRIAL_DONE', label: 'Trial Done' },
  { key: 'CONVERTED', label: 'Converted' },
  { key: 'LOST', label: 'Lost' },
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

function EnquiryGuide() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm"><CircleHelp aria-hidden="true" /> How it works</Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="How to manage enquiries" className="w-80 max-w-[calc(100vw-2rem)] space-y-3 text-sm">
        <h2 className="font-semibold">From first contact to enrolment</h2>
        <ol className="space-y-3">
          {[
            ['Search first', 'Look up the phone number. You can record a new enquiry for a returning learner.'],
            ['Record the conversation', 'Open the enquiry and add a follow-up note with the next contact time.'],
            ['Offer a trial', 'If the learner asks for a trial, choose Book Trial to set a date.'],
            ['Record the outcome', 'When converting, choose the existing learner if the details match. Create a separate profile for someone else sharing the phone. Use Mark Lost if they decline.'],
          ].map(([title, body], index) => (
            <li key={title} className="flex gap-2">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-primary">{index + 1}</span>
              <div><strong className="font-medium">{title}</strong><p className="text-xs leading-5 text-muted-foreground">{body}</p></div>
            </li>
          ))}
        </ol>
      </PopoverContent>
    </Popover>
  );
}

function FollowUpTime({ enquiry }) {
  const closed = ['LOST', 'CONVERTED'].includes(enquiry.status);
  if (!enquiry.nextFollowUpAt) return <span className="text-xs text-muted-foreground">{closed ? 'Closed' : 'Not scheduled'}</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-xs">
      {!closed && <Clock3 size={13} aria-hidden="true" className="text-muted-foreground" />}
      <DateTime value={enquiry.nextFollowUpAt} highlightOverdue={!closed} />
    </span>
  );
}

function EnquiryNote({ enquiry }) {
  const note = enquiry.lastNote || (enquiry.trialAt ? 'Trial scheduled' : null);
  return note && <p className="truncate text-xs text-muted-foreground @min-[44rem]/list:max-w-[17cqw]" title={note}>{note}</p>;
}

export function EnquiriesPage() {
  const navigate = useNavigate();
  const { search } = useLocation();
  const openEnquiry = id => navigate(`/staff/enquiries/${id}`, { state: { enquirySearch: search } });
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const formRef = useRef(null);

  const list = useListParams('enquiries', { size: 20, sortField: 'createdAt', sortDir: 'desc' });
  const statusFilter = list.getParam('status');
  const followUpDueFilter = list.getParam('followUpDue') === 'true';

  const [groupBy, setGroupBy] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState({});

  const lookup = (form.phone || form.fullName).trim();
  const debouncedDupCheck = useDebounce(lookup, 300);
  const callerRef = useRef(null);
  const [callerOpen, setCallerOpen] = useState(false);
  const showErrors = errors => {
    setFieldErrors(errors);
    if (Object.keys(errors).some(key => key.startsWith('enquirer')) && callerRef.current) {
      setCallerOpen(true);
      callerRef.current.open = true;
    }
    focusFirstInvalidField(formRef.current, errors);
  };

  const queryParams = useMemo(
    () => ({
      status: statusFilter || undefined,
      q: list.q || undefined,
      followUpDue: followUpDueFilter || undefined,
      page: list.page,
      size: list.size,
      sort: list.sortParam,
    }),
    [statusFilter, list.q, followUpDueFilter, list.page, list.size, list.sortParam],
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
      setCallerOpen(false);
      setFieldErrors({});
      openEnquiry(created.id);
    },
    onError: (err) => {
      const mapped = extractFieldErrors(err);
      showErrors(mapped);
      pushToast({ tone: 'error', title: 'Could not create enquiry', description: errorDescription(err) });
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.fullName.trim()) errs.fullName = 'Learner name is required.';
    if (!form.phone.trim()) errs.phone = 'Phone number is required.';
    else if (!/^[0-9+() -]{7,20}$/.test(form.phone.trim())) errs.phone = 'Enter a phone number with 7 to 20 characters.';
    if (form.vehicleType === 'ANY') errs.vehicleType = 'Choose Car or Scooter to save this enquiry.';
    if (Object.keys(errs).length > 0) {
      showErrors(errs);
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

  const clearFilters = () => list.updateParams({ status: null, followUpDue: null, q: null }, true);
  const columns = [
    {
      key: 'fullName',
      header: 'Learner',
      sortField: 'fullName',
      render: (r) => <LearnerCell name={r.fullName} phone={r.phone} />,
    },
    {
      key: 'enquiryNo',
      header: 'Enquiry #',
      sortField: 'enquiryNo',
      render: (r) => (
        <>
          <span className="font-mono text-xs font-semibold whitespace-nowrap text-primary">{r.enquiryNo}</span>
          <p className="text-xs text-muted-foreground">{enumLabel(r.source)}</p>
        </>
      ),
    },
    {
      key: 'course',
      header: 'Course / Type',
      render: (r) => <CourseCell course={r.courseName} vehicleType={r.vehicleType} />,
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
      render: (r) => (
        <>
          <FollowUpTime enquiry={r} />
          <EnquiryNote enquiry={r} />
        </>
      ),
    },
    {
      key: 'assignedToEmail',
      header: 'Owner',
      render: (r) => (
        <p className="max-w-[16cqw] truncate text-xs text-muted-foreground @max-[50rem]/list:max-w-[13cqw]" title={r.assignedToEmail}>
          {r.assignedToEmail || 'Unassigned'}
        </p>
      ),
    },
  ];

  return (
    <div>
      <ModuleHeader
        title="Enquiries"
        compact
        count={enquiriesQuery.data?.totalItems}
        subtitle="Search first, then open an enquiry to log a call, book a trial or convert it to a learner."
        actions={<EnquiryGuide />}
        newLabel="New Enquiry"
        onNew={() => setCreateOpen(true)}
      />

      {enquiriesQuery.isError && enquiriesQuery.data && (
        <div className="mb-3">
          <StaleBanner onRefresh={() => void enquiriesQuery.refetch()} refreshing={enquiriesQuery.isFetching} />
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-xs">
        <FilterBar
          compact
          search={list.q}
          onSearchChange={list.setQuery}
          searchPlaceholder="Name, phone or enquiry #"
          chips={chips}
          onClearAll={clearFilters}
          groupByOptions={[
            { value: 'status', label: 'Status' },
            { value: 'source', label: 'Source' },
            { value: 'vehicleType', label: 'Vehicle Type' },
          ]}
          groupBy={groupBy}
          onGroupByChange={setGroupBy}
        >
          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={e => list.updateParams({
              status: e.target.value || null,
              ...(['CONVERTED', 'LOST'].includes(e.target.value) && { followUpDue: null }),
            }, true)}
            className="w-auto"
          >
            <option value="">All statuses</option>
            {ENQUIRY_STAGES.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </Select>
          <CheckboxField
            className="items-center [&>input]:mt-0"
            label="Due today or overdue"
            checked={followUpDueFilter}
            onChange={e => list.updateParams({
              followUpDue: e.target.checked ? 'true' : null,
              ...(e.target.checked && ['CONVERTED', 'LOST'].includes(statusFilter) && { status: null }),
            }, true)}
          />
        </FilterBar>

        {enquiriesQuery.isLoading && !enquiriesQuery.data ? (
          <LoadingSkeleton rows={6} />
        ) : enquiriesQuery.isError && !enquiriesQuery.data ? (
          <ErrorState error={enquiriesQuery.error} onRetry={() => void enquiriesQuery.refetch()} />
        ) : (
          <DataTable
            compact
            columns={columns}
            data={enquiriesQuery.data?.items ?? []}
            rowKey={(r) => r.id}
            loading={enquiriesQuery.isFetching}
            emptyTitle="No enquiries yet"
            emptyDescription="Choose New Enquiry to record your first call, message or walk-in."
            hasFilters={Boolean(statusFilter || followUpDueFilter || list.q)}
            onClearFilters={clearFilters}
            onRowClick={r => openEnquiry(r.id)}
            sortField={list.sortField}
            sortDir={list.sortDir}
            onSortChange={list.setSort}
            pageInfo={enquiriesQuery.data}
            pageSizeControl={<PageSizeSelector size={list.size} onChange={list.setSize} />}
            onPageChange={list.setPage}
            groupBy={groupBy ? (row) => enumLabel(row[groupBy]) : undefined}
            mobileCardRender={(r) => (
              <>
                <div className="flex items-start justify-between gap-2">
                  <LearnerCell name={r.fullName} phone={r.phone} />
                  <div className="flex items-center gap-1"><StatusBadge status={r.status} /><ChevronRight size={16} aria-hidden="true" className="text-muted-foreground" /></div>
                </div>
                <p className="mt-1 truncate text-muted-foreground">
                  {r.enquiryNo} · {enumLabel(r.source)} · <CourseCell inline course={r.courseName} vehicleType={r.vehicleType} />
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1"><span className="text-xs text-muted-foreground">Follow-up</span><FollowUpTime enquiry={r} /></div>
                <EnquiryNote enquiry={r} />
                {r.assignedToEmail && <p className="truncate text-muted-foreground">Owner {r.assignedToEmail}</p>}
              </>
            )}
          />
        )}
      </div>

      {/* New Enquiry Dialog with duplicate quick-search */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent
          title="New Enquiry"
          description="Enter the learner's name and phone. We check for duplicates as you type."
          size="lg"
        >
          <form ref={formRef} onSubmit={handleSubmit} className="space-y-4 [&_input]:scroll-mb-20">
            <fieldset className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
              <legend className="mb-2 text-sm font-semibold text-primary">Learner details</legend>
              <Field label="Learner Full Name" htmlFor="new-fullName" required error={fieldErrors.fullName}>
                <Input id="new-fullName" aria-required="true"
                  name="fullName"
                  value={form.fullName}
                  onChange={e => {
                    setForm(f => ({ ...f, fullName: e.target.value }));
                    setFieldErrors(errors => ({ ...errors, fullName: undefined }));
                  }}
                  hasError={Boolean(fieldErrors.fullName)}
                />
              </Field>
              <Field label="Learner Phone" htmlFor="new-phone" required error={fieldErrors.phone}>
                <Input id="new-phone" type="tel" maxLength={20} aria-required="true"
                  name="phone"
                  value={form.phone}
                  onChange={e => {
                    setForm(f => ({ ...f, phone: e.target.value }));
                    setFieldErrors(errors => ({ ...errors, phone: undefined }));
                  }}
                  hasError={Boolean(fieldErrors.phone)}
                />
              </Field>
              <Field label="Email" htmlFor="new-email" error={fieldErrors.email}>
                <Input id="new-email"
                  name="email"
                  type="email"
                  value={form.email ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                />
              </Field>
              <Field label="Date of Birth" htmlFor="new-dateOfBirth" error={fieldErrors.dateOfBirth}>
                <Input id="new-dateOfBirth"
                  name="dateOfBirth"
                  type="date"
                  value={form.dateOfBirth ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
                />
              </Field>
            </fieldset>
            {lookup === debouncedDupCheck && dupSearchQuery.isError && (
              <p role="alert" className="text-xs text-amber-800">Could not check for duplicates. <button type="button" className="underline" onClick={() => dupSearchQuery.refetch()}>Try again</button></p>
            )}
            {lookup === debouncedDupCheck && dupSearchQuery.data && dupSearchQuery.data.length > 0 && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                <p className="flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="h-4 w-4 text-amber-700" aria-hidden="true" />
                  Possible matches. You can link a returning learner when you convert.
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
                          if (match.type === 'LEARNER') navigate(`/staff/learners/${match.id}`);
                          else openEnquiry(match.id);
                        }}
                      >
                        Open
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <fieldset className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
              <legend className="mb-2 text-sm font-semibold text-primary">Course and follow-up</legend>
              <Field label="Source" htmlFor="new-source" required error={fieldErrors.source}>
                <Select id="new-source"
                  name="source"
                  value={form.source}
                  onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
                >
                  {(['CALL', 'WALK_IN', 'WHATSAPP', 'WEBSITE', 'REFERRAL']).map((s) => (
                    <option key={s} value={s}>{enumLabel(s)}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Vehicle Type" htmlFor="new-vehicleType" required error={form.vehicleType === 'ANY' ? 'Choose Car or Scooter to save this enquiry.' : undefined}>
                <Select id="new-vehicleType"
                  name="vehicleType"
                  value={form.vehicleType}
                  onChange={(e) => setForm((f) => ({ ...f, vehicleType: e.target.value }))}
                >
                  <option value="CAR">Car</option>
                  <option value="SCOOTER">Scooter</option>
                  <option value="ANY">Any</option>
                </Select>
              </Field>
              <Field label="Course" htmlFor="new-courseCode" error={fieldErrors.courseCode}>
                <Select id="new-courseCode"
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
              <Field label="Next Follow-up (IST)" htmlFor="new-nextFollowUpAt" hint="Leave blank to follow up in 24 hours." error={fieldErrors.nextFollowUpAt}>
                <Input id="new-nextFollowUpAt"
                  name="nextFollowUpAt"
                  type="datetime-local"
                  value={form.nextFollowUpAt ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, nextFollowUpAt: e.target.value }))}
                />
              </Field>
            </fieldset>

            <details ref={callerRef} className="rounded-lg border bg-muted/30 px-3" open={callerOpen} onToggle={e => setCallerOpen(e.currentTarget.open)}>
              <summary className="cursor-pointer py-3 text-sm font-medium">Someone else is enquiring for the learner</summary>
              <div className="grid grid-cols-1 gap-3 pb-3 sm:grid-cols-3">
                <Field label="Caller Name" htmlFor="new-enquirerName" error={fieldErrors.enquirerName}>
                  <Input id="new-enquirerName" name="enquirerName"
                    value={form.enquirerName ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, enquirerName: e.target.value }))}
                  />
                </Field>
                <Field label="Relation" htmlFor="new-enquirerRelation" error={fieldErrors.enquirerRelation}>
                  <Input id="new-enquirerRelation" name="enquirerRelation"
                    placeholder="e.g. Father, Mother, Spouse"
                    value={form.enquirerRelation ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, enquirerRelation: e.target.value }))}
                  />
                </Field>
                <Field label="Caller Phone" htmlFor="new-enquirerPhone" error={fieldErrors.enquirerPhone}>
                  <Input id="new-enquirerPhone" name="enquirerPhone" type="tel" maxLength={20}
                    value={form.enquirerPhone ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, enquirerPhone: e.target.value }))}
                  />
                </Field>
              </div>
            </details>

            <fieldset className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <legend className="mb-2 text-sm font-semibold text-primary">Lesson preferences</legend>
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
            </fieldset>

            {form.pickupRequired && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Pickup Address" htmlFor="new-pickupAddress" error={fieldErrors.pickupAddress}>
                  <Input id="new-pickupAddress" name="pickupAddress"
                    value={form.pickupAddress ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, pickupAddress: e.target.value }))}
                  />
                </Field>
                <Field label="Pickup Area" htmlFor="new-pickupArea" error={fieldErrors.pickupArea}>
                  <Input id="new-pickupArea" name="pickupArea"
                    value={form.pickupArea ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, pickupArea: e.target.value }))}
                  />
                </Field>
              </div>
            )}

            {form.trialRequested && <p className="text-xs text-muted-foreground">This records the request. Choose Book Trial after saving to schedule the lesson.</p>}
            <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t bg-card py-3">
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
