export const URL_SEGMENT_REGEX =
  /(https?:\/\/[^\s<>()]+(?:\([^\s<>()]*\)[^\s<>()]*)*|www\.[^\s<>()]+)/gi;

export const TRAILING_PUNCT_REGEX = /[.,!?;:'")\]]+$/;

/**
 * Validates href protocol (http, https, mailto, tel, or safe relative path)
 * and blocks unsafe schemes or incomplete streaming link placeholders.
 */
export function sanitizeLinkHref(rawHref) {
  if (typeof rawHref !== "string") return null;
  const trimmed = rawHref.trim();
  if (!trimmed || trimmed === "streamdown:incomplete-link" || trimmed.startsWith("//")) {
    return null;
  }
  if (trimmed.startsWith("/")) {
    return trimmed;
  }
  const normalized = /^www\./i.test(trimmed) ? `https://${trimmed}` : trimmed;
  try {
    const parsed = new URL(normalized);
    if (
      parsed.protocol === "http:" ||
      parsed.protocol === "https:" ||
      parsed.protocol === "mailto:" ||
      parsed.protocol === "tel:"
    ) {
      return normalized;
    }
  } catch {
    return null;
  }
  return null;
}
