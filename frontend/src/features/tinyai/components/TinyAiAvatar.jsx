import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/cn';

export function TinyAiAvatar({ className }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm [&_svg]:size-1/2',
        className,
      )}
    >
      <Sparkles />
    </span>
  );
}
