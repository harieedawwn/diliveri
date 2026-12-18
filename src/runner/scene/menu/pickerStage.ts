// Character select staging: both couriers stand on the road where the walk stopped. The previewed one stands
// centre-front in its pose clip (Navy also with happy eyes), the other a step back and aside, dimmed. A new preview
// swaps them with a short walk (<= 0.8 s) while the camera look follows the front courier. No allocations per frame.
import * as THREE from 'three';
import type { CourierModelId } from '../../../character/models';
import { MENU_PICKER } from '../../config/menuTuning';
import { dampScalar, wrapAnglePi } from '../../core/math';
import { distanceForShare, easeInOut } from './menuPlan';

export interface Placed { x: number; z: number; yaw: number; clip: 'pose' | 'idle' | 'walk'; dim: number; happy: number }

const other = (g: CourierModelId): CourierModelId => (g === 'female' ? 'male' : 'female');

export class PickerStage {
  readonly pos = new THREE.Vector3();
  readonly look = new THREE.Vector3();
  readonly out: Record<CourierModelId, Placed> = {
    female: { x: 0, z: 0, yaw: 0, clip: 'pose', dim: 1, happy: 0 },
    male: { x: 0, z: 0, yaw: 0, clip: 'idle', dim: 1, happy: 0 },
  };
  front: CourierModelId = 'female';
  private ax = 0; private az = 0; private bx = 0; private bz = 0; // front spot A, back spot B
  private fx = 0; private fz = 1; // camera direction from A (unit, ground)
  private swapT = 1;
  private lookX = 0; private lookZ = 0;

  /** Stage around spot (x, z); the camera stands along `yaw` from it. `front` = the courier already standing there. */
  setup(x: number, z: number, yaw: number, front: CourierModelId, vFov: number, aspect: number): void {
    this.ax = x; this.az = z; this.front = front; this.swapT = 1;
    this.fx = Math.sin(yaw); this.fz = Math.cos(yaw);
    const rx = -this.fz, rz = this.fx;
    // aside: as far as the screen width allows at the back courier's depth (portrait is narrow)
    const depth = distanceForShare(vFov, MENU_PICKER.courierHeight, MENU_PICKER.screenShare) + MENU_PICKER.backStep;
    const aside = Math.min(MENU_PICKER.aside, depth * Math.tan((vFov * Math.PI) / 360) * aspect * MENU_PICKER.asideOfHalfWidth);
    this.bx = x - this.fx * MENU_PICKER.backStep + rx * aside;
    this.bz = z - this.fz * MENU_PICKER.backStep + rz * aside;
    this.lookX = x; this.lookZ = z;
  }

  /** Previewed courier changed: start the swap walk. */
  preview(g: CourierModelId): void {
    if (g === this.front) return;
    this.front = g;
    this.swapT = this.swapT < 1 ? 1 - this.swapT : 0; // reversing mid-swap continues from where they are
  }

  get swapping(): boolean { return this.swapT < 1; }

  update(dt: number, vFov: number): void {
    if (this.swapT < 1) this.swapT = Math.min(1, this.swapT + dt / MENU_PICKER.swap);
    const e = easeInOut(this.swapT), camYaw = Math.atan2(this.fx, this.fz);
    const walking = this.swapT < 1;
    const f = this.out[this.front], b = this.out[other(this.front)];
    // front courier: B -> A; back courier: A -> B (on a slight arc so they pass side by side, not through)
    const arc = Math.sin(Math.PI * e) * 0.45, rx = -this.fz, rz = this.fx;
    f.x = this.bx + (this.ax - this.bx) * e - rx * arc; f.z = this.bz + (this.az - this.bz) * e - rz * arc;
    b.x = this.ax + (this.bx - this.ax) * e + rx * arc; b.z = this.az + (this.bz - this.az) * e + rz * arc;
    const turn = Math.sin(Math.PI * Math.min(1, this.swapT * 1.15)); // face the walk, then the camera again
    f.yaw = camYaw + wrapAnglePi(Math.atan2(this.ax - this.bx, this.az - this.bz) - camYaw) * (walking ? turn : 0);
    b.yaw = camYaw + wrapAnglePi(Math.atan2(this.bx - this.ax, this.bz - this.az) - camYaw) * (walking ? turn : 0);
    f.clip = walking ? 'walk' : 'pose'; b.clip = walking ? 'walk' : 'idle';
    f.dim = 1 - (1 - MENU_PICKER.dim) * (1 - e); b.dim = 1 - (1 - MENU_PICKER.dim) * e;
    f.happy = walking ? 0 : MENU_PICKER.happyEyes; b.happy = 0;
    // camera: in front of spot A at the picker share, look follows the front courier
    const D = distanceForShare(vFov, MENU_PICKER.courierHeight, MENU_PICKER.screenShare);
    this.lookX = dampScalar(this.lookX, f.x, 6, dt); this.lookZ = dampScalar(this.lookZ, f.z, 6, dt);
    this.pos.set(this.ax + this.fx * D + (this.lookX - this.ax) * 0.35, MENU_PICKER.height, this.az + this.fz * D + (this.lookZ - this.az) * 0.35);
    this.look.set(this.lookX, MENU_PICKER.lookHeight, this.lookZ);
  }
}
