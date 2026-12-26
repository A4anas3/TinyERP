import React, { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CodeBlock } from "./CodeBlock";
import { ImageGallery, StepFlow, CalloutBlockquote, FlowDiagram, MermaidDiagram, A2uiSurfaceCard } from "../elements";
import { MarkdownLink } from "./MarkdownLink";
import { ReplyEmphasis, ReplyTable, ReplyTableCell } from "./ReplyVisuals";
import { preprocessChatMarkdown } from "../../lib/autoFenceMermaid";
import { cn } from "../../lib/utils";

export const MarkdownRenderer = memo(function MarkdownRenderer({
  content = "",
  className,
}) {
  if (!content) return null;

  const processedContent = preprocessChatMarkdown(content);

  return (
    <div className={cn("chat-markdown", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ inline, className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || "");
            const lang = match ? match[1].toLowerCase() : "text";
            const codeString = String(children).replace(/\n$/, "");

            if (!inline && lang === "steps") {
              return <StepFlow code={codeString} />;
            }

            if (!inline && lang === "a2ui") {
              return <A2uiSurfaceCard code={codeString} />;
            }

            if (!inline && (lang === "mermaid" || lang === "flowchart" || lang === "graph")) {
              return <MermaidDiagram code={codeString} />;
            }

            if (!inline && lang === "flow") {
              return <FlowDiagram code={codeString} />;
            }

            if (!inline && (match || codeString.includes("\n"))) {
              return (
                <CodeBlock
                  language={match ? match[1] : "text"}
                  code={codeString}
                />
              );
            }

            return (
              <code
                className="rounded-md bg-muted/60 px-1.5 py-0.5 font-mono text-xs text-emerald-400 dark:text-emerald-300"
                {...props}
              >
                {children}
              </code>
            );
          },
          strong: ReplyEmphasis,
          td: ReplyTableCell,
          table({ node, children }) {
            return (
              <ReplyTable node={node}>
                <div className="table-scroll-area my-3 overflow-hidden rounded-xl border border-sky-border/60">
                  <table className="w-full min-w-[320px] text-xs">
                    {children}
                  </table>
                </div>
              </ReplyTable>
            );
          },
          a: MarkdownLink,
          blockquote({ children }) {
            return <CalloutBlockquote>{children}</CalloutBlockquote>;
          },
          img({ src, alt, title }) {
            if (!src) return null;
            return (
              <ImageGallery
                images={[{ src, alt: alt || "TinyERP Diagram", caption: title }]}
              />
            );
          },
        }}
      >
        {processedContent}
      </ReactMarkdown>
    </div>
  );
});

export default MarkdownRenderer;
