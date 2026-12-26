import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '@/layouts/AuthLayout';
import { authService } from '@/services/auth';
import { AppError } from '@/types/api';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';

function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function ResetPasswordPage() {
  const tokenRef = useRef<string>('');
  const readOnceRef = useRef(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [hasToken, setHasToken] = useState(true);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (readOnceRef.current) return;
    readOnceRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token')?.trim() ?? '';
    tokenRef.current = token;
    if (window.location.search) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    setHasToken(Boolean(token));
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!tokenRef.current || submitting) return;
    setError(null);

    const errors: Record<string, string> = {};
    if (newPassword.length < 8) {
      errors.newPassword = 'Password must be at least 8 characters.';
    } else if (utf8ByteLength(newPassword) > 72) {
      errors.newPassword = 'Password must not exceed 72 bytes in UTF-8.';
    }
    if (newPassword !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      passwordRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await authService.resetPassword({ token: tokenRef.current, newPassword });
      tokenRef.current = '';
      setDone(true);
    } catch (err) {
      if (err instanceof AppError) {
        setFieldErrors(err.getFieldErrorMap());
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to reset password.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!hasToken) {
    return (
      <AuthLayout>
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-rose-100 text-rose-700">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-bold text-black">Invalid reset link</h1>
          <p className="text-xs text-slate-700 sm:text-sm">
            This password reset link is missing or expired. Please request a fresh one.
          </p>
          <Button asChild variant="primary" size="md" className="w-full">
            <Link to="/forgot-password">Request reset link</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  if (done) {
    return (
      <AuthLayout>
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-bold text-black">Password updated</h1>
          <p className="text-xs text-slate-700 sm:text-sm">
            Your password has been reset. You can now sign in with your new password.
          </p>
          <Button asChild variant="primary" size="md" className="w-full">
            <Link to="/login">Sign in</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div className="mb-4">
        <h1 className="text-lg font-bold text-black sm:text-xl">Reset password</h1>
        <p className="mt-0.5 text-xs text-slate-700">Choose a new password for your account.</p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-3.5">
        <Field
          label="New password"
          htmlFor="reset-password"
          required
          hint="At least 8 characters (max 72 UTF-8 bytes)."
          error={fieldErrors.newPassword}
        >
          <Input
            ref={passwordRef}
            id="reset-password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            hasError={Boolean(fieldErrors.newPassword)}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </Field>

        <Field
          label="Confirm new password"
          htmlFor="reset-confirm"
          required
          error={fieldErrors.confirmPassword}
        >
          <Input
            id="reset-confirm"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            hasError={Boolean(fieldErrors.confirmPassword)}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </Field>

        <Button type="submit" variant="primary" size="lg" className="w-full" loading={submitting}>
          Update password
        </Button>
      </form>
    </AuthLayout>
  );
}
