import { SignalLow, WifiOff } from "lucide-react";

export function StatusIcon({ status, size = 11 }) {
  if (status === "offline") return <WifiOff size={size} className="text-destructive" />;
  if (status === "slow") return <SignalLow size={size} className="text-amber-500" />;
  if (status === "sleeping") return null;
  const color = status === "ready" ? "bg-emerald-500" : "bg-amber-500 animate-pulse";
  return <span style={{ width: size / 2 + 1, height: size / 2 + 1 }} className={`rounded-full ${color}`} />;
}
