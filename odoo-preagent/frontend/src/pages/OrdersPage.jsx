import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  Package,
  Plus,
  RefreshCw,
  Search,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import PageMeta from "@/components/PageMeta";
import { createCustomerOrder, fetchCustomerOrders } from "@/services/erpService";
import { cn } from "@/lib/utils";

const STATUS_META = {
  PENDING: { label: "Pending", cls: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20", icon: Clock },
  PROCESSING: { label: "Processing", cls: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30", icon: Package },
  SHIPPED: { label: "Shipped", cls: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30", icon: Truck },
  DELIVERED: { label: "Delivered", cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30", icon: CheckCircle2 },
  CANCELLED: { label: "Cancelled", cls: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30", icon: XCircle },
};

const FILTERS = ["ALL", "PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"];

function formatCurrency(amount, currency = "INR") {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount || 0);
  } catch {
    return `${currency} ${amount}`;
  }
}

export default function OrdersPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ item: "", qty: 1, unit_price: 2500, notes: "" });
  const [creating, setCreating] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchCustomerOrders({ status: statusFilter, q: search });
      setOrders(Array.isArray(data?.orders) ? data.orders : []);
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadOrders, 150);
    return () => clearTimeout(t);
  }, [loadOrders]);

  const counts = useMemo(() => {
    const map = { ALL: orders.length, PENDING: 0, PROCESSING: 0, SHIPPED: 0, DELIVERED: 0, CANCELLED: 0 };
    orders.forEach((o) => {
      const st = String(o.status || "PENDING").toUpperCase();
      map[st] = (map[st] || 0) + 1;
    });
    return map;
  }, [orders]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.item.trim()) return;
    setCreating(true);
    setError("");
    try {
      await createCustomerOrder({
        item: form.item.trim(),
        qty: Number(form.qty) || 1,
        unit_price: Number(form.unit_price) || 0,
        notes: form.notes.trim(),
      });
      setForm({ item: "", qty: 1, unit_price: 2500, notes: "" });
      setShowCreate(false);
      await loadOrders();
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || "Failed to create order.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 space-y-6">
      <PageMeta title="Orders & Status | TinyERP Copilot" />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Orders &amp; Delivery Status</h1>
          <p className="text-sm text-muted-foreground">Track your active shipments and recent ERP orders.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadOrders}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold hover:bg-muted/60 cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Order</span>
          </button>
        </div>
      </div>

      {/* Status summary cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { key: "ALL", label: "Visible Orders", val: counts.ALL },
          { key: "PROCESSING", label: "Processing", val: counts.PROCESSING },
          { key: "SHIPPED", label: "In Transit", val: counts.SHIPPED },
          { key: "DELIVERED", label: "Delivered", val: counts.DELIVERED },
        ].map((card) => (
          <div key={card.key} className="rounded-xl border border-border bg-card p-4 shadow-2xs">
            <p className="text-[11px] font-medium text-muted-foreground">{card.label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{card.val}</p>
          </div>
        ))}
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer",
                statusFilter === f
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:bg-muted"
              )}
            >
              {f === "ALL" ? "All" : STATUS_META[f]?.label || f}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order # or item..."
            className="w-full rounded-xl border border-border bg-card py-1.5 pl-8 pr-3 text-xs outline-none focus:border-primary"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          {error}
        </div>
      )}

      {loading && orders.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-16 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <span>Loading orders...</span>
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card py-14 text-center">
          <Package className="mx-auto mb-2 h-8 w-8 text-muted-foreground/60" />
          <p className="text-sm font-semibold text-foreground">No orders found</p>
          <p className="mt-1 text-xs text-muted-foreground">Try changing your filter or create a demo order.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {orders.map((order) => {
            const meta = STATUS_META[String(order.status || "PENDING").toUpperCase()] || STATUS_META.PENDING;
            const StatusIcon = meta.icon;
            return (
              <div
                key={order.id}
                className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-2xs transition-shadow hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-semibold text-primary">{order.order_number || order.id}</p>
                      <h3 className="mt-0.5 text-base font-bold text-foreground">{order.item}</h3>
                      <p className="text-xs text-muted-foreground">{order.customer_name}</p>
                    </div>
                    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", meta.cls)}>
                      <StatusIcon className="h-3 w-3" />
                      {meta.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/40 p-3 text-xs">
                    <div>
                      <span className="text-muted-foreground">Amount</span>
                      <p className="font-semibold text-foreground">{formatCurrency(order.amount, order.currency)}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Est. Delivery</span>
                      <p className="font-semibold text-foreground">{order.expected_delivery || "TBD"}</p>
                    </div>
                    {order.tracking_number && (
                      <div className="col-span-2">
                        <span className="text-muted-foreground">Tracking</span>
                        <p className="font-mono font-medium text-foreground">{order.tracking_number}</p>
                      </div>
                    )}
                  </div>

                  {order.notes && <p className="text-xs text-muted-foreground">{order.notes}</p>}
                </div>

                <div className="mt-4 flex items-center justify-end border-t border-border pt-3">
                  <button
                    type="button"
                    onClick={() => navigate("/", { state: { seedPrompt: `Check details for order ${order.order_number || order.id}` } })}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 cursor-pointer"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Ask Copilot</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Demo Order Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Create Demo Order</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-lg p-1 hover:bg-muted cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Item / Product</label>
                <input
                  required
                  value={form.item}
                  onChange={(e) => setForm({ ...form, item: e.target.value })}
                  placeholder="Ergonomic Office Chair"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Quantity</label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    required
                    value={form.qty}
                    onChange={(e) => setForm({ ...form, qty: e.target.value })}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Unit Price (INR)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={form.unit_price}
                    onChange={(e) => setForm({ ...form, unit_price: e.target.value })}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Notes (optional)</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Delivery instructions..."
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-border px-4 py-2 text-xs font-semibold hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 cursor-pointer"
                >
                  {creating ? "Creating..." : "Create Order"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
