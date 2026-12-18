// Owns the 3D menu scenes (spec v4 "Menu scenes"): the street walk with camera cuts, the character picker, and the
// hand-off to the gameplay chase cam at run start (the run starts where the courier walked to). RunnerScene calls
// begin() before the sim steps, then either menu() (a menu is shown) or game() after the chase cam (whip blend).
import * as THREE from 'three';
import type { CourierModelId } from '../../../character/models';
import type { CharacterMotionSnapshot, CharacterRig, MenuClip } from '../../../character/types';
import { MENU_CAM, MENU_HANDOFF, MENU_PICKER } from '../../config/menuTuning';
import { SPEED, SPAWN } from '../../config/tuning';
import { wrapAnglePi } from '../../core/math';
import { COMMIT_D, type RunSim } from '../../state/RunSim';
import { HALF_W } from '../../state/segment';
import { easeInOut } from './menuPlan';
import { MenuFade } from './menuFade';
import type { MenuMode } from './menuState';
import { MenuWalker } from './menuWalker';
import { PickerStage } from './pickerStage';
import { StreetCamera } from './streetCamera';

export type Rigs = Record<CourierModelId, CharacterRig | null>;
export interface MenuInput { mode: MenuMode; preview: CourierModelId; panelBusy: boolean; courier: CourierModelId }

const MIN_LEAD_S = 2.5; // run start: at least this long before the first commit line, else the walker's turn is pre-armed
const GENDERS: readonly CourierModelId[] = ['female', 'male'];
const motion = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, vy: 0, grounded: true, running: false, turningRate: 0, justJumped: false,
  justLanded: false, landImpactSpeed: 0, stopSettle: 0, cargoShake: 0, cargoTiltZ: 0, cargoLiftY: 0, cargoTiltBias: 0, isFlying: false,
  wingDeploy: 0, diveBlend: 0, flapPulse: 0, flareBlend: 0, flightPitch: 0, flightRoll: 0, scarfEnergy: 0, vehicleMode: 'none',
  mountBlend: 0, pedalPhase: 0, steerAngle: 0, vehicleLean: 0, vehiclePitch: 0 } as CharacterMotionSnapshot;

export class MenuDirector {
  readonly fade = new MenuFade();
  readonly walker: MenuWalker;
  private readonly street = new StreetCamera();
  private readonly stage = new PickerStage();
  private mode: MenuMode | null = null;
  private walkerGender: CourierModelId = 'female';
  private blendT = 1; // street -> picker orbit ease
  private readonly b0 = { ang: 0, r: 0, h: 0, look: new THREE.Vector3() };
  private whipT = 1;
  private readonly w0 = { pos: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 60 };
  private readonly tmpQ = new THREE.Quaternion();

  constructor(seed: number) { this.walker = new MenuWalker(seed); }

  get active(): boolean { return this.mode !== null && this.mode !== 'off'; }
  get whipping(): boolean { return this.whipT < 1; }

  private vFov(cam: THREE.PerspectiveCamera): number { return cam.aspect < 1 ? MENU_CAM.fovPortrait : MENU_CAM.fovLandscape; }

  /** Mode changes, before the gameplay sim steps. */
  begin(m: MenuMode, inp: MenuInput, sim: RunSim, cam: THREE.PerspectiveCamera, rigs: Rigs): void {
    const prev = this.mode;
    if (m === prev) return;
    this.mode = m;
    if (m === 'off') { if (prev !== null) this.handOff(sim, cam, inp, rigs); return; }
    if (prev === null || prev === 'off') { // boot or back from a run: walk from where the courier stands
      this.walker.reset(sim.seed, sim.seg.from, sim.seg.heading, sim.d);
      this.walkerGender = inp.courier;
      this.street.cutTo('behind', this.walker.sim, this.vFov(cam));
      this.fade.dip(() => undefined, true);
      for (const g of GENDERS) rigs[g]?.setParcelCount(0);
    }
    if (m === 'picker') {
      const w = this.walker.sim;
      this.stage.setup(w.x, w.z, w.travelYaw, this.walkerGender, this.vFov(cam), cam.aspect);
      this.stage.preview(inp.preview);
      this.orbitStart(cam, w.x, w.z);
    } else if (prev === 'picker') { // leave the picker: dip, then back to the walk with the saved courier
      this.fade.dip(() => { this.walkerGender = inp.courier; this.street.cutTo('behind', this.walker.sim, this.vFov(cam)); });
    }
  }

  private orbitStart(cam: THREE.PerspectiveCamera, ax: number, az: number): void {
    const dx = cam.position.x - ax, dz = cam.position.z - az;
    this.b0.ang = Math.atan2(dx, dz); this.b0.r = Math.hypot(dx, dz); this.b0.h = cam.position.y;
    this.b0.look.copy(this.street.look);
    this.blendT = 0;
  }

  /** The run starts where the courier walked to (same street and distance, stepping from the walk lane to the middle one); a close corner keeps its turn. */
  private handOff(sim: RunSim, cam: THREE.PerspectiveCamera, inp: MenuInput, rigs: Rigs): void {
    const w = this.walker.sim;
    if (w.phase === 'arc' && w.next) sim.enter(w.next.from, w.next.heading, HALF_W, sim.speed * SPAWN.firstSecondsClear);
    else if (w.phase !== 'crashed') {
      sim.enter(w.seg.from, w.seg.heading, w.d, w.d - HALF_W + sim.speed * SPAWN.firstSecondsClear);
      if (COMMIT_D - w.d < SPEED.start * MIN_LEAD_S) sim.armed = w.armed ?? this.walker.upcoming;
    }
    sim.laneA = this.walker.sim.laneA; sim.laneT = 1e-3; sim.laneDir = 1; // from the walk lane, a normal lane change into the middle
    sim.step(0);
    this.w0.pos.copy(cam.position); this.w0.q.copy(cam.quaternion); this.w0.fov = cam.fov;
    this.whipT = 0;
    for (const g of GENDERS) {
      const r = rigs[g];
      if (!r) continue;
      r.setMenuClip?.(null); r.setDim?.(1); r.setHappyEyes?.(0);
      r.group.visible = g === inp.courier;
    }
    rigs[inp.courier]?.setParcelCount(1);
  }

  /** After CameraRig.update: blend from the menu framing into the chase cam. */
  game(cam: THREE.PerspectiveCamera, dt: number): void {
    if (this.whipT >= 1) return;
    this.whipT = Math.min(1, this.whipT + dt / MENU_HANDOFF.whip);
    const e = easeInOut(this.whipT);
    this.tmpQ.copy(cam.quaternion);
    cam.position.lerpVectors(this.w0.pos, cam.position, e);
    cam.quaternion.slerpQuaternions(this.w0.q, this.tmpQ, e);
    const fov = this.w0.fov + (cam.fov - this.w0.fov) * e;
    if (Math.abs(fov - cam.fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }

  private drive(r: CharacterRig, x: number, z: number, yaw: number, clip: MenuClip, dt: number): void {
    r.group.visible = true;
    r.setMenuClip?.(clip);
    motion.x = x; motion.z = z; motion.yaw = yaw;
    r.update(dt, motion);
  }

  /** A menu is shown: walk / stage the couriers and place the camera. */
  menu(cam: THREE.PerspectiveCamera, dt: number, inp: MenuInput, rigs: Rigs): void {
    const vFov = this.vFov(cam);
    if (Math.abs(cam.fov - vFov) > 0.01) { cam.fov = vFov; cam.updateProjectionMatrix(); }
    this.fade.update(dt);
    if (this.mode === 'picker') {
      this.stage.preview(inp.preview);
      this.stage.update(dt, vFov);
      for (const g of GENDERS) {
        const r = rigs[g], p = this.stage.out[g];
        if (!r) continue;
        const clip: MenuClip = p.clip === 'pose' ? (g === 'female' ? 'pose_navy' : 'pose_evan') : p.clip;
        r.setDim?.(p.dim); r.setHappyEyes?.(g === 'female' ? p.happy : 0);
        this.drive(r, p.x, p.z, p.yaw, clip, dt);
      }
      this.placeCam(cam, dt);
      return;
    }
    // street
    const w = this.walker.sim;
    if (!this.fade.busy) {
      this.walker.step(dt);
      if (this.walker.restarted) { this.walker.restarted = false; this.fade.dip(() => this.street.cutTo('behind', w, vFov), true); }
      else if (this.street.due(dt, w, vFov, inp.panelBusy)) { const f = this.street.pending; this.fade.dip(() => this.street.cutTo(f, w, vFov)); }
    } else this.walker.step(dt);
    if (this.walkerGender !== inp.courier && !this.fade.busy) { // courier changed outside the picker
      this.fade.dip(() => { this.walkerGender = inp.courier; this.street.cutTo('behind', w, vFov); });
    }
    this.street.update(dt, w, vFov);
    for (const g of GENDERS) {
      const r = rigs[g];
      if (!r) continue;
      if (g !== this.walkerGender) { r.group.visible = false; continue; }
      r.setDim?.(1); r.setHappyEyes?.(0);
      this.drive(r, w.x, w.z, w.yaw, 'walk_phone', dt);
    }
    cam.position.copy(this.street.pos);
    cam.lookAt(this.street.look);
  }

  private placeCam(cam: THREE.PerspectiveCamera, dt: number): void {
    const s = this.stage;
    if (this.blendT >= 1) { cam.position.copy(s.pos); cam.lookAt(s.look); return; }
    this.blendT = Math.min(1, this.blendT + dt / MENU_PICKER.ease);
    const e = easeInOut(this.blendT), w = this.walker.sim;
    const dx = s.pos.x - w.x, dz = s.pos.z - w.z;
    const a1 = Math.atan2(dx, dz), r1 = Math.hypot(dx, dz);
    const a = this.b0.ang + wrapAnglePi(a1 - this.b0.ang) * e, r = this.b0.r + (r1 - this.b0.r) * e;
    cam.position.set(w.x + Math.sin(a) * r, this.b0.h + (s.pos.y - this.b0.h) * e, w.z + Math.cos(a) * r);
    this.street.look.lerpVectors(this.b0.look, s.look, e);
    cam.lookAt(this.street.look);
  }
}
