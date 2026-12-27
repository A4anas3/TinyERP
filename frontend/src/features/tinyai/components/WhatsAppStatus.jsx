import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Check, CheckCheck } from 'lucide-react';
import { cn } from '@/lib/cn';
import { tinyAiService } from '@/services/tinyai';

const POLL_MS = 3000;
const MAX_POLLS = 40;
const FINAL = new Set(['delivered', 'read']);

const VIEW = {
  sent: { label: 'Sent, waiting for delivery', icon: Check, tone: 'border-amber-300 bg-amber-50 text-amber-900' },
  delivered: { label: 'Delivered', icon: CheckCheck, tone: 'border-emerald-300 bg-emerald-50 text-emerald-800' },
  read: { label: 'Delivered and read', icon: CheckCheck, tone: 'border-emerald-300 bg-emerald-50 text-emerald-800' },
  failed: { label: 'Failed', icon: AlertTriangle, tone: 'border-rose-300 bg-rose-50 text-rose-900' },
  offline: { label: 'Not sent: bridge offline', icon: AlertTriangle, tone: 'border-rose-300 bg-rose-50 text-rose-900' },
  unknown: { label: 'Not confirmed', icon: AlertTriangle, tone: 'border-amber-300 bg-amber-50 text-amber-900' },
};

/** Delivery state of the last WhatsApp message sent from this row. Checks for about two minutes. */
export function WhatsAppStatus({ result, onResult }) {
  const waiting = result.status === 'sent' && Boolean(result.messageId);
  const { data } = useQuery({
    queryKey: ['tinyai', 'whatsapp', result.messageId],
    queryFn: ({ signal }) => tinyAiService.whatsAppStatus(result.messageId, signal),
    enabled: waiting,
    refetchInterval: ({ state }) =>
      FINAL.has(state.data?.status) || state.dataUpdateCount + state.errorUpdateCount >= MAX_POLLS ? false : POLL_MS,
  });

  useEffect(() => {
    if (waiting && FINAL.has(data?.status)) onResult({ ...result, status: data.status });
  }, [waiting, data?.status, result, onResult]);

  const { label, icon: Icon, tone } = VIEW[result.status] ?? VIEW.unknown;
  return (
    <p role="status" className={cn('flex w-fit items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium', tone)}>
      <Icon className="size-3 shrink-0" aria-hidden="true" />
      <span>
        WhatsApp: {label}
        {result.detail && result.status !== 'offline' ? `. ${result.detail}` : ''}
      </span>
    </p>
  );
}
