import React, { useRef, useState } from "react";
import { Camera, Images, X } from "lucide-react";
import { CameraCaptureModal } from "../composer/CameraCaptureModal";
import { MAX_PAGES, prepareNotebookPages } from "../../runtime/notebook.js";

const action = "inline-flex items-center gap-2 rounded-lg border border-sky-border bg-card px-3 py-2 text-sm font-semibold text-slate-900 dark:text-cyan-300 disabled:opacity-50";

export function NotebookUpload({ pages, setPages, busy, setBusy, disabled }) {
  const [cameraOpen, setCameraOpen] = useState(false);
  const gallery = useRef(null);
  const [error, setError] = useState("");

  async function addPages(files) {
    if (!files.length || busy || disabled) return;
    setError("");
    if (pages.length + files.length > MAX_PAGES) {
      setError("You can submit up to 12 pages. Remove a page or choose fewer photos.");
      return;
    }
    setBusy(true);
    try {
      const added = await prepareNotebookPages(files);
      setPages((current) => [...current, ...added]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const full = disabled || busy || pages.length >= MAX_PAGES;
  return (
    <section className="space-y-2 rounded-lg border border-sky-border bg-muted/40 p-3" aria-label="Notebook answers">
      <h4 className="text-sm font-semibold text-slate-900 dark:text-emerald-300">Wrote in a notebook?</h4>
      <p className="text-xs text-slate-800 dark:text-cyan-300">
        Add up to 12 clear photos in order. Include question numbers and crop out personal details.
      </p>
      <CameraCaptureModal
        isOpen={cameraOpen}
        initialFacingMode="environment"
        onClose={() => setCameraOpen(false)}
        onPhotoCaptured={(file) => addPages([file])}
      />
      <input hidden ref={gallery} type="file" accept="image/*" multiple onChange={(event) => {
        const files = Array.from(event.target.files || []);
        event.target.value = "";
        addPages(files);
      }} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={full} className={action} onClick={() => setCameraOpen(true)}>
          <Camera size={16} /> Take photo
        </button>
        <button type="button" disabled={full} className={action} onClick={() => gallery.current.click()}>
          <Images size={16} /> Choose photos
        </button>
      </div>
      {busy && <p role="status" className="text-xs text-primary">Preparing photos…</p>}
      {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
      {pages.length > 0 && (
        <ol className="flex flex-wrap gap-2">
          {pages.map((page, i) => (
            <li key={i} className="rounded-xl border border-sky-border bg-card p-1">
              <img className="h-24 w-20 object-contain" src={page} alt={"Notebook page " + (i + 1)} />
              <button type="button" disabled={busy || disabled} className={action}
                aria-label={"Remove page " + (i + 1)}
                onClick={() => setPages((current) => current.filter((_, index) => index !== i))}>
                {i + 1} <X size={14} />
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
