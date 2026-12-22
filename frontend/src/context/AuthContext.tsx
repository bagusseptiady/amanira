import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { api } from '../api/client';
import { SYSTEM_ADMIN_ROLE, type AdminUser, type LoginResponse } from '../api/types';
import { detectTenant } from '../lib/tenant';

const STORAGE_KEY = 'amanira.auth';

interface AuthState {
  token: string;
  expiresAt: string;
  user: AdminUser;
}

interface AuthContextValue {
  user: AdminUser | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<AdminUser>;
  loginDemo: (role: 'bendahara' | 'ketua', mosqueSlug?: string) => Promise<AdminUser>;
  logout: () => void;
  updateUser: (user: AdminUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Sessions are stored per origin (localStorage), so each mosque subdomain and the central
 * host already have separate storage. As an extra guard, only accept a stored session if it
 * matches the current host tenancy: Admin Sistem on the central host, mosque pengurus on
 * their own mosque subdomain, anything in local development mode.
 */
function sessionAllowedOnHost(user: AdminUser): boolean {
  const tenant = detectTenant();
  if (tenant.mode === 'central') return user.role === SYSTEM_ADMIN_ROLE;
  if (tenant.mode === 'mosque') return user.role !== SYSTEM_ADMIN_ROLE && user.mosqueSlug === tenant.slug;
  return true;
}

function readStoredAuth(): AuthState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthState;
    if (!parsed?.token || !parsed?.user || !parsed?.expiresAt) return null;
    if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    if (!sessionAllowedOnHost(parsed.user)) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState | null>(() => readStoredAuth());

  const establishSession = useCallback((res: LoginResponse) => {
    if (!sessionAllowedOnHost(res.user)) {
      throw new Error('Akun ini tidak dapat digunakan untuk masuk melalui alamat portal ini.');
    }
    const next: AuthState = { token: res.token, expiresAt: res.expiresAt, user: res.user };
    setAuth(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    return res.user;
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.post<LoginResponse>('/admin/login', { email, password });
      return establishSession(res);
    },
    [establishSession],
  );

  // Passwordless read-only demo session. Only the public demo tenant accounts can sign in
  // through this endpoint; the API rejects every write from a demo session.
  const loginDemo = useCallback(
    async (role: 'bendahara' | 'ketua', mosqueSlug?: string) => {
      const res = await api.post<LoginResponse>('/demo/login', { role, mosqueSlug: mosqueSlug ?? null });
      return establishSession(res);
    },
    [establishSession],
  );

  const logout = useCallback(() => {
    setAuth(null);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const updateUser = useCallback((user: AdminUser) => {
    setAuth((prev) => {
      if (!prev) return prev;
      const next: AuthState = { ...prev, user };
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: auth?.user ?? null,
      token: auth?.token ?? null,
      isAuthenticated: !!auth,
      login,
      loginDemo,
      logout,
      updateUser,
    }),
    [auth, login, loginDemo, logout, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
