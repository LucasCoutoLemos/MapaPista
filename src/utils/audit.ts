import {
  EQUIPMENT_CATALOG,
  isEquipmentReferenceKind,
} from '../data/equipmentCatalog';
import type { SelectedEntity, StationProject } from '../types/station';
import { getPumpDimensions } from './geometry';
import {
  buildFuelMap,
  buildTankMap,
  getCompartmentTankLabel,
  resolveNozzleFuel,
} from './summary';

export type AuditSeverity = 'error' | 'warning';

export type AuditCode =
  | 'DUPLICATE_LOGICAL_ADDRESS'
  | 'DUPLICATE_PHYSICAL_NUMBER'
  | 'DUPLICATE_TANK_NUMBER'
  | 'UNLINKED_NOZZLE'
  | 'IDLE_TANK_COMPARTMENT'
  | 'DUPLICATE_IP_ADDRESS'
  | 'DUPLICATE_POS_IMEI'
  | 'MISSING_POS_IMEI'
  | 'MISSING_EQUIPMENT_IP';

export interface AuditIssue {
  id: string;
  severity: AuditSeverity;
  code: AuditCode;
  title: string;
  detail: string;
  target: SelectedEntity;
  focusPoint: { x: number; y: number };
}

export function auditStation(station: StationProject): AuditIssue[] {
  const issues: AuditIssue[] = [];
  const tankMap = buildTankMap(station.tanks);
  const fuelMap = buildFuelMap(station.fuels);

  interface NozzleEntry {
    pumpId: string;
    pumpNumero: string;
    nozzleId: string;
    numeroFisico: string;
    enderecoLogico: string;
    lado: 'A' | 'B';
    cx: number;
    cy: number;
  }

  const byLogical = new Map<string, NozzleEntry[]>();
  const byPhysical = new Map<string, NozzleEntry[]>();
  const linkedCompIds = new Set<string>();

  for (const pump of station.pumps) {
    const dim = getPumpDimensions(pump);
    const cx = pump.x + dim.width / 2;
    const cy = pump.y + dim.height / 2;

    for (const noz of pump.nozzles) {
      const entry: NozzleEntry = {
        pumpId: pump.id,
        pumpNumero: pump.numero,
        nozzleId: noz.id,
        numeroFisico: noz.numeroFisico.trim(),
        enderecoLogico: noz.enderecoLogico.trim().toUpperCase(),
        lado: noz.lado,
        cx,
        cy,
      };

      if (entry.enderecoLogico) {
        const list = byLogical.get(entry.enderecoLogico);
        if (list) list.push(entry);
        else byLogical.set(entry.enderecoLogico, [entry]);
      }

      if (entry.numeroFisico) {
        const list = byPhysical.get(entry.numeroFisico);
        if (list) list.push(entry);
        else byPhysical.set(entry.numeroFisico, [entry]);
      }

      const resolved = resolveNozzleFuel(noz, tankMap, fuelMap);
      if (!resolved.tank) {
        issues.push({
          id: `unlinked-${noz.id}`,
          severity: 'error',
          code: 'UNLINKED_NOZZLE',
          title: `Bico ${entry.numeroFisico || 'sem nº'} sem tanque vinculado`,
          detail: `${pump.numero} (Lado ${noz.lado}) não aponta para nenhum tanque ou compartimento válido.`,
          target: { type: 'pump', id: pump.id, nozzleId: noz.id },
          focusPoint: { x: cx, y: cy },
        });
      } else if (resolved.compartment) {
        linkedCompIds.add(resolved.compartment.id);
      }
    }
  }

  // Duplicate logical/hex addresses
  for (const [addr, list] of byLogical.entries()) {
    if (list.length <= 1) continue;
    const locations = list
      .map((item) => `Bico ${item.numeroFisico || '--'} (${item.pumpNumero} L.${item.lado})`)
      .join(', ');
    for (const item of list) {
      issues.push({
        id: `dup-addr-${addr}-${item.nozzleId}`,
        severity: 'error',
        code: 'DUPLICATE_LOGICAL_ADDRESS',
        title: `Código lógico "${addr}" duplicado`,
        detail: `Conflito no concentrador entre: ${locations}.`,
        target: { type: 'pump', id: item.pumpId, nozzleId: item.nozzleId },
        focusPoint: { x: item.cx, y: item.cy },
      });
    }
  }

  // Duplicate physical nozzle numbers
  for (const [phys, list] of byPhysical.entries()) {
    if (list.length <= 1) continue;
    const locations = list
      .map((item) => `${item.pumpNumero} L.${item.lado}`)
      .join(', ');
    for (const item of list) {
      issues.push({
        id: `dup-phys-${phys}-${item.nozzleId}`,
        severity: 'error',
        code: 'DUPLICATE_PHYSICAL_NUMBER',
        title: `Bico físico "${phys}" duplicado`,
        detail: `Mesmo número físico configurado em: ${locations}.`,
        target: { type: 'pump', id: item.pumpId, nozzleId: item.nozzleId },
        focusPoint: { x: item.cx, y: item.cy },
      });
    }
  }

  // Duplicate LMC tank numbers & idle tanks / compartments
  const byTankNumber = new Map<
    string,
    Array<{ tankId: string; label: string; cx: number; cy: number }>
  >();

  for (const tank of station.tanks) {
    const cx = tank.x + tank.width / 2;
    const cy = tank.y + tank.height / 2;

    for (const comp of tank.compartments) {
      const label = getCompartmentTankLabel(tank, comp);
      const norm = label.trim().toUpperCase();
      if (norm) {
        const list = byTankNumber.get(norm);
        if (list) list.push({ tankId: tank.id, label, cx, cy });
        else byTankNumber.set(norm, [{ tankId: tank.id, label, cx, cy }]);
      }

      if (!linkedCompIds.has(comp.id)) {
        const fuel = fuelMap.get(comp.combustivelId);
        issues.push({
          id: `idle-comp-${comp.id}`,
          severity: 'warning',
          code: 'IDLE_TANK_COMPARTMENT',
          title: `Tanque ${label} sem bicos ligados`,
          detail: `${fuel?.code ?? 'Produto'} — nenhum bico da pista está abastecendo a partir deste compartimento.`,
          target: { type: 'tank', id: tank.id },
          focusPoint: { x: cx, y: cy },
        });
      }
    }
  }

  for (const [norm, list] of byTankNumber.entries()) {
    if (list.length <= 1) continue;
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      issues.push({
        id: `dup-tank-${norm}-${item.tankId}-${i}`,
        severity: 'error',
        code: 'DUPLICATE_TANK_NUMBER',
        title: `Número de tanque "${item.label}" duplicado (LMC)`,
        detail: `Existem ${list.length} tanques/compartimentos com a identificação "${item.label}". No LMC cada compartimento deve ter número único (ex: T01, T02...).`,
        target: { type: 'tank', id: item.tankId },
        focusPoint: { x: item.cx, y: item.cy },
      });
    }
  }

  // Equipment network IP / IMEI validation
  const byIp = new Map<
    string,
    Array<{ refId: string; label: string; fieldLabel: string; cx: number; cy: number }>
  >();
  const byImei = new Map<
    string,
    Array<{ refId: string; label: string; cx: number; cy: number }>
  >();
  const ipRequiredKinds = new Set(['concentrator', 'pdv', 'server', 'router']);

  for (const ref of station.references) {
    if (!isEquipmentReferenceKind(ref.kind)) continue;
    const spec = EQUIPMENT_CATALOG[ref.kind];
    const cx = ref.x + ref.width / 2;
    const cy = ref.y + ref.height / 2;
    const refLabel = ref.label || spec.label;
    const ip1 = (ref.metadata?.ipPrincipal ?? '').trim();
    const ip2 = (ref.metadata?.ipSecundario ?? '').trim();
    const imei = (ref.metadata?.imei ?? '').trim();

    if (ip1) {
      const list = byIp.get(ip1) ?? [];
      list.push({ refId: ref.id, label: refLabel, fieldLabel: 'IP Principal', cx, cy });
      byIp.set(ip1, list);
    }
    if (ip2) {
      const list = byIp.get(ip2) ?? [];
      list.push({ refId: ref.id, label: refLabel, fieldLabel: 'IP Secundário', cx, cy });
      byIp.set(ip2, list);
    }
    if (imei) {
      const normImei = imei.replace(/\s+/g, '');
      const list = byImei.get(normImei) ?? [];
      list.push({ refId: ref.id, label: refLabel, cx, cy });
      byImei.set(normImei, list);
    }

    if (ref.kind === 'pos' && !imei) {
      issues.push({
        id: `missing-imei-${ref.id}`,
        severity: 'warning',
        code: 'MISSING_POS_IMEI',
        title: `${refLabel} sem IMEI informado`,
        detail: 'Preencha o IMEI do PDV Móvel (POS) no inspetor para constar nos relatórios de implantação.',
        target: { type: 'reference', id: ref.id },
        focusPoint: { x: cx, y: cy },
      });
    }

    if (ipRequiredKinds.has(ref.kind) && !ip1) {
      issues.push({
        id: `missing-ip-${ref.id}`,
        severity: 'warning',
        code: 'MISSING_EQUIPMENT_IP',
        title: `${refLabel} sem IP Principal`,
        detail: `${spec.categoryLabel} sem endereço IP configurado no inspetor.`,
        target: { type: 'reference', id: ref.id },
        focusPoint: { x: cx, y: cy },
      });
    }
  }

  for (const [ip, list] of byIp.entries()) {
    if (list.length <= 1) continue;
    const locations = list.map((x) => `${x.label} (${x.fieldLabel})`).join(', ');
    list.forEach((item, idx) => {
      issues.push({
        id: `dup-ip-${ip}-${item.refId}-${idx}`,
        severity: 'error',
        code: 'DUPLICATE_IP_ADDRESS',
        title: `Endereço IP "${ip}" duplicado`,
        detail: `Conflito de rede entre: ${locations}.`,
        target: { type: 'reference', id: item.refId },
        focusPoint: { x: item.cx, y: item.cy },
      });
    });
  }

  for (const [imei, list] of byImei.entries()) {
    if (list.length <= 1) continue;
    const locations = list.map((x) => x.label).join(', ');
    list.forEach((item, idx) => {
      issues.push({
        id: `dup-imei-${imei}-${item.refId}-${idx}`,
        severity: 'error',
        code: 'DUPLICATE_POS_IMEI',
        title: `IMEI "${imei}" duplicado`,
        detail: `Mesmo IMEI cadastrado em: ${locations}.`,
        target: { type: 'reference', id: item.refId },
        focusPoint: { x: item.cx, y: item.cy },
      });
    });
  }

  return issues;
}
