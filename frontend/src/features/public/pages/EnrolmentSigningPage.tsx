import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Clock, FileSignature, ShieldCheck } from 'lucide-react';
import { AppError } from '@/types/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Field, Input } from '@/components/ui/Field';
import { DateTime } from '@/components/erp/DateTime';
import { Money } from '@/components/erp/Money';
import { LoadingSkeleton } from '@/components/erp/States';
import { publicFeatureApi } from '../api';
import { MAX_SIGNATURE_LENGTH, SignaturePad } from '../components/SignaturePad';
import type { EnrolmentFormResponse, SignedFormConfirmationResponse } from '../types';

export function EnrolmentSigningPage() {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<EnrolmentFormResponse | null>(null);
  const [loadError, setLoadError] = useState<AppError | Error | null>(null);
  const [renderedAtMs] = useState(() => Date.now());

  const [signedByName, setSignedByName] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<SignedFormConfirmationResponse | null>(null);

  const fetchForm = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) {
        setLoadError(
          new AppError({
            status: 404,
            code: 'MISSING_TOKEN',
            message: 'This signing link is incomplete or invalid.',
            source: 'client',
          }),
        );
        setLoading(false);
        return;
      }
      setLoading(true);
      setLoadError(null);
      try {
        const data = await publicFeatureApi.getEnrolmentForm(token, signal);
        setForm(data);
        setSignedByName((prev) => prev || data.learnerName || '');
      } catch (err) {
        if (signal?.aborted) return;
        setLoadError(err instanceof Error ? err : new Error('Could not load enrolment form.'));
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [token],
  );

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const run = async () => {
      if (!token) {
        if (!active) return;
        setLoadError(
          new AppError({
            status: 404,
            code: 'MISSING_TOKEN',
            message: 'This signing link is incomplete or invalid.',
            source: 'client',
          }),
        );
        setLoading(false);
        return;
      }
      try {
        const data = await publicFeatureApi.getEnrolmentForm(token, controller.signal);
        if (!active || controller.signal.aborted) return;
        setForm(data);
        setSignedByName((prev) => prev || data.learnerName || '');
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setLoadError(err instanceof Error ? err : new Error('Could not load enrolment form.'));
      } finally {
        if (active && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    };
    void run();
    return () => {
      active = false;
      controller.abort();
    };
  }, [token]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !form || submitting) return;

    const errors: Record<string, string> = {};
    const trimmedName = signedByName.trim();
    if (!trimmedName) {
      errors.signedByName = 'Please enter the full name of the person signing.';
    } else if (trimmedName.length > 120) {
      errors.signedByName = 'Name must be 120 characters or fewer.';
    }
    if (!accepted) {
      errors.accepted = 'Please confirm that you accept the enrolment terms before signing.';
    }
    if (!signatureDataUrl) {
      errors.signature = 'Please draw your signature before submitting.';
    } else if (signatureDataUrl.length > MAX_SIGNATURE_LENGTH) {
      errors.signature = 'Signature image exceeds the maximum allowed size.';
    }

    setFieldErrors(errors);
    setSubmitError(null);
    if (Object.keys(errors).length > 0 || !signatureDataUrl) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await publicFeatureApi.signEnrolmentForm(token, {
        signedByName: trimmedName,
        signatureImageBase64: signatureDataUrl,
        accepted: true,
      });
      setConfirmation(result);
    } catch (err) {
      if (err instanceof AppError) {
        const serverFields = err.getFieldErrorMap();
        if (Object.keys(serverFields).length > 0) {
          setFieldErrors(serverFields);
        }
        if (err.status === 409 || err.status === 410) {
          void fetchForm();
        }
        setSubmitError(err.message);
      } else {
        setSubmitError(err instanceof Error ? err.message : 'Unable to submit signature.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-2xl px-3 py-6 sm:py-10">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (confirmation) {
    return (
      <div className="mx-auto w-full max-w-lg px-3 py-8 sm:py-12">
        <Card className="border-emerald-300">
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <CardTitle>Enrolment Form Signed</CardTitle>
            <CardDescription>
              Thank you, {confirmation.learnerName}. Your signature has been recorded securely.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs sm:text-sm">
            <dl className="divide-y divide-slate-100 rounded-md border border-slate-200 bg-slate-50 px-3">
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-slate-600">Enrolment No</dt>
                <dd className="font-mono font-semibold text-black">{confirmation.enrolmentNo}</dd>
              </div>
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-slate-600">Course</dt>
                <dd className="font-semibold text-black">{confirmation.courseName}</dd>
              </div>
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-slate-600">Signed At</dt>
                <dd>
                  <DateTime value={confirmation.signedAt} mode="datetime" showTz />
                </dd>
              </div>
            </dl>
            <p className="text-center text-xs text-slate-600">
              You may close this page. FirstGear staff will activate your enrolment and share your
              next steps.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loadError || !form) {
    const status = loadError instanceof AppError ? loadError.status : 0;
    const isExpiredOrUsed = status === 404 || status === 409 || status === 410;
    return (
      <div className="mx-auto w-full max-w-lg px-3 py-8 sm:py-12">
        <Card className="border-amber-300">
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800">
              {status === 410 ? (
                <Clock className="h-6 w-6" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-6 w-6" aria-hidden="true" />
              )}
            </div>
            <CardTitle>
              {isExpiredOrUsed ? 'Signing link unavailable' : 'Could not load enrolment form'}
            </CardTitle>
            <CardDescription>
              {loadError?.message ??
                'This link may be invalid, expired, or already used. Please request a fresh link from the driving school office.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-center">
            <p className="text-xs text-slate-600">
              Links expire 48 hours after they are sent and can only be used once. Contact
              FirstGear Driving School to receive a new link.
            </p>
            {!isExpiredOrUsed && (
              <Button type="button" variant="secondary" onClick={() => void fetchForm()}>
                Retry
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  const isExpired = new Date(form.expiresAt).getTime() < renderedAtMs;

  if (form.alreadySigned || isExpired) {
    return (
      <div className="mx-auto w-full max-w-lg px-3 py-8 sm:py-12">
        <Card className={form.alreadySigned ? 'border-emerald-300' : 'border-amber-300'}>
          <CardHeader className="items-center text-center">
            <div
              className={`mb-2 flex h-12 w-12 items-center justify-center rounded-full ${
                form.alreadySigned
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {form.alreadySigned ? (
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              ) : (
                <Clock className="h-6 w-6" aria-hidden="true" />
              )}
            </div>
            <CardTitle>
              {form.alreadySigned ? 'Already signed' : 'This signing link has expired'}
            </CardTitle>
            <CardDescription>
              {form.alreadySigned
                ? `Enrolment ${form.enrolmentNo} for ${form.courseName} has already been signed.`
                : `This link expired on ${new Date(form.expiresAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST. Please ask the school office to send a fresh link.`}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-3 py-5 sm:py-8">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-indigo-700">
            <FileSignature className="h-4 w-4" aria-hidden="true" />
            {form.schoolName || 'FirstGear Driving School'}
          </p>
          <h1 className="mt-1 text-lg font-bold text-black sm:text-2xl">
            Enrolment Agreement — {form.enrolmentNo}
          </h1>
          <p className="mt-0.5 text-xs text-slate-600">
            Form v{form.formVersion} · Link valid until{' '}
            <DateTime value={form.expiresAt} mode="datetime" showTz />
          </p>
        </div>
        <Badge tone="primary">Awaiting Signature</Badge>
      </div>

      {/* Course & fee summary */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm sm:text-base">Course &amp; Fee Summary</CardTitle>
          <CardDescription>Please review the details carefully before signing.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-xs sm:text-sm">
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-slate-600">Learner Name</dt>
              <dd className="font-semibold text-black">{form.learnerName}</dd>
            </div>
            {form.learnerPhone && (
              <div>
                <dt className="text-slate-600">Phone</dt>
                <dd className="font-medium text-black">{form.learnerPhone}</dd>
              </div>
            )}
            <div>
              <dt className="text-slate-600">Course</dt>
              <dd className="font-semibold text-black">{form.courseName}</dd>
            </div>
            <div>
              <dt className="text-slate-600">Vehicle Type</dt>
              <dd>
                <Badge tone="info">{form.vehicleType}</Badge>
              </dd>
            </div>
            <div>
              <dt className="text-slate-600">Driving Lessons</dt>
              <dd className="font-medium text-black">
                {form.lessonsCount} lessons × {form.lessonMinutes} min
              </dd>
            </div>
            <div>
              <dt className="text-slate-600">Simulator &amp; RTO</dt>
              <dd className="font-medium text-black">
                {form.simulatorSessions} simulator · Licence help:{' '}
                {form.includesLicenceHelp ? 'Yes' : 'No'} · Test car:{' '}
                {form.includesTestCar ? 'Yes' : 'No'}
              </dd>
            </div>
          </dl>

          <dl className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-700">List Price</dt>
              <dd>
                <Money value={form.listPrice} />
              </dd>
            </div>
            {Number(form.discountAmount) > 0 && (
              <div className="flex justify-between">
                <dt className="text-emerald-800">Discount</dt>
                <dd>
                  − <Money value={form.discountAmount} className="text-emerald-800" />
                </dd>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-black sm:text-base">
              <dt>Agreed Fee</dt>
              <dd>
                <Money value={form.agreedPrice} className="font-bold" />
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {/* Terms */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
            <ShieldCheck className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            Terms &amp; Conditions
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs leading-relaxed text-slate-800 sm:text-sm">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              Lessons must be cancelled or moved at least 3 hours before the scheduled start time;
              later changes or no-shows count as used lessons.
            </li>
            <li>
              Government RTO fees are separate non-GST pass-through charges and are billed apart
              from school training fees.
            </li>
            <li>
              Learners must carry a valid learner&apos;s licence (or follow school guidance) and
              adhere to safety instructions from the instructor.
            </li>
            <li>
              By signing below, I confirm the enrolment details and agreed fee above are accurate.
            </li>
          </ul>
        </CardContent>
      </Card>

      {/* Signing form */}
      <form onSubmit={(e) => void handleSubmit(e)} noValidate>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm sm:text-base">Sign Enrolment Form</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900 sm:text-sm"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            <Field
              label="Signer Full Name"
              htmlFor="signedByName"
              required
              error={fieldErrors.signedByName}
            >
              <Input
                id="signedByName"
                value={signedByName}
                onChange={(e) => setSignedByName(e.target.value)}
                placeholder="Enter learner or guardian full name"
                maxLength={120}
                disabled={submitting}
                aria-invalid={Boolean(fieldErrors.signedByName)}
              />
            </Field>

            <SignaturePad
              onChange={(dataUrl) => {
                setSignatureDataUrl(dataUrl);
                if (dataUrl && fieldErrors.signature) {
                  setFieldErrors((prev) => ({ ...prev, signature: '' }));
                }
              }}
              disabled={submitting}
              error={fieldErrors.signature || undefined}
            />

            <div className="space-y-1">
              <label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-black sm:text-sm">
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => setAccepted(e.target.checked)}
                  disabled={submitting}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>
                  I have read and agree to the course details, agreed fee, cancellation policy, and
                  enrolment terms above.
                </span>
              </label>
              {fieldErrors.accepted && (
                <p role="alert" className="text-xs font-medium text-rose-700">
                  {fieldErrors.accepted}
                </p>
              )}
            </div>

            <div className="sticky bottom-2 z-10 flex justify-end pt-1">
              <Button
                type="submit"
                variant="success"
                size="lg"
                loading={submitting}
                disabled={submitting}
                className="w-full sm:w-auto"
              >
                Submit Signature
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
