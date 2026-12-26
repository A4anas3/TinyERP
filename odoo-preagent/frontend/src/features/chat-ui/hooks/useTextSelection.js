import { useState, useEffect, useCallback } from "react";

/**
 * Tracks text selection within assistant message elements.
 * Returns { selection, clearSelection, rect }
 */
export function useTextSelection() {
  const [selectionData, setSelectionData] = useState(null);

  const handleSelectionChange = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      setSelectionData(null);
      return;
    }

    const text = selection.toString().trim();
    if (!text || text.length < 2) {
      setSelectionData(null);
      return;
    }

    // Ensure the selection is within an assistant message
    const anchorNode = selection.anchorNode;
    const focusNode = selection.focusNode;

    const getAssistantContainer = (node) => {
      let current = node?.nodeType === 3 ? node.parentElement : node;
      while (current && current !== document.body) {
        if (current.dataset?.role === "assistant" || current.classList?.contains("assistant-content-area")) {
          return current;
        }
        current = current.parentElement;
      }
      return null;
    };

    const container = getAssistantContainer(anchorNode) || getAssistantContainer(focusNode);
    if (!container) {
      setSelectionData(null);
      return;
    }

    try {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();

      // Ensure rect is valid and has width
      if (rect.width > 0 && rect.height > 0) {
        setSelectionData({
          text,
          rect: {
            top: rect.top,
            left: rect.left + rect.width / 2,
            bottom: rect.bottom,
            width: rect.width,
            height: rect.height,
          },
          messageId: container.dataset?.messageId || null,
        });
      }
    } catch (e) {
      setSelectionData(null);
    }
  }, []);

  useEffect(() => {
    document.addEventListener("selectionchange", handleSelectionChange);
    window.addEventListener("scroll", handleSelectionChange, true);
    window.addEventListener("resize", handleSelectionChange);

    return () => {
      document.removeEventListener("selectionchange", handleSelectionChange);
      window.removeEventListener("scroll", handleSelectionChange, true);
      window.removeEventListener("resize", handleSelectionChange);
    };
  }, [handleSelectionChange]);

  const clearSelection = useCallback(() => {
    try {
      const sel = window.getSelection();
      if (sel) sel.removeAllRanges();
    } catch (e) {}
    setSelectionData(null);
  }, []);

  return {
    selectionData,
    clearSelection,
  };
}
