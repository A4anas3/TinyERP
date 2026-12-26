import aiApi, { AI_BASE_URL } from "@/lib/aiApi";

// ── Customer ERP Endpoints ────────────────────────────────────────────────────

export const fetchErpSummary = async () => (await aiApi.get("/api/erp/summary")).data;

export const fetchCustomerOrders = async ({ status = "", q = "", limit = 50 } = {}) => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (status && status !== "ALL") params.set("status", status);
  if (q.trim()) params.set("q", q.trim());
  return (await aiApi.get(`/api/erp/orders?${params}`)).data;
};

export const createCustomerOrder = async (payload) =>
  (await aiApi.post("/api/erp/orders", payload)).data;

export const fetchConfiguredTools = async () =>
  (await aiApi.get("/api/erp/tools")).data;

// ── Admin-Only ERP Endpoints ──────────────────────────────────────────────────

export const fetchAdminOverview = async () =>
  (await aiApi.get("/api/admin/overview")).data;

export const fetchAdminOrders = async ({ status = "", q = "" } = {}) => {
  const params = new URLSearchParams();
  if (status && status !== "ALL") params.set("status", status);
  if (q.trim()) params.set("q", q.trim());
  return (await aiApi.get(`/api/admin/orders?${params}`)).data;
};

export const updateAdminOrderStatus = async (orderId, payload) =>
  (await aiApi.patch(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, payload)).data;

export const fetchAdminPurchaseOrders = async (status = "all") =>
  (await aiApi.get(`/api/admin/purchase-orders?status=${encodeURIComponent(status)}`)).data;

export const fetchAdminInvoices = async (agingBucket = "all") =>
  (await aiApi.get(`/api/admin/invoices?aging_bucket=${encodeURIComponent(agingBucket)}`)).data;

export const fetchAdminInventory = async (severity = "all") =>
  (await aiApi.get(`/api/admin/inventory?severity=${encodeURIComponent(severity)}`)).data;

export const fetchAdminApprovals = async () =>
  (await aiApi.get("/api/admin/approvals")).data;

export const decideAdminApproval = async (proposalId, { decision, note = "" }) =>
  (await aiApi.post(`/api/admin/approvals/${encodeURIComponent(proposalId)}/decision`, { decision, note })).data;

export const fetchAdminAuditLogs = async (limit = 50) =>
  (await aiApi.get(`/api/admin/audit-logs?limit=${limit}`)).data;

// ── A2A Agent Card & Task Delegation ──────────────────────────────────────────

export const fetchAgentCard = async () => {
  const res = await fetch(`${AI_BASE_URL}/.well-known/agent.json`);
  if (!res.ok) throw new Error(`Failed to fetch Agent Card (${res.status})`);
  return res.json();
};

export const sendA2aTask = async ({ prompt, skill = "" }) =>
  (await aiApi.post("/a2a", {
    jsonrpc: "2.0",
    id: crypto.randomUUID(),
    method: "message/send",
    ...(skill ? { skill } : {}),
    params: {
      message: {
        role: "user",
        parts: [{ type: "text", text: prompt }],
      },
    },
  })).data;
