import React, { useEffect, useRef, useState } from "react";
import { ComposerPrimitive, AttachmentPrimitive, useAui, useAuiState } from "@assistant-ui/react";
import { motion, AnimatePresence } from "motion/react";
import { CameraCaptureModal } from "./CameraCaptureModal";
import {
  FileText,
  Image as ImageIcon,
  Camera,
  Box,
  FileArchive,
  File,
  X,
  Plus,
  Loader2,
  AlertCircle,
  Terminal,
  ChevronRight,
  ArrowLeft,
} from "lucide-react";
import { field, ghostButton } from "./surfaces";
import { ERP_COMMANDS } from "./erpCommands";
import { CUBE_PROMPT } from "../../lib/cubeCommand";
import { AuthChatImage } from "../message/AuthChatImage";
import { cn } from "../../lib/utils";

function isImageAttachment(attachment) {
  const type = (attachment?.type || attachment?.contentType || "").toLowerCase();
  const name = (attachment?.name || "").toLowerCase();
  return type.startsWith("image/") || type === "image" || /\.(png|jpe?g|gif|webp|svg)$/.test(name);
}

function useAttachmentPreviewSrc(attachment, enabled) {
  const [previewSrc, setPreviewSrc] = useState("");

  useEffect(() => {
    if (!enabled || !attachment) {
      setPreviewSrc("");
      return;
    }

    if (typeof attachment.url === "string" && attachment.url) {
      setPreviewSrc(attachment.url);
      return;
    }

    if (typeof attachment.content === "string" && attachment.content.startsWith("data:image")) {
      setPreviewSrc(attachment.content);
      return;
    }

    if (Array.isArray(attachment.content)) {
      for (const item of attachment.content) {
        if (item?.type === "image" && item?.image) {
          setPreviewSrc(item.image);
          return;
        }
        if (item?.image_url?.url) {
          setPreviewSrc(item.image_url.url);
          return;
        }
      }
    }

    if (attachment.content?.image) {
      setPreviewSrc(attachment.content.image);
      return;
    }

    if (attachment.file && typeof URL !== "undefined") {
      const objUrl = URL.createObjectURL(attachment.file);
      setPreviewSrc(objUrl);
      return () => {
        URL.revokeObjectURL(objUrl);
      };
    }

    setPreviewSrc("");
  }, [attachment, enabled]);

  return previewSrc;
}

/**
 * Helper to determine file icon and color badge by attachment MIME type or name
 */
function getFileVisual(attachment) {
  const type = (attachment?.type || attachment?.contentType || "").toLowerCase();
  const name = (attachment?.name || "").toLowerCase();

  if (type.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg)$/.test(name)) {
    return {
      Icon: ImageIcon,
      color: "emerald",
      bgClass: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    };
  }
  if (
    type.includes("json") ||
    type.includes("text") ||
    type.includes("csv") ||
    /\.(txt|md|csv|json|py|js|jsx|ts|tsx|html|css)$/.test(name)
  ) {
    return {
      Icon: FileText,
      color: "cyan",
      bgClass: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
    };
  }
  if (/\.(zip|tar|gz|rar|7z)$/.test(name)) {
    return {
      Icon: FileArchive,
      color: "amber",
      bgClass: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    };
  }
  return {
    Icon: File,
    color: "emerald",
    bgClass: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  };
}

/**
 * Format bytes nicely into KB or MB
 */
function formatFileSize(bytes) {
  if (!bytes || typeof bytes !== "number") return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * ComposerAttachmentChip: Official @assistant-ui/elements-composer Attachment Chip
 * Displays staged file kind icon, name, upload progress, size, and remove button.
 */
export function ComposerAttachmentChip({ attachment, showRemove = true, variant = "composer" }) {
  const ctxAttachment = useAuiState((s) => s.attachment);
  const att = attachment ?? ctxAttachment;
  const { Icon, bgClass } = getFileVisual(att);
  const status = att?.status || { type: "complete" };
  const isRunning = status.type === "running";
  const isError = status.type === "incomplete" || status.reason === "error";
  const isImage = isImageAttachment(att);
  const previewSrc = useAttachmentPreviewSrc(att, isImage);

  const dataState = isRunning ? "uploading" : isError ? "error" : "done";
  const sizeText = formatFileSize(att?.size || att?.file?.size);

  if (isImage && previewSrc) {
    if (variant === "message") {
      return (
        <AttachmentPrimitive.Root data-slot="user-image-attachment">
          <AuthChatImage
            src={previewSrc}
            alt={att?.name || "Uploaded image"}
            className="h-28 w-28 sm:h-32 sm:w-32 min-h-0 min-w-0 max-w-none rounded-2xl"
            thumbClassName="h-28 w-28 sm:h-32 sm:w-32 object-cover"
          />
        </AttachmentPrimitive.Root>
      );
    }

    return (
      <AttachmentPrimitive.Root
        data-slot="composer-attachment"
        data-state={dataState}
        className={cn(
          "group relative overflow-hidden rounded-xl border border-sky-border bg-card shadow-2xs transition-all",
          isError && "border-rose-500/40"
        )}
      >
        <AuthChatImage
          src={previewSrc}
          alt={att?.name || "Staged image"}
          compact
          className="border-0 rounded-none"
        />
        {isRunning && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/60 backdrop-blur-[1px]">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-500 dark:text-emerald-400" />
          </div>
        )}
        {showRemove && !isRunning && (
          <AttachmentPrimitive.Remove
            aria-label={`Remove ${att?.name || "image"}`}
            className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full border border-sky-border/80 bg-card/90 text-amber-600 dark:text-amber-400 hover:text-rose-500 shadow-xs transition-colors cursor-pointer"
            title="Remove image"
          >
            <X className="size-3" />
          </AttachmentPrimitive.Remove>
        )}
      </AttachmentPrimitive.Root>
    );
  }

  return (
    <AttachmentPrimitive.Root
      data-slot="composer-attachment"
      data-state={dataState}
      className={cn(
        field,
        "group relative flex items-center gap-2.5 rounded-[14px] py-1.5 ps-1.5 pe-2.5 shadow-2xs max-w-xs transition-all",
        isError && "border-rose-500/40 bg-rose-500/10"
      )}
    >
      {/* Leading Slot: File Kind Icon */}
      <div
        className={cn(
          "flex h-7 w-7 items-center justify-center rounded-lg border shrink-0 text-xs",
          isError ? "bg-rose-500/10 text-rose-400 border-rose-500/20" : bgClass
        )}
      >
        <Icon className="h-3.5 w-3.5" />
      </div>

      {/* Middle Slot: File Name & Meta */}
      <div className="min-w-0 max-w-[140px] flex-1">
        <span className="block truncate text-xs font-semibold text-foreground leading-tight">
          <AttachmentPrimitive.Name />
        </span>
        <span
          className={cn(
            "block truncate text-[10px] leading-tight font-mono",
            isError
              ? "text-rose-400 font-medium"
              : isRunning
              ? "text-emerald-400 animate-pulse"
              : "text-muted-foreground"
          )}
        >
          {isError
            ? status.message || "Upload failed"
            : isRunning
            ? `Uploading ${status.progress ? `${Math.round(status.progress)}%` : "..."}`
            : sizeText || "Ready"}
        </span>
      </div>

      {/* Trailing Slot: Spinner while uploading, Remove button once done, or Alert on error */}
      <div className="shrink-0 flex items-center">
        {!showRemove ? null : isRunning ? (
          <div className="p-1">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
          </div>
        ) : isError ? (
          <div className="p-1 text-rose-400" title="Error uploading attachment">
            <AlertCircle className="h-3.5 w-3.5" />
          </div>
        ) : (
          <AttachmentPrimitive.Remove
            aria-label={`Remove ${attachment?.name || "attachment"}`}
            className={cn(
              ghostButton,
              "size-5 rounded-md hover:bg-muted text-muted-foreground hover:text-rose-400 transition-colors"
            )}
            title="Remove file"
          >
            <X className="size-3" />
          </AttachmentPrimitive.Remove>
        )}
      </div>

      {/* Bottom Edge Progress Bar while uploading */}
      {isRunning && (
        <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-emerald-500/20 overflow-hidden rounded-b-[14px]">
          <div
            className="h-full bg-emerald-400 transition-all duration-300"
            style={{ width: `${Math.max(15, status.progress || 50)}%` }}
          />
        </div>
      )}
    </AttachmentPrimitive.Root>
  );
}

/**
 * ComposerAttachmentsRow: Official list of staged files inside the composer
 */
export function ComposerAttachmentsRow({ className }) {
  return (
    <div
      data-slot="composer-attachments"
      className={cn("empty:hidden flex flex-wrap gap-2 px-1 pt-1", className)}
    >
      <ComposerPrimitive.Attachments>
        {({ attachment }) => <ComposerAttachmentChip attachment={attachment} />}
      </ComposerPrimitive.Attachments>
    </div>
  );
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB

/**
 * Validate image file sizes (5MB limit) and stage them as composer attachments.
 */
async function stageImageFiles(files, aui, getTooLargeMessage, logPrefix) {
  if (!files || files.length === 0) return;

  for (const file of Array.from(files)) {
    if (file.size > MAX_IMAGE_BYTES) {
      alert(getTooLargeMessage(file));
      continue;
    }
    try {
      await aui.composer.addAttachment(file);
    } catch (err) {
      console.warn(`${logPrefix}:`, err);
    }
  }
}

/**
 * Shared image upload picker logic (image types only, 5MB limit).
 */
function useImageUpload(logPrefix = "[AddImageButton] Error adding image") {
  const aui = useAui();
  const inputRef = useRef(null);

  const openImagePicker = () => {
    inputRef.current?.click();
  };

  const handleChange = async (e) => {
    await stageImageFiles(
      e.target.files,
      aui,
      (file) =>
        `Image "${file.name}" exceeds the 5MB limit (${(file.size / (1024 * 1024)).toFixed(1)}MB). Please choose an image up to 5MB.`,
      logPrefix
    );
    e.target.value = "";
  };

  const imageInput = (
    <input
      ref={inputRef}
      type="file"
      accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
      multiple
      className="hidden"
      onChange={handleChange}
      tabIndex={-1}
    />
  );

  return { openImagePicker, imageInput };
}

/**
 * Shared camera capture logic (native camera on mobile via capture, webcam modal on desktop).
 */
function useCameraCapture(logPrefix = "[AddCameraButton]") {
  const aui = useAui();
  const inputRef = useRef(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const openCamera = () => {
    const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);

    if (isMobile) {
      inputRef.current?.click();
    } else {
      setIsModalOpen(true);
    }
  };

  const handleMobileFileChange = async (e) => {
    await stageImageFiles(
      e.target.files,
      aui,
      (file) =>
        `Photo exceeds the 5MB limit (${(file.size / (1024 * 1024)).toFixed(1)}MB). Please choose an image up to 5MB.`,
      `${logPrefix} Error capturing camera photo`
    );
    e.target.value = "";
  };

  const handlePhotoCaptured = async (file) => {
    try {
      await aui.composer.addAttachment(file);
    } catch (err) {
      console.warn(`${logPrefix} Error adding webcam photo:`, err);
    }
  };

  const cameraElements = (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleMobileFileChange}
        tabIndex={-1}
      />
      <CameraCaptureModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onPhotoCaptured={handlePhotoCaptured}
      />
    </>
  );

  return { openCamera, cameraElements };
}

/**
 * AddAttachmentButton: Single ChatGPT/Claude-style + trigger that opens an options menu
 * (Upload photo, Camera, and Quick ERP Commands) above the composer bar.
 */
export function AddAttachmentButton({ className }) {
  const aui = useAui();
  const running = useAuiState((s) => s.thread.isRunning);
  const disabled = useAuiState((s) => s.thread.isDisabled || !s.composer.isEditing);
  const [isOpen, setIsOpen] = useState(false);
  const [menuView, setMenuView] = useState("main");
  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  const { openImagePicker, imageInput } = useImageUpload("[AddAttachmentButton] Error adding image");
  const { openCamera, cameraElements } = useCameraCapture("[AddAttachmentButton]");

  const closeMenu = () => {
    setIsOpen(false);
    setMenuView("main");
  };

  useEffect(() => {
    if (disabled && isOpen) {
      closeMenu();
    }
  }, [disabled, isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        closeMenu();
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        if (menuView === "commands") {
          setMenuView("main");
          return;
        }
        closeMenu();
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, menuView]);

  const handleToggle = () => {
    setIsOpen((prev) => {
      if (prev) {
        setMenuView("main");
        return false;
      }
      setMenuView("main");
      return true;
    });
  };

  const handleChooseCamera = () => {
    closeMenu();
    openCamera();
  };

  const handleChooseUpload = () => {
    closeMenu();
    openImagePicker();
  };

  const handleSelectCommand = (cmd) => {
    try {
      const composer = typeof aui?.composer === "function" ? aui.composer() : aui?.composer;
      composer?.setText?.(cmd.prompt);
    } catch {
      // safe fallback if composer runtime is unmounted
    }
    closeMenu();
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      {/* Persistent hidden inputs & webcam modal so closing menu doesn't unmount them */}
      {imageInput}
      {cameraElements}

      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        disabled={disabled}
        data-slot="composer-attach"
        aria-label="Open composer options"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        title="Add photo, camera, or ERP commands"
        className={cn(
          ghostButton,
          "size-8 rounded-full disabled:pointer-events-none disabled:opacity-30",
          isOpen && "bg-muted/80 text-foreground",
          className
        )}
      >
        <Plus className={cn("size-4 transition-transform duration-150", isOpen && "rotate-45")} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="menu"
            aria-label="Composer options"
            initial={{ opacity: 0, scale: 0.95, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 4 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className={cn(
              "absolute bottom-full left-0 mb-2 z-50 rounded-2xl border border-sky-border/80 bg-card p-1.5 shadow-2xl text-foreground origin-bottom-left max-w-[calc(100vw-2rem)]",
              menuView === "commands" ? "w-72" : "w-56"
            )}
          >
            {menuView === "main" ? (
              <div className="space-y-0.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleChooseUpload}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-left text-foreground hover:bg-muted/70 active:scale-[0.99] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
                >
                  <ImageIcon className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>Upload photo</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={handleChooseCamera}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-left text-foreground hover:bg-muted/70 active:scale-[0.99] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
                >
                  <Camera className="size-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
                  <span>Take photo</span>
                </button>

                <div className="my-1 border-t border-sky-border/50" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setMenuView("commands")}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium text-left text-foreground hover:bg-muted/70 active:scale-[0.99] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Terminal className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span className="truncate">Quick ERP commands</span>
                  </span>
                  <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                </button>
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-1.5 px-1.5 py-1 border-b border-sky-border/40">
                  <button
                    type="button"
                    onClick={() => setMenuView("main")}
                    aria-label="Back to options"
                    className="inline-flex items-center justify-center rounded-lg p-1 text-muted-foreground hover:bg-muted/70 hover:text-foreground transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="size-3.5" />
                  </button>
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    Quick ERP Commands
                  </span>
                </div>

                <div className="p-1 space-y-0.5">
                  {ERP_COMMANDS.map((cmd) => {
                    const CmdIcon = cmd.icon;
                    return (
                      <button
                        key={cmd.prefix}
                        type="button"
                        role="menuitem"
                        onClick={() => handleSelectCommand(cmd)}
                        className="w-full flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-muted/70 active:scale-[0.99] transition-all cursor-pointer group"
                      >
                        <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0 mt-0.5">
                          <CmdIcon className="h-3.5 w-3.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-foreground group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                              {cmd.prefix}
                            </span>
                            <span className="text-[10px] text-muted-foreground font-medium truncate">
                              {cmd.name}
                            </span>
                          </div>
                          <p className="text-[10px] text-muted-foreground truncate leading-tight mt-0.5">
                            {cmd.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * AddImageButton: Dedicated trigger button to select photos / images from gallery or files
 */
export function AddImageButton({ className }) {
  const disabled = useAuiState((s) => s.thread.isDisabled || !s.composer.isEditing);
  const { openImagePicker, imageInput } = useImageUpload();

  return (
    <>
      {imageInput}
      <button
        type="button"
        onClick={openImagePicker}
        disabled={disabled}
        data-slot="composer-image-attach"
        aria-label="Upload photo or image"
        title="Upload photo or image"
        className={cn(
          ghostButton,
          "size-8 text-muted-foreground hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-30",
          className
        )}
      >
        <ImageIcon className="size-4" />
      </button>
    </>
  );
}

/**
 * AddCameraButton: Dedicated trigger button to capture live camera photos.
 * - On Mobile (Phone): Directly triggers the device's native camera viewfinder via HTML5 capture.
 * - On Desktop / Laptop: Opens the in-browser webcam viewfinder modal with live stream and shutter.
 */
export function AddCameraButton({ className }) {
  const disabled = useAuiState((s) => s.thread.isDisabled || !s.composer.isEditing);
  const { openCamera, cameraElements } = useCameraCapture();

  return (
    <>
      {cameraElements}
      <button
        type="button"
        onClick={openCamera}
        disabled={disabled}
        data-slot="composer-camera-attach"
        aria-label="Take photo with camera"
        title="Take photo with camera (phone camera or webcam)"
        className={cn(
          ghostButton,
          "size-8 text-muted-foreground hover:text-cyan-400 hover:bg-cyan-500/10 transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-30",
          className
        )}
      >
        <Camera className="size-4" />
      </button>
    </>
  );
}

export default ComposerAttachmentsRow;
