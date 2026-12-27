import { AlertCircle, AlertTriangle, CheckCircle2, X } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type ToastType = 'success' | 'warning' | 'error';

interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  showToast: (type: ToastType, message: string) => void;
  toast: {
    success: (message: string) => void;
    warning: (message: string) => void;
    error: (message: string) => void;
  };
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const AUTO_DISMISS_MS = 3000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (type: ToastType, message: string) => {
      const id = nextIdRef.current++;
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      const timer = setTimeout(() => {
        dismiss(id);
      }, AUTO_DISMISS_MS);
      timersRef.current.set(id, timer);
    },
    [dismiss],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      showToast,
      toast: {
        success: (msg: string) => showToast('success', msg),
        warning: (msg: string) => showToast('warning', msg),
        error: (msg: string) => showToast('error', msg),
      },
    }),
    [showToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Minimal Toast Stack: bottom above nav on mobile, top-right on desktop */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-x-4 bottom-[76px] z-50 flex flex-col gap-2 sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-4 sm:w-96"
        >
          {toasts.map((item) => {
            const borderClass =
              item.type === 'success'
                ? 'border-primary/35'
                : item.type === 'warning'
                  ? 'border-amber-300'
                  : 'border-red-300';
            const iconClass =
              item.type === 'success'
                ? 'bg-primary/10 text-primary'
                : item.type === 'warning'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-red-100 text-status-alert';

            const Icon =
              item.type === 'success'
                ? CheckCircle2
                : item.type === 'warning'
                  ? AlertTriangle
                  : AlertCircle;

            return (
              <div
                key={item.id}
                role={item.type === 'error' ? 'alert' : 'status'}
                onClick={() => dismiss(item.id)}
                className={`pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-lg border ${borderClass} bg-surface px-3.5 py-2.5 text-xs font-medium text-foreground shadow-sm transition-all`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${iconClass}`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 leading-snug">{item.message}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismiss(item.id);
                  }}
                  aria-label="Dismiss notification"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
