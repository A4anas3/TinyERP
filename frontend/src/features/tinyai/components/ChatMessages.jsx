import { useRef } from 'react';
import { MessagePrimitive } from '@assistant-ui/react';
import { MarkdownTextPrimitive } from '@assistant-ui/react-markdown';
import { AlertTriangle, Loader2, Paperclip, RotateCcw, User } from 'lucide-react';
import remarkGfm from 'remark-gfm';
import { Button } from '@/components/ui/button';
import { printAnswer } from '../chatActions';
import { ActionButtons } from './ActionButtons';
import { StepRow, StepsCard, TaskChecklist } from './StepsCard';
import { TinyAiAvatar } from './TinyAiAvatar';

const markdownComponents = {
  table: ({ children }) => (
    <div className="my-2 overflow-x-auto rounded-xl border border-slate-200">
      <table className="w-full text-left text-xs sm:text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-indigo-200 bg-indigo-50 px-3 py-2 font-semibold text-black">{children}</th>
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

const groupSteps = (part) =>
  part.type === 'tool-call' || (part.type === 'data' && part.name === 'todos') ? ['group-steps'] : null;

export function UserMessage({ message }) {
  return (
    <MessagePrimitive.Root className="flex justify-end gap-2">
      <div className="flex max-w-[85%] min-w-0 flex-col items-end gap-1 sm:max-w-[78%]">
        <p className="w-fit max-w-full rounded-2xl border border-indigo-200 bg-indigo-100 px-4 py-2 text-xs break-words whitespace-pre-wrap text-black sm:text-sm">
          {message.text}
        </p>
        {message.imageCount > 0 && (
          <span className="flex items-center gap-1 text-[11px] text-zinc-700">
            <Paperclip className="size-3" aria-hidden="true" />
            {message.imageCount} {message.imageCount === 1 ? 'image' : 'images'}
          </span>
        )}
      </div>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-zinc-700" aria-hidden="true">
        <User className="size-4" />
      </span>
    </MessagePrimitive.Root>
  );
}

export function AssistantMessage({ message, canRetry, onRetry, onActionDone }) {
  const contentRef = useRef(null);
  const running = message.status === 'running';

  const renderPart = ({ part, children }) => {
    switch (part.type) {
      case 'group-steps':
        return (
          <StepsCard steps={message.steps} running={running} durationMs={message.durationMs}>
            {children}
          </StepsCard>
        );
      case 'tool-call':
        return <StepRow step={part.artifact} />;
      case 'data':
        if (part.name === 'todos') return <TaskChecklist todos={part.data} />;
        return (
          <ActionButtons
            actions={part.data}
            doneActions={message.doneActions}
            onDone={(key) => onActionDone(message.id, key)}
            onExport={() => printAnswer(contentRef.current, message.prompt)}
          />
        );
      case 'text':
        return (
          <div ref={contentRef}>
            <MarkdownTextPrimitive
              smooth={false}
              remarkPlugins={[remarkGfm]}
              disallowedElements={['img']}
              components={markdownComponents}
              className="space-y-2 text-xs leading-relaxed break-words text-black sm:text-sm [&_h1]:font-bold [&_h2]:font-bold [&_h3]:font-semibold [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
            />
          </div>
        );
      case 'indicator':
        return (
          <p className="flex items-center gap-2 text-xs text-zinc-700">
            <Loader2 className="size-3.5 animate-spin text-indigo-600" aria-hidden="true" />
            Thinking…
          </p>
        );
      default:
        return <></>;
    }
  };

  return (
    <MessagePrimitive.Root className="flex gap-2">
      <TinyAiAvatar />
      <div className="min-w-0 flex-1 space-y-3">
        <MessagePrimitive.GroupedParts groupBy={groupSteps}>{renderPart}</MessagePrimitive.GroupedParts>
        {message.status === 'stopped' && <p className="text-xs text-zinc-700">Stopped.</p>}
        {message.status === 'failed' && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-950"
          >
            <AlertTriangle className="size-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span className="min-w-0 flex-1">{message.error}</span>
            <Button type="button" variant="secondary" size="sm" disabled={!canRetry} onClick={onRetry}>
              <RotateCcw aria-hidden="true" />
              Try again
            </Button>
          </div>
        )}
      </div>
    </MessagePrimitive.Root>
  );
}
