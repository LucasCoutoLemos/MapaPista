import React from 'react';
import { Keyboard } from 'lucide-react';
import { Modal } from '../common/Modal';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'H / V', desc: 'Alternar entre Mover (Pan) e Seleção em Caixa' },
  { keys: 'Shift + Clique', desc: 'Adicionar/remover elemento da seleção múltipla' },
  { keys: 'Shift + Arrastar fundo', desc: 'Caixa de seleção múltipla rápida' },
  { keys: 'Arrastar fundo / Espaço + Arrastar', desc: 'Mover câmera (Pan)' },
  { keys: 'Scroll do mouse', desc: 'Zoom no cursor' },
  { keys: 'L', desc: 'Travar / Destravar elemento(s) selecionado(s)' },
  { keys: 'R', desc: 'Rotacionar elemento(s) selecionado(s) (+90°)' },
  { keys: 'Delete / Backspace', desc: 'Excluir elemento(s) selecionado(s)' },
  { keys: 'Ctrl + D', desc: 'Duplicar elemento selecionado' },
  { keys: 'Ctrl + Z', desc: 'Desfazer ação' },
  { keys: 'Ctrl + Y / Ctrl + Shift + Z', desc: 'Refazer ação' },
  { keys: '+ / - / 0', desc: 'Aumentar zoom / Diminuir / Ajustar à tela' },
  { keys: 'Esc', desc: 'Limpar seleção / fechar janela' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({
  open,
  onClose,
}) => {
  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      title="Atalhos do Estúdio"
      icon={<Keyboard className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
    >
      <div className="divide-y divide-slate-100 overflow-y-auto p-4 dark:divide-slate-800">
        {SHORTCUTS.map((item) => (
          <div
            key={item.keys}
            className="flex items-center justify-between gap-4 py-2 text-xs"
          >
            <span className="text-slate-600 dark:text-slate-300">
              {item.desc}
            </span>
            <kbd className="shrink-0 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {item.keys}
            </kbd>
          </div>
        ))}
      </div>
    </Modal>
  );
};
