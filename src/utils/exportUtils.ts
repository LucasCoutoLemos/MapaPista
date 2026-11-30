import type { LayerSettings, StationProject } from '../types/station';
import { cloneDefaultFuels } from '../data/defaultFuels';
import { buildPrintSvg, svgStringToPngDataUrl } from './printSvgBuilder';
import {
  buildEquipmentSummaryRows,
  buildNozzleSummaryRows,
  buildTankSummaryRows,
  formatLiters,
  getEquipmentReportColumns,
  getUsedFuels,
} from './summary';

function slugify(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'mapa-pista'
  );
}

function triggerDownload(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '');
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [100, 116, 139];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function exportStationJson(station: StationProject): void {
  const json = JSON.stringify(station, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `${slugify(station.nome)}.mapapista.json`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseImportedStationJson(rawText: string): StationProject {
  const parsed = JSON.parse(rawText) as Partial<StationProject>;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !Array.isArray(parsed.tanks) ||
    !Array.isArray(parsed.islands) ||
    !Array.isArray(parsed.pumps) ||
    !Array.isArray(parsed.references)
  ) {
    throw new Error('Arquivo JSON inválido ou incompatível com o formato MapaPista.');
  }

  return {
    schemaVersion: 1,
    id: parsed.id || `station-${Date.now()}`,
    nome: parsed.nome || 'Posto Importado',
    endereco: parsed.endereco || '',
    observacoes: parsed.observacoes || '',
    updatedAt: new Date().toISOString(),
    fuels:
      Array.isArray(parsed.fuels) && parsed.fuels.length > 0
        ? parsed.fuels
        : cloneDefaultFuels(),
    tanks: parsed.tanks,
    islands: parsed.islands,
    pumps: parsed.pumps,
    references: parsed.references,
  };
}

export async function exportStationPng(
  station: StationProject,
  layers: LayerSettings
): Promise<void> {
  const { svg, width, height } = buildPrintSvg(station, layers, {
    includeHeaderAndLegend: true,
  });
  const dataUrl = await svgStringToPngDataUrl(svg, width, height, 2.5);
  triggerDownload(dataUrl, `${slugify(station.nome)}-mapa-pista.png`);
}

export async function exportStationPdf(
  station: StationProject,
  layers: LayerSettings
): Promise<void> {
  // Dynamically load jsPDF & autoTable only when PDF export is triggered
  const [{ jsPDF }, { default: autoTable }, { svg, width, height }] =
    await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
      Promise.resolve(
        buildPrintSvg(station, layers, { includeHeaderAndLegend: false })
      ),
    ]);

  const diagramPng = await svgStringToPngDataUrl(svg, width, height, 2.5);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;

  const usedFuels = getUsedFuels(station);
  const tankRows = buildTankSummaryRows(station);
  const nozzleRows = buildNozzleSummaryRows(station);
  const equipmentRows = buildEquipmentSummaryRows(station);
  const equipmentCols = getEquipmentReportColumns(equipmentRows);
  const totalLiters = station.tanks.reduce(
    (acc, t) => acc + t.compartments.reduce((cAcc, c) => cAcc + c.capacidadeLitros, 0),
    0
  );
  const dateStr = new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const headerStatsParts: string[] = [];
  if (station.tanks.length > 0) {
    headerStatsParts.push(`${station.tanks.length} Tanque(s)`);
  }
  if (station.pumps.length > 0) {
    headerStatsParts.push(`${station.pumps.length} Bomba(s)`);
  }
  if (nozzleRows.length > 0) {
    headerStatsParts.push(`${nozzleRows.length} Bico(s)`);
  }
  if (totalLiters > 0) {
    headerStatsParts.push(formatLiters(totalLiters));
  }
  if (equipmentRows.length > 0) {
    headerStatsParts.push(`${equipmentRows.length} Equipamento(s)`);
  }
  const headerStatsText =
    headerStatsParts.length > 0
      ? `Emitido em ${dateStr}  |  ${headerStatsParts.join('  •  ')}`
      : `Emitido em ${dateStr}`;

  // --- PAGE 1: Diagram & Legend ---
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 20, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(station.nome, margin, 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    station.endereco || 'Diagrama Técnico de Pista — MapaPista',
    margin,
    15
  );

  doc.setTextColor(226, 232, 240);
  doc.text(headerStatsText, pageW - margin, 12, { align: 'right' });

  let legendY = 25;
  let lx = margin;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('LEGENDA:', lx, legendY + 4);
  lx += 18;

  if (usedFuels.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.text(
      equipmentRows.length > 0 && station.tanks.length === 0
        ? 'Diagrama de equipamentos de automação, PDV e infraestrutura de pista.'
        : 'Nenhum combustível vinculado aos tanques.',
      lx,
      legendY + 4
    );
  } else {
    for (const stat of usedFuels) {
      const label = `${stat.fuel.code} — ${stat.fuel.name}`;
      const pillW = Math.max(30, doc.getTextWidth(label) + 9);
      if (lx + pillW > pageW - margin) {
        lx = margin + 18;
        legendY += 7;
      }
      const [r, g, b] = hexToRgb(stat.fuel.color);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(148, 163, 184);
      doc.roundedRect(lx, legendY, pillW, 5.8, 1.5, 1.5, 'FD');

      doc.setFillColor(r, g, b);
      doc.roundedRect(lx + 1.5, legendY + 1.3, 3.2, 3.2, 0.7, 0.7, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(label, lx + 6.2, legendY + 4);
      lx += pillW + 2.5;
    }
  }

  const frameTop = legendY + 9;
  const frameH = pageH - frameTop - 12;
  const frameW = pageW - margin * 2;

  doc.setDrawColor(148, 163, 184);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin, frameTop, frameW, frameH, 2, 2, 'FD');

  const ratio = Math.min((frameW - 4) / width, (frameH - 4) / height);
  const drawW = width * ratio;
  const drawH = height * ratio;
  const drawX = margin + (frameW - drawW) / 2;
  const drawY = frameTop + (frameH - drawH) / 2;

  doc.addImage(diagramPng, 'PNG', drawX, drawY, drawW, drawH);

  // --- PAGE 2+: Canvas-Only Summary Tables ---
  const hasTables =
    tankRows.length > 0 ||
    nozzleRows.length > 0 ||
    equipmentRows.length > 0 ||
    Boolean(station.observacoes);

  if (hasTables) {
    const startSummaryPage = () => {
      doc.addPage('a4', 'landscape');
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, pageW, 15, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text(
        `${station.nome} — Quadro Resumo de Conferência (Canvas Atual)`,
        margin,
        10
      );
      return 23;
    };

    let cursorY = startSummaryPage();
    let sectionNum = 1;

    if (tankRows.length > 0) {
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(`${sectionNum++}. Resumo por Tanque`, margin, cursorY);

      autoTable(doc, {
        startY: cursorY + 3,
        margin: { left: margin, right: margin },
        head: [['Tanque', 'Produto', 'Capacidade', 'Qtd. Bicos', 'Bicos Vinculados']],
        body: tankRows.map((r) => [
          r.tanqueLabel,
          `${r.produtoCode} — ${r.produtoName}`,
          formatLiters(r.capacidadeLitros),
          String(r.qtdBicos),
          r.bicos.length > 0
            ? r.bicos
                .map((b) =>
                  b.enderecoLogico
                    ? `${b.numeroFisico} [End. ${b.enderecoLogico}] (${b.bombaNumero} L.${b.lado})`
                    : `${b.numeroFisico} (${b.bombaNumero} L.${b.lado})`
                )
                .join(', ')
            : 'Nenhum bico vinculado',
        ]),
        styles: { fontSize: 8, cellPadding: 2.2 },
        headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 26 },
          2: { halign: 'right', cellWidth: 26 },
          3: { halign: 'center', cellWidth: 22 },
        },
      });

      const finalY =
        (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
          ?.finalY ?? cursorY + 30;
      cursorY = finalY + 9;
    }

    if (nozzleRows.length > 0) {
      if (cursorY > pageH - 42) {
        cursorY = startSummaryPage();
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(`${sectionNum++}. Resumo por Bico`, margin, cursorY);

      autoTable(doc, {
        startY: cursorY + 3,
        margin: { left: margin, right: margin },
        head: [['Bomba', 'Número', 'Denominação', 'Tanque', 'Código Hexa']],
        body: nozzleRows.map((r) => [
          `${r.bombaNumero} (L.${r.lado})`,
          r.numeroFisico,
          r.produtoName,
          r.tanqueDescricao,
          r.enderecoLogico,
        ]),
        styles: { fontSize: 8, cellPadding: 2.1 },
        headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          1: { fontStyle: 'bold', halign: 'center', cellWidth: 22 },
          4: { fontStyle: 'bold', halign: 'center', cellWidth: 26 },
        },
      });

      const finalY =
        (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
          ?.finalY ?? cursorY + 30;
      cursorY = finalY + 9;
    }

    if (equipmentRows.length > 0) {
      if (cursorY > pageH - 42) {
        cursorY = startSummaryPage();
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `${sectionNum++}. Equipamentos de Pista, Automação & Rede`,
        margin,
        cursorY
      );

      const eqHead = ['Tipo', 'Identificação'];
      if (equipmentCols.showIpPrincipal) eqHead.push('IP Principal');
      if (equipmentCols.showIpSecundario) eqHead.push('IP Secundário');
      if (equipmentCols.showImei) eqHead.push('IMEI');
      eqHead.push('Especificações / Obs.');

      const eqBody = equipmentRows.map((r) => {
        const rowCells = [r.tipo, r.identificacao];
        if (equipmentCols.showIpPrincipal) rowCells.push(r.ipPrincipal || '—');
        if (equipmentCols.showIpSecundario) rowCells.push(r.ipSecundario || '—');
        if (equipmentCols.showImei) rowCells.push(r.imei || '—');
        rowCells.push(r.detalhes || '—');
        return rowCells;
      });

      autoTable(doc, {
        startY: cursorY + 3,
        margin: { left: margin, right: margin },
        head: [eqHead],
        body: eqBody,
        styles: { fontSize: 8, cellPadding: 2.1 },
        headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 42 },
          1: { fontStyle: 'bold', cellWidth: 34 },
        },
      });

      const finalY =
        (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
          ?.finalY ?? cursorY + 30;
      cursorY = finalY + 9;
    }

    if (station.observacoes) {
      if (cursorY > pageH - 22) {
        cursorY = startSummaryPage();
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      doc.text('Observações:', margin, cursorY);
      doc.setFont('helvetica', 'normal');
      doc.text(station.observacoes, margin, cursorY + 5, {
        maxWidth: pageW - margin * 2,
      });
    }
  }

  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      p === 1
        ? 'MapaPista — Estúdio de Diagramação Técnica de Pista'
        : 'MapaPista — Conferência Técnica de Pista',
      margin,
      pageH - 5
    );
    doc.text(`Página ${p} / ${pageCount}`, pageW - margin, pageH - 5, {
      align: 'right',
    });
  }

  doc.save(`${slugify(station.nome)}-mapa-pista.pdf`);
}
