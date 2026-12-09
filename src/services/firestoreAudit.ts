import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type {
  AuditAction,
  AuditDiffItem,
  AuditLogRecord,
} from '../types/audit';
import type { StationProject } from '../types/station';
import { MAX_AUDIT_CHANGES } from '../utils/stationDiff';

export const AUDIT_LOGS_COLLECTION = 'auditLogs';
export const MAX_SNAPSHOT_JSON_CHARS = 395000;

export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

export function makeAuditLogId(): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `log-${crypto.randomUUID()}`
      : `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return raw.slice(0, 128);
}

export function serializeStationSnapshot(station: StationProject): string {
  try {
    const clean: StationProject = stripUndefined({
      schemaVersion: 1,
      id: station.id,
      nome: station.nome || 'Posto sem nome',
      endereco: station.endereco ?? '',
      observacoes: station.observacoes ?? '',
      updatedAt: station.updatedAt || new Date().toISOString(),
      fuels: station.fuels,
      tanks: station.tanks,
      islands: station.islands,
      pumps: station.pumps,
      references: station.references,
    });
    const json = JSON.stringify(clean);
    if (json.length > MAX_SNAPSHOT_JSON_CHARS) {
      return '';
    }
    return json;
  } catch {
    return '';
  }
}

export function parseAuditSnapshot(snapshotJson: string): StationProject | null {
  if (!snapshotJson || typeof snapshotJson !== 'string') return null;
  try {
    const parsed = JSON.parse(snapshotJson) as Partial<StationProject>;
    if (
      !parsed ||
      typeof parsed.id !== 'string' ||
      typeof parsed.nome !== 'string' ||
      !Array.isArray(parsed.fuels) ||
      !Array.isArray(parsed.tanks) ||
      !Array.isArray(parsed.islands) ||
      !Array.isArray(parsed.pumps) ||
      !Array.isArray(parsed.references)
    ) {
      return null;
    }
    return {
      schemaVersion: 1,
      id: parsed.id,
      nome: parsed.nome,
      endereco: typeof parsed.endereco === 'string' ? parsed.endereco : '',
      observacoes: typeof parsed.observacoes === 'string' ? parsed.observacoes : '',
      updatedAt:
        typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : new Date().toISOString(),
      fuels: parsed.fuels,
      tanks: parsed.tanks,
      islands: parsed.islands,
      pumps: parsed.pumps,
      references: parsed.references,
    };
  } catch {
    return null;
  }
}

function sanitizeChangeItem(item: AuditDiffItem): AuditDiffItem {
  return {
    category: item.category,
    changeType: item.changeType,
    entityLabel: (item.entityLabel ?? '').slice(0, 120),
    detail: (item.detail ?? '').slice(0, 240),
    before: (item.before ?? '').slice(0, 160),
    after: (item.after ?? '').slice(0, 160),
  };
}

export interface BuildAuditLogParams {
  id: string;
  stationId: string;
  stationName: string;
  action: AuditAction;
  summary: string;
  changesCount: number;
  changes: AuditDiffItem[];
  actorUid: string;
  actorName: string | null;
  actorEmail: string | null;
  snapshot: StationProject | null;
}

export function buildAuditLogPayload(params: BuildAuditLogParams) {
  const safeStationName = (params.stationName.trim() || 'Posto sem nome').slice(0, 200);
  const safeSummary = (params.summary.trim() || 'Alteração registrada').slice(0, 500);
  const safeChanges = params.changes
    .slice(0, MAX_AUDIT_CHANGES)
    .map(sanitizeChangeItem);
  const safeChangesCount = Math.min(
    500,
    Math.max(0, Math.round(params.changesCount))
  );
  const snapshotJson = params.snapshot
    ? serializeStationSnapshot(params.snapshot)
    : '';

  return {
    schemaVersion: 1 as const,
    id: params.id.slice(0, 128),
    stationId: params.stationId.slice(0, 128),
    stationName: safeStationName,
    action: params.action,
    summary: safeSummary,
    changesCount: safeChangesCount,
    changes: stripUndefined(safeChanges),
    actorUid: params.actorUid.slice(0, 128),
    actorName: (params.actorName ?? '').slice(0, 120),
    actorEmail: (params.actorEmail ?? '').slice(0, 254),
    createdAt: new Date().toISOString().slice(0, 64),
    serverTimestamp: serverTimestamp(),
    snapshotJson,
  };
}

function mapSnapshotDoc(
  docId: string,
  data: Record<string, unknown>
): AuditLogRecord {
  const createdAt =
    typeof data.createdAt === 'string' && data.createdAt
      ? data.createdAt
      : new Date().toISOString();

  let timestampMs = Date.parse(createdAt) || Date.now();
  const rawTs = data.serverTimestamp as Timestamp | null | undefined;
  if (rawTs && typeof rawTs.toMillis === 'function') {
    timestampMs = rawTs.toMillis();
  }

  return {
    schemaVersion: 1,
    id: typeof data.id === 'string' ? data.id : docId,
    stationId: typeof data.stationId === 'string' ? data.stationId : '',
    stationName:
      typeof data.stationName === 'string' ? data.stationName : 'Posto sem nome',
    action: (typeof data.action === 'string' ? data.action : 'update') as AuditAction,
    summary: typeof data.summary === 'string' ? data.summary : '',
    changesCount: typeof data.changesCount === 'number' ? data.changesCount : 0,
    changes: Array.isArray(data.changes)
      ? (data.changes as AuditDiffItem[])
      : [],
    actorUid: typeof data.actorUid === 'string' ? data.actorUid : '',
    actorName: typeof data.actorName === 'string' ? data.actorName : '',
    actorEmail: typeof data.actorEmail === 'string' ? data.actorEmail : '',
    createdAt,
    timestampMs,
    snapshotJson:
      typeof data.snapshotJson === 'string' ? data.snapshotJson : '',
  };
}

export function subscribeToStationAuditLogs(
  stationId: string,
  limitCount: number,
  onData: (logs: AuditLogRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (!db || !stationId) return () => {};
  const q = query(
    collection(db, AUDIT_LOGS_COLLECTION),
    where('stationId', '==', stationId),
    orderBy('serverTimestamp', 'desc'),
    limit(limitCount)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        mapSnapshotDoc(d.id, d.data() as Record<string, unknown>)
      );
      onData(list);
    },
    onError
  );
}

export function subscribeToAllAuditLogs(
  limitCount: number,
  onData: (logs: AuditLogRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (!db) return () => {};
  const q = query(
    collection(db, AUDIT_LOGS_COLLECTION),
    orderBy('serverTimestamp', 'desc'),
    limit(limitCount)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        mapSnapshotDoc(d.id, d.data() as Record<string, unknown>)
      );
      onData(list);
    },
    onError
  );
}
