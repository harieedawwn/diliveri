// Street camera of the main screen: three medium framings of the walking courier, hard cuts every 6–9 s (hidden by
// the fade dip, never while a panel animates). Distances come from the fov so the courier stays under 1/3 of the
// screen height on any aspect. Writes a pose (pos + look); MenuDirector applies it. No allocations per frame.
import * as THREE from 'three';
import { MENU_CAM } from '../../config/menuTuning';
import { dampScalar, wrapAnglePi } from '../../core/math';
import { mulberry32 } from '../../core/hash';
import { CutClock, distanceForShare, type Framing } from './menuPlan';

export interface Subject { x: number; z: number; travelYaw: number }

export class StreetCamera {
  readonly pos = new THREE.Vector3();
  readonly look = new THREE.Vector3();
  readonly clock = new CutClock(MENU_CAM.cutMin, MENU_CAM.cutMax, mulberry32(0xc0ffee));
  private yaw = 0;
  private yawVel = 0;
  private readonly anchor = new THREE.Vector3(); // front framing: fixed spot ahead
  private snap = true;

  /** Distance that keeps the courier at the allowed screen share. */
  dist(vFov: number): number { return distanceForShare(vFov, MENU_CAM.courierHeight, MENU_CAM.maxScreenShare); }

  /** Jump to `framing` on the next update (hard cut). */
  cutTo(f: Framing, s: Subject, vFov: number): void {
    this.clock.restart(f);
    this.yaw = s.travelYaw; this.yawVel = 0;
    if (f === 'front') {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx, F = MENU_CAM.front;
      const ahead = this.dist(vFov) + F.lead;
      this.anchor.set(s.x + fx * ahead + rx * F.side, F.height, s.z + fz * ahead + rz * F.side);
    }
    this.snap = true;
  }

  get framing(): Framing { return this.clock.framing; }

  /** Should the front shot end early (courier would grow past its share or has walked past)? */
  private frontSpent(s: Subject, vFov: number): boolean {
    const dx = this.anchor.x - s.x, dz = this.anchor.z - s.z;
    return Math.hypot(dx, dz) < this.dist(vFov) * 1.02;
  }

  /** Returns true when a cut is due (caller dips the fade and calls cutTo with `clock.framing`). */
  due(dt: number, s: Subject, vFov: number, panelBusy: boolean): boolean {
    const force = this.framing === 'front' && this.frontSpent(s, vFov);
    const prev = this.clock.framing;
    if (!this.clock.tick(dt, panelBusy, force)) return false;
    const next = this.clock.framing;
    this.clock.restart(prev); // the caller switches at full dark
    this.pending = next;
    return true;
  }
  pending: Framing = 'behind';

  update(dt: number, s: Subject, vFov: number): void {
    const w = MENU_CAM.yawOmega, err = wrapAnglePi(s.travelYaw - this.yaw);
    this.yawVel += (w * w * err - 2 * w * this.yawVel) * dt;
    this.yaw += this.yawVel * dt;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;
    const D = this.dist(vFov);
    let px: number, py: number, pz: number, lx: number, ly: number, lz: number;
    if (this.framing === 'behind') {
      const B = MENU_CAM.behind;
      px = s.x - fx * D + rx * B.side; py = B.height; pz = s.z - fz * D + rz * B.side;
      lx = s.x + fx * B.lookAhead; ly = B.lookHeight; lz = s.z + fz * B.lookAhead;
    } else if (this.framing === 'side') {
      const S = MENU_CAM.side;
      px = s.x - rx * D + fx * S.ahead; py = S.height; pz = s.z - rz * D + fz * S.ahead;
      lx = s.x + fx * S.lookAhead; ly = S.lookHeight; lz = s.z + fz * S.lookAhead;
    } else {
      px = this.anchor.x; py = this.anchor.y; pz = this.anchor.z;
      lx = s.x; ly = MENU_CAM.front.lookHeight; lz = s.z;
    }
    if (this.snap) { this.snap = false; this.pos.set(px, py, pz); this.look.set(lx, ly, lz); return; }
    const L = MENU_CAM.posLambda;
    this.pos.set(dampScalar(this.pos.x, px, L, dt), dampScalar(this.pos.y, py, L, dt), dampScalar(this.pos.z, pz, L, dt));
    this.look.set(dampScalar(this.look.x, lx, L * 1.6, dt), dampScalar(this.look.y, ly, L, dt), dampScalar(this.look.z, lz, L * 1.6, dt));
  }
}
