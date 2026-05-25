import {
  createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';

interface Toast {
  id: number;
  variant: 'info' | 'success' | 'error';
  message: string;
}

interface ToastContextValue {
  show: (variant: Toast['variant'], message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const show = useCallback((variant: Toast['variant'], message: string) => {
    const id = nextId++;
    setToasts(t => [...t, { id, variant, message }]);
    const handle = setTimeout(() => {
      setToasts(t => t.filter(toast => toast.id !== id));
      timers.current.delete(id);
    }, 4000);
    timers.current.set(id, handle);
  }, []);

  // Clear any in-flight dismissal timers when the provider unmounts so they
  // don't fire against a dead component.
  useEffect(() => {
    const t = timers.current;
    return () => {
      t.forEach(clearTimeout);
      t.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2"
      >
        {toasts.map(t => (
          <div
            key={t.id}
            role={t.variant === 'error' ? 'alert' : 'status'}
            className={
              'rounded-md px-4 py-2 shadow-md text-sm border ' +
              (t.variant === 'success' ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                : t.variant === 'error' ? 'bg-red-50 text-red-900 border-red-200'
                : 'bg-white text-ink-900 border-ink-200')
            }
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
