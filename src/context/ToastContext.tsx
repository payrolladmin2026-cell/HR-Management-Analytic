import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
}

interface ToastCtx {
  toast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastCtx>({ toast: () => {} });

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<ToastItem[]>([]);

  const remove = useCallback((id: string) => {
    setItems((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const toast = useCallback((message: string, type: ToastType = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setItems((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => remove(id), 3800);
  }, [remove]);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed top-4 right-4 z-[90] flex flex-col gap-2 max-w-[calc(100vw-2rem)] w-80 pointer-events-none">
        {items.map((it) => (
          <div
            key={it.id}
            className={`pointer-events-auto animate-fade-up glass-panel-strong rounded-2xl px-4 py-3 flex items-start gap-2.5 text-sm shadow-xl border ${
              it.type === 'success'
                ? 'border-emerald-500/40'
                : it.type === 'error'
                ? 'border-rose-500/50'
                : it.type === 'warning'
                ? 'border-orange-500/40'
                : 'border-sky-500/30'
            }`}
          >
            {it.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />}
            {it.type === 'error' && <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />}
            {it.type === 'warning' && <AlertTriangle className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />}
            {it.type === 'info' && <Info className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />}
            <span className="flex-1 text-slate-800 dark:text-slate-100 leading-snug">{it.message}</span>
            <button onClick={() => remove(it.id)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);
