import { generateTerrainMap } from './TerrainGenerator';
import { GRID_SIZE, TILE_SIZE, type TerrainType, type TileData, type ZoneType } from './types';

export class CityGrid {
  readonly size: number;
  readonly tiles: TileData[];

  constructor(size = GRID_SIZE, seed = 42) {
    this.size = size;
    this.tiles = [];
    const terrainMap = generateTerrainMap(size, seed);

    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        const terrain = terrainMap[z * size + x];
        this.tiles.push({
          x,
          z,
          terrain,
          zone: 'none',
          level: 0,
          powered: false,
          watered: false,
          roadAccess: false,
          pollution: 0,
          desirability: 50,
          serviceScore: 0,
          hasClinic: false,
          hasSchool: false,
          hasSafety: false,
          hasFerris: false,
          waterfront: false,
          population: 0,
          variant: (x * 7 + z * 13) % 4,
        });
      }
    }

    this.recomputeWaterfront();
  }

  regenerateTerrain(seed: number): void {
    const terrainMap = generateTerrainMap(this.size, seed);
    for (let i = 0; i < this.tiles.length; i++) {
      this.tiles[i].terrain = terrainMap[i];
      this.tiles[i].zone = 'none';
      this.tiles[i].level = 0;
      this.tiles[i].population = 0;
    }
    this.recomputeWaterfront();
  }

  recomputeWaterfront(): void {
    for (const tile of this.tiles) {
      if (tile.terrain === 'water') {
        tile.waterfront = false;
        continue;
      }
      let nearWater = false;
      for (let dz = -2; dz <= 2 && !nearWater; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const n = this.getTile(tile.x + dx, tile.z + dz);
          if (n && n.terrain === 'water') {
            nearWater = true;
            break;
          }
        }
      }
      tile.waterfront = nearWater;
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
    let mask = 0;
    if (this.getTile(x, z - 1)?.zone === 'road') mask |= 1;
    if (this.getTile(x + 1, z)?.zone === 'road') mask |= 2;
    if (this.getTile(x, z + 1)?.zone === 'road') mask |= 4;
    if (this.getTile(x - 1, z)?.zone === 'road') mask |= 8;
    return mask;
  }

  setTerrain(x: number, z: number, terrain: TerrainType): void {
    const tile = this.getTile(x, z);
    if (tile) tile.terrain = terrain;
  }

  setZone(x: number, z: number, zone: ZoneType): boolean {
    const tile = this.getTile(x, z);
    if (!tile) return false;
    if (tile.zone === zone) return false;

    if (zone !== 'none' && tile.terrain === 'forest') {
      tile.terrain = 'grass';
    }

    tile.zone = zone;
    if (zone === 'none') {
      tile.level = 0;
      tile.population = 0;
    } else if (
      zone === 'road' ||
      zone === 'power_plant' ||
      zone === 'solar_plant' ||
      zone === 'water_tower' ||
      zone === 'park' ||
      zone === 'clinic' ||
      zone === 'school' ||
      zone === 'safety_station' ||
      zone === 'ferris_wheel'
    ) {
      tile.level = 1;
      tile.population = 0;
    } else {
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
