import React from 'react';
import { Copy, Lock, Trash2, Unlock } from 'lucide-react';
import { isEntityLocked, useStationStore } from '../../../store/useStationStore';

interface InspectorShellProps {
  icon: React.ReactNode;
  title: string;
  showEntityActions?: boolean;
  children: React.ReactNode;
}

export const InspectorShell: React.FC<InspectorShellProps> = ({
  icon,
  title,
  showEntityActions = true,
  children,
}) => {
  const locked = useStationStore((s) =>
    s.selected ? isEntityLocked(s.station, s.selected) : false
  );
  const toggleLockSelected = useStationStore((s) => s.toggleLockSelected);
  const duplicateSelected = useStationStore((s) => s.duplicateSelected);
  const deleteSelected = useStationStore((s) => s.deleteSelected);

  return (
    <aside className="z-20 flex w-80 shrink-0 flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          {icon}
          <h2 className="text-xs font-bold text-slate-800 dark:text-slate-100">
            {title}
          </h2>
        </div>

        {showEntityActions && (
          <button
            type="button"
            onClick={toggleLockSelected}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
              locked
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
            }`}
            title={
              locked
                ? 'Destravar posição e edição (L)'
                : 'Travar posição na pista (L)'
            }
          >
            {locked ? (
              <Lock className="h-3 w-3" />
            ) : (
              <Unlock className="h-3 w-3" />
            )}
            <span>{locked ? 'Travado' : 'Travar'}</span>
          </button>
        )}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">{children}</div>

      {showEntityActions ? (
        <div className="flex items-center gap-2 border-t border-slate-200 p-3 dark:border-slate-800">
          <button
            type="button"
            onClick={duplicateSelected}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Duplicar</span>
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={deleteSelected}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-40 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
            title={locked ? 'Destrave o elemento antes de excluir' : 'Excluir (Delete)'}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Excluir</span>
          </button>
        </div>
      ) : null}
    </aside>
  );
};
