import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Edit3, XCircle } from 'lucide-react';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { FilterBar } from '@/components/erp/FilterBar';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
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
import type { SkillResponse, TrainingVehicleType } from '../types';

function SkillsContent() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const [vehicleType, setVehicleType] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [sort, setSort] = useState<{ field: string; dir: 'asc' | 'desc' }>({
    field: 'sortOrder',
    dir: 'asc',
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SkillResponse | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [draftType, setDraftType] = useState<TrainingVehicleType>('CAR');
  const [sortOrder, setSortOrder] = useState('10');
  const [active, setActive] = useState(true);

  const skillsQuery = useQuery({
    queryKey: queryKeys.training.skills({
      vehicleType,
      active: activeFilter,
      page,
      size,
      sort: `${sort.field},${sort.dir}`,
    }),
    queryFn: ({ signal }) =>
      ownerApi.listSkills(
        {
          vehicleType: (vehicleType || undefined) as TrainingVehicleType | undefined,
          active: activeFilter === '' ? undefined : activeFilter === 'true',
          page,
          size,
          sort: `${sort.field},${sort.dir}`,
        },
        signal,
      ),
    placeholderData: (prev) => prev,
  });

  const saveMut = useMutation({
    mutationFn: () => {
      if (editing) {
        return ownerApi.updateSkill(editing.id, {
          name: name.trim(),
          sortOrder: Number(sortOrder),
          active,
          version: editing.version,
        });
      }
      return ownerApi.createSkill({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        vehicleType: draftType,
        sortOrder: Number(sortOrder),
      });
    },
    onSuccess: (saved) => {
      pushToast({ title: editing ? `Skill ${saved.code} updated` : `Skill ${saved.code} created`, tone: 'success' });
      setModalOpen(false);
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ['training', 'skills'] });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not save skill',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  const openNew = () => {
    setEditing(null);
    setCode('');
    setName('');
    setDraftType('CAR');
    setSortOrder('10');
    setActive(true);
    setModalOpen(true);
  };

  const openEdit = (s: SkillResponse) => {
    setEditing(s);
    setCode(s.code);
    setName(s.name);
    setDraftType(s.vehicleType);
    setSortOrder(String(s.sortOrder));
    setActive(s.active);
    setModalOpen(true);
  };

  const columns: DataTableColumn<SkillResponse>[] = [
    { key: 'code', header: 'Code', sortField: 'code', render: (s) => <span className="font-mono text-xs font-semibold">{s.code}</span> },
    { key: 'name', header: 'Skill Name', sortField: 'name', render: (s) => <span className="font-semibold text-black">{s.name}</span> },
    { key: 'vehicleType', header: 'Vehicle Type', sortField: 'vehicleType', render: (s) => <Badge tone="neutral">{s.vehicleType}</Badge> },
    { key: 'sortOrder', header: 'Order', sortField: 'sortOrder', align: 'right', render: (s) => s.sortOrder },
    {
      key: 'active',
      header: 'Status',
      render: (s) =>
        s.active ? (
          <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>Active</Badge>
        ) : (
          <Badge tone="neutral" icon={<XCircle className="h-3 w-3" />}>Inactive</Badge>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (s) => (
        <Button size="sm" variant="secondary" onClick={() => openEdit(s)}>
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
        title="Training Skills Catalogue"
        subtitle="Manage owner-only skill definitions rated by instructors after each lesson."
        count={skillsQuery.data?.totalItems}
        countLabel="skills"
        newLabel="New Skill"
        onNew={openNew}
      />

      <FilterBar>
        <Select
          value={vehicleType}
          onChange={(e) => {
            setVehicleType(e.target.value);
            setPage(0);
          }}
          aria-label="Vehicle type filter"
          className="w-auto min-w-36"
        >
          <option value="">All vehicle types</option>
          <option value="CAR">CAR</option>
          <option value="SCOOTER">SCOOTER</option>
        </Select>
        <Select
          value={activeFilter}
          onChange={(e) => {
            setActiveFilter(e.target.value);
            setPage(0);
          }}
          aria-label="Active status filter"
          className="w-auto min-w-32"
        >
          <option value="">All statuses</option>
          <option value="true">Active only</option>
          <option value="false">Inactive only</option>
        </Select>
      </FilterBar>

      <PageSizeBar
        pageSize={size}
        onPageSizeChange={(sz) => {
          setSize(sz);
          setPage(0);
        }}
        totalItems={skillsQuery.data?.totalItems}
        isFetching={skillsQuery.isFetching}
        onRefresh={() => void skillsQuery.refetch()}
      />

      {skillsQuery.isError ? (
        <ErrorState error={skillsQuery.error} onRetry={() => void skillsQuery.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={skillsQuery.data?.items ?? []}
          rowKey={(s) => s.id}
          loading={skillsQuery.isLoading}
          hasFilters={Boolean(vehicleType || activeFilter)}
          onClearFilters={() => {
            setVehicleType('');
            setActiveFilter('');
            setPage(0);
          }}
          sortField={sort.field}
          sortDir={sort.dir}
          onSortChange={(field, dir) => {
            setSort({ field, dir });
            setPage(0);
          }}
          pageInfo={skillsQuery.data}
          onPageChange={setPage}
        />
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent title={editing ? `Edit Skill · ${editing.code}` : 'New Skill'} size="sm">
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              saveMut.mutate();
            }}
          >
            <Field label="Skill Code" required hint="Uppercase letters, digits, or underscores only.">
              <Input
                value={code}
                disabled={Boolean(editing)}
                pattern="^[A-Z0-9_]+$"
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="HILL_START"
                required
              />
            </Field>
            <Field label="Name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Hill Start" required />
            </Field>
            <Field label="Vehicle Type" required>
              <Select
                value={draftType}
                disabled={Boolean(editing)}
                onChange={(e) => setDraftType(e.target.value as TrainingVehicleType)}
              >
                <option value="CAR">CAR</option>
                <option value="SCOOTER">SCOOTER</option>
              </Select>
            </Field>
            <Field label="Sort Order" required>
              <Input type="number" min="0" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} required />
            </Field>
            {editing && (
              <CheckboxField
                label="Active"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                Discard
              </Button>
              <Button type="submit" variant="success" loading={saveMut.isPending}>
                Save Skill
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function SkillsPage() {
  return (
    <OwnerGuard>
      <SkillsContent />
    </OwnerGuard>
  );
}
