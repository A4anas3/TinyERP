import { useState } from 'react';
import { cn } from '@/lib/cn';
import { TinyAiAvatar } from './TinyAiAvatar';

const VIDEO_URL = `${import.meta.env.BASE_URL}tinyai-avatar.mp4`;

/** Plays public/tinyai-avatar.mp4 when that file exists. Until it loads, or without it, shows the icon. */
export function AvatarVideo() {
  const [state, setState] = useState('loading');
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  return (
    <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-indigo-200 bg-indigo-50">
      {state !== 'ready' && <TinyAiAvatar className="size-16 rounded-2xl" />}
      {state !== 'missing' && (
        <video
          src={VIDEO_URL}
          autoPlay={!reducedMotion}
          muted
          loop
          playsInline
          aria-hidden="true"
          onLoadedData={() => setState('ready')}
          onError={() => setState('missing')}
          className={cn('absolute inset-0 size-full object-cover', state !== 'ready' && 'opacity-0')}
        />
      )}
    </div>
  );
}
