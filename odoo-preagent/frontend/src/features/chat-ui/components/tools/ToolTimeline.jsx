import React from "react";
import { ToolCallCard } from "./ToolCallCard";
import { TerminalOutput } from "./TerminalOutput";
import { CodeDiffViewer } from "./CodeDiffViewer";
import { cn } from "../../lib/utils";

export function ToolTimeline({
  tools = [],
  onApproveTool,
  onDenyTool,
  className,
}) {
  if (!tools || tools.length === 0) return null;

  return (
    <div className={cn("my-2 space-y-2", className)}>
      {tools.map((tool, idx) => {
        if (tool.type === "terminal") {
          return (
            <TerminalOutput
              key={tool.id || idx}
              command={tool.command}
              output={tool.output}
              exitCode={tool.exitCode}
            />
          );
        }

        if (tool.type === "diff") {
          return (
            <CodeDiffViewer
              key={tool.id || idx}
              fileName={tool.fileName}
              diffContent={tool.diffContent}
            />
          );
        }

        return (
          <ToolCallCard
            key={tool.id || idx}
            tool={tool}
            onApprove={onApproveTool}
            onDeny={onDenyTool}
          />
        );
      })}
    </div>
  );
}
