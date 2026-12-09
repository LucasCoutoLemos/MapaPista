import React from 'react';
import { SquareDashed } from 'lucide-react';
import { useStationStore } from '../../../store/useStationStore';
import { InspectorShell } from './InspectorShell';
import { RotationControl } from './RotationControl';

interface IslandInspectorProps {
  islandId: string;
}

export const IslandInspector: React.FC<IslandInspectorProps> = ({
  islandId,
}) => {
  const island = useStationStore((s) =>
    s.station.islands.find((i) => i.id === islandId)
  );
  const updateIsland = useStationStore((s) => s.updateIsland);

  if (!island) return null;

  return (
    <InspectorShell
      icon={<SquareDashed className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
      title="Propriedades da Ilha"
    >
      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Rótulo da Ilha
        </label>
        <input
          type="text"
          value={island.label}
          onChange={(e) => updateIsland(island.id, { label: e.target.value })}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Largura (px)
          </label>
          <input
            type="number"
            min={140}
            step={10}
            value={island.width}
            onChange={(e) =>
              updateIsland(island.id, {
                width: Math.max(140, Number(e.target.value) || 140),
              })
            }
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Altura (px)
          </label>
          <input
            type="number"
            min={100}
            step={10}
            value={island.height}
            onChange={(e) =>
              updateIsland(island.id, {
                height: Math.max(100, Number(e.target.value) || 100),
              })
            }
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Rotação
        </label>
        <RotationControl
          value={island.rotation}
          onChange={(deg) => updateIsland(island.id, { rotation: deg })}
        />
      </div>
    </InspectorShell>
  );
};
