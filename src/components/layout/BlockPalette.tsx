import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Cylinder,
  Fuel,
  Gauge,
  LayoutGrid,
  Monitor,
  Navigation,
  Network,
  Palette,
  PanelTop,
  Plus,
  Radio,
  Router,
  Server,
  Smartphone,
  SquareDashed,
  Store,
  Type,
  Wifi,
  Wind,
  Zap,
} from 'lucide-react';
import {
  EQUIPMENT_CATALOG,
  EQUIPMENT_KIND_ORDER,
} from '../../data/equipmentCatalog';
import { useStationStore } from '../../store/useStationStore';
import type {
  EquipmentReferenceKind,
  PaletteDragItem,
  PumpPreset,
  ReferenceKind,
} from '../../types/station';
import { formatLiters, getUsedFuelsFromParts } from '../../utils/summary';

interface BlockPaletteProps {
  onOpenFuels: () => void;
}

const TANK_COUNTS = [1, 2, 3] as const;

const PUMP_PRESETS: ReadonlyArray<{
  preset: PumpPreset;
  label: string;
  detail: string;
}> = [
  { preset: 'simple-1', label: 'Bomba Simples (1)', detail: '1 bico (Lado A)' },
  {
    preset: 'simple-2',
    label: 'Bomba Simples (2)',
    detail: '1 Lado A + 1 Lado B',
  },
  { preset: 'quad', label: 'Bomba Quádrupla', detail: '2 Lado A + 2 Lado B' },
  {
    preset: 'sextuple',
    label: 'Bomba Sêxtupla',
    detail: '3 Lado A + 3 Lado B',
  },
  { preset: 'octuple', label: 'Bomba Óctupla', detail: '4 Lado A + 4 Lado B' },
];

const SPATIAL_REFERENCE_BLOCKS: ReadonlyArray<{
  kind: 'store' | 'street' | 'arrow' | 'text';
  label: string;
  detail: string;
  icon: React.ReactNode;
}> = [
  {
    kind: 'store',
    label: 'Loja / Escritório',
    detail: 'Edificação de referência',
    icon: <Store className="h-4 w-4 text-slate-600 dark:text-slate-300" />,
  },
  {
    kind: 'street',
    label: 'Rua / Avenida',
    detail: 'Via com rótulo editável',
    icon: <Navigation className="h-4 w-4 text-slate-600 dark:text-slate-300" />,
  },
  {
    kind: 'arrow',
    label: 'Seta Entrada/Saída',
    detail: 'Sentido dos veículos',
    icon: <ArrowRight className="h-4 w-4 text-sky-600 dark:text-sky-400" />,
  },
  {
    kind: 'text',
    label: 'Caixa de Texto',
    detail: 'Anotação técnica livre',
    icon: <Type className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
  },
];

const EQUIPMENT_ICONS: Record<EquipmentReferenceKind, React.ReactNode> = {
  concentrator: <Cpu className="h-4 w-4 text-violet-600 dark:text-violet-400" />,
  'tank-gauge': <Gauge className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
  pdv: <Monitor className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />,
  pos: <Smartphone className="h-4 w-4 text-sky-600 dark:text-sky-400" />,
  server: <Server className="h-4 w-4 text-orange-600 dark:text-orange-400" />,
  router: <Router className="h-4 w-4 text-blue-600 dark:text-blue-400" />,
  switch: <Network className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
  'wifi-ap': <Wifi className="h-4 w-4 text-teal-600 dark:text-teal-400" />,
  'rfid-controller': <Radio className="h-4 w-4 text-purple-600 dark:text-purple-400" />,
  nobreak: <Zap className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
  totem: <PanelTop className="h-4 w-4 text-rose-600 dark:text-rose-400" />,
  compressor: <Wind className="h-4 w-4 text-slate-600 dark:text-slate-300" />,
};

const AUTOMATION_BLOCKS = EQUIPMENT_KIND_ORDER.filter(
  (k) => EQUIPMENT_CATALOG[k].paletteGroup === 'automation'
).map((k) => ({
  kind: k as ReferenceKind,
  label: EQUIPMENT_CATALOG[k].label,
  detail: EQUIPMENT_CATALOG[k].detail,
  icon: EQUIPMENT_ICONS[k],
}));

const INFRA_AND_REFERENCE_BLOCKS = [
  ...EQUIPMENT_KIND_ORDER.filter(
    (k) => EQUIPMENT_CATALOG[k].paletteGroup === 'infra'
  ).map((k) => ({
    kind: k as ReferenceKind,
    label: EQUIPMENT_CATALOG[k].label,
    detail: EQUIPMENT_CATALOG[k].detail,
    icon: EQUIPMENT_ICONS[k],
  })),
  ...SPATIAL_REFERENCE_BLOCKS,
];

function handleDragStart(
  e: React.DragEvent<HTMLButtonElement>,
  payload: PaletteDragItem
) {
  e.dataTransfer.setData(
    'application/x-mapapista-block',
    JSON.stringify(payload)
  );
  e.dataTransfer.effectAllowed = 'copy';
}

export const BlockPalette: React.FC<BlockPaletteProps> = React.memo(
  ({ onOpenFuels }) => {
    const [collapsed, setCollapsed] = useState(false);

    // Subscribe strictly to tanks, pumps, and fuels (islands/references/metadata changes won't re-render palette)
    const tanks = useStationStore((s) => s.station.tanks);
    const pumps = useStationStore((s) => s.station.pumps);
    const fuels = useStationStore((s) => s.station.fuels);

    const addTank = useStationStore((s) => s.addTank);
    const addIsland = useStationStore((s) => s.addIsland);
    const addPump = useStationStore((s) => s.addPump);
    const addReference = useStationStore((s) => s.addReference);

    const renderReferenceButton = (item: {
      kind: ReferenceKind;
      label: string;
      detail: string;
      icon: React.ReactNode;
    }) => (
      <button
        key={item.kind}
        type="button"
        draggable
        onDragStart={(e) =>
          handleDragStart(e, {
            kind: 'reference',
            refKind: item.kind,
          })
        }
        onClick={() => addReference(item.kind)}
        className="group flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-left transition hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-600 dark:hover:bg-blue-950/30"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800">
            {item.icon}
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
              {item.label}
            </div>
            <div className="truncate text-[10px] text-slate-500">
              {item.detail}
            </div>
          </div>
        </div>
        <Plus className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-blue-600" />
      </button>
    );

    const usedFuels = useMemo(
      () => getUsedFuelsFromParts(tanks, pumps, fuels),
      [tanks, pumps, fuels]
    );

    if (collapsed) {
      return (
        <aside className="z-20 flex w-12 shrink-0 flex-col items-center border-r border-slate-200 bg-white py-3 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            title="Expandir Biblioteca de Blocos"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <div className="mt-4 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => addTank(1)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Adicionar Tanque Simples"
            >
              <Cylinder className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => addIsland()}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Adicionar Ilha"
            >
              <SquareDashed className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => addPump('quad')}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Adicionar Bomba Quádrupla"
            >
              <Fuel className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => addReference('concentrator')}
              className="rounded-lg p-2 text-violet-600 hover:bg-slate-100 dark:text-violet-400 dark:hover:bg-slate-800"
              title="Adicionar Concentrador de Automação"
            >
              <Cpu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => addReference('pdv')}
              className="rounded-lg p-2 text-cyan-600 hover:bg-slate-100 dark:text-cyan-400 dark:hover:bg-slate-800"
              title="Adicionar Caixa (PDV)"
            >
              <Monitor className="h-4 w-4" />
            </button>
          </div>
        </aside>
      );
    }

    return (
      <aside className="z-20 flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-xs font-bold text-slate-800 dark:text-slate-100">
              Biblioteca de Blocos
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            title="Recolher barra lateral"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-3">
          <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
            Clique para inserir ou arraste para a posição desejada no mapa.
          </p>

          <section>
            <h3 className="mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Tanques subterrâneos
            </h3>
            <div className="space-y-1.5">
              {TANK_COUNTS.map((count) => (
                <button
                  key={count}
                  type="button"
                  draggable
                  onDragStart={(e) =>
                    handleDragStart(e, { kind: 'tank', compartments: count })
                  }
                  onClick={() => addTank(count)}
                  className="group flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-left transition hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-600 dark:hover:bg-blue-950/30"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <Cylinder className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {count === 1
                          ? 'Tanque Simples'
                          : count === 2
                            ? 'Tanque Bipartido'
                            : 'Tanque Tripartido'}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {count === 1
                          ? '1 compartimento'
                          : `${count} compartimentos`}
                      </div>
                    </div>
                  </div>
                  <Plus className="h-3.5 w-3.5 text-slate-400 group-hover:text-blue-600" />
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Ilhas de pista
            </h3>
            <button
              type="button"
              draggable
              onDragStart={(e) => handleDragStart(e, { kind: 'island' })}
              onClick={() => addIsland()}
              className="group flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-left transition hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-600 dark:hover:bg-blue-950/30"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <SquareDashed className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Ilha de Abastecimento
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Base redimensionável
                  </div>
                </div>
              </div>
              <Plus className="h-3.5 w-3.5 text-slate-400 group-hover:text-blue-600" />
            </button>
          </section>

          <section>
            <h3 className="mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Bombas de combustível
            </h3>
            <div className="space-y-1.5">
              {PUMP_PRESETS.map((item) => (
                <button
                  key={item.preset}
                  type="button"
                  draggable
                  onDragStart={(e) =>
                    handleDragStart(e, { kind: 'pump', preset: item.preset })
                  }
                  onClick={() => addPump(item.preset)}
                  className="group flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-left transition hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-600 dark:hover:bg-blue-950/30"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <Fuel className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {item.label}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {item.detail}
                      </div>
                    </div>
                  </div>
                  <Plus className="h-3.5 w-3.5 text-slate-400 group-hover:text-blue-600" />
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Automação, PDV &amp; Rede
            </h3>
            <div className="space-y-1.5">
              {AUTOMATION_BLOCKS.map(renderReferenceButton)}
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Infraestrutura &amp; Referências
            </h3>
            <div className="space-y-1.5">
              {INFRA_AND_REFERENCE_BLOCKS.map(renderReferenceButton)}
            </div>
          </section>
        </div>

        <div className="border-t border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Legenda do posto
            </span>
            <button
              type="button"
              onClick={onOpenFuels}
              className="flex items-center gap-1 text-[10px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              <Palette className="h-3 w-3" />
              <span>Editar cores</span>
            </button>
          </div>

          {usedFuels.length === 0 ? (
            <p className="text-[11px] text-slate-400">
              Adicione tanques para exibir a legenda automática.
            </p>
          ) : (
            <div className="space-y-1">
              {usedFuels.map((stat) => (
                <div
                  key={stat.fuel.id}
                  className="flex items-center justify-between rounded-lg bg-white px-2 py-1 text-[11px] shadow-2xs dark:bg-slate-800"
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: stat.fuel.color }}
                    />
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                      {stat.fuel.code}
                    </span>
                    <span className="truncate text-slate-500 dark:text-slate-400">
                      {stat.fuel.name}
                    </span>
                  </div>
                  <span className="ml-2 shrink-0 font-mono text-[10px] text-slate-500">
                    {formatLiters(stat.totalLiters)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    );
  }
);
