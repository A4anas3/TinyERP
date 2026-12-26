import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AssistantRuntimeProvider,
  AuiConfig,
  Tools,
  useAui,
  useAuiState,
  useRemoteThreadListRuntime,
} from "@assistant-ui/react";
import { PanelLeft, PackageCheck, ShieldCheck } from "lucide-react";
import { ChatSidebar } from "./components/sidebar/ChatSidebar";
import { ChatThread } from "./components/thread/ChatThread";
import { ChatComposer } from "./components/composer/ChatComposer";
import { useChatV2Runtime } from "./runtime/useChatV2Runtime";
import { createErpThreadListAdapter } from "./runtime/erpThreadListAdapter";
import {
  ChatWorkspaceContext,
  useChatWorkspaceContext,
} from "./runtime/chatWorkspaceContext";
import { canonicalChatLocation, conversationFromLocation } from "./lib/chatUrls.js";
import { getInitialModelTier } from "./types";
import { toolkit } from "./toolkit";
import PageMeta from "@/components/PageMeta";
import { useAuth } from "@/lib/AuthContext";
import "./styles/chat-ui-v2.css";
import { trackChatViewport } from "./lib/chatViewport";

function ActiveChatComposer({ isMobile }) {
  const workspace = useChatWorkspaceContext();
  const mainThreadId = useAuiState((s) => s.threads.mainThreadId);
  const activeRun = (mainThreadId && workspace?.activeRuns?.[mainThreadId]) || null;

  return (
    <ChatComposer
      activeRun={activeRun}
      isMobile={isMobile}
      selectedModel={workspace?.model || "high"}
      onSelectModel={workspace?.setModel}
      placeholder="Ask TinyERP Copilot about orders, POs, invoices, or inventory..."
    />
  );
}

function ChatWorkspaceShell({ sidebarOpen, isMobile, onOpenSidebar, onCloseSidebar }) {
  const navigate = useNavigate();
  const location = useLocation();
  const aui = useAui();
  const { isAdmin } = useAuth();
  const consumedSeedRef = useRef("");

  useEffect(() => {
    const seedPrompt = location.state?.seedPrompt;
    if (!seedPrompt || consumedSeedRef.current === seedPrompt) return;
    consumedSeedRef.current = seedPrompt;
    try {
      aui.thread().composer().setText(seedPrompt);
    } catch {
      try {
        aui.thread().composer.setText(seedPrompt);
      } catch {
        // Ignore if composer isn't mounted yet
      }
    }
    navigate(location.pathname + location.search, { replace: true, state: null });
  }, [location, aui, navigate]);

  return (
    <>
      <ChatSidebar
        isOpen={sidebarOpen}
        onClose={onCloseSidebar}
        isMobile={isMobile}
      />

      <div className="relative flex flex-1 h-full overflow-hidden min-w-0 bg-background">
        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="pointer-events-none absolute inset-x-0 top-0 z-40 flex items-center justify-between p-2.5">
            <div className="pointer-events-auto flex items-center gap-1.5">
              {(!sidebarOpen || isMobile) && (
                <button
                  type="button"
                  onClick={onOpenSidebar}
                  className="grid size-9 place-items-center rounded-full border border-sky-border bg-card/90 text-primary shadow-sm backdrop-blur hover:bg-muted/60 cursor-pointer"
                  title="Open sidebar"
                  aria-label="Open sidebar"
                >
                  <PanelLeft size={16} />
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate("/orders")}
                className="flex h-9 items-center justify-center gap-1.5 rounded-full border border-sky-border bg-card/90 px-3 text-xs font-semibold text-primary shadow-sm backdrop-blur hover:bg-muted/60 cursor-pointer active:scale-95"
                title="Customer Orders"
                aria-label="Customer Orders"
              >
                <PackageCheck size={15} className="shrink-0" />
                <span className="hidden sm:inline whitespace-nowrap">Orders</span>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigate("/admin")}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 text-xs font-semibold text-amber-700 dark:text-amber-300 shadow-sm backdrop-blur hover:bg-amber-500/20 cursor-pointer active:scale-95"
                  title="Admin Console"
                  aria-label="Admin Console"
                >
                  <ShieldCheck size={15} className="shrink-0" />
                  <span className="hidden sm:inline whitespace-nowrap">Admin</span>
                </button>
              )}
            </div>
          </div>

          <ChatThread />

          <div className="chat-composer-footer shrink-0 w-full z-20 bg-background">
            <ActiveChatComposer isMobile={isMobile} />
          </div>
        </div>
      </div>
    </>
  );
}

function ChatRuntimeHost({ sidebarOpen, isMobile, onOpenSidebar, onCloseSidebar }) {
  const location = useLocation();
  const navigate = useNavigate();
  const locationRef = useRef(location);
  locationRef.current = location;

  const [threadId, setThreadId] = useState(
    () => conversationFromLocation(location) || undefined
  );

  useEffect(() => {
    const urlId = conversationFromLocation(location) || undefined;
    setThreadId((prev) => (prev === urlId ? prev : urlId));
  }, [location]);

  const handleThreadIdChange = useCallback(
    (nextRemoteId) => {
      const normalized = nextRemoteId || undefined;
      setThreadId(normalized);
      try {
        const cur = locationRef.current;
        const target = canonicalChatLocation(cur, normalized || null);
        if (target !== cur.pathname + cur.search + cur.hash) {
          navigate(target, { replace: true });
        }
      } catch {
        // Chat remains usable if the browser blocks updating the URL.
      }
    },
    [navigate]
  );

  const adapter = useMemo(() => createErpThreadListAdapter(), []);

  const runtime = useRemoteThreadListRuntime({
    adapter,
    runtimeHook: useChatV2Runtime,
    threadId,
    onThreadIdChange: handleThreadIdChange,
  });

  const auiConfig = useMemo(() => {
    try {
      return AuiConfig({
        tools: Tools({ toolkit }),
      });
    } catch {
      return undefined;
    }
  }, []);

  return (
    <AssistantRuntimeProvider runtime={runtime} config={auiConfig}>
      <ChatWorkspaceShell
        sidebarOpen={sidebarOpen}
        isMobile={isMobile}
        onOpenSidebar={onOpenSidebar}
        onCloseSidebar={onCloseSidebar}
      />
    </AssistantRuntimeProvider>
  );
}

export function ChatUIV2() {
  const chatRoot = useRef(null);
  useEffect(() => trackChatViewport(chatRoot.current), []);

  const [model, setModel] = useState(() => getInitialModelTier("high"));
  const [activeRuns, setActiveRuns] = useState({});
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(false);

  const setThreadActiveRun = useCallback((threadKey, active, signal) => {
    if (!threadKey) return;
    setActiveRuns((prev) => {
      const existing = prev[threadKey];
      if (!active) {
        if (!existing || (signal && existing.signal !== signal)) return prev;
        const next = { ...prev };
        delete next[threadKey];
        return next;
      }
      return { ...prev, [threadKey]: active };
    });
  }, []);

  const workspaceValue = useMemo(
    () => ({ model, setModel, activeRuns, setThreadActiveRun }),
    [model, activeRuns, setThreadActiveRun]
  );

  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) setSidebarOpen(false);
    };

    checkMobile();
    window.addEventListener("resize", checkMobile);
    window.scrollTo(0, 0);

    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  return (
    <div
      ref={chatRoot}
      className="chat-ui-v2-container relative flex h-full w-full overflow-hidden bg-background text-foreground font-sans antialiased selection:bg-blue-200 selection:text-slate-900 dark:selection:bg-blue-500/35 dark:selection:text-cyan-200"
    >
      <PageMeta title="TinyERP Copilot — AI Operations Assistant" />
      <h1 className="sr-only">TinyERP Copilot — AI Operations Assistant</h1>

      <ChatWorkspaceContext.Provider value={workspaceValue}>
        <ChatRuntimeHost
          sidebarOpen={sidebarOpen}
          isMobile={isMobile}
          onOpenSidebar={() => setSidebarOpen(true)}
          onCloseSidebar={() => setSidebarOpen(false)}
        />
      </ChatWorkspaceContext.Provider>
    </div>
  );
}

export default ChatUIV2;
