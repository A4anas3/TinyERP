import { useEffect, useRef, useState } from 'react';
import { env } from '@/config/env';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: { theme?: string; size?: string; width?: number; text?: string },
          ) => void;
        };
      };
    };
  }
}

export function GoogleSignInButton({
  onCredential,
  disabled = false,
}: {
  onCredential: (idToken: string) => void | Promise<void>;
  disabled?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!env.googleClientId) return;

    const initButton = () => {
      if (!window.google?.accounts?.id || !containerRef.current) return false;
      containerRef.current.innerHTML = '';
      window.google.accounts.id.initialize({
        client_id: env.googleClientId,
        callback: (res) => {
          if (res.credential && !disabled) {
            void onCredential(res.credential);
          }
        },
      });
      window.google.accounts.id.renderButton(containerRef.current, {
        theme: 'outline',
        size: 'large',
        width: 340,
        text: 'continue_with',
      });
      setReady(true);
      return true;
    };

    if (initButton()) return;

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]',
    );
    const script = existingScript ?? document.createElement('script');
    if (!existingScript) {
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    const onLoad = () => {
      initButton();
    };
    script.addEventListener('load', onLoad);
    return () => script.removeEventListener('load', onLoad);
  }, [onCredential, disabled]);

  if (!env.googleClientId) {
    return null;
  }

  return (
    <div className="space-y-2">
      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-slate-200" />
        <span className="mx-3 shrink-0 text-[11px] font-medium uppercase text-slate-500">or</span>
        <div className="flex-grow border-t border-slate-200" />
      </div>
      <div
        ref={containerRef}
        className="flex min-h-11 items-center justify-center"
        aria-label="Sign in with Google"
      />
      {!ready && (
        <p className="text-center text-[11px] text-slate-500">Loading Google Sign-In…</p>
      )}
    </div>
  );
}
