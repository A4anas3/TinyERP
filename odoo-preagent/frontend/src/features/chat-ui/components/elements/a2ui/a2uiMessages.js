import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";

export const ERP_CATALOG_ID = "https://tinyerp.in/catalogs/erp/v1";
export const STANDARD_CATALOG_ID = "copilotkit/standard@1";
export const CHAT_CATALOG_ID = "tinyerp/chat@1";
export const MIXED_CATALOG_ID = "tinyerp/mixed@1";
const ERP_VIEWS = new Set(["TacticalPlanBoard", "OlqScorecard", "KpiMetricStrip", "ActionCardList"]);

export function isErpWidget(node) {
  return ERP_VIEWS.has(node?.component || node?.type);
}

function needsStandardCatalog(node) {
  const name = node?.component || node?.type;
  if (ERP_VIEWS.has(name)) return false;
  if (!basicCatalog.components.has(name)) return true;
  if (name === "Button" && (node.onClick || node.props?.onClick)) return true;
  // A tool can default to ERP catalog even for an inline CopilotKit tree. Keep
  // canonical basic forms on their existing renderer.
  const invalidId = (id) => typeof id !== "string" || !id.trim();
  const tabs = node.tabs ?? node.props?.tabs;
  if (name === "Tabs" && Array.isArray(tabs)) return tabs.some((tab) => invalidId(tab?.child));
  const child = node.child !== undefined ? node.child : node.props?.child;
  if (child !== undefined && invalidId(child)) return true;
  const children = node.children ?? node.props?.children;
  return Array.isArray(children) && children.some(invalidId);
}

function inferCatalog(components) {
  return components.some(needsStandardCatalog) ? STANDARD_CATALOG_ID : ERP_CATALOG_ID;
}

// Only single-key bindings change syntax. Templates, data model operations
// and literal chart/table records use "path" as an ordinary field.
export function normalizeBindings(value) {
  if (Array.isArray(value)) return value.map(normalizeBindings);
  if (!value || typeof value !== "object") return value;
  if (typeof value.path === "string" && Object.keys(value).length === 1) {
    return { "@path": value.path };
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => {
    if (key === "metadata" || (Array.isArray(item) && ["data", "rows"].includes(key))) return [key, item];
    return [key, normalizeBindings(item)];
  }));
}

// A reply is a snapshot of one surface. Tools can send updates before the
// creation, or omit it entirely. Preserve the order of all other operations.
export function creationFirst(messages, catalogId) {
  const index = messages.findIndex((m) => m.createSurface);
  if (index === 0) return messages;
  if (index > 0) return [messages[index], ...messages.slice(0, index), ...messages.slice(index + 1)];
  const surfaceId = messages.find((m) => m.updateComponents)?.updateComponents.surfaceId;
  if (!surfaceId) return messages;
  return [{ version: "1.0", createSurface: { surfaceId, catalogId } }, ...messages];
}

const VALID_BASIC_ICONS = new Set([
  "accountCircle", "add", "arrowBack", "arrowForward", "attachFile", "calendarToday",
  "call", "camera", "check", "close", "delete", "download", "edit", "event", "error",
  "fastForward", "favorite", "favoriteOff", "folder", "help", "home", "info", "locationOn",
  "lock", "lockOpen", "mail", "menu", "moreVert", "moreHoriz", "notificationsOff",
  "notifications", "pause", "payment", "person", "phone", "photo", "play", "print",
  "refresh", "rewind", "search", "send", "settings", "share", "shoppingCart",
  "skipNext", "skipPrevious", "star", "starHalf", "starOff", "stop", "upload",
  "visibility", "visibilityOff", "volumeDown", "volumeMute", "volumeOff", "volumeUp", "warning",
]);

const ICON_ALIASES = {
  user: "person",
  profile: "accountCircle",
  avatar: "accountCircle",
  shield: "check",
  target: "star",
  clock: "event",
  time: "event",
  calendar: "calendarToday",
  map: "locationOn",
  location: "locationOn",
  alert: "warning",
  success: "check",
};

/**
 * Sanitizes common LLM A2UI component authoring quirks so @a2ui/web_core strict Zod validation succeeds:
 * - Accepts `"type"` as an alias for `"component"`.
 * - Maps legacy `Text.variant` (`h1`..`h4`, `title`, `subtitle`) to valid `'body'` / `'caption'` with Markdown heading.
 * - Normalizes `Card` `{ title, children: [...] }` shorthand into `Card` -> inner `Column` (since v1.0 `Card` takes single `child`).
 * - Converts childless `Row` / `Column` `{ text: "..." }` quirks into `Row` wrapping a synthetic `Text` node.
 * - Normalizes `Button` `{ label: "..." }` shorthand if `child` was omitted.
 * - Ensures a `'root'` component exists if the model named the root differently.
 */
function sanitizeA2uiComponents(components, ensureRoot = true) {
  if (!Array.isArray(components)) return [];
  const extras = [];
  const referencedIds = new Set();

  const cleaned = components
    .filter((rawComp) => rawComp && typeof rawComp === "object")
    .map((rawComp, idx) => {
      const unwrapped =
        rawComp.props && typeof rawComp.props === "object" && !Array.isArray(rawComp.props)
          ? { ...rawComp.props, ...rawComp }
          : { ...rawComp };
      delete unwrapped.props;
      const comp = normalizeBindings(unwrapped);
      if (!comp.component && comp.type) {
        comp.component = comp.type;
        delete comp.type;
      }
      if (!comp.id) {
        comp.id = idx === 0 ? "root" : `node_${idx}`;
      }

      if (comp.component === "Text") {
        if (comp.text === undefined && typeof comp.content === "string") {
          comp.text = comp.content;
          delete comp.content;
        }
        if (comp.variant && comp.variant !== "body" && comp.variant !== "caption") {
          const v = String(comp.variant).toLowerCase();
          if (
            (v === "h1" || v === "h2" || v === "h3" || v === "h4" || v === "h5" || v === "h6" || v === "title") &&
            typeof comp.text === "string" &&
            !comp.text.trimStart().startsWith("#")
          ) {
            const prefix = v === "h1" || v === "title" ? "# " : v === "h2" ? "## " : "### ";
            comp.text = `${prefix}${comp.text}`;
          }
          comp.variant = v === "subtitle" || v === "caption" ? "caption" : "body";
        }
      } else if (comp.component === "Icon") {
        const rawIcon = typeof comp.name === "string" ? comp.name.trim() : "";
        if (!VALID_BASIC_ICONS.has(rawIcon)) {
          comp.name = ICON_ALIASES[rawIcon.toLowerCase()] || "info";
        }
      } else if (comp.component === "Card") {
        const innerChildren = [];
        if (typeof comp.title === "string" && comp.title.trim()) {
          const titleId = `${comp.id}_title`;
          innerChildren.push(titleId);
          extras.push({
            id: titleId,
            component: "Text",
            text: comp.title.trim().startsWith("#") ? comp.title.trim() : `### ${comp.title.trim()}`,
            variant: "body",
          });
          delete comp.title;
        }
        if (Array.isArray(comp.children)) {
          innerChildren.push(...comp.children);
          delete comp.children;
        }
        if (!comp.child) {
          if (innerChildren.length === 1 && extras.every((e) => e.id !== innerChildren[0])) {
            comp.child = innerChildren[0];
          } else if (innerChildren.length > 0) {
            const colId = `${comp.id}_col`;
            extras.push({
              id: colId,
              component: "Column",
              children: innerChildren,
            });
            comp.child = colId;
          }
        }
      } else if ((comp.component === "Row" || comp.component === "Column") && !Array.isArray(comp.children)) {
        const fallbackText =
          typeof comp.text === "string"
            ? comp.text
            : typeof comp.label === "string"
              ? comp.label
              : typeof comp.title === "string"
                ? comp.title
                : "";
        delete comp.text;
        delete comp.label;
        delete comp.title;
        if (fallbackText) {
          const txtId = `${comp.id}_txt`;
          extras.push({ id: txtId, component: "Text", text: fallbackText, variant: "body" });
          comp.children = [txtId];
        } else {
          comp.children = [];
        }
      } else if (comp.component === "Button") {
        const btnLabel =
          typeof comp.label === "string"
            ? comp.label
            : typeof comp.text === "string"
              ? comp.text
              : "Submit";
        if (!comp.child) {
          const childId = `${comp.id || "btn"}_lbl`;
          comp.child = childId;
          extras.push({ id: childId, component: "Text", text: btnLabel });
        }
        delete comp.label;
        delete comp.text;
        if (!comp.action || typeof comp.action === "string") {
          comp.action = {
            event: {
              name: typeof comp.action === "string" ? comp.action : comp.id || "submit",
              context: { label: btnLabel },
            },
          };
        } else if (comp.action && typeof comp.action === "object" && !comp.action.event && !comp.action.functionCall) {
          comp.action = {
            event: {
              name: comp.action.name || comp.id || "submit",
              context: comp.action.context && typeof comp.action.context === "object" ? comp.action.context : { label: btnLabel },
            },
          };
        }
      } else if (comp.component === "TextField") {
        if (!comp.label) {
          comp.label = comp.placeholder || comp.id || "Input";
        }
        if (comp.value === undefined) {
          comp.value = { "@path": `/form/${comp.id}` };
        }
      } else if (comp.component === "OlqScorecard") {
        if (comp.overallScore == null || comp.overallScore === "") delete comp.overallScore;
        else if (typeof comp.overallScore === "string") {
          const score = comp.overallScore.trim().replace(/%$/, "").trim();
          if (score && Number.isFinite(Number(score))) comp.overallScore = Number(score);
          else delete comp.overallScore;
        }
        const rawList = comp.factors || comp.items || comp.olqs || comp.scores || comp.metrics || [];
        comp.factors = Array.isArray(rawList)
          ? rawList.filter((item) => item && typeof item === "object").map((item, i) => {
              const rawStatus = item.status || item.flag || "";
              const rawScore = item.score ?? item.rating ?? item.value;
              const score = typeof rawScore === "string" && rawScore.trim() ? Number(rawScore) : rawScore;
              let tone = item.tone;
              if (!tone && rawStatus) {
                const st = String(rawStatus);
                if (st.includes("🔴") || /weak|risk|poor|critical|gap/i.test(st)) tone = "rose";
                else if (st.includes("🟡") || st.includes("🟠") || /avg|moderate|warn/i.test(st)) tone = "amber";
                else if (st.includes("🟢") || /good|strong|solid|ok/i.test(st)) tone = "emerald";
              }
              return {
                name: String(item.name || item.label || item.olq || item.factor || item.title || `Factor ${i + 1}`),
                ...(Number.isFinite(score) ? { score } : {}),
                ...(rawStatus ? { status: String(rawStatus) } : {}),
                ...(item.note || item.issue || item.description || item.comment
                  ? { note: String(item.note || item.issue || item.description || item.comment) }
                  : {}),
                ...(tone ? { tone: String(tone) } : {}),
              };
            })
          : [];
        delete comp.items;
        delete comp.olqs;
        delete comp.scores;
        delete comp.metrics;
      } else if (comp.component === "TacticalPlanBoard") {
        const rawGroups = comp.groups || comp.subGroups || comp.steps || comp.phases || [];
        if (!comp.originTitle) {
          comp.originTitle = String(comp.origin || comp.location || comp.title || "Starting Point");
        }
        comp.groups = Array.isArray(rawGroups)
          ? rawGroups.filter((g) => g && typeof g === "object").map((g, i) => ({
              ...(g.id ? { id: String(g.id) } : {}),
              ...(g.badge ? { badge: String(g.badge) } : {}),
              title: String(g.title || g.name || g.label || `Group ${i + 1}`),
              ...(g.detail || g.action || g.description
                ? { detail: String(g.detail || g.action || g.description) }
                : {}),
              ...(g.resource ? { resource: String(g.resource) } : {}),
              ...(g.timeWindow || g.time ? { timeWindow: String(g.timeWindow || g.time) } : {}),
              ...(g.tone ? { tone: String(g.tone) } : {}),
            }))
          : [];
        delete comp.subGroups;
        delete comp.steps;
        delete comp.phases;
      } else if (comp.component === "KpiMetricStrip") {
        const rawItems = comp.items || comp.metrics || comp.kpis || [];
        comp.items = Array.isArray(rawItems)
          ? rawItems.filter((it) => it && typeof it === "object").map((it, i) => ({
              label: String(it.label || it.name || it.title || `Metric ${i + 1}`),
              value: String(it.value ?? it.score ?? "—"),
              ...(it.hint || it.note ? { hint: String(it.hint || it.note) } : {}),
              ...(it.tone ? { tone: String(it.tone) } : {}),
            }))
          : [];
        delete comp.metrics;
        delete comp.kpis;
      } else if (comp.component === "ActionCardList") {
        const rawActions = comp.items || comp.actions || comp.cards || [];
        comp.items = Array.isArray(rawActions)
          ? rawActions.filter((it) => it && typeof it === "object").map((it, i) => ({
              label: String(it.label || it.title || it.name || `Action ${i + 1}`),
              ...(it.description || it.subtitle || it.note
                ? { description: String(it.description || it.subtitle || it.note) }
                : {}),
              ...(it.badge || it.tag ? { badge: String(it.badge || it.tag) } : {}),
              ...(it.tone ? { tone: String(it.tone) } : {}),
              ...(it.onSelect ? { onSelect: it.onSelect } : {}),
            }))
          : [];
        delete comp.actions;
        delete comp.cards;
      }

      if (typeof comp.child === "string") referencedIds.add(comp.child);
      if (Array.isArray(comp.children)) {
        comp.children.forEach((cid) => {
          if (typeof cid === "string") referencedIds.add(cid);
        });
      }
      return comp;
    });

  const all = [...cleaned, ...extras];
  if (ensureRoot && all.length > 0 && !all.some((c) => c.id === "root")) {
    const topIds = cleaned.filter((c) => !referencedIds.has(c.id)).map((c) => c.id);
    if (topIds.length === 1) {
      all.unshift({ id: "root", component: "Column", children: topIds });
    } else if (topIds.length > 1) {
      all.unshift({ id: "root", component: "Column", children: topIds });
    } else {
      all[0] = { ...all[0], id: "root" };
    }
  }
  return all;
}

// A mixed reply still needs ERP field aliases, without rewriting the
// surrounding CopilotKit components or synthesizing another root.
export function normalizeErpWidget(node, propKeys) {
  const [widget] = sanitizeA2uiComponents([node], false);
  // CopilotKit rejects the entire update for an undeclared widget prop.
  const result = { id: widget.id, component: widget.component };
  for (const key of propKeys) {
    if (widget[key] != null) result[key] = widget[key];
  }
  return result;
}

function sanitizeMessage(msg) {
  if (!msg || typeof msg !== "object") return msg;
  const copy = { version: "1.0", ...msg };
  if (copy.updateComponents && Array.isArray(copy.updateComponents.components)) {
    copy.updateComponents = {
      ...copy.updateComponents,
      components: sanitizeA2uiComponents(copy.updateComponents.components),
    };
  }
  if (copy.createSurface && Array.isArray(copy.createSurface.components)) {
    copy.createSurface = {
      ...copy.createSurface,
      components: sanitizeA2uiComponents(copy.createSurface.components),
    };
  }
  return copy;
}

/**
 * Extracts completed component JSON objects from a partially streamed `components: [...]` array
 * so A2UI surfaces can render progressively mid-stream without waiting for closing braces.
 */
function extractStreamingComponents(raw = "") {
  const match = /"components"\s*:\s*\[/i.exec(raw);
  if (!match) return [];

  const startIdx = match.index + match[0].length;
  const items = [];
  let depth = 0;
  let objStart = -1;
  let inString = false;
  let escaped = false;

  for (let i = startIdx; i < raw.length; i += 1) {
    const ch = raw[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }

    if (ch === "{") {
      if (depth === 0) objStart = i;
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0 && objStart !== -1) {
        const snippet = raw.slice(objStart, i + 1);
        try {
          const parsedObj = JSON.parse(snippet);
          if (parsedObj && typeof parsedObj === "object" && parsedObj.id && (parsedObj.component || parsedObj.type)) {
            items.push(parsedObj);
          }
        } catch {
          // Skip incomplete object
        }
        objStart = -1;
      }
    } else if (ch === "]" && depth === 0) {
      break;
    }
  }

  return items;
}

/**
 * Normalizes raw A2UI v1.0 wire messages, shorthand envelopes ({ surfaceId, components, dataModel }),
 * or mid-stream partial JSON strings into valid A2UI v1.0 messages.
 */
function readMessages(payload, allowPartial) {
  if (!payload) return [];
  let parsed = payload;

  if (typeof payload === "string") {
    const trimmed = payload.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      if (!allowPartial) return [];
      const partialComponents = extractStreamingComponents(trimmed);
      if (partialComponents.length === 0) return [];
      const sidMatch = /"(?:surfaceId|surface_id)"\s*:\s*"([^"]+)"/i.exec(trimmed);
      const catMatch = /"(?:catalogId|catalog_id)"\s*:\s*"([^"]+)"/i.exec(trimmed);
      const surfaceId = (sidMatch?.[1] || "erp-surface-1").trim();
      const catalogId = (catMatch?.[1] || inferCatalog(partialComponents)).trim();
      return [
        { version: "1.0", createSurface: { surfaceId, catalogId, sendDataModel: true } },
        { version: "1.0", updateComponents: { surfaceId, components: partialComponents } },
      ];
    }
  }

  if (Array.isArray(parsed)) {
    return parsed.filter((msg) => msg && typeof msg === "object");
  }

  if (!parsed || typeof parsed !== "object") return [];

  if (Array.isArray(parsed.messages)) {
    return readMessages(parsed.messages, allowPartial);
  }

  if (Array.isArray(parsed.components)) {
    const surfaceId =
      String(parsed.surfaceId || parsed.surface_id || "erp-surface-1").trim() || "erp-surface-1";
    const catalogId = String(
      parsed.catalogId || parsed.catalog_id || inferCatalog(parsed.components)
    );
    const dataModel =
      parsed.dataModel && typeof parsed.dataModel === "object"
        ? parsed.dataModel
        : parsed.data_model && typeof parsed.data_model === "object"
          ? parsed.data_model
          : null;
    const msgs = [
      {
        version: "1.0",
        createSurface: {
          surfaceId,
          catalogId,
          sendDataModel: true,
        },
      },
      {
        version: "1.0",
        updateComponents: {
          surfaceId,
          components: parsed.components,
        },
      },
    ];
    if (dataModel) {
      msgs.push({
        version: "1.0",
        updateDataModel: {
          surfaceId,
          path: "/",
          value: dataModel,
        },
      });
    }
    return msgs;
  }

  if (parsed.createSurface || parsed.updateComponents || parsed.updateDataModel || parsed.deleteSurface) {
    return [parsed];
  }

  return [];
}

export function groupA2uiMessages(payload, allowPartial = true) {
  const groups = new Map();
  for (const message of readMessages(payload, allowPartial)) {
    const op = message.createSurface || message.updateComponents || message.updateDataModel || message.deleteSurface;
    const id = op?.surfaceId;
    if (typeof id !== "string" || !id.trim()) continue;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push({ version: "1.0", ...message });
  }
  return Array.from(groups, ([id, messages]) => {
    const creation = messages.find((m) => m.createSurface);
    let catalogId = creation?.createSurface.catalogId;
    // Both Python tools default to the ERP id when a model omits catalog_id.
    if (!catalogId || catalogId === ERP_CATALOG_ID) {
      catalogId = inferCatalog(messages.flatMap(
        (m) => m.createSurface?.components || m.updateComponents?.components || []
      ));
      if (creation) creation.createSurface = { ...creation.createSurface, catalogId };
    }
    const standard = [STANDARD_CATALOG_ID, CHAT_CATALOG_ID, MIXED_CATALOG_ID].includes(catalogId);
    const ordered = creationFirst(messages, catalogId);
    return { id, standard, messages: standard ? ordered : ordered.map(sanitizeMessage) };
  });
}

export function normalizeA2uiMessages(payload) {
  return groupA2uiMessages(payload).flatMap((group) => group.messages);
}
