import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../lib/firebase';
import { parseAuditSnapshot } from '../services/firestoreAudit';
import {
  deleteStationFromCloud,
  stripCloudStationFields,
  subscribeToCloudStations,
  uploadAllLocalStations,
  uploadStationToCloud,
} from '../services/firestoreStations';
import {
  useAuthStore,
  type CloudLastEditorInfo,
} from '../store/useAuthStore';
import { useStationStore } from '../store/useStationStore';
import type { AuditLogRecord } from '../types/audit';
import type { StationProject } from '../types/station';

let remoteSuppressUntil = 0;
const lastCloudSnapshots = new Map<string, StationProject>();

export async function syncAllLocalStationsNow(): Promise<boolean> {
  const { user, cloudCreatedBy, setSyncState, setCloudMeta } =
    useAuthStore.getState();
  const { libraryStations, addToast } = useStationStore.getState();

  if (!isFirebaseConfigured || !auth) {
    addToast('warning', 'Firebase não configurado neste ambiente.');
    return false;
  }
  if (!user) {
    addToast('info', 'Faça login para enviar os postos para o Firestore.');
    return false;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    setSyncState({ syncStatus: 'offline' });
    addToast(
      'warning',
      'Sem internet no momento. Os dados permanecem salvos localmente.'
    );
    return false;
  }

  setSyncState({ syncStatus: 'syncing', syncError: null });
  try {
    const res = await uploadAllLocalStations(
      libraryStations,
      { uid: user.uid, email: user.email, displayName: user.displayName },
      cloudCreatedBy,
      lastCloudSnapshots
    );

    const latest = useAuthStore.getState();
    const nextEditors = { ...latest.cloudLastEditor };
    for (const st of res.uploadedStations) {
      lastCloudSnapshots.set(st.id, structuredClone(st));
      nextEditors[st.id] = {
        email: user.email ?? '',
        updatedAt: st.updatedAt,
      };
    }

    const ids = Array.from(
      new Set([...latest.cloudStationIds, ...libraryStations.map((s) => s.id)])
    );
    setCloudMeta(ids, res.createdByMap, nextEditors);
    setSyncState({
      syncStatus: 'synced',
      lastSyncedAt: new Date().toISOString(),
      syncError: null,
    });

    if (res.uploadedCount > 0) {
      addToast(
        'success',
        `${res.uploadedCount} posto(s) sincronizado(s) com registro de auditoria.`
      );
    } else {
      addToast('info', 'Todos os postos já estavam atualizados no Firestore.');
    }
    return true;
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Erro ao enviar postos para a nuvem.';
    setSyncState({ syncStatus: 'error', syncError: msg });
    addToast('error', `Erro no Firestore: ${msg}`);
    return false;
  }
}

export async function deleteStationFromCloudIfSignedIn(
  stationId: string,
  stationSnapshot?: StationProject | null
): Promise<void> {
  const {
    user,
    cloudStationIds,
    cloudCreatedBy,
    cloudLastEditor,
    setCloudMeta,
  } = useAuthStore.getState();
  const { addToast } = useStationStore.getState();

  if (!user || !isFirebaseConfigured) return;
  if (!cloudStationIds.includes(stationId)) return;

  try {
    await deleteStationFromCloud(
      stationId,
      { uid: user.uid, email: user.email, displayName: user.displayName },
      stationSnapshot ?? lastCloudSnapshots.get(stationId) ?? null
    );
    lastCloudSnapshots.delete(stationId);

    const nextCreatedBy = { ...cloudCreatedBy };
    delete nextCreatedBy[stationId];
    const nextEditors = { ...cloudLastEditor };
    delete nextEditors[stationId];

    setCloudMeta(
      cloudStationIds.filter((id) => id !== stationId),
      nextCreatedBy,
      nextEditors
    );
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Falha ao excluir posto da nuvem.';
    addToast('error', `Erro na auditoria/exclusão: ${msg}`);
  }
}

export async function restoreStationVersionFromAudit(
  log: AuditLogRecord
): Promise<boolean> {
  const parsed = parseAuditSnapshot(log.snapshotJson);
  const { addToast, restoreStationFromSnapshot } = useStationStore.getState();
  if (!parsed) {
    addToast('error', 'Snapshot indisponível para restaurar esta versão.');
    return false;
  }

  remoteSuppressUntil = Date.now() + 2800;
  const restored = restoreStationFromSnapshot(parsed);

  const authState = useAuthStore.getState();
  if (
    !authState.user ||
    !isFirebaseConfigured ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    addToast(
      'warning',
      'Versão restaurada apenas localmente (conecte-se ao Firestore para registrar na auditoria).'
    );
    return true;
  }

  const ts = log.timestampMs || Date.parse(log.createdAt) || Date.now();
  const dateLabel = new Date(ts).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const actorLabel = log.actorName || log.actorEmail || 'equipe';

  authState.setSyncState({ syncStatus: 'syncing', syncError: null });
  try {
    const res = await uploadStationToCloud(
      restored,
      {
        uid: authState.user.uid,
        email: authState.user.email,
        displayName: authState.user.displayName,
      },
      {
        knownCreatedBy: authState.cloudCreatedBy[restored.id],
        prevSnapshot: lastCloudSnapshots.get(restored.id) ?? null,
        actionOverride: 'restore',
        restoreMeta: { dateLabel, actorLabel },
      }
    );

    if (res.written) {
      lastCloudSnapshots.set(restored.id, structuredClone(restored));
    }

    const latest = useAuthStore.getState();
    const nextIds = latest.cloudStationIds.includes(restored.id)
      ? latest.cloudStationIds
      : [restored.id, ...latest.cloudStationIds];

    latest.setCloudMeta(
      nextIds,
      { ...latest.cloudCreatedBy, [restored.id]: res.createdBy },
      {
        ...latest.cloudLastEditor,
        [restored.id]: {
          email: latest.user?.email ?? '',
          updatedAt: restored.updatedAt,
        },
      }
    );
    latest.setSyncState({
      syncStatus: 'synced',
      lastSyncedAt: new Date().toISOString(),
      syncError: null,
    });
    addToast(
      'success',
      `Versão de ${dateLabel} restaurada e registrada na auditoria.`
    );
    return true;
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Erro ao registrar restauração.';
    useAuthStore.getState().setSyncState({ syncStatus: 'error', syncError: msg });
    addToast('error', `Restaurado localmente, mas erro no Firestore: ${msg}`);
    return false;
  }
}

export function useCloudSync(): void {
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      useAuthStore.getState().setAuthReady(true);
      return;
    }

    let unsubscribeSnapshot: (() => void) | null = null;
    let unsubscribeStore: (() => void) | null = null;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanupSync = () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }
      if (unsubscribeStore) {
        unsubscribeStore();
        unsubscribeStore = null;
      }
    };

    const pushSingleStation = async (target: StationProject) => {
      const authState = useAuthStore.getState();
      if (!authState.user) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        authState.setSyncState({ syncStatus: 'offline' });
        return;
      }

      authState.setSyncState({ syncStatus: 'syncing', syncError: null });
      try {
        const prevSnap = lastCloudSnapshots.has(target.id)
          ? lastCloudSnapshots.get(target.id)!
          : undefined;
        const res = await uploadStationToCloud(
          target,
          {
            uid: authState.user.uid,
            email: authState.user.email,
            displayName: authState.user.displayName,
          },
          {
            knownCreatedBy: authState.cloudCreatedBy[target.id],
            prevSnapshot: prevSnap,
          }
        );

        if (res.written) {
          lastCloudSnapshots.set(target.id, structuredClone(target));
        }

        const latest = useAuthStore.getState();
        const nextIds = latest.cloudStationIds.includes(target.id)
          ? latest.cloudStationIds
          : [target.id, ...latest.cloudStationIds];

        latest.setCloudMeta(
          nextIds,
          { ...latest.cloudCreatedBy, [target.id]: res.createdBy },
          res.written
            ? {
                ...latest.cloudLastEditor,
                [target.id]: {
                  email: latest.user?.email ?? '',
                  updatedAt: target.updatedAt,
                },
              }
            : latest.cloudLastEditor
        );
        latest.setSyncState({
          syncStatus: 'synced',
          lastSyncedAt: new Date().toISOString(),
          syncError: null,
        });
      } catch (err) {
        useAuthStore.getState().setSyncState({
          syncStatus: 'error',
          syncError:
            err instanceof Error ? err.message : 'Falha ao sincronizar.',
        });
      }
    };

    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      cleanupSync();
      const authStore = useAuthStore.getState();
      authStore.setAuthReady(true);

      if (!fbUser) {
        lastCloudSnapshots.clear();
        authStore.setUser(null);
        authStore.resetCloudMeta();
        return;
      }

      const currentUser = {
        uid: fbUser.uid,
        email: fbUser.email,
        displayName: fbUser.displayName,
        photoURL: fbUser.photoURL,
      };
      authStore.setUser(currentUser);
      authStore.setSyncState({
        syncStatus:
          typeof navigator !== 'undefined' && !navigator.onLine
            ? 'offline'
            : 'syncing',
        syncError: null,
      });

      // 1. Real-time Firestore listener (also served from persistent cache offline)
      unsubscribeSnapshot = subscribeToCloudStations(
        (cloudDocs) => {
          const ids = cloudDocs.map((d) => d.id);
          const idSet = new Set(ids);
          const createdByMap: Record<string, string> = {};
          const lastEditorMap: Record<string, CloudLastEditorInfo> = {};
          const cleanStations: StationProject[] = [];

          for (const cachedId of Array.from(lastCloudSnapshots.keys())) {
            if (!idSet.has(cachedId)) {
              lastCloudSnapshots.delete(cachedId);
            }
          }

          for (const d of cloudDocs) {
            createdByMap[d.id] = d.createdBy;
            lastEditorMap[d.id] = {
              email: d.updatedByEmail ?? '',
              updatedAt: d.updatedAt,
            };
            const clean = stripCloudStationFields(
              d as unknown as StationProject & Record<string, unknown>,
              d.id
            );
            lastCloudSnapshots.set(d.id, structuredClone(clean));
            cleanStations.push(clean);
          }

          remoteSuppressUntil = Date.now() + 1000;
          useStationStore.getState().mergeCloudStations(cleanStations);

          useAuthStore.getState().setCloudMeta(ids, createdByMap, lastEditorMap);
          useAuthStore.getState().setSyncState({
            syncStatus:
              typeof navigator !== 'undefined' && !navigator.onLine
                ? 'offline'
                : 'synced',
            lastSyncedAt: new Date().toISOString(),
            syncError: null,
          });
        },
        (err) => {
          useAuthStore.getState().setSyncState({
            syncStatus: 'error',
            syncError: err.message,
          });
        }
      );

      // 2. Auto-push local edits to Firestore (debounced 2200ms to coalesce edits into clean audit entries)
      let prevUpdatedAt = useStationStore.getState().station.updatedAt;
      let prevStationId = useStationStore.getState().station.id;
      let pendingStation: StationProject | null = null;

      unsubscribeStore = useStationStore.subscribe((state) => {
        const st = state.station;

        if (st.id !== prevStationId) {
          if (debounceTimer) {
            clearTimeout(debounceTimer);
            debounceTimer = null;
          }
          if (pendingStation) {
            const toFlush = pendingStation;
            pendingStation = null;
            void pushSingleStation(toFlush);
          }
          prevStationId = st.id;
          prevUpdatedAt = st.updatedAt;
          return;
        }

        if (st.updatedAt === prevUpdatedAt) return;
        prevUpdatedAt = st.updatedAt;

        if (Date.now() < remoteSuppressUntil) return;
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          useAuthStore.getState().setSyncState({ syncStatus: 'offline' });
          return;
        }

        pendingStation = structuredClone(st);
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          debounceTimer = null;
          const target = pendingStation;
          pendingStation = null;
          if (target) {
            void pushSingleStation(target);
          }
        }, 2200);
      });
    });

    const handleOnline = () => {
      if (useAuthStore.getState().user) {
        useAuthStore.getState().setSyncState({ syncStatus: 'synced' });
      }
    };
    const handleOffline = () => {
      if (useAuthStore.getState().user) {
        useAuthStore.getState().setSyncState({ syncStatus: 'offline' });
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unsubAuth();
      cleanupSync();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);
}
