/**
 * Standalone odoo-Auth microservice client (Java Spring Boot, port 8081, RS256 JWT + rotating refresh).
 *
 * Follows /workspace/AUTH-README.md:
 * - Access token stored in memory (15-min TTL)
 * - Refresh token stored in sessionStorage (survives reload in same tab, avoids multi-tab reuse race)
 * - Single-flight refresh lock so concurrent 401s never send the same refresh token twice
 */

export const AUTH_BASE_URL = (
  import.meta.env?.VITE_AUTH_URL ||
  import.meta.env?.VITE_AUTH_API_BASE_URL ||
  "http://localhost:8081"
).replace(/\/$/, "");

const REFRESH_STORAGE_KEY = "tinyerp_auth_refresh_token";
const USER_STORAGE_KEY = "tinyerp_auth_user_cache";

let accessToken = null;
let refreshToken = readStoredRefreshToken();
let refreshPromise = null;

function readStoredRefreshToken() {
  try {
    return typeof window !== "undefined" ? window.sessionStorage.getItem(REFRESH_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

function writeStoredRefreshToken(token) {
  try {
    if (typeof window === "undefined") return;
    if (token) window.sessionStorage.setItem(REFRESH_STORAGE_KEY, token);
    else window.sessionStorage.removeItem(REFRESH_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getAccessToken() {
  return accessToken;
}

export function getRefreshToken() {
  return refreshToken || readStoredRefreshToken();
}

export function setTokens(tokens) {
  if (!tokens) return;
  if (tokens.accessToken) accessToken = tokens.accessToken;
  if (tokens.refreshToken) {
    refreshToken = tokens.refreshToken;
    writeStoredRefreshToken(tokens.refreshToken);
  }
}

export function clearTokens() {
  accessToken = null;
  refreshToken = null;
  writeStoredRefreshToken(null);
  try {
    if (typeof window !== "undefined") window.sessionStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function cacheUserProfile(user) {
  try {
    if (typeof window === "undefined") return;
    if (user) window.sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    else window.sessionStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function parseJwtPayload(token) {
  if (!token || typeof token !== "string") return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

async function parseError(res) {
  const retryAfter = res.headers.get("Retry-After");
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  const err = new Error(body?.message || body?.detail || `Request failed (${res.status})`);
  err.status = res.status;
  err.data = body;
  err.fieldErrors = body?.fieldErrors || null;
  err.retryAfter = retryAfter ? Number(retryAfter) : null;
  return err;
}

async function authPost(path, payload) {
  const res = await fetch(`${AUTH_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });
  if (res.status === 204) return null;
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function signup({ email, password, fullName }) {
  return authPost("/auth/signup", {
    email: String(email || "").trim().toLowerCase(),
    password,
    fullName: fullName ? String(fullName).trim() : undefined,
  });
}

export async function login({ email, password }) {
  const tokens = await authPost("/auth/login", {
    email: String(email || "").trim().toLowerCase(),
    password,
  });
  setTokens(tokens);
  return tokens;
}

export async function verifyEmail(token) {
  return authPost("/auth/verify-email", { token });
}

export async function resendVerification(email) {
  return authPost("/auth/resend-verification", {
    email: String(email || "").trim().toLowerCase(),
  });
}

export async function forgotPassword(email) {
  return authPost("/auth/forgot-password", {
    email: String(email || "").trim().toLowerCase(),
  });
}

export async function resetPassword({ token, newPassword }) {
  return authPost("/auth/reset-password", { token, newPassword });
}

/**
 * Single-flight refresh token rotation.
 * ALWAYS saves the newest refreshToken before resolving so an old token is never reused.
 */
export async function refreshOnce() {
  const tokenToUse = getRefreshToken();
  if (!tokenToUse) {
    clearTokens();
    const err = new Error("No refresh token available");
    err.status = 401;
    throw err;
  }

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const tokens = await authPost("/auth/refresh", { refreshToken: tokenToUse });
        setTokens(tokens);
        return tokens;
      } catch (err) {
        clearTokens();
        throw err;
      }
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export async function fetchMe(retried = false) {
  if (!accessToken) {
    const err = new Error("Not authenticated");
    err.status = 401;
    throw err;
  }
  const res = await fetch(`${AUTH_BASE_URL}/auth/me`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (res.status === 401 && !retried && getRefreshToken()) {
    await refreshOnce();
    return fetchMe(true);
  }
  if (!res.ok) throw await parseError(res);
  const user = await res.json();
  cacheUserProfile(user);
  return user;
}

export async function logout() {
  const tokenToRevoke = getRefreshToken();
  clearTokens();
  if (tokenToRevoke) {
    await fetch(`${AUTH_BASE_URL}/auth/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: tokenToRevoke }),
    }).catch(() => {});
  }
}

/**
 * Authenticated fetch wrapper with automatic single-flight 401 refresh + single retry.
 */
export async function authFetch(url, options = {}, retried = false) {
  const headers = new Headers(options.headers || {});
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, { ...options, headers });

  if (res.status === 401 && !retried && getRefreshToken()) {
    try {
      await refreshOnce();
      return authFetch(url, options, true);
    } catch {
      clearTokens();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("auth:unauthorized", { detail: { mode: "login" } }));
      }
    }
  }
  return res;
}
