import axios from "axios";
import { clearTokens, getAccessToken, getRefreshToken, refreshOnce } from "@/lib/authApi";

export const AI_BASE_URL = (import.meta.env.VITE_AI_BASE_URL || "http://localhost:8000").replace(/\/$/, "");

const aiApi = axios.create({ baseURL: AI_BASE_URL });

aiApi.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

aiApi.interceptors.response.use(
  (res) => res,
  async (err) => {
    const originalRequest = err.config || {};
    if (err.response?.status === 401 && !originalRequest._retried && getRefreshToken()) {
      originalRequest._retried = true;
      try {
        const tokens = await refreshOnce();
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${tokens.accessToken}`;
        return aiApi(originalRequest);
      } catch {
        clearTokens();
        window.dispatchEvent(new CustomEvent("auth:unauthorized", { detail: { mode: "login" } }));
      }
    } else if (err.response?.status === 401) {
      window.dispatchEvent(new CustomEvent("auth:unauthorized", { detail: { mode: "login" } }));
    }
    return Promise.reject(err);
  }
);

export default aiApi;
