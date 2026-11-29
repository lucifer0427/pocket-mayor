import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TILE_SIZE, type TileData } from '../sim/types';
import { TextureFactory } from './TextureFactory';

export class AssetFactory {
  private readonly texFactory = new TextureFactory();
  private readonly clayBump: THREE.CanvasTexture;
  private materials = new Map<string, THREE.MeshStandardMaterial>();
  private emissiveMats: Array<{ mat: THREE.MeshStandardMaterial; maxIntensity: number }> = [];

  private readonly clayBox = new RoundedBoxGeometry(1, 1, 1, 3, 0.14);
  private readonly softCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
  private readonly softSphere = new THREE.IcosahedronGeometry(0.5, 2);
  private readonly softCone = new THREE.ConeGeometry(0.54, 1, 10);
  private readonly ferrisRing = new THREE.TorusGeometry(0.85, 0.08, 10, 24);

  constructor() {
    this.clayBump = this.texFactory.createClayBumpTexture();
  }

  private mat(
    key: string,
    color: number,
    roughness = 0.78,
    emissive?: { color: number; maxIntensity: number },
  ): THREE.MeshStandardMaterial {
    let m = this.materials.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness: 0.0,
        bumpMap: this.clayBump,
        bumpScale: 0.018,
        emissive: emissive ? new THREE.Color(emissive.color) : new THREE.Color(0x000000),
        emissiveIntensity: 0,
      });
      this.materials.set(key, m);
      if (emissive) {
        this.emissiveMats.push({ mat: m, maxIntensity: emissive.maxIntensity });
      }
    }
    return m;
  }

  setNightIntensity(nightFactor: number): void {
    const clamped = Math.max(0, Math.min(1, nightFactor));
    for (const item of this.emissiveMats) {
      item.mat.emissiveIntensity = item.maxIntensity * clamped;
    }
  }

  createTileMesh(tile: TileData, roadMask: number): THREE.Group {
    const group = new THREE.Group();

    switch (tile.zone) {
      case 'road':
        if (tile.terrain === 'water') {
          this.buildBridge(group, roadMask);
        } else {
          this.buildRoad(group, roadMask);
        }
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
      case 'solar_plant':
        this.buildSolarPlant(group);
        break;
      case 'water_tower':
        this.buildWaterTower(group);
        break;
      case 'park':
        this.buildPark(group, tile.variant);
        break;
      case 'clinic':
        this.buildClinic(group);
        break;
      case 'school':
        this.buildSchool(group);
        break;
      case 'safety_station':
        this.buildSafetyStation(group);
        break;
      case 'ferris_wheel':
        this.buildFerrisWheel(group);
        break;
    }

    // Cute floating warning bubble sphere if missing power/water/road
    if (
      (tile.zone === 'residential' || tile.zone === 'commercial' || tile.zone === 'industrial') &&
      (!tile.powered || !tile.watered || !tile.roadAccess)
    ) {
      const badgeColor = !tile.powered ? 0xfde047 : !tile.watered ? 0x38bdf8 : 0xfb7185;
      const badge = new THREE.Mesh(
        this.softSphere,
        this.mat(`badge-${badgeColor}`, badgeColor, 0.45, { color: badgeColor, maxIntensity: 1.5 }),
      );
      badge.scale.set(0.32, 0.32, 0.32);
      badge.position.set(0, tile.level === 0 ? 0.5 : 0.95 + tile.level * 0.8, 0);
      badge.name = 'warning-badge';
      group.add(badge);
    }

    return group;
  }

  private addClayBox(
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
    const mesh = new THREE.Mesh(this.clayBox, mat);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private addClaySphere(
    parent: THREE.Group,
    sx: number,
    sy: number,
    sz: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.MeshStandardMaterial,
    castShadow = true,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.softSphere, mat);
    mesh.scale.set(sx, sy, sz);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private buildRoad(group: THREE.Group, mask: number): void {
    const asphalt = this.mat('clay-road', 0x64748b, 0.85);
    const curb = this.mat('clay-curb', 0xfef3c7, 0.82);
    const stripe = this.mat('clay-stripe', 0xffffff, 0.6);

    this.addClayBox(group, TILE_SIZE * 0.98, 0.1, TILE_SIZE * 0.98, 0, 0.04, 0, curb, false);
    this.addClayBox(group, 1.26, 0.11, 1.26, 0, 0.055, 0, asphalt, false);

    if (mask & 1) {
      this.addClayBox(group, 1.24, 0.11, 0.48, 0, 0.055, -0.76, asphalt, false);
      this.addClayBox(group, 0.1, 0.115, 0.42, 0, 0.06, -0.64, stripe, false);
    }
    if (mask & 2) {
      this.addClayBox(group, 0.48, 0.11, 1.24, 0.76, 0.055, 0, asphalt, false);
      this.addClayBox(group, 0.42, 0.115, 0.1, 0.64, 0.06, 0, stripe, false);
    }
    if (mask & 4) {
      this.addClayBox(group, 1.24, 0.11, 0.48, 0, 0.055, 0.76, asphalt, false);
      this.addClayBox(group, 0.1, 0.115, 0.42, 0, 0.06, 0.64, stripe, false);
    }
    if (mask & 8) {
      this.addClayBox(group, 0.48, 0.11, 1.24, -0.76, 0.055, 0, asphalt, false);
      this.addClayBox(group, 0.42, 0.115, 0.1, -0.64, 0.06, 0, stripe, false);
    }
  }

  private buildBridge(group: THREE.Group, mask: number): void {
    const wood = this.mat('clay-wood', 0xf59e0b, 0.8);
    const rail = this.mat('clay-cream', 0xfffbeb, 0.78);
    const pier = this.mat('clay-terracotta', 0xd97706, 0.82);

    for (const [px, pz] of [
      [-0.58, -0.58],
      [0.58, -0.58],
      [-0.58, 0.58],
      [0.58, 0.58],
    ]) {
      const p = new THREE.Mesh(this.softCyl, pier);
      p.scale.set(0.24, 0.65, 0.24);
      p.position.set(px, -0.06, pz);
      p.castShadow = true;
      group.add(p);
    }

    this.addClayBox(group, 1.54, 0.18, 1.54, 0, 0.18, 0, wood);
    if (mask & 1) this.addClayBox(group, 1.54, 0.18, 0.5, 0, 0.18, -0.75, wood);
    if (mask & 4) this.addClayBox(group, 1.54, 0.18, 0.5, 0, 0.18, 0.75, wood);
    if (mask & 2) this.addClayBox(group, 0.5, 0.18, 1.54, 0.75, 0.18, 0, wood);
    if (mask & 8) this.addClayBox(group, 0.5, 0.18, 1.54, -0.75, 0.18, 0, wood);

    if (!(mask & 8)) this.addClayBox(group, 0.12, 0.22, 1.54, -0.72, 0.34, 0, rail);
    if (!(mask & 2)) this.addClayBox(group, 0.12, 0.22, 1.54, 0.72, 0.34, 0, rail);
    if (!(mask & 1)) this.addClayBox(group, 1.54, 0.22, 0.12, 0, 0.34, -0.72, rail);
    if (!(mask & 4)) this.addClayBox(group, 1.54, 0.22, 0.12, 0, 0.34, 0.72, rail);
  }

  private buildResidential(group: THREE.Group, level: number, variant: number): void {
    const plotMat = this.mat('clay-plot-r', 0x86efac, 0.85);
    this.addClayBox(group, TILE_SIZE * 0.9, 0.08, TILE_SIZE * 0.9, 0, 0.04, 0, plotMat, false);
    if (level === 0) return;

    const wallColors = [0xfff7ed, 0xfef3c7, 0xfce7f3, 0xe0f2fe];
    const roofColors = [0xfb7185, 0xfb923c, 0x38bdf8, 0x34d399];
    const wall = this.mat(`clay-res-wall-${variant}`, wallColors[variant % 4]);
    const roof = this.mat(`clay-res-roof-${variant}`, roofColors[variant % 4], 0.72);
    const winWarm = this.mat('clay-win-warm', 0xfef08a, 0.35, { color: 0xfde047, maxIntensity: 2.0 });
    const bush = this.mat('clay-bush', 0x4ade80, 0.82);

    if (level === 1) {
      this.addClayBox(group, 1.12, 0.7, 1.02, 0, 0.4, 0, wall);
      this.addClayBox(group, 0.26, 0.38, 0.1, 0, 0.25, 0.5, this.mat('clay-door', 0xd97706));
      this.addClayBox(group, 0.24, 0.22, 1.06, -0.3, 0.44, 0, winWarm, false);
      this.addClayBox(group, 0.24, 0.22, 1.06, 0.3, 0.44, 0, winWarm, false);

      // Chunky clay roof cap
      const cone = new THREE.Mesh(this.softCone, roof);
      cone.scale.set(1.42, 0.58, 1.32);
      cone.rotation.y = Math.PI / 4;
      cone.position.set(0, 1.0, 0);
      cone.castShadow = true;
      group.add(cone);

      // Cute chimney + garden bush
      this.addClayBox(group, 0.2, 0.42, 0.2, 0.3, 1.1, -0.22, this.mat('clay-chimney', 0xf43f5e));
      this.addClaySphere(group, 0.34, 0.28, 0.34, -0.62, 0.2, 0.52, bush);
    } else if (level === 2) {
      this.addClayBox(group, 1.3, 1.45, 1.2, 0, 0.78, 0, wall);
      this.addClayBox(group, 1.44, 0.22, 1.34, 0, 1.56, 0, roof);
      this.addClayBox(group, 1.34, 0.2, 0.85, 0, 0.58, 0, winWarm, false);
      this.addClayBox(group, 1.34, 0.2, 0.85, 0, 1.06, 0, winWarm, false);
      this.addClayBox(group, 0.85, 0.2, 1.24, 0, 0.58, 0, winWarm, false);
      this.addClayBox(group, 0.85, 0.2, 1.24, 0, 1.06, 0, winWarm, false);
      this.addClaySphere(group, 0.32, 0.26, 0.32, 0.62, 0.2, 0.6, bush);
    } else {
      const towerMat = this.mat(`clay-res-tower-${variant}`, 0xfffbeb, 0.76);
      this.addClayBox(group, 1.42, 2.5, 1.42, 0, 1.3, 0, towerMat);
      this.addClayBox(group, 1.12, 0.42, 1.12, 0, 2.7, 0, roof);
      // Rooftop puffy clay tree
      this.addClaySphere(group, 0.42, 0.38, 0.42, 0, 3.05, 0, bush);
      for (const fy of [0.68, 1.3, 1.92]) {
        this.addClayBox(group, 1.46, 0.26, 0.92, 0, fy, 0, winWarm, false);
        this.addClayBox(group, 0.92, 0.26, 1.46, 0, fy, 0, winWarm, false);
      }
    }
  }

  private buildCommercial(group: THREE.Group, level: number, variant: number): void {
    const plotMat = this.mat('clay-plot-c', 0x93c5fd, 0.85);
    this.addClayBox(group, TILE_SIZE * 0.9, 0.08, TILE_SIZE * 0.9, 0, 0.04, 0, plotMat, false);
    if (level === 0) return;

    const glass = this.mat('clay-glass', 0x7dd3fc, 0.3, { color: 0xbae6fd, maxIntensity: 1.4 });
    const neon = this.mat(`clay-neon-${variant}`, variant % 2 === 0 ? 0xf472b6 : 0x2dd4bf, 0.4, {
      color: variant % 2 === 0 ? 0xf472b6 : 0x2dd4bf,
      maxIntensity: 2.3,
    });
    const shopColors = [0x60a5fa, 0xa78bfa, 0x38bdf8, 0xf472b6];
    const body = this.mat(`clay-com-${variant}`, shopColors[variant % 4], 0.75);

    if (level === 1) {
      this.addClayBox(group, 1.28, 0.82, 1.18, 0, 0.46, 0, body);
      this.addClayBox(group, 1.32, 0.16, 0.38, 0, 0.56, 0.62, this.mat('clay-awning', 0xfb7185));
      this.addClayBox(group, 0.8, 0.18, 0.12, 0, 0.82, 0.58, neon, false);
    } else if (level === 2) {
      this.addClayBox(group, 1.38, 1.78, 1.28, 0, 0.94, 0, body);
      this.addClayBox(group, 1.42, 1.15, 1.0, 0, 0.98, 0, glass, false);
      this.addClayBox(group, 0.9, 0.2, 0.12, 0, 1.72, 0.64, neon, false);
    } else {
      this.addClayBox(group, 1.46, 3.25, 1.46, 0, 1.68, 0, body);
      this.addClayBox(group, 1.5, 2.6, 1.08, 0, 1.7, 0, glass, false);
      this.addClayBox(group, 1.08, 2.6, 1.5, 0, 1.7, 0, glass, false);
      this.addClaySphere(group, 0.34, 0.34, 0.34, 0, 3.5, 0, neon);
    }
  }

  private buildIndustrial(group: THREE.Group, level: number, variant: number): void {
    const plotMat = this.mat('clay-plot-i', 0xfde68a, 0.85);
    this.addClayBox(group, TILE_SIZE * 0.9, 0.08, TILE_SIZE * 0.9, 0, 0.04, 0, plotMat, false);
    if (level === 0) return;

    const brick = this.mat(`clay-ind-${variant}`, variant % 2 === 0 ? 0xfb923c : 0xf59e0b, 0.82);
    const roof = this.mat('clay-ind-roof', 0x64748b, 0.8);

    if (level === 1) {
      this.addClayBox(group, 1.38, 0.7, 1.24, 0, 0.4, 0, brick);
      this.addClayBox(group, 1.42, 0.18, 1.28, 0, 0.8, 0, roof);
    } else if (level === 2) {
      this.addClayBox(group, 1.48, 1.0, 1.38, 0, 0.55, 0, brick);
      this.addClayBox(group, 1.52, 0.18, 1.42, 0, 1.1, 0, roof);
      const stack = new THREE.Mesh(this.softCyl, roof);
      stack.scale.set(0.3, 1.15, 0.3);
      stack.position.set(0.42, 1.45, -0.35);
      stack.castShadow = true;
      group.add(stack);
    } else {
      this.addClayBox(group, 1.56, 1.3, 1.52, 0, 0.7, 0, brick);
      this.addClayBox(group, 1.6, 0.2, 1.56, 0, 1.4, 0, roof);
      for (const sx of [-0.4, 0.4]) {
        const stack = new THREE.Mesh(this.softCyl, roof);
        stack.scale.set(0.32, 1.45, 0.32);
        stack.position.set(sx, 1.9, -0.4);
        stack.castShadow = true;
        group.add(stack);
      }
    }
  }

  private buildPowerPlant(group: THREE.Group): void {
    const pad = this.mat('clay-pad', 0xd6d3d1, 0.85);
    const body = this.mat('clay-power', 0xfacc15, 0.75);
    const stackMat = this.mat('clay-stack', 0x64748b, 0.82);
    const glow = this.mat('clay-power-glow', 0xfef08a, 0.4, { color: 0xfde047, maxIntensity: 1.6 });

    this.addClayBox(group, TILE_SIZE * 0.92, 0.1, TILE_SIZE * 0.92, 0, 0.05, 0, pad, false);
    this.addClayBox(group, 1.38, 0.9, 1.18, -0.08, 0.52, 0.14, body);
    this.addClayBox(group, 0.46, 0.56, 0.46, 0.54, 0.36, 0.44, glow);

    for (const sx of [-0.44, 0.16]) {
      const stack = new THREE.Mesh(this.softCyl, stackMat);
      stack.scale.set(0.36, 1.6, 0.36);
      stack.position.set(sx, 1.38, -0.34);
      stack.castShadow = true;
      group.add(stack);
    }
  }

  private buildSolarPlant(group: THREE.Group): void {
    const pad = this.mat('clay-solar-pad', 0xe0f2fe, 0.82);
    const panelMat = this.mat('clay-solar-panel', 0x3b82f6, 0.45);
    const frameMat = this.mat('clay-cream', 0xfffbeb, 0.78);

    this.addClayBox(group, TILE_SIZE * 0.92, 0.1, TILE_SIZE * 0.92, 0, 0.05, 0, pad, false);
    this.addClayBox(group, 0.46, 0.44, 0.46, -0.56, 0.3, -0.52, frameMat);

    for (const pz of [-0.34, 0.38]) {
      for (const px of [-0.32, 0.42]) {
        const panel = new THREE.Mesh(this.clayBox, panelMat);
        panel.scale.set(0.66, 0.1, 0.54);
        panel.position.set(px, 0.42, pz);
        panel.rotation.x = 0.36;
        panel.castShadow = true;
        group.add(panel);
      }
    }
  }

  private buildWaterTower(group: THREE.Group): void {
    const pad = this.mat('clay-pad', 0xd6d3d1, 0.85);
    const legs = this.mat('clay-cream', 0xfffbeb, 0.78);
    const tankMat = this.mat('clay-water-tank', 0x38bdf8, 0.65);

    this.addClayBox(group, TILE_SIZE * 0.9, 0.1, TILE_SIZE * 0.9, 0, 0.05, 0, pad, false);
    for (const [lx, lz] of [
      [-0.34, -0.34],
      [0.34, -0.34],
      [-0.34, 0.34],
      [0.34, 0.34],
    ]) {
      this.addClayBox(group, 0.14, 1.12, 0.14, lx, 0.64, lz, legs);
    }
    const tank = new THREE.Mesh(this.softCyl, tankMat);
    tank.scale.set(1.12, 0.86, 1.12);
    tank.position.set(0, 1.52, 0);
    tank.castShadow = true;
    group.add(tank);

    // Cute rounded dome cap
    this.addClaySphere(group, 1.1, 0.48, 1.1, 0, 1.95, 0, legs);
  }

  private buildPark(group: THREE.Group, variant: number): void {
    const lawn = this.mat('clay-park-lawn', 0x4ade80, 0.85);
    const path = this.mat('clay-cream', 0xfffbeb, 0.82);
    const trunk = this.mat('clay-trunk', 0xb45309, 0.85);
    const leaves = this.mat('clay-bush', 0x22c55e, 0.82);

    this.addClayBox(group, TILE_SIZE * 0.92, 0.1, TILE_SIZE * 0.92, 0, 0.05, 0, lawn, false);
    this.addClayBox(group, 0.44, 0.11, 1.62, 0, 0.055, 0, path, false);
    this.addClayBox(group, 1.62, 0.11, 0.44, 0, 0.055, 0, path, false);

    if (variant % 2 === 0) {
      const water = this.mat('clay-fountain', 0x38bdf8, 0.35);
      const ring = new THREE.Mesh(this.softCyl, path);
      ring.scale.set(0.68, 0.22, 0.68);
      ring.position.set(0, 0.16, 0);
      group.add(ring);
      this.addClaySphere(group, 0.52, 0.24, 0.52, 0, 0.22, 0, water);
    }

    for (const [tx, tz] of [
      [-0.56, -0.56],
      [0.56, -0.56],
      [-0.56, 0.56],
      [0.56, 0.56],
    ]) {
      const tMesh = new THREE.Mesh(this.softCyl, trunk);
      tMesh.scale.set(0.14, 0.38, 0.14);
      tMesh.position.set(tx, 0.24, tz);
      tMesh.castShadow = true;
      group.add(tMesh);

      this.addClaySphere(group, 0.54, 0.5, 0.54, tx, 0.62, tz, leaves);
    }
  }

  private buildClinic(group: THREE.Group): void {
    const pad = this.mat('clay-cream', 0xfffbeb, 0.82);
    const white = this.mat('clay-white', 0xffffff, 0.72);
    const cross = this.mat('clay-rose', 0xfb7185, 0.5, { color: 0xfb7185, maxIntensity: 1.5 });

    this.addClayBox(group, TILE_SIZE * 0.92, 0.1, TILE_SIZE * 0.92, 0, 0.05, 0, pad, false);
    this.addClayBox(group, 1.44, 1.0, 1.28, 0, 0.56, 0, white);
    this.addClayBox(group, 0.56, 0.12, 0.2, 0, 1.1, 0, cross, false);
    this.addClayBox(group, 0.2, 0.12, 0.56, 0, 1.1, 0, cross, false);
    this.addClayBox(group, 0.42, 0.16, 0.1, 0, 0.68, 0.65, cross, false);
    this.addClayBox(group, 0.16, 0.42, 0.1, 0, 0.68, 0.65, cross, false);
  }

  private buildSchool(group: THREE.Group): void {
    const pad = this.mat('clay-cream', 0xfffbeb, 0.82);
    const body = this.mat('clay-school', 0xfbbf24, 0.76);
    const roof = this.mat('clay-school-roof', 0x8b5cf6, 0.75);
    const clock = this.mat('clay-win-warm', 0xfef08a, 0.35, { color: 0xfde047, maxIntensity: 2.0 });

    this.addClayBox(group, TILE_SIZE * 0.92, 0.1, TILE_SIZE * 0.92, 0, 0.05, 0, pad, false);
    this.addClayBox(group, 1.52, 0.9, 1.08, 0, 0.5, 0.1, body);
    this.addClayBox(group, 1.6, 0.18, 1.18, 0, 1.0, 0.1, roof);
    this.addClayBox(group, 0.5, 1.5, 0.5, 0, 0.82, -0.3, body);
    this.addClaySphere(group, 0.28, 0.28, 0.54, 0, 1.28, -0.3, clock, false);
    const spire = new THREE.Mesh(this.softCone, roof);
    spire.scale.set(0.62, 0.5, 0.62);
    spire.position.set(0, 1.78, -0.3);
    group.add(spire);
  }

  private buildSafetyStation(group: THREE.Group): void {
    const pad = this.mat('clay-pad', 0xd6d3d1, 0.85);
    const body = this.mat('clay-fire', 0xf43f5e, 0.74);
    const trim = this.mat('clay-white', 0xffffff, 0.75);
    const beacon = this.mat('clay-beacon', 0x38bdf8, 0.35, { color: 0x38bdf8, maxIntensity: 2.4 });

    this.addClayBox(group, TILE_SIZE * 0.92, 0.1, TILE_SIZE * 0.92, 0, 0.05, 0, pad, false);
    this.addClayBox(group, 1.48, 0.92, 1.28, 0, 0.52, 0, body);
    this.addClayBox(group, 1.54, 0.18, 1.34, 0, 1.02, 0, trim);
    this.addClayBox(group, 0.44, 0.5, 0.1, -0.35, 0.32, 0.64, trim, false);
    this.addClayBox(group, 0.44, 0.5, 0.1, 0.35, 0.32, 0.64, trim, false);
    this.addClaySphere(group, 0.28, 0.24, 0.28, 0, 1.2, 0, beacon);
  }

  private buildFerrisWheel(group: THREE.Group): void {
    const pad = this.mat('clay-ferris-pad', 0xfce7f3, 0.82);
    const standMat = this.mat('clay-white', 0xffffff, 0.74);
    const ringMat = this.mat('clay-ferris-ring', 0xf472b6, 0.65, { color: 0xf472b6, maxIntensity: 1.4 });

    this.addClayBox(group, TILE_SIZE * 0.94, 0.12, TILE_SIZE * 0.94, 0, 0.06, 0, pad, false);

    // A-frame clay legs
    for (const sz of [-0.36, 0.36]) {
      const leftLeg = this.addClayBox(group, 0.14, 1.65, 0.14, -0.32, 0.85, sz, standMat);
      leftLeg.rotation.z = -0.22;
      const rightLeg = this.addClayBox(group, 0.14, 1.65, 0.14, 0.32, 0.85, sz, standMat);
      rightLeg.rotation.z = 0.22;
    }

    // Rotating wheel rotor group
    const rotor = new THREE.Group();
    rotor.position.set(0, 1.55, 0);
    rotor.name = 'ferris-wheel-rotor';

    const ring = new THREE.Mesh(this.ferrisRing, ringMat);
    ring.castShadow = true;
    rotor.add(ring);

    // Spokes
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(this.softCyl, standMat);
      spoke.scale.set(0.06, 1.7, 0.06);
      spoke.rotation.z = (i * Math.PI) / 4;
      rotor.add(spoke);
    }

    // 8 colorful glowing clay gondolas
    const gondolaColors = [0xfb7185, 0xfbbf24, 0x34d399, 0x38bdf8, 0xa78bfa, 0xf472b6, 0xfb923c, 0x2dd4bf];
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const col = gondolaColors[i];
      const gMat = this.mat(`clay-gondola-${i}`, col, 0.55, { color: col, maxIntensity: 1.8 });
      const pod = new THREE.Mesh(this.softSphere, gMat);
      pod.scale.set(0.32, 0.34, 0.34);
      pod.position.set(Math.cos(angle) * 0.85, Math.sin(angle) * 0.85, 0);
      pod.castShadow = true;
      rotor.add(pod);
    }

    group.add(rotor);
  }

  dispose(): void {
    this.texFactory.dispose();
    this.clayBox.dispose();
    this.softCyl.dispose();
    this.softSphere.dispose();
    this.softCone.dispose();
    this.ferrisRing.dispose();
    for (const m of this.materials.values()) {
      m.dispose();
    }
    this.materials.clear();
  }
}
