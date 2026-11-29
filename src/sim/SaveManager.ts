import { Simulation } from './Simulation';
import type { CityStats, StickerId, TerrainType, ZoneType } from './types';

const STORAGE_KEY = 'pocket-mayor-save-v3';

export interface SavePayload {
  version: 3;
  size: number;
  stats: CityStats;
  completedQuests: string[];
  unlockedStickers: StickerId[];
  tiles: Array<[TerrainType, ZoneType, number, number]>;
}

export function serializeSimulation(sim: Simulation): SavePayload {
  return {
    version: 3,
    size: sim.grid.size,
    stats: { ...sim.stats },
    completedQuests: Array.from(sim.completedQuests),
    unlockedStickers: Array.from(sim.unlockedStickers),
    tiles: sim.grid.tiles.map((t) => [t.terrain, t.zone, t.level, t.variant]),
  };
}

export function deserializeSimulation(sim: Simulation, payload: SavePayload): boolean {
  if (!payload || payload.version !== 3 || payload.size !== sim.grid.size) {
    return false;
  }
  if (!Array.isArray(payload.tiles) || payload.tiles.length !== sim.grid.tiles.length) {
    return false;
  }

  for (let i = 0; i < payload.tiles.length; i++) {
    const [terrain, zone, level, variant] = payload.tiles[i];
    const tile = sim.grid.tiles[i];
    tile.terrain = terrain;
    tile.zone = zone;
    tile.level = level;
    tile.variant = variant;
  }
  sim.grid.recomputeWaterfront();
  sim.stats = { ...Simulation.createInitialStats(), ...payload.stats };

  sim.completedQuests.clear();
  for (const q of payload.completedQuests ?? []) sim.completedQuests.add(q);

  sim.unlockedStickers.clear();
  for (const s of payload.unlockedStickers ?? []) sim.unlockedStickers.add(s);

  sim.recalculate();
  sim.syncMilestonesFromPopulation();
  sim.onChange?.();
  return true;
}

export function saveToLocalStorage(sim: Simulation): void {
  try {
    const data = JSON.stringify(serializeSimulation(sim));
    localStorage.setItem(STORAGE_KEY, data);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadFromLocalStorage(sim: Simulation): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as SavePayload;
    return deserializeSimulation(sim, parsed);
  } catch {
    return false;
  }
}

export function clearLocalStorageSave(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
