import React, { useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  Cloud,
  CloudOff,
  CloudUpload,
  Copy,
  Download,
  FilePlus2,
  FolderUp,
  History,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  deleteStationFromCloudIfSignedIn,
  syncAllLocalStationsNow,
} from '../../hooks/useCloudSync';
import {
  exportLibraryBackupJson,
  parseLibraryBackupJson,
} from '../../store/stationLibrary';
import { useAuthStore } from '../../store/useAuthStore';
import { useStationStore } from '../../store/useStationStore';
import { exportStationJson } from '../../utils/exportUtils';
import { Modal } from '../common/Modal';

interface StationsLibraryModalProps {
  open: boolean;
  onClose: () => void;
  onOpenAuth: () => void;
  onOpenHistory: (stationId?: string) => void;
}

export const StationsLibraryModal: React.FC<StationsLibraryModalProps> = ({
  open,
  onClose,
  onOpenAuth,
  onOpenHistory,
}) => {
  const [query, setQuery] = useState('');
  const [syncingAll, setSyncingAll] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  const cloudUser = useAuthStore((s) => s.user);
  const cloudStationIds = useAuthStore((s) => s.cloudStationIds);
  const cloudLastEditor = useAuthStore((s) => s.cloudLastEditor);

  const activeId = useStationStore((s) => s.station.id);
  const libraryMeta = useStationStore((s) => s.libraryMeta);
  const libraryStations = useStationStore((s) => s.libraryStations);

  const switchStation = useStationStore((s) => s.switchStation);
  const createStationInLibrary = useStationStore(
    (s) => s.createStationInLibrary
  );
  const duplicateStationInLibrary = useStationStore(
    (s) => s.duplicateStationInLibrary
  );
  const deleteStationFromLibrary = useStationStore(
    (s) => s.deleteStationFromLibrary
  );
  const importStationsBackup = useStationStore((s) => s.importStationsBackup);
  const addToast = useStationStore((s) => s.addToast);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return libraryMeta;
    return libraryMeta.filter(
      (item) =>
        item.nome.toLowerCase().includes(q) ||
        item.endereco.toLowerCase().includes(q)
    );
  }, [libraryMeta, query]);

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const projects = parseLibraryBackupJson(text);
      importStationsBackup(projects);
    } catch (err) {
      addToast(
        'error',
        err instanceof Error ? err.message : 'Falha ao importar backup.'
      );
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
      title="Meus Postos (Biblioteca Offline)"
      subtitle={`${libraryMeta.length} posto(s) salvo(s) localmente neste dispositivo`}
      icon={
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
          <Building2 className="h-4 w-4" />
        </div>
      }
      footer={
        <>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportBackup}
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FolderUp className="h-3.5 w-3.5" />
              <span>Importar JSON / Backup</span>
            </button>
            <button
              type="button"
              onClick={() => {
                exportLibraryBackupJson(libraryStations);
                addToast('success', 'Backup completo da biblioteca exportado.');
              }}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar Todos</span>
            </button>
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
      {/* Search + Quick create */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar posto por nome ou endereço..."
            className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={syncingAll}
            onClick={async () => {
              if (!cloudUser) {
                onClose();
                onOpenAuth();
                return;
              }
              setSyncingAll(true);
              await syncAllLocalStationsNow();
              setSyncingAll(false);
            }}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
            title={
              cloudUser
                ? 'Enviar todos os postos locais para o Cloud Firestore'
                : 'Entre com sua conta para enviar ao Firestore'
            }
          >
            <CloudUpload className="h-3.5 w-3.5" />
            <span>
              {syncingAll
                ? 'Enviando...'
                : cloudUser
                  ? 'Enviar p/ Firestore'
                  : 'Conectar Firestore'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              createStationInLibrary('blank');
              onClose();
            }}
            className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>Novo Posto</span>
          </button>
          <button
            type="button"
            onClick={() => {
              createStationInLibrary('sample');
              onClose();
            }}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            <span>Novo Exemplo</span>
          </button>
        </div>
      </div>

      {/* Station Cards List */}
      <div className="flex-1 space-y-2 overflow-y-auto p-5">
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            Nenhum posto encontrado para "{query}".
          </p>
        ) : (
          filtered.map((item) => {
            const isActive = item.id === activeId;
            const dateText = new Date(item.updatedAt).toLocaleString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
              year: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div
                key={item.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 transition ${isActive
                  ? 'border-blue-500 bg-blue-50/40 dark:border-blue-600 dark:bg-blue-950/25'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                  }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                      {item.nome}
                    </span>
                    {isActive && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        <Check className="h-2.5 w-2.5" />
                        Ativo
                      </span>
                    )}
                    {cloudStationIds.includes(item.id) ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        <Cloud className="h-2.5 w-2.5" />
                        Na nuvem
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                        <CloudOff className="h-2.5 w-2.5" />
                        Apenas local
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-500">
                    {item.endereco || 'Sem endereço cadastrado'}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[10px] text-slate-500">
                    <span>{item.tankCount} tanques</span>
                    <span>•</span>
                    <span>{item.pumpCount} bombas</span>
                    <span>•</span>
                    <span>{item.nozzleCount} bicos</span>
                    <span>•</span>
                    <span>Atualizado {dateText}</span>
                    {cloudLastEditor[item.id]?.email ? (
                      <>
                        <span>•</span>
                        <span className="truncate font-sans text-slate-500 dark:text-slate-400">
                          Última edição: {cloudLastEditor[item.id].email}
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() => {
                        switchStation(item.id);
                        onClose();
                      }}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                    >
                      Abrir
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenHistory(item.id);
                    }}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    title="Histórico de alterações deste posto"
                  >
                    <History className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateStationInLibrary(item.id)}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    title="Duplicar posto"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = libraryStations.find(
                        (s) => s.id === item.id
                      );
                      if (target) {
                        exportStationJson(target);
                        addToast('success', `"${target.nome}" exportado em JSON.`);
                      }
                    }}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    title="Exportar .json individual"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={libraryMeta.length <= 1}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Remover "${item.nome}" da biblioteca${cloudStationIds.includes(item.id) ? ' (e do Firestore)' : ''}?`
                        )
                      ) {
                        const targetStation = libraryStations.find(
                          (s) => s.id === item.id
                        );
                        deleteStationFromLibrary(item.id);
                        void deleteStationFromCloudIfSignedIn(
                          item.id,
                          targetStation ?? null
                        );
                      }
                    }}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-35 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-rose-950/60"
                    title="Excluir posto"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </Modal>
  );
};
