import { Simulation } from './Simulation';
import type { CityStats, ZoneType } from './types';

const STORAGE_KEY = 'pocket-mayor-save-v1';

export interface SavePayload {
  version: 1;
  size: number;
  stats: CityStats;
  tiles: Array<[ZoneType, number, number]>; // [zone, level, variant]
}

export function serializeSimulation(sim: Simulation): SavePayload {
  return {
    version: 1,
    size: sim.grid.size,
    stats: { ...sim.stats },
    tiles: sim.grid.tiles.map((t) => [t.zone, t.level, t.variant]),
  };
}

export function deserializeSimulation(sim: Simulation, payload: SavePayload): boolean {
  if (!payload || payload.version !== 1 || payload.size !== sim.grid.size) {
    return false;
  }
  if (!Array.isArray(payload.tiles) || payload.tiles.length !== sim.grid.tiles.length) {
    return false;
  }

  for (let i = 0; i < payload.tiles.length; i++) {
    const [zone, level, variant] = payload.tiles[i];
    const tile = sim.grid.tiles[i];
    tile.zone = zone;
    tile.level = level;
    tile.variant = variant;
  }
  sim.stats = { ...Simulation.createInitialStats(), ...payload.stats };
  sim.recalculate();
  sim.onChange?.();
  return true;
}

export function saveToLocalStorage(sim: Simulation): void {
  try {
    const data = JSON.stringify(serializeSimulation(sim));
    localStorage.setItem(STORAGE_KEY, data);
  } catch {
    // Ignore storage quota errors in restricted environments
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
