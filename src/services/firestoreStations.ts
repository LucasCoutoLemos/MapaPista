import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { AuditAction } from '../types/audit';
import type { StationProject } from '../types/station';
import {
  buildDeletionAuditSummary,
  buildRestoreAuditSummary,
  computeStationDiff,
} from '../utils/stationDiff';
import {
  AUDIT_LOGS_COLLECTION,
  buildAuditLogPayload,
  makeAuditLogId,
  stripUndefined,
} from './firestoreAudit';

export interface CloudUserInfo {
  uid: string;
  email: string | null;
  displayName?: string | null;
}

export interface CloudStationDoc extends StationProject {
  createdBy: string;
  updatedBy: string;
  updatedByEmail: string;
}

const STATIONS_COLLECTION = 'stations';

export function stripCloudStationFields(
  data: Partial<StationProject> & Record<string, unknown>,
  fallbackId?: string
): StationProject {
  return {
    schemaVersion: 1,
    id: typeof data.id === 'string' && data.id ? data.id : fallbackId ?? '',
    nome: typeof data.nome === 'string' ? data.nome : 'Posto sem nome',
    endereco: typeof data.endereco === 'string' ? data.endereco : '',
    observacoes: typeof data.observacoes === 'string' ? data.observacoes : '',
    updatedAt:
      typeof data.updatedAt === 'string' && data.updatedAt
        ? data.updatedAt
        : new Date().toISOString(),
    fuels: Array.isArray(data.fuels) ? data.fuels : [],
    tanks: Array.isArray(data.tanks) ? data.tanks : [],
    islands: Array.isArray(data.islands) ? data.islands : [],
    pumps: Array.isArray(data.pumps) ? data.pumps : [],
    references: Array.isArray(data.references) ? data.references : [],
  };
}

function buildPayload(
  station: StationProject,
  user: CloudUserInfo,
  createdBy: string
): CloudStationDoc {
  const safeName = station.nome.trim() || 'Posto sem nome';
  const safeUpdatedAt = station.updatedAt || new Date().toISOString();
  return stripUndefined<CloudStationDoc>({
    schemaVersion: 1,
    id: station.id,
    nome: safeName.slice(0, 200),
    endereco: (station.endereco ?? '').slice(0, 300),
    observacoes: (station.observacoes ?? '').slice(0, 2000),
    updatedAt: safeUpdatedAt.slice(0, 64),
    fuels: station.fuels.slice(0, 50),
    tanks: station.tanks.slice(0, 100),
    islands: station.islands.slice(0, 100),
    pumps: station.pumps.slice(0, 150),
    references: station.references.slice(0, 200),
    createdBy,
    updatedBy: user.uid,
    updatedByEmail: (user.email ?? '').slice(0, 254),
  });
}

export interface UploadStationOptions {
  knownCreatedBy?: string;
  prevSnapshot?: StationProject | null;
  actionOverride?: AuditAction;
  restoreMeta?: {
    dateLabel: string;
    actorLabel: string;
  };
}

export interface UploadStationResult {
  createdBy: string;
  written: boolean;
  auditLogId?: string;
}

export async function uploadStationToCloud(
  station: StationProject,
  user: CloudUserInfo,
  options: UploadStationOptions = {}
): Promise<UploadStationResult> {
  if (!db) throw new Error('Firestore não configurado.');
  const stationRef = doc(db, STATIONS_COLLECTION, station.id);

  let createdBy = options.knownCreatedBy;
  let existingSnapshot: StationProject | null | undefined = options.prevSnapshot;

  if (!createdBy || existingSnapshot === undefined) {
    const existing = await getDoc(stationRef);
    if (existing.exists()) {
      const existingData = existing.data() as Partial<CloudStationDoc> &
        Record<string, unknown>;
      createdBy = existingData.createdBy || user.uid;
      if (existingSnapshot === undefined) {
        existingSnapshot = stripCloudStationFields(existingData, station.id);
      }
    } else {
      createdBy = user.uid;
      if (existingSnapshot === undefined) {
        existingSnapshot = null;
      }
    }
  }

  const isCreate = !existingSnapshot;
  const action: AuditAction =
    options.actionOverride ?? (isCreate ? 'create' : 'update');

  const diff =
    action === 'restore' && options.restoreMeta
      ? buildRestoreAuditSummary(
          existingSnapshot ?? null,
          station,
          options.restoreMeta.dateLabel,
          options.restoreMeta.actorLabel
        )
      : computeStationDiff(existingSnapshot ?? null, station);

  if (!isCreate && action !== 'restore' && diff.totalChanges === 0) {
    return { createdBy, written: false };
  }

  const auditLogId = makeAuditLogId();
  const auditRef = doc(db, AUDIT_LOGS_COLLECTION, auditLogId);
  const stationPayload = buildPayload(station, user, createdBy);
  const auditPayload = buildAuditLogPayload({
    id: auditLogId,
    stationId: station.id,
    stationName: stationPayload.nome,
    action,
    summary: diff.summary,
    changesCount: diff.totalChanges,
    changes: diff.changes,
    actorUid: user.uid,
    actorName: user.displayName ?? null,
    actorEmail: user.email,
    snapshot: station,
  });

  const batch = writeBatch(db);
  batch.set(stationRef, stationPayload);
  batch.set(auditRef, auditPayload);
  await batch.commit();

  return { createdBy, written: true, auditLogId };
}

export async function uploadAllLocalStations(
  stations: StationProject[],
  user: CloudUserInfo,
  knownCreatedByMap: Record<string, string>,
  prevSnapshotsMap: Map<string, StationProject>
): Promise<{
  uploadedCount: number;
  unchangedCount: number;
  createdByMap: Record<string, string>;
  uploadedStations: StationProject[];
}> {
  const nextCreatedByMap = { ...knownCreatedByMap };
  let uploadedCount = 0;
  let unchangedCount = 0;
  const uploadedStations: StationProject[] = [];

  await Promise.all(
    stations.map(async (st) => {
      const prevSnap = prevSnapshotsMap.has(st.id)
        ? prevSnapshotsMap.get(st.id)!
        : undefined;
      const res = await uploadStationToCloud(st, user, {
        knownCreatedBy: nextCreatedByMap[st.id],
        prevSnapshot: prevSnap,
      });
      nextCreatedByMap[st.id] = res.createdBy;
      if (res.written) {
        uploadedCount += 1;
        uploadedStations.push(st);
      } else {
        unchangedCount += 1;
      }
    })
  );

  return {
    uploadedCount,
    unchangedCount,
    createdByMap: nextCreatedByMap,
    uploadedStations,
  };
}

export async function deleteStationFromCloud(
  stationId: string,
  user: CloudUserInfo,
  snapshotBeforeDelete: StationProject | null
): Promise<void> {
  if (!db) return;
  const stationRef = doc(db, STATIONS_COLLECTION, stationId);

  let targetSnapshot = snapshotBeforeDelete;
  if (!targetSnapshot) {
    const existing = await getDoc(stationRef);
    if (existing.exists()) {
      targetSnapshot = stripCloudStationFields(
        existing.data() as Partial<CloudStationDoc> & Record<string, unknown>,
        stationId
      );
    }
  }

  const batch = writeBatch(db);
  batch.delete(stationRef);

  const auditLogId = makeAuditLogId();
  const auditRef = doc(db, AUDIT_LOGS_COLLECTION, auditLogId);

  if (targetSnapshot) {
    const delDiff = buildDeletionAuditSummary(targetSnapshot);
    batch.set(
      auditRef,
      buildAuditLogPayload({
        id: auditLogId,
        stationId,
        stationName: targetSnapshot.nome,
        action: 'delete',
        summary: delDiff.summary,
        changesCount: delDiff.totalChanges,
        changes: delDiff.changes,
        actorUid: user.uid,
        actorName: user.displayName ?? null,
        actorEmail: user.email,
        snapshot: targetSnapshot,
      })
    );
  } else {
    batch.set(
      auditRef,
      buildAuditLogPayload({
        id: auditLogId,
        stationId,
        stationName: 'Posto excluído',
        action: 'delete',
        summary: 'Posto excluído do Cloud Firestore',
        changesCount: 1,
        changes: [
          {
            category: 'meta',
            changeType: 'removed',
            entityLabel: stationId,
            detail: 'Posto excluído da nuvem',
            before: 'Ativo na nuvem',
            after: 'Excluído',
          },
        ],
        actorUid: user.uid,
        actorName: user.displayName ?? null,
        actorEmail: user.email,
        snapshot: null,
      })
    );
  }

  await batch.commit();
}

export function subscribeToCloudStations(
  onData: (docs: CloudStationDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (!db) {
    return () => {};
  }
  const q = query(
    collection(db, STATIONS_COLLECTION),
    orderBy('updatedAt', 'desc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const docs: CloudStationDoc[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Partial<CloudStationDoc>;
        if (
          data &&
          Array.isArray(data.tanks) &&
          Array.isArray(data.pumps) &&
          Array.isArray(data.islands) &&
          Array.isArray(data.references) &&
          Array.isArray(data.fuels)
        ) {
          docs.push({
            ...(data as CloudStationDoc),
            id: data.id || docSnap.id,
          });
        }
      });
      onData(docs);
    },
    (err) => {
      onError(err);
    }
  );
}
