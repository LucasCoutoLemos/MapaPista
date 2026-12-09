import React, { useState } from 'react';
import { Palette, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useStationStore } from '../../store/useStationStore';
import { Modal } from '../common/Modal';

interface FuelSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export const FuelSettingsModal: React.FC<FuelSettingsModalProps> = ({
  open,
  onClose,
}) => {
  const fuels = useStationStore((s) => s.station.fuels);
  const updateFuel = useStationStore((s) => s.updateFuel);
  const addFuel = useStationStore((s) => s.addFuel);
  const deleteFuel = useStationStore((s) => s.deleteFuel);
  const resetDefaultFuels = useStationStore((s) => s.resetDefaultFuels);

  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#8B5CF6');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || !newName.trim()) return;
    addFuel({
      code: newCode.trim().toUpperCase(),
      name: newName.trim(),
      color: newColor,
    });
    setNewCode('');
    setNewName('');
    setNewColor('#8B5CF6');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      title="Combustíveis e Padrão de Cores"
      subtitle="Alterar uma cor ou sigla atualiza automaticamente tanques, linhas e bicos vinculados."
      icon={
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
          <Palette className="h-4 w-4" />
        </div>
      }
      footer={
        <>
          <button
            type="button"
            onClick={resetDefaultFuels}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Restaurar Cores Padrão</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            Concluir
          </button>
        </>
      }
    >
      <div className="flex-1 space-y-3 overflow-y-auto p-5">
        <div className="space-y-2">
          {fuels.map((fuel) => (
            <div
              key={fuel.id}
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-700 dark:bg-slate-800/50"
            >
              <input
                type="color"
                value={fuel.color}
                onChange={(e) =>
                  updateFuel(fuel.id, { color: e.target.value })
                }
                aria-label={`Cor de ${fuel.name}`}
                className="h-8 w-10 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5 dark:border-slate-600"
                title="Selecionar cor"
              />
              <input
                type="text"
                value={fuel.code}
                maxLength={6}
                onChange={(e) =>
                  updateFuel(fuel.id, { code: e.target.value.toUpperCase() })
                }
                aria-label="Sigla do combustível"
                className="w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 uppercase focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                placeholder="Sigla"
              />
              <input
                type="text"
                value={fuel.name}
                onChange={(e) => updateFuel(fuel.id, { name: e.target.value })}
                aria-label="Nome do combustível"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                placeholder="Nome do combustível"
              />
              <span className="hidden font-mono text-[11px] text-slate-400 sm:inline">
                {fuel.color.toUpperCase()}
              </span>
              <button
                type="button"
                onClick={() => deleteFuel(fuel.id)}
                aria-label={`Remover ${fuel.name}`}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                title="Remover combustível"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAdd}
          className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            Adicionar Novo Combustível
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="color"
              value={newColor}
              onChange={(e) => setNewColor(e.target.value)}
              aria-label="Cor do novo combustível"
              className="h-8 w-10 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5 dark:border-slate-600"
            />
            <input
              type="text"
              value={newCode}
              maxLength={6}
              onChange={(e) => setNewCode(e.target.value.toUpperCase())}
              placeholder="Sigla (ex: S10A)"
              className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold uppercase focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nome (ex: Diesel S10 Aditivado)"
              className="min-w-[160px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="submit"
              className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Adicionar</span>
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
