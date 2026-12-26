import { useRef, useState, useEffect, useCallback } from "react";

/**
 * Smart auto-scrolling hook for chat interfaces.
 * - Auto-scrolls while streaming if user is near bottom.
 * - Does NOT auto-scroll when there are no messages (keeps welcome screen at top/centered).
 * - Does NOT yank user downwards if they scrolled up to read past history.
 * - Exposes isAtBottom flag to display a "Jump to bottom" button.
 */
export function useAutoScroll({ dependencies = [], threshold = 120 } = {}) {
  const containerRef = useRef(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const userScrolledUpRef = useRef(false);

  const checkScrollPosition = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;

    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= threshold;

    setIsAtBottom(nearBottom);
    if (!nearBottom) {
      userScrolledUpRef.current = true;
    } else {
      userScrolledUpRef.current = false;
    }
  }, [threshold]);

  // Scroll to bottom smoothly
  const scrollToBottom = useCallback((behavior = "smooth") => {
    const el = containerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior,
    });
    userScrolledUpRef.current = false;
    setIsAtBottom(true);
  }, []);

  // Listen to user scroll events
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onScroll = () => {
      checkScrollPosition();
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [checkScrollPosition]);

  // Auto scroll when dependencies (e.g. streaming chunks or new messages) update
  useEffect(() => {
    const messages = dependencies[0];
    const el = containerRef.current;
    if (!el) return;

    // If there are no messages (welcome screen), ensure we are at the top!
    if (!messages || messages.length === 0) {
      el.scrollTop = 0;
      userScrolledUpRef.current = false;
      setIsAtBottom(true);
      return;
    }

    if (!userScrolledUpRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, dependencies);

  return {
    containerRef,
    isAtBottom,
    scrollToBottom,
  };
}
