import React from 'react';
import {
  BoxSelect,
  Crosshair,
  GitBranch,
  Hand,
  Hash,
  Keyboard,
  Spline,
  Workflow,
} from 'lucide-react';
import { useStationStore } from '../../store/useStationStore';

interface LayerControlsProps {
  onOpenShortcuts: () => void;
}

export const LayerControls: React.FC<LayerControlsProps> = React.memo(
  ({ onOpenShortcuts }) => {
    const showConnections = useStationStore((s) => s.layers.showConnections);
    const pipeStyle = useStationStore((s) => s.layers.pipeStyle);
    const showLogicalAddresses = useStationStore(
      (s) => s.layers.showLogicalAddresses
    );
    const focusModeEnabled = useStationStore((s) => s.layers.focusModeEnabled);
    const canvasTool = useStationStore((s) => s.canvasTool);
    const fieldMode = useStationStore((s) => s.fieldMode);

    const updateLayer = useStationStore((s) => s.updateLayer);
    const setCanvasTool = useStationStore((s) => s.setCanvasTool);

    return (
      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/90 bg-white/92 px-2.5 py-1.5 shadow-lg backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/92">
        {!fieldMode && (
          <>
            <div className="flex items-center rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setCanvasTool('pan')}
                className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                  canvasTool === 'pan'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
                title="Mover câmera (H)"
              >
                <Hand className="h-3 w-3" />
                <span>Mover</span>
              </button>
              <button
                type="button"
                onClick={() => setCanvasTool('select')}
                className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                  canvasTool === 'select'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
                title="Seleção em caixa (V) ou Shift+Arrastar"
              >
                <BoxSelect className="h-3 w-3" />
                <span>Selecionar</span>
              </button>
            </div>
            <div className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />
          </>
        )}

        <button
          type="button"
          onClick={() => updateLayer('showConnections', !showConnections)}
          className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
            showConnections
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
          title="Mostrar/Ocultar linhas de tubulação (Tanque → Bico)"
        >
          <GitBranch className="h-3.5 w-3.5" />
          <span>Tubulação</span>
        </button>

        <div className="flex items-center rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => updateLayer('pipeStyle', 'curved')}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
              pipeStyle === 'curved'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
            title="Linhas curvas suaves"
          >
            <Spline className="h-3 w-3" />
            <span>Curva</span>
          </button>
          <button
            type="button"
            onClick={() => updateLayer('pipeStyle', 'orthogonal')}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
              pipeStyle === 'orthogonal'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
            title="Linhas ortogonais estilo CAD"
          >
            <Workflow className="h-3 w-3" />
            <span>Ortogonal</span>
          </button>
        </div>

        <div className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />

        <button
          type="button"
          onClick={() =>
            updateLayer('showLogicalAddresses', !showLogicalAddresses)
          }
          className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
            showLogicalAddresses
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
          title="Exibir/ocultar endereços lógicos dos bicos no diagrama"
        >
          <Hash className="h-3.5 w-3.5" />
          <span>End. Lógicos</span>
        </button>

        <button
          type="button"
          onClick={() => updateLayer('focusModeEnabled', !focusModeEnabled)}
          className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
            focusModeEnabled
              ? 'bg-amber-500 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
          title="Modo Foco: ao passar o mouse ou tocar em um tanque/bico, destaca suas tubulações"
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span>Modo Foco</span>
        </button>

        {!fieldMode && (
          <>
            <div className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />
            <button
              type="button"
              onClick={onOpenShortcuts}
              className="flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Atalhos do teclado"
            >
              <Keyboard className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
    );
  }
);
