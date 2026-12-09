import {
  EQUIPMENT_CATALOG,
  EQUIPMENT_KIND_ORDER,
  formatEquipmentDetails,
  isEquipmentReferenceKind,
} from '../data/equipmentCatalog';
import type {
  EquipmentReferenceKind,
  FuelType,
  Nozzle,
  Pump,
  StationProject,
  Tank,
  TankCompartment,
} from '../types/station';

export interface ResolvedNozzleFuel {
  fuel: FuelType | null;
  tank: Tank | null;
  compartment: TankCompartment | null;
  tankLabel: string;
}

export function buildFuelMap(fuels: FuelType[]): Map<string, FuelType> {
  return new Map(fuels.map((f) => [f.id, f]));
}

export function buildTankMap(tanks: Tank[]): Map<string, Tank> {
  return new Map(tanks.map((t) => [t.id, t]));
}

export function getCompartmentTankLabel(
  tank: Tank,
  comp: TankCompartment | null | undefined
): string {
  if (tank.compartments.length > 1 && comp?.label?.trim()) {
    return comp.label.trim();
  }
  return tank.numero;
}

export function resolveNozzleFuel(
  nozzle: Nozzle,
  tanksOrMap: Tank[] | Map<string, Tank>,
  fuelsOrMap: FuelType[] | Map<string, FuelType>
): ResolvedNozzleFuel {
  if (!nozzle.tanqueId) {
    return { fuel: null, tank: null, compartment: null, tankLabel: 'Sem vínculo' };
  }

  const tank =
    tanksOrMap instanceof Map
      ? tanksOrMap.get(nozzle.tanqueId) ?? null
      : tanksOrMap.find((t) => t.id === nozzle.tanqueId) ?? null;

  if (!tank) {
    return { fuel: null, tank: null, compartment: null, tankLabel: 'Sem vínculo' };
  }

  const compartment =
    (nozzle.compartimentoId
      ? tank.compartments.find((c) => c.id === nozzle.compartimentoId)
      : undefined) ??
    tank.compartments[0] ??
    null;

  let fuel: FuelType | null = null;
  if (compartment) {
    fuel =
      fuelsOrMap instanceof Map
        ? fuelsOrMap.get(compartment.combustivelId) ?? null
        : fuelsOrMap.find((f) => f.id === compartment.combustivelId) ?? null;
  }

  const tankLabel = getCompartmentTankLabel(tank, compartment);

  return { fuel, tank, compartment, tankLabel };
}

export interface UsedFuelStat {
  fuel: FuelType;
  tankCount: number;
  totalLiters: number;
  nozzleCount: number;
}

export function getUsedFuelsFromParts(
  tanks: Tank[],
  pumps: Pump[],
  fuels: FuelType[]
): UsedFuelStat[] {
  const fuelMap = buildFuelMap(fuels);
  const tankMap = buildTankMap(tanks);
  const statsMap = new Map<string, UsedFuelStat>();

  for (const tank of tanks) {
    for (const comp of tank.compartments) {
      const fuel = fuelMap.get(comp.combustivelId);
      if (!fuel) continue;
      const existing = statsMap.get(fuel.id);
      if (existing) {
        existing.tankCount += 1;
        existing.totalLiters += comp.capacidadeLitros;
      } else {
        statsMap.set(fuel.id, {
          fuel,
          tankCount: 1,
          totalLiters: comp.capacidadeLitros,
          nozzleCount: 0,
        });
      }
    }
  }

  for (const pump of pumps) {
    for (const nozzle of pump.nozzles) {
      const resolved = resolveNozzleFuel(nozzle, tankMap, fuelMap);
      if (resolved.fuel) {
        const entry = statsMap.get(resolved.fuel.id);
        if (entry) {
          entry.nozzleCount += 1;
        }
      }
    }
  }

  return Array.from(statsMap.values());
}

export function getUsedFuels(station: StationProject): UsedFuelStat[] {
  return getUsedFuelsFromParts(station.tanks, station.pumps, station.fuels);
}

export interface TankSummaryRow {
  tankId: string;
  compartmentId: string;
  tanqueLabel: string;
  produtoCode: string;
  produtoName: string;
  color: string;
  capacidadeLitros: number;
  qtdBicos: number;
  bicos: Array<{
    numeroFisico: string;
    enderecoLogico: string;
    bombaNumero: string;
    lado: 'A' | 'B';
  }>;
}

export function buildTankSummaryRows(station: StationProject): TankSummaryRow[] {
  const fuelMap = buildFuelMap(station.fuels);
  const tankMap = buildTankMap(station.tanks);

  // Index linked nozzles per compartmentId in a single pass
  const nozzlesByComp = new Map<string, TankSummaryRow['bicos']>();
  for (const pump of station.pumps) {
    for (const noz of pump.nozzles) {
      if (!noz.tanqueId) continue;
      const tank = tankMap.get(noz.tanqueId);
      if (!tank) continue;
      const compId = noz.compartimentoId ?? tank.compartments[0]?.id;
      if (!compId) continue;

      const list = nozzlesByComp.get(compId);
      const item = {
        numeroFisico: noz.numeroFisico || '—',
        enderecoLogico: noz.enderecoLogico || '',
        bombaNumero: pump.numero,
        lado: noz.lado,
      };
      if (list) list.push(item);
      else nozzlesByComp.set(compId, [item]);
    }
  }

  const rows: TankSummaryRow[] = [];
  for (const tank of station.tanks) {
    for (const comp of tank.compartments) {
      const fuel = fuelMap.get(comp.combustivelId);
      const linkedNozzles = [...(nozzlesByComp.get(comp.id) ?? [])].sort((a, b) =>
        a.numeroFisico.localeCompare(b.numeroFisico, 'pt-BR', { numeric: true })
      );

      rows.push({
        tankId: tank.id,
        compartmentId: comp.id,
        tanqueLabel: getCompartmentTankLabel(tank, comp),
        produtoCode: fuel?.code ?? 'N/D',
        produtoName: fuel?.name ?? 'Não definido',
        color: fuel?.color ?? '#94A3B8',
        capacidadeLitros: comp.capacidadeLitros,
        qtdBicos: linkedNozzles.length,
        bicos: linkedNozzles,
      });
    }
  }

  return rows;
}

export interface NozzleSummaryRow {
  nozzleId: string;
  pumpId: string;
  numeroFisico: string;
  enderecoLogico: string;
  bombaNumero: string;
  lado: 'A' | 'B';
  tanqueLabel: string;
  tanqueDescricao: string;
  produtoCode: string;
  produtoName: string;
  color: string;
  isUnlinked: boolean;
}

export function buildNozzleSummaryRows(station: StationProject): NozzleSummaryRow[] {
  const fuelMap = buildFuelMap(station.fuels);
  const tankMap = buildTankMap(station.tanks);
  const rows: NozzleSummaryRow[] = [];

  for (const pump of station.pumps) {
    for (const noz of pump.nozzles) {
      const resolved = resolveNozzleFuel(noz, tankMap, fuelMap);
      const tanqueDescricao =
        resolved.tank && resolved.fuel
          ? `${resolved.tankLabel} - ${resolved.fuel.name}`
          : resolved.tankLabel;

      rows.push({
        nozzleId: noz.id,
        pumpId: pump.id,
        numeroFisico: noz.numeroFisico || '—',
        enderecoLogico: noz.enderecoLogico ? noz.enderecoLogico.toUpperCase() : '—',
        bombaNumero: pump.numero,
        lado: noz.lado,
        tanqueLabel: resolved.tankLabel,
        tanqueDescricao,
        produtoCode: resolved.fuel?.code ?? '—',
        produtoName: resolved.fuel?.name ?? 'Sem vínculo',
        color: resolved.fuel?.color ?? '#94A3B8',
        isUnlinked: !resolved.tank,
      });
    }
  }

  rows.sort((a, b) => {
    const pumpCmp = a.bombaNumero.localeCompare(b.bombaNumero, 'pt-BR', { numeric: true });
    if (pumpCmp !== 0) return pumpCmp;
    return a.numeroFisico.localeCompare(b.numeroFisico, 'pt-BR', { numeric: true });
  });

  return rows;
}

export function formatLiters(liters: number): string {
  return `${liters.toLocaleString('pt-BR')} L`;
}

export function tankSummaryToCsv(rows: TankSummaryRow[]): string {
  const header = ['Tanque', 'Produto', 'Sigla', 'Capacidade (L)', 'Qtd. Bicos', 'Bicos Vinculados'];
  const lines = rows.map((r) => {
    const bicosStr =
      r.bicos.length > 0
        ? r.bicos
            .map((b) =>
              b.enderecoLogico
                ? `Bico ${b.numeroFisico} [End. ${b.enderecoLogico}] (${b.bombaNumero} - Lado ${b.lado})`
                : `Bico ${b.numeroFisico} (${b.bombaNumero} - Lado ${b.lado})`
            )
            .join('; ')
        : 'Nenhum';
    return [
      r.tanqueLabel,
      r.produtoName,
      r.produtoCode,
      String(r.capacidadeLitros),
      String(r.qtdBicos),
      `"${bicosStr.replace(/"/g, '""')}"`,
    ].join(',');
  });
  return [header.join(','), ...lines].join('\n');
}

export function nozzleSummaryToCsv(rows: NozzleSummaryRow[]): string {
  const header = ['Bomba', 'Número', 'Denominação', 'Tanque', 'Código Hexa'];
  const lines = rows.map((r) =>
    [
      `"${r.bombaNumero.replace(/"/g, '""')}"`,
      r.numeroFisico,
      `"${r.produtoName.replace(/"/g, '""')}"`,
      `"${r.tanqueDescricao.replace(/"/g, '""')}"`,
      r.enderecoLogico,
    ].join(',')
  );
  return [header.join(','), ...lines].join('\n');
}

export function tankSummaryToPlainText(stationName: string, rows: TankSummaryRow[]): string {
  const lines = [
    `RESUMO POR TANQUE — ${stationName}`,
    '----------------------------------------------------------------',
    ...rows.map((r) => {
      const bicosStr =
        r.bicos.length > 0
          ? r.bicos
              .map((b) =>
                b.enderecoLogico
                  ? `${b.numeroFisico} (End.${b.enderecoLogico})`
                  : b.numeroFisico
              )
              .join(', ')
          : 'Nenhum';
      return `${r.tanqueLabel.padEnd(10)} | ${r.produtoCode.padEnd(6)} | ${formatLiters(r.capacidadeLitros).padEnd(10)} | ${String(r.qtdBicos).padStart(2)} bico(s): ${bicosStr}`;
    }),
  ];
  return lines.join('\n');
}

export function nozzleSummaryToPlainText(stationName: string, rows: NozzleSummaryRow[]): string {
  const lines = [
    `RESUMO POR BICO — ${stationName}`,
    '----------------------------------------------------------------',
    'Bomba      | Número | Denominação          | Tanque                     | Código Hexa',
    ...rows.map(
      (r) =>
        `${r.bombaNumero.padEnd(10)} | ${r.numeroFisico.padEnd(6)} | ${r.produtoName.padEnd(20)} | ${r.tanqueDescricao.padEnd(26)} | ${r.enderecoLogico}`
    ),
  ];
  return lines.join('\n');
}

export interface EquipmentSummaryRow {
  id: string;
  kind: EquipmentReferenceKind;
  tipo: string;
  shortBadge: string;
  accentColor: string;
  identificacao: string;
  ipPrincipal: string;
  ipSecundario: string;
  imei: string;
  detalhes: string;
}

export interface EquipmentReportColumns {
  showIpPrincipal: boolean;
  showIpSecundario: boolean;
  showImei: boolean;
}

export function buildEquipmentSummaryRows(
  station: StationProject
): EquipmentSummaryRow[] {
  const orderMap = new Map<EquipmentReferenceKind, number>(
    EQUIPMENT_KIND_ORDER.map((k, idx) => [k, idx])
  );
  const rows: EquipmentSummaryRow[] = [];

  for (const ref of station.references) {
    if (!isEquipmentReferenceKind(ref.kind)) continue;
    const spec = EQUIPMENT_CATALOG[ref.kind];
    const meta = ref.metadata;
    rows.push({
      id: ref.id,
      kind: ref.kind,
      tipo: spec.categoryLabel,
      shortBadge: spec.shortBadge,
      accentColor: spec.accentColor,
      identificacao: ref.label || spec.label,
      ipPrincipal: (meta?.ipPrincipal ?? '').trim(),
      ipSecundario: (meta?.ipSecundario ?? '').trim(),
      imei: (meta?.imei ?? '').trim(),
      detalhes: formatEquipmentDetails(meta),
    });
  }

  rows.sort((a, b) => {
    const ka = orderMap.get(a.kind) ?? 999;
    const kb = orderMap.get(b.kind) ?? 999;
    if (ka !== kb) return ka - kb;
    return a.identificacao.localeCompare(b.identificacao, 'pt-BR', {
      numeric: true,
    });
  });

  return rows;
}

export function getEquipmentReportColumns(
  rows: EquipmentSummaryRow[]
): EquipmentReportColumns {
  return {
    showIpPrincipal: rows.some(
      (r) =>
        Boolean(r.ipPrincipal) ||
        Boolean(EQUIPMENT_CATALOG[r.kind].supportsIpPrincipal)
    ),
    showIpSecundario: rows.some(
      (r) =>
        Boolean(r.ipSecundario) ||
        Boolean(EQUIPMENT_CATALOG[r.kind].supportsIpSecundario)
    ),
    showImei: rows.some(
      (r) => Boolean(r.imei) || Boolean(EQUIPMENT_CATALOG[r.kind].supportsImei)
    ),
  };
}

export function equipmentSummaryToCsv(rows: EquipmentSummaryRow[]): string {
  const cols = getEquipmentReportColumns(rows);
  const header = ['Tipo', 'Identificação'];
  if (cols.showIpPrincipal) header.push('IP Principal');
  if (cols.showIpSecundario) header.push('IP Secundário');
  if (cols.showImei) header.push('IMEI');
  header.push('Especificações / Obs.');

  const esc = (v: string) => `"${(v || '').replace(/"/g, '""')}"`;

  const lines = rows.map((r) => {
    const cells = [esc(r.tipo), esc(r.identificacao)];
    if (cols.showIpPrincipal) cells.push(esc(r.ipPrincipal || '—'));
    if (cols.showIpSecundario) cells.push(esc(r.ipSecundario || '—'));
    if (cols.showImei) cells.push(esc(r.imei || '—'));
    cells.push(esc(r.detalhes || '—'));
    return cells.join(',');
  });

  return [header.join(','), ...lines].join('\n');
}

export function equipmentSummaryToPlainText(
  stationName: string,
  rows: EquipmentSummaryRow[]
): string {
  const cols = getEquipmentReportColumns(rows);
  const lines = [
    `EQUIPAMENTOS DE PISTA E REDE — ${stationName}`,
    '----------------------------------------------------------------',
    ...rows.map((r) => {
      const parts = [`${r.tipo} | ${r.identificacao}`];
      if (cols.showIpPrincipal && r.ipPrincipal) parts.push(`IP1: ${r.ipPrincipal}`);
      if (cols.showIpSecundario && r.ipSecundario) parts.push(`IP2: ${r.ipSecundario}`);
      if (cols.showImei && r.imei) parts.push(`IMEI: ${r.imei}`);
      if (r.detalhes) parts.push(r.detalhes);
      return parts.join(' | ');
    }),
  ];
  return lines.join('\n');
}
