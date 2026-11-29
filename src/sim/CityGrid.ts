import { GRID_SIZE, TILE_SIZE, type TileData, type ZoneType } from './types';

export class CityGrid {
  readonly size: number;
  readonly tiles: TileData[];

  constructor(size = GRID_SIZE) {
    this.size = size;
    this.tiles = [];
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        this.tiles.push({
          x,
          z,
          zone: 'none',
          level: 0,
          powered: false,
          watered: false,
          roadAccess: false,
          pollution: 0,
          desirability: 50,
          population: 0,
          variant: (x * 7 + z * 13) % 4,
        });
      }
    }
  }

  inBounds(x: number, z: number): boolean {
    return x >= 0 && x < this.size && z >= 0 && z < this.size;
  }

  index(x: number, z: number): number {
    return z * this.size + x;
  }

  getTile(x: number, z: number): TileData | null {
    if (!this.inBounds(x, z)) return null;
    return this.tiles[this.index(x, z)];
  }

  getNeighbors(x: number, z: number): TileData[] {
    const result: TileData[] = [];
    const dirs = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ];
    for (const [dx, dz] of dirs) {
      const tile = this.getTile(x + dx, z + dz);
      if (tile) result.push(tile);
    }
    return result;
  }

  getRoadMask(x: number, z: number): number {
    // Bitmask: 1=North(z-1), 2=East(x+1), 4=South(z+1), 8=West(x-1)
    let mask = 0;
    if (this.getTile(x, z - 1)?.zone === 'road') mask |= 1;
    if (this.getTile(x + 1, z)?.zone === 'road') mask |= 2;
    if (this.getTile(x, z + 1)?.zone === 'road') mask |= 4;
    if (this.getTile(x - 1, z)?.zone === 'road') mask |= 8;
    return mask;
  }

  setZone(x: number, z: number, zone: ZoneType): boolean {
    const tile = this.getTile(x, z);
    if (!tile) return false;
    if (tile.zone === zone) return false;

    tile.zone = zone;
    if (zone === 'none') {
      tile.level = 0;
      tile.population = 0;
    } else if (
      zone === 'road' ||
      zone === 'power_plant' ||
      zone === 'water_tower' ||
      zone === 'park'
    ) {
      tile.level = 1;
      tile.population = 0;
    } else {
      // R / C / I start as zoned empty lot (level 0)
      tile.level = 0;
      tile.population = 0;
    }
    return true;
  }

  static gridToWorld(x: number, z: number, size = GRID_SIZE): { wx: number; wz: number } {
    const half = (size * TILE_SIZE) / 2;
    return {
      wx: x * TILE_SIZE - half + TILE_SIZE / 2,
      wz: z * TILE_SIZE - half + TILE_SIZE / 2,
    };
  }

  static worldToGrid(wx: number, wz: number, size = GRID_SIZE): { x: number; z: number } {
    const half = (size * TILE_SIZE) / 2;
    return {
      x: Math.floor((wx + half) / TILE_SIZE),
      z: Math.floor((wz + half) / TILE_SIZE),
    };
  }
}
