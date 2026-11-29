import * as THREE from 'three';
import { CityGrid } from '../sim/CityGrid';
import { Simulation } from '../sim/Simulation';
import { GRID_SIZE, type OverlayMode, TILE_SIZE, type TileData, type ToolType } from '../sim/types';
import { AssetFactory } from './AssetFactory';
import { CameraRig } from './CameraRig';
import { VehicleRenderer } from './VehicleRenderer';

export class CityRenderer {
  private readonly container: HTMLElement;
  private readonly sim: Simulation;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly cameraRig: CameraRig;
  private readonly assetFactory = new AssetFactory();
  private readonly vehicles = new VehicleRenderer();
  private readonly tileRoot = new THREE.Group();
  private readonly overlayRoot = new THREE.Group();
  private readonly tileMeshes = new Map<number, THREE.Group>();
  private readonly overlayMeshes: THREE.Mesh[] = [];

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly ghostMesh: THREE.Mesh;

  private activeTool: ToolType = 'road';
  private overlayMode: OverlayMode = 'normal';
  private hoveredTile: { x: number; z: number } | null = null;
  private isPainting = false;
  private isPanning = false;
  private isOrbiting = false;
  private lastPointer = { x: 0, y: 0 };
  private lastPaintedKey = '';

  onTileAction?: (x: number, z: number, tool: ToolType) => void;
  onInspectTile?: (tile: TileData | null) => void;

  constructor(container: HTMLElement, sim: Simulation) {
    this.container = container;
    this.sim = sim;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcce7f8);
    this.scene.fog = new THREE.Fog(0xcce7f8, 55, 135);

    this.cameraRig = new CameraRig(width / height);

    this.setupLights();
    this.setupGround();

    this.scene.add(this.tileRoot);
    this.scene.add(this.overlayRoot);
    this.scene.add(this.vehicles.mesh);

    const ghostGeom = new THREE.BoxGeometry(TILE_SIZE * 0.96, 0.2, TILE_SIZE * 0.96);
    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.ghostMesh = new THREE.Mesh(ghostGeom, ghostMat);
    this.ghostMesh.position.y = 0.12;
    this.ghostMesh.visible = false;
    this.scene.add(this.ghostMesh);

    this.setupOverlayGrid();
    this.bindEvents();
    this.syncGrid();
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x65a30d, 0.85);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfffbeb, 1.85);
    sun.position.set(28, 42, 22);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 110;
    const d = 38;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
  }

  private setupGround(): void {
    const mapSpan = GRID_SIZE * TILE_SIZE;
    // Outer island apron
    const apronGeom = new THREE.BoxGeometry(mapSpan + 16, 1.5, mapSpan + 16);
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 0.95 });
    const apron = new THREE.Mesh(apronGeom, apronMat);
    apron.position.y = -0.82;
    apron.receiveShadow = true;
    this.scene.add(apron);

    // Playable grass board
    const boardGeom = new THREE.PlaneGeometry(mapSpan, mapSpan);
    const boardMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.95 });
    const board = new THREE.Mesh(boardGeom, boardMat);
    board.rotation.x = -Math.PI / 2;
    board.receiveShadow = true;
    this.scene.add(board);

    const gridHelper = new THREE.GridHelper(mapSpan, GRID_SIZE, 0x4d7c0f, 0x4d7c0f);
    gridHelper.position.y = 0.01;
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.25;
    this.scene.add(gridHelper);
  }

  private setupOverlayGrid(): void {
    const geom = new THREE.PlaneGeometry(TILE_SIZE * 0.94, TILE_SIZE * 0.94);
    for (const tile of this.sim.grid.tiles) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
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

  syncGrid(): void {
    for (const tile of this.sim.grid.tiles) {
      const idx = this.sim.grid.index(tile.x, tile.z);
      const prev = this.tileMeshes.get(idx);
      if (prev) {
        this.tileRoot.remove(prev);
        this.tileMeshes.delete(idx);
      }
      if (tile.zone !== 'none') {
        const mask = tile.zone === 'road' ? this.sim.grid.getRoadMask(tile.x, tile.z) : 0;
        const group = this.assetFactory.createTileMesh(tile, mask);
        const { wx, wz } = CityGrid.gridToWorld(tile.x, tile.z, this.sim.grid.size);
        group.position.set(wx, 0, wz);
        this.tileRoot.add(group);
        this.tileMeshes.set(idx, group);
      }
    }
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
        mat.color.setHex(tile.powered ? 0xfacc15 : 0x334155);
        mat.opacity = tile.powered ? 0.52 : 0.2;
      } else if (this.overlayMode === 'water') {
        mat.color.setHex(tile.watered ? 0x38bdf8 : 0x334155);
        mat.opacity = tile.watered ? 0.52 : 0.2;
      } else if (this.overlayMode === 'desirability') {
        const ratio = tile.desirability / 100;
        mat.color.setRGB(1 - ratio, ratio, 0.2);
        mat.opacity = 0.45;
      }
    }
  }

  private updateGhost(): void {
    if (!this.hoveredTile) {
      this.ghostMesh.visible = false;
      return;
    }
    const { x, z } = this.hoveredTile;
    const { wx, wz } = CityGrid.gridToWorld(x, z, this.sim.grid.size);
    this.ghostMesh.position.set(wx, 0.12, wz);
    this.ghostMesh.visible = true;

    const mat = this.ghostMesh.material as THREE.MeshBasicMaterial;
    if (this.activeTool === 'inspect') {
      mat.color.setHex(0xf8fafc);
      mat.opacity = 0.28;
    } else {
      const check = this.sim.canPlaceTool(x, z, this.activeTool);
      mat.color.setHex(check.changed ? 0x22c55e : 0xef4444);
      mat.opacity = 0.48;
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

    dom.addEventListener('pointerdown', (e) => {
      this.lastPointer = { x: e.clientX, y: e.clientY };
      if (e.button === 2) {
        this.isOrbiting = true;
        return;
      }
      if (e.button === 1 || (e.button === 0 && this.activeTool === 'inspect')) {
        this.isPanning = true;
        if (this.activeTool === 'inspect') {
          const hit = this.pickGridTile(e.clientX, e.clientY);
          this.onInspectTile?.(hit ? this.sim.grid.getTile(hit.x, hit.z) : null);
        }
        return;
      }
      if (e.button === 0) {
        this.isPainting = true;
        this.lastPaintedKey = '';
        this.tryPaintAt(e.clientX, e.clientY);
      }
    });

    window.addEventListener('pointermove', (e) => {
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };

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
    });

    window.addEventListener('pointerup', () => {
      this.isPainting = false;
      this.isPanning = false;
      this.isOrbiting = false;
      this.lastPaintedKey = '';
    });

    dom.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.cameraRig.zoomByDelta(e.deltaY);
      },
      { passive: false },
    );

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
  };

  render(dt: number, elapsedTime: number): void {
    this.cameraRig.update(dt);
    this.vehicles.update(dt, this.sim.grid);

    // Gentle bob animation for utility warning badges
    const bob = Math.sin(elapsedTime * 4) * 0.08;
    for (const group of this.tileMeshes.values()) {
      const badge = group.getObjectByName('warning-badge');
      if (badge) {
        badge.rotation.y = elapsedTime * 2;
        badge.position.y += bob * dt * 2;
      }
    }

    this.renderer.render(this.scene, this.cameraRig.camera);
  }

  dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.assetFactory.dispose();
    this.vehicles.dispose();
    this.renderer.dispose();
  }
}
