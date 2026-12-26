import { useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { submitContribution, uploadStoryPhoto } from "./showcaseApi";

const MAX_CONTRIBUTION_IMAGES = 10;
const fieldStyle =
  "mt-1 w-full rounded-lg border border-sky-border bg-background px-3 py-2 text-base font-normal text-slate-900 dark:text-cyan-200 placeholder:text-slate-500 dark:placeholder:text-cyan-500/70";

export function ContributeForm() {
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photos, setPhotos] = useState([]);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function onPickPhotos(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;
    const remaining = MAX_CONTRIBUTION_IMAGES - photos.length;
    if (remaining <= 0) {
      setError(`Maximum ${MAX_CONTRIBUTION_IMAGES} images allowed.`);
      return;
    }

    setUploading(true);
    setError("");
    const uploaded = [];
    let failedCount = 0;
    for (const file of files.slice(0, remaining)) {
      try {
        const saved = await uploadStoryPhoto(file);
        uploaded.push({ name: file.name || "Image", url: saved.url });
      } catch {
        failedCount += 1;
      }
    }
    if (uploaded.length) {
      setPhotos((prev) => [...prev, ...uploaded].slice(0, MAX_CONTRIBUTION_IMAGES));
    }
    if (failedCount > 0) {
      setError(
        failedCount === files.length
          ? "Could not upload selected images. Please try valid image files."
          : `${failedCount} image(s) failed to upload.`
      );
    }
    setUploading(false);
  }

  function removePhoto(index) {
    setPhotos((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || uploading) return;

    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") || "").trim();
    const phone = String(formData.get("phone") || "").trim();
    const text = String(formData.get("text") || "").trim();
    const photoUrls = photos.map((item) => item.url);

    if (!name) return setError("Name is required.");
    const digits = phone.replace(/\D/g, "");
    if (!phone || digits.length < 7 || digits.length > 15) {
      return setError("Enter a valid phone number.");
    }
    if (!text && !photoUrls.length) {
      return setError("Please add text notes or upload at least one image.");
    }

    setBusy(true);
    setError("");
    try {
      await submitContribution({
        name,
        phone,
        text: text || null,
        photo_urls: photoUrls,
      });
      setSent(true);
    } catch (err) {
      setError(
        err.response?.status === 422
          ? "Check your phone number and text/images, then try again."
          : "Could not send your contribution right now. Please try again later."
      );
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <p role="status" className="mt-2 text-sm font-medium text-emerald-700 dark:text-emerald-300">
        Thank you! Your contribution has been shared with the company only.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="mt-3 text-sm text-slate-900 dark:text-cyan-200">
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <label className="block font-medium text-slate-900 dark:text-emerald-300">
          Name
          <input
            className={fieldStyle}
            name="name"
            type="text"
            maxLength={120}
            placeholder="Your name"
            required
          />
        </label>

        <label className="block font-medium text-slate-900 dark:text-emerald-300">
          Phone number
          <input
            className={fieldStyle}
            name="phone"
            type="tel"
            maxLength={25}
            placeholder="+91 9876543210"
            required
          />
          <span className="mt-1 block text-[11px] font-normal text-slate-600 dark:text-amber-400">
            Company-only: never shown publicly.
          </span>
        </label>

        <label className="block font-medium text-slate-900 dark:text-emerald-300">
          Notes / Test content
          <textarea
            className={fieldStyle}
            name="text"
            rows={4}
            maxLength={5000}
            placeholder="Share ERP notes, process guidelines, or feedback (optional if attaching images)..."
          />
        </label>

        <div className="block font-medium text-slate-900 dark:text-emerald-300">
          <span className="inline-flex items-center gap-1.5">
            <ImagePlus size={14} aria-hidden="true" />
            Images (multiple allowed, up to {MAX_CONTRIBUTION_IMAGES})
          </span>
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={uploading || photos.length >= MAX_CONTRIBUTION_IMAGES}
            onChange={onPickPhotos}
            className="mt-1 block w-full text-xs text-slate-700 dark:text-cyan-300 file:mr-2 file:rounded-md file:border file:border-sky-border file:bg-muted file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-slate-900 dark:file:text-emerald-300"
          />
          {uploading && (
            <p className="mt-1 text-xs text-slate-600 dark:text-amber-400">Uploading images…</p>
          )}
          {!!photos.length && (
            <ul className="mt-2 space-y-1">
              {photos.map((item, idx) => (
                <li
                  key={`${item.url}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-sky-border bg-muted/40 px-2.5 py-1 text-xs"
                >
                  <span className="truncate font-medium text-emerald-700 dark:text-emerald-300">
                    {idx + 1}. {item.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => removePhoto(idx)}
                    aria-label={`Remove ${item.name}`}
                    className="shrink-0 text-rose-600 hover:underline dark:text-rose-400"
                  >
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <label className="flex items-start gap-2 text-xs leading-relaxed text-slate-700 dark:text-cyan-300">
          <input className="mt-0.5 size-4 shrink-0 accent-primary" type="checkbox" required />
          I want to submit this contribution privately for company review only.
        </label>

        <button
          type="submit"
          disabled={uploading}
          className="min-h-11 rounded-lg bg-primary px-3 font-semibold text-primary-foreground disabled:opacity-60"
        >
          {busy ? "Sending…" : "Send contribution"}
        </button>
      </fieldset>
      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-rose-700 dark:text-rose-400">
          {error}
        </p>
      )}
    </form>
  );
}
