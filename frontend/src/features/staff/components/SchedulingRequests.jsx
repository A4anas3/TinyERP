import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DateTime } from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Select, Textarea } from '@/components/ui/field';
import { staffApi } from '../api';

const channels = { CALL: 'Phone', WHATSAPP: 'WhatsApp', IN_PERSON: 'In person' };

export function SchedulingRequests({ learnerId, collapsible = false }) {
  const client = useQueryClient();
  const [channel, setChannel] = useState('CALL');
  const [text, setText] = useState('');
  const queryKey = ['scheduling-requests', learnerId];
  const history = useQuery({
    queryKey, enabled: Boolean(learnerId),
    queryFn: ({ signal }) => staffApi.schedulingRequests(learnerId, signal),
  });
  const save = useMutation({
    mutationFn: () => staffApi.saveSchedulingRequest(learnerId, { channel, text: text.trim() }),
    onSuccess: () => {
      setText('');
      return client.invalidateQueries({ queryKey });
    },
  });
  if (!learnerId) return null;

  const content = (
    <section className="my-2 space-y-2 rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-800">
      {!collapsible && <h4 className="font-semibold">Learner requests</h4>}
      {history.isLoading && <p>Loading requests…</p>}
      {history.isError && <p role="alert">Could not load previous requests.</p>}
      <div className="max-h-36 space-y-2 overflow-auto">
        {history.data?.map(entry => (
          <div key={entry.id}>
            <p className="whitespace-pre-wrap break-words">{entry.text}</p>
            <p className="text-slate-600">{channels[entry.channel]} · {entry.recordedBy} · <DateTime value={entry.recordedAt} mode="datetime" /></p>
          </div>
        ))}
      </div>
      <Textarea aria-label="What did the learner request?" rows={2} maxLength={500}
        placeholder="e.g. Prefers 7 AM, home pickup and an automatic car. Call back Friday."
        value={text} disabled={save.isPending} onChange={e => { setText(e.target.value); save.reset(); }} />
      <div className="flex flex-wrap items-center gap-2">
        <div><Select aria-label="Contact method" value={channel} disabled={save.isPending} onChange={e => setChannel(e.target.value)}>
          {Object.entries(channels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </Select></div>
        <Button type="button" size="sm" disabled={!text.trim() || save.isPending} onClick={() => save.mutate()}>Save request</Button>
      </div>
      {save.isError && <p role="alert">Request could not be saved. Try again.</p>}
      <p role="status">{save.isSuccess ? 'Request saved. ' : ''}Saving a request leaves the schedule and confirmation unchanged.</p>
    </section>
  );
  if (!collapsible) return content;
  return (
    <details>
      <summary className="cursor-pointer py-1 font-medium text-primary">
        Learner requests{history.data && ' (' + history.data.length + ')'}
        {history.isError && ' unavailable'}
      </summary>
      {content}
    </details>
  );
}
