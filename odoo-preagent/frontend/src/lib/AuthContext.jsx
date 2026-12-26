import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import * as authApi from "@/lib/authApi";

const AuthContext = createContext(null);

function normalizeRoles(user, token) {
  const raw = user?.roles || authApi.parseJwtPayload(token)?.roles || [];
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map((r) => String(r).trim().replace(/^ROLE_/i, "").toUpperCase()).filter(Boolean))];
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [accessToken, setAccessToken] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore session on boot using stored refresh token (single-flight rotation -> /auth/me)
  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      if (!authApi.getRefreshToken()) {
        if (mounted) setLoading(false);
        return;
      }
      try {
        const tokens = await authApi.refreshOnce();
        const profile = await authApi.fetchMe();
        if (!mounted) return;
        setAccessToken(tokens.accessToken);
        setUser(profile);
      } catch {
        authApi.clearTokens();
        if (!mounted) return;
        setAccessToken(null);
        setUser(null);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  // Listen for 401 unauthorized events dispatched by API interceptors
  useEffect(() => {
    const onUnauthorized = () => {
      authApi.clearTokens();
      setAccessToken(null);
      setUser(null);
    };
    window.addEventListener("auth:unauthorized", onUnauthorized);
    return () => window.removeEventListener("auth:unauthorized", onUnauthorized);
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const tokens = await authApi.login({ email, password });
    const profile = await authApi.fetchMe();
    setAccessToken(tokens.accessToken);
    setUser(profile);
    return profile;
  }, []);

  const signup = useCallback(async ({ email, password, fullName }) => {
    return authApi.signup({ email, password, fullName });
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setAccessToken(null);
    setUser(null);
  }, []);

  const refreshSession = useCallback(async () => {
    const tokens = await authApi.refreshOnce();
    const profile = await authApi.fetchMe();
    setAccessToken(tokens.accessToken);
    setUser(profile);
    return profile;
  }, []);

  const roles = useMemo(() => normalizeRoles(user, accessToken), [user, accessToken]);
  const isAdmin = roles.includes("ADMIN");

  const value = useMemo(
    () => ({
      user,
      roles,
      isAdmin,
      accessToken,
      loading,
      isAuthenticated: Boolean(user),
      login,
      signup,
      logout,
      refreshSession,
      verifyEmail: authApi.verifyEmail,
      resendVerification: authApi.resendVerification,
      forgotPassword: authApi.forgotPassword,
      resetPassword: authApi.resetPassword,
    }),
    [user, roles, isAdmin, accessToken, loading, login, signup, logout, refreshSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
};
