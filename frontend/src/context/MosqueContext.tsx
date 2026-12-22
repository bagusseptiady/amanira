import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { ApiError, api, errorMessage } from '../api/client';
import type { MosqueSummary } from '../api/types';
import { detectTenant, type TenantMode } from '../lib/tenant';

const STORAGE_KEY = 'amanira.mosque';
const DEFAULT_SLUG = 'al-ikhlas';
const TENANT_NOT_FOUND_MESSAGE = 'Portal masjid tidak ditemukan. Periksa kembali alamat subdomain Anda.';

interface MosqueContextValue {
  mosques: MosqueSummary[];
  loading: boolean;
  error: string | null;
  activeSlug: string;
  activeMosque: MosqueSummary | null;
  setActiveSlug: (slug: string) => void;
  reload: () => void;
  /** Host-based tenancy resolved from window.location.hostname. */
  tenantMode: TenantMode;
  tenantRootDomain: string;
  tenantSlug: string | null;
  /** True on a mosque subdomain: the portal is locked to that mosque (no switcher). */
  locked: boolean;
  /** True when a mosque subdomain does not match any registered mosque. */
  tenantNotFound: boolean;
}

const MosqueContext = createContext<MosqueContextValue | null>(null);

export function MosqueProvider({ children }: { children: ReactNode }) {
  const tenant = useMemo(() => detectTenant(), []);
  const locked = tenant.mode === 'mosque';
  const tenantSlug = tenant.slug;

  const [mosques, setMosques] = useState<MosqueSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tenantNotFound, setTenantNotFound] = useState(false);
  const [activeSlug, setActiveSlugState] = useState<string>(() => {
    if (locked && tenantSlug) return tenantSlug;
    try {
      return window.localStorage.getItem(STORAGE_KEY) || DEFAULT_SLUG;
    } catch {
      return DEFAULT_SLUG;
    }
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.get<MosqueSummary[]>('/mosques');
      if (locked && tenantSlug) {
        const only = list.filter((m) => m.slug === tenantSlug);
        setMosques(only);
        if (only.length === 0) {
          setTenantNotFound(true);
          setError(TENANT_NOT_FOUND_MESSAGE);
        } else {
          setTenantNotFound(false);
          setActiveSlugState(tenantSlug);
        }
      } else {
        setMosques(list);
        setActiveSlugState((current) => {
          if (list.some((m) => m.slug === current)) return current;
          const fallback = list.find((m) => m.slug === DEFAULT_SLUG) ?? list[0];
          return fallback ? fallback.slug : current;
        });
      }
    } catch (err) {
      if (locked && err instanceof ApiError && err.status === 404) {
        setTenantNotFound(true);
        setMosques([]);
      }
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [locked, tenantSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  // Local development only: `/?mosque=<slug>` switches the active mosque (used by the
  // landing page demo links on localhost; production uses real subdomains).
  const location = useLocation();
  useEffect(() => {
    if (locked) return;
    const param = new URLSearchParams(location.search).get('mosque');
    if (!param || param === activeSlug) return;
    if (!mosques.some((m) => m.slug === param)) return;
    setActiveSlugState(param);
    try {
      window.localStorage.setItem(STORAGE_KEY, param);
    } catch {
      // ignore storage errors
    }
  }, [location.search, locked, mosques, activeSlug]);

  const setActiveSlug = useCallback(
    (slug: string) => {
      if (locked) return;
      setActiveSlugState(slug);
      try {
        window.localStorage.setItem(STORAGE_KEY, slug);
      } catch {
        // ignore storage errors
      }
    },
    [locked],
  );

  const activeMosque = useMemo(
    () => mosques.find((m) => m.slug === activeSlug) ?? null,
    [mosques, activeSlug],
  );

  const value = useMemo(
    () => ({
      mosques,
      loading,
      error,
      activeSlug,
      activeMosque,
      setActiveSlug,
      reload: load,
      tenantMode: tenant.mode,
      tenantRootDomain: tenant.rootDomain,
      tenantSlug,
      locked,
      tenantNotFound,
    }),
    [mosques, loading, error, activeSlug, activeMosque, setActiveSlug, load, tenant, tenantSlug, locked, tenantNotFound],
  );

  return <MosqueContext.Provider value={value}>{children}</MosqueContext.Provider>;
}

export function useMosque() {
  const ctx = useContext(MosqueContext);
  if (!ctx) throw new Error('useMosque must be used within MosqueProvider');
  return ctx;
}

export function shortMosqueName(name: string): string {
  return name.replace(/^Masjid\s+/i, '');
}
