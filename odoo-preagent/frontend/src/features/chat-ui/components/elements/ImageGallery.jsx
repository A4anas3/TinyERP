import React, { useState, useEffect, useCallback } from "react";
import {
  X,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Maximize2,
  Image as ImageIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";

/**
 * ImageGallery: Official assistant-ui Image Gallery Element
 * Supports single image cards, multi-image responsive grid, and
 * full-screen lightbox modal (role="dialog" aria-modal="true").
 *
 * @param {Array<{ src: string, alt?: string, caption?: string, source?: string }>} images
 * @param {string} [className]
 */
export function ImageGallery({ images = [], rows, className }) {
  const topics = Array.isArray(rows) ? rows.filter((row) =>
    typeof row?.title === "string" && typeof row.explanation === "string"
  ).slice(0, 5) : [];
  if (!topics.length) return <Gallery images={images} className={className} />;

  return (
    <>
      <ul className="my-2 list-none divide-y divide-sky-border p-0">
        {topics.map((topic, index) => (
          <li key={topic.title + index} className="flex items-start gap-3 py-5 sm:gap-4">
            {typeof topic.src === "string" && topic.src.startsWith("https://") && (
              <Gallery thumbnail images={[topic]} className="my-0 w-[30%] max-w-40 shrink-0" />
            )}
            <div className="min-w-0 space-y-1.5 [overflow-wrap:anywhere]">
              <h4 className="font-semibold text-slate-900 dark:text-emerald-400">{topic.title}</h4>
              <p className="whitespace-pre-line leading-relaxed text-slate-800 dark:text-cyan-300">
                {topic.explanation}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <Gallery images={images} className={className} />
    </>
  );
}

function Gallery({ images, className, thumbnail = false }) {
  const [lightboxIndex, setLightboxIndex] = useState(null);

  const [unavailable, setUnavailable] = useState(() => new Set());
  function hideUnavailable(src) {
    setUnavailable((previous) => new Set(previous).add(src));
    setLightboxIndex(null);
  }

  // Normalize image data
  const normalizedImages = Array.isArray(images)
    ? images.filter((img) => img && (typeof img === "string" || img.src))
    : [];

  const formattedImages = normalizedImages.map((img) => {
    if (typeof img === "string") {
      return { src: img, alt: "TinyERP Visual" };
    }
    return {
      src: img.src,
      alt: img.alt || img.caption || "TinyERP Visual",
      caption: img.caption,
      source: img.source,
    };
  }).filter((image) => !unavailable.has(image.src));

  const count = formattedImages.length;

  const openLightbox = (index) => setLightboxIndex(index);
  const closeLightbox = () => setLightboxIndex(null);

  const prevImage = useCallback(() => {
    setLightboxIndex((curr) => (curr > 0 ? curr - 1 : count - 1));
  }, [count]);

  const nextImage = useCallback(() => {
    setLightboxIndex((curr) => (curr < count - 1 ? curr + 1 : 0));
  }, [count]);

  // Keyboard navigation for Lightbox
  useEffect(() => {
    if (lightboxIndex === null) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") prevImage();
      if (e.key === "ArrowRight") nextImage();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxIndex, prevImage, nextImage]);

  if (count === 0) {
    if (thumbnail) return null;
    return normalizedImages.length ? (
      <p role="status" className="my-2 text-sm text-slate-900 dark:text-amber-300">
        These images are no longer available from the source.
      </p>
    ) : null;
  }

  const activeImage = lightboxIndex !== null ? formattedImages[lightboxIndex] : null;

  return (
    <div data-slot="image-gallery" className={cn("my-3 w-full", className)}>
      {/* 1. Single Image View */}
      {count === 1 && (
        <div className="relative max-w-lg overflow-hidden rounded-2xl border border-sky-border/60 bg-card group/img shadow-sm transition-all hover:border-emerald-500/50">
          <button
            type="button"
            aria-label={`Open image: ${formattedImages[0].alt}`}
            onClick={() => openLightbox(0)}
            className="block w-full text-left cursor-pointer overflow-hidden relative"
          >
            <img
              referrerPolicy="no-referrer"
              src={formattedImages[0].src} onError={() => hideUnavailable(formattedImages[0].src)}
              alt={formattedImages[0].alt}
              loading="lazy"
              className={cn("w-full transition-transform duration-300 group-hover/img:scale-[1.02]",
                thumbnail ? "aspect-square object-contain" : "max-h-[380px] object-cover")}
            />
            {/* Hover overlay hint */}
            <div className="absolute inset-0 bg-background/40 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center gap-2 text-slate-900 dark:text-cyan-300 text-xs font-semibold">
              <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-card/90 backdrop-blur-sm border border-sky-border">
                <Maximize2 className="h-3.5 w-3.5" />
                {!thumbnail && <span>Click to expand</span>}
              </span>
            </div>
          </button>
          {!thumbnail && formattedImages[0].caption && (
            <div className="p-2.5 text-xs text-slate-900 dark:text-cyan-300 border-t border-sky-border/40 bg-muted/20">
              {formattedImages[0].caption}
            </div>
          )}
        </div>
      )}

      {/* 2. Multi-image Grid View */}
      {count > 1 && (
        <div
          className={cn(
            "grid gap-2.5 max-w-2xl",
            count === 2 && "grid-cols-2",
            count === 3 && "grid-cols-3",
            count >= 4 && "grid-cols-2 sm:grid-cols-4"
          )}
        >
          {formattedImages.slice(0, 4).map((img, idx) => {
            const isLastOfFour = idx === 3 && count > 4;
            return (
              <button
                key={idx}
                type="button"
                aria-label={`Open image: ${img.alt}`}
                onClick={() => openLightbox(idx)}
                className="group relative aspect-square overflow-hidden rounded-xl border border-sky-border/50 bg-muted/40 transition-all hover:border-emerald-500/50 cursor-pointer text-left"
              >
                <img
                  referrerPolicy="no-referrer"
                  src={img.src} onError={() => hideUnavailable(img.src)}
                  alt={img.alt}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />

                {/* Last thumbnail overlay if more than 4 images */}
                {isLastOfFour && (
                  <div className="absolute inset-0 flex items-center justify-center bg-card/90 text-slate-900 dark:text-cyan-300 font-bold text-sm backdrop-blur-[1px]">
                    +{count - 3} more
                  </div>
                )}

                {/* Normal hover overlay */}
                {!isLastOfFour && (
                  <div className="absolute inset-0 bg-background/70 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-slate-900 dark:text-cyan-300">
                    <Maximize2 className="h-4 w-4 drop-shadow" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* 3. Lightbox Dialog Modal */}
      {activeImage && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col justify-between bg-background/95 backdrop-blur-md p-4 animate-in fade-in duration-150"
        >
          {/* Top Header Controls */}
          <div className="flex items-center justify-between text-slate-900 dark:text-cyan-300 px-2 py-2 select-none z-10">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-muted/40 border border-sky-border text-emerald-700 dark:text-emerald-400">
                <ImageIcon className="h-4 w-4" />
              </span>
              <span className="text-xs font-mono font-medium text-slate-900 dark:text-cyan-300">
                {lightboxIndex + 1} of {count}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {/* Direct image download */}
              <a
                href={activeImage.src}
                download={activeImage.alt || "tinyerp-image.jpg"}
                target="_blank"
                rel="noreferrer"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted/40 border border-sky-border text-slate-900 dark:text-cyan-300 hover:bg-muted hover:text-primary transition-colors cursor-pointer"
                title="Open original"
              >
                <ExternalLink className="h-4 w-4" />
              </a>

              {/* Close Button */}
              <button
                type="button"
                onClick={closeLightbox}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted/40 border border-sky-border text-slate-900 dark:text-cyan-300 hover:bg-muted hover:text-primary transition-colors cursor-pointer"
                aria-label="Close dialog"
                title="Close (Esc)"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Main Content Area: Nav Buttons + Image */}
          <div className="relative flex flex-1 items-center justify-center min-h-0 my-auto">
            {count > 1 && (
              <button
                type="button"
                onClick={prevImage}
                className="absolute left-2 sm:left-6 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-muted/40 border border-sky-border hover:bg-muted text-slate-900 dark:text-cyan-300 backdrop-blur-sm transition-colors cursor-pointer"
                aria-label="Previous image"
                title="Previous (Left Arrow)"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
            )}

            <div className="max-h-full max-w-full flex items-center justify-center p-2">
              <img
                referrerPolicy="no-referrer"
                src={activeImage.src} onError={() => hideUnavailable(activeImage.src)}
                alt={activeImage.alt}
                className="max-h-[75vh] max-w-[88vw] object-contain rounded-xl shadow-2xl border border-sky-border animate-in zoom-in-95 duration-150"
              />
            </div>

            {count > 1 && (
              <button
                type="button"
                onClick={nextImage}
                className="absolute right-2 sm:right-6 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-muted/40 border border-sky-border hover:bg-muted text-slate-900 dark:text-cyan-300 backdrop-blur-sm transition-colors cursor-pointer"
                aria-label="Next image"
                title="Next (Right Arrow)"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            )}
          </div>

          {/* Bottom Caption & Source Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-4 py-3 bg-card rounded-xl border border-sky-border text-slate-900 dark:text-cyan-300 max-w-2xl mx-auto w-full z-10">
            <div className="min-w-0 text-center sm:text-left">
              <p className="text-xs sm:text-sm font-semibold line-clamp-3 text-slate-900 dark:text-cyan-300">
                {activeImage.alt}
              </p>
              {activeImage.caption && activeImage.caption !== activeImage.alt && (
                <p className="text-[11px] text-slate-900 dark:text-cyan-300 mt-0.5 line-clamp-2">
                  {activeImage.caption}
                </p>
              )}
            </div>
            {activeImage.source && (
              <a
                href={activeImage.source}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-800 dark:text-cyan-300 hover:text-primary hover:underline shrink-0"
              >
                <span>View Source</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default ImageGallery;
