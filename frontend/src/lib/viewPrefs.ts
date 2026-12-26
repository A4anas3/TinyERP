/**
 * Stores ONLY non-sensitive UI view preferences (e.g., list vs kanban, page size, sort).
 * Never store tokens, PII, or business records here.
 */
const PREFIX = 'fg:pref:';

export function readViewPref<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(`${PREFIX}${key}`);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeViewPref<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(`${PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
