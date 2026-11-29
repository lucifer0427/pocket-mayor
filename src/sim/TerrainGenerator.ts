import type { TerrainType } from './types';

function hash2D(x: number, z: number, seed: number): number {
  let h = (x * 374761393 + z * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, z: number, seed: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);

  const n00 = hash2D(xi, zi, seed);
  const n10 = hash2D(xi + 1, zi, seed);
  const n01 = hash2D(xi, zi + 1, seed);
  const n11 = hash2D(xi + 1, zi + 1, seed);

  const nx0 = n00 * (1 - u) + n10 * u;
  const nx1 = n01 * (1 - u) + n11 * u;
  return nx0 * (1 - v) + nx1 * v;
}

export function generateTerrainMap(size: number, seed: number): TerrainType[] {
  const map: TerrainType[] = new Array(size * size).fill('grass');

  // Winding river running roughly from top-left/mid-left to bottom-right
  const riverPhase = hash2D(1, 2, seed) * Math.PI * 2;
  const riverAmp = 2.6 + hash2D(3, 4, seed) * 2.2;
  const baseOffset = size * 0.62;

  for (let z = 0; z < size; z++) {
    const center = baseOffset + Math.sin(z * 0.22 + riverPhase) * riverAmp;
    for (let x = 0; x < size; x++) {
      const idx = z * size + x;
      const distToRiver = Math.abs(x - center);
      if (distToRiver <= 1.35) {
        map[idx] = 'water';
        continue;
      }

      const elevation = valueNoise(x * 0.14, z * 0.14, seed + 17);
      const moisture = valueNoise(x * 0.22, z * 0.22, seed + 91);

      if (elevation > 0.78 && distToRiver > 3.5) {
        map[idx] = 'hill';
      } else if (moisture > 0.62 && distToRiver > 2.0) {
        map[idx] = 'forest';
      }
    }
  }

  return map;
}
