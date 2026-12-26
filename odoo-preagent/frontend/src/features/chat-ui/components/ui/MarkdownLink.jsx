import React, { memo } from "react";
import { Link, useInRouterContext } from "react-router-dom";
import {
  sanitizeLinkHref,
  TRAILING_PUNCT_REGEX,
  URL_SEGMENT_REGEX,
} from "../../lib/linkUtils";
import { cn } from "../../lib/utils";

const LINK_CLASS =
  "font-medium text-sky-600 dark:text-cyan-400 underline decoration-sky-500/60 dark:decoration-cyan-400/60 underline-offset-2 hover:text-sky-700 dark:hover:text-cyan-300 hover:decoration-sky-700 dark:hover:decoration-cyan-300 [overflow-wrap:anywhere] cursor-pointer transition-colors";

/**
 * Shared accessible link primitive for markdown and plain chat text.
 * Validates URL protocols before rendering an interactive anchor or router Link.
 */
export const MarkdownLink = memo(function MarkdownLink({
  href,
  children,
  className,
  node: _node,
  ...rest
}) {
  const inRouter = useInRouterContext();
  const safeHref = sanitizeLinkHref(href);

  if (!safeHref) {
    return <span className={cn("underline decoration-dotted", className)}>{children}</span>;
  }

  if (safeHref.startsWith("/") && inRouter) {
    return (
      <Link to={safeHref} className={cn(LINK_CLASS, className)} {...rest}>
        {children}
      </Link>
    );
  }

  return (
    <a
      href={safeHref}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(LINK_CLASS, className)}
      {...rest}
    >
      {children}
    </a>
  );
});

/**
 * Renders plain text with inline http(s)/www URLs converted into clickable MarkdownLink elements.
 */
export const TextWithLinks = memo(function TextWithLinks({ text = "" }) {
  if (typeof text !== "string" || !text) return null;
  if (!/(?:https?:\/\/|www\.)/i.test(text)) return text;

  const nodes = [];
  let lastIndex = 0;
  let match;
  URL_SEGMENT_REGEX.lastIndex = 0;

  while ((match = URL_SEGMENT_REGEX.exec(text)) !== null) {
    const start = match.index;
    if (start > lastIndex) {
      nodes.push(text.slice(lastIndex, start));
    }
    const rawToken = match[0];
    const cleanToken = rawToken.replace(TRAILING_PUNCT_REGEX, "");
    const trailing = rawToken.slice(cleanToken.length);
    const safeHref = sanitizeLinkHref(cleanToken);

    if (safeHref) {
      nodes.push(
        <MarkdownLink key={`url-${start}`} href={safeHref}>
          {cleanToken}
        </MarkdownLink>
      );
      if (trailing) nodes.push(trailing);
    } else {
      nodes.push(rawToken);
    }
    lastIndex = start + rawToken.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes.length > 0 ? nodes : text;
});

export default MarkdownLink;
