import React, { memo, useContext, useMemo } from "react";
import { StreamdownTextPrimitive } from "@assistant-ui/react-streamdown";
import { defaultComponents, StreamdownContext } from "streamdown";
import { code } from "@streamdown/code";
import { math } from "@streamdown/math";
import { StepFlow, CalloutBlockquote, FlowDiagram, MermaidDiagram, A2uiSurfaceCard } from "../elements";
import { MarkdownLink } from "./MarkdownLink";
import { ReplyEmphasis, ReplyTable, ReplyTableCell } from "./ReplyVisuals";
import { preprocessChatMarkdown } from "../../lib/autoFenceMermaid";
import { cn } from "../../lib/utils";
import "katex/dist/katex.min.css";

const StandardTable = defaultComponents.table;

function StreamdownTable(props) {
  const { isAnimating } = useContext(StreamdownContext);
  return (
    <ReplyTable node={props.node} streaming={isAnimating}>
      <StandardTable {...props} />
    </ReplyTable>
  );
}

/**
 * StreamdownRenderer
 * Official Vercel Streamdown markdown renderer for @assistant-ui.
 * Provides real-time streaming, syntax highlighting (Shiki), LaTeX math (KaTeX),
 * Full-fidelity Mermaid Flowcharts & Diagrams, custom Callouts ([!TIP], [!WARNING], [!IMPORTANT]),
 * and StepFlow cards.
 */
export const StreamdownRenderer = memo(function StreamdownRenderer({
  className,
  caret = "block",
  shikiTheme = ["github-light", "github-light"],
}) {
  const componentsByLanguage = useMemo(
    () => ({
      steps: {
        SyntaxHighlighter: ({ code: codeContent }) => (
          <StepFlow code={codeContent} />
        ),
        CodeHeader: () => null,
      },
      a2ui: {
        SyntaxHighlighter: ({ code: codeContent }) => (
          <A2uiSurfaceCard code={codeContent} />
        ),
        CodeHeader: () => null,
      },
      flow: {
        SyntaxHighlighter: ({ code: codeContent }) => (
          <FlowDiagram code={codeContent} />
        ),
        CodeHeader: () => null,
      },
      flowchart: {
        SyntaxHighlighter: ({ code: codeContent }) => (
          <MermaidDiagram code={codeContent} />
        ),
        CodeHeader: () => null,
      },
      mermaid: {
        SyntaxHighlighter: ({ code: codeContent }) => (
          <MermaidDiagram code={codeContent} />
        ),
        CodeHeader: () => null,
      },
      graph: {
        SyntaxHighlighter: ({ code: codeContent }) => (
          <MermaidDiagram code={codeContent} />
        ),
        CodeHeader: () => null,
      },
    }),
    []
  );

  const components = useMemo(
    () => ({
      blockquote: CalloutBlockquote,
      a: MarkdownLink,
      strong: ReplyEmphasis,
      table: StreamdownTable,
      td: ReplyTableCell,
    }),
    []
  );

  return (
    <div data-chat-reply-text className="streamdown-container min-w-0 max-w-full select-text break-words [word-break:break-word] [overflow-wrap:anywhere]">
      <StreamdownTextPrimitive
        plugins={{ code, math }}
        componentsByLanguage={componentsByLanguage}
        components={components}
        preprocess={preprocessChatMarkdown}
        linkSafety={{ enabled: false }}
        tableMaxHeight={Infinity}
        shikiTheme={shikiTheme}
        caret={caret}
        controls={true}
        remend={{
          links: true,
          images: true,
          bold: true,
          italic: true,
          inlineCode: true,
          katex: true,
        }}
        className={cn(
          "chat-markdown min-w-0 max-w-full break-words [word-break:break-word] [overflow-wrap:anywhere]",
          className
        )}
      />
    </div>
  );
});

export default StreamdownRenderer;
