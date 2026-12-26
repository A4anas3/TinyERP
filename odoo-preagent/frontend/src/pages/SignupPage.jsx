import React, { useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2, Lock, Mail, User } from "lucide-react";
import PageMeta from "@/components/PageMeta";
import { useAuth } from "@/lib/AuthContext";

function utf8Bytes(str) {
  return new TextEncoder().encode(str).length;
}

export default function SignupPage() {
  const { signup, resendVerification } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [createdUser, setCreatedUser] = useState(null);
  const [resentMsg, setResentMsg] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    if (password.length < 8) {
      setFieldErrors({ password: "Password must be at least 8 characters." });
      return;
    }
    if (utf8Bytes(password) > 72) {
      setFieldErrors({ password: "Password must not exceed 72 UTF-8 bytes." });
      return;
    }
    setSubmitting(true);
    try {
      const user = await signup({ email, password, fullName });
      setCreatedUser(user);
    } catch (err) {
      if (err?.fieldErrors) setFieldErrors(err.fieldErrors);
      if (err?.status === 429 && err?.retryAfter) {
        setError(`Too many requests. Please retry in ${err.retryAfter} seconds.`);
      } else {
        setError(err?.message || "Could not create account.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setError("");
    try {
      const res = await resendVerification(createdUser?.email || email);
      setResentMsg(res?.message || "Verification email resent.");
    } catch (err) {
      setError(err?.message || "Failed to resend verification email.");
    }
  };

  return (
    <div className="flex min-h-[100dvh] w-full items-center justify-center bg-muted/30 px-4 py-10">
      <PageMeta title="Create account | TinyERP Copilot" />

      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-lg">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground text-base font-bold shadow-sm">
            TE
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Create your account</h1>
          <p className="mt-1 text-sm text-muted-foreground">Get started with TinyERP Copilot</p>
        </div>

        {createdUser ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold text-foreground">Check your email to verify</h2>
            <p className="text-sm text-muted-foreground">
              We created an account for <span className="font-semibold text-foreground">{createdUser.email}</span>.
              Verify your email using the link sent to your inbox (or Mailpit in local dev) before signing in.
            </p>
            {resentMsg && (
              <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                {resentMsg}
              </p>
            )}
            {error && <p className="text-xs text-destructive">{error}</p>}
            <div className="flex flex-col gap-2 pt-2">
              <Link
                to="/login"
                className="w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Go to Sign in
              </Link>
              <button
                type="button"
                onClick={handleResend}
                className="w-full rounded-xl border border-border py-2 text-xs font-medium text-muted-foreground hover:bg-muted cursor-pointer"
              >
                Resend verification email
              </button>
            </div>
          </div>
        ) : (
          <>
            {error && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="signup-name" className="mb-1.5 block text-xs font-semibold text-foreground">
                  Full name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="signup-name"
                    type="text"
                    maxLength={150}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alice Smith"
                    className="w-full rounded-xl border border-border bg-background py-2.5 pl-9 pr-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                {fieldErrors.fullName && <p className="mt-1 text-xs text-destructive">{fieldErrors.fullName}</p>}
              </div>

              <div>
                <label htmlFor="signup-email" className="mb-1.5 block text-xs font-semibold text-foreground">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="signup-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alice@example.com"
                    className="w-full rounded-xl border border-border bg-background py-2.5 pl-9 pr-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                {fieldErrors.email && <p className="mt-1 text-xs text-destructive">{fieldErrors.email}</p>}
              </div>

              <div>
                <label htmlFor="signup-password" className="mb-1.5 block text-xs font-semibold text-foreground">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="signup-password"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full rounded-xl border border-border bg-background py-2.5 pl-9 pr-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                {fieldErrors.password && <p className="mt-1 text-xs text-destructive">{fieldErrors.password}</p>}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{submitting ? "Creating account..." : "Create account"}</span>
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-muted-foreground">
              Already have an account?{" "}
              <Link to="/login" className="font-semibold text-primary hover:underline">
                Sign in
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
