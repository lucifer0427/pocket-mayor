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
  'solar_plant',
  'water_tower',
  'park',
  'clinic',
  'school',
  'safety_station',
  'ferris_wheel',
]);

function getTilePowerUsage(tile: TileData): number {
  if (tile.zone === 'residential' || tile.zone === 'commercial' || tile.zone === 'industrial') {
    return tile.level === 0 ? 1 : tile.level * 3;
  }
  if (
    tile.zone === 'water_tower' ||
    tile.zone === 'clinic' ||
    tile.zone === 'school' ||
    tile.zone === 'safety_station'
  ) {
    return 4;
  }
  if (tile.zone === 'ferris_wheel') return 6;
  return 0;
}

function getTileWaterUsage(tile: TileData): number {
  if (tile.zone === 'residential' || tile.zone === 'commercial' || tile.zone === 'industrial') {
    return tile.level === 0 ? 1 : tile.level * 3;
  }
  if (
    tile.zone === 'park' ||
    tile.zone === 'clinic' ||
    tile.zone === 'school' ||
    tile.zone === 'safety_station' ||
    tile.zone === 'ferris_wheel'
  ) {
    return 2;
  }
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
    tile.serviceScore = 0;
    tile.hasClinic = false;
    tile.hasSchool = false;
    tile.hasSafety = false;
    tile.hasFerris = false;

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
    } else if (tile.zone === 'solar_plant') {
      powerSupply += 100;
      const idx = grid.index(tile.x, tile.z);
      powerVisited.add(idx);
      powerQueue.push(tile);
      tile.powered = true;
    }

    if (tile.zone === 'water_tower') {
      waterSupply += tile.waterfront ? 160 : 120;
      const idx = grid.index(tile.x, tile.z);
      waterVisited.add(idx);
      waterQueue.push(tile);
      tile.watered = true;
    }
  }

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

  for (const tile of grid.tiles) {
    const idx = grid.index(tile.x, tile.z);
    if (!powerVisited.has(idx)) {
      powerDemand += getTilePowerUsage(tile);
    }
  }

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

  for (const src of grid.tiles) {
    if (src.zone === 'industrial' && src.level > 0) {
      const radius = 4;
      const strength = 20 * src.level;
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
        t.desirability = Math.min(100, t.desirability + Math.round(26 * falloff));
        t.pollution = Math.max(0, t.pollution - Math.round(16 * falloff));
      });
    } else if (src.zone === 'ferris_wheel' && src.powered) {
      const radius = 8;
      applyRadialEffect(grid, src.x, src.z, radius, (t, dist) => {
        const falloff = Math.max(0, 1 - dist / (radius + 1));
        t.hasFerris = true;
        t.desirability = Math.min(100, t.desirability + Math.round(32 * falloff));
      });
    } else if (src.zone === 'clinic' && src.powered && src.watered) {
      applyRadialEffect(grid, src.x, src.z, 6, (t) => {
        t.hasClinic = true;
      });
    } else if (src.zone === 'school' && src.powered && src.watered) {
      applyRadialEffect(grid, src.x, src.z, 6, (t) => {
        t.hasSchool = true;
      });
    } else if (src.zone === 'safety_station' && src.powered && src.watered) {
      applyRadialEffect(grid, src.x, src.z, 7, (t) => {
        t.hasSafety = true;
      });
    }
  }

  for (const tile of grid.tiles) {
    if (tile.terrain === 'forest') tile.desirability = Math.min(100, tile.desirability + 8);
    if (tile.waterfront) tile.desirability = Math.min(100, tile.desirability + 15);
    if (tile.roadAccess) tile.desirability = Math.min(100, tile.desirability + 8);
    if (tile.powered) tile.desirability = Math.min(100, tile.desirability + 5);
    if (tile.watered) tile.desirability = Math.min(100, tile.desirability + 5);

    let svc = 0;
    if (tile.hasClinic) svc += 34;
    if (tile.hasSchool) svc += 33;
    if (tile.hasSafety) svc += 33;
    tile.serviceScore = svc;

    tile.desirability = Math.min(100, tile.desirability + Math.round(svc * 0.22));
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
