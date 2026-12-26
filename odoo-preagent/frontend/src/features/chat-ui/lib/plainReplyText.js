const OMIT = new Set(["BUTTON", "INPUT", "SCRIPT", "STYLE", "SVG", "ANNOTATION"]);
const PARAGRAPHS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE"]);
const BLOCKS = new Set(["DIV", "SECTION", "ARTICLE", "DT", "DD"]);
const STREAMDOWN_CONTROLS = new Set(["code-block-header", "code-block-actions", "table-controls"]);

export function getPlainReplyText(container) {
  if (!container) return "";

  const codeBlocks = [];
  const childrenText = (node) => Array.from(node.childNodes, renderNode).join("");

  function listText(list) {
    const ordered = list.tagName === "OL";
    return Array.from(list.children)
      .filter((item) => item.tagName === "LI")
      .map((item, index) => {
        const marker = ordered ? `${list.start + index}. ` : "• ";
        return childrenText(item).trim().split("\n").map((line, position) => {
          if (position === 0) return `${marker}${line}`;
          return line ? `${" ".repeat(marker.length)}${line}` : "";
        }).join("\n");
      }).join("\n");
  }

  function renderNode(node) {
    if (node.nodeType === 3) return node.textContent.replaceAll("\x00", "\uFFFD").replace(/[\t\r\n ]+/g, " ");
    if (node.nodeType !== 1 || node.hidden || node.classList.contains("sr-only")) return "";
    const tag = node.tagName.toUpperCase();
    if (OMIT.has(tag)) return "";
    if (STREAMDOWN_CONTROLS.has(node.getAttribute("data-streamdown"))) return "";

    if (node.classList.contains("katex")) {
      const source = node.querySelector('annotation[encoding="application/x-tex"]');
      if (source) return source.textContent;
    }
    if (node.getAttribute("aria-hidden") === "true") return "";
    if (node.classList.contains("reply-step")) {
      return Array.from(node.children, (child) => renderNode(child).trim()).filter(Boolean).join(": ");
    }

    switch (tag) {
      case "BR":
        return "\n";
      case "HR":
        return "\n\n";
      case "PRE": {
        // Preserve literal blank lines and spacing in code during paragraph cleanup.
        const index = codeBlocks.push((node.querySelector("code") ?? node).textContent.replace(/\n$/, "")) - 1;
        return `\n\n\x00${index}\x00\n\n`;
      }
      case "IMG":
        return node.getAttribute("alt") ?? "";
      case "UL":
      case "OL":
        return `\n${listText(node)}\n`;
      case "TABLE":
        return `\n\n${Array.from(node.rows, (row) => Array.from(row.cells, (cell) => (
          childrenText(cell).trim().replace(/\n+/g, " ")
        )).join("\t")).join("\n")}\n\n`;
      case "A": {
        const label = childrenText(node).trim();
        const href = node.getAttribute("href");
        return href && label !== href ? (label ? `${label} (${href})` : href) : label;
      }
      default: {
        const text = childrenText(node);
        if (PARAGRAPHS.has(tag)) return `\n\n${text.trim()}\n\n`;
        if (BLOCKS.has(tag)) return `\n${text}\n`;
        return text;
      }
    }
  }

  return Array.from(container.querySelectorAll("[data-chat-reply-text]"), childrenText)
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .split("\x00")
    .map((part, index) => index % 2 ? codeBlocks[Number(part)] : part)
    .join("");
}

export function downloadReplyText(text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `message-${Date.now()}.txt`;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 40_000);
  }
}
