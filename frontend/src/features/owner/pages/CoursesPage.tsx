import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Edit3, XCircle } from 'lucide-react';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { FilterBar } from '@/components/erp/FilterBar';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { Money } from '@/components/erp/Money';
import { ErrorState } from '@/components/erp/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { CheckboxField, Field, Input, Select } from '@/components/ui/field';
import { useToast } from '@/context/ToastContext';
import { queryKeys } from '@/lib/queryKeys';
import { AppError } from '@/types/api';
import { ownerApi } from '../api';
import { OwnerGuard } from '../components/OwnerGuard';
import { OwnerSubNav } from '../components/OwnerSubNav';
import { PageSizeBar } from '../components/PageSizeBar';
import { useDebounce } from '../hooks/useDebounce';
import type { CoursePricingType, CourseResponse, CourseVehicleType } from '../types';

interface CourseDraft {
  code: string;
  name: string;
  vehicleType: CourseVehicleType;
  pricingType: CoursePricingType;
  price: string;
  drivingLessons: string;
  lessonMinutes: string;
  simulatorSessions: string;
  includesTheory: boolean;
  includesRoadSigns: boolean;
  includesPickup: boolean;
  includesLicenceHelp: boolean;
  includesTestCar: boolean;
  licenceServiceAmount: string;
  extraLessonPrice: string;
  minAge: string;
  nextCourseCode: string;
  active: boolean;
}

const EMPTY_DRAFT: CourseDraft = {
  code: '',
  name: '',
  vehicleType: 'CAR',
  pricingType: 'PACKAGE',
  price: '0',
  drivingLessons: '20',
  lessonMinutes: '45',
  simulatorSessions: '0',
  includesTheory: false,
  includesRoadSigns: false,
  includesPickup: false,
  includesLicenceHelp: false,
  includesTestCar: false,
  licenceServiceAmount: '0',
  extraLessonPrice: '450',
  minAge: '18',
  nextCourseCode: '',
  active: true,
};

function CoursesContent() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CourseResponse | null>(null);
  const [draft, setDraft] = useState<CourseDraft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);

  const debSearch = useDebounce(search, 300);

  const coursesQuery = useQuery({
    queryKey: queryKeys.courses.list(activeOnly),
    queryFn: ({ signal }) => ownerApi.listCourses(activeOnly, signal),
    placeholderData: (prev) => prev,
  });

  const saveMut = useMutation({
    mutationFn: () => {
      const common = {
        name: draft.name.trim(),
        vehicleType: draft.vehicleType,
        pricingType: draft.pricingType,
        price: Number(draft.price),
        drivingLessons: Number(draft.drivingLessons),
        lessonMinutes: Number(draft.lessonMinutes),
        simulatorSessions: Number(draft.simulatorSessions),
        includesTheory: draft.includesTheory,
        includesRoadSigns: draft.includesRoadSigns,
        includesPickup: draft.includesPickup,
        includesLicenceHelp: draft.includesLicenceHelp,
        includesTestCar: draft.includesTestCar,
        licenceServiceAmount: Number(draft.licenceServiceAmount || 0),
        extraLessonPrice: draft.extraLessonPrice === '' ? null : Number(draft.extraLessonPrice),
        minAge: Number(draft.minAge),
        nextCourseCode: draft.nextCourseCode.trim() || null,
        active: draft.active,
      };
      if (editing) {
        return ownerApi.updateCourse(editing.id, { ...common, version: editing.version });
      }
      return ownerApi.createCourse({ ...common, code: draft.code.trim().toUpperCase() });
    },
    onSuccess: (saved) => {
      pushToast({ title: editing ? `Course ${saved.code} updated` : `Course ${saved.code} created`, tone: 'success' });
      setModalOpen(false);
      setEditing(null);
      setFormError(null);
      void qc.invalidateQueries({ queryKey: queryKeys.courses.all() });
    },
    onError: (err) => {
      const msg = err instanceof AppError ? err.message : 'Failed to save course.';
      setFormError(msg);
      pushToast({ title: 'Could not save course', description: msg, tone: 'error' });
    },
  });

  const filtered = useMemo(() => {
    const list = coursesQuery.data ?? [];
    const q = debSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q),
    );
  }, [coursesQuery.data, debSearch]);

  const openNew = () => {
    setEditing(null);
    setDraft(EMPTY_DRAFT);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (c: CourseResponse) => {
    setEditing(c);
    setDraft({
      code: c.code,
      name: c.name,
      vehicleType: c.vehicleType,
      pricingType: c.pricingType,
      price: c.price,
      drivingLessons: String(c.drivingLessons),
      lessonMinutes: String(c.lessonMinutes),
      simulatorSessions: String(c.simulatorSessions),
      includesTheory: c.includesTheory,
      includesRoadSigns: c.includesRoadSigns,
      includesPickup: c.includesPickup,
      includesLicenceHelp: c.includesLicenceHelp,
      includesTestCar: c.includesTestCar,
      licenceServiceAmount: c.licenceServiceAmount,
      extraLessonPrice: c.extraLessonPrice ?? '',
      minAge: String(c.minAge),
      nextCourseCode: c.nextCourseCode ?? '',
      active: c.active,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const columns: DataTableColumn<CourseResponse>[] = [
    { key: 'code', header: 'Code', render: (c) => <span className="font-mono text-xs font-semibold">{c.code}</span> },
    { key: 'name', header: 'Course Name', render: (c) => <span className="font-semibold text-black">{c.name}</span> },
    { key: 'vehicleType', header: 'Vehicle', render: (c) => <Badge tone="neutral">{c.vehicleType}</Badge> },
    { key: 'pricingType', header: 'Model', render: (c) => c.pricingType.replaceAll('_', ' ') },
    { key: 'price', header: 'Price', align: 'right', render: (c) => <Money value={c.price} className="font-semibold" /> },
    {
      key: 'lessons',
      header: 'Lessons',
      render: (c) => `${c.drivingLessons} × ${c.lessonMinutes}m`,
    },
    {
      key: 'inclusions',
      header: 'Inclusions',
      render: (c) => (
        <div className="flex flex-wrap gap-1">
          {c.includesPickup && <Badge tone="info">Pickup</Badge>}
          {c.includesTheory && <Badge tone="info">Theory</Badge>}
          {c.includesRoadSigns && <Badge tone="info">Signs</Badge>}
          {c.includesLicenceHelp && <Badge tone="primary">Licence</Badge>}
          {c.includesTestCar && <Badge tone="primary">Test Car</Badge>}
          {c.simulatorSessions > 0 && <Badge tone="neutral">{c.simulatorSessions} Sim</Badge>}
        </div>
      ),
    },
    {
      key: 'active',
      header: 'Status',
      render: (c) =>
        c.active ? (
          <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>Active</Badge>
        ) : (
          <Badge tone="neutral" icon={<XCircle className="h-3 w-3" />}>Inactive</Badge>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (c) => (
        <Button size="sm" variant="secondary" onClick={() => openEdit(c)}>
          <Edit3 className="h-3.5 w-3.5" />
          Edit
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <OwnerSubNav />

      <ModuleHeader
        title="Course Administration"
        subtitle="Manage prices, inclusions, minimum age, and active status. Historic invoice prices are always preserved."
        count={filtered.length}
        countLabel="courses"
        newLabel="New Course"
        onNew={openNew}
      />

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Filter courses by code or name (local)…"
      >
        <CheckboxField
          label="Active only"
          checked={activeOnly}
          onChange={(e) => setActiveOnly(e.target.checked)}
        />
      </FilterBar>

      <PageSizeBar
        pageSize={50}
        sizes={[50]}
        onPageSizeChange={() => undefined}
        totalItems={filtered.length}
        isFetching={coursesQuery.isFetching}
        onRefresh={() => void coursesQuery.refetch()}
      />

      {coursesQuery.isError ? (
        <ErrorState error={coursesQuery.error} onRetry={() => void coursesQuery.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={filtered}
          rowKey={(c) => c.id}
          loading={coursesQuery.isLoading}
          hasFilters={Boolean(debSearch || activeOnly)}
          onClearFilters={() => {
            setSearch('');
            setActiveOnly(false);
          }}
        />
      )}

      {/* Create / Edit Course Modal */}
      <Dialog
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open) setEditing(null);
        }}
      >
        <DialogContent
          title={editing ? `Edit Course · ${editing.code}` : 'Create New Course'}
          description="Changes apply only to new enrolments. Existing invoices keep snapshot prices."
          size="lg"
        >
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              saveMut.mutate();
            }}
          >
            {formError && (
              <p role="alert" className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                {formError}
              </p>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Course Code" required>
                <Input
                  value={draft.code}
                  disabled={Boolean(editing)}
                  onChange={(e) => setDraft((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                  placeholder="CAR_LEARNER"
                  required
                />
              </Field>
              <Field label="Course Name" required>
                <Input
                  value={draft.name}
                  onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Car Learner"
                  required
                />
              </Field>
              <Field label="Vehicle Type" required>
                <Select
                  value={draft.vehicleType}
                  onChange={(e) => setDraft((p) => ({ ...p, vehicleType: e.target.value as CourseVehicleType }))}
                >
                  <option value="CAR">CAR</option>
                  <option value="SCOOTER">SCOOTER</option>
                  <option value="ANY">ANY</option>
                </Select>
              </Field>
              <Field label="Pricing Model" required>
                <Select
                  value={draft.pricingType}
                  onChange={(e) => setDraft((p) => ({ ...p, pricingType: e.target.value as CoursePricingType }))}
                >
                  <option value="PACKAGE">PACKAGE</option>
                  <option value="PER_LESSON">PER_LESSON</option>
                </Select>
              </Field>
              <Field label="Price (INR)" required>
                <Input type="number" step="0.01" min="0" value={draft.price} onChange={(e) => setDraft((p) => ({ ...p, price: e.target.value }))} required />
              </Field>
              <Field label="Licence Service Component (INR)" required>
                <Input type="number" step="0.01" min="0" value={draft.licenceServiceAmount} onChange={(e) => setDraft((p) => ({ ...p, licenceServiceAmount: e.target.value }))} required />
              </Field>
              <Field label="Driving Lessons" required>
                <Input type="number" min="0" value={draft.drivingLessons} onChange={(e) => setDraft((p) => ({ ...p, drivingLessons: e.target.value }))} required />
              </Field>
              <Field label="Lesson Minutes" required>
                <Input type="number" min="1" value={draft.lessonMinutes} onChange={(e) => setDraft((p) => ({ ...p, lessonMinutes: e.target.value }))} required />
              </Field>
              <Field label="Simulator Sessions" required>
                <Input type="number" min="0" value={draft.simulatorSessions} onChange={(e) => setDraft((p) => ({ ...p, simulatorSessions: e.target.value }))} required />
              </Field>
              <Field label="Extra Lesson Price (INR)">
                <Input type="number" step="0.01" min="0" value={draft.extraLessonPrice} onChange={(e) => setDraft((p) => ({ ...p, extraLessonPrice: e.target.value }))} />
              </Field>
              <Field label="Minimum Age" required>
                <Input type="number" min="1" value={draft.minAge} onChange={(e) => setDraft((p) => ({ ...p, minAge: e.target.value }))} required />
              </Field>
              <Field label="Recommended Next Course Code">
                <Input value={draft.nextCourseCode} onChange={(e) => setDraft((p) => ({ ...p, nextCourseCode: e.target.value }))} placeholder="e.g. CAR_LICENCE" />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
              <CheckboxField label="Theory Class" checked={draft.includesTheory} onChange={(e) => setDraft((p) => ({ ...p, includesTheory: e.target.checked }))} />
              <CheckboxField label="Road Signs" checked={draft.includesRoadSigns} onChange={(e) => setDraft((p) => ({ ...p, includesRoadSigns: e.target.checked }))} />
              <CheckboxField label="Home Pick-up" checked={draft.includesPickup} onChange={(e) => setDraft((p) => ({ ...p, includesPickup: e.target.checked }))} />
              <CheckboxField label="Licence Help" checked={draft.includesLicenceHelp} onChange={(e) => setDraft((p) => ({ ...p, includesLicenceHelp: e.target.checked }))} />
              <CheckboxField label="Test Day Car" checked={draft.includesTestCar} onChange={(e) => setDraft((p) => ({ ...p, includesTestCar: e.target.checked }))} />
              <CheckboxField label="Active" checked={draft.active} onChange={(e) => setDraft((p) => ({ ...p, active: e.target.checked }))} />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                Discard
              </Button>
              <Button type="submit" variant="success" loading={saveMut.isPending}>
                Save Course
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function CoursesPage() {
  return (
    <OwnerGuard>
      <CoursesContent />
    </OwnerGuard>
  );
}
