import { Component, lazy, memo, Suspense, useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useAui, useAuiState } from "@assistant-ui/react";
import { MessageProcessor } from "@a2ui/web_core";
import { basicCatalog, injectBasicCatalogStyles } from "@a2ui/web_core/catalogs/basic/v1";
import { A2uiSurface, MarkdownComponentContext } from "@a2ui/react";
import { LayoutGrid, Sparkles } from "lucide-react";
import { groupA2uiMessages } from "./a2uiMessages";
import { appendReply, replyText } from "./surfaceActions";
import { erpCatalog } from "./erpCatalog";
import { cn } from "../../../lib/utils";

const CopilotSurface = lazy(() => import("./CopilotSurfaces"));

function ViewUnavailable() {
  return <p role="status" className="text-sm text-slate-900 dark:text-amber-400">This interactive view couldn’t be displayed.</p>;
}

function PreparingView() {
  return <span role="status" className="text-xs text-slate-900 dark:text-cyan-400">Preparing interactive view…</span>;
}

// A malformed model response or a failed lazy import must not hide the thread.
class SurfaceBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromProps({ messages }, state) {
    return messages === state.messages ? null : { messages, failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

let _basicStylesInjected = false;
function ensureBasicA2uiStyles() {
  if (_basicStylesInjected || typeof document === "undefined") return;
  try {
    injectBasicCatalogStyles();
    _basicStylesInjected = true;
  } catch {
    // Non-DOM test environment safeguard
  }
}

function A2uiTextMarkdown({ markdown }) {
  return (
    <div className="chat-markdown text-xs leading-relaxed">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown || ""}</ReactMarkdown>
    </div>
  );
}

function ErpSurface({ messages, fallback }) {
  const aui = useAui();

  useEffect(() => {
    ensureBasicA2uiStyles();
  }, []);

  const [processor] = useState(
    () =>
      new MessageProcessor([basicCatalog, erpCatalog], (action) => {
        const text = replyText({ context: action?.context || {} }) || action?.name;
        appendReply(aui, text);
      })
  );

  const [surfaces, setSurfaces] = useState([]);
  const [renderError, setRenderError] = useState(false);

  useEffect(() => {
    const sync = () => {
      setSurfaces(Array.from(processor.model.surfacesMap.values()));
    };

    const createdSub = processor.onSurfaceCreated(sync);
    const deletedSub = processor.onSurfaceDeleted(sync);

    if (messages.length > 0) {
      try {
        processor.processMessages(messages);
        setRenderError(false);
      } catch {
        // Keep the last valid surface while partial tokens stream.
        setRenderError(true);
      }
      sync();
    }

    return () => {
      createdSub.unsubscribe();
      deletedSub.unsubscribe();
    };
  }, [processor, messages]);

  const populatedSurfaces = useMemo(
    () => surfaces.filter((s) => (s?.componentsModel?.size ?? 0) > 0),
    [surfaces]
  );

  if (renderError && !populatedSurfaces.length) {
    return fallback;
  }
  return populatedSurfaces.map((surface) => <A2uiSurface key={surface.id} surface={surface} />);
}

export const A2uiSurfaceCard = memo(function A2uiSurfaceCard({
  payload,
  code = "",
  title = "",
  className,
}) {
  const rawInput = payload !== undefined ? payload : code;
  const running = useAuiState((s) => s.message.status?.type === "running");
  const groups = useMemo(() => groupA2uiMessages(rawInput, running), [rawInput, running]);
  const fallback = running ? <PreparingView /> : <ViewUnavailable />;

  if (!groups.length) {
    if (running && typeof rawInput === "string" && rawInput.trim()) {
      return (
        <div className="my-2.5 flex items-center gap-2 rounded-xl border border-sky-border bg-muted/40 px-3.5 py-2.5 text-xs text-cyan-700 dark:text-cyan-400">
          <Sparkles size={13} className="animate-pulse shrink-0" />
          <span>Preparing interactive view…</span>
        </div>
      );
    }
    return rawInput && !running ? <ViewUnavailable /> : null;
  }

  return (
    <MarkdownComponentContext.Provider value={A2uiTextMarkdown}>
      <div
        className={cn(
          "a2ui-erp-host my-3 w-full min-w-0 rounded-xl border border-sky-border bg-card p-3 sm:p-4 shadow-2xs select-text",
          className
        )}
      >
        {typeof title === "string" && title && (
          <div className="flex items-center gap-1.5 mb-2.5 pb-2 border-b border-sky-border/60 text-[11px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400 select-none min-w-0">
            <LayoutGrid size={12} className="shrink-0" />
            <span className="truncate">{title}</span>
          </div>
        )}

        <div className="min-w-0 space-y-3">
          {groups.map(({ id, standard, messages }) => (
            <SurfaceBoundary key={id} messages={messages} fallback={fallback}>
              {standard ? (
                <Suspense fallback={<PreparingView />}>
                  <CopilotSurface messages={messages} streaming={running} fallback={fallback} />
                </Suspense>
              ) : <ErpSurface messages={messages} fallback={fallback} />}
            </SurfaceBoundary>
          ))}
        </div>
      </div>
    </MarkdownComponentContext.Provider>
  );
});

export default A2uiSurfaceCard;
