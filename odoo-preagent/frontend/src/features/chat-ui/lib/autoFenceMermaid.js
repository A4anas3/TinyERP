/**
 * autoFenceMermaid.js
 * Intelligently detects unfenced or mislabeled Mermaid diagrams (e.g. raw `graph TD`,
 * `graph LR`, `sequenceDiagram`, `mindmap`, or ```graph) and converts them into
 * standard ```mermaid blocks with sanitized node labels.
 */

function isMermaidHeader(line = "") {
  return /^\s*(graph\s+(?:TD|LR|TB|BT|RL)|flowchart\s+(?:TD|LR|TB|BT|RL)|sequenceDiagram|mindmap|gantt|classDiagram|stateDiagram(?:-v2)?)\b/i.test(
    line
  );
}

function isDiagramLine(line = "") {
  const trimmed = line.trim();
  if (!trimmed) return false;
  // Indented line
  if (/^(\s{2,}|\t)/.test(line)) return true;
  // Connection operators
  if (/(-->|---|-.->|==>|->>|-->>|->)/.test(trimmed)) return true;
  // Node syntax like A[...] or A(...) or A{...} or A>...]
  if (/^[a-zA-Z0-9_-]+\s*(\[|\(|\{|>)/.test(trimmed)) return true;
  // Keywords
  if (
    /^(subgraph|end|style|class|classDef|click|title|note|rect|opt|alt|par|loop|critical|participant|actor)\b/i.test(
      trimmed
    )
  )
    return true;
  return false;
}

// Ensure labels containing special chars like @ or : are safely quoted: ["..."] or {"..."}
function sanitizeDiagramLine(line = "") {
  let clean = line.replace(/\[\s*([^"\]\n]+?)\s*\]/g, (match, inner) => {
    if (inner.startsWith('"') && inner.endsWith('"')) return match;
    // If it contains characters that break Mermaid parser like @, :, (), /
    if (/[@:/()+]/.test(inner)) {
      const cleanInner = inner.replace(/"/g, "'");
      return `["${cleanInner}"]`;
    }
    return match;
  });

  clean = clean.replace(/\{\s*([^"}\n]+?)\s*\}/g, (match, inner) => {
    if (inner.startsWith('"') && inner.endsWith('"')) return match;
    if (/[@:/()+]/.test(inner)) {
      const cleanInner = inner.replace(/"/g, "'");
      return `{"${cleanInner}"}`;
    }
    return match;
  });

  return clean;
}

export function autoFenceMermaid(text = "") {
  if (!text || typeof text !== "string") return text;

  // 1. Convert ```graph or ```flowchart into ```mermaid
  let result = text.replace(
    /```(?:graph(?:\s+[A-Za-z]+)?|flowchart|diagram)\s*\n/gi,
    "```mermaid\n"
  );

  // 2. Convert generic ``` that immediately starts with graph TD/LR into ```mermaid
  result = result.replace(
    /```\s*\n\s*(graph\s+[A-Za-z]+|sequenceDiagram|mindmap|gantt|classDiagram|stateDiagram)/gi,
    "```mermaid\n$1"
  );

  // 3. Process un-fenced sections line by line
  const parts = result.split(/(```[\s\S]*?```)/g);

  return parts
    .map((part) => {
      // If already inside an explicit code block, only sanitize internal mermaid labels
      if (part.startsWith("```")) {
        if (part.startsWith("```mermaid")) {
          return part
            .split("\n")
            .map((l, idx) => (idx === 0 ? l : sanitizeDiagramLine(l)))
            .join("\n");
        }
        return part;
      }

      const lines = part.split("\n");
      const newLines = [];
      let i = 0;

      while (i < lines.length) {
        const line = lines[i];

        if (isMermaidHeader(line)) {
          const diagramLines = [line.trim()];
          i++;

          while (i < lines.length) {
            const curLine = lines[i];
            const curTrimmed = curLine.trim();

            if (!curTrimmed) {
              // Check if subsequent non-empty line continues the diagram
              let nextIsDiagram = false;
              for (let j = i + 1; j < lines.length; j++) {
                const nextTrimmed = lines[j].trim();
                if (!nextTrimmed) continue;
                if (isDiagramLine(lines[j])) nextIsDiagram = true;
                break;
              }
              if (nextIsDiagram) {
                diagramLines.push(curLine);
                i++;
                continue;
              } else {
                break;
              }
            }

            if (isDiagramLine(curLine)) {
              diagramLines.push(sanitizeDiagramLine(curLine));
              i++;
            } else {
              // Non-diagram text encountered (e.g. "✅ THE MODEL PLAN", "Phase 1") -> Stop!
              break;
            }
          }

          newLines.push("```mermaid\n" + diagramLines.join("\n") + "\n```");
        } else {
          newLines.push(line);
          i++;
        }
      }

      return newLines.join("\n");
    })
    .join("");
}

/**
 * Unwraps inline-code-wrapped URLs (e.g. `https://...` or `www....`) outside fenced
 * code blocks into standard Markdown links so remark-gfm/Streamdown render them clickable.
 */
export function linkifyInlineUrls(text = "") {
  if (!text || typeof text !== "string" || !text.includes("`")) return text;

  return text
    .split(/(```[\s\S]*?```)/g)
    .map((part) => {
      if (part.startsWith("```") || part.includes("```")) return part;
      return part.replace(
        /(^|[^[])`((?:https?:\/\/|www\.)[^\s`<>]+)`(?!\s*\])/gi,
        (match, prefix, rawUrl) => {
          const href = /^www\./i.test(rawUrl) ? `https://${rawUrl}` : rawUrl;
          return `${prefix}[${rawUrl}](${href})`;
        }
      );
    })
    .join("");
}

export function preprocessChatMarkdown(text = "") {
  return linkifyInlineUrls(autoFenceMermaid(text));
}

export default autoFenceMermaid;
