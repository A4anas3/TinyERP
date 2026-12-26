import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Info, PhoneCall } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { useToast } from '@/context/ToastContext';

/**
 * Public enquiry information page.
 * NOTE: The backend currently protects POST /api/v1/enquiries for OWNER and STAFF only;
 * there is no unauthenticated public enquiry endpoint. This page intentionally does NOT
 * invent an endpoint or simulate a saved enquiry.
 */
export function PublicEnquiryPage() {
  const { pushToast } = useToast();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleType, setVehicleType] = useState<'CAR' | 'SCOOTER'>('CAR');
  const [preferredTime, setPreferredTime] = useState('Morning (6 AM - 12 PM)');
  const [notes, setNotes] = useState('');
  const [preparedSummary, setPreparedSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handlePrepare = (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim()) {
      setError('Please enter your name and phone number to prepare your enquiry message.');
      return;
    }
    setError(null);
    const summary = [
      'FirstGear Driving School Enquiry',
      `Name: ${fullName.trim()}`,
      `Phone: ${phone.trim()}`,
      `Vehicle: ${vehicleType === 'CAR' ? 'Car' : 'Scooter'}`,
      `Preferred Slot: ${preferredTime}`,
      notes.trim() ? `Notes: ${notes.trim()}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    setPreparedSummary(summary);
  };

  const handleCopy = async () => {
    if (!preparedSummary) return;
    try {
      await navigator.clipboard.writeText(preparedSummary);
      pushToast({ title: 'Enquiry summary copied', tone: 'success' });
    } catch {
      pushToast({ title: 'Select and copy the summary manually', tone: 'warning' });
    }
  };

  return (
    <div className="mx-auto w-full max-w-xl space-y-4 px-3 py-6 sm:py-10">
      <div>
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-indigo-700">
          <PhoneCall className="h-4 w-4" aria-hidden="true" />
          FirstGear Driving School · Pune
        </p>
        <h1 className="mt-1 text-xl font-bold text-black sm:text-2xl">Course Enquiry</h1>
        <p className="mt-1 text-xs text-slate-700 sm:text-sm">
          Interested in Two-Wheeler, Car Learner, Car + Licence, or Refresher lessons?
        </p>
      </div>

      <div
        role="note"
        className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold">Direct online submission is currently unavailable</p>
          <p>
            The backend enquiry endpoint (<code>POST /api/v1/enquiries</code>) requires a staff or
            owner login. Use the helper below to prepare your details and share them with the
            FirstGear office, or{' '}
            <Link to="/login" className="font-semibold underline">
              sign in as staff
            </Link>{' '}
            to log an enquiry directly.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm sm:text-base">Prepare Your Enquiry Details</CardTitle>
          <CardDescription>
            Creates a ready-to-copy message to call or message the school desk. Nothing is saved to
            the server from this public page.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePrepare} className="space-y-3" noValidate>
            {error && (
              <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {error}
              </p>
            )}
            <Field label="Full Name" htmlFor="enq-name" required>
              <Input
                id="enq-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
              />
            </Field>
            <Field label="Phone Number" htmlFor="enq-phone" required>
              <Input
                id="enq-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98XXXXXXXX"
              />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Vehicle Type" htmlFor="enq-vehicle">
                <Select
                  id="enq-vehicle"
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as 'CAR' | 'SCOOTER')}
                >
                  <option value="CAR">Car</option>
                  <option value="SCOOTER">Scooter / Two-Wheeler</option>
                </Select>
              </Field>
              <Field label="Preferred Time" htmlFor="enq-time">
                <Select
                  id="enq-time"
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                >
                  <option value="Morning (6 AM - 12 PM)">Morning (6 AM – 12 PM)</option>
                  <option value="Afternoon (12 PM - 4 PM)">Afternoon (12 PM – 4 PM)</option>
                  <option value="Evening (4 PM - 8 PM)">Evening (4 PM – 8 PM)</option>
                </Select>
              </Field>
            </div>
            <Field label="Notes (trial lesson, pick-up area, licence status)" htmlFor="enq-notes">
              <Textarea
                id="enq-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="E.g. Need home pick-up in Kothrud, would like a trial lesson first."
              />
            </Field>
            <Button type="submit" variant="primary" className="w-full sm:w-auto">
              Prepare Enquiry Summary
            </Button>
          </form>

          {preparedSummary && (
            <div className="mt-4 space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3">
              <pre className="whitespace-pre-wrap font-sans text-xs text-black">
                {preparedSummary}
              </pre>
              <Button type="button" variant="secondary" size="sm" onClick={() => void handleCopy()}>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Summary
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
