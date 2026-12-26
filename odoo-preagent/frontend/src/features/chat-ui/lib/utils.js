import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { isCubeCommand } from "./cubeCommand.js";

/**
 * Combines class names with Tailwind merge
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/**
 * Generates unique ID with optional prefix
 */
export function generateId(prefix = "id") {
  return `${prefix}_${Math.random().toString(36).substring(2, 9)}_${Date.now().toString(36)}`;
}

/**
 * Formats a timestamp into a human-readable string
 */
/**
 * Asia/Kolkata (New Delhi, IST, UTC+05:30) day offset in milliseconds
 */
const IST_OFFSET_MS = 19800000; // 5 hours 30 minutes

/**
 * Returns integer day number in Asia/Kolkata timezone
 */
export function getKolkataDayNumber(timestamp) {
  return Math.floor((timestamp + IST_OFFSET_MS) / 86400000);
}

/**
 * Parses a date input into a valid Date object, handling timezone-less strings as Asia/Kolkata
 */
export function parseDate(dateInput) {
  if (!dateInput) return new Date();
  if (dateInput instanceof Date) return dateInput;
  if (typeof dateInput === "number") return new Date(dateInput);
  if (typeof dateInput === "string") {
    let s = dateInput.trim();
    if (s.includes(" ") && !s.includes("T")) {
      s = s.replace(" ", "T");
    }
    const timePart = s.split("T")[1];
    if (timePart && !timePart.includes("Z") && !timePart.includes("+") && !timePart.includes("-")) {
      s = s + "+05:30";
    }
    const d = new Date(s);
    if (!isNaN(d.getTime())) return d;
  }
  return new Date();
}

/**
 * Formats a timestamp into a human-readable string in Asia/Kolkata (New Delhi) timezone
 */
export function formatTimestamp(dateInput) {
  if (!dateInput) return "";
  const date = parseDate(dateInput);
  if (isNaN(date.getTime())) return "";

  const now = new Date();
  const nowDay = getKolkataDayNumber(now.getTime());
  const dateDay = getKolkataDayNumber(date.getTime());

  const timeStr = date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });

  if (nowDay === dateDay) {
    return timeStr;
  }
  if (nowDay - dateDay === 1) {
    return `Yesterday, ${timeStr}`;
  }
  return `${date.toLocaleDateString("en-IN", {
    month: "short",
    day: "numeric",
    timeZone: "Asia/Kolkata",
  })}, ${timeStr}`;
}

/**
 * Formats millisecond duration (e.g. "3.2s", "450ms")
 */
export function formatDuration(ms) {
  if (ms == null || isNaN(ms)) return "0s";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

/**
 * Sorts conversations newest-created first (keeping active unsaved drafts at top).
 */
export function sortConversationsByCreated(conversations = []) {
  if (!Array.isArray(conversations)) return [];
  return [...conversations].sort((a, b) => {
    if (Boolean(a?.isDraft) !== Boolean(b?.isDraft)) {
      return a?.isDraft ? -1 : 1;
    }
    const aTime = parseDate(a?.createdAt || a?.updatedAt).getTime();
    const bTime = parseDate(b?.createdAt || b?.updatedAt).getTime();
    return bTime - aTime;
  });
}

/**
 * Groups conversations into ChatGPT-style date categories using Asia/Kolkata (New Delhi) days:
 * - "Today"
 * - "Yesterday"
 * - "Previous 7 Days"
 * - "Previous 30 Days"
 * - "Older"
 */
export function groupConversationsByDate(conversations = []) {
  const groups = {
    Today: [],
    Yesterday: [],
    "Previous 7 Days": [],
    "Previous 30 Days": [],
    Older: [],
  };

  const nowDay = getKolkataDayNumber(Date.now());

  sortConversationsByCreated(conversations).forEach((conv) => {
    const rawDate = conv.createdAt || conv.updatedAt;
    const dateObj = parseDate(rawDate);
    const convDay = getKolkataDayNumber(dateObj.getTime());
    const diff = nowDay - convDay;

    if (diff <= 0) {
      groups.Today.push(conv);
    } else if (diff === 1) {
      groups.Yesterday.push(conv);
    } else if (diff <= 7) {
      groups["Previous 7 Days"].push(conv);
    } else if (diff <= 30) {
      groups["Previous 30 Days"].push(conv);
    } else {
      groups.Older.push(conv);
    }
  });

  // Return only non-empty groups
  return Object.entries(groups)
    .filter(([_, items]) => items.length > 0)
    .map(([title, items]) => ({ title, items }));
}

/**
 * Copies text to clipboard safely
 */
export async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    } else {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.style.position = "fixed";
      textArea.style.opacity = "0";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const success = document.execCommand("copy");
      document.body.removeChild(textArea);
      return success;
    }
  } catch (err) {
    console.error("Failed to copy text:", err);
    return false;
  }
}

/**
 * ChatGPT-style Smart Title Generator
 * Converts informal greetings, one-word queries, and long questions into
 * concise, professional 3-5 word summary headings.
 */
export function generateSmartChatTitle(text = "") {
  if (!text) return "New ERP Session";
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();

  // 1. Common greetings / one-word queries
  const greetings = [
    "hi", "hello", "hey", "hii", "heya", "greetings", "namaste", "howdy", "hola",
    "good morning", "good evening", "good afternoon", "erp", "test", "start", "help",
    "ready", "hi copilot", "hello copilot",
  ];
  if (greetings.includes(lower) || lower.length <= 3) {
    return "New ERP Session";
  }

  // 2. Specific ERP modules & workflows
  if (/\b(purchase order|po-\d+|\bpo\b|procurement|vendor approval)\b/i.test(lower)) return "Purchase Order Review";
  if (/\b(invoice|ap\/ar|aging|reconcil|gst|payable|receivable)\b/i.test(lower)) return "Invoice & Aging Review";
  if (/\b(inventory|stock|sku|warehouse|reorder)\b/i.test(lower)) return "Inventory & Stock Alerts";
  if (/\b(order|shipment|tracking|delivery|so-\d+)\b/i.test(lower)) return "Order Status & Tracking";
  if (/\b(kpi|dashboard|revenue|margin|executive|summary)\b/i.test(lower)) return "Executive KPI Snapshot";
  if (/\b(pdf|report|dossier|export)\b/i.test(lower)) return "ERP PDF Report";
  if (/\b(payroll|hr|attendance|onboarding)\b/i.test(lower)) return "HR & Payroll Inquiry";
  if (/\b(a2a|agent card|delegat)\b/i.test(lower)) return "A2A Agent Delegation";

  // 3. Strip conversational boilerplate / filler
  let clean = trimmed
    .replace(/^(can you (please )?|please |could you (please )?|i want to |i need to |help me (with )?|tell me (about )?|explain (to me )?|what is |what are |how (do|can) i |how to |suggest (some )?|guide me (on )?)/i, "")
    .replace(/[?!.]+$/, "")
    .trim();

  if (!clean || clean.length < 3) {
    clean = trimmed.replace(/[?!.]+$/, "");
  }

  // Capitalize words like a ChatGPT title
  const words = clean.split(/\s+/).slice(0, 5);
  const title = words
    .map((w, idx) => {
      const wLower = w.toLowerCase();
      if (idx > 0 && ["in", "on", "at", "for", "to", "and", "or", "of", "with", "a", "an", "the", "by"].includes(wLower)) {
        return wLower;
      }
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");

  return title.length > 38 ? title.slice(0, 35) + "..." : title;
}
