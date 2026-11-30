import React, { useMemo } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  ShieldAlert,
} from 'lucide-react';
import { useStationStore } from '../../store/useStationStore';
import { auditStation } from '../../utils/audit';
import { Modal } from '../common/Modal';

interface AuditModalProps {
  open: boolean;
  onClose: () => void;
}

export const AuditModal: React.FC<AuditModalProps> = ({ open, onClose }) => {
  const station = useStationStore((s) => s.station);
  const selectEntity = useStationStore((s) => s.selectEntity);
  const focusOnPoint = useStationStore((s) => s.focusOnPoint);

  const issues = useMemo(() => auditStation(station), [station]);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  const handleLocate = (issue: (typeof issues)[number]) => {
    selectEntity(issue.target);
    focusOnPoint(issue.focusPoint.x, issue.focusPoint.y, 1.1);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      title={`Auditoria Técnica — ${station.nome}`}
      subtitle="Verificação automática de conflitos de endereços, bicos sem vínculo e tanques ociosos"
      icon={
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-xl ${
            errorCount > 0
              ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
              : warningCount > 0
                ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'
                : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
          }`}
        >
          {issues.length === 0 ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <ShieldAlert className="h-4 w-4" />
          )}
        </div>
      }
      footer={
        <>
          <div className="flex items-center gap-3 text-xs">
            <span className="font-semibold text-rose-600 dark:text-rose-400">
              {errorCount} erro(s) crítico(s)
            </span>
            <span className="font-semibold text-amber-600 dark:text-amber-400">
              {warningCount} alerta(s)
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            Fechar
          </button>
        </>
      }
    >
      <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
        {issues.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50/50 py-10 text-center dark:border-emerald-900/50 dark:bg-emerald-950/20">
            <CheckCircle2 className="mb-2 h-10 w-10 text-emerald-500" />
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              Mapa validado sem inconsistências!
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
              Todos os bicos possuem tanque vinculado, não há endereços lógicos
              ou numeração física duplicada e todos os tanques estão em uso.
            </p>
          </div>
        ) : (
          issues.map((issue) => (
            <div
              key={issue.id}
              className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                issue.severity === 'error'
                  ? 'border-rose-200 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/20'
                  : 'border-amber-200 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/20'
              }`}
            >
              <div className="flex min-w-0 items-start gap-2.5">
                {issue.severity === 'error' ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {issue.title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                    {issue.detail}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleLocate(issue)}
                className="flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-blue-400"
              >
                <Crosshair className="h-3.5 w-3.5" />
                <span>Localizar</span>
              </button>
            </div>
          ))
        )}
      </div>
    </Modal>
  );
};
