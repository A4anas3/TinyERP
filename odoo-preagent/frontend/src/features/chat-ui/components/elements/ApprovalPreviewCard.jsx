import React from "react";
import { ShieldCheck, AlertTriangle } from "lucide-react";

/**
 * Displays a two-phase ERP write preview (never auto-executes).
 * Wire onApprove/onReject to your authenticated idempotent ERP approval endpoint.
 */
export function ApprovalPreviewCard({ data, onApprove, onReject }) {
  if (!data || typeof data !== "object") return null;
  const target = data.target || {};
  const change = data.proposed_change || {};
  const scope = data.scope || {};

  return (
    <div className="my-3 rounded-xl border border-sky-border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-sky-border pb-2">
        <div className="flex items-center gap-2 text-primary font-semibold text-sm">
          <AlertTriangle className="h-4 w-4 text-amber-500" />
          <span>Approval Required · {target.entity || "ERP Record"}</span>
        </div>
        <span className="rounded-md bg-muted/40 border border-sky-border px-2 py-0.5 text-xs font-mono text-amber-500">
          {data.idempotency_key || "preview"}
        </span>
      </div>
      <div className="mt-3 space-y-1 text-sm">
        <div><span className="font-semibold">Record:</span> {target.po_number || target.id || "—"}</div>
        <div><span className="font-semibold">Proposed Action:</span> <span className="uppercase text-emerald-500 font-semibold">{change.action || "—"}</span></div>
        <div><span className="font-semibold">Reason:</span> {change.reason || "—"}</div>
        <div className="text-xs opacity-80">Tenant: {scope.tenant_id || "default"} · Company: {scope.company_id || "default"} · Branch: {scope.branch_id || "all"}</div>
      </div>
      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onApprove?.(data)}
          disabled={!onApprove}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-black disabled:opacity-50"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Confirm &amp; Execute
        </button>
        <button
          type="button"
          onClick={() => onReject?.(data)}
          disabled={!onReject}
          className="rounded-lg border border-sky-border bg-muted/40 px-3 py-1.5 text-xs font-semibold text-rose-500 disabled:opacity-50"
        >
          Reject
        </button>
      </div>
    </div>
  );
}
export default ApprovalPreviewCard;
