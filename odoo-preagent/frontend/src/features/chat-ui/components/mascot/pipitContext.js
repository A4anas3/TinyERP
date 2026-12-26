import { createContext, useContext } from "react";

export const PIPIT_NAME = "TinyERP Copilot";

export const PipitContext = createContext(null);

// Shared state for the chick: the header mascot and the TinyERP Copilot panel both read it,
// so they always show the same clip and status.
export function usePipit() {
  const value = useContext(PipitContext);
  if (!value) throw new Error("usePipit must be used inside <PipitProvider>");
  return value;
}
