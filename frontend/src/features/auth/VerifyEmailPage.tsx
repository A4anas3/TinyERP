import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '@/layouts/AuthLayout';
import { authService } from '@/services/auth';
import { Button } from '@/components/ui/button';

export function VerifyEmailPage() {
  const ranRef = useRef(false);
  const [initialToken] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('token')?.trim() ?? '';
  });
  const [state, setState] = useState<'verifying' | 'success' | 'error'>(() =>
    initialToken ? 'verifying' : 'error',
  );
  const [message, setMessage] = useState(() =>
    initialToken
      ? 'Verifying your email address…'
      : 'The verification link is missing or incomplete. Request a new link below.',
  );

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    // Remove sensitive token from browser history immediately
    if (window.location.search) {
      window.history.replaceState(null, '', window.location.pathname);
    }

    if (!initialToken) return;

    void authService
      .verifyEmail({ token: initialToken })
      .then((res) => {
        setState('success');
        setMessage(res.message || 'Your email address has been verified.');
      })
      .catch((err) => {
        setState('error');
        setMessage(
          err instanceof Error
            ? err.message
            : 'This verification link is invalid, expired, or has already been used.',
        );
      });
  }, [initialToken]);

  return (
    <AuthLayout>
      <div className="flex flex-col items-center text-center">
        {state === 'verifying' && (
          <>
            <Loader2 className="mb-3 h-10 w-10 animate-spin text-indigo-600" aria-hidden="true" />
            <h1 className="text-lg font-bold text-black">Verifying email</h1>
            <p className="mt-1.5 text-xs text-slate-700 sm:text-sm">{message}</p>
          </>
        )}

        {state === 'success' && (
          <>
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-bold text-black">Email verified</h1>
            <p className="mt-1.5 text-xs text-slate-700 sm:text-sm">{message}</p>
            <Button asChild variant="primary" size="md" className="mt-5 w-full">
              <Link to="/login">Sign in</Link>
            </Button>
          </>
        )}

        {state === 'error' && (
          <>
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-100 text-rose-700">
              <AlertCircle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-bold text-black">Verification failed</h1>
            <p className="mt-1.5 text-xs text-slate-700 sm:text-sm">{message}</p>
            <div className="mt-5 flex w-full flex-col gap-2">
              <Button asChild variant="primary" size="md">
                <Link to="/resend-verification">Request a new link</Link>
              </Button>
              <Button asChild variant="secondary" size="sm">
                <Link to="/login">Back to sign in</Link>
              </Button>
            </div>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
