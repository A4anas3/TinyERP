import { standardUI } from "@copilotkit/react-core/v2/generative-ui";
import { normalizeBindings } from "./a2uiMessages.js";

const chartTypes = new Set(standardUI.manifestComponents.Chart.props.properties.chartType.enum);
const names = new Map(Array.from(standardUI.components.keys(), (name) => [name.toLowerCase(), name]));
const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);

// GLM can emit the old { type, props } or { component: { Chart: {...} } }
// shape. Resolve these before routing actions or checking the standard schema.
function unwrap(raw) {
  const nested = isObject(raw.component) ? raw.component : null;
  const entries = nested ? Object.entries(nested) : [];
  const [name, fields] = entries.length === 1 ? entries[0] : [];
  const node = { ...(isObject(fields) ? fields : nested), ...(isObject(raw.props) ? raw.props : {}), ...raw };
  delete node.props;
  if (typeof node.component !== "string") {
    node.component = isObject(fields) ? name : node.type;
    if (!isObject(fields)) delete node.type;
  }
  if (typeof node.component === "string") node.component = names.get(node.component.toLowerCase()) ?? node.component;
  if (chartTypes.has(node.component) || node.component === "radar") {
    node.chartType ??= node.component;
    node.component = "Chart";
  }
  if (!node.component && (node.chartType || (node.data && (node.xKey || node.series || node.id === "chart")))) {
    node.component = "Chart";
  }
  if (!node.component && node.columns && node.rows) node.component = "Table";
  if (node.component === "Chart" && typeof node.type === "string") {
    if (node.type !== "Chart") node.chartType ??= node.type;
    delete node.type;
  }
  return node;
}

function caption(id, text) {
  return { id, component: "Caption", text };
}

function chartFallback({ id, data }) {
  // Keep the actual values visible if the model supplied an unusable chart.
  // Do not evaluate malformed bindings or reinterpret nested objects as cells.
  if (Array.isArray(data) && data.length && data.every(isObject)) {
    const columns = [...new Set(data.flatMap(Object.keys))];
    if (!columns.length || columns.length * data.length > 10000) {
      return caption(id, "This data could not be shown as a table.");
    }
    const rows = data.map((row) => columns.map((key) => Object.hasOwn(row, key) ? row[key] ?? "" : ""));
    if (rows.every((row) => row.every((v) => ["number", "string"].includes(typeof v)))) {
      return { id, component: "Table", columns, rows };
    }
  }
  return caption(id, "This chart has no displayable data.");
}

function normalizeDataView(node) {
  const { id, component } = node;
  const definition = standardUI.components.get(component);
  if (component === "Chart" && node.chartType === "radar" && !chartTypes.has("radar")) {
    // Both use category + numeric series. Preserve labels, values and bindings.
    node.chartType = "bar";
    node.layout = "horizontal";
    if (Array.isArray(node.data) && node.data.every((row) => isObject(row) &&
      !Object.entries(row).some(([key, value]) => key !== node.xKey && value != null && value !== ""))) {
      return caption(id, "No scores available yet.");
    }
  }

  // An invalid literal rejects every sibling in the same update. Check the
  // shipped schema and leave data bindings to CopilotKit's own resolver.
  const result = { id, component };
  for (const key of ["metadata", "accessibility", "catalogId", ...Object.keys(definition.slots || {})]) {
    if (node[key] !== undefined) result[key] = node[key];
  }
  for (const key of definition.propKeys) {
    const value = node[key];
    if (value == null) continue;
    if (isObject(value) && ("@path" in value || "@call" in value)) {
      result[key] = value;
      continue;
    }
    const parsed = definition.props.shape[key].safeParse(value);
    if (parsed.success) result[key] = parsed.data;
    else if (component === "Chart" && ["chartType", "data", "series", "xKey"].includes(key)) {
      return chartFallback(node);
    } else if (component === "Table" && ["rows", "columns"].includes(key)) {
      return caption(id, "This table could not be displayed.");
    }
  }
  return result;
}

export function standardNode(raw) {
  if (!isObject(raw)) return raw;
  const node = unwrap(raw);
  if (!node.component || typeof node.component !== "string") {
    return caption(node.id, "This part of the reply is unavailable.");
  }
  // Inline child trees are walked (and bounded) separately. Avoid recursively
  // copying an entire subtree again for every parent on the way down.
  const slots = standardUI.components.get(node.component)?.slots ?? {};
  for (const key of Object.keys(node)) {
    if (Object.hasOwn(slots, key) || (key === "tabs" && Array.isArray(node.tabs))) continue;
    if (key === "metadata" || (["data", "rows"].includes(key) && Array.isArray(node[key]))) continue;
    node[key] = normalizeBindings(node[key]);
  }
  if (node.component === "Chart" || node.component === "Table") return normalizeDataView(node);

  if (["Text", "Title", "Caption", "Markdown"].includes(node.component)) {
    if (node.text == null && node.content != null) node.text = node.content;
    if (node.component === "Text" && node.text != null && !node.children) {
      if (node.variant === "caption" || node.variant === "subtitle") node.component = "Caption";
      if (/^(title|h[1-6])$/i.test(node.variant)) node.component = "Title";
    }
  } else if (node.component === "Badge" && node.label == null && node.text != null) {
    node.label = node.text;
  } else if (node.component === "Button" && node.action) {
    node.onClick ??= node.action;
  }

  // Retain only declared fields on known components. Leave validation of
  // required values, actions and unknown components to the runtime.
  const definition = standardUI.components.get(node.component);
  if (!definition) return node;
  const allowed = new Set([
    "component", "id", "catalogId", "metadata", "accessibility",
    ...definition.propKeys, ...Object.keys(definition.slots || {}), ...Object.keys(definition.events || {}),
  ]);
  // Shorthand layout content becomes separate nodes once all ids are known.
  if (node.component === "Card") allowed.add("title");
  if (["Row", "Column"].includes(node.component) && !node.children) {
    node.text = node.text ?? node.label ?? node.title;
    allowed.add("text");
  }
  for (const key of Object.keys(node)) {
    if (!allowed.has(key)) delete node[key];
  }
  return node;
}

function referencedIds(node) {
  const slots = standardUI.components.get(node.component)?.slots ?? {};
  const refs = Object.keys(slots).flatMap((key) => node[key]?.componentId ?? node[key] ?? []);
  if (node.component === "Tabs" && Array.isArray(node.tabs)) {
    for (const tab of node.tabs) refs.push(tab?.child);
  }
  return refs;
}

// Work on the prepared operation copies. A later update can supply the root,
// reference an earlier node, or use the same id as a generated heading.
export function normalizeStandardLayout(batches, streaming) {
  const used = new Set(batches.flatMap((nodes) => nodes.map((node) => node?.id)));
  function uniqueId(base) {
    let id = base;
    for (let i = 1; used.has(id); i++) id = `${base}_${i}`;
    used.add(id);
    return id;
  }

  const ids = [];
  const referenced = new Set();
  for (const nodes of batches) {
    const extras = [];
    for (const node of nodes) {
      if (!isObject(node)) continue;
      if (!node.id) node.id = uniqueId(`node_${ids.length}`);
      ids.push(node.id);
      if (!streaming && !used.has("root")) {
        for (const id of referencedIds(node)) referenced.add(id);
      }
      if (node.component === "Card") {
        const { title } = node;
        delete node.title;
        if ((typeof title === "string" && title.trim()) || isObject(title)) {
          const id = uniqueId(`${node.id}_title`);
          extras.push({ id, component: "Title", text: title });
          if (node.child) {
            const column = uniqueId(`${node.id}_col`);
            extras.push({ id: column, component: "Column", children: [id, node.child] });
            node.child = column;
          } else {
            // CopilotKit renders the single child before the children slot.
            node.child = id;
          }
        }
      } else if (["Column", "Row"].includes(node.component) && !node.children) {
        if (node.text != null) {
          const id = uniqueId(`${node.id}_txt`);
          extras.push({ id, component: "Text", text: node.text });
          node.children = [id];
        }
        delete node.text;
      }
    }
    for (const extra of extras) nodes.push(extra);
  }
  if (streaming || used.has("root")) return;
  const children = ids.filter((id) => !referenced.has(id));
  if (children.length) batches[0].unshift({ id: "root", component: "Column", children });
}
