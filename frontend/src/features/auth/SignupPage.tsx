import { useRef, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '@/layouts/AuthLayout';
import { authService } from '@/services/auth';
import { AppError } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';

function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function SignupPage() {
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const errors: Record<string, string> = {};
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length > 150) {
      errors.fullName = 'Full name must not exceed 150 characters.';
    }
    if (!trimmedEmail || !trimmedEmail.includes('@') || trimmedEmail.length > 255) {
      errors.email = 'Enter a valid email address.';
    }
    if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters.';
    } else if (utf8ByteLength(password) > 72) {
      errors.password = 'Password must not exceed 72 bytes in UTF-8.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (errors.fullName) nameRef.current?.focus();
      else if (errors.email) emailRef.current?.focus();
      else if (errors.password) passwordRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await authService.signup({
        email: trimmedEmail,
        password,
        fullName: trimmedName || undefined,
      });
      setDone(true);
    } catch (err) {
      if (err instanceof AppError) {
        const map = err.getFieldErrorMap();
        setFieldErrors(map);
        setError(err.message);
        if (map.fullName) nameRef.current?.focus();
        else if (map.email) emailRef.current?.focus();
        else if (map.password) passwordRef.current?.focus();
      } else {
        setError(err instanceof Error ? err.message : 'Unable to create account.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <AuthLayout>
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-bold text-black">Check your email</h1>
          <p className="mt-1.5 text-xs text-slate-700 sm:text-sm">
            If your email can be registered, we have sent a verification link. Verify your email
            before signing in.
          </p>
          <div className="mt-5 flex w-full flex-col gap-2">
            <Button asChild variant="primary" size="md">
              <Link to="/login">Go to sign in</Link>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <Link to="/resend-verification">Resend verification email</Link>
            </Button>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div className="mb-4">
        <h1 className="text-lg font-bold text-black sm:text-xl">Create account</h1>
        <p className="mt-0.5 text-xs text-slate-700">
          Register for FirstGear Driving School access.
        </p>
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
        <Field label="Full name" htmlFor="signup-name" error={fieldErrors.fullName}>
          <Input
            ref={nameRef}
            id="signup-name"
            type="text"
            autoComplete="name"
            value={fullName}
            hasError={Boolean(fieldErrors.fullName)}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Aarav Sharma"
          />
        </Field>

        <Field label="Email address" htmlFor="signup-email" required error={fieldErrors.email}>
          <Input
            ref={emailRef}
            id="signup-email"
            type="email"
            autoComplete="email"
            value={email}
            hasError={Boolean(fieldErrors.email)}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </Field>

        <Field
          label="Password"
          htmlFor="signup-password"
          required
          hint="At least 8 characters (max 72 UTF-8 bytes)."
          error={fieldErrors.password}
        >
          <Input
            ref={passwordRef}
            id="signup-password"
            type="password"
            autoComplete="new-password"
            value={password}
            hasError={Boolean(fieldErrors.password)}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Create a strong password"
          />
        </Field>

        <Button type="submit" variant="primary" size="lg" className="w-full" loading={submitting}>
          Create account
        </Button>
      </form>

      <p className="mt-4 text-center text-xs text-slate-700">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-indigo-700 hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
