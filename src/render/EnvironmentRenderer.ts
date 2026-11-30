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

interface ConfettiParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

const MAX_TREES = 520;
const MAX_ROCKS = 180;
const MAX_LIGHTS = 260;
const MAX_CLOUD_PUFFS = 48;
const MAX_SMOKE = 80;
const MAX_CONFETTI = 120;

const CONFETTI_COLORS = [
  new THREE.Color(0xfb7185),
  new THREE.Color(0xfde047),
  new THREE.Color(0x34d399),
  new THREE.Color(0x38bdf8),
  new THREE.Color(0xc084fc),
  new THREE.Color(0xfb923c),
];

export class EnvironmentRenderer {
  readonly group = new THREE.Group();
  private readonly texFactory = new TextureFactory();
  private readonly clayBump: THREE.CanvasTexture;

  private terrainMesh: THREE.Mesh | null = null;
  private readonly grassTex: THREE.CanvasTexture;
  private lastTerrainSig = '';
  private readonly waterMesh: THREE.Mesh;
  private readonly waterMat: THREE.MeshStandardMaterial;
  private readonly waterTex: THREE.CanvasTexture;

  private readonly treeTrunks: THREE.InstancedMesh;
  private readonly treePuffA: THREE.InstancedMesh;
  private readonly treePuffB: THREE.InstancedMesh;
  private readonly treePuffC: THREE.InstancedMesh;
  private readonly rockMeshes: THREE.InstancedMesh;

  private readonly lightPoles: THREE.InstancedMesh;
  private readonly lightBulbs: THREE.InstancedMesh;
  private readonly lightBulbMat: THREE.MeshStandardMaterial;
  private readonly cloudMeshes: THREE.InstancedMesh;
  private readonly smokeMeshes: THREE.InstancedMesh;
  private readonly confettiMeshes: THREE.InstancedMesh;

  private clouds: Array<{ x: number; y: number; z: number; speed: number; scale: number }> = [];
  private smokeSources: Array<{ x: number; y: number; z: number }> = [];
  private particles: SmokeParticle[] = [];
  private confetti: ConfettiParticle[] = [];
  private dummy = new THREE.Object3D();

  constructor(size = GRID_SIZE) {
    const mapSpan = size * TILE_SIZE;
    this.clayBump = this.texFactory.createClayBumpTexture();
    this.grassTex = this.texFactory.createGrassTexture();

    // Pastel flowing water plane
    this.waterTex = this.texFactory.createWaterTexture();
    const waterGeom = new THREE.PlaneGeometry(mapSpan + 8, mapSpan + 8);
    this.waterMat = new THREE.MeshStandardMaterial({
      map: this.waterTex,
      color: 0x7dd3fc,
      roughness: 0.28,
      metalness: 0.05,
      transparent: true,
      opacity: 0.86,
    });
    this.waterMesh = new THREE.Mesh(waterGeom, this.waterMat);
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.y = -0.14;
    this.waterMesh.receiveShadow = true;
    this.group.add(this.waterMesh);

    // Puffy 3-ball clay trees
    const trunkGeom = new THREE.CylinderGeometry(0.09, 0.13, 0.44, 8);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.85,
      metalness: 0,
      bumpMap: this.clayBump,
      bumpScale: 0.015,
    });
    this.treeTrunks = new THREE.InstancedMesh(trunkGeom, trunkMat, MAX_TREES);
    this.treeTrunks.castShadow = true;

    const puffGeom = new THREE.IcosahedronGeometry(0.38, 1);
    const foliageMat = new THREE.MeshStandardMaterial({
      roughness: 0.82,
      metalness: 0,
      bumpMap: this.clayBump,
      bumpScale: 0.02,
    });
    this.treePuffA = new THREE.InstancedMesh(puffGeom, foliageMat, MAX_TREES);
    this.treePuffB = new THREE.InstancedMesh(puffGeom, foliageMat, MAX_TREES);
    this.treePuffC = new THREE.InstancedMesh(puffGeom, foliageMat, MAX_TREES);
    this.treePuffA.castShadow = true;
    this.treePuffB.castShadow = true;
    this.treePuffC.castShadow = true;
    this.group.add(this.treeTrunks, this.treePuffA, this.treePuffB, this.treePuffC);

    // Rounded clay pebbles/boulders on hills
    const rockGeom = new THREE.IcosahedronGeometry(0.36, 1);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xa8a29e,
      roughness: 0.85,
      metalness: 0,
      bumpMap: this.clayBump,
      bumpScale: 0.02,
    });
    this.rockMeshes = new THREE.InstancedMesh(rockGeom, rockMat, MAX_ROCKS);
    this.rockMeshes.castShadow = true;
    this.rockMeshes.receiveShadow = true;
    this.group.add(this.rockMeshes);

    // Cute clay streetlights
    const poleGeom = new THREE.CylinderGeometry(0.04, 0.055, 0.72, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 });
    this.lightPoles = new THREE.InstancedMesh(poleGeom, poleMat, MAX_LIGHTS);

    const bulbGeom = new THREE.IcosahedronGeometry(0.11, 1);
    this.lightBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: new THREE.Color(0xfde047),
      emissiveIntensity: 0,
      roughness: 0.35,
    });
    this.lightBulbs = new THREE.InstancedMesh(bulbGeom, this.lightBulbMat, MAX_LIGHTS);
    this.group.add(this.lightPoles, this.lightBulbs);

    // Puffy 3-sphere clay clouds drifting gently around the outer horizon
    const cloudGeom = new THREE.IcosahedronGeometry(1.0, 2);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      roughness: 0.9,
      metalness: 0,
      transparent: true,
      opacity: 0.85,
    });
    this.cloudMeshes = new THREE.InstancedMesh(cloudGeom, cloudMat, MAX_CLOUD_PUFFS);
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.clouds.push({
        x: (Math.random() - 0.5) * mapSpan * 1.4,
        y: 11.5 + Math.random() * 2.5,
        z: side * (mapSpan * 0.42 + Math.random() * 12),
        speed: 0.35 + Math.random() * 0.45,
        scale: 0.65 + Math.random() * 0.45,
      });
    }
    this.group.add(this.cloudMeshes);

    // Soft clay smoke puffs
    const smokeGeom = new THREE.IcosahedronGeometry(0.24, 1);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.95,
      transparent: true,
      opacity: 0.65,
    });
    this.smokeMeshes = new THREE.InstancedMesh(smokeGeom, smokeMat, MAX_SMOKE);
    this.smokeMeshes.count = 0;
    this.group.add(this.smokeMeshes);

    // Celebratory clay confetti spheres
    const confettiGeom = new THREE.IcosahedronGeometry(0.16, 1);
    const confettiMat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
    this.confettiMeshes = new THREE.InstancedMesh(confettiGeom, confettiMat, MAX_CONFETTI);
    this.confettiMeshes.count = 0;
    this.group.add(this.confettiMeshes);
  }

  spawnConfetti(wx: number, wz: number, count = 24): void {
    for (let i = 0; i < count; i++) {
      if (this.confetti.length >= MAX_CONFETTI) break;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 2.8;
      this.confetti.push({
        x: wx + (Math.random() - 0.5) * 0.6,
        y: 1.2 + Math.random() * 0.6,
        z: wz + (Math.random() - 0.5) * 0.6,
        vx: Math.cos(angle) * speed,
        vy: 3.8 + Math.random() * 2.8,
        vz: Math.sin(angle) * speed,
        life: 0,
        maxLife: 1.4 + Math.random() * 0.5,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      });
    }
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

    // Warm storybook pastel clay terrain palette
    const cWaterBed = new THREE.Color(0xe6c896);
    const cSand = new THREE.Color(0xfef0c7);
    const cGrassA = new THREE.Color(0x86d96c);
    const cGrassB = new THREE.Color(0x9be37c);
    const cForest = new THREE.Color(0x6bc458);
    const cHill = new THREE.Color(0xb8b2a6);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i);
      const gx = (wx + mapSpan / 2) / TILE_SIZE - 0.5;
      const gz = (wz + mapSpan / 2) / TILE_SIZE - 0.5;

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
          sh = -0.4;
          sc = cWaterBed;
        } else if (s.tile.terrain === 'hill') {
          sh = s.tile.zone === 'none' ? 0.92 : 0.0;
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

    const mat = new THREE.MeshStandardMaterial({
      map: this.grassTex,
      bumpMap: this.clayBump,
      bumpScale: 0.012,
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.0,
    });

    this.terrainMesh = new THREE.Mesh(geom, mat);
    this.terrainMesh.receiveShadow = true;
    this.group.add(this.terrainMesh);
  }

  syncTerrainAndProps(grid: CityGrid): void {
    let sig = '';
    for (let i = 0; i < grid.tiles.length; i++) {
      const t = grid.tiles[i];
      sig += t.terrain[0] + (t.zone === 'none' ? '0' : '1');
    }
    if (sig !== this.lastTerrainSig) {
      this.lastTerrainSig = sig;
      this.buildSculptedTerrain(grid);
    }

    let treeCount = 0;
    let rockCount = 0;
    let lightCount = 0;
    this.smokeSources = [];

    const treeColors = [
      new THREE.Color(0x4ade80),
      new THREE.Color(0x34d399),
      new THREE.Color(0x86efac),
      new THREE.Color(0x22c55e),
    ];

    for (const tile of grid.tiles) {
      const { wx, wz } = CityGrid.gridToWorld(tile.x, tile.z, grid.size);

      if (tile.terrain === 'forest' && tile.zone === 'none' && treeCount + 2 <= MAX_TREES) {
        const offsets = [
          [-0.42, -0.34, 0.88 + (tile.variant % 3) * 0.14],
          [0.38, 0.36, 1.0 + ((tile.variant + 1) % 3) * 0.14],
        ];
        for (const [ox, oz, scale] of offsets) {
          this.dummy.position.set(wx + ox, 0.2 * scale, wz + oz);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.set(scale, scale, scale);
          this.dummy.updateMatrix();
          this.treeTrunks.setMatrixAt(treeCount, this.dummy.matrix);

          const col = treeColors[(treeCount + tile.variant) % treeColors.length];
          const colHi = treeColors[(treeCount + tile.variant + 1) % treeColors.length];

          // 3 overlapping clay puffs for a soft broccoli/toy tree silhouette
          this.dummy.position.set(wx + ox - 0.14 * scale, 0.56 * scale, wz + oz + 0.08 * scale);
          this.dummy.scale.set(scale * 0.92, scale * 0.85, scale * 0.92);
          this.dummy.updateMatrix();
          this.treePuffA.setMatrixAt(treeCount, this.dummy.matrix);
          this.treePuffA.setColorAt(treeCount, col);

          this.dummy.position.set(wx + ox + 0.16 * scale, 0.58 * scale, wz + oz - 0.08 * scale);
          this.dummy.scale.set(scale * 0.88, scale * 0.82, scale * 0.88);
          this.dummy.updateMatrix();
          this.treePuffB.setMatrixAt(treeCount, this.dummy.matrix);
          this.treePuffB.setColorAt(treeCount, col);

          this.dummy.position.set(wx + ox, 0.84 * scale, wz + oz);
          this.dummy.scale.set(scale * 0.78, scale * 0.75, scale * 0.78);
          this.dummy.updateMatrix();
          this.treePuffC.setMatrixAt(treeCount, this.dummy.matrix);
          this.treePuffC.setColorAt(treeCount, colHi);

          treeCount++;
        }
      }

      if (tile.terrain === 'hill' && rockCount < MAX_ROCKS) {
        const scale = 0.9 + (tile.variant % 3) * 0.32;
        this.dummy.position.set(wx + (tile.variant - 1.5) * 0.15, 0.86, wz);
        this.dummy.rotation.set(tile.variant * 0.4, tile.variant * 1.1, 0.15);
        this.dummy.scale.set(scale * 1.3, scale * 0.85, scale);
        this.dummy.updateMatrix();
        this.rockMeshes.setMatrixAt(rockCount++, this.dummy.matrix);
      }

      if (tile.zone === 'road' && tile.terrain !== 'water' && lightCount < MAX_LIGHTS) {
        if ((tile.x + tile.z) % 2 === 0) {
          this.dummy.position.set(wx + 0.72, 0.38, wz + 0.72);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.set(1, 1, 1);
          this.dummy.updateMatrix();
          this.lightPoles.setMatrixAt(lightCount, this.dummy.matrix);

          this.dummy.position.set(wx + 0.72, 0.78, wz + 0.72);
          this.dummy.updateMatrix();
          this.lightBulbs.setMatrixAt(lightCount, this.dummy.matrix);
          lightCount++;
        }
      }

      if (tile.zone === 'power_plant') {
        this.smokeSources.push({ x: wx - 0.44, y: 2.25, z: wz - 0.34 });
      } else if (tile.zone === 'industrial' && tile.level >= 2) {
        this.smokeSources.push({ x: wx + 0.4, y: 2.2 + (tile.level - 2) * 0.4, z: wz - 0.4 });
      }
    }

    this.treeTrunks.count = treeCount;
    this.treePuffA.count = treeCount;
    this.treePuffB.count = treeCount;
    this.treePuffC.count = treeCount;
    this.treeTrunks.instanceMatrix.needsUpdate = true;
    this.treePuffA.instanceMatrix.needsUpdate = true;
    this.treePuffB.instanceMatrix.needsUpdate = true;
    this.treePuffC.instanceMatrix.needsUpdate = true;
    if (this.treePuffA.instanceColor) this.treePuffA.instanceColor.needsUpdate = true;
    if (this.treePuffB.instanceColor) this.treePuffB.instanceColor.needsUpdate = true;
    if (this.treePuffC.instanceColor) this.treePuffC.instanceColor.needsUpdate = true;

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
    this.waterTex.offset.y = elapsed * 0.035;
    this.waterTex.offset.x = Math.sin(elapsed * 0.45) * 0.015;

    // Puffy 3-sphere clay clouds
    const limit = mapSpan * 0.75;
    let puffIdx = 0;
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.x += c.speed * dt;
      if (c.x > limit) c.x = -limit;

      const s = c.scale;
      const puffs = [
        [0, 0.25 * s, 0, 1.35 * s, 0.85 * s, 1.15 * s],
        [-1.05 * s, 0, 0.1 * s, 1.0 * s, 0.7 * s, 0.9 * s],
        [1.05 * s, 0, -0.1 * s, 0.95 * s, 0.68 * s, 0.9 * s],
      ];
      for (const [ox, oy, oz, sx, sy, sz] of puffs) {
        if (puffIdx >= MAX_CLOUD_PUFFS) break;
        this.dummy.position.set(c.x + ox, c.y + oy, c.z + oz);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(sx, sy, sz);
        this.dummy.updateMatrix();
        this.cloudMeshes.setMatrixAt(puffIdx++, this.dummy.matrix);
      }
    }
    this.cloudMeshes.count = puffIdx;
    this.cloudMeshes.instanceMatrix.needsUpdate = true;

    // Chimney smoke puffs
    if (this.smokeSources.length > 0 && this.particles.length < MAX_SMOKE && Math.random() < dt * 7) {
      const src = this.smokeSources[Math.floor(Math.random() * this.smokeSources.length)];
      this.particles.push({
        x: src.x + (Math.random() - 0.5) * 0.1,
        y: src.y,
        z: src.z + (Math.random() - 0.5) * 0.1,
        vx: 0.22 + Math.random() * 0.18,
        vy: 0.75 + Math.random() * 0.35,
        vz: (Math.random() - 0.5) * 0.14,
        life: 0,
        maxLife: 2.3 + Math.random() * 0.7,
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
      const scale = 0.6 + t * 1.4;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.scale.set(scale, scale, scale);
      this.dummy.updateMatrix();
      this.smokeMeshes.setMatrixAt(i, this.dummy.matrix);
    }
    this.smokeMeshes.count = this.particles.length;
    this.smokeMeshes.instanceMatrix.needsUpdate = true;

    // Celebratory clay confetti
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.life += dt;
      if (c.life >= c.maxLife) {
        this.confetti.splice(i, 1);
        continue;
      }
      c.vy -= 9.2 * dt;
      c.x += c.vx * dt;
      c.y = Math.max(0.15, c.y + c.vy * dt);
      c.z += c.vz * dt;
      const s = 1 - c.life / c.maxLife;
      this.dummy.position.set(c.x, c.y, c.z);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.confettiMeshes.setMatrixAt(i, this.dummy.matrix);
      this.confettiMeshes.setColorAt(i, c.color);
    }
    this.confettiMeshes.count = this.confetti.length;
    this.confettiMeshes.instanceMatrix.needsUpdate = true;
    if (this.confettiMeshes.instanceColor) this.confettiMeshes.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.texFactory.dispose();
    this.terrainMesh?.geometry.dispose();
    (this.terrainMesh?.material as THREE.Material | undefined)?.dispose();
    this.waterMesh.geometry.dispose();
    this.waterMat.dispose();
    this.treeTrunks.geometry.dispose();
    (this.treeTrunks.material as THREE.Material).dispose();
    this.treePuffA.geometry.dispose();
    this.treePuffB.geometry.dispose();
    this.treePuffC.geometry.dispose();
    (this.treePuffA.material as THREE.Material).dispose();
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
    this.confettiMeshes.geometry.dispose();
    (this.confettiMeshes.material as THREE.Material).dispose();
  }
}
