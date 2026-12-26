import React from "react";
import { Clock3, Cpu, Eye, Mic, Network, PenLine, Server, Target, Timer, Zap } from "lucide-react";
import { emphasisTone, replyVisual, splitTableKeywords } from "../../lib/replyVisuals";
import "../../styles/reply-visuals.css";

const tones = ["blue", "green", "violet", "amber"];
const stepTones = ["blue", "violet", "green", "amber"];

function metricIcon(label, value) {
  if (/\b(observation|picture|perception)\b/i.test(label)) return Eye;
  if (/\b(writing|story|words?)\b/i.test(label)) return PenLine;
  if (/\b(narration|speaking|speech)\b/i.test(label)) return Mic;
  if (/\b(cpu|compute|f1)\b/i.test(label)) return Cpu;
  if (/\b(server|instance|b1)\b/i.test(label)) return Server;
  if (/\b(network|traffic|transfer)\b/i.test(label)) return Network;
  if (/\b(scaling|speed|performance)\b/i.test(label)) return Zap;
  if (/\b(seconds?|secs?|minutes?|mins?)\b/i.test(value)) return Timer;
  if (/\b(hours?|hrs?|days?|weeks?)\b/i.test(value)) return Clock3;
  return Target;
}

export function ReplyEmphasis({ children }) {
  return <strong className="reply-emphasis" data-tone={emphasisTone(children)}>{children}</strong>;
}

function renderHighlightedNodes(node) {
  if (typeof node === "string") {
    return splitTableKeywords(node).map((part, idx) =>
      part.tone ? (
        <span key={idx} className="reply-table-kw" data-tone={part.tone}>
          {part.text}
        </span>
      ) : (
        part.text
      )
    );
  }
  if (Array.isArray(node)) {
    return node.map((child, idx) => (
      <React.Fragment key={idx}>{renderHighlightedNodes(child)}</React.Fragment>
    ));
  }
  return node;
}

export function ReplyTableCell({ children, className, ...props }) {
  return (
    <td className={className} {...props}>
      {renderHighlightedNodes(children)}
    </td>
  );
}

export function ReplyTable({ node, children, streaming = false }) {
  const visual = replyVisual(node, streaming);
  if (!visual) return children;
  const { kind, items, headings } = visual;

  if (kind === "flow") {
    return (
      <ol className="reply-flow rounded-xl border border-sky-border bg-card" role="list" aria-label="Process steps">
        {items.map(([label, detail], index) => (
          <li key={index} data-tone={stepTones[index % stepTones.length]}>
            {index > 0 && (
              <svg width="22" height="40" viewBox="0 0 22 40" fill="none" aria-hidden="true">
                <path d="M11 0V37M3 29L11 37L19 29" stroke="currentColor" strokeWidth="2.5" />
              </svg>
            )}
            <div className="reply-step rounded-xl border border-sky-border bg-card">
              <b>{label}</b>
              <span>{detail}</span>
            </div>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <dl className="reply-metrics" aria-label={headings.join(", ")}>
      {items.map(([label, value, detail], index) => {
        const Icon = metricIcon(label, value);
        return (
          <div
            key={index}
            data-tone={tones[index % tones.length]}
            className="reply-metric rounded-xl border border-sky-border bg-card"
          >
            <dt>{label}</dt>
            <dd className="reply-value">
              <Icon size={16} aria-hidden="true" />
              <span className="sr-only">{headings[1]} </span>{value}
            </dd>
            {detail && <dd>{detail}</dd>}
          </div>
        );
      })}
    </dl>
  );
}
