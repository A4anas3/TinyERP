import { Columns3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Select, Textarea } from '@/components/ui/field';
import { enumLabel, statusTone } from '../utils';

export function DetailToggle({ expanded, onChange }) {
  return (
    <Button type="button" variant="ghost" size="sm" className="text-primary" onClick={() => onChange(!expanded)}>
      <Columns3 aria-hidden="true" />{expanded ? 'Show less' : 'Show details'}
    </Button>
  );
}

export function ListSummary({ title, subtitle, status, children }) {
  return (
    <div className="space-y-2 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="wrap-anywhere text-sm font-semibold">{title}</p>
          <p className="wrap-anywhere text-muted-foreground">{subtitle}</p>
        </div>
        <StatusBadge status={status} />
      </div>
      <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-muted-foreground">{children}</div>
    </div>
  );
}

export function StatusBadge({ status, label }) {
  if (!status) return <span className="text-slate-500">—</span>;
  return <Badge tone={statusTone(status)}>{label ?? enumLabel(status)}</Badge>;
}

export function LearnerCell({ name, phone }) {
  return (
    <div className="min-w-0 @min-[44rem]/list:max-w-[17cqw]">
      <p className="truncate text-[13px] font-semibold" title={name}>{name}</p>
      <p className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">{phone}</p>
    </div>
  );
}

export function CourseCell({ course, vehicleType, inline = false }) {
  const type = enumLabel(vehicleType);
  if (!course) return type;
  const includeType = vehicleType && !course.toLowerCase().split(/\W+/).includes(type.toLowerCase());
  if (inline) return includeType ? [course, type].join(' · ') : course;
  return (
    <div className="max-w-[16cqw]">
      <p className="truncate" title={course}>{course}</p>
      {includeType && <p className="text-xs text-muted-foreground">{type}</p>}
    </div>
  );
}

export function PageSizeSelector({
  size,
  onChange,
}) {
  return (
    <div className="flex items-center gap-1.5">
      <label htmlFor="staff-page-size" className="text-xs font-medium text-slate-700 whitespace-nowrap">
        Rows
      </label>
      <Select
        id="staff-page-size"
        value={String(size)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-auto min-w-18"
      >
        {[10, 20, 50, 100].map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </Select>
    </div>
  );
}

export function InfoItem({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">{label}</dt>
      <dd className="mt-0.5 text-xs font-medium text-black sm:text-sm">{children ?? '—'}</dd>
    </div>
  );
}

export function ReasonConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  consequences,
  reasonLabel = 'Reason',
  reasonPlaceholder = 'Enter reason…',
  required = true,
  confirmLabel = 'Confirm',
  tone = 'danger',
  loading = false,
  onConfirm,
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState();

  const handleConfirm = async () => {
    const trimmed = reason.trim();
    if (required && !trimmed) {
      setError(`${reasonLabel} is required.`);
      return;
    }
    setError(undefined);
    await onConfirm(trimmed);
    setReason('');
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setError(undefined);
          setReason('');
        }
        onOpenChange(next);
      }}
      title={title}
      description={description}
      consequences={consequences}
      confirmLabel={confirmLabel}
      dismissLabel="Keep Record"
      tone={tone}
      loading={loading}
      onConfirm={handleConfirm}
    >
      <Field label={reasonLabel} required={required} error={error}>
        <Textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={reasonPlaceholder}
          hasError={Boolean(error)}
          rows={3}
        />
      </Field>
    </ConfirmDialog>
  );
}
