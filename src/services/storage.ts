import { APP_CONFIG } from '../config/appConfig';
import { AppDatabase, AuthUser, DraftChange } from '../types/housing';

export interface StoredSession {
  token: string;
  user: AuthUser;
  expiresAt: string;
  mode: 'cloud' | 'local';
}

export function getSavedTheme(): 'light' | 'dark' {
  try {
    const t = localStorage.getItem(APP_CONFIG.STORAGE_KEYS.THEME);
    if (t === 'dark' || t === 'light') return t;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: 'light' | 'dark') {
  try {
    localStorage.setItem(APP_CONFIG.STORAGE_KEYS.THEME, theme);
  } catch { /* ignore */ }
}

export function getGasUrl(): string {
  try {
    const saved = localStorage.getItem(APP_CONFIG.STORAGE_KEYS.GAS_URL);
    return (saved && saved.trim()) ? saved.trim() : APP_CONFIG.DEFAULT_GAS_URL;
  } catch {
    return APP_CONFIG.DEFAULT_GAS_URL;
  }
}

export function saveGasUrl(url: string) {
  try {
    if (url.trim()) {
      localStorage.setItem(APP_CONFIG.STORAGE_KEYS.GAS_URL, url.trim());
    } else {
      localStorage.removeItem(APP_CONFIG.STORAGE_KEYS.GAS_URL);
    }
  } catch { /* ignore */ }
}

export function getStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(APP_CONFIG.STORAGE_KEYS.SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() < Date.now()) {
      localStorage.removeItem(APP_CONFIG.STORAGE_KEYS.SESSION);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveSession(session: StoredSession | null) {
  try {
    if (!session) localStorage.removeItem(APP_CONFIG.STORAGE_KEYS.SESSION);
    else localStorage.setItem(APP_CONFIG.STORAGE_KEYS.SESSION, JSON.stringify(session));
  } catch { /* ignore */ }
}

function scopedStorageKey(baseKey: string, scope: string): string {
  const normalizedScope = String(scope || 'anonymous').trim() || 'anonymous';
  return `${baseKey}::${encodeURIComponent(normalizedScope)}`;
}

export function getUserStorageScope(user: AuthUser | null | undefined): string {
  if (!user) return 'anonymous';

  const identity = String(user.user_id || user.username || 'unknown')
    .trim()
    .toLowerCase();

  const role = String(user.role || 'unknown')
    .trim()
    .toUpperCase();

  const wilayah = String(user.wilayah_akses || '')
    .split(',')
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean)
    .sort()
    .join(',') || 'NONE';

  return JSON.stringify([identity, role, wilayah]);
}

export function loadCachedDb(scope: string): AppDatabase | null {
  try {
    const key = scopedStorageKey(APP_CONFIG.STORAGE_KEYS.CACHE_DB, scope);
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as AppDatabase) : null;
  } catch {
    return null;
  }
}

export function saveCachedDb(db: AppDatabase, scope: string) {
  try {
    const key = scopedStorageKey(APP_CONFIG.STORAGE_KEYS.CACHE_DB, scope);
    localStorage.setItem(key, JSON.stringify(db));
  } catch { /* ignore quota */ }
}

export function loadDraftQueue(scope: string): DraftChange[] {
  try {
    const key = scopedStorageKey(APP_CONFIG.STORAGE_KEYS.DRAFT_QUEUE, scope);
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as DraftChange[]) : [];
  } catch {
    return [];
  }
}

export function saveDraftQueue(queue: DraftChange[], scope: string) {
  try {
    const key = scopedStorageKey(APP_CONFIG.STORAGE_KEYS.DRAFT_QUEUE, scope);
    localStorage.setItem(key, JSON.stringify(queue));
  } catch { /* ignore */ }
}

export function loadShowTrial(scope: string): boolean {
  try {
    const key = scopedStorageKey(APP_CONFIG.STORAGE_KEYS.SHOW_TRIAL, scope);
    const value = localStorage.getItem(key);
    return value === null ? true : value === 'true';
  } catch {
    return true;
  }
}

export function saveShowTrial(val: boolean, scope: string) {
  try {
    const key = scopedStorageKey(APP_CONFIG.STORAGE_KEYS.SHOW_TRIAL, scope);
    localStorage.setItem(key, String(val));
  } catch { /* ignore */ }
}

export function clearAllLocalCache() {
  try {
    const preservedKeys = [
      APP_CONFIG.STORAGE_KEYS.THEME,
      APP_CONFIG.STORAGE_KEYS.GAS_URL,
      APP_CONFIG.STORAGE_KEYS.DRAFT_QUEUE,
    ];

    const knownKeys = Object.values(APP_CONFIG.STORAGE_KEYS).map(String);

    const scopedPrefixes = [
      `${APP_CONFIG.STORAGE_KEYS.CACHE_DB}::`,
      `${APP_CONFIG.STORAGE_KEYS.SHOW_TRIAL}::`,
    ];

    const keysToRemove: string[] = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || preservedKeys.includes(key)) continue;

      if (
        knownKeys.includes(key) ||
        scopedPrefixes.some((prefix) => key.startsWith(prefix))
      ) {
        keysToRemove.push(key);
      }
    }

    keysToRemove.forEach((key) => localStorage.removeItem(key));
  } catch { /* ignore */ }
}
