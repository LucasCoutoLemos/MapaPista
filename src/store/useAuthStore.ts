import { create } from 'zustand';

export interface AuthUserSummary {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

export type CloudSyncStatus =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error';

export interface CloudLastEditorInfo {
  email: string;
  updatedAt: string;
}

interface AuthStore {
  user: AuthUserSummary | null;
  authReady: boolean;
  syncStatus: CloudSyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  cloudStationIds: string[];
  cloudCreatedBy: Record<string, string>;
  cloudLastEditor: Record<string, CloudLastEditorInfo>;

  setUser: (user: AuthUserSummary | null) => void;
  setAuthReady: (ready: boolean) => void;
  setSyncState: (
    patch: Partial<Pick<AuthStore, 'syncStatus' | 'lastSyncedAt' | 'syncError'>>
  ) => void;
  setCloudMeta: (
    ids: string[],
    createdByMap: Record<string, string>,
    lastEditorMap?: Record<string, CloudLastEditorInfo>
  ) => void;
  resetCloudMeta: () => void;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  authReady: false,
  syncStatus: 'idle',
  lastSyncedAt: null,
  syncError: null,
  cloudStationIds: [],
  cloudCreatedBy: {},
  cloudLastEditor: {},

  setUser: (user) => set({ user }),
  setAuthReady: (authReady) => set({ authReady }),
  setSyncState: (patch) => set((state) => ({ ...state, ...patch })),
  setCloudMeta: (cloudStationIds, cloudCreatedBy, lastEditorMap) =>
    set((state) => ({
      cloudStationIds,
      cloudCreatedBy,
      cloudLastEditor: lastEditorMap ?? state.cloudLastEditor,
    })),
  resetCloudMeta: () =>
    set({
      syncStatus: 'idle',
      lastSyncedAt: null,
      syncError: null,
      cloudStationIds: [],
      cloudCreatedBy: {},
      cloudLastEditor: {},
    }),
}));
