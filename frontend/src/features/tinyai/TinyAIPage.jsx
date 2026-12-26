import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Check, Loader2, Plus, RotateCcw, SendHorizontal, Sparkles, Square } from 'lucide-react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { EmptyState } from '@/components/erp/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { tinyAiService } from '@/services/tinyai';
import { useTinyAiChat } from './useTinyAiChat';

const SHARED_SUGGESTIONS = [
  'What needs my attention today?',
  'Which lessons are booked for tomorrow?',
  'Which learners have overdue fees?',
  'Are any vehicle papers or services due soon?',
];
const OWNER_SUGGESTION = 'How much did we bill and receive this month?';
const MAX_PROMPT_LENGTH = 4000;

const markdownComponents = {
  table: ({ children }) => (
    <div className="my-2 overflow-x-auto rounded-md border border-slate-200">
      <table className="w-full text-left text-xs sm:text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-black">{children}</th>
  ),
  td: ({ children }) => (
    <td className="border-b border-slate-100 px-3 py-2 align-top tabular-nums">{children}</td>
  ),
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-indigo-700 underline">
      {children}
    </a>
  ),
};

function ServiceStatus() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['tinyai', 'health'],
    queryFn: ({ signal }) => tinyAiService.health(signal),
    refetchInterval: 60_000,
  });
  if (isPending) return null;
  if (isError) return <Badge tone="danger">Offline</Badge>;
  if (data.dependencies?.erp === 'down') return <Badge tone="warning">ERP data unavailable</Badge>;
  if (data.dependencies?.llm === 'down') return <Badge tone="warning">AI model offline</Badge>;
  return <Badge tone="success">Online</Badge>;
}

function StepIcon({ status }) {
  if (status === 'running') return <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />;
  if (status === 'completed') return <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />;
  return <AlertTriangle className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />;
}

function Answer({ message, onRetry, canRetry }) {
  const running = message.status === 'running';
  return (
    <div className="max-w-full space-y-2 sm:max-w-[85%]">
      {message.steps.length > 0 && (
        <ul className="space-y-1 text-xs text-zinc-700" aria-label="Lookups">
          {message.steps.map((step) => (
            <li key={step.id} className="flex items-center gap-1.5">
              <StepIcon status={step.status} />
              {step.title}
            </li>
          ))}
        </ul>
      )}
      {running && !message.text && (
        <p className="flex items-center gap-2 text-xs text-zinc-700 sm:text-sm">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Working on it…
        </p>
      )}
      {message.text && (
        <div className="space-y-2 text-xs leading-relaxed break-words text-black sm:text-sm [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
          <Markdown remarkPlugins={[remarkGfm]} disallowedElements={['img']} components={markdownComponents}>
            {message.text}
          </Markdown>
        </div>
      )}
      {message.status === 'stopped' && <p className="text-xs text-zinc-700">Stopped.</p>}
      {message.status === 'failed' && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-950"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span className="min-w-0 flex-1">{message.error}</span>
          <Button type="button" variant="secondary" size="sm" disabled={!canRetry} onClick={onRetry}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}

export function TinyAIPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const { messages, running, send, stop, startNew } = useTinyAiChat(user.authUserId);
  const [draft, setDraft] = useState('');
  const endRef = useRef(null);
  const suggestions = user.role === 'OWNER' ? [OWNER_SUGGESTION, ...SHARED_SUGGESTIONS] : SHARED_SUGGESTIONS;

  useEffect(() => {
    if (messages.length > 0) endRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [messages]);

  const submit = (event) => {
    event?.preventDefault();
    if (!draft.trim() || running) return;
    void send(draft);
    setDraft('');
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  };

  const handleStop = async () => {
    try {
      await stop();
    } catch (error) {
      pushToast({ title: 'Could not stop the answer', description: error.message, tone: 'error' });
    }
  };

  return (
    <div className="flex h-[calc(100dvh-10.5rem)] min-h-96 flex-col lg:h-[calc(100dvh-6.5rem)]">
      <ModuleHeader
        title="TinyAI"
        subtitle="Ask about learners, schedule, fleet and fees. TinyAI only reads data. It never changes records."
        actions={
          <>
            <ServiceStatus />
            <Button type="button" variant="secondary" size="sm" disabled={messages.length === 0} onClick={startNew}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New chat
            </Button>
          </>
        }
      />

      <Card className="flex min-h-0 flex-1 flex-col">
        <div
          role="log"
          aria-label="Conversation"
          aria-busy={Boolean(running)}
          className="erp-scroll min-h-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-4"
        >
          {messages.length === 0 ? (
            <EmptyState
              title="What would you like to know?"
              description="Answers come from live TinyERP records and follow your access rights."
              icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {suggestions.map((text) => (
                    <Button key={text} type="button" variant="secondary" size="sm" className="whitespace-normal" onClick={() => void send(text)}>
                      {text}
                    </Button>
                  ))}
                </div>
              }
            />
          ) : (
            messages.map((message) =>
              message.role === 'user' ? (
                <p
                  key={message.id}
                  className="ml-auto w-fit max-w-[85%] rounded-lg bg-brand-100 px-3 py-2 text-xs break-words whitespace-pre-wrap text-black sm:text-sm"
                >
                  {message.text}
                </p>
              ) : (
                <Answer
                  key={message.id}
                  message={message}
                  canRetry={!running}
                  onRetry={() => void send(message.prompt)}
                />
              ),
            )
          )}
          <div ref={endRef} />
        </div>

        <form onSubmit={submit} className="flex items-end gap-2 border-t border-border p-3">
          <Textarea
            aria-label="Message TinyAI"
            placeholder="Ask a question…"
            rows={1}
            maxLength={MAX_PROMPT_LENGTH}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            className="max-h-40 min-h-11 flex-1 resize-none sm:min-h-9"
          />
          {running ? (
            <Button type="button" variant="secondary" disabled={!running.runId} onClick={() => void handleStop()}>
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              Stop
            </Button>
          ) : (
            <Button type="submit" disabled={!draft.trim()}>
              <SendHorizontal className="h-4 w-4" aria-hidden="true" />
              Send
            </Button>
          )}
        </form>
      </Card>
      <p className="mt-1.5 text-center text-[11px] text-zinc-700">
        TinyAI can make mistakes. Check important figures in TinyERP.
      </p>
    </div>
  );
}
