function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export const env = {
  authApiBaseUrl: stripTrailingSlash(
    import.meta.env.VITE_AUTH_API_BASE_URL?.trim() || 'http://localhost:8081',
  ),
  apiBaseUrl: stripTrailingSlash(
    import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:8082',
  ),
  googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '',
  isDev: import.meta.env.DEV,
} as const;

export function resolveApiUrl(pathOrUrl: string, origin: 'school' | 'auth' = 'school'): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const base = origin === 'auth' ? env.authApiBaseUrl : env.apiBaseUrl;
  const normalizedPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${base}${normalizedPath}`;
}
