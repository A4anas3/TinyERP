import React, { useEffect, useRef, useState } from "react";
const Capacitor = { isNativePlatform: () => false };
import { FileText, Download, Loader2, CheckCircle2, AlertCircle, ExternalLink } from "lucide-react";
import aiApi from "@/lib/aiApi";
import { saveBlobFile, isIosBrowser } from "@/lib/downloadHelper";

const extractBlobErrorMessage = async (err) => {
  const data = err?.response?.data;
  if (data instanceof Blob) {
    try {
      const text = await data.text();
      const parsed = JSON.parse(text);
      if (parsed?.detail) return parsed.detail;
      if (parsed?.message) return parsed.message;
    } catch {
      // Ignore parse failures and fall back to generic message
    }
  }
  return err?.response?.data?.detail || err?.message || "Failed to download PDF. Please try again.";
};

export function PdfDownloadCard({
  runId,
  title = "TinyERP Report",
  filename = "TinyERP_Report.pdf",
  pages,
  sizeKb,
  wordCount,
  downloadPath,
  status,
  stage,
  progress,
}) {
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [openUrl, setOpenUrl] = useState("");
  const cachedRef = useRef({ endpoint: "", blob: null });
  const openUrlRef = useRef("");

  const defaultEndpoint = runId
    ? String(runId).startsWith("strands_")
      ? `/tinyerp/high/runs/${runId}/pdf`
      : `/tinyerp/low/runs/${runId}/pdf`
    : "";
  const endpoint = downloadPath || defaultEndpoint;

  useEffect(() => {
    return () => {
      if (openUrlRef.current) {
        window.URL.revokeObjectURL(openUrlRef.current);
        openUrlRef.current = "";
      }
    };
  }, []);

  useEffect(() => {
    if (cachedRef.current.endpoint && cachedRef.current.endpoint !== endpoint) {
      cachedRef.current = { endpoint: "", blob: null };
      if (openUrlRef.current) {
        window.URL.revokeObjectURL(openUrlRef.current);
        openUrlRef.current = "";
      }
      setOpenUrl("");
      setDownloaded(false);
    }
  }, [endpoint]);

  const handleDownload = async () => {
    if (!endpoint) {
      setErrorMsg("PDF download link is unavailable.");
      return;
    }

    // Open blank tab synchronously on iOS mobile browsers so popup blockers do not block the PDF
    const iosWindow = isIosBrowser() ? window.open("", "_blank") : null;

    setDownloading(true);
    setErrorMsg("");
    try {
      let blob = cachedRef.current.endpoint === endpoint ? cachedRef.current.blob : null;

      if (!blob) {
        const response = await aiApi.get(endpoint, { responseType: "blob" });
        const rawBlob = response.data;
        if (rawBlob instanceof Blob && rawBlob.type?.includes("application/json")) {
          const text = await rawBlob.text();
          let detail = "Failed to download PDF.";
          try {
            const parsed = JSON.parse(text);
            detail = parsed?.detail || parsed?.message || detail;
          } catch {
            // keep default message
          }
          throw new Error(detail);
        }
        blob = new Blob([rawBlob], { type: "application/pdf" });
        if (blob.size === 0) {
          throw new Error("Received an empty PDF file.");
        }
        cachedRef.current = { endpoint, blob };
      }

      if (!Capacitor.isNativePlatform() && !openUrlRef.current) {
        const persistentUrl = window.URL.createObjectURL(blob);
        openUrlRef.current = persistentUrl;
        setOpenUrl(persistentUrl);
      }

      const targetName = filename || "TinyERP_Report.pdf";
      const result = await saveBlobFile(blob, targetName, {
        dialogTitle: "Open or Save Report PDF",
        previewWindow: iosWindow,
      });

      if (!result?.success) {
        throw new Error("Could not save or open PDF on this device.");
      }

      setDownloaded(true);
    } catch (err) {
      if (iosWindow && !iosWindow.closed) {
        iosWindow.close();
      }
      setErrorMsg(await extractBlobErrorMessage(err));
    } finally {
      setDownloading(false);
    }
  };

  const isGenerating = status === "creating" || status === "compiling";
  const clampedProgress = Math.max(
    12,
    Math.min(95, Number.isFinite(Number(progress)) ? Number(progress) : status === "compiling" ? 75 : 30)
  );

  if (isGenerating) {
    return (
      <div
        data-slot="pdf-creating-card"
        className="my-3 rounded-xl border border-sky-border bg-card p-4 shadow-xs"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-sky-border bg-muted/40">
              <Loader2 className="h-5 w-5 animate-spin text-amber-600 dark:text-amber-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <p className="text-sm font-semibold text-primary truncate">{title}</p>
                <span className="shrink-0 rounded-md border border-sky-border bg-muted/40 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                  {status === "compiling" ? "Building PDF" : "Creating PDF"}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-cyan-600 dark:text-cyan-400 truncate">
                {stage || "Drafting content & formatting pages..."}
              </p>
            </div>
          </div>

          <span className="shrink-0 font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            {clampedProgress}%
          </span>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted/60 border border-sky-border/50">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-500 ease-out"
            style={{ width: `${clampedProgress}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="my-3 rounded-xl border border-sky-border bg-card p-4 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-sky-border bg-muted/40">
            <FileText className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-primary truncate">{title}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
              {pages ? (
                <span className="rounded-md border border-sky-border bg-muted/40 px-2 py-0.5 font-medium text-emerald-600 dark:text-emerald-400">
                  {pages} {pages === 1 ? "page" : "pages"}
                </span>
              ) : null}
              {sizeKb ? (
                <span className="rounded-md border border-sky-border bg-muted/40 px-2 py-0.5 font-medium text-amber-600 dark:text-amber-400">
                  {sizeKb} KB
                </span>
              ) : null}
              {wordCount ? (
                <span className="rounded-md border border-sky-border bg-muted/40 px-2 py-0.5 font-medium text-cyan-600 dark:text-cyan-400">
                  ~{Number(wordCount).toLocaleString()} words
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/25 disabled:opacity-60 dark:text-emerald-300 transition-colors cursor-pointer"
          >
            {downloading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Preparing...
              </>
            ) : downloaded ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {Capacitor.isNativePlatform() ? "Open / Save Again" : "Download Again"}
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                Download PDF
              </>
            )}
          </button>

          {!Capacitor.isNativePlatform() && openUrl ? (
            <a
              href={openUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-sky-border bg-muted/40 px-3 py-2 text-xs font-semibold text-primary hover:bg-muted transition-colors cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open PDF
            </a>
          ) : null}
        </div>
      </div>

      {errorMsg ? (
        <div className="mt-2.5 flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      ) : null}
    </div>
  );
}
