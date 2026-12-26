import React, { memo, useEffect, useState } from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { cn } from "../../lib/utils";

const ALLOWED_INTERNAL_HOSTS = new Set(["tinyerp.in", "www.tinyerp.in"]);

function resolveInternalPath(rawUrl) {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith("//")) return null;

  try {
    const baseOrigin =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "https://tinyerp.in";
    const parsed = new URL(trimmed, baseOrigin);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }

    const host = parsed.hostname.toLowerCase();
    const isAllowedHost =
      ALLOWED_INTERNAL_HOSTS.has(host) || parsed.origin === baseOrigin;
    if (!isAllowedHost) return null;

    return `${parsed.pathname}${parsed.search}${parsed.hash}` || "/";
  } catch {
    return null;
  }
}

function getSafeImageUrl(rawUrl) {
  if (typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith("//")) return "";
  if (trimmed.startsWith("/")) return trimmed;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return trimmed;
    }
  } catch {
    return "";
  }
  return "";
}

/**
 * LinkCard: Clickable in-app recommendation card rendered for `render_link_card` tool calls.
 */
export const LinkCard = memo(function LinkCard({
  title,
  line,
  image_url,
  url,
  button_text,
  className,
}) {
  const inRouter = useInRouterContext();
  const displayTitle = typeof title === "string" ? title.trim() : "";
  const displayLine = typeof line === "string" ? line.trim() : "";
  const safeImageUrl = getSafeImageUrl(image_url);
  const internalPath = resolveInternalPath(url);
  const displayButtonText =
    (typeof button_text === "string" && button_text.trim()) || "Open";

  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [safeImageUrl]);

  const showImage = Boolean(safeImageUrl) && !imageFailed;

  if (!displayTitle && !displayLine && !internalPath) {
    return null;
  }

  const ActionElement = inRouter ? Link : "a";
  const actionProps = inRouter ? { to: internalPath } : { href: internalPath };

  return (
    <article
      data-slot="link-card"
      className={cn(
        "group/link-card relative my-3 w-full max-w-md overflow-hidden rounded-xl border border-sky-border bg-card shadow-xs transition-all",
        internalPath && "hover:border-emerald-500/50 hover:shadow-sm",
        className
      )}
    >
      {showImage ? (
        <div className="w-full aspect-[16/9] overflow-hidden border-b border-sky-border bg-muted/40">
          <img
            src={safeImageUrl}
            alt={displayTitle || "Recent test preview"}
            loading="lazy"
            onError={() => setImageFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover/link-card:scale-[1.02]"
          />
        </div>
      ) : null}

      <div className="flex flex-col gap-2.5 p-4">
        {(displayTitle || displayLine) && (
          <div className="min-w-0 space-y-1">
            {displayTitle ? (
              <h3 className="text-sm font-semibold leading-snug text-primary break-words">
                {displayTitle}
              </h3>
            ) : null}
            {displayLine ? (
              <p className="text-xs leading-relaxed text-muted-foreground break-words">
                {displayLine}
              </p>
            ) : null}
          </div>
        )}

        {internalPath ? (
          <div className="pt-0.5">
            <ActionElement
              {...actionProps}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 min-h-[44px] sm:min-h-[36px] text-xs font-semibold text-emerald-700 transition-colors group-hover/link-card:bg-emerald-500/25 hover:bg-emerald-500/25 dark:text-emerald-300 cursor-pointer after:absolute after:inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <span>{displayButtonText}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover/link-card:translate-x-0.5" />
            </ActionElement>
          </div>
        ) : null}
      </div>
    </article>
  );
});

export default LinkCard;
