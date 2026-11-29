import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CityGrid } from '../sim/CityGrid';

interface CarAgent {
  gx: number;
  gz: number;
  nextGx: number;
  nextGz: number;
  progress: number;
  speed: number;
  dirIndex: number;
}

const MAX_CARS = 48;
const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

const CAR_PALETTE = [
  new THREE.Color(0xfb7185),
  new THREE.Color(0x38bdf8),
  new THREE.Color(0xfde047),
  new THREE.Color(0xfffbeb),
  new THREE.Color(0x34d399),
  new THREE.Color(0xfb923c),
];

export class VehicleRenderer {
  readonly mesh: THREE.InstancedMesh;
  private cars: CarAgent[] = [];
  private dummy = new THREE.Object3D();
  private roadCoords: Array<{ x: number; z: number }> = [];

  constructor() {
    const geom = new RoundedBoxGeometry(0.32, 0.22, 0.48, 3, 0.08);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.0 });
    this.mesh = new THREE.InstancedMesh(geom, mat, MAX_CARS);
    this.mesh.castShadow = true;
    this.mesh.count = 0;

    for (let i = 0; i < MAX_CARS; i++) {
      this.mesh.setColorAt(i, CAR_PALETTE[i % CAR_PALETTE.length]);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  syncRoads(grid: CityGrid): void {
    this.roadCoords = [];
    for (const t of grid.tiles) {
      if (t.zone === 'road') {
        this.roadCoords.push({ x: t.x, z: t.z });
      }
    }

    const desiredCount = Math.min(MAX_CARS, Math.floor(this.roadCoords.length / 2));
    while (this.cars.length < desiredCount && this.roadCoords.length > 0) {
      const start = this.roadCoords[Math.floor(Math.random() * this.roadCoords.length)];
      this.cars.push({
        gx: start.x,
        gz: start.z,
        nextGx: start.x,
        nextGz: start.z,
        progress: 1,
        speed: 1.5 + Math.random() * 1.0,
        dirIndex: Math.floor(Math.random() * 4),
      });
    }
    if (this.cars.length > desiredCount) {
      this.cars.length = desiredCount;
    }
    this.mesh.count = this.cars.length;
  }

  update(dt: number, grid: CityGrid): void {
    if (this.cars.length === 0 || this.roadCoords.length === 0) return;

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      car.progress += dt * car.speed;

      if (car.progress >= 1) {
        car.progress = 0;
        car.gx = car.nextGx;
        car.gz = car.nextGz;

        if (grid.getTile(car.gx, car.gz)?.zone !== 'road') {
          const fallback = this.roadCoords[i % this.roadCoords.length];
          car.gx = fallback.x;
          car.gz = fallback.z;
        }

        const options: number[] = [];
        for (let d = 0; d < 4; d++) {
          const nx = car.gx + DIRS[d][0];
          const nz = car.gz + DIRS[d][1];
          if (grid.getTile(nx, nz)?.zone === 'road') {
            options.push(d);
          }
        }

        if (options.length > 0) {
          const reverse = (car.dirIndex + 2) % 4;
          const nonReverse = options.filter((d) => d !== reverse);
          const choices = nonReverse.length > 0 ? nonReverse : options;
          car.dirIndex = choices[Math.floor(Math.random() * choices.length)];
          car.nextGx = car.gx + DIRS[car.dirIndex][0];
          car.nextGz = car.gz + DIRS[car.dirIndex][1];
        } else {
          car.nextGx = car.gx;
          car.nextGz = car.gz;
        }
      }

      const from = CityGrid.gridToWorld(car.gx, car.gz, grid.size);
      const to = CityGrid.gridToWorld(car.nextGx, car.nextGz, grid.size);
      const wx = from.wx + (to.wx - from.wx) * car.progress;
      const wz = from.wz + (to.wz - from.wz) * car.progress;

      const laneOffset = 0.22;
      const dx = DIRS[car.dirIndex][0];
      const dz = DIRS[car.dirIndex][1];
      const ox = -dz * laneOffset;
      const oz = dx * laneOffset;

      const isBridge = grid.getTile(car.gx, car.gz)?.terrain === 'water';
      this.dummy.position.set(wx + ox, isBridge ? 0.34 : 0.21, wz + oz);
      this.dummy.rotation.set(0, Math.atan2(dx, dz), 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
