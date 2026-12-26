function stripTrailingSlash(url) {
  return url.replace(/\/+$/, '');
}

export const env = {
  authApiBaseUrl: stripTrailingSlash(
    import.meta.env.VITE_AUTH_API_BASE_URL?.trim() || 'http://localhost:8081',
  ),
  apiBaseUrl: stripTrailingSlash(
    import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:8082',
  ),
  tinyAiBaseUrl: stripTrailingSlash(
    import.meta.env.VITE_TINYAI_BASE_URL?.trim() || 'http://localhost:8000',
  ),
  googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '',
  isDev: import.meta.env.DEV,
};

export function resolveApiUrl(pathOrUrl, origin = 'school') {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const bases = { auth: env.authApiBaseUrl, tinyai: env.tinyAiBaseUrl };
  const base = bases[origin] ?? env.apiBaseUrl;
  const normalizedPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${base}${normalizedPath}`;
}
