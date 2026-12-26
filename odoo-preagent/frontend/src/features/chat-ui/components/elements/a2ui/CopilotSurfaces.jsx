import { useLayoutEffect, useMemo, useState } from "react";
import { useAui } from "@assistant-ui/react";
import "@copilotkit/react-core/v2/styles.css";
import { CopilotKitProvider } from "@copilotkit/react-core/v2";
import {
  GenerativeUISurface,
  standardUI,
  useGenerativeUIFunction,
  useGenerativeUIRuntime,
} from "@copilotkit/react-core/v2/generative-ui";
import { chatUI, ingestReplySurface, surfaceContent } from "./copilotMessages";
import { mixedUI } from "./mixedUI";
import { appendReply, replyText } from "./surfaceActions";

const theme = {
  "--a2ui-font-family": "var(--font-sans)",
  "--a2ui-color-accent": "var(--color-accent)",
  "--a2ui-color-on-accent": "#0f172a",
  "--a2ui-color-panel": "var(--color-card)",
  "--a2ui-color-surface": "var(--color-card)",
  "--a2ui-color-surface-secondary": "var(--color-muted)",
  "--a2ui-color-border-default": "var(--color-border)",
  "--a2ui-color-text-primary": "#0f172a",
  "--a2ui-color-text-default": "#0f172a",
  "--a2ui-color-text-secondary": "#1e293b",
  "--a2ui-color-text-tertiary": "#1e293b",
  "--a2ui-color-text-prose": "#0f172a",
  "--a2ui-chart-1": "#0369a1",
  "--a2ui-chart-2": "#047857",
  "--a2ui-chart-3": "#b45309",
  dark: {
    "--a2ui-color-text-default": "#34d399",
    "--a2ui-color-text-prose": "#6ee7b7",
    "--a2ui-color-text-primary": "#34d399",
    "--a2ui-color-text-emphasis": "#fbbf24",
    "--a2ui-color-text-secondary": "#38bdf8",
    "--a2ui-color-text-tertiary": "#22d3ee",
    "--a2ui-chart-1": "#38bdf8",
    "--a2ui-chart-2": "#34d399",
    "--a2ui-chart-3": "#fbbf24",
  },
};

const display = { ui: standardUI, theme };
const interactive = { ui: chatUI, theme };
const mixed = { ui: mixedUI, theme };

function ThreadActions({ ui }) {
  const aui = useAui();
  useGenerativeUIFunction(ui, "reply", (args) => appendReply(aui, replyText(args)));
  return null;
}

export default function CopilotSurface({ messages, streaming, fallback }) {
  const content = useMemo(() => surfaceContent(messages, mixedUI, streaming ? "streaming" : "ready"), [messages, streaming]);
  const config = content.catalogId === mixedUI.id ? mixed : content.catalogId === chatUI.id ? interactive : display;
  // Isolate cards even when the agent reuses a surface id across turns.
  return (
    <CopilotKitProvider
      runtimeUrl="/copilotkit"
      generativeUI={config}
      enableInspector={false}
    >
      {config !== display && <ThreadActions ui={config.ui} />}
      <ReplySurface content={content} fallback={fallback} />
    </CopilotKitProvider>
  );
}

function ReplySurface({ content, fallback }) {
  const { manager } = useGenerativeUIRuntime();
  const [invalid, setInvalid] = useState(false);

  useLayoutEffect(() => {
    setInvalid(!ingestReplySurface(manager, content));
  }, [manager, content]);

  if (invalid) return fallback;
  return <GenerativeUISurface id={content.target} autoScroll={false} className="min-w-0 max-w-full overflow-x-auto" />;
}
