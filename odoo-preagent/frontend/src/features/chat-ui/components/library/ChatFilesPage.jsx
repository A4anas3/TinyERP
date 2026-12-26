import React, { useCallback, useEffect, useRef, useState } from "react";
import { conversationPath } from "../../lib/chatUrls.js";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Menu,
  Search,
  X,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import PageMeta from "@/components/PageMeta";
import aiApi from "@/lib/aiApi";
import { saveBlobFile, isIosBrowser } from "@/lib/downloadHelper";
import { fetchUserFiles } from "@/services/chatService";
import { AuthChatImage } from "../message/AuthChatImage";
import { cn } from "../../lib/utils";

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatShortDate(iso) {
  if (!iso) return "";
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "";
    return dt.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

const PAGE_SIZE = 20;

/**
 * Clean read-only Documents & Images workspace page (no delete actions, lazy on-click previews, paginated).
 */
export default function ChatFilesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialKind = searchParams.get("kind") === "image" ? "image" : "pdf";
  const [activeKind, setActiveKind] = useState(initialKind);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState("");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    if (!mobileSidebarOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMobileSidebarOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileSidebarOpen]);

  useEffect(() => {
    const k = searchParams.get("kind");
    if ((k === "image" || k === "pdf") && k !== activeKind) {
      setActiveKind(k);
      setPage(1);
    }
  }, [searchParams, activeKind]);

  useEffect(() => {
    if (searchInput === debouncedQuery) return undefined;
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput, debouncedQuery]);

  const loadFiles = useCallback(async () => {
    const reqId = ++requestSeqRef.current;
    setLoading(true);
    try {
      const res = await fetchUserFiles({
        kind: activeKind,
        q: debouncedQuery,
        page,
        limit: PAGE_SIZE,
      });
      if (reqId !== requestSeqRef.current) return;
      const fetchedItems = Array.isArray(res?.items) ? res.items : [];
      const apiTotal = Number(res?.total);
      const resolvedTotal =
        Number.isFinite(apiTotal) && apiTotal > 0 ? apiTotal : fetchedItems.length;
      setItems(fetchedItems);
      setTotal(resolvedTotal);
    } catch {
      if (reqId !== requestSeqRef.current) return;
      setItems([]);
      setTotal(0);
    } finally {
      if (reqId === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [activeKind, debouncedQuery, page]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  useEffect(() => {
    if (!loading && page > totalPages) {
      setPage(totalPages);
    }
  }, [loading, page, totalPages]);

  const visibleItems =
    items.length > PAGE_SIZE
      ? items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
      : items;

  const selectCategory = (kind) => {
    setActiveKind(kind);
    setPage(1);
    setSearchParams({ kind });
    setMobileSidebarOpen(false);
  };

  const handleOpenChat = (sessionId) => {
    if (!sessionId) {
      navigate("/c");
      return;
    }
    try {
      sessionStorage.setItem("tinyerp_chat_active_conv", sessionId);
    } catch {
      // ignore
    }
    navigate(conversationPath(sessionId));
  };

  const handleDownloadPdf = async (item) => {
    if (!item?.url || downloadingId === item.artifact_id) return;
    const iosWindow = isIosBrowser() ? window.open("", "_blank") : null;
    setDownloadingId(item.artifact_id);
    try {
      const resp = await aiApi.get(item.url, { responseType: "blob" });
      const blob = resp?.data;
      if (blob instanceof Blob && blob.size > 0) {
        const safeName = (item.name || "TinyERP_Document").replace(/[^\w.-]+/g, "_");
        const filename = safeName.toLowerCase().endsWith(".pdf") ? safeName : `${safeName}.pdf`;
        await saveBlobFile(blob, filename, "application/pdf", iosWindow);
      } else if (iosWindow && !iosWindow.closed) {
        iosWindow.close();
      }
    } catch {
      if (iosWindow && !iosWindow.closed) {
        iosWindow.close();
      }
    } finally {
      setDownloadingId("");
    }
  };

  const headingLabel = activeKind === "image" ? "Images" : "Documents";

  const renderSidebarContent = (isDrawer = false) => (
    <div className="p-4 space-y-5">
      {/* Top Back Action (+ Close button in mobile drawer) */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setMobileSidebarOpen(false);
            navigate("/c");
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-sky-border bg-muted/40 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-muted/70 transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
          <span>Back to Chat</span>
        </button>

        {isDrawer && (
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-border bg-muted/30 text-muted-foreground hover:bg-muted/70 hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Search Box */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
        <input
          type="text"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search"
          aria-label="Search files and images"
          className="w-full rounded-xl border border-sky-border bg-muted/30 py-2 pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
      </div>

      {/* Files Group */}
      <div className="space-y-1.5">
        <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
          Files
        </p>
        <button
          type="button"
          onClick={() => selectCategory("pdf")}
          className={cn(
            "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
            activeKind === "pdf"
              ? "bg-muted/70 border border-sky-border text-slate-900 dark:text-emerald-300 font-semibold"
              : "text-muted-foreground hover:bg-muted/40 hover:text-foreground"
          )}
        >
          <FileText className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>Documents</span>
        </button>
      </div>

      {/* Media Group */}
      <div className="space-y-1.5">
        <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
          Media
        </p>
        <button
          type="button"
          onClick={() => selectCategory("image")}
          className={cn(
            "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
            activeKind === "image"
              ? "bg-muted/70 border border-sky-border text-slate-900 dark:text-cyan-300 font-semibold"
              : "text-muted-foreground hover:bg-muted/40 hover:text-foreground"
          )}
        >
          <ImageIcon className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
          <span>Images</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-background text-foreground flex flex-col md:flex-row">
      <PageMeta
        title={`${headingLabel} | TinyERP Copilot`}
        description="View your saved ERP chat attachments and generated PDF reports."
      />

      {/* Mobile Top Bar with Hamburger Menu */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-sky-border bg-card/95 backdrop-blur-md px-4 py-3 md:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileSidebarOpen}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-border bg-muted/40 text-primary hover:bg-muted/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-primary">{headingLabel}</p>
            <p className="truncate text-[11px] text-muted-foreground">ERP workspace</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate("/c")}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-border bg-muted/40 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-muted/70 transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
          <span>Chat</span>
        </button>
      </header>

      {/* Mobile Slide-Over Navigation Drawer */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            <motion.button
              type="button"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setMobileSidebarOpen(false)}
              className="fixed inset-0 cursor-default bg-foreground/20 backdrop-blur-[2px]"
              aria-label="Close navigation menu"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="relative z-10 flex h-full w-[280px] max-w-[85vw] flex-col justify-between overflow-y-auto border-r border-sky-border bg-card shadow-xl"
              aria-label="Workspace navigation"
            >
              {renderSidebarContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Desktop Left Category Sidebar (Unchanged on md+) */}
      <aside className="hidden md:flex md:w-64 shrink-0 border-r border-sky-border bg-card flex-col justify-between">
        {renderSidebarContent(false)}
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-4 sm:p-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-primary">{headingLabel}</h1>
              <p className="mt-1 text-xs text-muted-foreground">
                {loading
                  ? "Loading saved items..."
                  : `${total} saved ${activeKind === "image" ? "image" : "document"}${total === 1 ? "" : "s"} linked exclusively to your chats`}
              </p>
            </div>
          </div>

          {/* Skeleton Grid while loading */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-56 rounded-2xl border border-sky-border bg-muted/40 animate-pulse p-3 flex flex-col justify-between"
                >
                  <div className="h-36 w-full rounded-xl bg-muted/70" />
                  <div className="space-y-2 pt-2">
                    <div className="h-3 w-3/4 rounded bg-muted/70" />
                    <div className="h-2.5 w-1/2 rounded bg-muted/70" />
                  </div>
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-sky-border bg-card p-10 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-sky-border bg-muted/40">
                {activeKind === "image" ? (
                  <ImageIcon className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
                ) : (
                  <FileText className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                )}
              </div>
              <p className="text-sm font-semibold text-primary">
                {debouncedQuery
                  ? `No ${headingLabel.toLowerCase()} match "${debouncedQuery}"`
                  : `No saved ${headingLabel.toLowerCase()} yet`}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {activeKind === "image"
                  ? "Images uploaded in your ERP chats will appear here automatically."
                  : "PDF guides and reports generated in your chats will appear here automatically."}
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {visibleItems.map((item) => {
                  const sizeText = formatFileSize(item.size_bytes);
                  const dateText = formatShortDate(item.created_at);

                  if (item.kind === "image") {
                    return (
                      <div
                        key={item.artifact_id}
                        className="flex flex-col justify-between overflow-hidden rounded-2xl border border-sky-border bg-card p-3 shadow-2xs transition-colors hover:border-cyan-500/40"
                      >
                        <div className="flex justify-center">
                          <AuthChatImage
                            src={item.url}
                            alt={item.name}
                            className="w-full max-w-full rounded-xl"
                            thumbClassName="h-44 w-full object-cover"
                          />
                        </div>

                        <div className="mt-3 space-y-2">
                          <p
                            title={item.name}
                            className="truncate text-xs font-semibold text-slate-900 dark:text-cyan-300"
                          >
                            {item.name}
                          </p>
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-amber-700 dark:text-amber-400">
                            <span className="min-w-0 truncate">{[sizeText, dateText].filter(Boolean).join(" • ") || "Image"}</span>
                            <button
                              type="button"
                              onClick={() => handleOpenChat(item.session_id)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-border bg-muted/40 px-2 py-1 text-[11px] font-sans font-medium text-emerald-700 dark:text-emerald-400 hover:bg-muted/70 transition-colors cursor-pointer"
                              title="Open original chat"
                            >
                              <ExternalLink className="h-3 w-3" />
                              <span>Chat</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  const isDownloading = downloadingId === item.artifact_id;
                  return (
                    <div
                      key={item.artifact_id}
                      className="flex flex-col justify-between overflow-hidden rounded-2xl border border-sky-border bg-card p-4 shadow-2xs transition-colors hover:border-emerald-500/40"
                    >
                      <div>
                        <div className="mb-3 flex h-24 items-center justify-center rounded-xl border border-sky-border/60 bg-muted/30">
                          <div className="flex flex-col items-center gap-1.5">
                            <FileText className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
                            {item.pages ? (
                              <span className="rounded-md border border-sky-border/60 bg-card px-1.5 py-0.5 text-[10px] font-mono text-amber-700 dark:text-amber-400">
                                {item.pages} {item.pages === 1 ? "page" : "pages"}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <p
                          title={item.name}
                          className="line-clamp-2 text-xs font-semibold leading-snug text-slate-900 dark:text-emerald-300"
                        >
                          {item.name}
                        </p>
                        <p className="mt-1 text-[11px] font-mono text-amber-700 dark:text-amber-400">
                          {[sizeText, dateText].filter(Boolean).join(" • ") || "PDF Document"}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center gap-2 pt-2 border-t border-sky-border/40">
                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={() => handleDownloadPdf(item)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-sky-border bg-muted/40 px-2.5 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-muted/70 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {isDownloading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Download className="h-3.5 w-3.5" />
                          )}
                          <span>{isDownloading ? "Downloading..." : "Download"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenChat(item.session_id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-border bg-muted/40 px-2.5 py-1.5 text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:bg-muted/70 transition-colors cursor-pointer"
                          title="Open original chat"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Chat</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination Controls */}
              {total > PAGE_SIZE && (
                <nav
                  aria-label="Pagination"
                  className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-sky-border/50 pt-4 text-xs"
                >
                  <span
                    aria-live="polite"
                    className="font-mono text-amber-700 dark:text-amber-400"
                  >
                    Page {page} of {totalPages} ({total} total)
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1 || loading}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-sky-border bg-card px-3 py-1.5 font-medium text-slate-900 dark:text-cyan-400 hover:bg-muted/50 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-card cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Previous</span>
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages || loading}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-sky-border bg-card px-3 py-1.5 font-medium text-slate-900 dark:text-emerald-400 hover:bg-muted/50 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-card cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </nav>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
