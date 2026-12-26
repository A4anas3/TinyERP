// Only enhance small, plain GFM tables. Rich cells must keep their links,
// formatting, and Streamdown's usual table controls.
const cardHeaders = new Set([
  "metric|value",
  "metric|value|detail",
  "option|key point|detail",
  "pillar|weight",
  "stage|duration",
]);

function plainText(node) {
  let text = "";
  for (const child of node.children) {
    if (child.type === "text") text += child.value;
    else if (child.tagName === "strong" || child.tagName === "em") {
      const value = plainText(child);
      if (value === null) return null;
      text += value;
    } else return null;
  }
  return text;
}

function cells(row) {
  return row.children
    .filter((child) => child.tagName === "th" || child.tagName === "td")
    .map((cell) => plainText(cell)?.trim());
}

export function replyVisual(node, streaming = false) {
  const head = node?.children?.find((child) => child.tagName === "thead");
  const header = head?.children.find((child) => child.tagName === "tr");
  if (!header) return null;
  const headings = cells(header);
  if (headings.some((value) => !value || value.includes("|"))) return null;
  const signature = headings.join("|").toLowerCase();
  const flow = signature === "step|detail";
  if (!flow && !cardHeaders.has(signature)) return null;

  const body = node.children.find((child) => child.tagName === "tbody");
  const rows = body?.children.filter((child) => child.tagName === "tr");
  if (!rows || rows.length < 2 || rows.length > 6) return null;
  const limits = flow ? [48, 120] : [48, 28, 100];
  const items = rows.map(cells);
  // GFM pads an unfinished row with empty cells. Keep completed cards stable
  // until the last row arrives, then validate the full table at end of stream.
  if (streaming && items.length > 2 && items.at(-1).includes("")) items.pop();
  for (const row of items) {
    if (row.length !== headings.length || row.some((value, i) => !value || value.length > limits[i])) {
      return null;
    }
  }
  return { kind: flow ? "flow" : "cards", headings, items };
}

export function emphasisTone(value) {
  if (typeof value !== "string" || value.length > 48) return undefined;
  if (/\b(avoid|warning|mistakes?|risks?|red flags?|incorrect|danger)\b/i.test(value)) return "rose";
  if (/\b(tip|strengths?|success|correct|improvement|recommended)\b/i.test(value)) return "green";
  if (/\d/.test(value)) return "amber";
  return "blue";
}

const TABLE_KW_RULES = [
  ["rose", /\b(?:avoid|never|warning|risks?|red flags?|mistakes?|passive|negative|vague|delay|contradiction)\b/i],
  ["green", /\b(?:realism|realistic|action|positive|clarity|accuracy|initiative|recommended|qualifying|practical|strengths?|correct)\b/i],
  ["violet", /\b(?:confidence|hero|leadership|courage|empathy|motivation|composure|integrity)\b/i],
  ["blue", /\b(?:speed|logic|cooperation|convergence|time management|teamwork|discipline|decision|planning|structure)\b/i],
  ["amber", /\b\d+(?:\.\d+)?(?:\s*(?:%|mins?|minutes?|secs?|seconds?|hrs?|hours?|days?|words?|olqs?|\/\d+))?\b/i],
];

const TABLE_KW_PATTERN = new RegExp(
  TABLE_KW_RULES.map(([, re]) => `(${re.source})`).join("|"),
  "gi"
);

export function splitTableKeywords(text) {
  if (typeof text !== "string" || !text) return [{ text: text || "", tone: undefined }];
  const parts = [];
  let lastIndex = 0;
  TABLE_KW_PATTERN.lastIndex = 0;
  let match;
  while ((match = TABLE_KW_PATTERN.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ text: text.slice(lastIndex, match.index), tone: undefined });
    }
    const ruleIndex = TABLE_KW_RULES.findIndex((_, idx) => match[idx + 1] !== undefined);
    parts.push({
      text: match[0],
      tone: ruleIndex >= 0 ? TABLE_KW_RULES[ruleIndex][0] : undefined,
    });
    lastIndex = TABLE_KW_PATTERN.lastIndex;
  }
  if (lastIndex < text.length) {
    parts.push({ text: text.slice(lastIndex), tone: undefined });
  }
  return parts.length ? parts : [{ text, tone: undefined }];
}
