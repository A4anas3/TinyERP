import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { FilterBar } from '@/components/erp/FilterBar';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { ErrorState } from '@/components/erp/States';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { CheckboxField, Field, Input, Select } from '@/components/ui/Field';
import { useToast } from '@/context/ToastContext';
import { queryKeys } from '@/lib/queryKeys';
import { AppError } from '@/types/api';
import { ownerApi } from '../api';
import { OwnerGuard } from '../components/OwnerGuard';
import { OwnerSubNav } from '../components/OwnerSubNav';
import { PageSizeBar } from '../components/PageSizeBar';
import { useDebounce } from '../hooks/useDebounce';
import type { PackageStatus, PackageSummaryResponse, TrainingVehicleType } from '../types';

function PackageBackfillContent() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const [statusFilter, setStatusFilter] = useState('');
  const [learnerIdFilter, setLearnerIdFilter] = useState('');
  const [withoutBooking, setWithoutBooking] = useState(false);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [modalOpen, setModalOpen] = useState(false);

  const debLearnerId = useDebounce(learnerIdFilter, 300);

  const [draft, setDraft] = useState({
    enrolmentId: '',
    enrolmentNo: '',
    learnerId: '',
    learnerName: '',
    learnerPhone: '',
    learnerEmail: '',
    courseCode: 'CAR_LEARNER',
    courseName: 'Car Learner',
    vehicleType: 'CAR' as TrainingVehicleType,
    lessonMinutes: '45',
    lessonsTotal: '20',
    simulatorSessions: '4',
    extraLessonPrice: '450',
    includesTheory: true,
    includesRoadSigns: true,
    includesTestCar: false,
    pickupRequired: false,
    wantsWomanInstructor: false,
    hasLearnerLicence: false,
    hasDrivingLicence: false,
    parentCanView: false,
  });

  const packagesQuery = useQuery({
    queryKey: queryKeys.scheduling.packages({
      learnerId: debLearnerId,
      status: statusFilter,
      withoutBooking,
      page,
      size,
    }),
    queryFn: ({ signal }) =>
      ownerApi.listPackages(
        {
          learnerId: debLearnerId.trim() || undefined,
          status: (statusFilter || undefined) as PackageStatus | undefined,
          withoutBooking: withoutBooking || undefined,
          page,
          size,
        },
        signal,
      ),
    placeholderData: (prev) => prev,
  });

  const backfillMut = useMutation({
    mutationFn: () =>
      ownerApi.createPackageBackfill({
        enrolmentId: draft.enrolmentId.trim(),
        enrolmentNo: draft.enrolmentNo.trim() || undefined,
        learnerId: draft.learnerId.trim(),
        learnerName: draft.learnerName.trim(),
        learnerPhone: draft.learnerPhone.trim(),
        learnerEmail: draft.learnerEmail.trim() || undefined,
        courseCode: draft.courseCode.trim(),
        courseName: draft.courseName.trim(),
        vehicleType: draft.vehicleType,
        lessonMinutes: Number(draft.lessonMinutes),
        lessonsTotal: Number(draft.lessonsTotal),
        simulatorSessions: Number(draft.simulatorSessions),
        extraLessonPrice: draft.extraLessonPrice ? Number(draft.extraLessonPrice) : undefined,
        includesTheory: draft.includesTheory,
        includesRoadSigns: draft.includesRoadSigns,
        includesTestCar: draft.includesTestCar,
        pickupRequired: draft.pickupRequired,
        wantsWomanInstructor: draft.wantsWomanInstructor,
        hasLearnerLicence: draft.hasLearnerLicence,
        hasDrivingLicence: draft.hasDrivingLicence,
        parentCanView: draft.parentCanView,
      }),
    onSuccess: (created) => {
      pushToast({ title: `Backfilled package for ${created.learnerName}`, tone: 'success' });
      setModalOpen(false);
      void qc.invalidateQueries({ queryKey: ['scheduling', 'packages'] });
    },
    onError: (err) => {
      pushToast({
        title: 'Backfill failed',
        description: err instanceof AppError ? err.message : 'Check IDs and required fields.',
        tone: 'error',
      });
    },
  });

  const columns: DataTableColumn<PackageSummaryResponse>[] = [
    {
      key: 'learner',
      header: 'Learner',
      render: (p) => (
        <div>
          <p className="font-semibold text-black">{p.learnerName}</p>
          <p className="text-xs text-slate-600">{p.learnerPhone}</p>
        </div>
      ),
    },
    { key: 'course', header: 'Course', render: (p) => p.courseName },
    { key: 'vehicleType', header: 'Vehicle', render: (p) => <Badge tone="neutral">{p.vehicleType}</Badge> },
    {
      key: 'counts',
      header: 'Used / Booked / Total',
      align: 'right',
      render: (p) => (
        <span className="tabular-nums">
          {p.lessonsUsed} / {p.lessonsBooked} / <strong>{p.lessonsTotal}</strong>
        </span>
      ),
    },
    {
      key: 'left',
      header: 'Left to Book',
      align: 'right',
      render: (p) => <strong className="tabular-nums">{p.lessonsLeftToBook}</strong>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) => (
        <Badge tone={p.status === 'ACTIVE' ? 'success' : p.status === 'CANCELLED' ? 'danger' : 'neutral'}>
          {p.status}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <OwnerSubNav />

      <ModuleHeader
        title="Training Package Backfill (OWNER Only)"
        subtitle="Inspect lesson packages and manually backfill a missing package for enrolments activated before Training launched."
        count={packagesQuery.data?.totalItems}
        countLabel="packages"
        newLabel="Backfill Package"
        onNew={() => setModalOpen(true)}
      />

      <FilterBar
        search={learnerIdFilter}
        onSearchChange={(v) => {
          setLearnerIdFilter(v);
          setPage(0);
        }}
        searchPlaceholder="Filter by exact Learner UUID…"
      >
        <Select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(0);
          }}
          aria-label="Package status"
          className="w-auto min-w-32"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="COMPLETED">COMPLETED</option>
          <option value="CANCELLED">CANCELLED</option>
        </Select>
        <CheckboxField
          label="Without booking"
          checked={withoutBooking}
          onChange={(e) => {
            setWithoutBooking(e.target.checked);
            setPage(0);
          }}
        />
      </FilterBar>

      <PageSizeBar
        pageSize={size}
        onPageSizeChange={(sz) => {
          setSize(sz);
          setPage(0);
        }}
        totalItems={packagesQuery.data?.totalItems}
        isFetching={packagesQuery.isFetching}
        onRefresh={() => void packagesQuery.refetch()}
      />

      {packagesQuery.isError ? (
        <ErrorState error={packagesQuery.error} onRetry={() => void packagesQuery.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={packagesQuery.data?.items ?? []}
          rowKey={(p) => p.id}
          loading={packagesQuery.isLoading}
          hasFilters={Boolean(learnerIdFilter || statusFilter || withoutBooking)}
          onClearFilters={() => {
            setLearnerIdFilter('');
            setStatusFilter('');
            setWithoutBooking(false);
            setPage(0);
          }}
          pageInfo={packagesQuery.data}
          onPageChange={setPage}
        />
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent
          title="Backfill Missing Lesson Package"
          description="Calls POST /api/v1/packages (OWNER only). Use only if an active enrolment has no package."
          size="lg"
        >
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              backfillMut.mutate();
            }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Enrolment UUID" required>
                <Input value={draft.enrolmentId} onChange={(e) => setDraft((p) => ({ ...p, enrolmentId: e.target.value }))} required />
              </Field>
              <Field label="Enrolment Number">
                <Input value={draft.enrolmentNo} onChange={(e) => setDraft((p) => ({ ...p, enrolmentNo: e.target.value }))} />
              </Field>
              <Field label="Learner UUID" required>
                <Input value={draft.learnerId} onChange={(e) => setDraft((p) => ({ ...p, learnerId: e.target.value }))} required />
              </Field>
              <Field label="Learner Name" required>
                <Input value={draft.learnerName} onChange={(e) => setDraft((p) => ({ ...p, learnerName: e.target.value }))} required />
              </Field>
              <Field label="Learner Phone" required>
                <Input value={draft.learnerPhone} onChange={(e) => setDraft((p) => ({ ...p, learnerPhone: e.target.value }))} required />
              </Field>
              <Field label="Learner Email">
                <Input type="email" value={draft.learnerEmail} onChange={(e) => setDraft((p) => ({ ...p, learnerEmail: e.target.value }))} />
              </Field>
              <Field label="Course Code" required>
                <Input value={draft.courseCode} onChange={(e) => setDraft((p) => ({ ...p, courseCode: e.target.value }))} required />
              </Field>
              <Field label="Course Name" required>
                <Input value={draft.courseName} onChange={(e) => setDraft((p) => ({ ...p, courseName: e.target.value }))} required />
              </Field>
              <Field label="Vehicle Type" required>
                <Select value={draft.vehicleType} onChange={(e) => setDraft((p) => ({ ...p, vehicleType: e.target.value as TrainingVehicleType }))}>
                  <option value="CAR">CAR</option>
                  <option value="SCOOTER">SCOOTER</option>
                </Select>
              </Field>
              <Field label="Total Lessons" required>
                <Input type="number" min="0" value={draft.lessonsTotal} onChange={(e) => setDraft((p) => ({ ...p, lessonsTotal: e.target.value }))} required />
              </Field>
              <Field label="Lesson Minutes" required>
                <Input type="number" min="15" value={draft.lessonMinutes} onChange={(e) => setDraft((p) => ({ ...p, lessonMinutes: e.target.value }))} required />
              </Field>
              <Field label="Extra Lesson Price (INR)">
                <Input type="number" min="0" step="0.01" value={draft.extraLessonPrice} onChange={(e) => setDraft((p) => ({ ...p, extraLessonPrice: e.target.value }))} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
              <CheckboxField label="Theory" checked={draft.includesTheory} onChange={(e) => setDraft((p) => ({ ...p, includesTheory: e.target.checked }))} />
              <CheckboxField label="Road Signs" checked={draft.includesRoadSigns} onChange={(e) => setDraft((p) => ({ ...p, includesRoadSigns: e.target.checked }))} />
              <CheckboxField label="Test Car" checked={draft.includesTestCar} onChange={(e) => setDraft((p) => ({ ...p, includesTestCar: e.target.checked }))} />
              <CheckboxField label="Pick-up Required" checked={draft.pickupRequired} onChange={(e) => setDraft((p) => ({ ...p, pickupRequired: e.target.checked }))} />
              <CheckboxField label="Woman Instructor" checked={draft.wantsWomanInstructor} onChange={(e) => setDraft((p) => ({ ...p, wantsWomanInstructor: e.target.checked }))} />
              <CheckboxField label="Has LL" checked={draft.hasLearnerLicence} onChange={(e) => setDraft((p) => ({ ...p, hasLearnerLicence: e.target.checked }))} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                Discard
              </Button>
              <Button type="submit" variant="success" loading={backfillMut.isPending}>
                Create Package
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function PackageBackfillPage() {
  return (
    <OwnerGuard>
      <PackageBackfillContent />
    </OwnerGuard>
  );
}
