import { standardUI } from "@copilotkit/react-core/v2/generative-ui";
import { isErpWidget } from "./a2uiMessages.js";

const isRecord = (value) => value && typeof value === "object" && !Array.isArray(value);
const isBinding = (value) => isRecord(value) && ("@path" in value || "@call" in value);
const tabBinding = (value) => isRecord(value) && typeof value.path === "string" && Object.keys(value).length === 1
  ? { "@path": value.path } : value;
const componentId = (id) => Number.isSafeInteger(id) ? String(id) :
  typeof id === "string" && id.trim() ? id : undefined;

// Restrict expansion of malformed model output. Flat catalog payloads are
// unaffected, including tables, chart data and dynamic collection templates.
const MAX_INLINE_DEPTH = 24;
const MAX_INLINE_NODES = 512;

// All batches are prepared copies for ONE surface. Only visit child slots
// declared by the catalog. Never treat event arguments or form data as UI.
export function repairChildReferences(batches, prepare, streaming) {
  const used = new Set();
  for (const nodes of batches) {
    for (const node of nodes) {
      if (!isRecord(node)) continue;
      node.id = componentId(node.id);
      if (node.id) used.add(node.id);
    }
  }
  let serial = 0;
  let expanded = 0;
  let unavailableId;
  const referenced = new Set();
  function allocate(preferred) {
    let id = componentId(preferred);
    while (!id || id === "root" || used.has(id)) id = `inline_${++serial}`;
    used.add(id);
    return id;
  }

  for (const nodes of batches) {
    const extra = [];
    function unavailable() {
      if (!unavailableId) {
        unavailableId = allocate();
        extra.push({ id: unavailableId, component: "Caption", text: "This section is unavailable." });
      }
      return unavailableId;
    }

    function inline(raw, depth) {
      if (depth > MAX_INLINE_DEPTH || expanded >= MAX_INLINE_NODES) return unavailable();
      expanded++;
      const node = prepare({ ...raw, id: componentId(raw.id) });
      if (!standardUI.components.has(node.component) && !isErpWidget(node)) return unavailable();
      const required = standardUI.manifestComponents[node.component]?.props?.required ?? [];
      if (required.some((key) => node[key] == null)) return unavailable();
      node.id = allocate(raw.id);
      extra.push(node);
      visit(node, depth);
      return node.id;
    }

    function single(value, parent, depth) {
      if (depth > MAX_INLINE_DEPTH) return unavailable();
      if (Array.isArray(value)) {
        if (!value.length) return unavailable();
        if (value.length === 1) return single(value[0], parent, depth + 1);
        return inline({ component: "Column", children: value }, depth + 1);
      }
      if (isRecord(value)) {
        if (value.component || value.type) return inline(value, depth + 1);
        if (Array.isArray(value.children ?? value.explicitList)) {
          return single(value.children ?? value.explicitList, parent, depth + 1);
        }
        if (value.componentId && typeof value.path === "string") {
          return inline({ component: "Column", children: value }, depth + 1);
        }
        const keys = Object.keys(value);
        const [name] = keys;
        if (keys.length === 1 && standardUI.components.has(name) && isRecord(value[name])) {
          return inline({ component: name, props: value[name] }, depth + 1);
        }
        if (typeof value.text === "string") return inline({ component: "Text", text: value.text }, depth + 1);
        value = value.id ?? value.componentId ?? value.ref;
      }
      const id = componentId(value);
      if (!id || id === parent || id === "root") return unavailable();
      referenced.add(id);
      return id;
    }

    function visit(node, depth) {
      const slots = standardUI.components.get(node.component)?.slots ?? {};
      for (const [key, kind] of Object.entries(slots)) {
        if (!Object.hasOwn(node, key)) continue;
        const value = node[key];
        if (kind === "single") {
          if (key === "child" && (value == null || value === "") && (node.children || node.label || node.text)) delete node[key];
          else node[key] = single(value, node.id, depth);
        } else if (isRecord(value) && value.componentId && typeof value.path === "string") {
          node[key] = { componentId: single(value.componentId, node.id, depth), path: value.path };
        } else {
          const list = value?.explicitList ?? value;
          node[key] = (Array.isArray(list) ? list : [list]).map((item) => single(item, node.id, depth));
        }
      }
      // Tabs is the standard catalog's nested ComponentId reference.
      if (node.component === "Tabs" && Array.isArray(node.tabs)) {
        node.tabs = node.tabs.map((tab, index) => {
          const title = tabBinding(tab?.title ?? tab?.label);
          const child = tabBinding(tab?.child ?? tab?.children ?? tab?.content ?? tab?.componentId);
          return {
            title: typeof title === "string" || isBinding(title) ? title : `Tab ${index + 1}`,
            child: isBinding(child) ? child : single(child, node.id, depth),
          };
        });
      }
    }

    for (const node of nodes) {
      if (isRecord(node)) visit(node, 0);
    }
    for (const node of extra) nodes.push(node);
  }

  // Later chunks may still supply a panel. A completed reply must not leave
  // a missing panel showing CopilotKit's loading placeholder forever.
  if (!streaming) {
    for (const id of referenced) {
      if (!used.has(id)) batches[0].push({ id, component: "Caption", text: "This section is unavailable." });
    }
  }
}
