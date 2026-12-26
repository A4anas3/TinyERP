import React, { useCallback, useEffect, useState } from "react";
import {
  Bot,
  Check,
  ClipboardCheck,
  Loader2,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import PageMeta from "@/components/PageMeta";
import { useAuth } from "@/lib/AuthContext";
import {
  decideAdminApproval,
  fetchAdminApprovals,
  fetchAdminInventory,
  fetchAdminInvoices,
  fetchAdminOrders,
  fetchAdminOverview,
  fetchAdminPurchaseOrders,
  fetchAgentCard,
  sendA2aTask,
  updateAdminOrderStatus,
} from "@/services/erpService";
import { cn } from "@/lib/utils";

const ORDER_STATUSES = ["PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"];

function fmtINR(v) {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(v || 0);
  } catch {
    return `INR ${v}`;
  }
}

export default function AdminDashboardPage() {
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [overview, setOverview] = useState(null);
  const [orders, setOrders] = useState([]);
  const [pos, setPos] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [agentCard, setAgentCard] = useState(null);
  const [a2aPrompt, setA2aPrompt] = useState("Show KPI snapshot");
  const [a2aResult, setA2aResult] = useState(null);
  const [a2aSending, setA2aSending] = useState(false);

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError("");
    try {
      const [ov, ord, po, app, inv, stk, card] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminOrders(),
        fetchAdminPurchaseOrders(),
        fetchAdminApprovals(),
        fetchAdminInvoices(),
        fetchAdminInventory(),
        fetchAgentCard().catch(() => null),
      ]);
      setOverview(ov);
      setOrders(ord?.orders || []);
      setPos(po?.items || []);
      setApprovals(app?.items || []);
      setInvoices(inv?.items || []);
      setInventory(stk?.alerts || []);
      setAgentCard(card);
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || "Failed to load admin console data.");
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!isAdmin) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center justify-center px-4 py-24 text-center">
        <PageMeta title="Access Denied | TinyERP Copilot" />
        <ShieldAlert className="mb-3 h-12 w-12 text-destructive" />
        <h1 className="text-xl font-bold">Admin Access Required</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account does not hold the <span className="font-mono font-semibold">ADMIN</span> role.
          All admin endpoints are independently enforced by the backend JWT verifier.
        </p>
      </div>
    );
  }

  const handleStatusChange = async (orderId, newStatus) => {
    try {
      await updateAdminOrderStatus(orderId, { status: newStatus });
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || "Could not update order status.");
    }
  };

  const handleApprovalDecision = async (proposalId, decision) => {
    try {
      await decideAdminApproval(proposalId, { decision, note: `${decision}d via Admin Console` });
      await loadAll();
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || "Could not process approval decision.");
    }
  };

  const handleA2aTest = async (e) => {
    e.preventDefault();
    setA2aSending(true);
    setA2aResult(null);
    try {
      const res = await sendA2aTask({ prompt: a2aPrompt });
      setA2aResult(res);
    } catch (err) {
      setA2aResult({ error: err?.response?.data?.detail || err?.message || "A2A call failed." });
    } finally {
      setA2aSending(false);
    }
  };

  const kpis = overview?.snapshot?.kpis || [];
  const auditLogs = overview?.recent_audit || [];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 space-y-6">
      <PageMeta title="Admin Console | TinyERP Copilot" />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Admin Console</h1>
            <p className="text-xs text-muted-foreground">
              Data source: <span className="font-mono font-semibold">{overview?.snapshot?.source || "loading..."}</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold hover:bg-muted/60 cursor-pointer"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
        {[
          { id: "overview", label: "Overview" },
          { id: "orders", label: `Orders (${orders.length})` },
          { id: "approvals", label: `POs & Approvals (${approvals.filter((a) => a.status === "pending").length})` },
          { id: "finance", label: "Invoices & Stock" },
          { id: "a2a", label: "A2A Agent Card" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
              tab === t.id ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:text-foreground"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          {error}
        </div>
      )}

      {loading && !overview ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-20 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <span>Loading admin telemetry...</span>
        </div>
      ) : (
        <>
          {tab === "overview" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {kpis.map((k) => (
                  <div key={k.key} className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
                    <p className="text-xs font-medium text-muted-foreground">{k.label}</p>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
                      {k.unit === "INR" ? fmtINR(k.value) : `${k.value} ${k.unit}`}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-border bg-card p-5">
                <h2 className="text-sm font-bold mb-3">Recent Audit Trail</h2>
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {auditLogs.map((log) => (
                    <div key={log.audit_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs">
                      <span className="font-mono font-semibold text-primary">{log.action}</span>
                      <span className="text-muted-foreground truncate max-w-md">{JSON.stringify(log.summary)}</span>
                      <span className="text-[10px] text-muted-foreground">{log.timestamp}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "orders" && (
            <div className="overflow-x-auto rounded-2xl border border-border bg-card">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/40 text-muted-foreground uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Order #</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {orders.map((o) => (
                    <tr key={o.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3 font-mono font-semibold text-primary">{o.order_number}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{o.customer_name}</div>
                        <div className="text-[10px] text-muted-foreground">{o.customer_email}</div>
                      </td>
                      <td className="px-4 py-3">{o.item}</td>
                      <td className="px-4 py-3 font-semibold">{fmtINR(o.amount)}</td>
                      <td className="px-4 py-3">
                        <select
                          value={o.status}
                          onChange={(e) => handleStatusChange(o.id, e.target.value)}
                          className="rounded-lg border border-border bg-background px-2 py-1 text-xs font-medium outline-none focus:border-primary"
                        >
                          {ORDER_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === "approvals" && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <ClipboardCheck className="h-4 w-4 text-primary" />
                  <span>Two-Phase PO Approval Proposals</span>
                </h2>
                {approvals.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No proposals queued yet. Ask TinyERP Copilot to approve or hold a PO (e.g. PO-1001) to create a preview here.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {approvals.map((a) => (
                      <div key={a.proposal_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3 text-xs">
                        <div>
                          <p className="font-mono font-semibold text-primary">
                            {a.target?.po_number} — {a.proposed_change?.action?.toUpperCase()}
                          </p>
                          <p className="text-muted-foreground">{a.proposed_change?.reason}</p>
                        </div>
                        {a.status === "pending" ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleApprovalDecision(a.proposal_id, "approve")}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-white font-semibold hover:bg-emerald-700 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" /> Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApprovalDecision(a.proposal_id, "reject")}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-white font-semibold hover:bg-rose-700 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" /> Reject
                            </button>
                          </div>
                        ) : (
                          <span className="rounded-full bg-muted px-2.5 py-0.5 font-semibold uppercase text-[10px]">
                            {a.status}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="overflow-x-auto rounded-2xl border border-border bg-card">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-muted/40 text-[10px] uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">PO #</th>
                      <th className="px-4 py-3">Vendor</th>
                      <th className="px-4 py-3">Department</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {pos.map((p) => (
                      <tr key={p.po_number}>
                        <td className="px-4 py-3 font-mono font-semibold text-primary">{p.po_number}</td>
                        <td className="px-4 py-3">{p.vendor}</td>
                        <td className="px-4 py-3">{p.department}</td>
                        <td className="px-4 py-3 font-semibold">{fmtINR(p.amount)}</td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase">
                            {p.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "finance" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="overflow-x-auto rounded-2xl border border-border bg-card p-4">
                <h2 className="text-sm font-bold mb-3">Invoices</h2>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border text-[10px] uppercase text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-2">Invoice</th>
                      <th className="py-2 pr-2">Party</th>
                      <th className="py-2 pr-2">Bucket</th>
                      <th className="py-2 pr-2">Amount</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {invoices.map((i) => (
                      <tr key={i.invoice_number}>
                        <td className="py-2 pr-2 font-mono font-semibold">{i.invoice_number}</td>
                        <td className="py-2 pr-2">{i.vendor_or_customer}</td>
                        <td className="py-2 pr-2">{i.aging_bucket}</td>
                        <td className="py-2 pr-2 font-semibold">{fmtINR(i.amount)}</td>
                        <td className="py-2 uppercase text-[10px] font-semibold">{i.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-border bg-card p-4">
                <h2 className="text-sm font-bold mb-3">Inventory Alerts</h2>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border text-[10px] uppercase text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-2">SKU</th>
                      <th className="py-2 pr-2">WH</th>
                      <th className="py-2 pr-2">On Hand / Min</th>
                      <th className="py-2">Severity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {inventory.map((a) => (
                      <tr key={a.sku}>
                        <td className="py-2 pr-2">
                          <div className="font-mono font-semibold">{a.sku}</div>
                          <div className="text-[10px] text-muted-foreground">{a.name}</div>
                        </td>
                        <td className="py-2 pr-2 font-mono">{a.warehouse_code}</td>
                        <td className="py-2 pr-2 font-semibold">{a.on_hand} / {a.reorder_point}</td>
                        <td className="py-2">
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                              a.severity === "critical"
                                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            )}
                          >
                            {a.severity}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "a2a" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <Bot className="h-4 w-4 text-primary" />
                  <span>Agent Card (/.well-known/agent.json)</span>
                </h2>
                <pre className="max-h-96 overflow-auto rounded-xl bg-muted/50 p-3 text-[11px] font-mono">
                  {JSON.stringify(agentCard || { status: "unavailable" }, null, 2)}
                </pre>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
                <h2 className="text-sm font-bold">Test A2A Delegation (POST /a2a)</h2>
                <form onSubmit={handleA2aTest} className="flex gap-2">
                  <input
                    value={a2aPrompt}
                    onChange={(e) => setA2aPrompt(e.target.value)}
                    placeholder="Ask delegated ERP task..."
                    className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none focus:border-primary"
                  />
                  <button
                    type="submit"
                    disabled={a2aSending}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{a2aSending ? "Sending..." : "Send"}</span>
                  </button>
                </form>
                {a2aResult && (
                  <pre className="max-h-80 overflow-auto rounded-xl bg-muted/50 p-3 text-[11px] font-mono">
                    {JSON.stringify(a2aResult, null, 2)}
                  </pre>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
