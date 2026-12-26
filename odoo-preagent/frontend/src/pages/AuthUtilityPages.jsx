import React, { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import PageMeta from "@/components/PageMeta";
import { useAuth } from "@/lib/AuthContext";

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const { verifyEmail } = useAuth();
  const calledRef = useRef(false);
  const token = params.get("token") || "";
  const [state, setState] = useState(token ? "loading" : "error");
  const [message, setMessage] = useState(token ? "" : "Missing verification token.");

  useEffect(() => {
    if (!token || calledRef.current) return;
    calledRef.current = true; // Guard against React StrictMode double-calling single-use token
    verifyEmail(token)
      .then((res) => {
        setState("success");
        setMessage(res?.message || "Email verified successfully.");
      })
      .catch((err) => {
        setState("error");
        setMessage(err?.message || "Invalid or expired verification token.");
      });
  }, [token, verifyEmail]);

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-muted/30 px-4">
      <PageMeta title="Verify email | TinyERP Copilot" />
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-lg space-y-4">
        {state === "loading" && (
          <>
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Verifying your email...</p>
          </>
        )}
        {state === "success" && (
          <>
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
            <h1 className="text-xl font-bold">Email Verified</h1>
            <p className="text-sm text-muted-foreground">{message}</p>
            <Link to="/login" className="inline-block w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground">
              Sign in
            </Link>
          </>
        )}
        {state === "error" && (
          <>
            <AlertCircle className="mx-auto h-10 w-10 text-destructive" />
            <h1 className="text-xl font-bold">Verification Failed</h1>
            <p className="text-sm text-muted-foreground">{message}</p>
            <Link to="/login" className="inline-block w-full rounded-xl border border-border py-2.5 text-sm font-semibold">
              Back to Sign in
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const { forgotPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);
    try {
      const res = await forgotPassword(email);
      setMessage(res?.message || "If an account exists for that email, a password reset link has been sent.");
    } catch (err) {
      setError(err?.message || "Could not request password reset.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-muted/30 px-4">
      <PageMeta title="Forgot password | TinyERP Copilot" />
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-lg">
        <h1 className="text-xl font-bold text-foreground">Reset your password</h1>
        <p className="mt-1 text-sm text-muted-foreground">Enter your email to receive a reset link.</p>
        {message && <p className="mt-4 rounded-xl bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">{message}</p>}
        {error && <p className="mt-4 rounded-xl bg-destructive/10 p-3 text-xs text-destructive">{error}</p>}
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
          >
            {submitting ? "Sending..." : "Send reset link"}
          </button>
        </form>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          <Link to="/login" className="text-primary hover:underline">Back to Sign in</Link>
        </p>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const { resetPassword, logout } = useAuth();
  const token = params.get("token") || "";
  const [newPassword, setNewPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await resetPassword({ token, newPassword });
      await logout();
      setDone(true);
    } catch (err) {
      setError(err?.message || "Invalid or expired reset token.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-muted/30 px-4">
      <PageMeta title="Set new password | TinyERP Copilot" />
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-lg">
        <h1 className="text-xl font-bold text-foreground">Choose a new password</h1>
        {done ? (
          <div className="mt-4 space-y-4">
            <p className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
              Password updated successfully. Please sign in with your new password.
            </p>
            <Link to="/login" className="block w-full rounded-xl bg-primary py-2.5 text-center text-sm font-semibold text-primary-foreground">
              Sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {error && <p className="rounded-xl bg-destructive/10 p-3 text-xs text-destructive">{error}</p>}
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
            />
            <button
              type="submit"
              disabled={submitting || !token}
              className="w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Updating..." : "Update password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
