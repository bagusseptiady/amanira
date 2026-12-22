import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, api, errorMessage } from '../api/client';
import { SYSTEM_ADMIN_ROLE, type MySubscription, type SubscriptionStatus } from '../api/types';
import { useAuth } from './AuthContext';

interface SubscriptionContextValue {
  /** Subscription state of the signed-in mosque user (null for Admin Sistem / guests). */
  status: SubscriptionStatus | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

const SubscriptionContext = createContext<SubscriptionContextValue | null>(null);

/**
 * Loads the subscription status of the signed-in pengurus so the panel can show trial/grace
 * banners, the demo read-only notice, and the locked screen when the subscription has ended.
 */
export function SubscriptionProvider({ children }: { children: ReactNode }) {
  const { token, user, isAuthenticated } = useAuth();
  const shouldFetch = isAuthenticated && !!token && !!user && user.role !== SYSTEM_ADMIN_ROLE;
  const userKey = user ? `${user.id}:${user.mosqueSlug}` : '';

  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeq = useRef(0);

  const load = useCallback(
    async (silent = false) => {
      if (!token || !shouldFetch) {
        setStatus(null);
        setLoading(false);
        setError(null);
        return;
      }
      const seq = ++requestSeq.current;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await api.get<MySubscription>('/admin/subscription', token);
        if (seq !== requestSeq.current) return;
        setStatus(res.subscription);
        setError(null);
      } catch (err) {
        if (seq !== requestSeq.current) return;
        if (err instanceof ApiError && err.status === 401) {
          setStatus(null);
          return;
        }
        if (!silent) setError(errorMessage(err));
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    },
    [token, shouldFetch],
  );

  useEffect(() => {
    if (!shouldFetch) {
      requestSeq.current++;
      setStatus(null);
      setLoading(false);
      setError(null);
      return;
    }
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldFetch, userKey, load]);

  const value = useMemo<SubscriptionContextValue>(
    () => ({ status, loading, error, reload: () => void load() }),
    [status, loading, error, load],
  );

  return <SubscriptionContext.Provider value={value}>{children}</SubscriptionContext.Provider>;
}

export function useSubscription() {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) throw new Error('useSubscription must be used within SubscriptionProvider');
  return ctx;
}
