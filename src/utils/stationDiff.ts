import {
  EQUIPMENT_CATALOG,
  EQUIPMENT_METADATA_LABELS,
  getEquipmentCanvasSublines,
  isEquipmentReferenceKind,
} from '../data/equipmentCatalog';
import type {
  AuditCategory,
  AuditDiffItem,
  AuditLogRecord,
} from '../types/audit';
import type {
  EquipmentMetadata,
  FuelType,
  Pump,
  PumpPreset,
  ReferenceKind,
  StationProject,
  Tank,
} from '../types/station';
import {
  buildFuelMap,
  buildTankMap,
  formatLiters,
  getCompartmentTankLabel,
  resolveNozzleFuel,
} from './summary';

export const MAX_AUDIT_CHANGES = 80;

const PRESET_LABELS: Record<PumpPreset, string> = {
  'simple-1': 'Simples 1 bico',
  'simple-2': 'Simples 2 bicos',
  quad: 'Quádrupla (4 bicos)',
  sextuple: 'Sêxtupla (6 bicos)',
  octuple: 'Óctupla (8 bicos)',
};

const REF_KIND_LABELS: Record<ReferenceKind, string> = {
  store: 'Conveniência/Escritório',
  street: 'Rua/Acesso',
  arrow: 'Seta/Fluxo',
  text: 'Texto/Observação',
  concentrator: EQUIPMENT_CATALOG.concentrator.categoryLabel,
  'tank-gauge': EQUIPMENT_CATALOG['tank-gauge'].categoryLabel,
  pdv: EQUIPMENT_CATALOG.pdv.categoryLabel,
  pos: EQUIPMENT_CATALOG.pos.categoryLabel,
  server: EQUIPMENT_CATALOG.server.categoryLabel,
  router: EQUIPMENT_CATALOG.router.categoryLabel,
  switch: EQUIPMENT_CATALOG.switch.categoryLabel,
  'wifi-ap': EQUIPMENT_CATALOG['wifi-ap'].categoryLabel,
  'rfid-controller': EQUIPMENT_CATALOG['rfid-controller'].categoryLabel,
  nobreak: EQUIPMENT_CATALOG.nobreak.categoryLabel,
  totem: EQUIPMENT_CATALOG.totem.categoryLabel,
  compressor: EQUIPMENT_CATALOG.compressor.categoryLabel,
};

const CATEGORY_SUMMARY_LABELS: Record<AuditCategory, string> = {
  nozzle: 'bico(s)',
  tank: 'tanque(s)',
  pump: 'bomba(s)',
  fuel: 'combustível(is)',
  island: 'ilha(s)',
  reference: 'referência(s)',
  meta: 'dado(s) do posto',
};

const SUMMARY_CATEGORY_ORDER: AuditCategory[] = [
  'nozzle',
  'tank',
  'pump',
  'fuel',
  'island',
  'reference',
  'meta',
];

function clip(value: string, maxLen: number): string {
  const s = value ?? '';
  if (s.length <= maxLen) return s;
  return `${s.slice(0, Math.max(0, maxLen - 1))}…`;
}

function makeItem(
  category: AuditCategory,
  changeType: AuditDiffItem['changeType'],
  entityLabel: string,
  detail: string,
  before = '',
  after = ''
): AuditDiffItem {
  return {
    category,
    changeType,
    entityLabel: clip(entityLabel, 120),
    detail: clip(detail, 240),
    before: clip(before, 160),
    after: clip(after, 160),
  };
}

function getTankDisplayLabel(tank: Tank): string {
  if (tank.compartments.length > 1) {
    const labels = tank.compartments
      .map((c) => getCompartmentTankLabel(tank, c))
      .filter(Boolean);
    if (labels.length > 0) return labels.join(' / ');
  }
  return tank.numero || 'Tanque';
}

function formatFuelDesc(
  fuelId: string,
  fuelMap: Map<string, FuelType>
): string {
  const fuel = fuelMap.get(fuelId);
  return fuel ? `${fuel.code} — ${fuel.name}` : 'Não definido';
}

function formatNozzleLinkDesc(
  nozzle: Pump['nozzles'][number],
  tankMap: Map<string, Tank>,
  fuelMap: Map<string, FuelType>
): string {
  if (!nozzle.tanqueId) return 'Sem vínculo';
  const resolved = resolveNozzleFuel(nozzle, tankMap, fuelMap);
  if (!resolved.tank) return 'Sem vínculo';
  return resolved.fuel
    ? `${resolved.tankLabel} (${resolved.fuel.code})`
    : resolved.tankLabel;
}

function countTotalNozzles(station: StationProject): number {
  return station.pumps.reduce((acc, p) => acc + p.nozzles.length, 0);
}

function capAuditChanges(changes: AuditDiffItem[]): {
  bounded: AuditDiffItem[];
  totalChanges: number;
} {
  const totalChanges = changes.length;
  if (totalChanges <= MAX_AUDIT_CHANGES) {
    return { bounded: changes, totalChanges };
  }
  const omitted = totalChanges - (MAX_AUDIT_CHANGES - 1);
  return {
    bounded: [
      ...changes.slice(0, MAX_AUDIT_CHANGES - 1),
      makeItem(
        'meta',
        'updated',
        'Demais alterações',
        `+ ${omitted} outra(s) alteração(ões) resumida(s)`
      ),
    ],
    totalChanges,
  };
}

function buildHumanSummary(changes: AuditDiffItem[], totalChanges: number): string {
  if (totalChanges === 0) return 'Sem alterações detectadas';

  const counts = new Map<AuditCategory, number>();
  for (const item of changes) {
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  }

  const orderedCategories = SUMMARY_CATEGORY_ORDER.filter((cat) =>
    counts.has(cat)
  );

  const countParts = orderedCategories
    .slice(0, 3)
    .map((cat) => `${counts.get(cat)} em ${CATEGORY_SUMMARY_LABELS[cat]}`);

  const topCat = orderedCategories[0];
  const highlight =
    changes.find((c) => c.category === topCat) ?? changes[0];
  const highlightText = highlight
    ? `${highlight.entityLabel}: ${highlight.detail}`
    : '';

  const base =
    totalChanges > 1 && countParts.length > 0
      ? `${totalChanges} alterações (${countParts.join(', ')})`
      : `${totalChanges} alteração`;

  const combined = highlightText ? `${base} • ${highlightText}` : base;
  return clip(combined, 480);
}

function diffPositionedProps(
  changes: AuditDiffItem[],
  category: AuditCategory,
  entityLabel: string,
  prev: { x: number; y: number; width?: number; height?: number; rotation: number; locked?: boolean },
  next: { x: number; y: number; width?: number; height?: number; rotation: number; locked?: boolean }
): void {
  if (Math.round(prev.x) !== Math.round(next.x) || Math.round(prev.y) !== Math.round(next.y)) {
    changes.push(
      makeItem(
        category,
        'updated',
        entityLabel,
        'Posição no mapa alterada',
        `(${Math.round(prev.x)}, ${Math.round(prev.y)})`,
        `(${Math.round(next.x)}, ${Math.round(next.y)})`
      )
    );
  }
  if (
    prev.width !== undefined &&
    next.width !== undefined &&
    prev.height !== undefined &&
    next.height !== undefined &&
    (Math.round(prev.width) !== Math.round(next.width) ||
      Math.round(prev.height) !== Math.round(next.height))
  ) {
    changes.push(
      makeItem(
        category,
        'updated',
        entityLabel,
        'Dimensões alteradas',
        `${Math.round(prev.width)}×${Math.round(prev.height)}`,
        `${Math.round(next.width)}×${Math.round(next.height)}`
      )
    );
  }
  if (prev.rotation !== next.rotation) {
    changes.push(
      makeItem(
        category,
        'updated',
        entityLabel,
        'Rotação alterada',
        `${prev.rotation}°`,
        `${next.rotation}°`
      )
    );
  }
  if (Boolean(prev.locked) !== Boolean(next.locked)) {
    changes.push(
      makeItem(
        category,
        'updated',
        entityLabel,
        next.locked ? 'Elemento bloqueado' : 'Elemento desbloqueado',
        prev.locked ? 'Bloqueado' : 'Livre',
        next.locked ? 'Bloqueado' : 'Livre'
      )
    );
  }
}

export function computeStationDiff(
  prev: StationProject | null,
  next: StationProject
): { summary: string; changes: AuditDiffItem[]; totalChanges: number } {
  if (!prev) {
    const tankCount = next.tanks.length;
    const pumpCount = next.pumps.length;
    const nozzleCount = countTotalNozzles(next);
    const summary = clip(
      `Posto criado na nuvem (${tankCount} tanque(s), ${pumpCount} bomba(s), ${nozzleCount} bico(s))`,
      480
    );
    return {
      summary,
      totalChanges: 1,
      changes: [
        makeItem(
          'meta',
          'added',
          next.nome.trim() || 'Posto sem nome',
          'Cadastro inicial na nuvem',
          '',
          `${tankCount} tanques, ${pumpCount} bombas, ${nozzleCount} bicos`
        ),
      ],
    };
  }

  const changes: AuditDiffItem[] = [];
  const prevFuelMap = buildFuelMap(prev.fuels);
  const nextFuelMap = buildFuelMap(next.fuels);
  const prevTankMap = buildTankMap(prev.tanks);
  const nextTankMap = buildTankMap(next.tanks);

  // 1. Metadata
  if (prev.nome.trim() !== next.nome.trim()) {
    changes.push(
      makeItem('meta', 'updated', 'Nome do posto', 'Nome alterado', prev.nome.trim() || '—', next.nome.trim() || '—')
    );
  }
  if ((prev.endereco ?? '').trim() !== (next.endereco ?? '').trim()) {
    changes.push(
      makeItem(
        'meta',
        'updated',
        'Endereço',
        'Endereço alterado',
        clip((prev.endereco ?? '').trim() || '—', 120),
        clip((next.endereco ?? '').trim() || '—', 120)
      )
    );
  }
  if ((prev.observacoes ?? '').trim() !== (next.observacoes ?? '').trim()) {
    changes.push(
      makeItem(
        'meta',
        'updated',
        'Observações',
        'Observações gerais alteradas',
        clip((prev.observacoes ?? '').trim() || '—', 120),
        clip((next.observacoes ?? '').trim() || '—', 120)
      )
    );
  }

  // 2. Fuels
  for (const nf of next.fuels) {
    const pf = prevFuelMap.get(nf.id);
    if (!pf) {
      changes.push(
        makeItem('fuel', 'added', `Combustível ${nf.code}`, `Adicionado (${nf.name})`, '', `${nf.code} — ${nf.name}`)
      );
      continue;
    }
    const label = `Combustível ${nf.code || pf.code}`;
    if (pf.code !== nf.code) {
      changes.push(makeItem('fuel', 'updated', label, 'Sigla alterada', pf.code, nf.code));
    }
    if (pf.name !== nf.name) {
      changes.push(makeItem('fuel', 'updated', label, 'Denominação alterada', pf.name, nf.name));
    }
    if (pf.color.toUpperCase() !== nf.color.toUpperCase()) {
      changes.push(makeItem('fuel', 'updated', label, 'Cor alterada', pf.color, nf.color));
    }
  }
  for (const pf of prev.fuels) {
    if (!nextFuelMap.has(pf.id)) {
      changes.push(
        makeItem('fuel', 'removed', `Combustível ${pf.code}`, `Removido (${pf.name})`, `${pf.code} — ${pf.name}`, '')
      );
    }
  }

  // 3. Tanks & Compartments
  for (const nt of next.tanks) {
    const pt = prevTankMap.get(nt.id);
    const label = getTankDisplayLabel(nt);
    if (!pt) {
      const compDesc = nt.compartments
        .map((c) => `${getCompartmentTankLabel(nt, c)}: ${formatFuelDesc(c.combustivelId, nextFuelMap)} (${formatLiters(c.capacidadeLitros)})`)
        .join('; ');
      changes.push(
        makeItem('tank', 'added', `Tanque ${label}`, `Tanque adicionado (${nt.compartments.length} comp.)`, '', compDesc)
      );
      continue;
    }

    if (pt.numero !== nt.numero) {
      changes.push(makeItem('tank', 'updated', `Tanque ${label}`, 'Identificação do tanque alterada', pt.numero, nt.numero));
    }
    if ((pt.observacao ?? '').trim() !== (nt.observacao ?? '').trim()) {
      changes.push(
        makeItem('tank', 'updated', `Tanque ${label}`, 'Observação alterada', pt.observacao || '—', nt.observacao || '—')
      );
    }
    diffPositionedProps(changes, 'tank', `Tanque ${label}`, pt, nt);

    const prevCompMap = new Map(pt.compartments.map((c) => [c.id, c]));
    const nextCompMap = new Map(nt.compartments.map((c) => [c.id, c]));
    for (const nc of nt.compartments) {
      const pc = prevCompMap.get(nc.id);
      const compLabel = getCompartmentTankLabel(nt, nc);
      if (!pc) {
        changes.push(
          makeItem(
            'tank',
            'added',
            `Tanque ${compLabel}`,
            'Compartimento adicionado',
            '',
            `${formatFuelDesc(nc.combustivelId, nextFuelMap)} • ${formatLiters(nc.capacidadeLitros)}`
          )
        );
        continue;
      }
      if (pc.label !== nc.label) {
        changes.push(
          makeItem('tank', 'updated', `Tanque ${compLabel}`, 'Número LMC do compartimento alterado', pc.label || pt.numero, nc.label || nt.numero)
        );
      }
      if (pc.combustivelId !== nc.combustivelId) {
        changes.push(
          makeItem(
            'tank',
            'updated',
            `Tanque ${compLabel}`,
            'Combustível alterado',
            formatFuelDesc(pc.combustivelId, prevFuelMap),
            formatFuelDesc(nc.combustivelId, nextFuelMap)
          )
        );
      }
      if (pc.capacidadeLitros !== nc.capacidadeLitros) {
        changes.push(
          makeItem(
            'tank',
            'updated',
            `Tanque ${compLabel}`,
            'Capacidade alterada',
            formatLiters(pc.capacidadeLitros),
            formatLiters(nc.capacidadeLitros)
          )
        );
      }
    }
    for (const pc of pt.compartments) {
      if (!nextCompMap.has(pc.id)) {
        const compLabel = getCompartmentTankLabel(pt, pc);
        changes.push(
          makeItem(
            'tank',
            'removed',
            `Tanque ${compLabel}`,
            'Compartimento removido',
            `${formatFuelDesc(pc.combustivelId, prevFuelMap)} • ${formatLiters(pc.capacidadeLitros)}`,
            ''
          )
        );
      }
    }
  }
  for (const pt of prev.tanks) {
    if (!nextTankMap.has(pt.id)) {
      const label = getTankDisplayLabel(pt);
      changes.push(
        makeItem('tank', 'removed', `Tanque ${label}`, 'Tanque removido', `${pt.compartments.length} compartimento(s)`, '')
      );
    }
  }

  // 4. Pumps & Nozzles
  const prevPumpMap = new Map(prev.pumps.map((p) => [p.id, p]));
  const nextPumpMap = new Map(next.pumps.map((p) => [p.id, p]));
  for (const np of next.pumps) {
    const pp = prevPumpMap.get(np.id);
    const pumpLabel = np.numero || 'Bomba';
    if (!pp) {
      changes.push(
        makeItem(
          'pump',
          'added',
          pumpLabel,
          `Bomba adicionada (${PRESET_LABELS[np.preset]}, ${np.nozzles.length} bicos)`,
          '',
          np.modelo || PRESET_LABELS[np.preset]
        )
      );
      continue;
    }

    if (pp.numero !== np.numero) {
      changes.push(makeItem('pump', 'updated', pumpLabel, 'Identificação da bomba alterada', pp.numero, np.numero));
    }
    if ((pp.modelo ?? '').trim() !== (np.modelo ?? '').trim()) {
      changes.push(makeItem('pump', 'updated', pumpLabel, 'Modelo da bomba alterado', pp.modelo || '—', np.modelo || '—'));
    }
    if (pp.preset !== np.preset) {
      changes.push(
        makeItem('pump', 'updated', pumpLabel, 'Tipo/Configuração alterada', PRESET_LABELS[pp.preset], PRESET_LABELS[np.preset])
      );
    }
    if (pp.mostrarLados !== np.mostrarLados) {
      changes.push(
        makeItem('pump', 'updated', pumpLabel, 'Exibição dos lados A/B alterada', pp.mostrarLados ? 'Visível' : 'Oculto', np.mostrarLados ? 'Visível' : 'Oculto')
      );
    }
    diffPositionedProps(changes, 'pump', pumpLabel, pp, np);

    const prevNozMap = new Map(pp.nozzles.map((n) => [n.id, n]));
    const nextNozMap = new Map(np.nozzles.map((n) => [n.id, n]));
    for (const nn of np.nozzles) {
      const pn = prevNozMap.get(nn.id);
      const nozLabel = `${pumpLabel} • Bico ${nn.numeroFisico || '?'} (Lado ${nn.lado})`;
      if (!pn) {
        const linkDesc = formatNozzleLinkDesc(nn, nextTankMap, nextFuelMap);
        changes.push(
          makeItem(
            'nozzle',
            'added',
            nozLabel,
            'Bico adicionado',
            '',
            nn.enderecoLogico ? `${linkDesc} • Hex ${nn.enderecoLogico.toUpperCase()}` : linkDesc
          )
        );
        continue;
      }

      if (pn.numeroFisico !== nn.numeroFisico) {
        changes.push(
          makeItem('nozzle', 'updated', nozLabel, 'Número físico do bico alterado', pn.numeroFisico || '—', nn.numeroFisico || '—')
        );
      }
      if ((pn.enderecoLogico ?? '').toUpperCase() !== (nn.enderecoLogico ?? '').toUpperCase()) {
        changes.push(
          makeItem(
            'nozzle',
            'updated',
            nozLabel,
            'Código Hexa alterado',
            pn.enderecoLogico ? pn.enderecoLogico.toUpperCase() : '—',
            nn.enderecoLogico ? nn.enderecoLogico.toUpperCase() : '—'
          )
        );
      }
      if (pn.tanqueId !== nn.tanqueId || pn.compartimentoId !== nn.compartimentoId) {
        const oldLink = formatNozzleLinkDesc(pn, prevTankMap, prevFuelMap);
        const newLink = formatNozzleLinkDesc(nn, nextTankMap, nextFuelMap);
        changes.push(makeItem('nozzle', 'updated', nozLabel, 'Vínculo de tanque alterado', oldLink, newLink));
      }
      if (pn.lado !== nn.lado || pn.posicao !== nn.posicao) {
        changes.push(
          makeItem('nozzle', 'updated', nozLabel, 'Posição na bomba alterada', `Lado ${pn.lado} (#${pn.posicao + 1})`, `Lado ${nn.lado} (#${nn.posicao + 1})`)
        );
      }
    }
    for (const pn of pp.nozzles) {
      if (!nextNozMap.has(pn.id)) {
        const nozLabel = `${pumpLabel} • Bico ${pn.numeroFisico || '?'} (Lado ${pn.lado})`;
        changes.push(
          makeItem(
            'nozzle',
            'removed',
            nozLabel,
            'Bico removido',
            formatNozzleLinkDesc(pn, prevTankMap, prevFuelMap),
            ''
          )
        );
      }
    }
  }
  for (const pp of prev.pumps) {
    if (!nextPumpMap.has(pp.id)) {
      changes.push(
        makeItem('pump', 'removed', pp.numero || 'Bomba', 'Bomba removida', `${pp.nozzles.length} bico(s)`, '')
      );
    }
  }

  // 5. Islands
  const prevIslMap = new Map(prev.islands.map((i) => [i.id, i]));
  const nextIslMap = new Map(next.islands.map((i) => [i.id, i]));
  for (const ni of next.islands) {
    const pi = prevIslMap.get(ni.id);
    const label = ni.label || 'Ilha';
    if (!pi) {
      changes.push(makeItem('island', 'added', label, 'Ilha adicionada', '', `${Math.round(ni.width)}×${Math.round(ni.height)}`));
      continue;
    }
    if (pi.label !== ni.label) {
      changes.push(makeItem('island', 'updated', label, 'Nome da ilha alterado', pi.label || '—', ni.label || '—'));
    }
    diffPositionedProps(changes, 'island', label, pi, ni);
  }
  for (const pi of prev.islands) {
    if (!nextIslMap.has(pi.id)) {
      changes.push(makeItem('island', 'removed', pi.label || 'Ilha', 'Ilha removida', `${Math.round(pi.width)}×${Math.round(pi.height)}`, ''));
    }
  }

  // 6. References & Equipment
  const prevRefMap = new Map(prev.references.map((r) => [r.id, r]));
  const nextRefMap = new Map(next.references.map((r) => [r.id, r]));
  const metaKeys = Object.keys(
    EQUIPMENT_METADATA_LABELS
  ) as Array<keyof EquipmentMetadata>;

  for (const nr of next.references) {
    const pr = prevRefMap.get(nr.id);
    const label = nr.label || REF_KIND_LABELS[nr.kind];
    const isEquip = isEquipmentReferenceKind(nr.kind);
    if (!pr) {
      const sub = isEquipmentReferenceKind(nr.kind)
        ? getEquipmentCanvasSublines(nr.kind, nr.metadata).join(' • ')
        : label;
      changes.push(
        makeItem(
          'reference',
          'added',
          label,
          isEquip
            ? `Equipamento adicionado (${REF_KIND_LABELS[nr.kind]})`
            : `Referência adicionada (${REF_KIND_LABELS[nr.kind]})`,
          '',
          sub || label
        )
      );
      continue;
    }
    if (pr.label !== nr.label) {
      changes.push(
        makeItem(
          'reference',
          'updated',
          label,
          isEquip ? 'Identificação alterada' : 'Texto da referência alterado',
          pr.label || '—',
          nr.label || '—'
        )
      );
    }
    if (pr.kind !== nr.kind) {
      changes.push(
        makeItem(
          'reference',
          'updated',
          label,
          'Tipo alterado',
          REF_KIND_LABELS[pr.kind],
          REF_KIND_LABELS[nr.kind]
        )
      );
    }
    for (const key of metaKeys) {
      const oldVal = (pr.metadata?.[key] ?? '').trim();
      const newVal = (nr.metadata?.[key] ?? '').trim();
      if (oldVal !== newVal) {
        changes.push(
          makeItem(
            'reference',
            'updated',
            label,
            `${EQUIPMENT_METADATA_LABELS[key]} alterado`,
            oldVal || '—',
            newVal || '—'
          )
        );
      }
    }
    diffPositionedProps(changes, 'reference', label, pr, nr);
  }
  for (const pr of prev.references) {
    if (!nextRefMap.has(pr.id)) {
      const isEquip = isEquipmentReferenceKind(pr.kind);
      const oldSub = isEquipmentReferenceKind(pr.kind)
        ? getEquipmentCanvasSublines(pr.kind, pr.metadata).join(' • ')
        : '';
      changes.push(
        makeItem(
          'reference',
          'removed',
          pr.label || REF_KIND_LABELS[pr.kind],
          isEquip ? 'Equipamento removido' : 'Referência removida',
          oldSub || pr.label || REF_KIND_LABELS[pr.kind],
          ''
        )
      );
    }
  }

  const { bounded, totalChanges } = capAuditChanges(changes);
  const summary = buildHumanSummary(bounded, totalChanges);
  return { summary, changes: bounded, totalChanges };
}

export function buildDeletionAuditSummary(station: StationProject): {
  summary: string;
  changes: AuditDiffItem[];
  totalChanges: number;
} {
  const tankCount = station.tanks.length;
  const pumpCount = station.pumps.length;
  const nozzleCount = countTotalNozzles(station);
  const name = station.nome.trim() || 'Posto sem nome';
  return {
    summary: clip(
      `Posto "${name}" excluído da nuvem (${tankCount} tanque(s), ${pumpCount} bomba(s), ${nozzleCount} bico(s))`,
      480
    ),
    totalChanges: 1,
    changes: [
      makeItem(
        'meta',
        'removed',
        name,
        'Posto excluído do Cloud Firestore (snapshot preservado para recuperação)',
        `${tankCount} tanques, ${pumpCount} bombas, ${nozzleCount} bicos`,
        'Excluído'
      ),
    ],
  };
}

export function buildRestoreAuditSummary(
  prev: StationProject | null,
  restored: StationProject,
  targetDateLabel: string,
  targetActorLabel: string
): { summary: string; changes: AuditDiffItem[]; totalChanges: number } {
  const diff = computeStationDiff(prev, restored);
  const prefix = `Restaurado para versão de ${targetDateLabel} (${targetActorLabel})`;
  const summary =
    diff.totalChanges > 0
      ? clip(`${prefix} • ${diff.summary}`, 480)
      : clip(prefix, 480);

  if (diff.changes.length === 0) {
    return {
      summary,
      totalChanges: 1,
      changes: [
        makeItem(
          'meta',
          'updated',
          restored.nome.trim() || 'Posto sem nome',
          prefix,
          '',
          'Versão restaurada'
        ),
      ],
    };
  }

  return {
    summary,
    changes: diff.changes,
    totalChanges: diff.totalChanges,
  };
}

function escapeCsvCell(value: string): string {
  return `"${(value ?? '').replace(/"/g, '""')}"`;
}

export function auditLogsToCsv(logs: AuditLogRecord[]): string {
  const header = [
    'Data/Hora',
    'Posto',
    'Ação',
    'Autor',
    'Email',
    'Qtd. Alterações',
    'Resumo',
    'Detalhes',
  ];
  const lines = logs.map((log) => {
    const dateStr = new Date(log.timestampMs || Date.parse(log.createdAt) || Date.now()).toLocaleString('pt-BR');
    const detailsStr = log.changes
      .map((c) => {
        const diffPart =
          c.before || c.after ? ` (${c.before || '—'} → ${c.after || '—'})` : '';
        return `[${c.entityLabel}] ${c.detail}${diffPart}`;
      })
      .join(' | ');
    return [
      escapeCsvCell(dateStr),
      escapeCsvCell(log.stationName),
      escapeCsvCell(log.action),
      escapeCsvCell(log.actorName || log.actorEmail || log.actorUid),
      escapeCsvCell(log.actorEmail),
      String(log.changesCount),
      escapeCsvCell(log.summary),
      escapeCsvCell(detailsStr),
    ].join(',');
  });
  return [header.join(','), ...lines].join('\n');
}
