import React, { useMemo } from 'react';
import { Cylinder } from 'lucide-react';
import { useStationStore } from '../../../store/useStationStore';
import type { Nozzle } from '../../../types/station';
import { buildFuelMap } from '../../../utils/summary';
import { InspectorShell } from './InspectorShell';
import { RotationControl } from './RotationControl';

interface TankInspectorProps {
  tankId: string;
}

const COMPARTMENT_COUNTS = [
  [1, 'Simples'],
  [2, 'Bipartido'],
  [3, 'Tripartido'],
] as const;

const CAPACITY_PRESETS = [10000, 15000, 20000, 30000];

export const TankInspector: React.FC<TankInspectorProps> = ({ tankId }) => {
  const tank = useStationStore((s) =>
    s.station.tanks.find((t) => t.id === tankId)
  );
  const fuels = useStationStore((s) => s.station.fuels);
  const pumps = useStationStore((s) => s.station.pumps);

  const updateTank = useStationStore((s) => s.updateTank);
  const setTankCompartmentCount = useStationStore((s) => s.setTankCompartmentCount);
  const updateTankCompartment = useStationStore((s) => s.updateTankCompartment);

  const fuelMap = useMemo(() => buildFuelMap(fuels), [fuels]);

  if (!tank) return null;

  const linkedNozzles: Array<{ pumpNumero: string; nozzle: Nozzle }> = [];
  for (const p of pumps) {
    for (const n of p.nozzles) {
      if (n.tanqueId === tank.id) {
        linkedNozzles.push({ pumpNumero: p.numero, nozzle: n });
      }
    }
  }

  return (
    <InspectorShell
      icon={<Cylinder className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
      title="Propriedades do Tanque"
    >
      {tank.compartments.length === 1 ? (
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Identificação do Tanque (LMC)
          </label>
          <input
            type="text"
            value={tank.numero}
            onChange={(e) => updateTank(tank.id, { numero: e.target.value })}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
      ) : (
        <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 px-3 py-2 dark:border-blue-900/60 dark:bg-blue-950/30">
          <div className="text-[11px] font-semibold text-blue-800 dark:text-blue-300">
            Casco compartilhado: <span className="font-mono">{tank.numero}</span>
          </div>
          <p className="mt-0.5 text-[10px] text-blue-700/80 dark:text-blue-300/80">
            Cada compartimento possui seu próprio número sequencial de tanque no LMC.
          </p>
        </div>
      )}

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Orientação
        </label>
        <RotationControl
          value={tank.rotation}
          onChange={(deg) => updateTank(tank.id, { rotation: deg })}
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Compartimentação
        </label>
        <div className="grid grid-cols-3 gap-1">
          {COMPARTMENT_COUNTS.map(([cnt, title]) => (
            <button
              key={cnt}
              type="button"
              onClick={() => setTankCompartmentCount(tank.id, cnt)}
              className={`rounded-lg border py-1.5 text-xs font-semibold transition ${
                tank.compartments.length === cnt
                  ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {title}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5">
        {tank.compartments.map((comp, idx) => {
          const fuel = fuelMap.get(comp.combustivelId);
          return (
            <div
              key={comp.id}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/50"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                  {tank.compartments.length > 1
                    ? `${idx + 1}º Compartimento (${comp.label})`
                    : 'Produto e Capacidade'}
                </span>
                <span
                  className="rounded-md px-2 py-0.5 font-mono text-[10px] font-bold text-white"
                  style={{ backgroundColor: fuel?.color ?? '#64748B' }}
                >
                  {fuel?.code ?? 'N/D'}
                </span>
              </div>

              <div className="space-y-2">
                {tank.compartments.length > 1 ? (
                  <div>
                    <label className="mb-0.5 block text-[10px] font-medium text-slate-500">
                      Nº do Tanque (LMC)
                    </label>
                    <input
                      type="text"
                      value={comp.label}
                      onChange={(e) =>
                        updateTankCompartment(tank.id, comp.id, {
                          label: e.target.value,
                        })
                      }
                      placeholder={`Ex: T0${idx + 1}`}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                ) : null}
                <select
                  value={comp.combustivelId}
                  onChange={(e) =>
                    updateTankCompartment(tank.id, comp.id, {
                      combustivelId: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  {fuels.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.code} — {f.name}
                    </option>
                  ))}
                </select>

                <div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={comp.capacidadeLitros}
                      onChange={(e) =>
                        updateTankCompartment(tank.id, comp.id, {
                          capacidadeLitros: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <span className="text-xs font-medium text-slate-500">L</span>
                  </div>
                  <div className="mt-1.5 flex gap-1">
                    {CAPACITY_PRESETS.map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() =>
                          updateTankCompartment(tank.id, comp.id, {
                            capacidadeLitros: val,
                          })
                        }
                        className={`flex-1 rounded-md border py-0.5 font-mono text-[10px] font-semibold transition ${
                          comp.capacidadeLitros === val
                            ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'border-slate-200 bg-white text-slate-500 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                        }`}
                      >
                        {val / 1000}k
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Observação
        </label>
        <textarea
          rows={2}
          value={tank.observacao}
          onChange={(e) => updateTank(tank.id, { observacao: e.target.value })}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
      </div>

      <div>
        <div className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
          Bicos Vinculados ({linkedNozzles.length})
        </div>
        {linkedNozzles.length === 0 ? (
          <p className="text-[11px] text-slate-400">
            Nenhum bico ligado a este tanque ainda.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {linkedNozzles.map(({ pumpNumero, nozzle }) => (
              <span
                key={nozzle.id}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Bico {nozzle.numeroFisico}
                <span className="text-[10px] font-normal text-slate-500">
                  ({pumpNumero} L.{nozzle.lado})
                </span>
              </span>
            ))}
          </div>
        )}
      </div>
    </InspectorShell>
  );
};
