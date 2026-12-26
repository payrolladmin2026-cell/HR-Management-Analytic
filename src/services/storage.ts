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

export function loadCachedDb(): AppDatabase | null {
  try {
    const raw = localStorage.getItem(APP_CONFIG.STORAGE_KEYS.CACHE_DB);
    return raw ? (JSON.parse(raw) as AppDatabase) : null;
  } catch {
    return null;
  }
}

export function saveCachedDb(db: AppDatabase) {
  try {
    localStorage.setItem(APP_CONFIG.STORAGE_KEYS.CACHE_DB, JSON.stringify(db));
  } catch { /* ignore quota */ }
}

export function loadDraftQueue(): DraftChange[] {
  try {
    const raw = localStorage.getItem(APP_CONFIG.STORAGE_KEYS.DRAFT_QUEUE);
    return raw ? (JSON.parse(raw) as DraftChange[]) : [];
  } catch {
    return [];
  }
}

export function saveDraftQueue(queue: DraftChange[]) {
  try {
    localStorage.setItem(APP_CONFIG.STORAGE_KEYS.DRAFT_QUEUE, JSON.stringify(queue));
  } catch { /* ignore */ }
}

export function loadShowTrial(): boolean {
  try {
    const v = localStorage.getItem(APP_CONFIG.STORAGE_KEYS.SHOW_TRIAL);
    return v === null ? true : v === 'true';
  } catch {
    return true;
  }
}

export function saveShowTrial(val: boolean) {
  try {
    localStorage.setItem(APP_CONFIG.STORAGE_KEYS.SHOW_TRIAL, String(val));
  } catch { /* ignore */ }
}

export function clearAllLocalCache() {
  try {
    Object.values(APP_CONFIG.STORAGE_KEYS).forEach((k) => {
      if (k !== APP_CONFIG.STORAGE_KEYS.THEME && k !== APP_CONFIG.STORAGE_KEYS.GAS_URL) {
        localStorage.removeItem(k);
      }
    });
  } catch { /* ignore */ }
}
