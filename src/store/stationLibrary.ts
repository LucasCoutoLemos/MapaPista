import type { StationProject, Tank } from '../types/station';
import { cloneDefaultFuels } from '../data/defaultFuels';
import { createSampleStation } from '../data/sampleStation';

const LIBRARY_STORAGE_KEY = 'mapapista_library_v1';
const LEGACY_STATION_KEY = 'mapapista_station_v1';

interface StoredLibrary {
  activeStationId: string;
  stations: StationProject[];
}

function migrateLegacyTankCompartmentLabels(tanks: Tank[]): Tank[] {
  const hasLegacyMulti = tanks.some(
    (t) =>
      t.compartments.length > 1 &&
      t.compartments.some((c) => /^C\d+$/i.test(c.label.trim()))
  );
  if (!hasLegacyMulti) return tanks;

  let seq = 1;
  return tanks.map((tank) => {
    const nextCompartments = tank.compartments.map((comp) => ({
      ...comp,
      label: `T${String(seq++).padStart(2, '0')}`,
    }));
    const nextNumero =
      nextCompartments.length > 1
        ? nextCompartments.map((c) => c.label).join(' / ')
        : nextCompartments[0]?.label ?? tank.numero;
    return {
      ...tank,
      numero: nextNumero,
      compartments: nextCompartments,
    };
  });
}

function normalizeProject(raw: Partial<StationProject>, fallbackId: string): StationProject {
  const rawTanks = Array.isArray(raw.tanks) ? raw.tanks : [];
  return {
    schemaVersion: 1,
    id: raw.id || fallbackId,
    nome: raw.nome || 'Posto sem nome',
    endereco: raw.endereco || '',
    observacoes: raw.observacoes || '',
    updatedAt: raw.updatedAt || new Date().toISOString(),
    fuels:
      Array.isArray(raw.fuels) && raw.fuels.length > 0
        ? raw.fuels
        : cloneDefaultFuels(),
    tanks: migrateLegacyTankCompartmentLabels(rawTanks),
    islands: Array.isArray(raw.islands) ? raw.islands : [],
    pumps: Array.isArray(raw.pumps) ? raw.pumps : [],
    references: Array.isArray(raw.references) ? raw.references : [],
  };
}

export function loadLibraryState(): StoredLibrary {
  try {
    const rawLib = localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (rawLib) {
      const parsed = JSON.parse(rawLib) as Partial<StoredLibrary>;
      if (parsed && Array.isArray(parsed.stations) && parsed.stations.length > 0) {
        const stations = parsed.stations.map((s, idx) =>
          normalizeProject(s, `station-lib-${idx + 1}`)
        );
        const activeExists = stations.some((s) => s.id === parsed.activeStationId);
        return {
          activeStationId: activeExists
            ? (parsed.activeStationId as string)
            : stations[0].id,
          stations,
        };
      }
    }

    // Migrate legacy single-station key if present
    const rawLegacy = localStorage.getItem(LEGACY_STATION_KEY);
    if (rawLegacy) {
      const legacyParsed = JSON.parse(rawLegacy) as Partial<StationProject>;
      if (
        legacyParsed &&
        Array.isArray(legacyParsed.tanks) &&
        Array.isArray(legacyParsed.pumps)
      ) {
        const migrated = normalizeProject(legacyParsed, `station-${Date.now()}`);
        const initial: StoredLibrary = {
          activeStationId: migrated.id,
          stations: [migrated],
        };
        persistLibraryState(initial);
        return initial;
      }
    }
  } catch {
    // Fallback cleanly
  }

  const sample = createSampleStation();
  const fallback: StoredLibrary = {
    activeStationId: sample.id,
    stations: [sample],
  };
  persistLibraryState(fallback);
  return fallback;
}

export function persistLibraryState(state: StoredLibrary): void {
  try {
    localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveActiveStationInLibrary(
  station: StationProject,
  currentStations: StationProject[]
): StationProject[] {
  const stamped: StationProject = {
    ...station,
    updatedAt: new Date().toISOString(),
  };
  const exists = currentStations.some((s) => s.id === stamped.id);
  const nextStations = exists
    ? currentStations.map((s) => (s.id === stamped.id ? stamped : s))
    : [stamped, ...currentStations];

  persistLibraryState({
    activeStationId: stamped.id,
    stations: nextStations,
  });

  return nextStations;
}

export function buildLibraryMeta(stations: StationProject[]) {
  return stations.map((s) => ({
    id: s.id,
    nome: s.nome,
    endereco: s.endereco,
    updatedAt: s.updatedAt,
    tankCount: s.tanks.length,
    pumpCount: s.pumps.length,
    nozzleCount: s.pumps.reduce((acc, p) => acc + p.nozzles.length, 0),
  }));
}

export function exportLibraryBackupJson(stations: StationProject[]): void {
  const payload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    stations,
  };
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mapapista-biblioteca-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseLibraryBackupJson(rawText: string): StationProject[] {
  const parsed = JSON.parse(rawText) as {
    stations?: Partial<StationProject>[];
  } & Partial<StationProject>;

  if (parsed && Array.isArray(parsed.stations)) {
    return parsed.stations.map((s, idx) =>
      normalizeProject(s, `station-imp-${Date.now()}-${idx}`)
    );
  }
  if (
    parsed &&
    Array.isArray(parsed.tanks) &&
    Array.isArray(parsed.pumps) &&
    Array.isArray(parsed.islands)
  ) {
    return [normalizeProject(parsed, `station-imp-${Date.now()}`)];
  }
  throw new Error('Arquivo JSON inválido para importação na biblioteca.');
}
