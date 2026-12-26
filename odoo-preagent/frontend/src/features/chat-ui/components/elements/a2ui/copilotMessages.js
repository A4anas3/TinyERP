import { createGenerativeUI, standardUI } from "@copilotkit/react-core/v2/generative-ui";
import { z } from "zod";
import { CHAT_CATALOG_ID, creationFirst, isErpWidget, normalizeErpWidget } from "./a2uiMessages.js";
import { repairChildReferences } from "./childReferences.js";
import { normalizeStandardLayout, standardNode } from "./standardNodes.js";

// Preserve every standard component. Only the destination of a user action
// changes: it must reach the existing authenticated Assistant UI thread.
export const chatUI = createGenerativeUI({
  id: CHAT_CATALOG_ID,
  extends: [standardUI],
  components: {},
  functions: {
    reply: {
      parameters: z.object({
        message: z.string().optional(),
        context: z.record(z.unknown()).optional(),
      }),
      requiresUserActivation: true,
      allowedCallers: "rendererOnly",
    },
  },
});

function prepareNode(node, enableReplies) {
  const copy = standardNode(node);
  if (!copy || typeof copy.component !== "string") return copy;
  const events = chatUI.manifestComponents[copy.component]?.events || {};
  for (const key of Object.keys(events)) {
    const event = copy[key]?.event;
    delete copy[key];
    // Never submit from onVisible, a timer, or a model-supplied function call.
    if (!event || !["onClick", "onSubmit", "onFollowUp", "onAction", "onOverlayClick", "action"].includes(key)) continue;
    const args = { context: event.context || {} };
    if (key !== "onFollowUp") {
      args.message = event.userMessage || args.context.prompt || args.context.message ||
        args.context.label || copy.label || event.name;
    }
    copy[key] = { functionCall: { "@call": "reply", args } };
    enableReplies();
  }
  return copy;
}

// CopilotKit replaces a node's full property set on update. Keep just its
// final definition so an earlier incomplete node cannot reject its siblings.
// Duplicates within the same batch still go through normal validation.
function latestComponents(messages) {
  const lastBatch = new Map();
  let replaced = false;
  for (const message of messages) {
    const nodes = (message.createSurface ?? message.updateComponents)?.components;
    if (!Array.isArray(nodes)) continue;
    for (const node of nodes) {
      if (!node?.id) continue;
      if (lastBatch.has(node.id)) replaced = true;
      lastBatch.set(node.id, message);
    }
  }
  if (!replaced) return messages;
  return messages.flatMap((message) => {
    const key = message.createSurface ? "createSurface" : "updateComponents";
    const nodes = message[key]?.components;
    if (!Array.isArray(nodes) || !nodes.length) return [message];
    const components = nodes.filter((node) => !node?.id || lastBatch.get(node.id) === message);
    if (components.length === nodes.length) return [message];
    if (!components.length && key === "updateComponents") return [];
    const value = { ...message[key], components };
    if (!components.length) delete value.components;
    return [{ ...message, [key]: value }];
  });
}

// A catalog applies to a whole surface, including all later updates.
export function surfaceContent(messages, mixedUI, status = "ready") {
  let hasWidgets = false;
  let hasReplies = false;
  const enableReplies = () => { hasReplies = true; };
  // Inline children must follow the same catalog and user-action rules as
  // top-level nodes, including widgets inside a tab.
  function prepare(node) {
    if (!isErpWidget(node)) return prepareNode(node, enableReplies);
    hasWidgets = true;
    return normalizeErpWidget(node, mixedUI.components.get(node.component || node.type).propKeys);
  }
  const ordered = latestComponents(creationFirst(messages, standardUI.id));
  const id = ordered[0]?.createSurface?.surfaceId;
  const batches = [];
  const operations = ordered.map((message) => {
    const key = ["createSurface", "updateComponents", "updateDataModel", "deleteSurface"]
      .find((name) => message[name]);
    const value = { ...message[key] };
    if ((key === "createSurface" || key === "updateComponents") && Array.isArray(value.components)) {
      value.components = value.components.map(prepare);
      batches.push(value.components);
    }
    return { version: message.version ?? "1.0", [key]: value };
  });
  repairChildReferences(batches, prepare, status === "streaming");
  normalizeStandardLayout(batches, status === "streaming");
  const catalogId = hasWidgets ? mixedUI.id : hasReplies ? chatUI.id : standardUI.id;
  if (operations[0]?.createSurface) operations[0].createSurface.catalogId = catalogId;
  return { surfaceId: id, target: "answer", catalogId, operations, status, rejected: [] };
}

export function ingestReplySurface(manager, content) {
  const id = content.surfaceId;
  if (!id) return false;
  manager.setActiveThread("chat");
  // CopilotKit checks only the last applied operation when deciding whether
  // to reuse a prefix. An unchanged data operation can hide a corrected node.
  const previous = manager.getSurface("chat", id);
  const prefixChanged = previous?.operations.slice(0, -1).some((operation, index) =>
    JSON.stringify(operation) !== JSON.stringify(content.operations[index]));
  const incomplete = previous && (previous.clientRejected.length || !previous.model.componentsModel.get("root"));
  if (prefixChanged || incomplete || manager.getFailedSurface("chat", id)) {
    manager.forgetSurface("chat", id);
  }
  manager.ingest("chat", undefined, content);
  const surface = manager.getSurface("chat", id);
  if (!surface) return !manager.getFailedSurface("chat", id) && Boolean(content.operations.at(-1)?.deleteSurface);
  return !surface.clientRejected.length && Boolean(surface.model.componentsModel.get("root"));
}
