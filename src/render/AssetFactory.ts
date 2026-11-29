import * as THREE from 'three';
import { TILE_SIZE, type TileData } from '../sim/types';

export class AssetFactory {
  private materials = new Map<string, THREE.MeshStandardMaterial>();
  private unitBox = new THREE.BoxGeometry(1, 1, 1);
  private unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
  private unitCone = new THREE.ConeGeometry(0.5, 1, 7);

  private mat(key: string, color: number, roughness = 0.78, metalness = 0.05): THREE.MeshStandardMaterial {
    let m = this.materials.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
      this.materials.set(key, m);
    }
    return m;
  }

  createTileMesh(tile: TileData, roadMask: number): THREE.Group {
    const group = new THREE.Group();

    switch (tile.zone) {
      case 'road':
        this.buildRoad(group, roadMask);
        break;
      case 'residential':
        this.buildResidential(group, tile.level, tile.variant);
        break;
      case 'commercial':
        this.buildCommercial(group, tile.level, tile.variant);
        break;
      case 'industrial':
        this.buildIndustrial(group, tile.level, tile.variant);
        break;
      case 'power_plant':
        this.buildPowerPlant(group);
        break;
      case 'water_tower':
        this.buildWaterTower(group);
        break;
      case 'park':
        this.buildPark(group, tile.variant);
        break;
    }

    // Add utility warning beacon if zone is built/zoned and missing power or water
    if (
      (tile.zone === 'residential' || tile.zone === 'commercial' || tile.zone === 'industrial') &&
      (!tile.powered || !tile.watered || !tile.roadAccess)
    ) {
      const badgeColor = !tile.powered ? 0xfacc15 : !tile.watered ? 0x38bdf8 : 0xf87171;
      const badge = new THREE.Mesh(
        this.unitBox,
        this.mat(`badge-${badgeColor}`, badgeColor, 0.3, 0.1),
      );
      badge.scale.set(0.26, 0.26, 0.26);
      badge.position.set(0, tile.level === 0 ? 0.45 : 0.7 + tile.level * 0.75, 0);
      badge.name = 'warning-badge';
      group.add(badge);
    }

    return group;
  }

  private addBox(
    parent: THREE.Group,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.MeshStandardMaterial,
    castShadow = true,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.unitBox, mat);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private buildRoad(group: THREE.Group, mask: number): void {
    const asphalt = this.mat('asphalt', 0x334155, 0.9);
    const curb = this.mat('curb', 0x94a3b8, 0.85);
    const stripe = this.mat('stripe', 0xf8fafc, 0.5);

    // Sidewalk base
    this.addBox(group, TILE_SIZE, 0.06, TILE_SIZE, 0, 0.03, 0, curb, false);
    // Center asphalt pad
    this.addBox(group, 1.24, 0.075, 1.24, 0, 0.038, 0, asphalt, false);

    // North (1: z-)
    if (mask & 1) {
      this.addBox(group, 1.24, 0.075, 0.42, 0, 0.038, -0.79, asphalt, false);
      this.addBox(group, 0.08, 0.08, 0.45, 0, 0.041, -0.65, stripe, false);
    }
    // East (2: x+)
    if (mask & 2) {
      this.addBox(group, 0.42, 0.075, 1.24, 0.79, 0.038, 0, asphalt, false);
      this.addBox(group, 0.45, 0.08, 0.08, 0.65, 0.041, 0, stripe, false);
    }
    // South (4: z+)
    if (mask & 4) {
      this.addBox(group, 1.24, 0.075, 0.42, 0, 0.038, 0.79, asphalt, false);
      this.addBox(group, 0.08, 0.08, 0.45, 0, 0.041, 0.65, stripe, false);
    }
    // West (8: x-)
    if (mask & 8) {
      this.addBox(group, 0.42, 0.075, 1.24, -0.79, 0.038, 0, asphalt, false);
      this.addBox(group, 0.45, 0.08, 0.08, -0.65, 0.041, 0, stripe, false);
    }
  }

  private buildResidential(group: THREE.Group, level: number, variant: number): void {
    const plotMat = this.mat('plot-r', 0x4ade80, 0.9);
    this.addBox(group, TILE_SIZE * 0.92, 0.04, TILE_SIZE * 0.92, 0, 0.02, 0, plotMat, false);

    if (level === 0) return;

    const wallColors = [0xfef3c7, 0xfde68a, 0xe2e8f0, 0xfecdd3];
    const roofColors = [0xdc2626, 0xb45309, 0x475569, 0x0f766e];
    const wall = this.mat(`res-wall-${variant}`, wallColors[variant % 4]);
    const roof = this.mat(`res-roof-${variant}`, roofColors[variant % 4]);

    if (level === 1) {
      this.addBox(group, 1.05, 0.62, 0.95, 0, 0.35, 0, wall);
      const cone = new THREE.Mesh(this.unitCone, roof);
      cone.scale.set(1.3, 0.55, 1.2);
      cone.rotation.y = Math.PI / 4;
      cone.position.set(0, 0.92, 0);
      cone.castShadow = true;
      group.add(cone);
    } else if (level === 2) {
      this.addBox(group, 1.25, 1.35, 1.15, 0, 0.71, 0, wall);
      this.addBox(group, 1.32, 0.14, 1.22, 0, 1.44, 0, roof);
      const win = this.mat('win-warm', 0xfef08a, 0.25);
      this.addBox(group, 1.28, 0.18, 0.85, 0, 0.55, 0, win, false);
      this.addBox(group, 1.28, 0.18, 0.85, 0, 1.0, 0, win, false);
    } else {
      const towerMat = this.mat(`res-tower-${variant}`, 0xf1f5f9, 0.55, 0.1);
      this.addBox(group, 1.36, 2.35, 1.36, 0, 1.21, 0, towerMat);
      this.addBox(group, 0.95, 0.45, 0.95, 0, 2.6, 0, roof);
      const glass = this.mat('glass-res', 0x7dd3fc, 0.2, 0.25);
      this.addBox(group, 1.38, 1.8, 0.9, 0, 1.25, 0, glass, false);
      this.addBox(group, 0.9, 1.8, 1.38, 0, 1.25, 0, glass, false);
    }
  }

  private buildCommercial(group: THREE.Group, level: number, variant: number): void {
    const plotMat = this.mat('plot-c', 0x60a5fa, 0.9);
    this.addBox(group, TILE_SIZE * 0.92, 0.04, TILE_SIZE * 0.92, 0, 0.02, 0, plotMat, false);

    if (level === 0) return;

    const glass = this.mat('glass-com', 0x38bdf8, 0.18, 0.35);
    const frameColors = [0x1e293b, 0x334155, 0x1e3a8a, 0x312e81];
    const frame = this.mat(`com-frame-${variant}`, frameColors[variant % 4], 0.45, 0.25);

    if (level === 1) {
      this.addBox(group, 1.22, 0.72, 1.15, 0, 0.4, 0, frame);
      const awning = this.mat('awning', 0xef4444, 0.6);
      this.addBox(group, 1.26, 0.1, 0.3, 0, 0.52, 0.62, awning);
    } else if (level === 2) {
      this.addBox(group, 1.32, 1.65, 1.25, 0, 0.86, 0, frame);
      this.addBox(group, 1.35, 1.15, 1.0, 0, 0.95, 0, glass, false);
    } else {
      this.addBox(group, 1.4, 3.1, 1.4, 0, 1.59, 0, frame);
      this.addBox(group, 1.43, 2.7, 1.1, 0, 1.65, 0, glass, false);
      this.addBox(group, 1.1, 2.7, 1.43, 0, 1.65, 0, glass, false);
      const spire = new THREE.Mesh(this.unitCyl, this.mat('steel', 0xcbd5e1, 0.3, 0.6));
      spire.scale.set(0.1, 0.75, 0.1);
      spire.position.set(0, 3.5, 0);
      group.add(spire);
    }
  }

  private buildIndustrial(group: THREE.Group, level: number, variant: number): void {
    const plotMat = this.mat('plot-i', 0xfbbf24, 0.9);
    this.addBox(group, TILE_SIZE * 0.92, 0.04, TILE_SIZE * 0.92, 0, 0.02, 0, plotMat, false);

    if (level === 0) return;

    const brick = this.mat(`ind-brick-${variant}`, variant % 2 === 0 ? 0x9a3412 : 0x78716c, 0.88);
    const roof = this.mat('ind-roof', 0x475569, 0.7, 0.25);

    if (level === 1) {
      this.addBox(group, 1.35, 0.65, 1.2, 0, 0.36, 0, brick);
      this.addBox(group, 1.38, 0.12, 1.24, 0, 0.74, 0, roof);
    } else if (level === 2) {
      this.addBox(group, 1.45, 0.95, 1.35, 0, 0.51, 0, brick);
      this.addBox(group, 1.48, 0.12, 1.38, 0, 1.04, 0, roof);
      const stack = new THREE.Mesh(this.unitCyl, roof);
      stack.scale.set(0.24, 1.1, 0.24);
      stack.position.set(0.45, 1.4, -0.35);
      stack.castShadow = true;
      group.add(stack);
    } else {
      this.addBox(group, 1.55, 1.25, 1.5, 0, 0.66, 0, brick);
      this.addBox(group, 1.58, 0.14, 1.54, 0, 1.34, 0, roof);
      for (const sx of [-0.4, 0.4]) {
        const stack = new THREE.Mesh(this.unitCyl, roof);
        stack.scale.set(0.26, 1.45, 0.26);
        stack.position.set(sx, 1.85, -0.4);
        stack.castShadow = true;
        group.add(stack);
      }
    }
  }

  private buildPowerPlant(group: THREE.Group): void {
    const pad = this.mat('util-pad', 0x64748b, 0.85);
    const body = this.mat('power-body', 0xeab308, 0.55, 0.2);
    const stackMat = this.mat('power-stack', 0x475569, 0.7);
    const stripeMat = this.mat('power-stripe', 0xfef08a, 0.4);

    this.addBox(group, TILE_SIZE * 0.94, 0.08, TILE_SIZE * 0.94, 0, 0.04, 0, pad, false);
    this.addBox(group, 1.35, 0.85, 1.15, -0.1, 0.5, 0.15, body);
    this.addBox(group, 0.45, 0.55, 0.45, 0.55, 0.35, 0.45, stripeMat);

    for (const sx of [-0.45, 0.15]) {
      const stack = new THREE.Mesh(this.unitCyl, stackMat);
      stack.scale.set(0.32, 1.6, 0.32);
      stack.position.set(sx, 1.35, -0.35);
      stack.castShadow = true;
      group.add(stack);
    }
  }

  private buildWaterTower(group: THREE.Group): void {
    const pad = this.mat('util-pad', 0x64748b, 0.85);
    const steel = this.mat('steel', 0xcbd5e1, 0.4, 0.5);
    const tankMat = this.mat('water-tank', 0x0ea5e9, 0.35, 0.2);

    this.addBox(group, TILE_SIZE * 0.9, 0.08, TILE_SIZE * 0.9, 0, 0.04, 0, pad, false);
    // 4 support legs
    for (const [lx, lz] of [
      [-0.35, -0.35],
      [0.35, -0.35],
      [-0.35, 0.35],
      [0.35, 0.35],
    ]) {
      this.addBox(group, 0.1, 1.1, 0.1, lx, 0.62, lz, steel);
    }
    const tank = new THREE.Mesh(this.unitCyl, tankMat);
    tank.scale.set(1.05, 0.8, 1.05);
    tank.position.set(0, 1.5, 0);
    tank.castShadow = true;
    group.add(tank);

    const cap = new THREE.Mesh(this.unitCone, steel);
    cap.scale.set(1.1, 0.35, 1.1);
    cap.position.set(0, 2.05, 0);
    group.add(cap);
  }

  private buildPark(group: THREE.Group, variant: number): void {
    const lawn = this.mat('park-lawn', 0x22c55e, 0.95);
    const path = this.mat('park-path', 0xe2e8f0, 0.9);
    const trunk = this.mat('trunk', 0x78350f, 0.9);
    const leaves = this.mat('leaves', 0x15803d, 0.85);

    this.addBox(group, TILE_SIZE * 0.94, 0.06, TILE_SIZE * 0.94, 0, 0.03, 0, lawn, false);
    this.addBox(group, 0.45, 0.07, 1.6, 0, 0.035, 0, path, false);
    this.addBox(group, 1.6, 0.07, 0.45, 0, 0.035, 0, path, false);

    // Fountain in center for variant 0/2, trees around corners
    if (variant % 2 === 0) {
      const water = this.mat('fountain-water', 0x38bdf8, 0.15, 0.2);
      const ring = new THREE.Mesh(this.unitCyl, path);
      ring.scale.set(0.65, 0.18, 0.65);
      ring.position.set(0, 0.14, 0);
      group.add(ring);
      const pool = new THREE.Mesh(this.unitCyl, water);
      pool.scale.set(0.5, 0.2, 0.5);
      pool.position.set(0, 0.15, 0);
      group.add(pool);
    }

    const treeSpots = [
      [-0.55, -0.55],
      [0.55, -0.55],
      [-0.55, 0.55],
      [0.55, 0.55],
    ];
    for (const [tx, tz] of treeSpots) {
      const tMesh = new THREE.Mesh(this.unitCyl, trunk);
      tMesh.scale.set(0.12, 0.35, 0.12);
      tMesh.position.set(tx, 0.22, tz);
      tMesh.castShadow = true;
      group.add(tMesh);

      const crown = new THREE.Mesh(this.unitCone, leaves);
      crown.scale.set(0.5, 0.65, 0.5);
      crown.position.set(tx, 0.65, tz);
      crown.castShadow = true;
      group.add(crown);
    }
  }

  dispose(): void {
    this.unitBox.dispose();
    this.unitCyl.dispose();
    this.unitCone.dispose();
    for (const m of this.materials.values()) {
      m.dispose();
    }
    this.materials.clear();
  }
}
