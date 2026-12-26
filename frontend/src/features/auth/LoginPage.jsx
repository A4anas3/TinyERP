import { useCallback, useRef, useState } from 'react';
import { AlertCircle, BriefcaseBusiness, Car, GraduationCap, KeyRound, ShieldCheck } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { AuthLayout } from '@/layouts/AuthLayout';
import { getRoleHomePath } from '@/permissions/permissions';
import { AppError } from '@/types/api';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import { GoogleSignInButton } from './GoogleSignInButton';

export function LoginPage() {
  const { login, loginWithGoogle, loginWithDevToken, sessionNotice, clearSessionNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const emailRef = useRef(null);
  const passwordRef = useRef(null);

  const [email, setEmail] = useState(
    import.meta.env.DEV ? (import.meta.env.VITE_DEV_EMAIL ?? '') : '',
  );
  const [password, setPassword] = useState(
    import.meta.env.DEV ? (import.meta.env.VITE_DEV_PASSWORD ?? '') : '',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  // DEV-only test JWT state (never rendered or reachable in production builds)
  const [devJwt, setDevJwt] = useState('');
  const [showDevPanel, setShowDevPanel] = useState(false);

  const redirectAfterLogin = useCallback(
    (role) => {
      if (!role) {
        navigate('/account-pending', { replace: true });
        return;
      }
      const from = (location.state)?.from?.pathname;
      if (from && from !== '/login' && from !== '/account-pending') {
        navigate(from, { replace: true });
      } else {
        navigate(getRoleHomePath(role), { replace: true });
      }
    },
    [location.state, navigate],
  );

  const signIn = async (email, password) => {
    clearSessionNotice();
    setError(null);
    const nextFieldErrors = {};
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      nextFieldErrors.email = 'Enter a valid email address.';
    }
    if (!password) {
      nextFieldErrors.password = 'Password is required.';
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      if (nextFieldErrors.email) emailRef.current?.focus();
      else if (nextFieldErrors.password) passwordRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const identity = await login(trimmedEmail, password);
      redirectAfterLogin(identity?.role ?? null);
    } catch (err) {
      if (err instanceof AppError) {
        const map = err.getFieldErrorMap();
        setFieldErrors(map);
        setError(err.message);
        if (map.email) emailRef.current?.focus();
        else if (map.password) passwordRef.current?.focus();
      } else {
        setError(err instanceof Error ? err.message : 'Unable to sign in. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleCredential = useCallback(
    async (idToken) => {
      clearSessionNotice();
      setError(null);
      setSubmitting(true);
      try {
        const identity = await loginWithGoogle(idToken);
        redirectAfterLogin(identity?.role ?? null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Google sign-in failed.');
      } finally {
        setSubmitting(false);
      }
    },
    [clearSessionNotice, loginWithGoogle, redirectAfterLogin],
  );

  const handleDevTokenSubmit = async (e) => {
    e.preventDefault();
    if (!import.meta.env.DEV) return;
    setError(null);
    setSubmitting(true);
    try {
      const identity = await loginWithDevToken(devJwt);
      redirectAfterLogin(identity?.role ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid development JWT.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <div className="mb-4">
        <h1 className="text-lg font-bold text-black sm:text-xl">Sign in</h1>
        <p className="mt-0.5 text-xs text-slate-700">
          Access your FirstGear Driving School workspace.
        </p>
      </div>

      {import.meta.env.DEV && import.meta.env.VITE_DEV_PASSWORD && (
        <fieldset className="mb-5" disabled={submitting}>
          <legend className="mb-2 text-xs font-semibold text-slate-600">Local test profiles</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['Owner', ShieldCheck],
              ['Staff', BriefcaseBusiness],
              ['Instructor', Car],
              ['Learner', GraduationCap],
            ].map(([role, Icon]) => (
              <button
                key={role}
                type="button"
                aria-label={`Sign in as ${role}`}
                className="flex flex-col items-center gap-1.5 rounded-lg border border-brand-100 py-3 text-xs font-medium text-brand-700 hover:border-brand-500 hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-600 disabled:opacity-50"
                onClick={() => {
                  const address = `test.${role.toLowerCase()}@firstgear.local`;
                  setEmail(address);
                  setPassword(import.meta.env.VITE_DEV_PASSWORD);
                  void signIn(address, import.meta.env.VITE_DEV_PASSWORD);
                }}
              >
                <span className="rounded-full bg-brand-600 p-2 text-white">
                  <Icon size={18} aria-hidden="true" />
                </span>
                {role}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {(error || sessionNotice) && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{error ?? sessionNotice}</span>
        </div>
      )}

      <form onSubmit={(e) => {
        e.preventDefault();
        void signIn(email, password);
      }} noValidate className="space-y-3.5">
        <Field label="Email address" htmlFor="login-email" required error={fieldErrors.email}>
          <Input
            ref={emailRef}
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            hasError={Boolean(fieldErrors.email)}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </Field>

        <Field label="Password" htmlFor="login-password" required error={fieldErrors.password}>
          <Input
            ref={passwordRef}
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            hasError={Boolean(fieldErrors.password)}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
          />
        </Field>

        <div className="flex items-center justify-between text-xs">
          <Link to="/forgot-password" className="font-medium text-indigo-700 hover:underline">
            Forgot password?
          </Link>
          <Link to="/resend-verification" className="font-medium text-slate-700 hover:underline">
            Resend verification
          </Link>
        </div>

        <Button type="submit" variant="primary" size="lg" className="w-full" loading={submitting}>
          Sign in
        </Button>
      </form>

      <div className="mt-3">
        <GoogleSignInButton onCredential={handleGoogleCredential} disabled={submitting} />
      </div>

      <p className="mt-4 text-center text-xs text-slate-700">
        New to FirstGear?{' '}
        <Link to="/signup" className="font-semibold text-indigo-700 hover:underline">
          Create an account
        </Link>
      </p>

      {import.meta.env.DEV && (
        <div className="mt-5 border-t border-dashed border-amber-300 pt-3">
          <button
            type="button"
            onClick={() => setShowDevPanel((prev) => !prev)}
            className="flex w-full items-center justify-center gap-1.5 rounded-md bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            {showDevPanel ? 'Hide dev test JWT login' : 'Dev only: paste school test JWT'}
          </button>
          {showDevPanel && (
            <form onSubmit={(e) => void handleDevTokenSubmit(e)} className="mt-2.5 space-y-2">
              <Field
                label="School test JWT (no refresh, dev mode only)"
                htmlFor="dev-jwt"
                hint="Generate with scripts/dev-token.py"
              >
                <Textarea
                  id="dev-jwt"
                  rows={3}
                  value={devJwt}
                  onChange={(e) => setDevJwt(e.target.value)}
                  placeholder="eyJhbGciOiJIUzI1NiJ9..."
                  className="font-mono text-[11px]"
                />
              </Field>
              <Button
                type="submit"
                variant="warning"
                size="sm"
                className="w-full"
                loading={submitting}
              >
                Sign in with dev token
              </Button>
            </form>
          )}
        </div>
      )}
    </AuthLayout>
  );
}
