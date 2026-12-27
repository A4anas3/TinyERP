import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/field';
import { dialNumber } from '@/lib/phone';
import { tinyAiService } from '@/services/tinyai';

const MAX_LENGTH = 1000;

/** Sends one WhatsApp message after the user confirms. wa.me is offered only when the bridge is offline. */
export function WhatsAppDialog({ action, row, onClose, onResult }) {
  const [message, setMessage] = useState(
    `Hello ${row.title}, thank you for your enquiry with our driving school. When is a good time to talk?`,
  );
  const mutation = useMutation({
    mutationFn: () => tinyAiService.sendWhatsApp(action.record_id, message.trim()),
    onSuccess: (result) => {
      onResult({ status: result.status, messageId: result.message_id, detail: result.detail });
      if (result.status !== 'offline') onClose();
    },
    onError: (error) => {
      // Without an answer the message may still have gone out.
      onResult({ status: error.status > 0 && error.status < 500 ? 'failed' : 'unknown', detail: error.message });
      onClose();
    },
  });
  const offline = mutation.data?.status === 'offline';

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && !mutation.isPending && onClose()}
      title="Send WhatsApp message"
      description={`${row.title} · ${action.phone}`}
      consequences="This sends the message from the school's WhatsApp number."
      confirmLabel={offline ? 'Try again' : 'Send message'}
      dismissLabel="Cancel"
      loading={mutation.isPending}
      confirmDisabled={!message.trim()}
      onConfirm={() => mutation.mutate()}
    >
      <Field label="Message" htmlFor="tinyai-whatsapp" required>
        <Textarea
          id="tinyai-whatsapp"
          rows={4}
          maxLength={MAX_LENGTH}
          value={message}
          disabled={mutation.isPending}
          onChange={(event) => setMessage(event.target.value)}
        />
      </Field>
      {offline && (
        <div role="alert" className="space-y-2 text-xs font-medium text-rose-700">
          <p>The WhatsApp bridge is offline. Nothing was sent. You can send it from your own WhatsApp.</p>
          <Button asChild variant="success" size="sm">
            <a
              href={`https://wa.me/${dialNumber(action.phone)}?text=${encodeURIComponent(message.trim())}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
            >
              <MessageCircle aria-hidden="true" />
              Open in WhatsApp
            </a>
          </Button>
        </div>
      )}
    </ConfirmDialog>
  );
}
