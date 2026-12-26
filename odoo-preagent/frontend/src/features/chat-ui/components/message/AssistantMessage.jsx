import React, { useEffect, useRef, useState } from "react";
import {
  MessagePrimitive,
  ActionBarPrimitive,
  BranchPickerPrimitive,
  ErrorPrimitive,
  AuiIf,
  useAui,
  useAuiState,
  groupPartByType,
} from "@assistant-ui/react";
import {
  Sparkles,
  Copy,
  Check,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Download,
  AlertCircle,
} from "lucide-react";
import { MarkdownRenderer } from "../ui/MarkdownRenderer";
import { ChatFeedbackActions } from "./ChatFeedbackActions";
import { StreamdownRenderer } from "../ui/StreamdownRenderer";
import {
  ImageGallery,
  ImageGeneration,
  LinkCard,
  StepFlow,
  FlowDiagram,
  MermaidDiagram,
  CalloutBlockquote,
  PdfDownloadCard,
  A2uiSurfaceCard,
} from "../elements";
import {  renderVectorDiagram, getLinkCardArgs,  getA2uiSurfaceArgs } from "../../toolkit";
import CubeTool from "../elements/CubeTool";
import { CUBE_TOOL } from "../../lib/cubeCommand";
import { AgentStepGroup, AgentStepItem, AgentStreamingIndicator } from "../reasoning/AgentStepTimeline";
import { cn, copyToClipboard } from "../../lib/utils";
import { downloadReplyText, getPlainReplyText } from "../../lib/plainReplyText";

function DynamicFollowUpSuggestions() {
  const aui = useAui();
  const isThreadRunning = useAuiState((s) => Boolean(s.thread?.isRunning));
  const rawSuggestions = useAuiState((s) => s.message?.metadata?.custom?.suggestions);

  const items = Array.isArray(rawSuggestions)
    ? rawSuggestions
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter(Boolean)
        .slice(0, 3)
    : [];

  if (items.length === 0) return null;

  const handleFollowUpClick = (promptText) => {
    if (!promptText || isThreadRunning) return;
    try {
      if (aui?.thread?.append) {
        aui.thread.append({
          content: [{ type: "text", text: promptText }],
          runConfig: aui.composer?.getState?.()?.runConfig,
        });
        return;
      }
      aui?.composer?.setText?.(promptText);
      aui?.composer?.send?.();
    } catch {
      // safe fallback
    }
  };

  return (
    <div className="pt-2 animate-in fade-in duration-200">
      <div className="flex items-center gap-1.5 mb-2 text-[11px] font-semibold tracking-wide text-muted-foreground">
        <Sparkles size={12} className="text-emerald-400 shrink-0" />
        <span>Suggested Follow-ups</span>
      </div>
      <div className="flex flex-wrap gap-1.5 sm:gap-2">
        {items.map((promptText, idx) => (
          <button
            key={`${idx}-${promptText}`}
            type="button"
            disabled={isThreadRunning}
            onClick={() => handleFollowUpClick(promptText)}
            title={promptText}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-muted/40 border border-sky-border text-foreground hover:bg-emerald-500/10 hover:border-emerald-500/40 hover:text-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xs active:scale-[0.98] text-left group max-w-full min-w-0"
          >
            <Sparkles size={11} className="text-emerald-400 shrink-0 group-hover:rotate-12 transition-transform" />
            <span className="truncate min-w-0 max-w-full sm:max-w-md">{promptText}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function AssistantMessage({ className }) {
  const replyRef = useRef(null);
  const steering = useAuiState((state) => state.message.metadata?.custom?.steering);
  const messageId = useAuiState((state) => state.message.id);
  const hasText = useAuiState((state) => state.message.parts.some((part) => part.type === "text" && part.text.trim()));
  const cubeOnly = useAuiState((state) => state.message.parts.length === 1 && state.message.parts[0].toolName === CUBE_TOOL);
  const [copied, setCopied] = useState(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 3000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copyReply = async () => {
    const text = getPlainReplyText(replyRef.current);
    if (text && await copyToClipboard(text)) setCopied({ messageId });
  };

  const downloadReply = () => {
    const text = getPlainReplyText(replyRef.current);
    if (text) downloadReplyText(text);
  };

  return (
    <MessagePrimitive.Root
      className={cn(
        "group relative flex items-start sm:gap-3 my-4 w-full max-w-full min-w-0 text-foreground",
        cubeOnly && "mb-0",
        className
      )}
    >
      {/* Assistant Bot Avatar (Desktop rail; inline in speaker tag on phones to use full width) */}
      <div className="hidden sm:flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-muted/40 border border-sky-border shadow-2xs mt-0.5 overflow-hidden p-1">
        <picture>
          <source srcSet="/logo.webp" type="image/webp" />
          <img src="/logo.png" alt="TinyERP Copilot" className="h-6 w-6 object-contain" />
        </picture>
      </div>

      {/* Main Column */}
      <div className="flex-1 min-w-0 w-full">
        {steering?.map(({ version, text, delivered }) => (
          <div key={version} className="mb-3 ml-auto w-fit max-w-[90%] rounded-xl border border-sky-border bg-card px-3 py-2">
            <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-400" role="status">
              {delivered ? "Sent to TinyERP Copilot" : "Correction received"}
            </div>
            <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-slate-900 dark:text-cyan-300">{text}</p>
          </div>
        ))}
        {/* Assistant identity */}
        <div className="flex items-center gap-2 mb-2 text-xs text-muted-foreground select-none min-w-0">
          <div className="flex sm:hidden h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-muted/40 border border-sky-border shadow-2xs overflow-hidden p-0.5">
            <picture>
              <source srcSet="/logo.webp" type="image/webp" />
              <img src="/logo.png" alt="TinyERP Copilot" className="h-4 w-4 object-contain" />
            </picture>
          </div>
          <span className="font-semibold text-foreground tracking-tight">
            TinyERP Copilot
          </span>
        </div>

        {/* Text Content (Official MessagePrimitive.Parts + Quote-Selectable Area) */}
        <div
          className="assistant-content-area min-w-0 w-full max-w-full overflow-x-hidden select-text text-sm leading-relaxed break-words [word-break:break-word] [overflow-wrap:anywhere]"
          data-aui-quote-selectable="true"
          ref={replyRef}
        >
          <MessagePrimitive.GroupedParts
            groupBy={groupPartByType({
              reasoning: ["group-thought"],
              "tool-call:__agent_step__": ["group-thought"],
            })}
            indicator="empty"
          >
            {({ part, children }) => {
              if (part.type === "group-thought") {
                return <AgentStepGroup part={part}>{children}</AgentStepGroup>;
              }
              if (part.type === "indicator") {
                return <AgentStreamingIndicator />;
              }
              if (part.type === "reasoning") {
                return (
                  <div className="px-3.5 py-2 text-xs text-slate-800 dark:text-amber-300/90 leading-relaxed">
                    <MarkdownRenderer content={part.text || ""} className="text-gray-900 dark:text-foreground" />
                  </div>
                );
              }
              if (part.type === "text") {
                return <StreamdownRenderer className="text-gray-900 dark:text-foreground" />;
              }
              if (part.type === "image") {
                return (
                  <ImageGallery
                    images={[{ src: part.image, alt: part.filename || "Uploaded Image" }]}
                  />
                );
              }
              if (part.type === "tool-call") {
                if (part.toolName === CUBE_TOOL) {
                  return <CubeTool toolCallId={part.toolCallId} args={part.args} result={part.result} />;
                }
                if (part.toolName === "__agent_step__") {
                  return <AgentStepItem part={part} />;
                }
                if (part.toolName === "render_svg") return renderVectorDiagram(part);
                if (part.toolName === "show_image_results") {
                  const images = part.result?.images || part.args?.images || [];
                  return <ImageGallery images={images} rows={part.result?.rows ?? part.args?.rows} />;
                }
                if (part.toolName === "generate_image") {
                  return (
                    <ImageGeneration
                      prompt={part.args?.prompt ?? ""}
                      generating={part.status?.type === "running"}
                    />
                  );
                }
                if (part.toolName === "render_step_flow") {
                  return (
                    <StepFlow
                      title={part.args?.title}
                      steps={part.args?.steps || []}
                    />
                  );
                }
                if (part.toolName === "render_flow_diagram") {
                  if (part.args?.code) {
                    return (
                      <MermaidDiagram
                        title={part.args?.title}
                        code={part.args.code}
                      />
                    );
                  }
                  return (
                    <FlowDiagram
                      title={part.args?.title}
                      nodes={part.args?.nodes || []}
                      edges={part.args?.edges || []}
                      type={part.args?.type || "linear"}
                      rootLabel={part.args?.rootLabel}
                      code={part.args?.code || ""}
                    />
                  );
                }
                if (part.toolName === "render_callout") {
                  return (
                    <CalloutBlockquote
                      type={part.args?.type || "tip"}
                      title={part.args?.title}
                    >
                      {part.args?.content || ""}
                    </CalloutBlockquote>
                  );
                }
                if (part.toolName === "render_pdf_download") {
                  return (
                    <PdfDownloadCard
                      runId={part.args?.runId}
                      title={part.args?.title}
                      filename={part.args?.filename}
                      pages={part.args?.pages}
                      sizeKb={part.args?.sizeKb}
                      wordCount={part.args?.wordCount}
                      downloadPath={part.args?.downloadPath}
                      status={part.args?.status}
                      stage={part.args?.stage}
                      progress={part.args?.progress}
                    />
                  );
                }
                if (part.toolName === "search_pipit_knowledge") {
                  return null;
                }
                if (part.toolName === "render_link_card") {
                  const data = getLinkCardArgs(part.args, part.result);
                  return (
                    <LinkCard
                      title={data.title}
                      line={data.line}
                      image_url={data.image_url}
                      url={data.url}
                      button_text={data.button_text}
                    />
                  );
                }
                if (part.toolName === "render_a2ui_surface") {
                  const data = getA2uiSurfaceArgs(part.args, part.result);
                  return <A2uiSurfaceCard title={data.title} payload={data.payload} />;
                }
              }
              return null;
            }}
          </MessagePrimitive.GroupedParts>
        </div>

        {/* Accessible Error Display with Automatic Error Text & Inline Retry */}
        <MessagePrimitive.Error>
          <ErrorPrimitive.Root
            role="alert"
            className="mt-2.5 flex items-center gap-3 rounded-xl border border-sky-border bg-muted/40 p-3 text-sm"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
            <ErrorPrimitive.Message className="min-w-0 flex-1 break-words leading-relaxed text-slate-900 dark:text-amber-300" />
            <ActionBarPrimitive.Reload
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-border bg-card px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-muted/60 dark:text-cyan-400"
              title="Retry response"
            >
              <RotateCcw size={12} />
              <span>Retry</span>
            </ActionBarPrimitive.Reload>
          </ErrorPrimitive.Root>
        </MessagePrimitive.Error>

        {/* Official Assistant-UI Action Bar & Branch Picker: fixed min-height reserves space so hover never shifts layout */}
        {!cubeOnly && <div className="flex min-h-9 flex-wrap items-center gap-1.5 pt-2 text-xs text-muted-foreground">
          <AuiIf condition={(s) => s.message.status?.type !== "running"}>
            {/* Branch Picker (hidden when only 1 branch) */}
            <BranchPickerPrimitive.Root
              hideWhenSingleBranch
              className="inline-flex items-center gap-1 rounded-lg bg-muted/40 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground border border-sky-border/40"
            >
              <BranchPickerPrimitive.Previous className="rounded p-0.5 hover:bg-muted/80 hover:text-foreground disabled:opacity-30 transition-colors cursor-pointer">
                <ChevronLeft size={12} />
              </BranchPickerPrimitive.Previous>
              <span className="font-mono text-[10px] px-1 select-none">
                <BranchPickerPrimitive.Number /> / <BranchPickerPrimitive.Count />
              </span>
              <BranchPickerPrimitive.Next className="rounded p-0.5 hover:bg-muted/80 hover:text-foreground disabled:opacity-30 transition-colors cursor-pointer">
                <ChevronRight size={12} />
              </BranchPickerPrimitive.Next>
            </BranchPickerPrimitive.Root>

            {/* Official Action Bar (hidden during generation, autohide on prior messages without shifting layout) */}
            <ActionBarPrimitive.Root
              hideWhenRunning
              autohide="not-last"
              className="flex items-center gap-0.5 animate-in fade-in duration-150"
            >
              <button
                type="button"
                onClick={copyReply}
                disabled={!hasText}
                className="rounded-lg p-1.5 hover:bg-muted/60 hover:text-foreground transition-colors cursor-pointer"
                title="Copy response as text"
                aria-label={copied?.messageId === messageId ? "Copied" : "Copy response as text"}
              >
                {copied?.messageId === messageId ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
              </button>

              {/* Official Reload Action */}
              <ActionBarPrimitive.Reload
                className="rounded-lg p-1.5 hover:bg-muted/60 hover:text-foreground transition-colors cursor-pointer"
                title="Regenerate response"
              >
                <RotateCcw size={14} />
              </ActionBarPrimitive.Reload>

              {/* Official Text-to-Speech: Speak / StopSpeaking */}
              <AuiIf condition={(s) => s.message.speech == null}>
                <ActionBarPrimitive.Speak
                  className="rounded-lg p-1.5 hover:bg-muted/60 hover:text-cyan-400 transition-colors cursor-pointer"
                  title="Read aloud"
                >
                  <Volume2 size={14} />
                </ActionBarPrimitive.Speak>
              </AuiIf>
              <AuiIf condition={(s) => s.message.speech != null}>
                <ActionBarPrimitive.StopSpeaking
                  className="rounded-lg p-1.5 bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 transition-colors cursor-pointer animate-pulse"
                  title="Stop speaking"
                >
                  <VolumeX size={14} />
                </ActionBarPrimitive.StopSpeaking>
              </AuiIf>

              <ChatFeedbackActions />

              <ActionBarPrimitive.ExportMarkdown
                onExport={downloadReply}
                className="rounded-lg p-1.5 hover:bg-muted/60 hover:text-amber-400 transition-colors cursor-pointer"
                title="Download response as text"
                aria-label="Download response as text"
              >
                <Download size={14} />
              </ActionBarPrimitive.ExportMarkdown>
            </ActionBarPrimitive.Root>
          </AuiIf>
        </div>}

        {/* Dynamic LLM Follow-up Suggestions (max 3): Rendered below the latest completed response */}
        <AuiIf condition={(s) => s.message.isLast && s.message.status?.type !== "running"}>
          <DynamicFollowUpSuggestions />
        </AuiIf>
      </div>
    </MessagePrimitive.Root>
  );
}

export default AssistantMessage;
