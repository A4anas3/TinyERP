import { useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Select, Textarea } from '@/components/ui/field';
import { enumLabel, statusTone } from '../utils';

export function StatusBadge({ status, label }: { status: string | null | undefined; label?: string }) {
  if (!status) return <span className="text-slate-500">—</span>;
  return <Badge tone={statusTone(status)}>{label ?? enumLabel(status)}</Badge>;
}

export function PageSizeSelector({
  size,
  onChange,
}: {
  size: number;
  onChange: (nextSize: number) => void;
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

export function InfoItem({ label, children }: { label: string; children: ReactNode }) {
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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  consequences?: ReactNode;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  required?: boolean;
  confirmLabel?: string;
  tone?: 'primary' | 'danger' | 'warning';
  loading?: boolean;
  onConfirm: (reason: string) => void | Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();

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
