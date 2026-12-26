import { BarChart3, Boxes, ClipboardCheck, FileText } from "lucide-react";

/** ERP starter prompt suggestions shown on the welcome screen. */
export const welcomeSuggestions = [
  {
    title: "Pending PO Approvals",
    action: "Review POs",
    description: "Review open purchase orders awaiting sign-off with two-phase approval previews.",
    prompt: "Show purchase orders pending approval",
    icon: ClipboardCheck,
    accent: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    color: "#10b981",
  },
  {
    title: "Overdue Invoices",
    action: "Check aging",
    description: "Summarize AP/AR aging across 0–30, 31–60, 61–90, and 90+ day buckets.",
    prompt: "Check overdue invoice status by aging bucket",
    icon: BarChart3,
    accent: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    color: "#f59e0b",
  },
  {
    title: "Low-Stock Alerts",
    action: "View alerts",
    description: "Spot critical SKUs below reorder threshold across warehouses and branches.",
    prompt: "List critical inventory reorder alerts",
    icon: Boxes,
    accent: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
    color: "#f43f5e",
  },
  {
    title: "Monthly ERP Report",
    action: "Build PDF",
    description: "Compile verified KPIs, process diagrams, and a downloadable executive PDF.",
    prompt: "Build a monthly ERP executive summary PDF",
    icon: FileText,
    accent: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400",
    color: "#06b6d4",
  },
];

export const WELCOME_SUGGESTIONS = welcomeSuggestions;
export default welcomeSuggestions;
