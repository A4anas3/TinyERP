import { useState } from 'react';
import { AssistantRuntimeProvider, ThreadPrimitive } from '@assistant-ui/react';
import { ArrowDown, History } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { AssistantPanel } from './components/AssistantPanel';
import { ChatComposer } from './components/ChatComposer';
import { AssistantMessage, UserMessage } from './components/ChatMessages';
import { HistorySidebar } from './components/HistorySidebar';
import { ServiceStatus } from './components/ServiceStatus';
import { TinyAiAvatar } from './components/TinyAiAvatar';
import { sessionStatus } from './sessionGroups';
import { useTinyAiRuntime } from './tinyAiRuntime';
import { useTinyAiChat } from './useTinyAiChat';

const SHARED_SUGGESTIONS = [
  'Which enquiry follow-ups are due today?',
  'Which RTO tests are coming up this week?',
  'Which learners have overdue fees?',
  'Are any vehicle papers or services due soon?',
];
const OWNER_SUGGESTION = 'How much did we bill and receive this month?';

function Welcome({ suggestions }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-2 text-center">
      <div className="flex items-center gap-2.5">
        <TinyAiAvatar className="size-9" />
        <h2 className="text-lg font-bold text-black sm:text-2xl">What would you like to know?</h2>
      </div>
      <p className="text-xs text-zinc-700 sm:text-sm">
        Answers come from live TinyERP records and follow your access rights.
      </p>
      <div className="mt-1 grid w-full max-w-4xl gap-2 sm:grid-cols-2">
        {suggestions.map((text) => (
          <ThreadPrimitive.Suggestion key={text} prompt={text} send asChild>
            <Button type="button" variant="secondary" className="justify-start text-left whitespace-normal">
              {text}
            </Button>
          </ThreadPrimitive.Suggestion>
        ))}
      </div>
    </div>
  );
}

export function TinyAIPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const chat = useTinyAiChat(user.authUserId);
  const { messages, running, activeId } = chat;
  const [historyOpen, setHistoryOpen] = useState(false);
  const suggestions = user.role === 'OWNER' ? [OWNER_SUGGESTION, ...SHARED_SUGGESTIONS] : SHARED_SUGGESTIONS;

  const report = (title) => (error) => pushToast({ title, description: error.message, tone: 'error' });
  const runtime = useTinyAiRuntime(chat, { onStopError: report('Could not stop the answer') });

  const sidebar = (
    <HistorySidebar
      sessions={chat.sessions}
      activeId={activeId}
      onSelect={() => setHistoryOpen(false)}
      onDelete={(id) => void chat.deleteSession(id).catch(report('Could not stop the deleted session'))}
    />
  );

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <div className="flex h-[calc(100dvh-10.5rem)] min-h-96 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-sm lg:h-[calc(100dvh-6.5rem)]">
        <aside aria-label="Chat history" className="hidden w-52 shrink-0 border-r border-slate-200 bg-white p-2 lg:block">
          {sidebar}
        </aside>
        <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
          <DialogContent title="Sessions" size="sm">
            <div className="h-[60vh]">{sidebar}</div>
          </DialogContent>
        </Dialog>

        <section className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-1.5">
            <Button type="button" variant="ghost" size="icon" className="relative lg:hidden" aria-label="Open sessions" onClick={() => setHistoryOpen(true)}>
              <History aria-hidden="true" />
              {chat.sessions.some((session) => sessionStatus(session) === 'running') && (
                <span className="absolute top-1 right-1 size-2 animate-pulse rounded-full bg-indigo-600" aria-hidden="true" />
              )}
            </Button>
            <h1 className="min-w-0 flex-1 truncate text-sm font-semibold text-black">{chat.title ?? 'TinyAI'}</h1>
            <div className="xl:hidden">
              <ServiceStatus />
            </div>
          </header>

          <ThreadPrimitive.Root className="flex min-h-0 flex-1 flex-col">
            <ThreadPrimitive.Viewport role="log" aria-label="Conversation" aria-busy={Boolean(running)} className="erp-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2">
              {messages.length === 0 && <Welcome suggestions={suggestions} />}
              <div className="mx-auto max-w-5xl space-y-3">
                <ThreadPrimitive.Messages>
                  {({ message: { metadata } }) => {
                    const message = metadata.custom.source;
                    // assistant-ui may add a placeholder of its own for a moment while a run starts.
                    if (!message) return null;
                    if (message.role === 'user') return <UserMessage message={message} />;
                    return (
                      <AssistantMessage
                        message={message}
                        canRetry={!running}
                        onRetry={() => void chat.send(message.prompt, message.images)}
                        onActionDone={chat.markActionDone}
                      />
                    );
                  }}
                </ThreadPrimitive.Messages>
              </div>
            </ThreadPrimitive.Viewport>

            <div className="relative shrink-0 px-3 pt-1 pb-1.5">
              <ThreadPrimitive.ScrollToBottom
                aria-label="Jump to latest message"
                className="absolute -top-10 left-1/2 flex size-8 -translate-x-1/2 cursor-pointer items-center justify-center rounded-full border border-slate-300 bg-white text-black shadow-md hover:bg-indigo-50 disabled:hidden"
              >
                <ArrowDown className="size-4" aria-hidden="true" />
              </ThreadPrimitive.ScrollToBottom>
              <ChatComposer canStop={Boolean(running?.runId)} />
              <p className="mt-1 text-center text-[10px] text-zinc-700">
                TinyAI can make mistakes. Check important figures in TinyERP.
              </p>
            </div>
          </ThreadPrimitive.Root>
        </section>

        <AssistantPanel />
      </div>
    </AssistantRuntimeProvider>
  );
}
