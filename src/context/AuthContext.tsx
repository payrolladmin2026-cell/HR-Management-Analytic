import React, { createContext, useContext, useState } from 'react';
import { AuthUser } from '../types/housing';
import { getStoredSession, saveSession, StoredSession } from '../services/storage';
import { loginGas, logoutGas } from '../services/gasApi';

interface AuthCtx {
  session: StoredSession | null;
  user: AuthUser | null;
  isCloudMode: boolean;
  loginCloud: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  canEdit: boolean;
  isAdmin: boolean;
  canAccessWilayah: (kode: string) => boolean;
}

const AuthContext = createContext<AuthCtx>({
  session: null,
  user: null,
  isCloudMode: false,
  loginCloud: async () => ({ ok: false }),
  logout: async () => {},
  canEdit: false,
  isAdmin: false,
  canAccessWilayah: () => false,
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<StoredSession | null>(() => {
    const saved = getStoredSession();
    if (saved?.mode === 'local') { saveSession(null); return null; }
    return saved;
  });

  const loginCloud = async (username: string, password: string) => {
    const res = await loginGas(username, password);
    if (!res.ok || !res.token || !res.user) {
      return { ok: false, error: res.error || 'Login gagal. Periksa koneksi & deployment Code.gs.' };
    }
    const next: StoredSession = {
      token: res.token,
      user: res.user,
      expiresAt: res.expiresAt || new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      mode: 'cloud',
    };
    setSession(next);
    saveSession(next);
    return { ok: true };
  };

  const logout = async () => {
    if (session?.mode === 'cloud' && session.token) {
      void logoutGas(session.token);
    }
    setSession(null);
    saveSession(null);
  };

  const user = session?.user ?? null;
  const isCloudMode = session?.mode === 'cloud';
  const isAdmin = user?.role === 'Admin';
  const canEdit = Boolean(user && user.role !== 'Viewer');

  const canAccessWilayah = (kode: string) => {
    if (!user) return false;
    const role = String(user.role).toUpperCase();
    if (['ADMIN', 'HRPA', 'HROPS'].includes(role)) return true;
    if (role !== 'KTU') return false;
    const raw = String(user.wilayah_akses || '').trim();
    if (!raw || raw.toUpperCase() === 'ALL') return false;
    const allowed = raw.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean);
    return allowed.includes(kode.trim().toUpperCase());
  };

  return (
    <AuthContext.Provider
      value={{ session, user, isCloudMode, loginCloud, logout, canEdit, isAdmin, canAccessWilayah }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
