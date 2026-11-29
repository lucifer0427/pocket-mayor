import * as THREE from 'three';
import { CityGrid } from '../sim/CityGrid';
import { GRID_SIZE, TILE_SIZE } from '../sim/types';
import { TextureFactory } from './TextureFactory';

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

const MAX_TREES = 550;
const MAX_ROCKS = 180;
const MAX_LIGHTS = 260;
const MAX_CLOUDS = 16;
const MAX_SMOKE = 90;

export class EnvironmentRenderer {
  readonly group = new THREE.Group();
  private readonly texFactory = new TextureFactory();

  private terrainMesh: THREE.Mesh | null = null;
  private readonly waterMesh: THREE.Mesh;
  private readonly waterMat: THREE.MeshStandardMaterial;
  private readonly waterTex: THREE.CanvasTexture;

  private readonly treeTrunks: THREE.InstancedMesh;
  private readonly treeCrownLow: THREE.InstancedMesh;
  private readonly treeCrownHigh: THREE.InstancedMesh;
  private readonly rockMeshes: THREE.InstancedMesh;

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

    // Flowing water plane with procedural ripple texture
    this.waterTex = this.texFactory.createWaterTexture();
    const waterGeom = new THREE.PlaneGeometry(mapSpan + 14, mapSpan + 14);
    this.waterMat = new THREE.MeshStandardMaterial({
      map: this.waterTex,
      color: 0x38bdf8,
      roughness: 0.14,
      metalness: 0.3,
      transparent: true,
      opacity: 0.84,
    });
    this.waterMesh = new THREE.Mesh(waterGeom, this.waterMat);
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.y = -0.14;
    this.waterMesh.receiveShadow = true;
    this.group.add(this.waterMesh);

    // Multi-tiered stylized pine trees
    const trunkGeom = new THREE.CylinderGeometry(0.07, 0.11, 0.42, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.92 });
    this.treeTrunks = new THREE.InstancedMesh(trunkGeom, trunkMat, MAX_TREES);
    this.treeTrunks.castShadow = true;

    const lowGeom = new THREE.ConeGeometry(0.46, 0.72, 7);
    const highGeom = new THREE.ConeGeometry(0.32, 0.62, 7);
    const foliageMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    this.treeCrownLow = new THREE.InstancedMesh(lowGeom, foliageMat, MAX_TREES);
    this.treeCrownHigh = new THREE.InstancedMesh(highGeom, foliageMat, MAX_TREES);
    this.treeCrownLow.castShadow = true;
    this.treeCrownHigh.castShadow = true;
    this.group.add(this.treeTrunks, this.treeCrownLow, this.treeCrownHigh);

    // Sculpted low-poly rocks on hills & riverbanks
    const rockGeom = new THREE.DodecahedronGeometry(0.35, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.92 });
    this.rockMeshes = new THREE.InstancedMesh(rockGeom, rockMat, MAX_ROCKS);
    this.rockMeshes.castShadow = true;
    this.rockMeshes.receiveShadow = true;
    this.group.add(this.rockMeshes);

    // Streetlights along roads
    const poleGeom = new THREE.CylinderGeometry(0.03, 0.04, 0.72, 5);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.5 });
    this.lightPoles = new THREE.InstancedMesh(poleGeom, poleMat, MAX_LIGHTS);

    const bulbGeom = new THREE.BoxGeometry(0.12, 0.1, 0.12);
    this.lightBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: new THREE.Color(0xfde047),
      emissiveIntensity: 0,
      roughness: 0.2,
    });
    this.lightBulbs = new THREE.InstancedMesh(bulbGeom, this.lightBulbMat, MAX_LIGHTS);
    this.group.add(this.lightPoles, this.lightBulbs);

    // Drifting low-poly clouds
    const cloudGeom = new THREE.BoxGeometry(1, 0.55, 1);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      transparent: true,
      opacity: 0.82,
    });
    this.cloudMeshes = new THREE.InstancedMesh(cloudGeom, cloudMat, MAX_CLOUDS);
    for (let i = 0; i < MAX_CLOUDS; i++) {
      this.clouds.push({
        x: (Math.random() - 0.5) * mapSpan * 1.4,
        y: 17 + Math.random() * 6,
        z: (Math.random() - 0.5) * mapSpan * 1.2,
        speed: 0.45 + Math.random() * 0.65,
        sx: 3.5 + Math.random() * 5,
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
      opacity: 0.58,
    });
    this.smokeMeshes = new THREE.InstancedMesh(smokeGeom, smokeMat, MAX_SMOKE);
    this.smokeMeshes.count = 0;
    this.group.add(this.smokeMeshes);
  }

  private buildSculptedTerrain(grid: CityGrid): void {
    if (this.terrainMesh) {
      this.group.remove(this.terrainMesh);
      this.terrainMesh.geometry.dispose();
      (this.terrainMesh.material as THREE.Material).dispose();
    }

    const mapSpan = grid.size * TILE_SIZE;
    const segs = grid.size * 2;
    const geom = new THREE.PlaneGeometry(mapSpan, mapSpan, segs, segs);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const cWaterBed = new THREE.Color(0xb49a6c);
    const cSand = new THREE.Color(0xe7d6a7);
    const cGrassA = new THREE.Color(0x5fa12b);
    const cGrassB = new THREE.Color(0x74b53a);
    const cForest = new THREE.Color(0x477d21);
    const cHill = new THREE.Color(0x6b7268);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i);
      const gx = (wx + mapSpan / 2) / TILE_SIZE - 0.5;
      const gz = (wz + mapSpan / 2) / TILE_SIZE - 0.5;

      // Sample 4 nearest tiles for smooth organic height & color blending
      const x0 = Math.max(0, Math.min(grid.size - 1, Math.floor(gx)));
      const z0 = Math.max(0, Math.min(grid.size - 1, Math.floor(gz)));
      const x1 = Math.max(0, Math.min(grid.size - 1, x0 + 1));
      const z1 = Math.max(0, Math.min(grid.size - 1, z0 + 1));
      const tx = Math.max(0, Math.min(1, gx - x0));
      const tz = Math.max(0, Math.min(1, gz - z0));

      const samples = [
        { tile: grid.getTile(x0, z0)!, w: (1 - tx) * (1 - tz) },
        { tile: grid.getTile(x1, z0)!, w: tx * (1 - tz) },
        { tile: grid.getTile(x0, z1)!, w: (1 - tx) * tz },
        { tile: grid.getTile(x1, z1)!, w: tx * tz },
      ];

      let h = 0;
      tmp.setRGB(0, 0, 0);
      for (const s of samples) {
        let sh = 0.0;
        let sc = cGrassA;
        if (s.tile.terrain === 'water') {
          sh = -0.42;
          sc = cWaterBed;
        } else if (s.tile.terrain === 'hill') {
          sh = s.tile.zone === 'none' ? 0.95 : 0.0;
          sc = cHill;
        } else if (s.tile.terrain === 'forest') {
          sh = 0.04;
          sc = cForest;
        } else if (s.tile.waterfront) {
          sh = -0.02;
          sc = s.tile.zone === 'none' ? cSand : cGrassA;
        } else {
          sh = ((s.tile.x * 13 + s.tile.z * 7) % 3) * 0.015;
          sc = (s.tile.x + s.tile.z) % 2 === 0 ? cGrassA : cGrassB;
        }
        h += sh * s.w;
        tmp.r += sc.r * s.w;
        tmp.g += sc.g * s.w;
        tmp.b += sc.b * s.w;
      }

      pos.setY(i, h);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeVertexNormals();

    const grassTex = this.texFactory.createGrassTexture();
    const mat = new THREE.MeshStandardMaterial({
      map: grassTex,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
    });

    this.terrainMesh = new THREE.Mesh(geom, mat);
    this.terrainMesh.receiveShadow = true;
    this.group.add(this.terrainMesh);
  }

  syncTerrainAndProps(grid: CityGrid): void {
    this.buildSculptedTerrain(grid);

    let treeCount = 0;
    let rockCount = 0;
    let lightCount = 0;
    this.smokeSources = [];

    const treeColors = [
      new THREE.Color(0x15803d),
      new THREE.Color(0x166534),
      new THREE.Color(0x22c55e),
    ];

    for (const tile of grid.tiles) {
      const { wx, wz } = CityGrid.gridToWorld(tile.x, tile.z, grid.size);

      if (tile.terrain === 'forest' && tile.zone === 'none' && treeCount + 2 <= MAX_TREES) {
        const offsets = [
          [-0.42, -0.35, 0.9 + (tile.variant % 3) * 0.15, 0.3],
          [0.38, 0.36, 1.05 + ((tile.variant + 1) % 3) * 0.15, 1.1],
        ];
        for (const [ox, oz, scale, rot] of offsets) {
          this.dummy.position.set(wx + ox, 0.21 * scale, wz + oz);
          this.dummy.rotation.set(0, rot, 0);
          this.dummy.scale.set(scale, scale, scale);
          this.dummy.updateMatrix();
          this.treeTrunks.setMatrixAt(treeCount, this.dummy.matrix);

          this.dummy.position.set(wx + ox, 0.58 * scale, wz + oz);
          this.dummy.updateMatrix();
          this.treeCrownLow.setMatrixAt(treeCount, this.dummy.matrix);
          this.treeCrownLow.setColorAt(treeCount, treeColors[(treeCount + tile.variant) % 3]);

          this.dummy.position.set(wx + ox, 0.96 * scale, wz + oz);
          this.dummy.updateMatrix();
          this.treeCrownHigh.setMatrixAt(treeCount, this.dummy.matrix);
          this.treeCrownHigh.setColorAt(treeCount, treeColors[(treeCount + tile.variant + 1) % 3]);
          treeCount++;
        }
      }

      if (tile.terrain === 'hill' && rockCount < MAX_ROCKS) {
        const scale = 0.9 + (tile.variant % 3) * 0.35;
        this.dummy.position.set(wx + (tile.variant - 1.5) * 0.15, 0.88, wz);
        this.dummy.rotation.set(tile.variant * 0.5, tile.variant * 1.1, 0.2);
        this.dummy.scale.set(scale * 1.3, scale * 0.9, scale);
        this.dummy.updateMatrix();
        this.rockMeshes.setMatrixAt(rockCount++, this.dummy.matrix);
      }

      if (tile.zone === 'road' && tile.terrain !== 'water' && lightCount < MAX_LIGHTS) {
        if ((tile.x + tile.z) % 2 === 0) {
          this.dummy.position.set(wx + 0.72, 0.36, wz + 0.72);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.set(1, 1, 1);
          this.dummy.updateMatrix();
          this.lightPoles.setMatrixAt(lightCount, this.dummy.matrix);

          this.dummy.position.set(wx + 0.72, 0.74, wz + 0.72);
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

    this.treeTrunks.count = treeCount;
    this.treeCrownLow.count = treeCount;
    this.treeCrownHigh.count = treeCount;
    this.treeTrunks.instanceMatrix.needsUpdate = true;
    this.treeCrownLow.instanceMatrix.needsUpdate = true;
    this.treeCrownHigh.instanceMatrix.needsUpdate = true;
    if (this.treeCrownLow.instanceColor) this.treeCrownLow.instanceColor.needsUpdate = true;
    if (this.treeCrownHigh.instanceColor) this.treeCrownHigh.instanceColor.needsUpdate = true;

    this.rockMeshes.count = rockCount;
    this.rockMeshes.instanceMatrix.needsUpdate = true;

    this.lightPoles.count = lightCount;
    this.lightBulbs.count = lightCount;
    this.lightPoles.instanceMatrix.needsUpdate = true;
    this.lightBulbs.instanceMatrix.needsUpdate = true;
  }

  setNightIntensity(nightFactor: number): void {
    this.lightBulbMat.emissiveIntensity = nightFactor * 2.8;
  }

  update(dt: number, elapsed: number, mapSpan: number): void {
    // Flowing river UV animation
    this.waterTex.offset.y = elapsed * 0.04;
    this.waterTex.offset.x = Math.sin(elapsed * 0.4) * 0.015;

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
    this.texFactory.dispose();
    this.terrainMesh?.geometry.dispose();
    (this.terrainMesh?.material as THREE.Material | undefined)?.dispose();
    this.waterMesh.geometry.dispose();
    this.waterMat.dispose();
    this.treeTrunks.geometry.dispose();
    (this.treeTrunks.material as THREE.Material).dispose();
    this.treeCrownLow.geometry.dispose();
    (this.treeCrownLow.material as THREE.Material).dispose();
    this.treeCrownHigh.geometry.dispose();
    this.rockMeshes.geometry.dispose();
    (this.rockMeshes.material as THREE.Material).dispose();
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
