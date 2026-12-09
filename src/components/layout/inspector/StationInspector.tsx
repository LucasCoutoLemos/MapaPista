import React from 'react';
import { FilePlus2, RotateCcw, Sliders } from 'lucide-react';
import { useStationStore } from '../../../store/useStationStore';
import { formatLiters } from '../../../utils/summary';
import { InspectorShell } from './InspectorShell';

export const StationInspector: React.FC = () => {
  const nome = useStationStore((s) => s.station.nome);
  const endereco = useStationStore((s) => s.station.endereco);
  const observacoes = useStationStore((s) => s.station.observacoes);
  const tanks = useStationStore((s) => s.station.tanks);
  const pumps = useStationStore((s) => s.station.pumps);

  const updateStationMeta = useStationStore((s) => s.updateStationMeta);
  const resetToSample = useStationStore((s) => s.resetToSample);
  const resetToBlank = useStationStore((s) => s.resetToBlank);

  const totalLiters = tanks.reduce(
    (acc, t) => acc + t.compartments.reduce((cAcc, c) => cAcc + c.capacidadeLitros, 0),
    0
  );
  const totalNozzles = pumps.reduce((acc, p) => acc + p.nozzles.length, 0);

  return (
    <InspectorShell
      icon={<Sliders className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
      title="Dados do Posto"
      showEntityActions={false}
    >
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="text-[11px] font-medium text-slate-500">Tanques</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
            {tanks.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="text-[11px] font-medium text-slate-500">
            Bombas e bicos
          </div>
          <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
            {pumps.length}{' '}
            <span className="text-xs font-medium text-slate-500">
              / {totalNozzles} bicos
            </span>
          </div>
        </div>
        <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="text-[11px] font-medium text-slate-500">
            Capacidade total armazenada
          </div>
          <div className="mt-0.5 font-mono text-base font-bold text-blue-600 dark:text-blue-400">
            {formatLiters(totalLiters)}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Nome / Razão Social
          </label>
          <input
            type="text"
            value={nome}
            onChange={(e) => updateStationMeta({ nome: e.target.value })}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Endereço / Localização
          </label>
          <input
            type="text"
            value={endereco}
            onChange={(e) => updateStationMeta({ endereco: e.target.value })}
            placeholder="Ex: Av. Brasil, 1450 — Centro"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Observações Gerais
          </label>
          <textarea
            rows={3}
            value={observacoes}
            onChange={(e) => updateStationMeta({ observacoes: e.target.value })}
            placeholder="Informações de automação, concentrador ou pista..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
      </div>

      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-3 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
        Selecione qualquer tanque, ilha, bomba ou referência no mapa para editar
        suas propriedades.
      </div>

      <div className="space-y-2 pt-2">
        <button
          type="button"
          onClick={() => {
            if (
              window.confirm(
                'Carregar o Posto de Exemplo substituirá o diagrama atual (você pode usar Ctrl+Z se precisar desfazer). Continuar?'
              )
            ) {
              resetToSample();
            }
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Carregar Posto Exemplo</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (
              window.confirm(
                'Criar um novo mapa em branco? (Você pode desfazer com Ctrl+Z)'
              )
            ) {
              resetToBlank();
            }
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          <span>Novo Mapa em Branco</span>
        </button>
      </div>
    </InspectorShell>
  );
};
