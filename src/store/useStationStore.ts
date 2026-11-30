import { create } from 'zustand';
import type {
  AlignAction,
  CanvasTool,
  EntityType,
  FocusTargetRequest,
  FuelType,
  Island,
  LayerSettings,
  Nozzle,
  NozzleSide,
  Pump,
  PumpPreset,
  ReferenceElement,
  ReferenceKind,
  RotationAngle,
  SelectedEntity,
  StationLibraryEntry,
  StationProject,
  Tank,
  TankCompartment,
  ToastItem,
  ViewportState,
} from '../types/station';
import { cloneDefaultFuels } from '../data/defaultFuels';
import {
  EQUIPMENT_CATALOG,
  isEquipmentReferenceKind,
} from '../data/equipmentCatalog';
import { createBlankStation, createSampleStation } from '../data/sampleStation';
import { getEntityBounds, snapValue } from '../utils/geometry';
import {
  buildLibraryMeta,
  loadLibraryState,
  persistLibraryState,
  saveActiveStationInLibrary,
} from './stationLibrary';

const PREFS_STORAGE_KEY = 'mapapista_prefs_v1';
const MAX_HISTORY = 50;

const DEFAULT_LAYERS: LayerSettings = {
  showConnections: true,
  pipeStyle: 'curved',
  showLogicalAddresses: true,
  focusModeEnabled: true,
  showGrid: true,
  snapToGrid: true,
};

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function cloneProject(project: StationProject): StationProject {
  return structuredClone(project);
}

interface SavedPrefs {
  darkMode?: boolean;
  layers?: Partial<LayerSettings>;
}

function loadInitialPrefs(): { darkMode: boolean; layers: LayerSettings } {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { darkMode: false, layers: { ...DEFAULT_LAYERS } };
    const parsed = JSON.parse(raw) as SavedPrefs;
    return {
      darkMode: Boolean(parsed.darkMode),
      layers: { ...DEFAULT_LAYERS, ...(parsed.layers ?? {}) },
    };
  } catch {
    return { darkMode: false, layers: { ...DEFAULT_LAYERS } };
  }
}

function savePrefsToStorage(darkMode: boolean, layers: LayerSettings): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({ darkMode, layers }));
  } catch {
    // Ignore storage quota errors silently
  }
}

function getNextTankNumbers(tanks: Tank[], count: number): string[] {
  let maxNum = 0;
  const regex = /^T\s*0*(\d+)$/i;
  for (const t of tanks) {
    if (t.compartments.length > 1) {
      for (const c of t.compartments) {
        const m = c.label.trim().match(regex);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxNum) maxNum = n;
        }
      }
    } else {
      const m = t.numero.trim().match(regex);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
  }
  return Array.from({ length: count }, (_, idx) => {
    const next = maxNum + 1 + idx;
    return `T${String(next).padStart(2, '0')}`;
  });
}

function getNextNumber(existingLabels: string[], prefix: string): string {
  let maxNum = 0;
  const regex = new RegExp(`^${prefix}\\s*(\\d+)$`, 'i');
  for (const label of existingLabels) {
    const m = label.trim().match(regex);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const next = maxNum + 1;
  return `${prefix}${String(next).padStart(2, '0')}`;
}

function getNextPhysicalNozzleNumber(pumps: Pump[], offset = 0): string {
  let maxNum = 0;
  for (const pump of pumps) {
    for (const noz of pump.nozzles) {
      const parsed = parseInt(noz.numeroFisico, 10);
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return String(maxNum + 1 + offset).padStart(2, '0');
}

function getPresetCounts(preset: PumpPreset): { a: number; b: number } {
  switch (preset) {
    case 'simple-1':
      return { a: 1, b: 0 };
    case 'simple-2':
      return { a: 1, b: 1 };
    case 'quad':
      return { a: 2, b: 2 };
    case 'sextuple':
      return { a: 3, b: 3 };
    case 'octuple':
      return { a: 4, b: 4 };
  }
}

function buildNozzlesForPreset(
  preset: PumpPreset,
  existingPumps: Pump[],
  existingNozzles: Nozzle[] = []
): Nozzle[] {
  const { a, b } = getPresetCounts(preset);
  const sideAExisting = existingNozzles.filter((n) => n.lado === 'A');
  const sideBExisting = existingNozzles.filter((n) => n.lado === 'B');
  const result: Nozzle[] = [];
  let createdOffset = 0;

  for (let i = 0; i < a; i++) {
    const prev = sideAExisting[i];
    if (prev) {
      result.push({ ...prev, posicao: i });
    } else {
      result.push({
        id: makeId('noz'),
        lado: 'A',
        posicao: i,
        numeroFisico: getNextPhysicalNozzleNumber(existingPumps, createdOffset++),
        enderecoLogico: '',
        tanqueId: null,
        compartimentoId: null,
      });
    }
  }

  for (let i = 0; i < b; i++) {
    const prev = sideBExisting[i];
    if (prev) {
      result.push({ ...prev, posicao: i });
    } else {
      result.push({
        id: makeId('noz'),
        lado: 'B',
        posicao: i,
        numeroFisico: getNextPhysicalNozzleNumber(existingPumps, createdOffset++),
        enderecoLogico: '',
        tanqueId: null,
        compartimentoId: null,
      });
    }
  }

  return result;
}

function nextRotation90(r: RotationAngle): RotationAngle {
  const map: Record<RotationAngle, RotationAngle> = {
    0: 90,
    90: 180,
    180: 270,
    270: 0,
  };
  return map[r];
}

export function isEntityLocked(
  station: StationProject,
  entity: SelectedEntity
): boolean {
  if (entity.type === 'tank') {
    return Boolean(station.tanks.find((t) => t.id === entity.id)?.locked);
  }
  if (entity.type === 'island') {
    return Boolean(station.islands.find((i) => i.id === entity.id)?.locked);
  }
  if (entity.type === 'pump') {
    return Boolean(station.pumps.find((p) => p.id === entity.id)?.locked);
  }
  return Boolean(station.references.find((r) => r.id === entity.id)?.locked);
}

interface StationStore {
  station: StationProject;
  libraryStations: StationProject[];
  libraryMeta: StationLibraryEntry[];
  past: StationProject[];
  future: StationProject[];
  selected: SelectedEntity | null;
  selectedItems: SelectedEntity[];
  canvasTool: CanvasTool;
  fieldMode: boolean;
  focusTarget: FocusTargetRequest | null;
  layers: LayerSettings;
  viewport: ViewportState;
  darkMode: boolean;
  lastSavedAt: string;
  fitRequestCounter: number;
  toasts: ToastItem[];

  // History
  undo: () => void;
  redo: () => void;

  // Selection & Canvas tool & Field mode
  selectEntity: (entity: SelectedEntity | null) => void;
  toggleSelectEntity: (entity: SelectedEntity) => void;
  setSelectedItems: (items: SelectedEntity[]) => void;
  setCanvasTool: (tool: CanvasTool) => void;
  toggleFieldMode: () => void;
  focusOnPoint: (x: number, y: number, zoom?: number) => void;

  // Viewport & UI prefs
  setViewport: (updater: Partial<ViewportState> | ((prev: ViewportState) => ViewportState)) => void;
  requestFitToScreen: () => void;
  toggleDarkMode: () => void;
  updateLayer: <K extends keyof LayerSettings>(key: K, value: LayerSettings[K]) => void;

  // Station metadata & multi-station library
  updateStationMeta: (fields: Partial<Pick<StationProject, 'nome' | 'endereco' | 'observacoes'>>) => void;
  loadStationProject: (project: StationProject) => void;
  resetToSample: () => void;
  resetToBlank: () => void;
  switchStation: (stationId: string) => void;
  createStationInLibrary: (mode: 'blank' | 'sample') => void;
  duplicateStationInLibrary: (stationId: string) => void;
  deleteStationFromLibrary: (stationId: string) => void;
  importStationsBackup: (projects: StationProject[]) => void;
  mergeCloudStations: (cloudStations: StationProject[]) => void;
  restoreStationFromSnapshot: (snapshot: StationProject) => StationProject;

  // Atomic drag / resize / align commits (zero store updates on pointermove)
  commitElementPosition: (type: EntityType, id: string, x: number, y: number) => void;
  commitBatchPositions: (
    updates: Array<{ type: EntityType; id: string; x: number; y: number }>
  ) => void;
  commitElementSize: (
    type: 'island' | 'reference',
    id: string,
    x: number,
    y: number,
    width: number,
    height: number
  ) => void;
  alignSelected: (action: AlignAction) => void;

  // Element creation
  addTank: (compartmentsCount: 1 | 2 | 3, pos?: { x: number; y: number }) => void;
  addIsland: (pos?: { x: number; y: number }) => void;
  addPump: (preset: PumpPreset, pos?: { x: number; y: number }) => void;
  addReference: (kind: ReferenceKind, pos?: { x: number; y: number }) => void;

  // Element manipulation & locking
  toggleLockSelected: () => void;
  rotateSelected: (deltaDeg?: number) => void;
  duplicateSelected: () => void;
  deleteSelected: () => void;

  // Tank edits
  updateTank: (tankId: string, patch: Partial<Pick<Tank, 'numero' | 'observacao' | 'rotation'>>) => void;
  setTankCompartmentCount: (tankId: string, count: 1 | 2 | 3) => void;
  updateTankCompartment: (
    tankId: string,
    compartmentId: string,
    patch: Partial<Pick<TankCompartment, 'label' | 'combustivelId' | 'capacidadeLitros'>>
  ) => void;

  // Island & Reference edits
  updateIsland: (islandId: string, patch: Partial<Pick<Island, 'label' | 'width' | 'height' | 'rotation'>>) => void;
  updateReference: (
    refId: string,
    patch: Partial<Pick<ReferenceElement, 'label' | 'width' | 'height' | 'rotation' | 'metadata'>>
  ) => void;

  // Pump & Nozzle edits
  updatePump: (
    pumpId: string,
    patch: Partial<Pick<Pump, 'numero' | 'modelo' | 'rotation' | 'mostrarLados'>>
  ) => void;
  updatePumpPreset: (pumpId: string, preset: PumpPreset) => void;
  updateNozzle: (
    pumpId: string,
    nozzleId: string,
    patch: Partial<Pick<Nozzle, 'numeroFisico' | 'enderecoLogico' | 'tanqueId' | 'compartimentoId'>>
  ) => void;
  addNozzleToSide: (pumpId: string, lado: NozzleSide) => void;
  removeNozzle: (pumpId: string, nozzleId: string) => void;

  // Fuel catalog edits
  updateFuel: (fuelId: string, patch: Partial<Pick<FuelType, 'code' | 'name' | 'color'>>) => void;
  addFuel: (fuel: Omit<FuelType, 'id'>) => void;
  deleteFuel: (fuelId: string) => void;
  resetDefaultFuels: () => void;

  // Toasts
  addToast: (type: ToastItem['type'], message: string) => void;
  dismissToast: (id: string) => void;
}

const initialPrefs = loadInitialPrefs();
const initialLibrary = loadLibraryState();
const initialActiveStation =
  initialLibrary.stations.find((s) => s.id === initialLibrary.activeStationId) ??
  initialLibrary.stations[0];

export const useStationStore = create<StationStore>((set, get) => {
  const commitStation = (
    mutator: (draft: StationProject) => StationProject,
    recordHistory = true
  ) => {
    const { station, past, libraryStations } = get();
    const nextStation = mutator(cloneProject(station));
    nextStation.updatedAt = new Date().toISOString();

    const nextLibraryStations = saveActiveStationInLibrary(
      nextStation,
      libraryStations
    );
    const nextMeta = buildLibraryMeta(nextLibraryStations);

    if (recordHistory) {
      const nextPast = [...past, cloneProject(station)].slice(-MAX_HISTORY);
      set({
        station: nextStation,
        libraryStations: nextLibraryStations,
        libraryMeta: nextMeta,
        past: nextPast,
        future: [],
        lastSavedAt: nextStation.updatedAt,
      });
    } else {
      set({
        station: nextStation,
        libraryStations: nextLibraryStations,
        libraryMeta: nextMeta,
        lastSavedAt: nextStation.updatedAt,
      });
    }
  };

  const getCanvasSpawnCenter = (): { x: number; y: number } => {
    const { viewport, layers } = get();
    const approxViewWidth =
      typeof window !== 'undefined' ? Math.max(400, window.innerWidth - 580) : 800;
    const approxViewHeight =
      typeof window !== 'undefined' ? Math.max(400, window.innerHeight - 120) : 600;
    const cx = (approxViewWidth / 2 - viewport.x) / viewport.zoom;
    const cy = (approxViewHeight / 2 - viewport.y) / viewport.zoom;
    return {
      x: snapValue(cx, layers.snapToGrid),
      y: snapValue(cy, layers.snapToGrid),
    };
  };

  return {
    station: initialActiveStation,
    libraryStations: initialLibrary.stations,
    libraryMeta: buildLibraryMeta(initialLibrary.stations),
    past: [],
    future: [],
    selected: null,
    selectedItems: [],
    canvasTool: 'pan',
    fieldMode: false,
    focusTarget: null,
    layers: initialPrefs.layers,
    viewport: { x: 40, y: 20, zoom: 0.92 },
    darkMode: initialPrefs.darkMode,
    lastSavedAt: initialActiveStation.updatedAt,
    fitRequestCounter: 1,
    toasts: [],

    undo: () => {
      const { past, future, station, libraryStations } = get();
      if (past.length === 0) return;
      const previous = past[past.length - 1];
      const nextPast = past.slice(0, -1);
      const nextFuture = [cloneProject(station), ...future].slice(0, MAX_HISTORY);
      const nextLibraryStations = saveActiveStationInLibrary(
        previous,
        libraryStations
      );
      set({
        station: previous,
        libraryStations: nextLibraryStations,
        libraryMeta: buildLibraryMeta(nextLibraryStations),
        past: nextPast,
        future: nextFuture,
        selected: null,
        selectedItems: [],
        lastSavedAt: previous.updatedAt,
      });
    },

    redo: () => {
      const { past, future, station, libraryStations } = get();
      if (future.length === 0) return;
      const next = future[0];
      const nextFuture = future.slice(1);
      const nextPast = [...past, cloneProject(station)].slice(-MAX_HISTORY);
      const nextLibraryStations = saveActiveStationInLibrary(
        next,
        libraryStations
      );
      set({
        station: next,
        libraryStations: nextLibraryStations,
        libraryMeta: buildLibraryMeta(nextLibraryStations),
        past: nextPast,
        future: nextFuture,
        selected: null,
        selectedItems: [],
        lastSavedAt: next.updatedAt,
      });
    },

    selectEntity: (entity) =>
      set({
        selected: entity,
        selectedItems: entity ? [entity] : [],
      }),

    toggleSelectEntity: (entity) =>
      set((state) => {
        const exists = state.selectedItems.some(
          (item) => item.type === entity.type && item.id === entity.id
        );
        const nextItems = exists
          ? state.selectedItems.filter(
              (item) => !(item.type === entity.type && item.id === entity.id)
            )
          : [...state.selectedItems, entity];
        return {
          selectedItems: nextItems,
          selected: nextItems[nextItems.length - 1] ?? null,
        };
      }),

    setSelectedItems: (items) =>
      set({
        selectedItems: items,
        selected: items[items.length - 1] ?? null,
      }),

    setCanvasTool: (tool) => set({ canvasTool: tool }),

    toggleFieldMode: () =>
      set((state) => {
        const next = !state.fieldMode;
        return {
          fieldMode: next,
          selected: null,
          selectedItems: [],
          canvasTool: next ? 'pan' : state.canvasTool,
        };
      }),

    focusOnPoint: (x, y, zoom) =>
      set((state) => ({
        focusTarget: {
          x,
          y,
          zoom,
          counter: (state.focusTarget?.counter ?? 0) + 1,
        },
      })),

    setViewport: (updater) =>
      set((state) => ({
        viewport:
          typeof updater === 'function'
            ? updater(state.viewport)
            : { ...state.viewport, ...updater },
      })),

    requestFitToScreen: () =>
      set((state) => ({ fitRequestCounter: state.fitRequestCounter + 1 })),

    toggleDarkMode: () => {
      const next = !get().darkMode;
      savePrefsToStorage(next, get().layers);
      set({ darkMode: next });
    },

    updateLayer: (key, value) => {
      const nextLayers = { ...get().layers, [key]: value };
      savePrefsToStorage(get().darkMode, nextLayers);
      set({ layers: nextLayers });
    },

    updateStationMeta: (fields) => {
      commitStation((draft) => ({ ...draft, ...fields }), true);
    },

    loadStationProject: (project) => {
      const cloned = cloneProject(project);
      cloned.id = cloned.id || makeId('station');
      commitStation(() => cloned, true);
      set((state) => ({
        selected: null,
        selectedItems: [],
        fitRequestCounter: state.fitRequestCounter + 1,
      }));
    },

    resetToSample: () => {
      const currentId = get().station.id;
      const sample = createSampleStation();
      sample.id = currentId;
      commitStation(() => sample, true);
      set((state) => ({
        selected: null,
        selectedItems: [],
        fitRequestCounter: state.fitRequestCounter + 1,
      }));
      get().addToast('info', 'Posto de exemplo carregado.');
    },

    resetToBlank: () => {
      const currentId = get().station.id;
      const blank = createBlankStation();
      blank.id = currentId;
      commitStation(() => blank, true);
      set({
        selected: null,
        selectedItems: [],
        viewport: { x: 60, y: 60, zoom: 1 },
      });
      get().addToast('info', 'Novo mapa em branco criado.');
    },

    switchStation: (stationId) => {
      const { libraryStations, station } = get();
      if (station.id === stationId) return;
      const target = libraryStations.find((s) => s.id === stationId);
      if (!target) return;
      const cloned = cloneProject(target);
      persistLibraryState({
        activeStationId: cloned.id,
        stations: libraryStations,
      });
      set((state) => ({
        station: cloned,
        past: [],
        future: [],
        selected: null,
        selectedItems: [],
        lastSavedAt: cloned.updatedAt,
        fitRequestCounter: state.fitRequestCounter + 1,
      }));
      get().addToast('info', `Posto "${cloned.nome}" aberto.`);
    },

    createStationInLibrary: (mode) => {
      const { libraryStations } = get();
      const created =
        mode === 'sample' ? createSampleStation() : createBlankStation();
      created.id = makeId('station');
      if (mode === 'sample') {
        created.nome = `Posto Exemplo ${libraryStations.length + 1}`;
      } else {
        created.nome = `Novo Posto ${libraryStations.length + 1}`;
      }
      const nextStations = [created, ...libraryStations];
      persistLibraryState({
        activeStationId: created.id,
        stations: nextStations,
      });
      set((state) => ({
        station: created,
        libraryStations: nextStations,
        libraryMeta: buildLibraryMeta(nextStations),
        past: [],
        future: [],
        selected: null,
        selectedItems: [],
        lastSavedAt: created.updatedAt,
        fitRequestCounter: state.fitRequestCounter + 1,
      }));
      get().addToast('success', `"${created.nome}" criado na biblioteca.`);
    },

    duplicateStationInLibrary: (stationId) => {
      const { libraryStations } = get();
      const src = libraryStations.find((s) => s.id === stationId);
      if (!src) return;
      const copy = cloneProject(src);
      copy.id = makeId('station');
      copy.nome = `${src.nome} (Cópia)`;
      copy.updatedAt = new Date().toISOString();
      const nextStations = [copy, ...libraryStations];
      persistLibraryState({
        activeStationId: copy.id,
        stations: nextStations,
      });
      set((state) => ({
        station: copy,
        libraryStations: nextStations,
        libraryMeta: buildLibraryMeta(nextStations),
        past: [],
        future: [],
        selected: null,
        selectedItems: [],
        lastSavedAt: copy.updatedAt,
        fitRequestCounter: state.fitRequestCounter + 1,
      }));
      get().addToast('success', `Cópia "${copy.nome}" criada.`);
    },

    deleteStationFromLibrary: (stationId) => {
      const { libraryStations, station } = get();
      if (libraryStations.length <= 1) {
        get().addToast('warning', 'Mantenha pelo menos um posto na biblioteca.');
        return;
      }
      const nextStations = libraryStations.filter((s) => s.id !== stationId);
      const nextActive =
        station.id === stationId ? cloneProject(nextStations[0]) : station;
      persistLibraryState({
        activeStationId: nextActive.id,
        stations: nextStations,
      });
      set((state) => ({
        station: nextActive,
        libraryStations: nextStations,
        libraryMeta: buildLibraryMeta(nextStations),
        past: station.id === stationId ? [] : state.past,
        future: station.id === stationId ? [] : state.future,
        selected: station.id === stationId ? null : state.selected,
        selectedItems: station.id === stationId ? [] : state.selectedItems,
        fitRequestCounter:
          station.id === stationId
            ? state.fitRequestCounter + 1
            : state.fitRequestCounter,
      }));
      get().addToast('info', 'Posto removido da biblioteca.');
    },

    importStationsBackup: (projects) => {
      if (projects.length === 0) return;
      const { libraryStations } = get();
      const map = new Map(libraryStations.map((s) => [s.id, s]));
      for (const proj of projects) {
        map.set(proj.id, proj);
      }
      const nextStations = Array.from(map.values());
      const nextActive = cloneProject(projects[0]);
      persistLibraryState({
        activeStationId: nextActive.id,
        stations: nextStations,
      });
      set((state) => ({
        station: nextActive,
        libraryStations: nextStations,
        libraryMeta: buildLibraryMeta(nextStations),
        past: [],
        future: [],
        selected: null,
        selectedItems: [],
        fitRequestCounter: state.fitRequestCounter + 1,
      }));
      get().addToast(
        'success',
        `${projects.length} posto(s) importado(s) para a biblioteca.`
      );
    },

    mergeCloudStations: (cloudStations) => {
      if (cloudStations.length === 0) return;
      const { libraryStations, station } = get();
      const mergedMap = new Map<string, StationProject>(
        libraryStations.map((s) => [s.id, s])
      );
      let changed = false;

      for (const remote of cloudStations) {
        const local = mergedMap.get(remote.id);
        if (!local) {
          mergedMap.set(remote.id, cloneProject(remote));
          changed = true;
        } else {
          const remoteTime = Date.parse(remote.updatedAt) || 0;
          const localTime = Date.parse(local.updatedAt) || 0;
          if (remoteTime > localTime) {
            mergedMap.set(remote.id, cloneProject(remote));
            changed = true;
          }
        }
      }

      if (!changed) return;

      const nextStations = Array.from(mergedMap.values());
      const updatedActive = mergedMap.get(station.id);
      const activeChanged =
        updatedActive && updatedActive.updatedAt !== station.updatedAt;
      const nextActive = activeChanged ? cloneProject(updatedActive) : station;

      persistLibraryState({
        activeStationId: nextActive.id,
        stations: nextStations,
      });

      set({
        station: nextActive,
        libraryStations: nextStations,
        libraryMeta: buildLibraryMeta(nextStations),
        lastSavedAt: nextActive.updatedAt,
      });
    },

    restoreStationFromSnapshot: (snapshot) => {
      const { libraryStations, station, past } = get();
      const restored = cloneProject(snapshot);
      restored.updatedAt = new Date().toISOString();

      const exists = libraryStations.some((s) => s.id === restored.id);
      const nextStations = exists
        ? libraryStations.map((s) =>
            s.id === restored.id ? cloneProject(restored) : s
          )
        : [cloneProject(restored), ...libraryStations];

      persistLibraryState({
        activeStationId: restored.id,
        stations: nextStations,
      });

      const nextPast =
        station.id === restored.id
          ? [...past, cloneProject(station)].slice(-MAX_HISTORY)
          : [];

      set((state) => ({
        station: restored,
        libraryStations: nextStations,
        libraryMeta: buildLibraryMeta(nextStations),
        past: nextPast,
        future: [],
        selected: null,
        selectedItems: [],
        lastSavedAt: restored.updatedAt,
        fitRequestCounter: state.fitRequestCounter + 1,
      }));

      return restored;
    },

    commitElementPosition: (type, id, x, y) => {
      commitStation((draft) => {
        if (type === 'tank') {
          draft.tanks = draft.tanks.map((t) => (t.id === id ? { ...t, x, y } : t));
        } else if (type === 'island') {
          draft.islands = draft.islands.map((isl) =>
            isl.id === id ? { ...isl, x, y } : isl
          );
        } else if (type === 'pump') {
          draft.pumps = draft.pumps.map((p) => (p.id === id ? { ...p, x, y } : p));
        } else if (type === 'reference') {
          draft.references = draft.references.map((r) =>
            r.id === id ? { ...r, x, y } : r
          );
        }
        return draft;
      }, true);
    },

    commitBatchPositions: (updates) => {
      if (updates.length === 0) return;
      const updateMap = new Map(updates.map((u) => [`${u.type}::${u.id}`, u]));
      commitStation((draft) => {
        draft.tanks = draft.tanks.map((t) => {
          const u = updateMap.get(`tank::${t.id}`);
          return u ? { ...t, x: u.x, y: u.y } : t;
        });
        draft.islands = draft.islands.map((i) => {
          const u = updateMap.get(`island::${i.id}`);
          return u ? { ...i, x: u.x, y: u.y } : i;
        });
        draft.pumps = draft.pumps.map((p) => {
          const u = updateMap.get(`pump::${p.id}`);
          return u ? { ...p, x: u.x, y: u.y } : p;
        });
        draft.references = draft.references.map((r) => {
          const u = updateMap.get(`reference::${r.id}`);
          return u ? { ...r, x: u.x, y: u.y } : r;
        });
        return draft;
      }, true);
    },

    commitElementSize: (type, id, x, y, width, height) => {
      commitStation((draft) => {
        if (type === 'island') {
          draft.islands = draft.islands.map((isl) =>
            isl.id === id ? { ...isl, x, y, width, height } : isl
          );
        } else if (type === 'reference') {
          draft.references = draft.references.map((r) =>
            r.id === id ? { ...r, x, y, width, height } : r
          );
        }
        return draft;
      }, true);
    },

    alignSelected: (action) => {
      const { selectedItems, station, layers } = get();
      const unlocked = selectedItems.filter(
        (item) => !isEntityLocked(station, item)
      );
      if (unlocked.length < 2) {
        if (selectedItems.length >= 2) {
          get().addToast('warning', 'Os elementos selecionados estão travados.');
        }
        return;
      }

      const entries = unlocked
        .map((item) => {
          const bounds = getEntityBounds(station, item);
          return bounds ? { item, bounds } : null;
        })
        .filter((e): e is NonNullable<typeof e> => e !== null);

      if (entries.length < 2) return;

      const deltas = new Map<string, { dx: number; dy: number }>();

      if (action === 'distribute-x' || action === 'distribute-y') {
        if (entries.length < 3) return;
        const sorted = [...entries].sort((a, b) =>
          action === 'distribute-x'
            ? a.bounds.cx - b.bounds.cx
            : a.bounds.cy - b.bounds.cy
        );
        const first = sorted[0].bounds;
        const last = sorted[sorted.length - 1].bounds;
        const span =
          action === 'distribute-x'
            ? last.cx - first.cx
            : last.cy - first.cy;
        const step = span / (sorted.length - 1);

        sorted.forEach((entry, idx) => {
          const targetCenter =
            (action === 'distribute-x' ? first.cx : first.cy) + step * idx;
          const rawDelta =
            targetCenter -
            (action === 'distribute-x' ? entry.bounds.cx : entry.bounds.cy);
          const snappedDelta = snapValue(rawDelta, layers.snapToGrid);
          deltas.set(`${entry.item.type}::${entry.item.id}`, {
            dx: action === 'distribute-x' ? snappedDelta : 0,
            dy: action === 'distribute-y' ? snappedDelta : 0,
          });
        });
      } else {
        const minX = Math.min(...entries.map((e) => e.bounds.x));
        const maxX = Math.max(
          ...entries.map((e) => e.bounds.x + e.bounds.width)
        );
        const minY = Math.min(...entries.map((e) => e.bounds.y));
        const maxY = Math.max(
          ...entries.map((e) => e.bounds.y + e.bounds.height)
        );
        const midX = (minX + maxX) / 2;
        const midY = (minY + maxY) / 2;

        for (const entry of entries) {
          let dx = 0;
          let dy = 0;
          if (action === 'left') dx = minX - entry.bounds.x;
          else if (action === 'right')
            dx = maxX - (entry.bounds.x + entry.bounds.width);
          else if (action === 'center-x') dx = midX - entry.bounds.cx;
          else if (action === 'top') dy = minY - entry.bounds.y;
          else if (action === 'bottom')
            dy = maxY - (entry.bounds.y + entry.bounds.height);
          else if (action === 'center-y') dy = midY - entry.bounds.cy;

          deltas.set(`${entry.item.type}::${entry.item.id}`, {
            dx: snapValue(dx, layers.snapToGrid),
            dy: snapValue(dy, layers.snapToGrid),
          });
        }
      }

      commitStation((draft) => {
        draft.tanks = draft.tanks.map((t) => {
          const d = deltas.get(`tank::${t.id}`);
          return d ? { ...t, x: t.x + d.dx, y: t.y + d.dy } : t;
        });
        draft.islands = draft.islands.map((i) => {
          const d = deltas.get(`island::${i.id}`);
          return d ? { ...i, x: i.x + d.dx, y: i.y + d.dy } : i;
        });
        draft.pumps = draft.pumps.map((p) => {
          const d = deltas.get(`pump::${p.id}`);
          return d ? { ...p, x: p.x + d.dx, y: p.y + d.dy } : p;
        });
        draft.references = draft.references.map((r) => {
          const d = deltas.get(`reference::${r.id}`);
          return d ? { ...r, x: r.x + d.dx, y: r.y + d.dy } : r;
        });
        return draft;
      }, true);
    },

    addTank: (compartmentsCount, pos) => {
      const center = pos ?? getCanvasSpawnCenter();
      const { station, layers } = get();
      const width = compartmentsCount === 3 ? 270 : 240;
      const height = 92;
      const fuelDefaults = station.fuels;
      const pickFuel = (idx: number) =>
        fuelDefaults[idx % fuelDefaults.length]?.id ?? 'fuel-gc';
      const lmcNumbers = getNextTankNumbers(station.tanks, compartmentsCount);

      const compartments: TankCompartment[] = Array.from(
        { length: compartmentsCount },
        (_, idx) => ({
          id: makeId('comp'),
          label: lmcNumbers[idx],
          combustivelId: pickFuel(idx),
          capacidadeLitros:
            compartmentsCount === 1
              ? 20000
              : compartmentsCount === 2
                ? 15000
                : 10000,
        })
      );

      const newTank: Tank = {
        id: makeId('tank'),
        numero: lmcNumbers.join(' / '),
        observacao:
          compartmentsCount === 1
            ? 'Tanque pleno'
            : compartmentsCount === 2
              ? 'Tanque bipartido'
              : 'Tanque tripartido',
        x: snapValue(center.x - width / 2, layers.snapToGrid),
        y: snapValue(center.y - height / 2, layers.snapToGrid),
        width,
        height,
        rotation: 0,
        compartments,
      };

      commitStation((draft) => {
        draft.tanks.push(newTank);
        return draft;
      }, true);
      const sel: SelectedEntity = { type: 'tank', id: newTank.id };
      set({ selected: sel, selectedItems: [sel] });
    },

    addIsland: (pos) => {
      const center = pos ?? getCanvasSpawnCenter();
      const { station, layers } = get();
      const width = 280;
      const height = 180;
      const newIsland: Island = {
        id: makeId('island'),
        label: getNextNumber(
          station.islands.map((i) => i.label),
          'Ilha '
        ),
        x: snapValue(center.x - width / 2, layers.snapToGrid),
        y: snapValue(center.y - height / 2, layers.snapToGrid),
        width,
        height,
        rotation: 0,
      };

      commitStation((draft) => {
        draft.islands.push(newIsland);
        return draft;
      }, true);
      const sel: SelectedEntity = { type: 'island', id: newIsland.id };
      set({ selected: sel, selectedItems: [sel] });
    },

    addPump: (preset, pos) => {
      const center = pos ?? getCanvasSpawnCenter();
      const { station, layers } = get();
      const nozzles = buildNozzlesForPreset(preset, station.pumps);
      const newPump: Pump = {
        id: makeId('pump'),
        numero: getNextNumber(
          station.pumps.map((p) => p.numero),
          'Bomba '
        ),
        modelo: '',
        preset,
        x: snapValue(center.x - 90, layers.snapToGrid),
        y: snapValue(center.y - 58, layers.snapToGrid),
        rotation: 0,
        mostrarLados: true,
        nozzles,
      };

      commitStation((draft) => {
        draft.pumps.push(newPump);
        return draft;
      }, true);
      const sel: SelectedEntity = { type: 'pump', id: newPump.id };
      set({ selected: sel, selectedItems: [sel] });
    },

    addReference: (kind, pos) => {
      const center = pos ?? getCanvasSpawnCenter();
      const { station, layers } = get();
      let newRef: ReferenceElement;

      if (isEquipmentReferenceKind(kind)) {
        const spec = EQUIPMENT_CATALOG[kind];
        const existingSameKind = station.references
          .filter((r) => r.kind === kind)
          .map((r) => r.label);
        newRef = {
          id: makeId('ref'),
          kind,
          label: getNextNumber(existingSameKind, spec.defaultPrefix),
          x: snapValue(center.x - spec.defaultWidth / 2, layers.snapToGrid),
          y: snapValue(center.y - spec.defaultHeight / 2, layers.snapToGrid),
          width: spec.defaultWidth,
          height: spec.defaultHeight,
          rotation: 0,
          metadata: {},
        };
      } else {
        const defaults: Record<
          'store' | 'street' | 'arrow' | 'text',
          { label: string; width: number; height: number }
        > = {
          store: { label: 'Loja / Escritório', width: 240, height: 120 },
          street: { label: 'Av. Principal', width: 420, height: 90 },
          arrow: { label: 'Entrada', width: 140, height: 44 },
          text: { label: 'Observação técnica...', width: 240, height: 80 },
        };
        const cfg = defaults[kind];
        newRef = {
          id: makeId('ref'),
          kind,
          label: cfg.label,
          x: snapValue(center.x - cfg.width / 2, layers.snapToGrid),
          y: snapValue(center.y - cfg.height / 2, layers.snapToGrid),
          width: cfg.width,
          height: cfg.height,
          rotation: 0,
        };
      }

      commitStation((draft) => {
        draft.references.push(newRef);
        return draft;
      }, true);
      const sel: SelectedEntity = { type: 'reference', id: newRef.id };
      set({ selected: sel, selectedItems: [sel] });
    },

    toggleLockSelected: () => {
      const { selectedItems, station } = get();
      if (selectedItems.length === 0) return;
      const anyUnlocked = selectedItems.some(
        (item) => !isEntityLocked(station, item)
      );
      const targetLocked = anyUnlocked;
      const keys = new Set(selectedItems.map((i) => `${i.type}::${i.id}`));

      commitStation((draft) => {
        draft.tanks = draft.tanks.map((t) =>
          keys.has(`tank::${t.id}`) ? { ...t, locked: targetLocked } : t
        );
        draft.islands = draft.islands.map((i) =>
          keys.has(`island::${i.id}`) ? { ...i, locked: targetLocked } : i
        );
        draft.pumps = draft.pumps.map((p) =>
          keys.has(`pump::${p.id}`) ? { ...p, locked: targetLocked } : p
        );
        draft.references = draft.references.map((r) =>
          keys.has(`reference::${r.id}`) ? { ...r, locked: targetLocked } : r
        );
        return draft;
      }, true);

      get().addToast(
        'info',
        targetLocked
          ? `${selectedItems.length} elemento(s) travado(s).`
          : `${selectedItems.length} elemento(s) destravado(s).`
      );
    },

    rotateSelected: (deltaDeg = 90) => {
      const { selectedItems, station } = get();
      if (selectedItems.length === 0) return;

      const unlocked = selectedItems.filter(
        (item) => !isEntityLocked(station, item)
      );
      if (unlocked.length === 0) {
        get().addToast('warning', 'Elemento travado. Destrave para rotacionar.');
        return;
      }

      const keys = new Set(unlocked.map((i) => `${i.type}::${i.id}`));
      commitStation((draft) => {
        draft.tanks = draft.tanks.map((t) =>
          keys.has(`tank::${t.id}`)
            ? { ...t, rotation: nextRotation90(t.rotation) }
            : t
        );
        draft.islands = draft.islands.map((i) =>
          keys.has(`island::${i.id}`)
            ? { ...i, rotation: nextRotation90(i.rotation) }
            : i
        );
        draft.pumps = draft.pumps.map((p) =>
          keys.has(`pump::${p.id}`)
            ? { ...p, rotation: nextRotation90(p.rotation) }
            : p
        );
        draft.references = draft.references.map((r) =>
          keys.has(`reference::${r.id}`)
            ? { ...r, rotation: (r.rotation + deltaDeg + 360) % 360 }
            : r
        );
        return draft;
      }, true);
    },

    duplicateSelected: () => {
      const { selected, station } = get();
      if (!selected) return;
      let nextSelected: SelectedEntity | null = null;

      commitStation((draft) => {
        if (selected.type === 'tank') {
          const src = draft.tanks.find((t) => t.id === selected.id);
          if (!src) return draft;
          const nextNumbers = getNextTankNumbers(
            draft.tanks,
            src.compartments.length
          );
          const clone: Tank = {
            ...src,
            locked: false,
            id: makeId('tank'),
            numero: nextNumbers.join(' / '),
            x: src.x + 40,
            y: src.y + 40,
            compartments: src.compartments.map((c, idx) => ({
              ...c,
              id: makeId('comp'),
              label: nextNumbers[idx] ?? c.label,
            })),
          };
          draft.tanks.push(clone);
          nextSelected = { type: 'tank', id: clone.id };
        } else if (selected.type === 'island') {
          const src = draft.islands.find((i) => i.id === selected.id);
          if (!src) return draft;
          const clone: Island = {
            ...src,
            locked: false,
            id: makeId('island'),
            label: getNextNumber(
              draft.islands.map((i) => i.label),
              'Ilha '
            ),
            x: src.x + 40,
            y: src.y + 40,
          };
          draft.islands.push(clone);
          nextSelected = { type: 'island', id: clone.id };
        } else if (selected.type === 'pump') {
          const src = draft.pumps.find((p) => p.id === selected.id);
          if (!src) return draft;
          let offset = 0;
          const clone: Pump = {
            ...src,
            locked: false,
            id: makeId('pump'),
            numero: getNextNumber(
              draft.pumps.map((p) => p.numero),
              'Bomba '
            ),
            x: src.x + 40,
            y: src.y + 40,
            nozzles: src.nozzles.map((n) => ({
              ...n,
              id: makeId('noz'),
              numeroFisico: getNextPhysicalNozzleNumber(station.pumps, offset++),
              enderecoLogico: '',
            })),
          };
          draft.pumps.push(clone);
          nextSelected = { type: 'pump', id: clone.id };
        } else if (selected.type === 'reference') {
          const src = draft.references.find((r) => r.id === selected.id);
          if (!src) return draft;
          const clone: ReferenceElement = {
            ...src,
            locked: false,
            id: makeId('ref'),
            x: src.x + 40,
            y: src.y + 40,
          };
          draft.references.push(clone);
          nextSelected = { type: 'reference', id: clone.id };
        }
        return draft;
      }, true);

      if (nextSelected) {
        set({ selected: nextSelected, selectedItems: [nextSelected] });
      }
    },

    deleteSelected: () => {
      const { selectedItems, station } = get();
      if (selectedItems.length === 0) return;

      const unlocked = selectedItems.filter(
        (item) => !isEntityLocked(station, item)
      );
      if (unlocked.length === 0) {
        get().addToast('warning', 'Elemento(s) travado(s). Destrave antes de excluir.');
        return;
      }

      const keys = new Set(unlocked.map((i) => `${i.type}::${i.id}`));
      const deletedTankIds = new Set(
        unlocked.filter((i) => i.type === 'tank').map((i) => i.id)
      );

      commitStation((draft) => {
        draft.tanks = draft.tanks.filter((t) => !keys.has(`tank::${t.id}`));
        draft.islands = draft.islands.filter((i) => !keys.has(`island::${i.id}`));
        draft.pumps = draft.pumps
          .filter((p) => !keys.has(`pump::${p.id}`))
          .map((p) => ({
            ...p,
            nozzles: p.nozzles.map((n) =>
              n.tanqueId && deletedTankIds.has(n.tanqueId)
                ? { ...n, tanqueId: null, compartimentoId: null }
                : n
            ),
          }));
        draft.references = draft.references.filter(
          (r) => !keys.has(`reference::${r.id}`)
        );
        return draft;
      }, true);

      const remainingLocked = selectedItems.filter((item) =>
        isEntityLocked(station, item)
      );
      if (remainingLocked.length > 0) {
        get().addToast(
          'warning',
          `${remainingLocked.length} elemento(s) travado(s) não foram excluídos.`
        );
      }

      set({
        selected: remainingLocked[remainingLocked.length - 1] ?? null,
        selectedItems: remainingLocked,
      });
    },

    updateTank: (tankId, patch) => {
      commitStation((draft) => {
        draft.tanks = draft.tanks.map((t) => {
          if (t.id !== tankId) return t;
          const updated = { ...t, ...patch };
          if (
            patch.numero !== undefined &&
            updated.compartments.length === 1
          ) {
            updated.compartments = [
              { ...updated.compartments[0], label: patch.numero },
            ];
          }
          return updated;
        });
        return draft;
      }, true);
    },

    setTankCompartmentCount: (tankId, count) => {
      commitStation((draft) => {
        const tank = draft.tanks.find((t) => t.id === tankId);
        if (!tank) return draft;
        const fuelDefaults = draft.fuels;
        const wasSingle = tank.compartments.length === 1;
        const neededNew = Math.max(0, count - tank.compartments.length);
        const newNumbers =
          neededNew > 0 ? getNextTankNumbers(draft.tanks, neededNew) : [];
        let newIdx = 0;

        const nextCompartments: TankCompartment[] = [];
        for (let i = 0; i < count; i++) {
          if (tank.compartments[i]) {
            const existing = tank.compartments[i];
            nextCompartments.push({
              ...existing,
              label:
                i === 0 && wasSingle
                  ? tank.numero || existing.label
                  : existing.label,
            });
          } else {
            nextCompartments.push({
              id: makeId('comp'),
              label: newNumbers[newIdx++] ?? `T0${i + 1}`,
              combustivelId: fuelDefaults[i % fuelDefaults.length]?.id ?? 'fuel-gc',
              capacidadeLitros: count === 3 ? 10000 : 15000,
            });
          }
        }
        const validIds = new Set(nextCompartments.map((c) => c.id));
        tank.compartments = nextCompartments;
        tank.numero =
          nextCompartments.length > 1
            ? nextCompartments.map((c) => c.label).join(' / ')
            : nextCompartments[0]?.label ?? tank.numero;
        tank.width =
          count === 3 ? Math.max(tank.width, 270) : Math.max(220, tank.width);

        draft.pumps = draft.pumps.map((p) => ({
          ...p,
          nozzles: p.nozzles.map((n) =>
            n.tanqueId === tankId &&
            n.compartimentoId &&
            !validIds.has(n.compartimentoId)
              ? { ...n, compartimentoId: nextCompartments[0]?.id ?? null }
              : n
          ),
        }));

        return draft;
      }, true);
    },

    updateTankCompartment: (tankId, compartmentId, patch) => {
      commitStation((draft) => {
        draft.tanks = draft.tanks.map((t) => {
          if (t.id !== tankId) return t;
          const nextComps = t.compartments.map((c) =>
            c.id === compartmentId ? { ...c, ...patch } : c
          );
          const nextNumero =
            patch.label !== undefined
              ? nextComps.length > 1
                ? nextComps.map((c) => c.label).join(' / ')
                : nextComps[0]?.label ?? t.numero
              : t.numero;
          return {
            ...t,
            numero: nextNumero,
            compartments: nextComps,
          };
        });
        return draft;
      }, true);
    },

    updateIsland: (islandId, patch) => {
      commitStation((draft) => {
        draft.islands = draft.islands.map((i) =>
          i.id === islandId ? { ...i, ...patch } : i
        );
        return draft;
      }, true);
    },

    updateReference: (refId, patch) => {
      commitStation((draft) => {
        draft.references = draft.references.map((r) => {
          if (r.id !== refId) return r;
          const nextMetadata = patch.metadata
            ? { ...(r.metadata ?? {}), ...patch.metadata }
            : r.metadata;
          return {
            ...r,
            ...patch,
            ...(nextMetadata !== undefined ? { metadata: nextMetadata } : {}),
          };
        });
        return draft;
      }, true);
    },

    updatePump: (pumpId, patch) => {
      commitStation((draft) => {
        draft.pumps = draft.pumps.map((p) =>
          p.id === pumpId ? { ...p, ...patch } : p
        );
        return draft;
      }, true);
    },

    updatePumpPreset: (pumpId, preset) => {
      commitStation((draft) => {
        const pump = draft.pumps.find((p) => p.id === pumpId);
        if (!pump) return draft;
        pump.preset = preset;
        pump.nozzles = buildNozzlesForPreset(preset, draft.pumps, pump.nozzles);
        return draft;
      }, true);
    },

    updateNozzle: (pumpId, nozzleId, patch) => {
      commitStation((draft) => {
        draft.pumps = draft.pumps.map((p) =>
          p.id === pumpId
            ? {
                ...p,
                nozzles: p.nozzles.map((n) =>
                  n.id === nozzleId ? { ...n, ...patch } : n
                ),
              }
            : p
        );
        return draft;
      }, true);
    },

    addNozzleToSide: (pumpId, lado) => {
      commitStation((draft) => {
        const pump = draft.pumps.find((p) => p.id === pumpId);
        if (!pump) return draft;
        const sideNozzles = pump.nozzles.filter((n) => n.lado === lado);
        if (sideNozzles.length >= 4) return draft;
        pump.nozzles.push({
          id: makeId('noz'),
          lado,
          posicao: sideNozzles.length,
          numeroFisico: getNextPhysicalNozzleNumber(draft.pumps),
          enderecoLogico: '',
          tanqueId: null,
          compartimentoId: null,
        });
        return draft;
      }, true);
    },

    removeNozzle: (pumpId, nozzleId) => {
      commitStation((draft) => {
        const pump = draft.pumps.find((p) => p.id === pumpId);
        if (!pump || pump.nozzles.length <= 1) return draft;
        pump.nozzles = pump.nozzles.filter((n) => n.id !== nozzleId);
        let posA = 0;
        let posB = 0;
        pump.nozzles = pump.nozzles.map((n) => ({
          ...n,
          posicao: n.lado === 'A' ? posA++ : posB++,
        }));
        return draft;
      }, true);
    },

    updateFuel: (fuelId, patch) => {
      commitStation((draft) => {
        draft.fuels = draft.fuels.map((f) =>
          f.id === fuelId ? { ...f, ...patch } : f
        );
        return draft;
      }, true);
    },

    addFuel: (fuel) => {
      commitStation((draft) => {
        draft.fuels.push({
          id: makeId('fuel'),
          code: fuel.code.trim().toUpperCase() || 'COMB',
          name: fuel.name.trim() || 'Novo Combustível',
          color: fuel.color || '#64748B',
        });
        return draft;
      }, true);
    },

    deleteFuel: (fuelId) => {
      const { station } = get();
      if (station.fuels.length <= 1) return;
      const inUse = station.tanks.some((t) =>
        t.compartments.some((c) => c.combustivelId === fuelId)
      );
      if (inUse) {
        get().addToast(
          'warning',
          'Este combustível está vinculado a um tanque e não pode ser removido.'
        );
        return;
      }
      commitStation((draft) => {
        draft.fuels = draft.fuels.filter((f) => f.id !== fuelId);
        return draft;
      }, true);
    },

    resetDefaultFuels: () => {
      commitStation((draft) => {
        const defaults = cloneDefaultFuels();
        const existingMap = new Map(draft.fuels.map((f) => [f.id, f]));
        for (const def of defaults) {
          existingMap.set(def.id, def);
        }
        draft.fuels = Array.from(existingMap.values());
        return draft;
      }, true);
      get().addToast('success', 'Cores e siglas padrão restauradas.');
    },

    addToast: (type, message) => {
      const id = makeId('toast');
      set((state) => ({ toasts: [...state.toasts, { id, type, message }] }));
      setTimeout(() => {
        get().dismissToast(id);
      }, 3600);
    },

    dismissToast: (id) =>
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id),
      })),
  };
});
