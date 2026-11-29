import * as THREE from 'three';
import { CityGrid } from '../sim/CityGrid';
import { GRID_SIZE, TILE_SIZE } from '../sim/types';

interface SmokeParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const MAX_TREES = 450;
const MAX_HILLS = 200;
const MAX_LIGHTS = 250;
const MAX_CLOUDS = 14;
const MAX_SMOKE = 90;

export class EnvironmentRenderer {
  readonly group = new THREE.Group();

  private readonly waterMesh: THREE.Mesh;
  private readonly waterMat: THREE.MeshStandardMaterial;
  private readonly treeTrunks: THREE.InstancedMesh;
  private readonly treeCrowns: THREE.InstancedMesh;
  private readonly hillMeshes: THREE.InstancedMesh;
  private readonly lightPoles: THREE.InstancedMesh;
  private readonly lightBulbs: THREE.InstancedMesh;
  private readonly lightBulbMat: THREE.MeshStandardMaterial;
  private readonly cloudMeshes: THREE.InstancedMesh;
  private readonly smokeMeshes: THREE.InstancedMesh;

  private clouds: Array<{ x: number; y: number; z: number; speed: number; sx: number; sz: number }> = [];
  private smokeSources: Array<{ x: number; y: number; z: number }> = [];
  private particles: SmokeParticle[] = [];
  private dummy = new THREE.Object3D();

  constructor(size = GRID_SIZE) {
    const mapSpan = size * TILE_SIZE;

    // Animated River / Water layer slightly below grass plane
    const waterGeom = new THREE.PlaneGeometry(mapSpan + 12, mapSpan + 12, 32, 32);
    this.waterMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.16,
      metalness: 0.35,
      transparent: true,
      opacity: 0.88,
    });
    this.waterMesh = new THREE.Mesh(waterGeom, this.waterMat);
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.y = -0.14;
    this.waterMesh.receiveShadow = true;
    this.group.add(this.waterMesh);

    // Grass tile InstancedMesh (non-water tiles sit on top of water plane)
    const trunkGeom = new THREE.CylinderGeometry(0.08, 0.11, 0.45, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
    this.treeTrunks = new THREE.InstancedMesh(trunkGeom, trunkMat, MAX_TREES);
    this.treeTrunks.castShadow = true;

    const crownGeom = new THREE.ConeGeometry(0.42, 0.95, 7);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 });
    this.treeCrowns = new THREE.InstancedMesh(crownGeom, crownMat, MAX_TREES);
    this.treeCrowns.castShadow = true;
    this.group.add(this.treeTrunks, this.treeCrowns);

    // Hill plateaus
    const hillGeom = new THREE.BoxGeometry(TILE_SIZE * 0.96, 0.75, TILE_SIZE * 0.96);
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.92 });
    this.hillMeshes = new THREE.InstancedMesh(hillGeom, hillMat, MAX_HILLS);
    this.hillMeshes.castShadow = true;
    this.hillMeshes.receiveShadow = true;
    this.group.add(this.hillMeshes);

    // Streetlights along roads
    const poleGeom = new THREE.CylinderGeometry(0.03, 0.04, 0.68, 5);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.5 });
    this.lightPoles = new THREE.InstancedMesh(poleGeom, poleMat, MAX_LIGHTS);

    const bulbGeom = new THREE.BoxGeometry(0.11, 0.09, 0.11);
    this.lightBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: new THREE.Color(0xfde047),
      emissiveIntensity: 0,
      roughness: 0.2,
    });
    this.lightBulbs = new THREE.InstancedMesh(bulbGeom, this.lightBulbMat, MAX_LIGHTS);
    this.group.add(this.lightPoles, this.lightBulbs);

    // Drifting low-poly clouds
    const cloudGeom = new THREE.BoxGeometry(1, 0.6, 1);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      transparent: true,
      opacity: 0.85,
    });
    this.cloudMeshes = new THREE.InstancedMesh(cloudGeom, cloudMat, MAX_CLOUDS);
    for (let i = 0; i < MAX_CLOUDS; i++) {
      this.clouds.push({
        x: (Math.random() - 0.5) * mapSpan * 1.4,
        y: 16 + Math.random() * 5,
        z: (Math.random() - 0.5) * mapSpan * 1.2,
        speed: 0.5 + Math.random() * 0.7,
        sx: 3.5 + Math.random() * 4.5,
        sz: 2.2 + Math.random() * 2.5,
      });
    }
    this.group.add(this.cloudMeshes);

    // Smoke puffs
    const smokeGeom = new THREE.IcosahedronGeometry(0.22, 0);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 1,
      transparent: true,
      opacity: 0.6,
    });
    this.smokeMeshes = new THREE.InstancedMesh(smokeGeom, smokeMat, MAX_SMOKE);
    this.smokeMeshes.count = 0;
    this.group.add(this.smokeMeshes);
  }

  private grassMesh: THREE.InstancedMesh | null = null;

  syncTerrainAndProps(grid: CityGrid): void {
    // Build grass/sand tile floor only on non-water tiles so water shows through!
    if (!this.grassMesh) {
      const tileGeom = new THREE.BoxGeometry(TILE_SIZE, 0.24, TILE_SIZE);
      const tileMat = new THREE.MeshStandardMaterial({ roughness: 0.92 });
      this.grassMesh = new THREE.InstancedMesh(tileGeom, tileMat, grid.tiles.length);
      this.grassMesh.receiveShadow = true;
      this.group.add(this.grassMesh);
    }

    let grassCount = 0;
    let treeCount = 0;
    let hillCount = 0;
    let lightCount = 0;
    this.smokeSources = [];

    const landColor = new THREE.Color(0x65a30d);
    const bankColor = new THREE.Color(0xd9f99d);
    const forestFloor = new THREE.Color(0x4d7c0f);

    for (const tile of grid.tiles) {
      const { wx, wz } = CityGrid.gridToWorld(tile.x, tile.z, grid.size);

      if (tile.terrain !== 'water') {
        this.dummy.position.set(wx, -0.12, wz);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        this.grassMesh.setMatrixAt(grassCount, this.dummy.matrix);
        const col =
          tile.terrain === 'forest'
            ? forestFloor
            : tile.waterfront
              ? bankColor
              : landColor;
        this.grassMesh.setColorAt(grassCount, col);
        grassCount++;
      }

      if (tile.terrain === 'forest' && tile.zone === 'none' && treeCount + 2 <= MAX_TREES) {
        const offsets = [
          [-0.38, -0.32, 0.95],
          [0.36, 0.34, 1.15],
        ];
        for (const [ox, oz, scale] of offsets) {
          this.dummy.position.set(wx + ox, 0.22 * scale, wz + oz);
          this.dummy.scale.set(scale, scale, scale);
          this.dummy.updateMatrix();
          this.treeTrunks.setMatrixAt(treeCount, this.dummy.matrix);

          this.dummy.position.set(wx + ox, 0.72 * scale, wz + oz);
          this.dummy.updateMatrix();
          this.treeCrowns.setMatrixAt(treeCount, this.dummy.matrix);
          treeCount++;
        }
      }

      if (tile.terrain === 'hill' && hillCount < MAX_HILLS) {
        const hScale = 0.8 + (tile.variant % 3) * 0.35;
        this.dummy.position.set(wx, 0.35 * hScale, wz);
        this.dummy.scale.set(1, hScale, 1);
        this.dummy.updateMatrix();
        this.hillMeshes.setMatrixAt(hillCount++, this.dummy.matrix);
      }

      if (tile.zone === 'road' && tile.terrain !== 'water' && lightCount < MAX_LIGHTS) {
        if ((tile.x + tile.z) % 2 === 0) {
          this.dummy.position.set(wx + 0.72, 0.36, wz + 0.72);
          this.dummy.scale.set(1, 1, 1);
          this.dummy.updateMatrix();
          this.lightPoles.setMatrixAt(lightCount, this.dummy.matrix);

          this.dummy.position.set(wx + 0.72, 0.72, wz + 0.72);
          this.dummy.updateMatrix();
          this.lightBulbs.setMatrixAt(lightCount, this.dummy.matrix);
          lightCount++;
        }
      }

      if (tile.zone === 'power_plant') {
        this.smokeSources.push({ x: wx - 0.45, y: 2.25, z: wz - 0.35 });
      } else if (tile.zone === 'industrial' && tile.level >= 2) {
        this.smokeSources.push({ x: wx + 0.4, y: 2.2 + (tile.level - 2) * 0.4, z: wz - 0.4 });
      }
    }

    this.grassMesh.count = grassCount;
    this.grassMesh.instanceMatrix.needsUpdate = true;
    if (this.grassMesh.instanceColor) this.grassMesh.instanceColor.needsUpdate = true;

    this.treeTrunks.count = treeCount;
    this.treeCrowns.count = treeCount;
    this.treeTrunks.instanceMatrix.needsUpdate = true;
    this.treeCrowns.instanceMatrix.needsUpdate = true;

    this.hillMeshes.count = hillCount;
    this.hillMeshes.instanceMatrix.needsUpdate = true;

    this.lightPoles.count = lightCount;
    this.lightBulbs.count = lightCount;
    this.lightPoles.instanceMatrix.needsUpdate = true;
    this.lightBulbs.instanceMatrix.needsUpdate = true;
  }

  setNightIntensity(nightFactor: number): void {
    this.lightBulbMat.emissiveIntensity = nightFactor * 2.8;
  }

  update(dt: number, elapsed: number, mapSpan: number): void {
    // Subtle river shimmer
    this.waterMat.roughness = 0.14 + Math.sin(elapsed * 1.6) * 0.04;

    // Drifting clouds
    const limit = mapSpan * 0.75;
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.x += c.speed * dt;
      if (c.x > limit) c.x = -limit;
      this.dummy.position.set(c.x, c.y, c.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(c.sx, 1, c.sz);
      this.dummy.updateMatrix();
      this.cloudMeshes.setMatrixAt(i, this.dummy.matrix);
    }
    this.cloudMeshes.instanceMatrix.needsUpdate = true;

    // Spawn & update chimney smoke puffs
    if (this.smokeSources.length > 0 && this.particles.length < MAX_SMOKE && Math.random() < dt * 8) {
      const src = this.smokeSources[Math.floor(Math.random() * this.smokeSources.length)];
      this.particles.push({
        x: src.x + (Math.random() - 0.5) * 0.1,
        y: src.y,
        z: src.z + (Math.random() - 0.5) * 0.1,
        vx: 0.25 + Math.random() * 0.2,
        vy: 0.8 + Math.random() * 0.4,
        vz: (Math.random() - 0.5) * 0.15,
        life: 0,
        maxLife: 2.4 + Math.random() * 0.8,
      });
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.life / p.maxLife;
      const scale = 0.6 + t * 1.6;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.scale.set(scale, scale, scale);
      this.dummy.updateMatrix();
      this.smokeMeshes.setMatrixAt(i, this.dummy.matrix);
    }
    this.smokeMeshes.count = this.particles.length;
    this.smokeMeshes.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.waterMesh.geometry.dispose();
    this.waterMat.dispose();
    this.grassMesh?.geometry.dispose();
    (this.grassMesh?.material as THREE.Material | undefined)?.dispose();
    this.treeTrunks.geometry.dispose();
    (this.treeTrunks.material as THREE.Material).dispose();
    this.treeCrowns.geometry.dispose();
    (this.treeCrowns.material as THREE.Material).dispose();
    this.hillMeshes.geometry.dispose();
    (this.hillMeshes.material as THREE.Material).dispose();
    this.lightPoles.geometry.dispose();
    (this.lightPoles.material as THREE.Material).dispose();
    this.lightBulbs.geometry.dispose();
    this.lightBulbMat.dispose();
    this.cloudMeshes.geometry.dispose();
    (this.cloudMeshes.material as THREE.Material).dispose();
    this.smokeMeshes.geometry.dispose();
    (this.smokeMeshes.material as THREE.Material).dispose();
  }
}
