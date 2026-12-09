import React, { useMemo, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Cloud,
  CloudOff,
  Download,
  FileImage,
  FileJson,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Fuel,
  Grid3X3,
  History,
  Maximize2,
  MonitorDown,
  Moon,
  Palette,
  Redo2,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Undo2,
  WifiOff,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { usePwaInstall } from '../../hooks/usePwaInstall';
import { useAuthStore } from '../../store/useAuthStore';
import { useStationStore } from '../../store/useStationStore';
import { auditStation } from '../../utils/audit';
import {
  exportStationJson,
  exportStationPdf,
  exportStationPng,
  parseImportedStationJson,
} from '../../utils/exportUtils';

interface HeaderProps {
  onOpenSummary: () => void;
  onOpenFuels: () => void;
  onOpenAudit: () => void;
  onOpenHistory: () => void;
  onOpenLibrary: () => void;
  onOpenAuth: () => void;
}

export const Header: React.FC<HeaderProps> = React.memo(
  ({
    onOpenSummary,
    onOpenFuels,
    onOpenAudit,
    onOpenHistory,
    onOpenLibrary,
    onOpenAuth,
  }) => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [exportOpen, setExportOpen] = useState(false);
    const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null);

    const { canInstall, promptInstall, isOnline } = usePwaInstall();

    const cloudUser = useAuthStore((s) => s.user);
    const syncStatus = useAuthStore((s) => s.syncStatus);

    // Narrow selectors so panning/dragging never re-render Header
    const stationNome = useStationStore((s) => s.station.nome);
    const tanks = useStationStore((s) => s.station.tanks);
    const pumps = useStationStore((s) => s.station.pumps);
    const fuels = useStationStore((s) => s.station.fuels);
    const references = useStationStore((s) => s.station.references);
    const canUndo = useStationStore((s) => s.past.length > 0);
    const canRedo = useStationStore((s) => s.future.length > 0);
    const zoomPercent = useStationStore((s) => Math.round(s.viewport.zoom * 100));
    const snapActive = useStationStore(
      (s) => s.layers.showGrid && s.layers.snapToGrid
    );
    const darkMode = useStationStore((s) => s.darkMode);
    const fieldMode = useStationStore((s) => s.fieldMode);

    const updateStationMeta = useStationStore((s) => s.updateStationMeta);
    const undo = useStationStore((s) => s.undo);
    const redo = useStationStore((s) => s.redo);
    const setViewport = useStationStore((s) => s.setViewport);
    const requestFitToScreen = useStationStore((s) => s.requestFitToScreen);
    const updateLayer = useStationStore((s) => s.updateLayer);
    const toggleDarkMode = useStationStore((s) => s.toggleDarkMode);
    const toggleFieldMode = useStationStore((s) => s.toggleFieldMode);
    const loadStationProject = useStationStore((s) => s.loadStationProject);
    const addToast = useStationStore((s) => s.addToast);

    const auditCounts = useMemo(() => {
      const issues = auditStation({
        schemaVersion: 1,
        id: '',
        nome: stationNome,
        endereco: '',
        observacoes: '',
        updatedAt: '',
        tanks,
        pumps,
        fuels,
        islands: [],
        references,
      });
      let errors = 0;
      let warnings = 0;
      for (const issue of issues) {
        if (issue.severity === 'error') errors += 1;
        else warnings += 1;
      }
      return { errors, warnings, total: issues.length };
    }, [stationNome, tanks, pumps, fuels, references]);

    const handleZoom = (delta: number) => {
      setViewport((prev) => ({
        ...prev,
        zoom: Math.min(3, Math.max(0.25, prev.zoom + delta)),
      }));
    };

    const handleResetZoom = () => {
      setViewport((prev) => ({ ...prev, zoom: 1 }));
    };

    const handleSaveJson = () => {
      const { station } = useStationStore.getState();
      exportStationJson(station);
      addToast('success', 'Projeto salvo em arquivo .json.');
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const loaded = parseImportedStationJson(text);
        loadStationProject(loaded);
        addToast('success', `Posto "${loaded.nome}" carregado.`);
      } catch (err) {
        addToast(
          'error',
          err instanceof Error ? err.message : 'Erro ao importar JSON.'
        );
      }
    };

    const handleExportPng = async () => {
      setExportOpen(false);
      setExporting('png');
      try {
        const { station, layers } = useStationStore.getState();
        await exportStationPng(station, layers);
        addToast('success', 'Imagem PNG de alta resolução exportada.');
      } catch {
        addToast('error', 'Não foi possível gerar a imagem PNG.');
      } finally {
        setExporting(null);
      }
    };

    const handleExportPdf = async () => {
      setExportOpen(false);
      setExporting('pdf');
      try {
        const { station, layers } = useStationStore.getState();
        await exportStationPdf(station, layers);
        addToast('success', 'Relatório PDF completo exportado.');
      } catch {
        addToast('error', 'Não foi possível gerar o PDF.');
      } finally {
        setExporting(null);
      }
    };

    return (
      <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        {/* Left: Brand + My Stations + Station Name */}
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl bg-slate-900 px-2.5 py-1.5 text-white dark:bg-blue-600">
            <Fuel className="h-4 w-4 text-amber-400 dark:text-white" />
            <span className="hidden text-sm font-bold tracking-tight sm:inline">
              MapaPista
            </span>
          </div>

          {!fieldMode && (
            <button
              type="button"
              onClick={onOpenLibrary}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              title="Gerenciar múltiplos postos offline"
            >
              <Building2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span className="hidden md:inline">Meus Postos</span>
            </button>
          )}

          <div className="flex min-w-0 items-center gap-2">
            {fieldMode ? (
              <span className="max-w-[200px] truncate text-sm font-bold text-slate-900 sm:max-w-xs dark:text-white">
                {stationNome}
              </span>
            ) : (
              <input
                type="text"
                value={stationNome}
                onChange={(e) => updateStationMeta({ nome: e.target.value })}
                aria-label="Nome do Posto"
                placeholder="Nome do Posto..."
                className="w-32 truncate rounded-lg border border-transparent bg-slate-100/70 px-2.5 py-1 text-sm font-semibold text-slate-900 transition hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:outline-none sm:w-44 md:w-52 dark:bg-slate-800/70 dark:text-slate-100 dark:hover:border-slate-700 dark:focus:bg-slate-800"
              />
            )}

            {!isOnline ? (
              <span
                className="hidden items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 lg:flex dark:bg-amber-950/60 dark:text-amber-300"
                title="Operando offline — dados salvos localmente"
              >
                <WifiOff className="h-3 w-3" />
                <span>Offline</span>
              </span>
            ) : (
              <span
                className="hidden items-center gap-1 text-[11px] font-medium text-emerald-600 xl:flex dark:text-emerald-400"
                title="Alterações salvas automaticamente no navegador"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Salvo</span>
              </span>
            )}
          </div>
        </div>

        {/* Center: Undo/Redo + Zoom + Grid/Snap + Theme */}
        <div className="flex items-center gap-1">
          {!fieldMode && (
            <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800/60">
              <button
                type="button"
                onClick={undo}
                disabled={!canUndo}
                className="rounded-lg p-1.5 text-slate-700 transition hover:bg-white disabled:opacity-35 dark:text-slate-200 dark:hover:bg-slate-700"
                title="Desfazer (Ctrl+Z)"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={!canRedo}
                className="rounded-lg p-1.5 text-slate-700 transition hover:bg-white disabled:opacity-35 dark:text-slate-200 dark:hover:bg-slate-700"
                title="Refazer (Ctrl+Y)"
              >
                <Redo2 className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="hidden items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 sm:flex dark:border-slate-700 dark:bg-slate-800/60">
            <button
              type="button"
              onClick={() => handleZoom(-0.15)}
              className="rounded-lg p-1.5 text-slate-700 transition hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
              title="Diminuir Zoom (-)"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              className="min-w-[44px] rounded-lg px-1.5 py-1 font-mono text-xs font-semibold text-slate-700 transition hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
              title="Restaurar Zoom para 100%"
            >
              {zoomPercent}%
            </button>
            <button
              type="button"
              onClick={() => handleZoom(0.15)}
              className="rounded-lg p-1.5 text-slate-700 transition hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
              title="Aumentar Zoom (+)"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={requestFitToScreen}
              className="rounded-lg px-2 py-1 text-xs font-medium text-slate-700 transition hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
              title="Ajustar diagrama à tela (0)"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {!fieldMode && (
            <button
              type="button"
              onClick={() => {
                const next = !snapActive;
                updateLayer('showGrid', next);
                updateLayer('snapToGrid', next);
              }}
              className={`hidden items-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-semibold transition lg:flex ${snapActive
                ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              title="Alternar Grade e Alinhamento Automático (10px)"
            >
              <Grid3X3 className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleDarkMode}
            className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300 dark:hover:bg-slate-700"
            title={darkMode ? 'Mudar para Tema Claro' : 'Mudar para Tema Escuro'}
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        {/* Right: Audit, Field Mode, Fuels, Summary, JSON, Export, PWA Install */}
        <div className="flex items-center gap-1.5">
          {/* Audit button */}
          <button
            type="button"
            onClick={onOpenAudit}
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${auditCounts.errors > 0
              ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300'
              : auditCounts.warnings > 0
                ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
              }`}
            title="Auditoria técnica de endereços e vínculos"
          >
            {auditCounts.total === 0 ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5" />
            )}
            <span className="hidden xl:inline">Auditoria</span>
            {auditCounts.total > 0 && (
              <span className="rounded-full bg-white/80 px-1.5 font-mono text-[10px] font-bold dark:bg-slate-900/80">
                {auditCounts.total}
              </span>
            )}
          </button>

          {/* Change Audit History button */}
          <button
            type="button"
            onClick={onOpenHistory}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            title="Histórico de alterações na nuvem e restauração de versões"
          >
            <History className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span className="hidden 2xl:inline">Histórico</span>
          </button>

          {/* Field Mode toggle */}
          <button
            type="button"
            onClick={toggleFieldMode}
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${fieldMode
              ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs hover:bg-emerald-700'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            title={
              fieldMode
                ? 'Sair do Modo Campo e voltar à edição'
                : 'Ativar Modo Campo (somente leitura para conferência no pátio)'
            }
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {fieldMode ? 'Sair Modo Campo' : 'Modo Campo'}
            </span>
          </button>

          {!fieldMode && (
            <button
              type="button"
              onClick={onOpenFuels}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              title="Configurar cores e siglas de combustíveis"
            >
              <Palette className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span className="hidden 2xl:inline">Combustíveis</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSummary}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            title="Abrir Tabela Resumo de Tanques e Bicos"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="hidden md:inline">Resumo</span>
          </button>

          {!fieldMode && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleFileChange}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 xl:flex dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                title="Abrir arquivo .json de posto"
              >
                <FolderOpen className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={handleSaveJson}
                className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 xl:flex dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                title="Salvar projeto em arquivo .json"
              >
                <Save className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          {canInstall && (
            <button
              type="button"
              onClick={promptInstall}
              className="flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
              title="Instalar MapaPista como aplicativo offline"
            >
              <MonitorDown className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Instalar App</span>
            </button>
          )}

          {/* Cloud Firestore Sync / Auth button */}
          <button
            type="button"
            onClick={onOpenAuth}
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${!cloudUser
              ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              : syncStatus === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300'
                : syncStatus === 'offline'
                  ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
              }`}
            title={
              cloudUser
                ? `Conectado como ${cloudUser.email ?? cloudUser.displayName ?? 'usuário'} — Gerenciar sincronização Firestore`
                : 'Conectar ao Cloud Firestore'
            }
          >
            {!cloudUser ? (
              <Cloud className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            ) : syncStatus === 'syncing' ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : syncStatus === 'offline' || syncStatus === 'error' ? (
              <CloudOff className="h-3.5 w-3.5" />
            ) : (
              <Cloud className="h-3.5 w-3.5" />
            )}
            <span className="hidden lg:inline">
              {cloudUser
                ? syncStatus === 'syncing'
                  ? 'Sincronizando'
                  : 'Firestore'
                : 'Nuvem'}
            </span>
          </button>

          {/* Export Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((o) => !o)}
              disabled={exporting !== null}
              className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {exporting ? 'Gerando...' : 'Exportar'}
              </span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>

            {exportOpen ? (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setExportOpen(false)}
                />
                <div className="absolute right-0 z-50 mt-1.5 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={handleExportPng}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <FileImage className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <div>
                      <div className="font-semibold">
                        Exportar PNG (Alta Res.)
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Fundo branco + legenda automática
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPdf}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <FileText className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                    <div>
                      <div className="font-semibold">
                        Exportar PDF (Relatório)
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Mapa + legenda + tabelas resumo
                      </div>
                    </div>
                  </button>
                  <div className="my-1 h-px bg-slate-200 dark:bg-slate-800" />
                  <button
                    type="button"
                    onClick={() => {
                      setExportOpen(false);
                      handleSaveJson();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <FileJson className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <div>
                      <div className="font-semibold">
                        Backup Projeto (.json)
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Arquivo editável por posto
                      </div>
                    </div>
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </header>
    );
  }
);
