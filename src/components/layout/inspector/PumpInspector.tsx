import React, { useMemo } from 'react';
import { AlertTriangle, Fuel, Plus, Trash2 } from 'lucide-react';
import { useStationStore } from '../../../store/useStationStore';
import type { Nozzle, PumpPreset } from '../../../types/station';
import {
  buildFuelMap,
  buildTankMap,
  formatLiters,
  getCompartmentTankLabel,
  resolveNozzleFuel,
} from '../../../utils/summary';
import { InspectorShell } from './InspectorShell';
import { RotationControl } from './RotationControl';

interface PumpInspectorProps {
  pumpId: string;
  focusedNozzleId?: string;
}

export const PumpInspector: React.FC<PumpInspectorProps> = ({
  pumpId,
  focusedNozzleId,
}) => {
  const pump = useStationStore((s) =>
    s.station.pumps.find((p) => p.id === pumpId)
  );
  const tanks = useStationStore((s) => s.station.tanks);
  const fuels = useStationStore((s) => s.station.fuels);

  const updatePump = useStationStore((s) => s.updatePump);
  const updatePumpPreset = useStationStore((s) => s.updatePumpPreset);
  const updateNozzle = useStationStore((s) => s.updateNozzle);
  const addNozzleToSide = useStationStore((s) => s.addNozzleToSide);
  const removeNozzle = useStationStore((s) => s.removeNozzle);

  const fuelMap = useMemo(() => buildFuelMap(fuels), [fuels]);
  const tankMap = useMemo(() => buildTankMap(tanks), [tanks]);

  const tankOptions = useMemo(() => {
    const opts: Array<{ key: string; label: string }> = [];
    for (const t of tanks) {
      for (const c of t.compartments) {
        const fuel = fuelMap.get(c.combustivelId);
        const prefix = getCompartmentTankLabel(t, c);
        opts.push({
          key: `${t.id}::${c.id}`,
          label: `${prefix} • ${fuel?.code ?? 'N/D'} (${formatLiters(c.capacidadeLitros)})`,
        });
      }
    }
    return opts;
  }, [tanks, fuelMap]);

  if (!pump) return null;

  const sideA = pump.nozzles
    .filter((n) => n.lado === 'A')
    .sort((a, b) => a.posicao - b.posicao);
  const sideB = pump.nozzles
    .filter((n) => n.lado === 'B')
    .sort((a, b) => a.posicao - b.posicao);

  const renderNozzleGroup = (side: 'A' | 'B', nozzles: Nozzle[]) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold tracking-wider text-white uppercase dark:bg-slate-700">
          Lado {side} ({nozzles.length})
        </span>
        {nozzles.length < 4 ? (
          <button
            type="button"
            onClick={() => addNozzleToSide(pump.id, side)}
            className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            <Plus className="h-3 w-3" />
            <span>Bico</span>
          </button>
        ) : null}
      </div>

      {nozzles.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 p-2 text-center text-[11px] text-slate-400 dark:border-slate-700">
          Sem bicos no Lado {side}.
        </div>
      ) : (
        <div className="space-y-2">
          {nozzles.map((noz) => {
            const resolved = resolveNozzleFuel(noz, tankMap, fuelMap);
            const isFocused = focusedNozzleId === noz.id;
            const selectValue =
              noz.tanqueId && noz.compartimentoId
                ? `${noz.tanqueId}::${noz.compartimentoId}`
                : noz.tanqueId
                  ? (() => {
                      const firstComp = tankMap.get(noz.tanqueId)?.compartments[0]?.id;
                      return firstComp ? `${noz.tanqueId}::${firstComp}` : '';
                    })()
                  : '';

            return (
              <div
                key={noz.id}
                className={`rounded-xl border p-2.5 transition ${
                  isFocused
                    ? 'border-blue-500 bg-blue-50/50 ring-2 ring-blue-500/20 dark:bg-blue-950/30'
                    : 'border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/50'
                }`}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-3 w-3 rounded-full border border-black/10"
                      style={{
                        backgroundColor: resolved.fuel?.color ?? '#94A3B8',
                      }}
                    />
                    <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100">
                      Bico {noz.numeroFisico || '--'}
                    </span>
                    {resolved.fuel ? (
                      <span
                        className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
                        style={{ backgroundColor: resolved.fuel.color }}
                      >
                        {resolved.fuel.code}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        Sem tanque
                      </span>
                    )}
                  </div>

                  {pump.nozzles.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeNozzle(pump.id, noz.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                      title="Remover bico"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>

                <div className="mb-2 grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="mb-0.5 block text-[10px] font-medium text-slate-500">
                      Nº Físico
                    </label>
                    <input
                      type="text"
                      value={noz.numeroFisico}
                      onChange={(e) =>
                        updateNozzle(pump.id, noz.id, {
                          numeroFisico: e.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs font-bold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] font-medium text-slate-500">
                      End. Lógico
                    </label>
                    <input
                      type="text"
                      value={noz.enderecoLogico}
                      placeholder="Ex: 04, 44"
                      onChange={(e) =>
                        updateNozzle(pump.id, noz.id, {
                          enderecoLogico: e.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-0.5 block text-[10px] font-medium text-slate-500">
                    Tanque Vinculado
                  </label>
                  <select
                    value={selectValue}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) {
                        updateNozzle(pump.id, noz.id, {
                          tanqueId: null,
                          compartimentoId: null,
                        });
                      } else {
                        const [tId, cId] = val.split('::');
                        updateNozzle(pump.id, noz.id, {
                          tanqueId: tId,
                          compartimentoId: cId,
                        });
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="">— Sem vínculo —</option>
                    {tankOptions.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <InspectorShell
      icon={<Fuel className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
      title="Propriedades da Bomba"
    >
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Número
          </label>
          <input
            type="text"
            value={pump.numero}
            onChange={(e) => updatePump(pump.id, { numero: e.target.value })}
            className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Modelo (opcional)
          </label>
          <input
            type="text"
            value={pump.modelo}
            placeholder="Ex: Helix 5000"
            onChange={(e) => updatePump(pump.id, { modelo: e.target.value })}
            className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Preset de Bicos
        </label>
        <select
          value={pump.preset}
          onChange={(e) =>
            updatePumpPreset(pump.id, e.target.value as PumpPreset)
          }
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          <option value="simple-1">Simples (1 bico)</option>
          <option value="simple-2">Simples (2 bicos: 1A + 1B)</option>
          <option value="quad">Quádrupla (4 bicos: 2A + 2B)</option>
          <option value="sextuple">Sêxtupla (6 bicos: 3A + 3B)</option>
          <option value="octuple">Óctupla (8 bicos: 4A + 4B)</option>
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Rotação
        </label>
        <RotationControl
          value={pump.rotation}
          onChange={(deg) => updatePump(pump.id, { rotation: deg })}
        />
      </div>

      <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
        <span>Exibir rótulos Lado A / Lado B</span>
        <input
          type="checkbox"
          checked={pump.mostrarLados}
          onChange={(e) =>
            updatePump(pump.id, { mostrarLados: e.target.checked })
          }
          className="h-4 w-4 rounded accent-blue-600"
        />
      </label>

      <div className="space-y-4 border-t border-slate-200 pt-3 dark:border-slate-800">
        <h3 className="text-xs font-bold text-slate-600 dark:text-slate-300">
          Configuração dos Bicos
        </h3>
        {renderNozzleGroup('A', sideA)}
        {renderNozzleGroup('B', sideB)}
      </div>
    </InspectorShell>
  );
};
