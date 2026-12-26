import React, { useEffect, useState } from "react";
import { Image as ImageIcon, X, ZoomIn } from "lucide-react";
import aiApi from "@/lib/aiApi";
import { cn } from "../../lib/utils";

/**
 * Renders a user-uploaded chat image with authenticated blob fetching (for private
 * session image endpoints), animated loading shimmer, fade-in reveal, and zoom modal.
 */
export function AuthChatImage({
  src,
  alt = "Uploaded image",
  className,
  thumbClassName,
  compact = false,
  loading,
}) {
  const isInlineOrPublic =
    typeof src === "string" &&
    (src.startsWith("data:") ||
      src.startsWith("blob:") ||
      src.startsWith("http://") ||
      src.startsWith("https://"));

  const [resolvedUrl, setResolvedUrl] = useState(() => (isInlineOrPublic ? src : ""));
  const [imgLoaded, setImgLoaded] = useState(false);
  const [fetchFailed, setFetchFailed] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    setImgLoaded(false);
    setFetchFailed(false);

    if (!src) {
      setResolvedUrl("");
      return;
    }

    if (isInlineOrPublic) {
      setResolvedUrl(src);
      return;
    }

    let cancelled = false;
    let createdObjectUrl = "";

    const endpoint = src.startsWith("/runs/") || src.startsWith("/api/")
      ? src
      : src.startsWith("/history/")
        ? `/runs${src}`
        : src;

    aiApi
      .get(endpoint, { responseType: "blob" })
      .then((resp) => {
        if (cancelled) return;
        const blob = resp?.data;
        if (!(blob instanceof Blob) || blob.size === 0) {
          throw new Error("Empty image response");
        }
        createdObjectUrl = window.URL.createObjectURL(blob);
        setResolvedUrl(createdObjectUrl);
      })
      .catch(() => {
        if (!cancelled) setFetchFailed(true);
      });

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        window.URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [src, isInlineOrPublic]);

  useEffect(() => {
    if (!zoomOpen) return;
    const close = (event) => {
      if (event.key === "Escape") setZoomOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [zoomOpen]);

  if (fetchFailed) {
    return (
      <div
        className={cn(
          "inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-muted/40 px-3 py-2 text-xs text-rose-500 dark:text-rose-400",
          className
        )}
      >
        <ImageIcon className="h-4 w-4 shrink-0" />
        <span className="truncate max-w-[180px]">Image unavailable</span>
      </div>
    );
  }

  return (
    <>
      <div
        className={cn(
          "group/img relative overflow-hidden rounded-2xl border border-sky-border/70 bg-card shadow-2xs",
          compact ? "h-16 w-16" : "min-h-[112px] min-w-[140px] max-w-[260px]",
          className
        )}
      >
        {/* Loading Shimmer Placeholder */}
        {(!resolvedUrl || !imgLoaded) && (
          <div
            aria-label="Loading image"
            className={cn(
              "relative flex items-center justify-center overflow-hidden bg-muted/50 animate-pulse",
              compact ? "h-16 w-16" : "h-36 w-52"
            )}
          >
            <div className="flex flex-col items-center gap-1.5 text-cyan-600 dark:text-cyan-400">
              <ImageIcon className="h-5 w-5 opacity-80" />
              {!compact && (
                <span className="text-[10px] font-medium tracking-wide text-amber-700 dark:text-amber-400">
                  Loading image...
                </span>
              )}
            </div>
          </div>
        )}

        {resolvedUrl && (
          <button
            type="button"
            onClick={() => setZoomOpen(true)}
            className={cn(
              "block w-full text-left cursor-zoom-in focus:outline-none",
              !imgLoaded && "sr-only"
            )}
            title={`Preview ${alt}`}
          >
            <img
              src={resolvedUrl}
              loading={loading}
              alt={alt}
              onLoad={() => setImgLoaded(true)}
              onError={() => setFetchFailed(true)}
              className={cn(
                "block object-cover transition-opacity duration-300",
                imgLoaded ? "opacity-100" : "opacity-0",
                compact ? "h-16 w-16" : "max-h-56 w-full",
                thumbClassName
              )}
            />
            {imgLoaded && !compact && (
              <span className="pointer-events-none absolute right-2 bottom-2 flex items-center gap-1 rounded-lg border border-sky-border/60 bg-card/85 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400 opacity-0 backdrop-blur-sm transition-opacity group-hover/img:opacity-100">
                <ZoomIn className="h-3 w-3" />
                View
              </span>
            )}
          </button>
        )}
      </div>

      {/* Click-to-Zoom Modal */}
      {zoomOpen && resolvedUrl && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[88vh] max-w-3xl overflow-hidden rounded-2xl border border-sky-border bg-card p-2 shadow-xl"
          >
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              aria-label="Close preview"
              className="absolute right-3 top-3 z-10 rounded-full border border-sky-border bg-card/90 p-1.5 text-amber-600 dark:text-amber-400 hover:bg-muted/70 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={resolvedUrl}
              alt={alt}
              onError={() => { setZoomOpen(false); setFetchFailed(true); }}
              className="max-h-[82vh] max-w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
}
