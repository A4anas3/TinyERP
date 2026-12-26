import { createContext, useContext } from "react";

export const ChatWorkspaceContext = createContext(null);

export function useChatWorkspaceContext() {
  return useContext(ChatWorkspaceContext);
}
