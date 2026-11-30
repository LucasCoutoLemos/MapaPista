import React from 'react';
import { Cpu, RotateCw, Sliders } from 'lucide-react';
import {
  EQUIPMENT_CATALOG,
  isEquipmentReferenceKind,
} from '../../../data/equipmentCatalog';
import { useStationStore } from '../../../store/useStationStore';
import { InspectorShell } from './InspectorShell';
import { RotationControl } from './RotationControl';

interface ReferenceInspectorProps {
  referenceId: string;
}

export const ReferenceInspector: React.FC<ReferenceInspectorProps> = ({
  referenceId,
}) => {
  const refEl = useStationStore((s) =>
    s.station.references.find((r) => r.id === referenceId)
  );
  const updateReference = useStationStore((s) => s.updateReference);
  const rotateSelected = useStationStore((s) => s.rotateSelected);

  if (!refEl) return null;

  const equipmentSpec = isEquipmentReferenceKind(refEl.kind)
    ? EQUIPMENT_CATALOG[refEl.kind]
    : null;

  const minWidth = equipmentSpec ? 90 : 60;
  const minHeight = equipmentSpec ? 48 : 32;

  return (
    <InspectorShell
      icon={
        equipmentSpec ? (
          <Cpu className="h-4 w-4 text-blue-600 dark:text-blue-400" />
        ) : (
          <Sliders className="h-4 w-4 text-blue-600 dark:text-blue-400" />
        )
      }
      title={equipmentSpec ? equipmentSpec.categoryLabel : 'Referência Espacial'}
    >
      {equipmentSpec ? (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/60">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {equipmentSpec.detail}
          </span>
          <span
            className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
            style={{ backgroundColor: equipmentSpec.accentColor }}
          >
            {equipmentSpec.shortBadge}
          </span>
        </div>
      ) : null}

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
          {refEl.kind === 'text'
            ? 'Texto / Anotação Técnica'
            : equipmentSpec
              ? 'Identificação'
              : 'Rótulo'}
        </label>
        {refEl.kind === 'text' ? (
          <textarea
            rows={4}
            value={refEl.label}
            onChange={(e) =>
              updateReference(refEl.id, { label: e.target.value })
            }
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        ) : (
          <input
            type="text"
            value={refEl.label}
            onChange={(e) =>
              updateReference(refEl.id, { label: e.target.value })
            }
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        )}
      </div>

      {equipmentSpec ? (
        <div className="space-y-2.5 border-t border-slate-200 pt-2.5 dark:border-slate-800">
          {equipmentSpec.fields.map((field) => {
            const val = refEl.metadata?.[field.key] ?? '';
            return (
              <div key={field.key}>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {field.label}
                </label>
                {field.multiline ? (
                  <textarea
                    rows={3}
                    value={val}
                    placeholder={field.placeholder}
                    onChange={(e) =>
                      updateReference(refEl.id, {
                        metadata: { [field.key]: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                ) : (
                  <input
                    type="text"
                    value={val}
                    placeholder={field.placeholder}
                    onChange={(e) =>
                      updateReference(refEl.id, {
                        metadata: { [field.key]: e.target.value },
                      })
                    }
                    className={`w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white ${
                      field.mono ? 'font-mono font-semibold' : ''
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Largura (px)
          </label>
          <input
            type="number"
            min={minWidth}
            step={10}
            value={refEl.width}
            onChange={(e) =>
              updateReference(refEl.id, {
                width: Math.max(minWidth, Number(e.target.value) || minWidth),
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
            min={minHeight}
            step={10}
            value={refEl.height}
            onChange={(e) =>
              updateReference(refEl.id, {
                height: Math.max(minHeight, Number(e.target.value) || minHeight),
              })
            }
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Rotação ({refEl.rotation}°)
          </label>
          <button
            type="button"
            onClick={() => rotateSelected(45)}
            className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            <RotateCw className="h-3 w-3" />
            <span>+45°</span>
          </button>
        </div>
        <RotationControl
          value={refEl.rotation}
          onChange={(deg) => updateReference(refEl.id, { rotation: deg })}
        />
      </div>
    </InspectorShell>
  );
};
