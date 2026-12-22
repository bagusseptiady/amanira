import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../components/Icon';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<ToastVariant, { wrap: string; icon: string; name: string }> = {
  success: { wrap: 'bg-primary text-on-primary border-primary', icon: 'text-tertiary', name: 'check_circle' },
  error: { wrap: 'bg-danger-container text-on-danger-container border-danger/30', icon: 'text-danger', name: 'error' },
  info: { wrap: 'bg-surface-container-lowest text-on-surface border-outline-variant', icon: 'text-secondary', name: 'info' },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const toast = useCallback((message: string, variant: ToastVariant = 'info') => {
    const id = nextId.current++;
    setItems((prev) => [...prev.slice(-2), { id, message, variant }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="fixed z-[80] bottom-24 lg:bottom-6 right-4 left-4 sm:left-auto flex flex-col items-end gap-2 pointer-events-none no-print"
      >
        {items.map((t) => {
          const s = VARIANT_STYLES[t.variant];
          return (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto w-full sm:w-auto sm:max-w-md flex items-start gap-2.5 px-4 py-3 rounded-md border shadow-lift animate-scale-in ${s.wrap}`}
            >
              <Icon name={s.name} className={`text-[20px] shrink-0 ${s.icon}`} />
              <p className="font-body text-body-md leading-snug">{t.message}</p>
              <button
                type="button"
                aria-label="Tutup notifikasi"
                onClick={() => setItems((prev) => prev.filter((x) => x.id !== t.id))}
                className="ml-2 opacity-70 hover:opacity-100 transition-opacity"
              >
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx.toast;
}
