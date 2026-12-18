// Character select staging (spec v5 "Menu fixes"): both couriers stand on their own marks side by side (Navy left, Evan
// right) and never move; the CAMERA travels to the previewed one (~0.9 s ease-in-out) and shoots a gentle 3/4 angle from
// slightly below eye level, from the side away from the other courier. No allocations per frame.
import * as THREE from 'three';
import type { CourierModelId } from '../../../character/models';
import { MENU_PICKER } from '../../config/menuTuning';
import { distanceForShare, easeInOut } from './menuPlan';

export interface Placed { x: number; z: number; yaw: number; clip: 'pose' | 'idle' | 'walk'; dim: number; happy: number }

const RAD = Math.PI / 180;

export class PickerStage {
  readonly pos = new THREE.Vector3();
  readonly look = new THREE.Vector3();
  readonly out: Record<CourierModelId, Placed> = {
    female: { x: 0, z: 0, yaw: 0, clip: 'pose', dim: 1, happy: 0 },
    male: { x: 0, z: 0, yaw: 0, clip: 'idle', dim: 1, happy: 0 },
  };
  front: CourierModelId = 'female';
  private yaw = 0;
  private t = 1; // camera travel 0..1
  private readonly p0 = new THREE.Vector3(); private readonly l0 = new THREE.Vector3(); // travel start
  private readonly p1 = new THREE.Vector3(); private readonly l1 = new THREE.Vector3(); // travel end (the chosen courier)
  private dimF = 1; // 1 = female in front, 0 = male in front (eased)

  /** Marks around the spot (x, z); both face the travel direction `yaw` (the camera side). `front` = the courier chosen first. */
  setup(x: number, z: number, yaw: number, front: CourierModelId, vFov: number, _aspect: number): void {
    this.yaw = yaw; this.front = front; this.t = 1;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw), g = MENU_PICKER.markGap / 2; // screen-right as seen from the camera; Navy = left mark
    this.out.female.x = x - rx * g; this.out.female.z = z - rz * g;
    this.out.male.x = x + rx * g; this.out.male.z = z + rz * g;
    this.out.female.yaw = yaw; this.out.male.yaw = yaw; // both face the camera side
    this.target(front, vFov, this.p1, this.l1);
    this.pos.copy(this.p1); this.look.copy(this.l1); this.dimF = front === 'female' ? 1 : 0;
    this.apply();
  }

  /** Previewed courier changed: the camera starts travelling to it. */
  preview(g: CourierModelId): void {
    if (g === this.front) return;
    this.front = g;
    this.p0.copy(this.pos); this.l0.copy(this.look);
    this.t = 0;
  }

  get swapping(): boolean { return this.t < 1; }

  /** Camera spot and look point for courier g: in front of it, turned 3/4 away from the other courier, a little low. */
  private target(g: CourierModelId, vFov: number, pos: THREE.Vector3, look: THREE.Vector3): void {
    const o = this.out[g], sgn = g === 'female' ? -1 : 1; // camera drifts away from the other courier
    const ang = this.yaw + sgn * MENU_PICKER.quarterDeg * RAD;
    const D = distanceForShare(vFov, MENU_PICKER.courierHeight, MENU_PICKER.screenShare);
    pos.set(o.x + Math.sin(ang) * D, MENU_PICKER.height, o.z + Math.cos(ang) * D);
    look.set(o.x, MENU_PICKER.lookHeight, o.z);
  }

  update(dt: number, vFov: number): void {
    this.target(this.front, vFov, this.p1, this.l1);
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / MENU_PICKER.ease);
      const e = easeInOut(this.t);
      this.pos.lerpVectors(this.p0, this.p1, e); this.look.lerpVectors(this.l0, this.l1, e);
    } else { this.pos.copy(this.p1); this.look.copy(this.l1); }
    const goal = this.front === 'female' ? 1 : 0;
    this.dimF += (goal - this.dimF) * Math.min(1, dt / (MENU_PICKER.ease * 0.5));
    this.apply();
  }

  private apply(): void {
    const f = this.out[this.front], b = this.out[this.front === 'female' ? 'male' : 'female'];
    f.clip = 'pose'; b.clip = 'idle';
    const w = this.front === 'female' ? this.dimF : 1 - this.dimF; // front weight, eased
    f.dim = MENU_PICKER.dim + (1 - MENU_PICKER.dim) * w; b.dim = MENU_PICKER.dim + (1 - MENU_PICKER.dim) * (1 - w);
    f.happy = this.front === 'female' ? MENU_PICKER.happyEyes : 0; b.happy = 0;
  }
}
