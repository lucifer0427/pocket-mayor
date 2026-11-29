import * as THREE from 'three';

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  private target = new THREE.Vector3(0, 0, 0);
  private desiredTarget = new THREE.Vector3(0, 0, 0);
  private yaw = Math.PI / 4;
  private desiredYaw = Math.PI / 4;
  private pitch = 0.72; // ~41 degrees
  private distance = 36;
  private desiredDistance = 36;

  private keys = new Set<string>();
  private readonly minDistance = 12;
  private readonly maxDistance = 75;
  private readonly boundLimit = 34;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.5, 250);
    this.applyTransform();
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  reset(): void {
    this.desiredTarget.set(0, 0, 0);
    this.desiredYaw = Math.PI / 4;
    this.desiredDistance = 36;
  }

  getTarget(): THREE.Vector3 {
    return this.target;
  }

  panByScreenDelta(dx: number, dy: number): void {
    const panSpeed = this.distance * 0.0018;
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    this.desiredTarget.addScaledVector(right, -dx * panSpeed);
    this.desiredTarget.addScaledVector(forward, dy * panSpeed);
    this.clampTarget();
  }

  orbitByDelta(dx: number): void {
    this.desiredYaw -= dx * 0.006;
  }

  zoomByDelta(deltaY: number): void {
    this.desiredDistance = Math.max(
      this.minDistance,
      Math.min(this.maxDistance, this.desiredDistance + deltaY * 0.03),
    );
  }

  onKeyDown(code: string): void {
    this.keys.add(code);
  }

  onKeyUp(code: string): void {
    this.keys.delete(code);
  }

  update(dt: number): void {
    const moveSpeed = this.distance * 0.85 * dt;
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) {
      this.desiredTarget.addScaledVector(forward, moveSpeed);
    }
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) {
      this.desiredTarget.addScaledVector(forward, -moveSpeed);
    }
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) {
      this.desiredTarget.addScaledVector(right, -moveSpeed);
    }
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) {
      this.desiredTarget.addScaledVector(right, moveSpeed);
    }
    if (this.keys.has('KeyE')) {
      this.desiredYaw -= 1.6 * dt;
    }

    this.clampTarget();

    const damp = 1 - Math.exp(-10 * dt);
    this.target.lerp(this.desiredTarget, damp);
    this.yaw += (this.desiredYaw - this.yaw) * damp;
    this.distance += (this.desiredDistance - this.distance) * damp;

    this.applyTransform();
  }

  private clampTarget(): void {
    this.desiredTarget.x = Math.max(-this.boundLimit, Math.min(this.boundLimit, this.desiredTarget.x));
    this.desiredTarget.z = Math.max(-this.boundLimit, Math.min(this.boundLimit, this.desiredTarget.z));
  }

  private applyTransform(): void {
    const horiz = Math.cos(this.pitch) * this.distance;
    const vert = Math.sin(this.pitch) * this.distance;
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * horiz,
      this.target.y + vert,
      this.target.z + Math.cos(this.yaw) * horiz,
    );
    this.camera.lookAt(this.target);
  }
}
