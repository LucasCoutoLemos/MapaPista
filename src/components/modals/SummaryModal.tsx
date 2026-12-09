import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import { useStationStore } from '../../store/useStationStore';
import { exportStationPdf } from '../../utils/exportUtils';
import {
  buildEquipmentSummaryRows,
  buildNozzleSummaryRows,
  buildTankSummaryRows,
  equipmentSummaryToCsv,
  equipmentSummaryToPlainText,
  formatLiters,
  getEquipmentReportColumns,
  nozzleSummaryToCsv,
  nozzleSummaryToPlainText,
  tankSummaryToCsv,
  tankSummaryToPlainText,
} from '../../utils/summary';
import { Modal } from '../common/Modal';

interface SummaryModalProps {
  open: boolean;
  onClose: () => void;
}

type SummaryTabId = 'tanks' | 'nozzles' | 'equipment';

export const SummaryModal: React.FC<SummaryModalProps> = ({ open, onClose }) => {
  const [tab, setTab] = useState<SummaryTabId>('tanks');
  const [exportingPdf, setExportingPdf] = useState(false);

  const station = useStationStore((s) => s.station);
  const layers = useStationStore((s) => s.layers);
  const addToast = useStationStore((s) => s.addToast);

  const tankRows = useMemo(() => buildTankSummaryRows(station), [station]);
  const nozzleRows = useMemo(() => buildNozzleSummaryRows(station), [station]);
  const equipmentRows = useMemo(
    () => buildEquipmentSummaryRows(station),
    [station]
  );
  const equipmentCols = useMemo(
    () => getEquipmentReportColumns(equipmentRows),
    [equipmentRows]
  );

  const availableTabs = useMemo(() => {
    const list: Array<{ id: SummaryTabId; label: string; count: number }> = [];
    if (tankRows.length > 0) {
      list.push({ id: 'tanks', label: 'Por Tanque', count: tankRows.length });
    }
    if (nozzleRows.length > 0) {
      list.push({ id: 'nozzles', label: 'Por Bico', count: nozzleRows.length });
    }
    if (equipmentRows.length > 0) {
      list.push({
        id: 'equipment',
        label: 'Equipamentos & Rede',
        count: equipmentRows.length,
      });
    }
    return list;
  }, [tankRows.length, nozzleRows.length, equipmentRows.length]);

  const activeTab: SummaryTabId | null = availableTabs.some((t) => t.id === tab)
    ? tab
    : (availableTabs[0]?.id ?? null);

  useEffect(() => {
    if (activeTab && activeTab !== tab) {
      setTab(activeTab);
    }
  }, [activeTab, tab]);

  const unlinkedCount = nozzleRows.filter((n) => n.isUnlinked).length;
  const totalLiters = tankRows.reduce((acc, r) => acc + r.capacidadeLitros, 0);

  const handleCopy = async (format: 'csv' | 'text') => {
    if (!activeTab) return;
    const content =
      activeTab === 'tanks'
        ? format === 'csv'
          ? tankSummaryToCsv(tankRows)
          : tankSummaryToPlainText(station.nome, tankRows)
        : activeTab === 'nozzles'
          ? format === 'csv'
            ? nozzleSummaryToCsv(nozzleRows)
            : nozzleSummaryToPlainText(station.nome, nozzleRows)
          : format === 'csv'
            ? equipmentSummaryToCsv(equipmentRows)
            : equipmentSummaryToPlainText(station.nome, equipmentRows);

    try {
      await navigator.clipboard.writeText(content);
      addToast(
        'success',
        `Tabela (${format.toUpperCase()}) copiada para a área de transferência.`
      );
    } catch {
      addToast('error', 'Não foi possível copiar para a área de transferência.');
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportStationPdf(station, layers);
      addToast('success', 'PDF com mapa e tabela resumo exportado.');
    } catch {
      addToast('error', 'Erro ao gerar o PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-5xl"
      title={`Tabela Resumo de Conferência — ${station.nome}`}
      subtitle="Exibe somente os tanques, bicos e equipamentos presentes no canvas"
      icon={
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
          <FileSpreadsheet className="h-4 w-4" />
        </div>
      }
      footer={
        <>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!activeTab}
              onClick={() => handleCopy('csv')}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copiar CSV</span>
            </button>
            <button
              type="button"
              disabled={!activeTab}
              onClick={() => handleCopy('text')}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copiar Texto</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exportingPdf}
            className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>
              {exportingPdf ? 'Gerando PDF...' : 'Exportar PDF Completo'}
            </span>
          </button>
        </>
      }
    >
      {/* Sub-toolbar: Canvas-only Tabs + Unlinked warning */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-2.5 dark:border-slate-800 dark:bg-slate-900/50">
        {availableTabs.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
            {availableTabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${activeTab === item.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
              >
                {item.label} ({item.count})
              </button>
            ))}
          </div>
        ) : (
          <span className="text-xs font-medium text-slate-500">
            Nenhum item técnico adicionado ao canvas ainda.
          </span>
        )}

        {nozzleRows.length > 0 && unlinkedCount > 0 ? (
          <div className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>
              {unlinkedCount}{' '}
              {unlinkedCount === 1
                ? 'bico sem tanque vinculado'
                : 'bicos sem tanque vinculado'}
            </span>
          </div>
        ) : null}
      </div>

      {/* Table Content */}
      <div className="flex-1 overflow-auto p-5">
        {!activeTab ? (
          <div className="py-12 text-center text-xs text-slate-400">
            Adicione tanques, bombas/bicos ou equipamentos de automação e rede no
            canvas para gerar os relatórios automaticamente.
          </div>
        ) : activeTab === 'tanks' ? (
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <th className="px-3 py-2.5">Nº Tanque</th>
                <th className="px-3 py-2.5">Produto</th>
                <th className="px-3 py-2.5 text-right">Capacidade</th>
                <th className="px-3 py-2.5 text-center">Qtd. Bicos</th>
                <th className="px-3 py-2.5">Bicos Vinculados</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {tankRows.map((row) => (
                <tr
                  key={`${row.tankId}-${row.compartmentId}`}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <td className="px-3 py-2.5 font-mono font-bold text-slate-900 dark:text-white">
                    {row.tanqueLabel}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: row.color }}
                      />
                      <span className="font-mono font-bold">
                        {row.produtoCode}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {row.produtoName}
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-700 dark:text-slate-200">
                    {formatLiters(row.capacidadeLitros)}
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800 dark:text-slate-100">
                    {row.qtdBicos}
                  </td>
                  <td className="px-3 py-2.5">
                    {row.bicos.length === 0 ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {row.bicos.map((b, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            {b.numeroFisico}
                            {b.enderecoLogico ? (
                              <span className="text-slate-400">
                                [{b.enderecoLogico}]
                              </span>
                            ) : null}
                            <span className="font-sans text-[10px] font-normal text-slate-500">
                              ({b.bombaNumero} L.{b.lado})
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold dark:border-slate-700 dark:bg-slate-800/60">
                <td className="px-3 py-2.5" colSpan={2}>
                  Total ({tankRows.length} compartimento(s))
                </td>
                <td className="px-3 py-2.5 text-right font-mono">
                  {formatLiters(totalLiters)}
                </td>
                <td className="px-3 py-2.5 text-center font-mono">
                  {tankRows.reduce((acc, r) => acc + r.qtdBicos, 0)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        ) : activeTab === 'nozzles' ? (
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <th className="px-3 py-2.5">Bomba</th>
                <th className="px-3 py-2.5 text-center">Número</th>
                <th className="px-3 py-2.5">Denominação</th>
                <th className="px-3 py-2.5">Tanque</th>
                <th className="px-3 py-2.5 text-center">Código Hexa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {nozzleRows.map((row) => (
                <tr
                  key={row.nozzleId}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-100">
                    {row.bombaNumero}{' '}
                    <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      L.{row.lado}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-center font-mono font-bold text-slate-900 dark:text-white">
                    {row.numeroFisico}
                  </td>
                  <td className="px-3 py-2">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: row.color }}
                      />
                      <span>{row.produtoName}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {row.produtoCode}
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-200">
                    {row.tanqueDescricao}
                  </td>
                  <td className="px-3 py-2 text-center font-mono font-bold text-slate-900 dark:text-white">
                    {row.enderecoLogico}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <th className="px-3 py-2.5">Tipo</th>
                <th className="px-3 py-2.5">Identificação</th>
                {equipmentCols.showIpPrincipal && (
                  <th className="px-3 py-2.5">IP Principal</th>
                )}
                {equipmentCols.showIpSecundario && (
                  <th className="px-3 py-2.5">IP Secundário</th>
                )}
                {equipmentCols.showImei && <th className="px-3 py-2.5">IMEI</th>}
                <th className="px-3 py-2.5">Especificações / Obs.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {equipmentRows.map((row) => (
                <tr
                  key={row.id}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <td className="px-3 py-2.5">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                      <span
                        className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
                        style={{ backgroundColor: row.accentColor }}
                      >
                        {row.shortBadge}
                      </span>
                      <span>{row.tipo}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-white">
                    {row.identificacao}
                  </td>
                  {equipmentCols.showIpPrincipal && (
                    <td className="px-3 py-2.5 font-mono font-semibold text-slate-800 dark:text-slate-100">
                      {row.ipPrincipal || '—'}
                    </td>
                  )}
                  {equipmentCols.showIpSecundario && (
                    <td className="px-3 py-2.5 font-mono font-semibold text-slate-800 dark:text-slate-100">
                      {row.ipSecundario || '—'}
                    </td>
                  )}
                  {equipmentCols.showImei && (
                    <td className="px-3 py-2.5 font-mono font-semibold text-slate-800 dark:text-slate-100">
                      {row.imei || '—'}
                    </td>
                  )}
                  <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                    {row.detalhes || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Modal>
  );
};
