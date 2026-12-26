import React from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import AppShell from "@/components/AppShell";
import { ChatUIV2 } from "@/features/chat-ui";
import ChatFilesPage from "@/features/chat-ui/components/library/ChatFilesPage";
import LoginPage from "@/pages/LoginPage";
import SignupPage from "@/pages/SignupPage";
import {
  ForgotPasswordPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from "@/pages/AuthUtilityPages";
import OrdersPage from "@/pages/OrdersPage";
import AdminDashboardPage from "@/pages/AdminDashboardPage";

function RequireAuth({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-background text-muted-foreground">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-primary" />
        <span className="text-sm font-medium">Checking session...</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children;
}

export default function App() {
  return (
    <Routes>
      {/* Public odoo-Auth routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* Authenticated ERP routes */}
      <Route
        path="/"
        element={
          <RequireAuth>
            <AppShell fullHeight>
              <ChatUIV2 />
            </AppShell>
          </RequireAuth>
        }
      />
      <Route
        path="/c"
        element={
          <RequireAuth>
            <AppShell fullHeight>
              <ChatUIV2 />
            </AppShell>
          </RequireAuth>
        }
      />
      <Route
        path="/c/files"
        element={
          <RequireAuth>
            <AppShell>
              <ChatFilesPage />
            </AppShell>
          </RequireAuth>
        }
      />
      <Route
        path="/c/:conversationId"
        element={
          <RequireAuth>
            <AppShell fullHeight>
              <ChatUIV2 />
            </AppShell>
          </RequireAuth>
        }
      />
      <Route
        path="/orders"
        element={
          <RequireAuth>
            <AppShell>
              <OrdersPage />
            </AppShell>
          </RequireAuth>
        }
      />
      <Route
        path="/admin"
        element={
          <RequireAuth>
            <AppShell>
              <AdminDashboardPage />
            </AppShell>
          </RequireAuth>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
