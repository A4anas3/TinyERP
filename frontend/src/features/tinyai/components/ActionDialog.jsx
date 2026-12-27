import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { useToast } from '@/context/ToastContext';
import { datetimeLocalToIstIso, errorDescription } from '@/features/staff/utils';
import { addDaysDateOnly, isOverdue, todayIst } from '@/lib/datetime';
import { WRITE_ACTIONS } from '../chatActions';

/** Confirms one change. Nothing is sent to the ERP until the user presses the confirm button. */
export function ActionDialog({ action, row, onClose, onDone }) {
  const config = WRITE_ACTIONS[action.type];
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const [at, setAt] = useState(() => `${addDaysDateOnly(todayIst(), 1)}T10:00`);
  const [note, setNote] = useState(config.defaultNote ?? '');
  const [channel, setChannel] = useState('CALL');

  const mutation = useMutation({
    mutationFn: () => config.run(action.record_id, { at, note: note.trim(), channel }),
    onSuccess: () => {
      for (const queryKey of config.refresh) void queryClient.invalidateQueries({ queryKey });
      pushToast({ title: config.success, description: row.title, tone: 'success' });
      onDone();
    },
  });

  const past = Boolean(at) && isOverdue(datetimeLocalToIstIso(at));
  const incomplete = !at || past || Boolean(config.noteLabel && !note.trim());

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && !mutation.isPending && onClose()}
      title={config.title}
      description={[row.title, row.subtitle].filter(Boolean).join(' · ')}
      consequences={config.consequences}
      confirmLabel={config.confirmLabel}
      dismissLabel="Cancel"
      loading={mutation.isPending}
      confirmDisabled={incomplete}
      onConfirm={() => mutation.mutate()}
    >
      {config.askChannel && (
        <Field label="Contacted by" htmlFor="tinyai-channel">
          <Select id="tinyai-channel" value={channel} onChange={(event) => setChannel(event.target.value)}>
            <option value="CALL">Call</option>
            <option value="WHATSAPP">WhatsApp</option>
            <option value="WALK_IN">Walk-in</option>
            <option value="EMAIL">Email</option>
          </Select>
        </Field>
      )}
      {config.noteLabel && (
        <Field label={config.noteLabel} htmlFor="tinyai-note" required>
          <Textarea
            id="tinyai-note"
            rows={2}
            maxLength={config.noteMaxLength}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
      )}
      <Field label={config.dateLabel} htmlFor="tinyai-at" required error={past ? 'Choose a time in the future.' : undefined}>
        <Input id="tinyai-at" type="datetime-local" value={at} onChange={(event) => setAt(event.target.value)} />
      </Field>
      {mutation.isError && (
        <p role="alert" className="text-xs font-medium text-rose-700">
          {errorDescription(mutation.error)}
        </p>
      )}
    </ConfirmDialog>
  );
}
