import React from "react";
import { MessageRole } from "../../types";
import { UserMessage } from "./UserMessage";
import { AssistantMessage } from "./AssistantMessage";

export function MessageItem({
  message,
  onEditSubmit,
  onRegenerate,
  onFeedback,
  onApproveTool,
  onDenyTool,
  onRetry,
  onSwitchBranch,
  className,
}) {
  const branches = message.branches || [message];
  const activeBranchIndex = message.activeBranchIndex ?? 0;
  const currentMessage = branches[activeBranchIndex] || message;

  const handleBranchSwitch = (newIndex) => {
    if (onSwitchBranch) {
      onSwitchBranch(message.id, newIndex);
    }
  };

  if (currentMessage.role === MessageRole.USER) {
    return (
      <UserMessage
        message={currentMessage}
        onEditSubmit={onEditSubmit}
        className={className}
      />
    );
  }

  return (
    <AssistantMessage
      message={currentMessage}
      currentBranch={activeBranchIndex}
      totalBranches={branches.length}
      onSwitchBranch={handleBranchSwitch}
      onRegenerate={() => onRegenerate && onRegenerate(message.id)}
      onFeedback={onFeedback}
      onApproveTool={onApproveTool}
      onDenyTool={onDenyTool}
      onRetry={() => onRetry && onRetry(message.id)}
      className={className}
    />
  );
}
