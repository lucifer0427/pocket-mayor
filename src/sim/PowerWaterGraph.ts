import { CityGrid } from './CityGrid';
import type { TileData } from './types';

export interface NetworkSummary {
  powerSupply: number;
  powerDemand: number;
  waterSupply: number;
  waterDemand: number;
}

const CONDUCTIVE_ZONES = new Set([
  'road',
  'residential',
  'commercial',
  'industrial',
  'power_plant',
  'water_tower',
  'park',
]);

function getTilePowerUsage(tile: TileData): number {
  if (tile.zone === 'residential' || tile.zone === 'commercial' || tile.zone === 'industrial') {
    return tile.level === 0 ? 1 : tile.level * 3;
  }
  if (tile.zone === 'water_tower') return 4;
  return 0;
}

function getTileWaterUsage(tile: TileData): number {
  if (tile.zone === 'residential' || tile.zone === 'commercial' || tile.zone === 'industrial') {
    return tile.level === 0 ? 1 : tile.level * 3;
  }
  if (tile.zone === 'park') return 2;
  return 0;
}

export function recomputeNetworks(grid: CityGrid): NetworkSummary {
  let powerSupply = 0;
  let powerDemand = 0;
  let waterSupply = 0;
  let waterDemand = 0;

  const powerQueue: TileData[] = [];
  const waterQueue: TileData[] = [];
  const powerVisited = new Set<number>();
  const waterVisited = new Set<number>();

  for (const tile of grid.tiles) {
    tile.powered = false;
    tile.watered = false;
    tile.roadAccess = tile.zone === 'road';
    tile.pollution = 0;
    tile.desirability = 50;

    if (!tile.roadAccess && tile.zone !== 'none') {
      const neighbors = grid.getNeighbors(tile.x, tile.z);
      if (neighbors.some((n) => n.zone === 'road')) {
        tile.roadAccess = true;
      }
    }

    if (tile.zone === 'power_plant') {
      powerSupply += 120;
      const idx = grid.index(tile.x, tile.z);
      powerVisited.add(idx);
      powerQueue.push(tile);
      tile.powered = true;
    }

    if (tile.zone === 'water_tower') {
      waterSupply += 120;
      const idx = grid.index(tile.x, tile.z);
      waterVisited.add(idx);
      waterQueue.push(tile);
      tile.watered = true;
    }
  }

  // BFS for Power
  let pHead = 0;
  let remainingPower = powerSupply;
  while (pHead < powerQueue.length) {
    const curr = powerQueue[pHead++];
    for (const next of grid.getNeighbors(curr.x, curr.z)) {
      const idx = grid.index(next.x, next.z);
      if (powerVisited.has(idx)) continue;
      if (!CONDUCTIVE_ZONES.has(next.zone)) continue;
      powerVisited.add(idx);

      const usage = getTilePowerUsage(next);
      powerDemand += usage;
      if (usage === 0 || remainingPower >= usage) {
        remainingPower -= usage;
        next.powered = true;
      }
      powerQueue.push(next);
    }
  }

  // Add demand of unconnected tiles to total demand
  for (const tile of grid.tiles) {
    const idx = grid.index(tile.x, tile.z);
    if (!powerVisited.has(idx)) {
      powerDemand += getTilePowerUsage(tile);
    }
  }

  // BFS for Water
  let wHead = 0;
  let remainingWater = waterSupply;
  while (wHead < waterQueue.length) {
    const curr = waterQueue[wHead++];
    for (const next of grid.getNeighbors(curr.x, curr.z)) {
      const idx = grid.index(next.x, next.z);
      if (waterVisited.has(idx)) continue;
      if (!CONDUCTIVE_ZONES.has(next.zone)) continue;
      waterVisited.add(idx);

      const usage = getTileWaterUsage(next);
      waterDemand += usage;
      if (usage === 0 || remainingWater >= usage) {
        remainingWater -= usage;
        next.watered = true;
      }
      waterQueue.push(next);
    }
  }

  for (const tile of grid.tiles) {
    const idx = grid.index(tile.x, tile.z);
    if (!waterVisited.has(idx)) {
      waterDemand += getTileWaterUsage(tile);
    }
  }

  // Pollution & Park Desirability
  for (const src of grid.tiles) {
    if (src.zone === 'industrial' && src.level > 0) {
      const radius = 4;
      const strength = 18 * src.level;
      applyRadialEffect(grid, src.x, src.z, radius, (t, dist) => {
        const falloff = Math.max(0, 1 - dist / (radius + 1));
        t.pollution = Math.min(100, t.pollution + Math.round(strength * falloff));
      });
    } else if (src.zone === 'power_plant') {
      const radius = 3;
      applyRadialEffect(grid, src.x, src.z, radius, (t, dist) => {
        const falloff = Math.max(0, 1 - dist / (radius + 1));
        t.pollution = Math.min(100, t.pollution + Math.round(28 * falloff));
      });
    } else if (src.zone === 'park') {
      const radius = 4;
      applyRadialEffect(grid, src.x, src.z, radius, (t, dist) => {
        const falloff = Math.max(0, 1 - dist / (radius + 1));
        t.desirability = Math.min(100, t.desirability + Math.round(28 * falloff));
        t.pollution = Math.max(0, t.pollution - Math.round(12 * falloff));
      });
    }
  }

  for (const tile of grid.tiles) {
    if (tile.roadAccess) tile.desirability = Math.min(100, tile.desirability + 10);
    if (tile.powered) tile.desirability = Math.min(100, tile.desirability + 5);
    if (tile.watered) tile.desirability = Math.min(100, tile.desirability + 5);
    tile.desirability = Math.max(0, Math.min(100, tile.desirability - Math.round(tile.pollution * 0.7)));
  }

  return {
    powerSupply,
    powerDemand,
    waterSupply,
    waterDemand,
  };
}

function applyRadialEffect(
  grid: CityGrid,
  cx: number,
  cz: number,
  radius: number,
  fn: (tile: TileData, dist: number) => void,
): void {
  const minX = Math.max(0, cx - radius);
  const maxX = Math.min(grid.size - 1, cx + radius);
  const minZ = Math.max(0, cz - radius);
  const maxZ = Math.min(grid.size - 1, cz + radius);

  for (let z = minZ; z <= maxZ; z++) {
    for (let x = minX; x <= maxX; x++) {
      const dist = Math.hypot(x - cx, z - cz);
      if (dist <= radius) {
        const tile = grid.getTile(x, z);
        if (tile) fn(tile, dist);
      }
    }
  }
}
