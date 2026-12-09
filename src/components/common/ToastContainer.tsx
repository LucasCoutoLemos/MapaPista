import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useStationStore } from '../../store/useStationStore';

export const ToastContainer: React.FC = () => {
  const toasts = useStationStore((s) => s.toasts);
  const dismissToast = useStationStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-4 bottom-16 z-50 flex flex-col gap-2">
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          ) : t.type === 'error' || t.type === 'warning' ? (
            <AlertCircle className="h-4 w-4 text-amber-500" />
          ) : (
            <Info className="h-4 w-4 text-blue-500" />
          );

        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2.5 text-xs font-medium text-slate-800 shadow-lg backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100"
          >
            {icon}
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="ml-1 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
