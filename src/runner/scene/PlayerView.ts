// Drives the GLB courier rig from RunSim: run playback scaled to speed (capped), jump clips,
// turn_lean from yaw rate, feet-first slide pose + pooled dust. Reuses one motion snapshot (no per-frame allocation).
import * as THREE from 'three';
import type { CharacterMotionSnapshot, CharacterRig } from '../../character/types';
import { FEEL, SPEED } from '../config/tuning';
import { dampScalar } from '../core/math';
import type { RunSim } from '../state/RunSim';

const motion: CharacterMotionSnapshot = {
  x: 0, y: 0, z: 0, yaw: 0, speed: 0, vy: 0, grounded: true, running: true, turningRate: 0,
  justJumped: false, justLanded: false, landImpactSpeed: 0, stopSettle: 0, cargoShake: 0, cargoTiltZ: 0,
  cargoLiftY: 0, cargoTiltBias: 0, isFlying: false, wingDeploy: 0, diveBlend: 0, flapPulse: 0, flareBlend: 0,
  flightPitch: 0, flightRoll: 0, scarfEnergy: 0, vehicleMode: 'none', mountBlend: 0, pedalPhase: 0,
  steerAngle: 0, vehicleLean: 0, vehiclePitch: 0,
};
const tilt = new THREE.Quaternion();
const AX = new THREE.Vector3(1, 0, 0);

const DUST_N = 6, DUST_LIFE = 0.45;
const DUST_GEO = new THREE.SphereGeometry(0.16, 6, 4);
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Feet-first slide pose: pivot the whole rig back around the feet (group origin). Swap this body for a `slide` GLB clip later. */
export function applySlidePose(rig: CharacterRig, k: number): void {
  if (k > 0.001) rig.group.quaternion.multiply(tilt.setFromAxisAngle(AX, FEEL.slidePitch * k));
}

export class PlayerView {
  private blend = 0;
  private wasSliding = false;
  private dust: THREE.Mesh[] | null = null;
  private dustAge = new Float32Array(DUST_N).fill(DUST_LIFE);
  private dustNext = 0;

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
    const k = Math.min(1, Math.max(0, (sim.speed - SPEED.start) / (SPEED.cap - SPEED.start)));
    motion.x = sim.x; motion.y = sim.y; motion.z = sim.z; motion.yaw = sim.yaw;
    motion.speed = run ? FEEL.animSpeedMin + (FEEL.animSpeedMax - FEEL.animSpeedMin) * k : 0;
    motion.running = run; motion.vy = sim.sliding ? 0 : sim.vy; motion.grounded = !sim.airborne && !sim.sliding; // `air` clip is the slide base pose
    motion.turningRate = sim.yawRate; motion.justJumped = sim.justJumped; motion.justLanded = sim.justLanded;
    motion.landImpactSpeed = sim.justLanded ? 6 : 0;
    rig.update(dt, motion);
    if (sim.sliding && !this.wasSliding) this.puff(rig);
    this.wasSliding = sim.sliding;
    this.blend = Math.min(1, Math.max(0, this.blend + (sim.sliding ? dt / FEEL.slideIn : -dt / FEEL.slideOut)));
    applySlidePose(rig, smooth(this.blend));
    this.tickDust(dt);
  }
}
