import { useState, type ReactNode } from 'react';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { Field, Textarea } from '@/components/ui/Field';

export interface ConfirmReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  consequences?: ReactNode;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  reasonRequired?: boolean;
  confirmLabel?: string;
  dismissLabel?: string;
  tone?: 'primary' | 'danger' | 'warning';
  loading?: boolean;
  extraFields?: ReactNode;
  confirmDisabled?: boolean;
  onConfirm: (reason: string) => void | Promise<void>;
}

/**
 * Reusable destructive/action confirmation dialog capturing an optional or required reason.
 */
export function ConfirmReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  consequences,
  reasonLabel = 'Reason',
  reasonPlaceholder = 'Enter reason for this action…',
  reasonRequired = false,
  confirmLabel = 'Confirm',
  dismissLabel = 'Keep Record',
  tone = 'danger',
  loading = false,
  extraFields,
  confirmDisabled = false,
  onConfirm,
}: ConfirmReasonDialogProps) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setReason('');
      setError(null);
    }
    onOpenChange(next);
  };

  const handleConfirm = async () => {
    const trimmed = reason.trim();
    if (reasonRequired && !trimmed) {
      setError(`${reasonLabel} is required.`);
      return;
    }
    setError(null);
    await onConfirm(trimmed);
    setReason('');
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={title}
      description={description}
      consequences={consequences}
      confirmLabel={confirmLabel}
      dismissLabel={dismissLabel}
      tone={tone}
      loading={loading}
      confirmDisabled={confirmDisabled}
      onConfirm={handleConfirm}
    >
      {extraFields}
      <Field label={reasonLabel} htmlFor="confirm-reason-input" required={reasonRequired} error={error ?? undefined}>
        <Textarea
          id="confirm-reason-input"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (error) setError(null);
          }}
          placeholder={reasonPlaceholder}
          hasError={Boolean(error)}
          maxLength={500}
          rows={3}
        />
      </Field>
    </ConfirmDialog>
  );
}
