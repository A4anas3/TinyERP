import { BarChart3, Boxes, ClipboardCheck, FileText, PackageCheck, Receipt } from "lucide-react";

/** ERP slash commands for TinyERP Copilot composer. */
export const ERP_COMMANDS = [
  {
    prefix: "/orders",
    name: "My Orders",
    description: "Check order status, tracking & delivery ETA",
    prompt: "Show my recent orders and their shipping status",
    icon: PackageCheck,
  },
  {
    prefix: "/po",
    name: "Pending POs",
    description: "Review purchase orders waiting for approval",
    prompt: "Show purchase orders pending approval",
    icon: ClipboardCheck,
  },
  {
    prefix: "/invoices",
    name: "Invoice Aging",
    description: "Check unpaid invoices and aging buckets",
    prompt: "Summarize overdue invoices by aging bucket",
    icon: Receipt,
  },
  {
    prefix: "/inventory",
    name: "Low Stock",
    description: "View warehouse reorder alerts",
    prompt: "List critical low-stock inventory alerts",
    icon: Boxes,
  },
  {
    prefix: "/kpi",
    name: "KPI Snapshot",
    description: "Get monthly ERP financial and ops KPIs",
    prompt: "Give me the current month ERP KPI snapshot",
    icon: BarChart3,
  },
  {
    prefix: "/report",
    name: "PDF Report",
    description: "Generate an executive ERP PDF summary",
    prompt: "Compile an executive ERP monthly summary PDF",
    icon: FileText,
  },
];

export const SLASH_COMMANDS = ERP_COMMANDS;
export default ERP_COMMANDS;
