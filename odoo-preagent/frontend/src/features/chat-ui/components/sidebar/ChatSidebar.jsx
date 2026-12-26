import React, { useMemo, useState, useEffect, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  BarChart3,
  Boxes,
  ChevronRight,
  ClipboardCheck,
  FileText,
  Loader2,
  MessageSquare,
  PackageCheck,
  PanelLeftClose,
  Plus,
  Receipt,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ThreadListPrimitive, useAui, useAuiState } from "@assistant-ui/react";
import { ConversationItem } from "./ConversationItem";
import { SidebarSelectContext } from "./sidebarSelectContext";
import { SearchConversations } from "./SearchConversations";
import { UserProfileMenu } from "./UserProfileMenu";
import { groupConversationsByDate, cn } from "../../lib/utils";
import { useAuth } from "@/lib/AuthContext";

const ERP_MODULES = [
  {
    id: "mod_orders",
    title: "Customer Orders",
    badge: "Status",
    icon: PackageCheck,
    route: "/orders",
    prompt: "Show my recent orders and their shipping status.",
  },
  {
    id: "mod_po",
    title: "Purchase Orders",
    badge: "Approvals",
    icon: ClipboardCheck,
    adminOnly: false,
    prompt: "Show purchase orders pending approval with amounts and vendors.",
  },
  {
    id: "mod_invoices",
    title: "Invoices & Aging",
    badge: "Finance",
    icon: Receipt,
    prompt: "Summarize overdue invoices grouped by aging bucket.",
  },
  {
    id: "mod_inventory",
    title: "Inventory Alerts",
    badge: "Stock",
    icon: Boxes,
    prompt: "List critical low-stock inventory alerts across warehouses.",
  },
  {
    id: "mod_kpi",
    title: "KPI Snapshot",
    badge: "Admin",
    icon: BarChart3,
    adminOnly: true,
    route: "/admin",
    prompt: "Give me the current month ERP KPI snapshot.",
  },
  {
    id: "mod_reports",
    title: "Executive PDF",
    badge: "Reports",
    icon: FileText,
    prompt: "Compile an executive ERP monthly summary PDF report.",
  },
  {
    id: "mod_admin",
    title: "Admin Console",
    badge: "RBAC",
    icon: ShieldCheck,
    adminOnly: true,
    route: "/admin",
  },
];

export function ChatSidebar({
  isOpen = true,
  onClose,
  isMobile = false,
  onQuickPrompt,
  className,
}) {
  const aui = useAui();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAdmin } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");

  const visibleModules = useMemo(
    () => ERP_MODULES.filter((m) => !m.adminOnly || isAdmin),
    [isAdmin]
  );

  const threadIds = useAuiState((s) => s.threads.threadIds);
  const threadItems = useAuiState((s) => s.threads.threadItems);
  const isLoadingList = useAuiState((s) => s.threads.isLoading);
  const anyRunning = useAuiState((s) =>
    s.threads.threadItems.some((item) => item.isRunning)
  );

  const [activeTab, setActiveTab] = useState(() => {
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const tabParam = searchParams.get("tab");
      if (tabParam === "modules") return "modules";
      if (tabParam === "chats") return "chats";
      const saved = localStorage.getItem("tinyerp_sidebar_active_tab");
      if (saved === "chats" || saved === "modules") return saved;
    } catch {
      // ignore
    }
    return "modules";
  });

  const [selectedModuleId, setSelectedModuleId] = useState(null);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    try {
      localStorage.setItem("tinyerp_sidebar_active_tab", tab);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    try {
      const tabParam = new URLSearchParams(location.search).get("tab");
      if (tabParam === "modules" || tabParam === "chats") {
        setActiveTab(tabParam);
        localStorage.setItem("tinyerp_sidebar_active_tab", tabParam);
      }
    } catch {
      // ignore
    }
  }, [location.search]);

  const indexedThreads = useMemo(() => {
    const byId = new Map(threadItems.map((item) => [item.id, item]));
    const query = searchQuery.trim().toLowerCase();
    const list = [];
    for (let index = 0; index < threadIds.length; index += 1) {
      const id = threadIds[index];
      const item = byId.get(id);
      if (!item || item.status === "new") continue;
      const title = item.title || "";
      if (query && !title.toLowerCase().includes(query)) continue;
      list.push({
        id,
        index,
        title,
        createdAt: item.custom?.createdAt || item.lastMessageAt,
        updatedAt: item.custom?.updatedAt || item.lastMessageAt,
      });
    }
    return list;
  }, [threadIds, threadItems, searchQuery]);

  const grouped = useMemo(
    () => groupConversationsByDate(indexedThreads),
    [indexedThreads]
  );

  const handleAfterSelect = useCallback(() => {
    if (isMobile) onClose?.();
  }, [isMobile, onClose]);

  const handleSelectPrompt = (prompt, id) => {
    setSelectedModuleId(id);
    try {
      aui?.composer?.setText?.(prompt);
      aui?.composer?.send?.();
    } catch (err) {
      console.warn("Failed to send prompt via aui:", err);
    }
    onQuickPrompt?.(prompt);
    if (isMobile) onClose?.();
  };

  const handleOpenModule = (mod) => {
    setSelectedModuleId(mod.id);
    if (mod.route) {
      if (isMobile) onClose?.();
      navigate(mod.route);
    } else if (mod.prompt) {
      handleSelectPrompt(mod.prompt, mod.id);
    }
  };

  const sidebarContent = (
    <div className="flex h-full w-full flex-col border-r border-border bg-card text-foreground">
      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-sm shadow-sm">
            TE
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-foreground">TinyERP Copilot</p>
            <p className="truncate text-[11px] text-muted-foreground">Operations workspace</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground md:inline-flex cursor-pointer"
          title="Collapse sidebar"
          aria-label="Collapse sidebar"
        >
          <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
        </button>
        {isMobile && (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground md:hidden cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="px-3.5 pb-2">
        <ThreadListPrimitive.New
          onClick={() => isMobile && onClose?.()}
          className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl bg-primary px-3.5 py-2 text-left text-primary-foreground transition-colors hover:bg-primary/90 cursor-pointer shadow-xs"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold leading-tight">New session</span>
            <span className="block text-[10px] opacity-80">Ask about ERP operations</span>
          </span>
        </ThreadListPrimitive.New>
      </div>

      <SearchConversations
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        className="px-3.5 py-1.5"
      />

      <div className="px-3.5 pb-2 pt-1">
        <div className="flex rounded-lg bg-muted/50 p-0.5 border border-border text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => handleTabChange("chats")}
            className={cn(
              "flex-1 py-1.5 rounded-md transition-all cursor-pointer inline-flex items-center justify-center gap-1.5",
              activeTab === "chats"
                ? "bg-card text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {anyRunning && <Loader2 className="h-3 w-3 shrink-0 animate-spin text-primary" />}
            <span>Chats ({indexedThreads.length})</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("modules")}
            className={cn(
              "flex-1 py-1.5 rounded-md transition-all cursor-pointer",
              activeTab === "modules"
                ? "bg-card text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Modules
          </button>
        </div>
      </div>

      <div className="chat-scroll-area flex-1 space-y-2 px-3 pb-3 pt-1 overflow-y-auto">
        {activeTab === "modules" ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-2 pt-1 pb-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                ERP Modules
              </span>
              <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-full">
                {visibleModules.length} ready
              </span>
            </div>
            <div className="space-y-1">
              {visibleModules.map((mod) => {
                const Icon = mod.icon;
                const isSelected = selectedModuleId === mod.id;
                return (
                  <div
                    key={mod.id}
                    onClick={() => handleOpenModule(mod)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") handleOpenModule(mod);
                    }}
                    className={cn(
                      "w-full flex items-center justify-between p-2 rounded-xl text-left text-xs font-semibold transition-all group cursor-pointer border select-none",
                      isSelected
                        ? "bg-muted/80 border-border text-foreground"
                        : "border-transparent hover:border-border hover:bg-muted/50 text-foreground"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1 flex items-center gap-1.5">
                        <span className="truncate font-semibold text-[12.5px]">{mod.title}</span>
                        {mod.badge && (
                          <span className="shrink-0 text-[9px] font-medium px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                            {mod.badge}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 ml-1">
                      {mod.prompt && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectPrompt(mod.prompt, mod.id);
                          }}
                          className="p-1 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                          title="Ask Copilot in chat"
                        >
                          <Sparkles size={13} />
                        </button>
                      )}
                      <ChevronRight size={14} className="text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between px-2 pb-1 pt-1">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Recent sessions
              </span>
              {indexedThreads.length > 0 && (
                <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
                  {String(indexedThreads.length).padStart(2, "0")}
                </span>
              )}
            </div>

            {isLoadingList && indexedThreads.length === 0 ? (
              <div className="mx-1 mt-2 flex items-center justify-center gap-2 rounded-xl border border-border bg-muted/30 px-4 py-5 text-[12px] text-primary">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Loading sessions...</span>
              </div>
            ) : grouped.length === 0 ? (
              <div className="mx-1 mt-2 rounded-xl border border-border bg-muted/30 px-4 py-5 text-center">
                <MessageSquare className="mx-auto mb-2 h-5 w-5 text-primary/70" aria-hidden="true" />
                <p className="text-[12px] font-semibold text-foreground">
                  {searchQuery.trim() ? "No matching sessions" : "No sessions yet"}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  {searchQuery.trim()
                    ? "Try a different title or clear your search."
                    : "Start a chat to check orders, POs, or KPIs."}
                </p>
              </div>
            ) : (
              <SidebarSelectContext.Provider value={handleAfterSelect}>
                <ThreadListPrimitive.Root className="space-y-3">
                  {grouped.map(({ title, items }) => (
                    <section key={title} aria-label={title} className="space-y-1.5">
                      <h2 className="px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/90">
                        {title}
                      </h2>
                      <div className="space-y-1">
                        {items.map((item) => (
                          <ThreadListPrimitive.ItemByIndex
                            key={item.id}
                            index={item.index}
                            components={{ ThreadListItem: ConversationItem }}
                          />
                        ))}
                      </div>
                    </section>
                  ))}
                </ThreadListPrimitive.Root>
              </SidebarSelectContext.Provider>
            )}
          </>
        )}
      </div>

      <UserProfileMenu
        onOpenWorkspace={() => {
          handleTabChange("modules");
          if (isMobile) onClose?.();
        }}
      />
    </div>
  );

  if (isMobile) {
    return (
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 flex">
            <motion.button
              type="button"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={onClose}
              className="fixed inset-0 cursor-default bg-foreground/20 backdrop-blur-[2px]"
              aria-label="Close sidebar"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="relative z-10 h-full w-[284px] max-w-[88vw] shadow-xl"
              aria-label="ERP copilot navigation"
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.aside
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 276, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={{ duration: 0.2, ease: "easeInOut" }}
          className={cn("h-full shrink-0 overflow-hidden", className)}
          aria-label="ERP copilot navigation"
        >
          <div className="h-full w-[276px]">{sidebarContent}</div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
