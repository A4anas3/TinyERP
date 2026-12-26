import React from "react";
import { useNavigate } from "react-router-dom";
import { FolderOpen, LogOut, Shield, User } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";

export function UserProfileMenu({ onOpenWorkspace }) {
  const navigate = useNavigate();
  const { user, isAdmin, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const displayName = user?.fullName || user?.email?.split("@")[0] || "User";

  return (
    <div className="border-t border-border p-3 space-y-1.5">
      <button
        type="button"
        onClick={() => {
          onOpenWorkspace?.();
          navigate("/c/files");
        }}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors cursor-pointer"
      >
        <FolderOpen className="h-3.5 w-3.5 shrink-0" />
        <span>Files &amp; Reports</span>
      </button>

      <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            {isAdmin ? <Shield className="h-4 w-4" /> : <User className="h-4 w-4" />}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-foreground">{displayName}</p>
            <p className="truncate text-[10px] text-muted-foreground">{user?.email || ""}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          title="Sign out"
          aria-label="Sign out"
          className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
