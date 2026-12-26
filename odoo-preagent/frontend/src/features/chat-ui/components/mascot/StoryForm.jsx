import { useState } from "react";
import { shareStory, uploadStoryPhoto } from "./showcaseApi";

const fieldStyle = "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-base font-normal text-foreground";
const fields = [
  ["name", "Name"],
  ["board", "Board"],
  ["entry", "Entry"],
  ["story", "Your story"],
];

export function StoryForm({ onPublish }) {
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function onPickPhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const saved = await uploadStoryPhoto(file);
      setPhoto(saved);
    } catch {
      setPhoto(null);
      setError("Could not upload photo. Please try a different image.");
    } finally {
      setUploading(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || uploading) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    for (const [key, label] of fields) {
      values[key] = (values[key] || "").trim();
      if (!values[key]) return setError(label + " is required.");
    }
    setBusy(true);
    setError("");
    try {
      await (onPublish || shareStory)({ ...values, photo_url: photo?.url || null });
      if (!onPublish) setSent(true);
    } catch (err) {
      setError(err.response?.status === 422
        ? "Check your details and try again."
        : "We couldn’t confirm your submission. Please try again later.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <p role="status" className="mt-2 text-sm">Thank you! Your story is pending admin approval.</p>;
  return (
    <form onSubmit={submit} className="mt-3 text-sm">
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        {fields.map(([key, label]) => (
          <label key={key} className="block font-medium">{label}
            {key === "story" ? (
              <textarea className={fieldStyle} name={key} rows={4} maxLength={3000} required />
            ) : (
              <input className={fieldStyle} name={key} type="text" maxLength={120} required />
            )}
          </label>
        ))}
        <div className="block font-medium">
          <span>Photo</span>
          <div className="mt-1 flex items-center gap-2">
            <input type="file" accept="image/*" disabled={uploading} onChange={onPickPhoto}
              className="block w-full text-xs text-muted-foreground file:mr-2 file:rounded-md file:border file:border-border file:bg-muted file:px-2.5 file:py-1.5 file:text-xs file:font-medium" />
            {photo && (
              <button type="button" onClick={() => setPhoto(null)} className="shrink-0 text-xs underline text-muted-foreground">
                Remove
              </button>
            )}
          </div>
          {uploading && <p className="mt-1 text-xs text-muted-foreground">Uploading photo…</p>}
          {photo && !uploading && (
            <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
              Photo attached
            </p>
          )}
        </div>
        <label className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <input className="mt-0.5 size-4 shrink-0 accent-primary" type="checkbox" required />
          {onPublish
            ? "I have permission to publish this story and photo, and have removed private contact details."
            : "I agree to publication of these details after review and have permission to share any photo. I’ve left out private contact information."}
        </label>
        <button type="submit" disabled={uploading} className="min-h-11 rounded-lg bg-primary px-3 font-semibold text-primary-foreground disabled:opacity-60">
          {busy ? "Submitting…" : onPublish ? "Publish story" : "Submit for review"}
        </button>
      </fieldset>
      {error && <p role="alert" className="mt-2 text-destructive">{error}</p>}
    </form>
  );
}
