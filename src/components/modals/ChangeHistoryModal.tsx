import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Cloud,
  Download,
  Filter,
  History,
  RotateCcw,
  Search,
  User,
} from 'lucide-react';
import { restoreStationVersionFromAudit } from '../../hooks/useCloudSync';
import {
  subscribeToAllAuditLogs,
  subscribeToStationAuditLogs,
} from '../../services/firestoreAudit';
import { useAuthStore } from '../../store/useAuthStore';
import { useStationStore } from '../../store/useStationStore';
import type {
  AuditAction,
  AuditCategory,
  AuditLogRecord,
} from '../../types/audit';
import { auditLogsToCsv } from '../../utils/stationDiff';
import { Modal } from '../common/Modal';

interface ChangeHistoryModalProps {
  open: boolean;
  onClose: () => void;
  onOpenAuth: () => void;
  initialStationId?: string | null;
}

const ACTION_META: Record<
  AuditAction,
  { label: string; badgeClass: string }
> = {
  create: {
    label: 'Criação',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  update: {
    label: 'Edição',
    badgeClass:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-blue-300',
  },
  restore: {
    label: 'Restauração',
    badgeClass:
      'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900/60 dark:bg-violet-950/60 dark:text-violet-300',
  },
  delete: {
    label: 'Exclusão',
    badgeClass:
      'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300',
  },
  sync: {
    label: 'Sincronização',
    badgeClass:
      'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

const CATEGORY_LABELS: Record<AuditCategory, string> = {
  nozzle: 'Bicos',
  tank: 'Tanques',
  pump: 'Bombas',
  fuel: 'Combustíveis',
  island: 'Ilhas',
  reference: 'Referências',
  meta: 'Dados do Posto',
};

function getInitials(name: string, email: string): string {
  const src = (name || email || 'U').trim();
  const parts = src.split(/[\s.@_-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

export const ChangeHistoryModal: React.FC<ChangeHistoryModalProps> = ({
  open,
  onClose,
  onOpenAuth,
  initialStationId,
}) => {
  const cloudUser = useAuthStore((s) => s.user);
  const cloudStationIds = useAuthStore((s) => s.cloudStationIds);

  const activeStationId = useStationStore((s) => s.station.id);
  const activeStationNome = useStationStore((s) => s.station.nome);
  const fieldMode = useStationStore((s) => s.fieldMode);
  const libraryMeta = useStationStore((s) => s.libraryMeta);
  const addToast = useStationStore((s) => s.addToast);

  const [scope, setScope] = useState<'station' | 'all'>('station');
  const [targetStationId, setTargetStationId] = useState<string>(activeStationId);
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [queryText, setQueryText] = useState('');
  const [actorFilter, setActorFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [restoringId, setRestoringId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTargetStationId(initialStationId || activeStationId);
    setScope(initialStationId === '__all__' ? 'all' : 'station');
    setQueryText('');
    setActorFilter('all');
    setActionFilter('all');
    setCategoryFilter('all');
  }, [open, initialStationId, activeStationId]);

  useEffect(() => {
    if (!open || !cloudUser) {
      setLogs([]);
      setErrorMsg(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    const unsub =
      scope === 'station' && targetStationId
        ? subscribeToStationAuditLogs(
            targetStationId,
            100,
            (list) => {
              setLogs(list);
              setLoading(false);
            },
            (err) => {
              setErrorMsg(err.message);
              setLoading(false);
            }
          )
        : subscribeToAllAuditLogs(
            100,
            (list) => {
              setLogs(list);
              setLoading(false);
            },
            (err) => {
              setErrorMsg(err.message);
              setLoading(false);
            }
          );

    return () => unsub();
  }, [open, cloudUser, scope, targetStationId]);

  const targetStationName = useMemo(() => {
    if (targetStationId === activeStationId) return activeStationNome;
    return (
      libraryMeta.find((s) => s.id === targetStationId)?.nome ||
      logs.find((l) => l.stationId === targetStationId)?.stationName ||
      'Posto selecionado'
    );
  }, [targetStationId, activeStationId, activeStationNome, libraryMeta, logs]);

  const actors = useMemo(() => {
    const map = new Map<string, string>();
    for (const log of logs) {
      const key = log.actorEmail || log.actorUid;
      if (!key) continue;
      const label = log.actorName
        ? `${log.actorName} (${log.actorEmail || log.actorUid})`
        : log.actorEmail || log.actorUid;
      map.set(key, label);
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return logs.filter((log) => {
      const actorKey = log.actorEmail || log.actorUid;
      if (actorFilter !== 'all' && actorKey !== actorFilter) return false;
      if (actionFilter !== 'all' && log.action !== actionFilter) return false;
      if (
        categoryFilter !== 'all' &&
        !log.changes.some((c) => c.category === categoryFilter)
      ) {
        return false;
      }
      if (!q) return true;
      const inSummary =
        log.summary.toLowerCase().includes(q) ||
        log.stationName.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.actorEmail.toLowerCase().includes(q);
      if (inSummary) return true;
      return log.changes.some(
        (c) =>
          c.entityLabel.toLowerCase().includes(q) ||
          c.detail.toLowerCase().includes(q) ||
          c.before.toLowerCase().includes(q) ||
          c.after.toLowerCase().includes(q)
      );
    });
  }, [logs, queryText, actorFilter, actionFilter, categoryFilter]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleRestore = async (log: AuditLogRecord) => {
    const dateStr = new Date(
      log.timestampMs || Date.parse(log.createdAt) || Date.now()
    ).toLocaleString('pt-BR');
    const isRecover =
      log.action === 'delete' && !cloudStationIds.includes(log.stationId);
    const promptMsg = isRecover
      ? `Recuperar o posto excluído "${log.stationName}" (snapshot de ${dateStr}) no Cloud Firestore e abrir no mapa?`
      : `Restaurar "${log.stationName}" para a versão de ${dateStr} (${log.actorName || log.actorEmail || 'equipe'})?\n\nIsso criará um novo registro de restauração no histórico sem apagar o histórico anterior.`;

    if (!window.confirm(promptMsg)) return;

    setRestoringId(log.id);
    const ok = await restoreStationVersionFromAudit(log);
    setRestoringId(null);
    if (ok) {
      onClose();
    }
  };

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) return;
    const csv = `\uFEFF${auditLogsToCsv(filteredLogs)}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auditoria-alteracoes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addToast('success', 'Log de alterações exportado em CSV.');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-4xl"
      title="Histórico de Alterações (Auditoria Compartilhada)"
      subtitle={
        scope === 'station'
          ? `Registro imutável de alterações — ${targetStationName}`
          : 'Atividade global de toda a equipe em todos os postos'
      }
      icon={
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
          <History className="h-4 w-4" />
        </div>
      }
      footer={
        <>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>
              {cloudUser
                ? `${filteredLogs.length} registro(s) exibido(s)`
                : 'Conecte-se ao Firestore para auditar alterações'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {cloudUser && filteredLogs.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exportar Log (CSV)</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
            >
              Fechar
            </button>
          </div>
        </>
      }
    >
      {!cloudUser ? (
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
            <Cloud className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Histórico compartilhado disponível na nuvem
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            Faça login para consultar quem criou, alterou, restaurou ou excluiu
            tanques, bombas, bicos e códigos hexa nos postos compartilhados.
          </p>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAuth();
            }}
            className="mt-4 flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            <Cloud className="h-3.5 w-3.5" />
            <span>Conectar ao Firestore</span>
          </button>
        </div>
      ) : (
        <>
          {/* Scope Tabs & Filters */}
          <div className="space-y-2.5 border-b border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setScope('station')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    scope === 'station'
                      ? 'bg-slate-900 text-white dark:bg-blue-600'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  Deste Posto
                </button>
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    scope === 'all'
                      ? 'bg-slate-900 text-white dark:bg-blue-600'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  Toda a Equipe
                </button>
              </div>

              <span className="text-[11px] text-slate-500">
                Logs protegidos contra edição ou exclusão no servidor
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder="Buscar bico, hexa, T01..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-2.5 pl-8 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <select
                  value={actorFilter}
                  onChange={(e) => setActorFilter(e.target.value)}
                  aria-label="Filtrar por autor"
                  className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-2 pl-8 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="all">Todos os autores</option>
                  {actors.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative">
                <Filter className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <select
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  aria-label="Filtrar por ação"
                  className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-2 pl-8 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="all">Todas as ações</option>
                  <option value="create">Criação</option>
                  <option value="update">Edição</option>
                  <option value="restore">Restauração</option>
                  <option value="delete">Exclusão</option>
                </select>
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filtrar por categoria"
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="all">Todas as categorias</option>
                <option value="nozzle">Bicos</option>
                <option value="tank">Tanques</option>
                <option value="pump">Bombas</option>
                <option value="fuel">Combustíveis</option>
                <option value="island">Ilhas</option>
                <option value="reference">Referências</option>
                <option value="meta">Dados do Posto</option>
              </select>
            </div>
          </div>

          {/* Timeline Content */}
          <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
            {loading ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Carregando histórico de auditoria...
              </div>
            ) : errorMsg ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                <p className="font-semibold">
                  Não foi possível consultar o histórico por posto agora.
                </p>
                <p className="mt-1 text-[11px] opacity-90">{errorMsg}</p>
                {scope === 'station' && (
                  <button
                    type="button"
                    onClick={() => setScope('all')}
                    className="mt-2.5 rounded-lg bg-amber-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                  >
                    Ver em Toda a Equipe
                  </button>
                )}
              </div>
            ) : filteredLogs.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 py-10 text-center dark:border-slate-800 dark:bg-slate-900/40">
                <History className="mx-auto mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nenhum registro de alteração encontrado.
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  As próximas criações, edições, restaurações e exclusões
                  aparecerão aqui automaticamente.
                </p>
              </div>
            ) : (
              filteredLogs.map((log) => {
                const actionMeta = ACTION_META[log.action] ?? ACTION_META.update;
                const isExpanded = Boolean(expandedIds[log.id]);
                const ts =
                  log.timestampMs || Date.parse(log.createdAt) || Date.now();
                const dateFormatted = new Date(ts).toLocaleString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  year: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                });
                const actorDisplay =
                  log.actorName || log.actorEmail || log.actorUid;
                const isDeletedRecoverable =
                  log.action === 'delete' &&
                  !cloudStationIds.includes(log.stationId);

                return (
                  <div
                    key={log.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2.5">
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          title={log.actorEmail || log.actorUid}
                        >
                          {getInitials(log.actorName, log.actorEmail)}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${actionMeta.badgeClass}`}
                            >
                              {actionMeta.label}
                            </span>

                            {scope === 'all' && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                {log.stationName}
                                {isDeletedRecoverable ? ' (Excluído)' : ''}
                              </span>
                            )}

                            <span className="text-xs font-semibold text-slate-900 dark:text-white">
                              {actorDisplay}
                            </span>

                            {log.actorName && log.actorEmail && (
                              <span className="text-[11px] text-slate-400">
                                ({log.actorEmail})
                              </span>
                            )}

                            <span className="font-mono text-[10px] text-slate-400">
                              • {dateFormatted}
                            </span>
                          </div>

                          <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                            {log.summary}
                          </p>

                          {log.changes.length > 0 && (
                            <button
                              type="button"
                              onClick={() => toggleExpand(log.id)}
                              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {isExpanded
                                  ? 'Ocultar detalhes'
                                  : `Ver detalhes (${log.changesCount || log.changes.length})`}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      {!fieldMode && log.snapshotJson ? (
                        <button
                          type="button"
                          disabled={restoringId === log.id}
                          onClick={() => void handleRestore(log)}
                          className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition disabled:opacity-50 ${
                            isDeletedRecoverable
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                          }`}
                          title="Restaurar mapa para este estado exato"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>
                            {restoringId === log.id
                              ? 'Restaurando...'
                              : isDeletedRecoverable
                                ? 'Recuperar posto'
                                : 'Restaurar versão'}
                          </span>
                        </button>
                      ) : null}
                    </div>

                    {isExpanded && log.changes.length > 0 && (
                      <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                        {log.changes.map((c, idx) => (
                          <div
                            key={`${log.id}-c-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] dark:bg-slate-800/60"
                          >
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                              <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                                {CATEGORY_LABELS[c.category] ?? c.category}
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {c.entityLabel}
                              </span>
                              <span className="text-slate-600 dark:text-slate-300">
                                — {c.detail}
                              </span>
                            </div>

                            {(c.before || c.after) && (
                              <div className="flex flex-wrap items-center gap-1 font-mono text-[10px]">
                                {c.before ? (
                                  <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                                    {c.before}
                                  </span>
                                ) : null}
                                {c.before && c.after ? (
                                  <span className="text-slate-400">→</span>
                                ) : null}
                                {c.after ? (
                                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                    {c.after}
                                  </span>
                                ) : null}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </Modal>
  );
};
