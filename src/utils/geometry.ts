import type {
  Nozzle,
  PipeStyle,
  Pump,
  StationProject,
  Tank,
} from '../types/station';

export const GRID_SIZE = 10;

export function snapValue(value: number, enabled: boolean): number {
  if (!enabled) return Math.round(value);
  return Math.round(value / GRID_SIZE) * GRID_SIZE;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface AnchorPoint extends Point2D {
  nx: number;
  ny: number;
}

export function rotatePoint(
  px: number,
  py: number,
  cx: number,
  cy: number,
  angleDeg: number
): Point2D {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = px - cx;
  const dy = py - cy;
  return {
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos,
  };
}

export function rotateVector(nx: number, ny: number, angleDeg: number): Point2D {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: nx * cos - ny * sin,
    y: nx * sin + ny * cos,
  };
}

export function computeRotatedResize(
  origX: number,
  origY: number,
  origW: number,
  origH: number,
  rotationDeg: number,
  worldDx: number,
  worldDy: number,
  minW: number,
  minH: number,
  snapEnabled: boolean
): { x: number; y: number; width: number; height: number } {
  const localDelta = rotateVector(worldDx, worldDy, -rotationDeg);
  const width = Math.max(minW, snapValue(origW + localDelta.x, snapEnabled));
  const height = Math.max(minH, snapValue(origH + localDelta.y, snapEnabled));

  if (rotationDeg === 0) {
    return { x: origX, y: origY, width, height };
  }

  // Keep the local top-left corner fixed in world coordinates when resized
  const origCx = origX + origW / 2;
  const origCy = origY + origH / 2;
  const origNwOffset = rotateVector(-origW / 2, -origH / 2, rotationDeg);
  const nwWorldX = origCx + origNwOffset.x;
  const nwWorldY = origCy + origNwOffset.y;

  const newNwOffset = rotateVector(-width / 2, -height / 2, rotationDeg);
  const newCx = nwWorldX - newNwOffset.x;
  const newCy = nwWorldY - newNwOffset.y;

  return {
    x: Math.round(newCx - width / 2),
    y: Math.round(newCy - height / 2),
    width,
    height,
  };
}

export function getPumpDimensions(pump: Pump): {
  width: number;
  height: number;
  hasSideA: boolean;
  hasSideB: boolean;
  sideACount: number;
  sideBCount: number;
} {
  let sideACount = 0;
  let sideBCount = 0;
  for (const n of pump.nozzles) {
    if (n.lado === 'A') sideACount += 1;
    else sideBCount += 1;
  }
  const maxPerSide = Math.max(1, sideACount, sideBCount);
  const width = Math.max(168, maxPerSide * 66 + 24);
  const hasSideA = sideACount > 0;
  const hasSideB = sideBCount > 0;
  const height = hasSideA && hasSideB ? 116 : 86;
  return { width, height, hasSideA, hasSideB, sideACount, sideBCount };
}

export function getNozzleLocalRect(
  pump: Pump,
  nozzle: Nozzle
): { x: number; y: number; width: number; height: number } {
  const { width, height } = getPumpDimensions(pump);
  const sideNozzles = pump.nozzles
    .filter((n) => n.lado === nozzle.lado)
    .sort((a, b) => a.posicao - b.posicao);
  const index = Math.max(
    0,
    sideNozzles.findIndex((n) => n.id === nozzle.id)
  );
  const count = Math.max(1, sideNozzles.length);
  const slotW = 58;
  const gap = 8;
  const totalW = count * slotW + (count - 1) * gap;
  const startX = (width - totalW) / 2;
  const x = startX + index * (slotW + gap);
  const y = nozzle.lado === 'A' ? 6 : height - 36;
  return { x, y, width: slotW, height: 30 };
}

export function getNozzleWorldAnchor(pump: Pump, nozzle: Nozzle): AnchorPoint {
  const { width, height } = getPumpDimensions(pump);
  const rect = getNozzleLocalRect(pump, nozzle);
  const localX = rect.x + rect.width / 2;
  const localY = nozzle.lado === 'A' ? 0 : height;

  const worldPt = rotatePoint(
    pump.x + localX,
    pump.y + localY,
    pump.x + width / 2,
    pump.y + height / 2,
    pump.rotation
  );
  const normal = rotateVector(0, nozzle.lado === 'A' ? -1 : 1, pump.rotation);

  return {
    x: Number(worldPt.x.toFixed(1)),
    y: Number(worldPt.y.toFixed(1)),
    nx: Number(normal.x.toFixed(3)),
    ny: Number(normal.y.toFixed(3)),
  };
}

export function getTankCompartmentWorldAnchor(
  tank: Tank,
  compartmentId: string | null,
  targetPoint: Point2D
): AnchorPoint {
  const compCount = Math.max(1, tank.compartments.length);
  let compIdx = tank.compartments.findIndex((c) => c.id === compartmentId);
  if (compIdx < 0) compIdx = 0;

  const segW = tank.width / compCount;
  const compLocalCenterX = segW * (compIdx + 0.5);
  const compLocalCenterY = tank.height / 2;

  const cx = tank.x + tank.width / 2;
  const cy = tank.y + tank.height / 2;

  const candidates: Array<{ lx: number; ly: number; nx: number; ny: number }> = [
    { lx: compLocalCenterX, ly: 0, nx: 0, ny: -1 },
    { lx: compLocalCenterX, ly: tank.height, nx: 0, ny: 1 },
  ];

  if (compIdx === 0) {
    candidates.push({ lx: 0, ly: compLocalCenterY, nx: -1, ny: 0 });
  }
  if (compIdx === compCount - 1) {
    candidates.push({ lx: tank.width, ly: compLocalCenterY, nx: 1, ny: 0 });
  }

  let best: AnchorPoint | null = null;
  let bestDist = Infinity;

  for (const cand of candidates) {
    const pt = rotatePoint(tank.x + cand.lx, tank.y + cand.ly, cx, cy, tank.rotation);
    const norm = rotateVector(cand.nx, cand.ny, tank.rotation);
    const dist = Math.hypot(targetPoint.x - pt.x, targetPoint.y - pt.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = {
        x: Number(pt.x.toFixed(1)),
        y: Number(pt.y.toFixed(1)),
        nx: Number(norm.x.toFixed(3)),
        ny: Number(norm.y.toFixed(3)),
      };
    }
  }

  return (
    best ?? {
      x: Number(cx.toFixed(1)),
      y: Number(cy.toFixed(1)),
      nx: 1,
      ny: 0,
    }
  );
}

export function buildPipePath(
  start: AnchorPoint,
  end: AnchorPoint,
  style: PipeStyle,
  laneOffset = 0
): string {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dist = Math.hypot(dx, dy);

  if (style === 'curved') {
    const handle = Math.min(140, Math.max(42, dist * 0.38)) + Math.abs(laneOffset) * 1.5;
    const c1x = start.x + start.nx * handle;
    const c1y = start.y + start.ny * handle;
    const c2x = end.x + end.nx * handle;
    const c2y = end.y + end.ny * handle;
    return `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
  }

  const stub = 24 + Math.abs(laneOffset) * 0.4;
  const p1 = { x: start.x + start.nx * stub, y: start.y + start.ny * stub };
  const p4 = { x: end.x + end.nx * stub, y: end.y + end.ny * stub };

  const points: Point2D[] = [start, p1];

  const isHorizontalExit = Math.abs(start.nx) > 0.5;
  const isHorizontalEntry = Math.abs(end.nx) > 0.5;

  if (isHorizontalExit && isHorizontalEntry) {
    const midX = (p1.x + p4.x) / 2 + laneOffset;
    points.push({ x: midX, y: p1.y }, { x: midX, y: p4.y });
  } else if (!isHorizontalExit && !isHorizontalEntry) {
    const midY = (p1.y + p4.y) / 2 + laneOffset;
    points.push({ x: p1.x, y: midY }, { x: p4.x, y: midY });
  } else if (isHorizontalExit && !isHorizontalEntry) {
    points.push({ x: p4.x + laneOffset * 0.5, y: p1.y });
    points.push({ x: p4.x + laneOffset * 0.5, y: p4.y });
  } else {
    points.push({ x: p1.x, y: p4.y + laneOffset * 0.5 });
    points.push({ x: p4.x, y: p4.y + laneOffset * 0.5 });
  }

  points.push(p4, end);

  return points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
}

function getRotatedBounds(
  x: number,
  y: number,
  width: number,
  height: number,
  rotation: number
): { minX: number; minY: number; maxX: number; maxY: number } {
  const cx = x + width / 2;
  const cy = y + height / 2;
  const corners = [
    rotatePoint(x, y, cx, cy, rotation),
    rotatePoint(x + width, y, cx, cy, rotation),
    rotatePoint(x + width, y + height, cx, cy, rotation),
    rotatePoint(x, y + height, cx, cy, rotation),
  ];
  return {
    minX: Math.min(...corners.map((c) => c.x)),
    minY: Math.min(...corners.map((c) => c.y)),
    maxX: Math.max(...corners.map((c) => c.x)),
    maxY: Math.max(...corners.map((c) => c.y)),
  };
}

export function computeStationBounds(
  station: StationProject,
  padding = 60
): { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number } {
  const boxes: Array<{ minX: number; minY: number; maxX: number; maxY: number }> = [];

  for (const t of station.tanks) {
    boxes.push(getRotatedBounds(t.x, t.y, t.width, t.height, t.rotation));
  }
  for (const i of station.islands) {
    boxes.push(getRotatedBounds(i.x, i.y, i.width, i.height, i.rotation));
  }
  for (const p of station.pumps) {
    const dim = getPumpDimensions(p);
    boxes.push(getRotatedBounds(p.x, p.y, dim.width, dim.height, p.rotation));
  }
  for (const r of station.references) {
    boxes.push(getRotatedBounds(r.x, r.y, r.width, r.height, r.rotation));
  }

  if (boxes.length === 0) {
    return {
      minX: 0,
      minY: 0,
      maxX: 1000,
      maxY: 640,
      width: 1000,
      height: 640,
    };
  }

  const minX = Math.floor(Math.min(...boxes.map((b) => b.minX)) - padding);
  const minY = Math.floor(Math.min(...boxes.map((b) => b.minY)) - padding);
  const maxX = Math.ceil(Math.max(...boxes.map((b) => b.maxX)) + padding);
  const maxY = Math.ceil(Math.max(...boxes.map((b) => b.maxY)) + padding);

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(320, maxX - minX),
    height: Math.max(240, maxY - minY),
  };
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export function getEntityBounds(
  station: StationProject,
  entity: { type: 'tank' | 'island' | 'pump' | 'reference'; id: string }
): BoundingBox | null {
  let raw: { x: number; y: number; width: number; height: number; rotation: number } | null =
    null;

  if (entity.type === 'tank') {
    const t = station.tanks.find((item) => item.id === entity.id);
    if (t) raw = t;
  } else if (entity.type === 'island') {
    const i = station.islands.find((item) => item.id === entity.id);
    if (i) raw = i;
  } else if (entity.type === 'pump') {
    const p = station.pumps.find((item) => item.id === entity.id);
    if (p) {
      const dim = getPumpDimensions(p);
      raw = { x: p.x, y: p.y, width: dim.width, height: dim.height, rotation: p.rotation };
    }
  } else if (entity.type === 'reference') {
    const r = station.references.find((item) => item.id === entity.id);
    if (r) raw = r;
  }

  if (!raw) return null;
  const b = getRotatedBounds(raw.x, raw.y, raw.width, raw.height, raw.rotation);
  return {
    x: b.minX,
    y: b.minY,
    width: b.maxX - b.minX,
    height: b.maxY - b.minY,
    cx: (b.minX + b.maxX) / 2,
    cy: (b.minY + b.maxY) / 2,
  };
}

export function rectsIntersect(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}
