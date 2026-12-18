// Drives the GLB courier rig from RunSim: world speed (the anim controller picks tier + stride-synced rate),
// signed lean from yaw rate + lane-change speed, jump/land/slide pulses, toss/stumble/fall clips + pooled dust.
// Reuses one motion snapshot (no per-frame allocation).
import * as THREE from 'three';
import type { CharacterMotionSnapshot, CharacterRig } from '../../character/types';
import { ANIM } from '../config/tuning';
import type { RunSim } from '../state/RunSim';

const motion: CharacterMotionSnapshot = {
  x: 0, y: 0, z: 0, yaw: 0, speed: 0, vy: 0, grounded: true, running: true, turningRate: 0,
  justJumped: false, justLanded: false, landImpactSpeed: 0, stopSettle: 0, cargoShake: 0, cargoTiltZ: 0,
  cargoLiftY: 0, cargoTiltBias: 0, isFlying: false, wingDeploy: 0, diveBlend: 0, flapPulse: 0, flareBlend: 0,
  flightPitch: 0, flightRoll: 0, scarfEnergy: 0, vehicleMode: 'none', mountBlend: 0, pedalPhase: 0,
  steerAngle: 0, vehicleLean: 0, vehiclePitch: 0,
};
const DUST_N = 6, DUST_LIFE = 0.45;
const DUST_GEO = new THREE.SphereGeometry(0.16, 6, 4);

export class PlayerView {
  private wasSliding = false;
  private dust: THREE.Mesh[] | null = null;
  private dustAge = new Float32Array(DUST_N).fill(DUST_LIFE);
  private dustNext = 0;
  private lastToss: unknown = null;
  private lastGraze: number | null = null;
  private wasCrashed = false;

  private puff(rig: CharacterRig): void {
    const parent = rig.group.parent;
    if (!parent) return;
    if (!this.dust) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xd9c9a8, transparent: true, opacity: 0.5, depthWrite: false });
      this.dust = Array.from({ length: DUST_N }, () => { const m = new THREE.Mesh(DUST_GEO, mat.clone()); m.visible = false; parent.add(m); return m; });
    }
    for (let n = 0; n < 3; n++) {
      const k = this.dustNext++ % DUST_N, m = this.dust[k];
      m.position.copy(rig.group.position); m.position.y = 0.15;
      m.position.x += (n - 1) * 0.25; m.position.z += (n - 1) * 0.1;
      this.dustAge[k] = 0; m.visible = true;
    }
  }
  private tickDust(dt: number): void {
    if (!this.dust) return;
    for (let k = 0; k < DUST_N; k++) {
      const m = this.dust[k];
      if (!m.visible) continue;
      const a = (this.dustAge[k] += dt) / DUST_LIFE;
      if (a >= 1) { m.visible = false; continue; }
      m.scale.setScalar(1 + a * 2.2); m.position.y += dt * 0.5;
      (m.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - a);
    }
  }

  update(rig: CharacterRig, sim: RunSim, dt: number): void {
    const run = sim.phase !== 'crashed' && !sim.idle;
    motion.x = sim.x; motion.y = sim.y; motion.z = sim.z; motion.yaw = sim.yaw;
    motion.speed = run ? sim.speed : 0;
    motion.running = run; motion.vy = sim.vy; motion.grounded = !sim.airborne; motion.sliding = sim.sliding; // the `slide` GLB clip plays on the ground
    motion.turningRate = run ? sim.yawRate - sim.latVel * ANIM.laneLean : 0; // signed: + = left (yaw grows)
    motion.justJumped = sim.justJumped; motion.justLanded = sim.justLanded;
    motion.landImpactSpeed = sim.justLanded ? 6 : 0;
    rig.update(dt, motion);
    if (sim.toss && sim.toss !== this.lastToss) rig.playClip?.('toss'); // delivery: overhand parcel throw
    this.lastToss = sim.toss;
    if (sim.lastGrazeAt !== null && sim.lastGrazeAt !== this.lastGraze) rig.playClip?.('stumble');
    this.lastGraze = sim.lastGrazeAt;
    const crashed = sim.phase === 'crashed';
    if (crashed !== this.wasCrashed) rig.playClip?.(crashed ? 'fall' : 'stand');
    this.wasCrashed = crashed;
    if (sim.sliding && !this.wasSliding) this.puff(rig);
    this.wasSliding = sim.sliding;
    this.tickDust(dt);
  }
}
