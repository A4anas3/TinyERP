import { useEffect, useState } from "react";
import { connectionState } from "./playback.js";

// Live "offline" | "slow" | "ok". Updates without a refresh when the network changes.
export function useConnectionState() {
  const [state, setState] = useState(() => connectionState(navigator));
  useEffect(() => {
    const connection = navigator.connection;
    const update = () => setState(connectionState(navigator));
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    connection?.addEventListener("change", update);
    update();
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      connection?.removeEventListener("change", update);
    };
  }, []);
  return state;
}
