import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { CityGrid } from '../sim/CityGrid';
import { Simulation } from '../sim/Simulation';
import {
  GRID_SIZE,
  type OverlayMode,
  TILE_SIZE,
  TOOL_MAP,
  type TileData,
  type TimeOfDayMode,
  type ToolType,
} from '../sim/types';
import { AssetFactory } from './AssetFactory';
import { CameraRig } from './CameraRig';
import { EnvironmentRenderer } from './EnvironmentRenderer';
import { VehicleRenderer } from './VehicleRenderer';

const SKY_DAY = new THREE.Color(0xdbeafe);
const SKY_SUNSET = new THREE.Color(0xfed7aa);
const SKY_NIGHT = new THREE.Color(0x1e293b);

export class CityRenderer {
  private readonly container: HTMLElement;
  private readonly sim: Simulation;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly cameraRig: CameraRig;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly pmremGen: THREE.PMREMGenerator;
  private readonly envRT: THREE.WebGLRenderTarget;

  private readonly assetFactory = new AssetFactory();
  private readonly env = new EnvironmentRenderer(GRID_SIZE);
  private readonly vehicles = new VehicleRenderer();
  private readonly tileRoot = new THREE.Group();
  private readonly overlayRoot = new THREE.Group();
  private readonly tileMeshes = new Map<number, THREE.Group>();
  private readonly tileSignature = new Map<number, string>();
  private readonly jellyAnimations = new Map<THREE.Group, number>();
  private readonly overlayMeshes: THREE.Mesh[] = [];

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly ghostMesh: THREE.Mesh;
  private readonly radiusRing: THREE.Mesh;

  private activeTool: ToolType = 'road';
  private overlayMode: OverlayMode = 'normal';
  private timeMode: TimeOfDayMode = 'auto';
  private hoveredTile: { x: number; z: number } | null = null;
  private isPainting = false;
  private isPanning = false;
  private isOrbiting = false;
  private lastPointer = { x: 0, y: 0 };
  private lastPaintedKey = '';
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly cleanupListeners: Array<() => void> = [];

  onTileAction?: (x: number, z: number, tool: ToolType) => void;
  onInspectTile?: (tile: TileData | null) => void;

  constructor(container: HTMLElement, sim: Simulation) {
    this.container = container;
    this.sim = sim;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouchDevice ? 1.5 : 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = SKY_DAY.clone();
    this.scene.fog = new THREE.Fog(SKY_DAY.getHex(), 62, 150);

    // Soft studio lighting environment for tactile polymer clay surfaces
    this.pmremGen = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmremGen.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.42;
    roomEnv.dispose();

    this.cameraRig = new CameraRig(width / height);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.cameraRig.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.25, 0.45, 0.88);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.setupLights(isTouchDevice ? 1024 : 2048);
    this.setupDioramaBase();

    this.scene.add(this.env.group);
    this.scene.add(this.tileRoot);
    this.scene.add(this.overlayRoot);
    this.scene.add(this.vehicles.mesh);

    const ghostGeom = new RoundedBoxGeometry(TILE_SIZE * 0.94, 0.24, TILE_SIZE * 0.94, 3, 0.08);
    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.ghostMesh = new THREE.Mesh(ghostGeom, ghostMat);
    this.ghostMesh.position.y = 0.14;
    this.ghostMesh.visible = false;
    this.scene.add(this.ghostMesh);
    this.disposables.push(ghostGeom, ghostMat);

    const ringGeom = new THREE.RingGeometry(0.92, 1.0, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.radiusRing = new THREE.Mesh(ringGeom, ringMat);
    this.radiusRing.rotation.x = -Math.PI / 2;
    this.radiusRing.position.y = 0.08;
    this.radiusRing.visible = false;
    this.scene.add(this.radiusRing);
    this.disposables.push(ringGeom, ringMat);

    this.setupOverlayGrid();
    this.bindEvents();
    this.syncGrid();
  }

  private setupLights(shadowSize: number): void {
    this.hemiLight = new THREE.HemisphereLight(0xfffbeb, 0x86efac, 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7ed, 1.65);
    this.sunLight.position.set(28, 42, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 115;
    const d = 32;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  private setupDioramaBase(): void {
    const mapSpan = GRID_SIZE * TILE_SIZE;
    // Double-layered rounded clay toy diorama base (caramel terracotta soil + pastel trim)
    const rimGeom = new RoundedBoxGeometry(mapSpan + 6, 0.7, mapSpan + 6, 3, 0.25);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x86d96c, roughness: 0.85, metalness: 0 });
    const rim = new THREE.Mesh(rimGeom, rimMat);
    rim.position.y = -0.68;
    rim.receiveShadow = true;
    this.scene.add(rim);

    const earthGeom = new RoundedBoxGeometry(mapSpan + 8, 2.2, mapSpan + 8, 3, 0.45);
    const earthMat = new THREE.MeshStandardMaterial({ color: 0xd99b66, roughness: 0.88, metalness: 0 });
    const earth = new THREE.Mesh(earthGeom, earthMat);
    earth.position.y = -1.95;
    earth.receiveShadow = true;
    this.scene.add(earth);

    const gridHelper = new THREE.GridHelper(mapSpan, GRID_SIZE, 0x1e293b, 0x1e293b);
    gridHelper.position.y = 0.025;
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.06;
    this.scene.add(gridHelper);
    this.disposables.push(rimGeom, rimMat, earthGeom, earthMat, gridHelper);
  }

  private setupOverlayGrid(): void {
    const geom = new THREE.PlaneGeometry(TILE_SIZE * 0.94, TILE_SIZE * 0.94);
    this.disposables.push(geom);
    for (const tile of this.sim.grid.tiles) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      this.disposables.push(mat);
      const mesh = new THREE.Mesh(geom, mat);
      const { wx, wz } = CityGrid.gridToWorld(tile.x, tile.z, this.sim.grid.size);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(wx, 0.06, wz);
      mesh.visible = false;
      this.overlayRoot.add(mesh);
      this.overlayMeshes.push(mesh);
    }
  }

  setTool(tool: ToolType): void {
    this.activeTool = tool;
    this.updateGhost();
  }

  setOverlay(mode: OverlayMode): void {
    this.overlayMode = mode;
    this.updateOverlays();
  }

  setTimeMode(mode: TimeOfDayMode): void {
    this.timeMode = mode;
  }

  celebrateAtTile(x: number, z: number): void {
    const { wx, wz } = CityGrid.gridToWorld(x, z, this.sim.grid.size);
    this.env.spawnConfetti(wx, wz, 24);
  }

  celebrateCenter(): void {
    const t = this.cameraRig.getTarget();
    this.env.spawnConfetti(t.x, t.z, 32);
  }

  bounceTile(x: number, z: number): void {
    const idx = this.sim.grid.index(x, z);
    const group = this.tileMeshes.get(idx);
    if (group) {
      this.jellyAnimations.set(group, 0);
    }
  }

  syncGrid(): void {
    for (const tile of this.sim.grid.tiles) {
      const idx = this.sim.grid.index(tile.x, tile.z);
      const mask = tile.zone === 'road' ? this.sim.grid.getRoadMask(tile.x, tile.z) : 0;
      const warn = !tile.powered || !tile.watered || !tile.roadAccess;
      const sig = `${tile.terrain}:${tile.zone}:${tile.level}:${mask}:${warn}`;

      if (this.tileSignature.get(idx) === sig) {
        continue;
      }
      this.tileSignature.set(idx, sig);

      const prev = this.tileMeshes.get(idx);
      if (prev) {
        this.jellyAnimations.delete(prev);
        this.tileRoot.remove(prev);
        this.tileMeshes.delete(idx);
      }

      if (tile.zone !== 'none') {
        const group = this.assetFactory.createTileMesh(tile, mask);
        const { wx, wz } = CityGrid.gridToWorld(tile.x, tile.z, this.sim.grid.size);
        group.position.set(wx, 0, wz);
        if (tile.zone !== 'road') {
          this.jellyAnimations.set(group, 0);
        }
        this.tileRoot.add(group);
        this.tileMeshes.set(idx, group);
      }
    }

    this.env.syncTerrainAndProps(this.sim.grid);
    this.vehicles.syncRoads(this.sim.grid);
    this.updateOverlays();
    this.updateGhost();
  }

  private updateOverlays(): void {
    const show = this.overlayMode !== 'normal';
    for (let i = 0; i < this.sim.grid.tiles.length; i++) {
      const mesh = this.overlayMeshes[i];
      if (!show) {
        mesh.visible = false;
        continue;
      }
      const tile = this.sim.grid.tiles[i];
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mesh.visible = true;

      if (this.overlayMode === 'power') {
        mat.color.setHex(tile.powered ? 0xfde047 : 0x475569);
        mat.opacity = tile.powered ? 0.52 : 0.2;
      } else if (this.overlayMode === 'water') {
        mat.color.setHex(tile.watered ? 0x38bdf8 : 0x475569);
        mat.opacity = tile.watered ? 0.52 : 0.2;
      } else if (this.overlayMode === 'desirability') {
        const ratio = tile.desirability / 100;
        mat.color.setRGB(1 - ratio, ratio, 0.25);
        mat.opacity = 0.45;
      } else if (this.overlayMode === 'services') {
        const ratio = tile.serviceScore / 100;
        mat.color.setRGB(0.25, 0.4 + ratio * 0.6, 0.98);
        mat.opacity = tile.serviceScore > 0 ? 0.55 : 0.16;
      } else if (this.overlayMode === 'pollution') {
        const ratio = tile.pollution / 100;
        mat.color.setRGB(0.35 + ratio * 0.65, 0.25 * (1 - ratio), 0.15);
        mat.opacity = tile.pollution > 0 ? 0.55 : 0.12;
      }
    }
  }

  private updateGhost(): void {
    if (!this.hoveredTile) {
      this.ghostMesh.visible = false;
      this.radiusRing.visible = false;
      return;
    }
    const { x, z } = this.hoveredTile;
    const { wx, wz } = CityGrid.gridToWorld(x, z, this.sim.grid.size);
    this.ghostMesh.position.set(wx, 0.14, wz);
    this.ghostMesh.visible = true;

    const meta = TOOL_MAP[this.activeTool];
    if (meta.radius) {
      const worldRadius = meta.radius * TILE_SIZE;
      this.radiusRing.scale.set(worldRadius, worldRadius, 1);
      this.radiusRing.position.set(wx, 0.08, wz);
      (this.radiusRing.material as THREE.MeshBasicMaterial).color.set(meta.accent);
      this.radiusRing.visible = true;
    } else {
      this.radiusRing.visible = false;
    }

    const mat = this.ghostMesh.material as THREE.MeshBasicMaterial;
    if (this.activeTool === 'inspect') {
      mat.color.setHex(0xffffff);
      mat.opacity = 0.3;
    } else {
      const check = this.sim.canPlaceTool(x, z, this.activeTool);
      mat.color.setHex(check.changed ? 0x34d399 : 0xfb7185);
      mat.opacity = 0.5;
    }
  }

  private pickGridTile(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.cameraRig.camera);

    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      return null;
    }
    const coords = CityGrid.worldToGrid(hit.x, hit.z, this.sim.grid.size);
    if (!this.sim.grid.inBounds(coords.x, coords.z)) return null;
    return coords;
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener('contextmenu', (e) => e.preventDefault());

    let downPos = { x: 0, y: 0 };
    let movedDistance = 0;
    let multiTouchActive = false;
    let pendingTouchPaintTimer: number | undefined;

    const clearPendingTouch = () => {
      if (pendingTouchPaintTimer !== undefined) {
        window.clearTimeout(pendingTouchPaintTimer);
        pendingTouchPaintTimer = undefined;
      }
    };

    dom.addEventListener('pointerdown', (e) => {
      this.lastPointer = { x: e.clientX, y: e.clientY };
      downPos = { x: e.clientX, y: e.clientY };
      movedDistance = 0;

      if (e.button === 2) {
        this.isOrbiting = true;
        return;
      }
      if (e.button === 1 || (e.button === 0 && this.activeTool === 'inspect')) {
        this.isPanning = true;
        return;
      }
      if (e.button === 0) {
        if (multiTouchActive) return;
        this.lastPaintedKey = '';
        if (e.pointerType === 'touch') {
          // Slight grace period so two-finger gestures never accidentally place a building
          const cx = e.clientX;
          const cy = e.clientY;
          clearPendingTouch();
          pendingTouchPaintTimer = window.setTimeout(() => {
            pendingTouchPaintTimer = undefined;
            if (!multiTouchActive) {
              this.isPainting = true;
              this.tryPaintAt(cx, cy);
            }
          }, 60);
        } else {
          this.isPainting = true;
          this.tryPaintAt(e.clientX, e.clientY);
        }
      }
    });

    const onPointerMove = (e: PointerEvent) => {
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      movedDistance += Math.hypot(dx, dy);

      if (multiTouchActive) return;

      if (this.isOrbiting) {
        this.cameraRig.orbitByDelta(dx);
        return;
      }
      if (this.isPanning) {
        this.cameraRig.panByScreenDelta(dx, dy);
        return;
      }

      if (e.target === dom) {
        this.hoveredTile = this.pickGridTile(e.clientX, e.clientY);
        this.updateGhost();
        if (this.isPainting) {
          this.tryPaintAt(e.clientX, e.clientY);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      // If user tapped quickly on touch before 60ms timer fired, place once!
      if (pendingTouchPaintTimer !== undefined && !multiTouchActive && movedDistance < 14) {
        clearPendingTouch();
        this.tryPaintAt(downPos.x, downPos.y);
      } else {
        clearPendingTouch();
      }

      // Clean tap in inspect mode opens inspector & bounces building
      if (this.isPanning && this.activeTool === 'inspect' && movedDistance < 12 && e.target === dom) {
        const hit = this.pickGridTile(e.clientX, e.clientY);
        if (hit) this.bounceTile(hit.x, hit.z);
        this.onInspectTile?.(hit ? this.sim.grid.getTile(hit.x, hit.z) : null);
      }

      this.isPainting = false;
      this.isPanning = false;
      this.isOrbiting = false;
      this.lastPaintedKey = '';
    };

    const onPointerCancel = () => {
      clearPendingTouch();
      this.isPainting = false;
      this.isPanning = false;
      this.isOrbiting = false;
      multiTouchActive = false;
      this.lastPaintedKey = '';
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    this.cleanupListeners.push(
      () => window.removeEventListener('pointermove', onPointerMove),
      () => window.removeEventListener('pointerup', onPointerUp),
      () => window.removeEventListener('pointercancel', onPointerCancel),
    );

    dom.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.cameraRig.zoomByDelta(e.deltaY);
      },
      { passive: false },
    );

    let lastPinchDist = 0;
    let lastPinchAngle = 0;
    let lastTouchCenter: { x: number; y: number } | null = null;

    dom.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length >= 2) {
          multiTouchActive = true;
          this.isPainting = false;
          this.isPanning = false;
          clearPendingTouch();
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          lastPinchDist = Math.hypot(dx, dy);
          lastPinchAngle = Math.atan2(dy, dx);
          lastTouchCenter = {
            x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
            y: (e.touches[0].clientY + e.touches[1].clientY) / 2,
          };
        }
      },
      { passive: true },
    );

    dom.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length >= 2 && lastTouchCenter) {
          e.preventDefault();
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          const dist = Math.hypot(dx, dy);
          const angle = Math.atan2(dy, dx);
          const center = {
            x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
            y: (e.touches[0].clientY + e.touches[1].clientY) / 2,
          };

          // Pinch zoom
          this.cameraRig.zoomByDelta((lastPinchDist - dist) * 2.4);
          // Two-finger pan
          this.cameraRig.panByScreenDelta(center.x - lastTouchCenter.x, center.y - lastTouchCenter.y);
          // Two-finger twist rotate (normalize wrap-around at +/- PI)
          let dAngle = angle - lastPinchAngle;
          if (dAngle > Math.PI) dAngle -= Math.PI * 2;
          if (dAngle < -Math.PI) dAngle += Math.PI * 2;
          if (Math.abs(dAngle) > 0.005) {
            this.cameraRig.orbitByDelta(-dAngle * 140);
          }

          lastPinchDist = dist;
          lastPinchAngle = angle;
          lastTouchCenter = center;
        }
      },
      { passive: false },
    );

    dom.addEventListener('touchend', (e) => {
      if (e.touches.length < 2) {
        lastPinchDist = 0;
        lastTouchCenter = null;
        if (e.touches.length === 0) {
          multiTouchActive = false;
        }
      }
    });

    window.addEventListener('resize', this.handleResize);
  }

  private tryPaintAt(clientX: number, clientY: number): void {
    const hit = this.pickGridTile(clientX, clientY);
    if (!hit) return;
    const key = `${hit.x},${hit.z}`;
    if (key === this.lastPaintedKey) return;
    this.lastPaintedKey = key;
    this.onTileAction?.(hit.x, hit.z, this.activeTool);
  }

  private handleResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.cameraRig.setAspect(width / height);
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.bloomPass.resolution.set(width, height);
  };

  private updateDayNight(elapsedTime: number): void {
    let phase = 0;
    if (this.timeMode === 'day') {
      phase = 0;
    } else if (this.timeMode === 'sunset') {
      phase = 0.5;
    } else if (this.timeMode === 'night') {
      phase = 1;
    } else {
      phase = (Math.sin(elapsedTime * ((Math.PI * 2) / 90) - Math.PI / 2) + 1) * 0.5;
    }

    const sky = this.scene.background as THREE.Color;
    if (phase < 0.5) {
      sky.lerpColors(SKY_DAY, SKY_SUNSET, phase * 2);
    } else {
      sky.lerpColors(SKY_SUNSET, SKY_NIGHT, (phase - 0.5) * 2);
    }
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(sky);
    }

    const nightFactor = Math.max(0, (phase - 0.35) / 0.65);
    this.assetFactory.setNightIntensity(nightFactor);
    this.env.setNightIntensity(nightFactor);
    this.scene.environmentIntensity = 0.28 - nightFactor * 0.18;
    this.bloomPass.strength = 0.12 + nightFactor * 0.34;

    this.sunLight.intensity = 1.48 - nightFactor * 1.12;
    this.sunLight.color.lerpColors(
      new THREE.Color(0xfff7ed),
      phase < 0.6 ? new THREE.Color(0xfdba74) : new THREE.Color(0x93c5fd),
      phase,
    );
    this.hemiLight.intensity = 0.72 - nightFactor * 0.4;

    const target = this.cameraRig.getTarget();
    const angle = 0.6 + phase * 1.1;
    this.sunLight.position.set(
      target.x + Math.cos(angle) * 34,
      44 - phase * 18,
      target.z + Math.sin(angle) * 28,
    );
    this.sunLight.target.position.copy(target);
  }

  render(dt: number, elapsedTime: number): void {
    this.cameraRig.update(dt);
    this.updateDayNight(elapsedTime);
    this.env.update(dt, elapsedTime, GRID_SIZE * TILE_SIZE);
    this.vehicles.update(dt, this.sim.grid);

    // Squash & Stretch clay jelly bounce animation
    const safeDt = Math.max(0.001, dt);
    for (const [group, progress] of Array.from(this.jellyAnimations.entries())) {
      const next = Math.min(1, progress + safeDt * 3.2);
      const decay = Math.exp(-4.5 * next);
      const wobble = Math.sin(next * Math.PI * 3.5) * decay;
      const sy = Math.max(0.5, 1 + wobble * 0.3);
      const sxz = Math.max(0.6, 1 - wobble * 0.2);
      group.scale.set(sxz, sy, sxz);
      if (next >= 1) {
        group.scale.set(1, 1, 1);
        this.jellyAnimations.delete(group);
      } else {
        this.jellyAnimations.set(group, next);
      }
    }

    // Rotate Ferris Wheels & bob warning bubbles
    for (const group of this.tileMeshes.values()) {
      const rotor = group.getObjectByName('ferris-wheel-rotor');
      if (rotor) {
        rotor.rotation.z = elapsedTime * 0.6;
      }
      const badge = group.getObjectByName('warning-badge');
      if (badge) {
        badge.position.y += Math.sin(elapsedTime * 4) * dt * 0.15;
      }
    }

    this.composer.render();
  }

  dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    for (const off of this.cleanupListeners) off();
    for (const d of this.disposables) d.dispose();
    this.assetFactory.dispose();
    this.env.dispose();
    this.vehicles.dispose();
    this.envRT.dispose();
    this.pmremGen.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
