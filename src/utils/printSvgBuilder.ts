import {
  EQUIPMENT_CATALOG,
  getEquipmentCanvasSublines,
  isEquipmentReferenceKind,
} from '../data/equipmentCatalog';
import type { LayerSettings, StationProject } from '../types/station';
import {
  buildPipePath,
  computeStationBounds,
  getNozzleLocalRect,
  getNozzleWorldAnchor,
  getPumpDimensions,
  getTankCompartmentWorldAnchor,
} from './geometry';
import {
  buildFuelMap,
  buildTankMap,
  formatLiters,
  getUsedFuels,
  resolveNozzleFuel,
} from './summary';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapTextLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.slice(0, maxCharsPerLine);
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

export interface PrintSvgResult {
  svg: string;
  width: number;
  height: number;
}

export function buildPrintSvg(
  station: StationProject,
  layers: LayerSettings,
  options: { includeHeaderAndLegend: boolean }
): PrintSvgResult {
  const bounds = computeStationBounds(station, 55);
  const usedFuels = getUsedFuels(station);
  const fuelMap = buildFuelMap(station.fuels);
  const tankMap = buildTankMap(station.tanks);

  const headerHeight = options.includeHeaderAndLegend ? 96 : 0;
  const totalWidth = Math.max(820, bounds.width);
  const totalHeight = bounds.height + headerHeight;

  const diagramOffsetX = (totalWidth - bounds.width) / 2 - bounds.minX;
  const diagramOffsetY = headerHeight - bounds.minY;

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="${totalHeight}" viewBox="0 0 ${totalWidth} ${totalHeight}" style="font-family: Inter, Segoe UI, Arial, sans-serif;">`
  );

  // Pure crisp white background for high-contrast printing (no dotted grid)
  parts.push(`<rect width="${totalWidth}" height="${totalHeight}" fill="#FFFFFF" />`);

  // Optional header banner + automatic fuel legend (for standalone PNG)
  if (options.includeHeaderAndLegend) {
    const dateStr = new Date().toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const totalLiters = station.tanks.reduce(
      (acc, t) => acc + t.compartments.reduce((cAcc, c) => cAcc + c.capacidadeLitros, 0),
      0
    );
    const totalNozzles = station.pumps.reduce((acc, p) => acc + p.nozzles.length, 0);
    const equipCount = station.references.filter((r) =>
      isEquipmentReferenceKind(r.kind)
    ).length;

    const statsParts: string[] = [];
    if (station.tanks.length > 0) {
      statsParts.push(`${station.tanks.length} Tanque(s)`);
    }
    if (station.pumps.length > 0) {
      statsParts.push(`${station.pumps.length} Bomba(s)`);
    }
    if (totalNozzles > 0) {
      statsParts.push(`${totalNozzles} Bico(s)`);
    }
    if (totalLiters > 0) {
      statsParts.push(formatLiters(totalLiters));
    }
    if (equipCount > 0) {
      statsParts.push(`${equipCount} Equipamento(s)`);
    }
    const statsLine =
      statsParts.length > 0 ? statsParts.join(' • ') : 'Mapa sem itens';

    parts.push(`
      <rect x="0" y="0" width="${totalWidth}" height="${headerHeight}" fill="#F8FAFC" />
      <line x1="0" y1="${headerHeight}" x2="${totalWidth}" y2="${headerHeight}" stroke="#94A3B8" stroke-width="1.5" />
      <text x="24" y="30" font-size="18" font-weight="700" fill="#0F172A">${escapeXml(station.nome)}</text>
      <text x="24" y="48" font-size="11" fill="#334155">${escapeXml(
        station.endereco || 'Mapa Técnico de Pista — MapaPista'
      )}</text>
      <text x="${totalWidth - 24}" y="28" text-anchor="end" font-size="10.5" font-weight="600" fill="#1E293B">Emitido em ${escapeXml(dateStr)}</text>
      <text x="${totalWidth - 24}" y="45" text-anchor="end" font-size="10.5" fill="#475569" style="font-family: 'JetBrains Mono', Consolas, monospace;">${escapeXml(statsLine)}</text>
    `);

    let lx = 24;
    const ly = 64;
    if (usedFuels.length === 0) {
      parts.push(
        `<text x="${lx}" y="${ly + 14}" font-size="10.5" fill="#64748B">${
          equipCount > 0 && station.tanks.length === 0
            ? 'Diagrama de equipamentos de automação, PDV e rede de pista.'
            : 'Sem combustíveis cadastrados nos tanques.'
        }</text>`
      );
    } else {
      for (const stat of usedFuels) {
        const label = `${stat.fuel.code} — ${stat.fuel.name}`;
        const pillW = Math.round(Math.max(96, label.length * 6.2 + 28));
        if (lx + pillW > totalWidth - 24) break;
        parts.push(`
          <rect x="${lx}" y="${ly}" width="${pillW}" height="22" rx="6" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1" />
          <rect x="${lx + 6}" y="${ly + 5}" width="12" height="12" rx="3" fill="${escapeXml(stat.fuel.color)}" />
          <text x="${lx + 24}" y="${ly + 15}" font-size="10" font-weight="600" fill="#0F172A">${escapeXml(label)}</text>
        `);
        lx += pillW + 8;
      }
    }
  }

  parts.push(`<g transform="translate(${diagramOffsetX.toFixed(1)}, ${diagramOffsetY.toFixed(1)})">`);

  // 1. Background References (street / store)
  for (const ref of station.references.filter((r) => r.kind === 'street' || r.kind === 'store')) {
    const cx = ref.x + ref.width / 2;
    const cy = ref.y + ref.height / 2;
    const counter180 =
      Math.abs(((ref.rotation % 360) + 360) % 360 - 180) < 1
        ? `rotate(180 ${cx.toFixed(1)} ${cy.toFixed(1)})`
        : '';
    parts.push(`<g transform="rotate(${ref.rotation} ${cx.toFixed(1)} ${cy.toFixed(1)})">`);
    if (ref.kind === 'store') {
      parts.push(`
        <rect x="${ref.x}" y="${ref.y}" width="${ref.width}" height="${ref.height}" rx="10" fill="#F8FAFC" stroke="#334155" stroke-width="1.75" />
        <rect x="${ref.x + 8}" y="${ref.y + 8}" width="${ref.width - 16}" height="10" rx="3" fill="#CBD5E1" />
        <g transform="${counter180}">
          <text x="${cx.toFixed(1)}" y="${(cy + 5).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" fill="#0F172A">${escapeXml(ref.label)}</text>
        </g>
      `);
    } else {
      parts.push(`
        <rect x="${ref.x}" y="${ref.y}" width="${ref.width}" height="${ref.height}" rx="6" fill="#1E293B" stroke="#0F172A" stroke-width="1.5" />
      `);
      if (ref.width >= ref.height) {
        parts.push(
          `<line x1="${ref.x + 16}" y1="${cy.toFixed(1)}" x2="${ref.x + ref.width - 16}" y2="${cy.toFixed(1)}" stroke="#FACC15" stroke-width="2.5" stroke-dasharray="16 12" />`
        );
      } else {
        parts.push(
          `<line x1="${cx.toFixed(1)}" y1="${ref.y + 16}" x2="${cx.toFixed(1)}" y2="${ref.y + ref.height - 16}" stroke="#FACC15" stroke-width="2.5" stroke-dasharray="16 12" />`
        );
      }
      const streetRot =
        ref.height > ref.width
          ? `rotate(-90 ${cx.toFixed(1)} ${cy.toFixed(1)})`
          : counter180;
      const boxW = Math.round(Math.min(360, Math.max(150, ref.label.length * 8 + 36)));
      parts.push(`
        <g transform="${streetRot}">
          <rect x="${(cx - boxW / 2).toFixed(1)}" y="${(cy - 12).toFixed(1)}" width="${boxW}" height="24" rx="6" fill="#0F172A" />
          <text x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="600" fill="#FFFFFF">${escapeXml(ref.label)}</text>
        </g>
      `);
    }
    parts.push(`</g>`);
  }

  // 2. Islands
  for (const isl of station.islands) {
    const cx = isl.x + isl.width / 2;
    const cy = isl.y + isl.height / 2;
    const lblW = Math.round(Math.max(58, isl.label.length * 7.2 + 16));
    const counter180 = isl.rotation === 180 ? `rotate(180 ${isl.x + 56} ${isl.y + 20})` : '';
    parts.push(`
      <g transform="rotate(${isl.rotation} ${cx.toFixed(1)} ${cy.toFixed(1)})">
        <rect x="${isl.x}" y="${isl.y}" width="${isl.width}" height="${isl.height}" rx="24" fill="#F1F5F9" stroke="#475569" stroke-width="1.75" />
        <rect x="${isl.x + 8}" y="${isl.y + 8}" width="${Math.max(16, isl.width - 16)}" height="${Math.max(16, isl.height - 16)}" rx="18" fill="none" stroke="#94A3B8" stroke-width="1.25" stroke-dasharray="6 4" />
        <g transform="${counter180}">
          <rect x="${isl.x + 22}" y="${isl.y + 10}" width="${lblW}" height="20" rx="6" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1" />
          <text x="${(isl.x + 22 + lblW / 2).toFixed(1)}" y="${isl.y + 24}" text-anchor="middle" font-size="11" font-weight="700" fill="#0F172A">${escapeXml(isl.label)}</text>
        </g>
      </g>
    `);
  }

  // 3. Pipe Connections
  if (layers.showConnections) {
    let idx = 0;
    for (const pump of station.pumps) {
      for (const noz of pump.nozzles) {
        const resolved = resolveNozzleFuel(noz, tankMap, fuelMap);
        if (!resolved.tank) continue;
        const end = getNozzleWorldAnchor(pump, noz);
        const start = getTankCompartmentWorldAnchor(
          resolved.tank,
          resolved.compartment?.id ?? null,
          end
        );
        const laneOffset = ((idx % 5) - 2) * 8;
        idx += 1;
        const d = buildPipePath(start, end, layers.pipeStyle, laneOffset);
        const color = resolved.fuel?.color ?? '#64748B';
        parts.push(`
          <path d="${d}" fill="none" stroke="#FFFFFF" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.95" />
          <path d="${d}" fill="none" stroke="${escapeXml(color)}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="${start.x}" cy="${start.y}" r="3.5" fill="${escapeXml(color)}" stroke="#FFFFFF" stroke-width="1.5" />
          <circle cx="${end.x}" cy="${end.y}" r="3" fill="${escapeXml(color)}" stroke="#FFFFFF" stroke-width="1.5" />
        `);
      }
    }
  }

  // 4. Tanks
  for (const tank of station.tanks) {
    const cx = tank.x + tank.width / 2;
    const cy = tank.y + tank.height / 2;
    const compCount = Math.max(1, tank.compartments.length);
    const segW = tank.width / compCount;
    const clipId = `print-tank-clip-${escapeXml(tank.id)}`;
    const badgeW = Math.round(Math.max(42, tank.numero.length * 9 + 14));
    const counter180 =
      tank.rotation === 180 ? `rotate(180 ${cx.toFixed(1)} ${cy.toFixed(1)})` : '';

    parts.push(`
      <g transform="rotate(${tank.rotation} ${cx.toFixed(1)} ${cy.toFixed(1)})">
        <defs>
          <clipPath id="${clipId}">
            <rect x="${tank.x}" y="${tank.y}" width="${tank.width}" height="${tank.height}" rx="${(tank.height / 2).toFixed(1)}" ry="${(tank.height / 2).toFixed(1)}" />
          </clipPath>
        </defs>
        <rect x="${tank.x}" y="${tank.y}" width="${tank.width}" height="${tank.height}" rx="${(tank.height / 2).toFixed(1)}" ry="${(tank.height / 2).toFixed(1)}" fill="#FFFFFF" />
        <g clip-path="url(#${clipId})">
    `);

    tank.compartments.forEach((comp, cIdx) => {
      const fuel = fuelMap.get(comp.combustivelId);
      const color = fuel?.color ?? '#64748B';
      const code = fuel?.code ?? 'N/D';
      const sx = tank.x + cIdx * segW;
      const compRot =
        tank.rotation === 180
          ? `rotate(180 ${(sx + segW / 2).toFixed(1)} ${cy.toFixed(1)})`
          : '';

      parts.push(`
        <rect x="${sx.toFixed(1)}" y="${tank.y}" width="${segW.toFixed(1)}" height="${tank.height}" fill="${escapeXml(color)}" fill-opacity="0.14" />
        <rect x="${sx.toFixed(1)}" y="${tank.y}" width="${segW.toFixed(1)}" height="8" fill="${escapeXml(color)}" />
        <rect x="${sx.toFixed(1)}" y="${tank.y + tank.height - 5}" width="${segW.toFixed(1)}" height="5" fill="${escapeXml(color)}" fill-opacity="0.9" />
      `);
      if (cIdx > 0) {
        parts.push(
          `<line x1="${sx.toFixed(1)}" y1="${tank.y}" x2="${sx.toFixed(1)}" y2="${tank.y + tank.height}" stroke="#334155" stroke-width="2" stroke-dasharray="4 3" />`
        );
      }
      parts.push(`
        <g transform="${compRot}">
          <rect x="${(sx + segW / 2 - 24).toFixed(1)}" y="${tank.y + 16}" width="48" height="20" rx="6" fill="${escapeXml(color)}" />
          <text x="${(sx + segW / 2).toFixed(1)}" y="${tank.y + 30}" text-anchor="middle" fill="#FFFFFF" font-size="11" font-weight="700" style="font-family: 'JetBrains Mono', Consolas, monospace;">${escapeXml(code)}</text>
          ${
            compCount > 1
              ? `<text x="${(sx + segW / 2).toFixed(1)}" y="${tank.y + 50}" text-anchor="middle" fill="#0F172A" font-size="10.5" font-weight="700" style="font-family: 'JetBrains Mono', Consolas, monospace;">${escapeXml(comp.label)}</text>`
              : ''
          }
          <text x="${(sx + segW / 2).toFixed(1)}" y="${compCount > 1 ? tank.y + 66 : tank.y + 57}" text-anchor="middle" fill="#0F172A" font-size="${compCount === 3 ? 10 : 11}" font-weight="700" style="font-family: 'JetBrains Mono', Consolas, monospace;">${escapeXml(formatLiters(comp.capacidadeLitros))}</text>
        </g>
      `);
    });

    parts.push(`
        </g>
        <rect x="${tank.x}" y="${tank.y}" width="${tank.width}" height="${tank.height}" rx="${(tank.height / 2).toFixed(1)}" ry="${(tank.height / 2).toFixed(1)}" fill="none" stroke="#0F172A" stroke-width="2" />
        <g transform="${counter180}">
          <rect x="${tank.x + 14}" y="${tank.y - 12}" width="${badgeW}" height="20" rx="6" fill="#0F172A" />
          <text x="${(tank.x + 14 + badgeW / 2).toFixed(1)}" y="${tank.y + 2}" text-anchor="middle" fill="#FFFFFF" font-size="11" font-weight="700" style="font-family: 'JetBrains Mono', Consolas, monospace;">${escapeXml(tank.numero)}</text>
        </g>
      </g>
    `);
  }

  // 5. Pumps
  for (const pump of station.pumps) {
    const { width, height, hasSideA, hasSideB } = getPumpDimensions(pump);
    const cx = pump.x + width / 2;
    const cy = pump.y + height / 2;
    const titleY =
      hasSideA && hasSideB
        ? pump.modelo
          ? cy - 2
          : cy + 4
        : hasSideA
          ? pump.y + height - 20
          : pump.y + 24;
    const titleRot =
      pump.rotation === 180
        ? `rotate(180 ${cx.toFixed(1)} ${(hasSideA && hasSideB ? cy : hasSideA ? pump.y + height - 20 : pump.y + 20).toFixed(1)})`
        : '';

    parts.push(`
      <g transform="rotate(${pump.rotation} ${cx.toFixed(1)} ${cy.toFixed(1)})">
        <rect x="${pump.x}" y="${pump.y}" width="${width}" height="${height}" rx="10" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.8" />
        <rect x="${pump.x + 4}" y="${hasSideA ? pump.y + 40 : pump.y + 10}" width="${width - 8}" height="${hasSideA && hasSideB ? height - 80 : height - 48}" rx="6" fill="#F8FAFC" stroke="#94A3B8" stroke-width="1" />
    `);

    if (pump.mostrarLados && hasSideA) {
      parts.push(`
        <g transform="${pump.rotation === 180 ? `rotate(180 ${cx.toFixed(1)} ${(pump.y - 9).toFixed(1)})` : ''}">
          <rect x="${(cx - 24).toFixed(1)}" y="${pump.y - 16}" width="48" height="14" rx="4" fill="#0F172A" />
          <text x="${cx.toFixed(1)}" y="${pump.y - 6}" text-anchor="middle" fill="#FFFFFF" font-size="8.5" font-weight="700">LADO A</text>
        </g>
      `);
    }
    if (pump.mostrarLados && hasSideB) {
      parts.push(`
        <g transform="${pump.rotation === 180 ? `rotate(180 ${cx.toFixed(1)} ${(pump.y + height + 9).toFixed(1)})` : ''}">
          <rect x="${(cx - 24).toFixed(1)}" y="${pump.y + height + 2}" width="48" height="14" rx="4" fill="#0F172A" />
          <text x="${cx.toFixed(1)}" y="${pump.y + height + 12}" text-anchor="middle" fill="#FFFFFF" font-size="8.5" font-weight="700">LADO B</text>
        </g>
      `);
    }

    parts.push(`
      <g transform="${titleRot}">
        <text x="${cx.toFixed(1)}" y="${titleY.toFixed(1)}" text-anchor="middle" fill="#0F172A" font-size="12" font-weight="700">${escapeXml(pump.numero)}</text>
        ${
          pump.modelo
            ? `<text x="${cx.toFixed(1)}" y="${(hasSideA && hasSideB ? cy + 11 : hasSideA ? pump.y + height - 8 : pump.y + 36).toFixed(1)}" text-anchor="middle" fill="#334155" font-size="8.5" font-weight="500">${escapeXml(pump.modelo.slice(0, 22))}</text>`
            : ''
        }
      </g>
    `);

    for (const noz of pump.nozzles) {
      const rect = getNozzleLocalRect(pump, noz);
      const nx = pump.x + rect.x;
      const ny = pump.y + rect.y;
      const resolved = resolveNozzleFuel(noz, tankMap, fuelMap);
      const color = resolved.fuel?.color ?? '#94A3B8';
      const code = resolved.fuel?.code ?? '—';
      const isLinked = Boolean(resolved.tank);
      const nozRot =
        pump.rotation === 180
          ? `rotate(180 ${(nx + rect.width / 2).toFixed(1)} ${(ny + rect.height / 2).toFixed(1)})`
          : '';

      parts.push(`
        <rect x="${nx.toFixed(1)}" y="${ny.toFixed(1)}" width="${rect.width}" height="${rect.height}" rx="6" fill="#FFFFFF" stroke="${escapeXml(isLinked ? color : '#64748B')}" stroke-width="1.5" ${isLinked ? '' : 'stroke-dasharray="3 2"'} />
        <rect x="${nx.toFixed(1)}" y="${(noz.lado === 'A' ? ny : ny + rect.height - 5).toFixed(1)}" width="${rect.width}" height="5" rx="2" fill="${escapeXml(color)}" />
        <g transform="${nozRot}">
          <text x="${(nx + 7).toFixed(1)}" y="${(ny + (noz.lado === 'A' ? 18 : 15)).toFixed(1)}" fill="#0F172A" font-size="11" font-weight="700" style="font-family: 'JetBrains Mono', Consolas, monospace;">${escapeXml(noz.numeroFisico || '--')}</text>
          <rect x="${(nx + rect.width - 28).toFixed(1)}" y="${(ny + (noz.lado === 'A' ? 8 : 5)).toFixed(1)}" width="24" height="13" rx="3.5" fill="${escapeXml(color)}" fill-opacity="${isLinked ? 0.98 : 0.45}" />
          <text x="${(nx + rect.width - 16).toFixed(1)}" y="${(ny + (noz.lado === 'A' ? 17.5 : 14.5)).toFixed(1)}" text-anchor="middle" fill="#FFFFFF" font-size="8" font-weight="700" style="font-family: 'JetBrains Mono', Consolas, monospace;">${escapeXml(code.slice(0, 4))}</text>
          ${
            layers.showLogicalAddresses && noz.enderecoLogico
              ? `<text x="${(nx + rect.width / 2).toFixed(1)}" y="${(ny + (noz.lado === 'A' ? 27 : 23)).toFixed(1)}" text-anchor="middle" fill="#334155" font-size="8.5" font-weight="600" style="font-family: 'JetBrains Mono', Consolas, monospace;">[${escapeXml(noz.enderecoLogico)}]</text>`
              : ''
          }
        </g>
      `);
    }

    parts.push(`</g>`);
  }

  // 6. Floating arrows, notes & equipment blocks
  for (const ref of station.references.filter(
    (r) => r.kind !== 'street' && r.kind !== 'store'
  )) {
    const cx = ref.x + ref.width / 2;
    const cy = ref.y + ref.height / 2;
    const counter180 =
      Math.abs(((ref.rotation % 360) + 360) % 360 - 180) < 1
        ? `rotate(180 ${cx.toFixed(1)} ${cy.toFixed(1)})`
        : '';

    parts.push(`<g transform="rotate(${ref.rotation} ${cx.toFixed(1)} ${cy.toFixed(1)})">`);
    if (isEquipmentReferenceKind(ref.kind)) {
      const spec = EQUIPMENT_CATALOG[ref.kind];
      const sublines = getEquipmentCanvasSublines(ref.kind, ref.metadata);
      const badgeW = Math.max(30, spec.shortBadge.length * 6.5 + 10);
      const eqClipId = `print-eq-clip-${escapeXml(ref.id)}`;

      parts.push(`
        <defs>
          <clipPath id="${eqClipId}">
            <rect x="${ref.x + 6}" y="${ref.y + 3}" width="${Math.max(20, ref.width - 10)}" height="${Math.max(20, ref.height - 6)}" rx="6" />
          </clipPath>
        </defs>
        <rect x="${ref.x}" y="${ref.y}" width="${ref.width}" height="${ref.height}" rx="8" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.6" />
        <rect x="${ref.x}" y="${ref.y}" width="5.5" height="${ref.height}" rx="2.5" fill="${escapeXml(spec.accentColor)}" />
        <g clip-path="url(#${eqClipId})" transform="${counter180}">
          <rect x="${ref.x + 11}" y="${ref.y + 8}" width="${badgeW}" height="15" rx="4" fill="${escapeXml(spec.accentColor)}" />
          <text x="${(ref.x + 11 + badgeW / 2).toFixed(1)}" y="${ref.y + 18.5}" text-anchor="middle" fill="#FFFFFF" font-size="8.5" font-weight="700" style="font-family: 'JetBrains Mono', Consolas, monospace;">${escapeXml(spec.shortBadge)}</text>
          <text x="${ref.x + 16 + badgeW}" y="${ref.y + 19}" fill="#0F172A" font-size="11" font-weight="700">${escapeXml(ref.label)}</text>
          ${sublines
            .map(
              (line, idx) =>
                `<text x="${ref.x + 11}" y="${ref.y + 35 + idx * 13}" fill="#334155" font-size="9.5" font-weight="600" style="font-family: 'JetBrains Mono', Consolas, monospace;">${escapeXml(line)}</text>`
            )
            .join('')}
        </g>
      `);
    } else if (ref.kind === 'arrow') {
      parts.push(`
        <line x1="${ref.x + 12}" y1="${cy.toFixed(1)}" x2="${ref.x + ref.width - 22}" y2="${cy.toFixed(1)}" stroke="#0284C7" stroke-width="4" stroke-linecap="round" />
        <polygon points="${ref.x + ref.width - 10},${cy.toFixed(1)} ${ref.x + ref.width - 28},${(cy - 10).toFixed(1)} ${ref.x + ref.width - 28},${(cy + 10).toFixed(1)}" fill="#0284C7" />
        <g transform="${counter180}">
          <rect x="${(cx - 34).toFixed(1)}" y="${(cy - 19).toFixed(1)}" width="68" height="16" rx="4" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1" />
          <text x="${cx.toFixed(1)}" y="${(cy - 8).toFixed(1)}" text-anchor="middle" fill="#0369A1" font-size="10" font-weight="700">${escapeXml(ref.label)}</text>
        </g>
      `);
    } else {
      const approxChars = Math.max(20, Math.floor((ref.width - 24) / 6));
      const maxLines = Math.max(1, Math.floor((ref.height - 16) / 14));
      const lines = wrapTextLines(ref.label, approxChars, maxLines);
      const tspans = lines
        .map(
          (line, lIdx) =>
            `<tspan x="${ref.x + 12}" dy="${lIdx === 0 ? 0 : 14}">${escapeXml(line)}</tspan>`
        )
        .join('');

      parts.push(`
        <rect x="${ref.x}" y="${ref.y}" width="${ref.width}" height="${ref.height}" rx="8" fill="#FFFBEB" stroke="#D97706" stroke-width="1.25" stroke-dasharray="5 3" />
        <text x="${ref.x + 12}" y="${ref.y + 22}" fill="#451A03" font-size="10.5" font-weight="500">${tspans}</text>
      `);
    }
    parts.push(`</g>`);
  }

  parts.push(`</g></svg>`);

  return {
    svg: parts.join('\n'),
    width: totalWidth,
    height: totalHeight,
  };
}

export async function svgStringToPngDataUrl(
  svgString: string,
  width: number,
  height: number,
  scale = 2.5
): Promise<string> {
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Falha ao rasterizar SVG para imagem.'));
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Contexto 2D indisponível.');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    return canvas.toDataURL('image/png', 1.0);
  } finally {
    URL.revokeObjectURL(url);
  }
}
