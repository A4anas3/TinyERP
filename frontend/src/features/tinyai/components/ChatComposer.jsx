import { AttachmentPrimitive, AuiIf, ComposerPrimitive, useAuiEvent, useAuiState } from '@assistant-ui/react';
import { ArrowUp, Plus, Sparkles, Square, X } from 'lucide-react';
import { useToast } from '@/context/ToastContext';

const MAX_PROMPT_LENGTH = 4000;
const MAX_IMAGES = 4;

const roundButton =
  'flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 sm:size-8';

function ImageAttachment({ attachment }) {
  return (
    <AttachmentPrimitive.Root className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 py-1 pr-1 pl-2 text-xs text-black">
      <span className="max-w-40 truncate">
        <AttachmentPrimitive.Name />
      </span>
      <AttachmentPrimitive.Remove
        aria-label={`Remove ${attachment.name}`}
        className="flex size-6 cursor-pointer items-center justify-center rounded-full text-rose-700 hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
      >
        <X className="size-3.5" aria-hidden="true" />
      </AttachmentPrimitive.Remove>
    </AttachmentPrimitive.Root>
  );
}

export function ChatComposer({ canStop }) {
  const { pushToast } = useToast();
  const hasText = useAuiState((state) => state.composer.text.trim().length > 0);
  const imageCount = useAuiState((state) => state.composer.attachments.length);

  const warnAboutImages = () =>
    pushToast({
      title: 'Check the attached images',
      description: `Attach up to ${MAX_IMAGES} JPG, PNG or WebP images of 5 MB or less.`,
      tone: 'warning',
    });
  useAuiEvent('composer.attachmentAddError', warnAboutImages);

  const checkBeforeSend = (event) => {
    if (!hasText) event.preventDefault(); // TinyAI needs a question, not only an image.
    else if (imageCount > MAX_IMAGES) {
      event.preventDefault();
      warnAboutImages();
    }
  };

  return (
    <ComposerPrimitive.Root
      onSubmit={checkBeforeSend}
      className="mx-auto w-full max-w-3xl rounded-3xl border border-slate-300 bg-white p-2.5 shadow-md focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-200"
    >
      {imageCount > 0 && (
        <div className="mb-2 flex flex-wrap gap-2 px-1" role="group" aria-label="Attached images">
          <ComposerPrimitive.Attachments>
            {({ attachment }) => <ImageAttachment attachment={attachment} />}
          </ComposerPrimitive.Attachments>
        </div>
      )}
      <ComposerPrimitive.Input
        aria-label="Message TinyAI"
        placeholder="Message TinyAI..."
        rows={1}
        maxRows={7}
        maxLength={MAX_PROMPT_LENGTH}
        cancelOnEscape={false}
        className="min-h-10 w-full resize-none bg-transparent px-3 py-2 text-sm text-black outline-none placeholder:text-zinc-700"
      />
      <div className="flex items-center gap-2 px-1">
        <ComposerPrimitive.AddAttachment
          aria-label="Attach images"
          disabled={imageCount >= MAX_IMAGES}
          className={`${roundButton} border border-slate-300 bg-white text-black hover:bg-indigo-50`}
        >
          <Plus className="size-4" aria-hidden="true" />
        </ComposerPrimitive.AddAttachment>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800">
          <Sparkles className="size-3.5" aria-hidden="true" />
          TinyAI
        </span>
        <AuiIf condition={(state) => state.thread.isRunning}>
          <ComposerPrimitive.Cancel
            aria-label="Stop"
            disabled={!canStop}
            className={`${roundButton} ml-auto bg-rose-600 text-white hover:bg-rose-700`}
          >
            <Square className="size-3 fill-current" aria-hidden="true" />
          </ComposerPrimitive.Cancel>
        </AuiIf>
        <AuiIf condition={(state) => !state.thread.isRunning}>
          {/* A plain submit button, so the form checks above also apply to clicks. */}
          <button
            type="submit"
            aria-label="Send"
            disabled={!hasText}
            className={`${roundButton} ml-auto bg-indigo-600 text-white hover:bg-indigo-700`}
          >
            <ArrowUp className="size-4 stroke-[2.5]" aria-hidden="true" />
          </button>
        </AuiIf>
      </div>
    </ComposerPrimitive.Root>
  );
}
