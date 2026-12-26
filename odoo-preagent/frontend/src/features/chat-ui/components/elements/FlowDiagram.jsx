import React, { memo, useMemo } from "react";
import {
  ArrowRight,
  ArrowDown,
  GitBranch,
  Target,
  Flag,
  Share2,
} from "lucide-react";
import { cn } from "../../lib/utils";

// Clean and extract label text and subtitle (e.g. handles <br/>, quotes, etc.)
function cleanLabel(raw = "") {
  let text = raw.trim();
  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith("'") && text.endsWith("'"))
  ) {
    text = text.slice(1, -1).trim();
  }

  const parts = text
    .split(/<br\s*\/?>|\n/i)
    .map((s) => s.trim())
    .filter(Boolean);
  const title = parts[0] || text;
  const subtitle = parts.slice(1).join(" · ");

  return { title, subtitle };
}

function extractNodeMeta(title = "", idx = 0) {
  const match = String(title).match(/^(SG-\d+|P\d+|Step\s*\d+|Phase\s*\d+|PCO\s*Call|Regroup)\b/i);
  const badge = match ? match[1].toUpperCase() : String(idx + 1).padStart(2, "0");

  let tone = "cyan";
  const lower = String(title).toLowerCase();
  if (/\b(p1|critical|drowning|fire|accident|sabotage|urgent|high)\b/.test(lower)) {
    tone = "rose";
  } else if (/\b(p2|p3|hospital|jeep|mc|time|hrs|regroup)\b/.test(lower)) {
    tone = "amber";
  } else if (/\b(complete|done|success|target|base|arrive)\b/.test(lower)) {
    tone = "emerald";
  }

  return { badge, tone };
}

const NODE_TONE_STYLES = {
  rose: {
    border: "border-rose-500/45 hover:border-rose-500/70",
    pill: "border-rose-500/35 bg-rose-500/15 text-rose-800 dark:text-rose-300",
  },
  amber: {
    border: "border-amber-500/45 hover:border-amber-500/70",
    pill: "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300",
  },
  emerald: {
    border: "border-emerald-500/45 hover:border-emerald-500/70",
    pill: "border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
  },
  cyan: {
    border: "border-cyan-500/40 hover:border-cyan-500/65",
    pill: "border-cyan-500/35 bg-cyan-500/15 text-cyan-800 dark:text-cyan-300",
  },
};

function parseGraph(code = "") {
  const clean = code.trim();
  if (!clean) return { nodes: {}, edges: [], type: "empty" };

  const lines = clean.split("\n");
  const nodes = {};
  const edges = [];
  let direction = "TD";

  const firstLine = lines[0]?.trim() || "";
  if (/graph\s+(LR|RL)/i.test(firstLine) || /direction\s+LR/i.test(clean)) {
    direction = "LR";
  }

  const registerNode = (id, rawLabel = "") => {
    if (!id) return;
    const cleanId = id.trim();
    if (!nodes[cleanId]) {
      const { title, subtitle } = cleanLabel(rawLabel || cleanId);
      nodes[cleanId] = { id: cleanId, title, subtitle };
    } else if (rawLabel && nodes[cleanId].title === cleanId) {
      const { title, subtitle } = cleanLabel(rawLabel);
      nodes[cleanId].title = title;
      nodes[cleanId].subtitle = subtitle;
    }
  };

  const edgeRegex =
    /([a-zA-Z0-9_-]+)(?:\[\s*([\s\S]*?)\s*\]|\(\s*([\s\S]*?)\s*\)|\{\s*([\s\S]*?)\s*\})?\s*(?:-->|---|-.->|==>|->>)\s*(?:\|([^|]*)\|)?\s*([a-zA-Z0-9_-]+)(?:\[\s*([\s\S]*?)\s*\]|\(\s*([\s\S]*?)\s*\)|\{\s*([\s\S]*?)\s*\})?/;

  lines.forEach((line) => {
    const l = line.trim();
    if (!l || /^(graph|flowchart|subgraph|end|style|classDef)\b/i.test(l)) return;

    const match = l.match(edgeRegex);
    if (match) {
      const fromId = match[1];
      const fromLabel = match[2] || match[3] || match[4] || "";
      const edgeLabel = match[5] || "";
      const toId = match[6];
      const toLabel = match[7] || match[8] || match[9] || "";

      registerNode(fromId, fromLabel);
      registerNode(toId, toLabel);

      edges.push({
        from: fromId.trim(),
        to: toId.trim(),
        label: edgeLabel.trim(),
      });
    } else {
      const nodeMatch = l.match(
        /([a-zA-Z0-9_-]+)(?:\[\s*([\s\S]*?)\s*\]|\(\s*([\s\S]*?)\s*\)|\{\s*([\s\S]*?)\s*\})/
      );
      if (nodeMatch) {
        const id = nodeMatch[1];
        const label = nodeMatch[2] || nodeMatch[3] || nodeMatch[4] || "";
        registerNode(id, label);
      }
    }
  });

  const nodeIds = Object.keys(nodes);
  if (!nodeIds.length) return { nodes: {}, edges: [], type: "empty" };

  const incoming = {};
  const outgoing = {};
  nodeIds.forEach((id) => {
    incoming[id] = 0;
    outgoing[id] = 0;
  });
  edges.forEach((e) => {
    if (outgoing[e.from] !== undefined) outgoing[e.from]++;
    if (incoming[e.to] !== undefined) incoming[e.to]++;
  });

  const isLinear =
    edges.length > 0 &&
    edges.every((e) => outgoing[e.from] <= 1 && incoming[e.to] <= 1) &&
    nodeIds.filter((id) => incoming[id] === 0).length <= 1;

  const roots = nodeIds.filter((id) => incoming[id] === 0);
  const terminals = nodeIds.filter((id) => outgoing[id] === 0);

  return {
    nodes,
    edges,
    nodeIds,
    roots,
    terminals,
    isLinear,
    direction,
  };
}

export const FlowDiagram = memo(function FlowDiagram({
  code = "",
  title: _title,
  nodes: nodesProp,
  edges: edgesProp,
  type: typeProp,
  className,
}) {
  const graph = useMemo(() => {
    if (Array.isArray(nodesProp) && nodesProp.length > 0) {
      const nodes = {};
      const nodeIds = [];
      nodesProp.forEach((n, idx) => {
        const id = String(n.id || `node_${idx}`);
        nodes[id] = {
          id,
          title: n.title || id,
          subtitle: n.subtitle || n.description || n.desc || "",
        };
        nodeIds.push(id);
      });

      const edges = (edgesProp || []).map((e) => ({
        from: String(e.from),
        to: String(e.to),
        label: e.label || "",
      }));

      const incoming = {};
      const outgoing = {};
      nodeIds.forEach((id) => {
        incoming[id] = 0;
        outgoing[id] = 0;
      });
      edges.forEach((e) => {
        if (outgoing[e.from] !== undefined) outgoing[e.from]++;
        if (incoming[e.to] !== undefined) incoming[e.to]++;
      });

      const roots = nodeIds.filter((id) => incoming[id] === 0);
      const terminals = nodeIds.filter((id) => outgoing[id] === 0);
      const isLinear =
        typeProp === "linear" ||
        (edges.length === nodeIds.length - 1 && roots.length === 1 && terminals.length === 1);

      return {
        nodes,
        edges,
        nodeIds,
        roots,
        terminals,
        isLinear,
        direction: "TD",
      };
    }
    return parseGraph(code);
  }, [code, nodesProp, edgesProp, typeProp]);

  if (!graph.nodeIds || !graph.nodeIds.length) {
    if (!code) return null;
    return (
      <div className="my-3 rounded-xl border border-sky-border bg-muted/40 p-4 font-mono text-xs text-slate-800 dark:text-amber-300">
        <pre className="overflow-x-auto whitespace-pre-wrap">{code}</pre>
      </div>
    );
  }

  const { nodes, edges, roots, terminals, isLinear } = graph;

  // 1. Linear pipeline layout
  if (isLinear) {
    const ordered = [];
    let current = roots[0] || graph.nodeIds[0];
    const visited = new Set();

    while (current && !visited.has(current)) {
      visited.add(current);
      ordered.push(nodes[current]);
      const nextEdge = edges.find((e) => e.from === current);
      current = nextEdge ? nextEdge.to : null;
    }

    return (
      <div
        className={cn(
          "flow-diagram-container my-3 w-full rounded-xl border border-sky-border bg-card p-3.5 sm:p-4 shadow-xs select-text",
          className
        )}
      >
        <div className="flex items-center gap-1.5 mb-3 pb-2 border-b border-sky-border/60 text-xs font-semibold text-cyan-700 dark:text-cyan-400 select-none">
          <GitBranch className="w-3.5 h-3.5 shrink-0" />
          <span className="tracking-wide uppercase font-mono text-[10px]">
            {_title || "Operational Sequence"}
          </span>
        </div>

        <div className="flex flex-col md:flex-row md:flex-wrap items-center justify-center gap-2">
          {ordered.map((node, idx) => (
            <React.Fragment key={node.id}>
              <div className="group relative flex flex-col items-center justify-center min-w-[130px] max-w-xs rounded-lg border border-sky-border bg-muted/40 py-2.5 px-3 shadow-2xs hover:border-cyan-500/50 text-center">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-cyan-300">
                  <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span>{node.title}</span>
                </span>
                {node.subtitle && (
                  <span className="text-[11px] text-slate-700 dark:text-emerald-300/90 mt-0.5 leading-snug">
                    {node.subtitle}
                  </span>
                )}
              </div>

              {idx < ordered.length - 1 && (
                <div className="flex items-center justify-center text-cyan-700 dark:text-cyan-400 my-0.5 md:my-0 select-none">
                  <ArrowRight className="hidden md:block w-3.5 h-3.5 shrink-0" />
                  <ArrowDown className="block md:hidden w-3.5 h-3.5 shrink-0" />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>
    );
  }

  // 2. Connected Tactical / Hub-and-Spoke Strategy Board (fixes disconnected box grids)
  const rootNode = roots.length > 0 ? nodes[roots[0]] : null;
  const terminalNode =
    terminals.length === 1 && (!rootNode || terminals[0] !== rootNode.id)
      ? nodes[terminals[0]]
      : null;

  const middleNodeIds = graph.nodeIds.filter(
    (id) => (!rootNode || id !== rootNode.id) && (!terminalNode || id !== terminalNode.id)
  );

  // Build quick edge lookup so each card displays its incoming/outgoing connection links cleanly
  const edgeTargetsByFrom = {};
  const edgeLabelByPair = {};
  edges.forEach((e) => {
    if (!edgeTargetsByFrom[e.from]) edgeTargetsByFrom[e.from] = [];
    edgeTargetsByFrom[e.from].push(e.to);
    if (e.label) {
      edgeLabelByPair[`${e.from}->${e.to}`] = e.label;
    }
  });

  return (
    <div
      className={cn(
        "flow-diagram-container my-3 w-full rounded-xl border border-sky-border bg-card p-3.5 sm:p-4 shadow-xs select-text",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2 border-b border-sky-border/60 select-none">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-400">
          <Share2 className="w-3.5 h-3.5 shrink-0" />
          <span className="tracking-wide uppercase font-mono text-[10px]">
            {_title || "Tactical Execution Map"}
          </span>
        </div>
        <span className="rounded-full border border-sky-border bg-muted/40 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-400">
          {middleNodeIds.length} Parallel / Sequential Tracks
        </span>
      </div>

      <div className="flex flex-col items-center w-full max-w-2xl mx-auto">
        {/* Top / Origin Briefing Node */}
        {rootNode && (
          <>
            <div className="w-full max-w-md rounded-xl border border-cyan-500/45 bg-muted/40 py-2.5 px-4 text-center shadow-2xs">
              <div className="inline-flex items-center justify-center gap-1.5 text-xs md:text-sm font-bold text-slate-900 dark:text-cyan-300">
                <Target size={14} className="text-cyan-700 dark:text-cyan-400 shrink-0" />
                <span>{rootNode.title}</span>
              </div>
              {rootNode.subtitle && (
                <p className="text-[11px] font-medium text-slate-700 dark:text-amber-300 mt-1">
                  {rootNode.subtitle}
                </p>
              )}
            </div>

            {/* Connector Rail branching downward */}
            <div className="flex flex-col items-center w-full select-none">
              <div className="h-3 w-px bg-cyan-500/60" />
              {middleNodeIds.length > 1 && (
                <div className="hidden sm:block w-1/2 h-px bg-cyan-500/40" />
              )}
              <ArrowDown className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400 -mt-0.5 mb-1" />
            </div>
          </>
        )}

        {/* Branching Action Tracks */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
          {middleNodeIds.map((id, idx) => {
            const node = nodes[id];
            const { badge, tone } = extractNodeMeta(node.title, idx);
            const toneStyle = NODE_TONE_STYLES[tone] || NODE_TONE_STYLES.cyan;
            const nextTargets = (edgeTargetsByFrom[id] || [])
              .filter((tId) => nodes[tId])
              .slice(0, 2);

            return (
              <div
                key={id}
                className={cn(
                  "flex flex-col justify-between rounded-lg border bg-muted/40 p-3 shadow-2xs transition-colors",
                  toneStyle.border
                )}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={cn(
                          "inline-flex h-5 shrink-0 items-center justify-center rounded-md border px-1.5 font-mono text-[10px] font-bold",
                          toneStyle.pill
                        )}
                      >
                        {badge}
                      </span>
                      <h5 className="text-xs font-bold text-slate-900 dark:text-emerald-300 leading-snug">
                        {node.title}
                      </h5>
                    </div>
                  </div>
                  {node.subtitle && (
                    <p className="text-[11px] text-slate-700 dark:text-cyan-200/90 mt-1.5 leading-relaxed">
                      {node.subtitle}
                    </p>
                  )}
                </div>

                {nextTargets.length > 0 && (
                  <div className="mt-2 pt-1.5 border-t border-sky-border/50 flex flex-wrap items-center gap-1 text-[10px] text-slate-700 dark:text-amber-400">
                    <ArrowRight size={10} className="shrink-0" />
                    {nextTargets.map((tId) => {
                      const lbl = edgeLabelByPair[`${id}->${tId}`];
                      return (
                        <span key={tId} className="truncate font-medium">
                          {lbl ? `${lbl}: ` : ""}
                          {nodes[tId].title}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Convergence Rail -> Regrouping / Base Camp Terminal */}
        {terminalNode && (
          <>
            <div className="flex flex-col items-center w-full select-none mt-1">
              {middleNodeIds.length > 1 && (
                <div className="hidden sm:block w-1/2 h-px bg-emerald-500/40" />
              )}
              <div className="h-3 w-px bg-emerald-500/60" />
              <ArrowDown className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 -mt-0.5 mb-1" />
            </div>

            <div className="w-full max-w-md rounded-xl border border-emerald-500/45 bg-emerald-500/10 py-2.5 px-4 text-center shadow-2xs">
              <div className="inline-flex items-center justify-center gap-1.5 text-xs md:text-sm font-bold text-slate-900 dark:text-emerald-300">
                <Flag size={14} className="text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>{terminalNode.title}</span>
              </div>
              {terminalNode.subtitle && (
                <p className="text-[11px] font-medium text-slate-800 dark:text-emerald-400 mt-1">
                  {terminalNode.subtitle}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
});

export default FlowDiagram;
