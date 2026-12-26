// Only a server-issued call ID in this assistant message can place a surface.
// Never interpret text as tool arguments or match a surface in another turn.
const marker = /^ {0,3}\[\[(?:surface:(a2ui_[a-f0-9]{10})|(image:[a-z0-9-]{1,80})|diagram:(svg_[a-f0-9]{12}))\]\][ \t]*$/;
const prefix = "[[surface:a2ui_";
const inlineTools = new Set(["render_a2ui_surface", "render_svg"]);

function incompleteMarker(line) {
  const text = line.replace(/^ {0,3}/, "");
  if (!text.startsWith("[[")) return false;
  return "[[diagram:svg_".startsWith(text) || /^\[\[diagram:svg_[a-f0-9]{0,12}\]?$/.test(text) ||
    "[[image:".startsWith(text) || /^\[\[image:[a-z0-9-]{0,80}\]?$/.test(text) ||
    (prefix.startsWith(text) || /^\[\[surface:a2ui_[a-f0-9]{0,10}\]?$/.test(text));
}

function splitText(part, available, streaming) {
  const parts = [];
  const lines = part.text.split(/\r?\n/);
  let fence;
  let pending = [];
  function flush() {
    const text = pending.join("\n");
    if (text.trim()) parts.push({ ...part, text });
    pending = [];
  }
  for (const [index, line] of lines.entries()) {
    const delimiter = /^ {0,3}(\x60{3,}|~{3,})(.*)$/.exec(line);
    if (delimiter) {
      const [, run, rest] = delimiter;
      if (!fence) fence = run;
      else if (run.startsWith(fence) && !rest.trim()) fence = undefined;
    }
    if (!fence) {
      const match = marker.exec(line);
      if (match) {
        const key = match[1] || match[2] || match[3];
        const tool = available.get(key);
        if (tool) {
          flush();
          parts.push(tool);
          available.delete(key);
        } else {
          // The tool may arrive after the text. Hide the placeholder while waiting.
          pending.push("");
        }
        continue;
      }
      if (streaming && index === lines.length - 1 && incompleteMarker(line)) continue;
    }
    pending.push(line);
  }
  flush();
  return parts;
}

export function placeInlineSurfaces(parts, streaming = false) {
  if (!parts.some((part) => part?.type === "text" && part.text?.includes("[["))) return parts;
  const available = new Map();
  const imageGroups = new Map();
  for (const part of parts) {
    if (part?.type === "tool-call" && inlineTools.has(part.toolName)) {
      available.set(part.toolCallId, part);
    }
    if (part?.type === "tool-call" && part.toolName === "search_pipit_knowledge") {
      const data = part.result?.attachments ? part.result : part.args;
      if (data?.login_required || !Array.isArray(data?.attachments)) continue;
      const keys = [];
      for (const image of data.attachments) {
        if (image?.kind === "pdf") continue;
        if (!/^[a-z0-9-]{1,80}$/.test(image?.asset_id || "")) continue;
        const key = "image:" + image.asset_id;
        keys.push(key);
        if (!available.has(key)) {
          available.set(key, {
            ...part,
            toolCallId: part.toolCallId + "_" + image.asset_id,
            args: { attachments: [image] },
            result: { ready: true },
          });
        }
      }
      imageGroups.set(part, keys);
    }
  }
  const replacements = new Map();
  for (const part of parts) {
    if (part?.type === "text" && part.text?.includes("[[")) {
      replacements.set(part, splitText(part, available, streaming));
    }
  }
  return parts.flatMap((part) => {
    if (part?.type === "tool-call" && inlineTools.has(part.toolName) && !available.has(part.toolCallId)) {
      return [];
    }
    // Once the author selects illustrations, omit the original gallery and unrelated hits.
    // Older replies with no matching marker retain their gallery.
    if (imageGroups.get(part)?.some((key) => !available.has(key))) {
      return [];
    }
    return replacements.get(part) ?? [part];
  });
}
