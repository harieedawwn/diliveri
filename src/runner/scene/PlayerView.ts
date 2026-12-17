// Drives the GLB courier rig from RunSim: run playback scaled to speed (capped), jump clips,
// turn_lean from yaw rate, procedural slide crouch. Reuses one motion snapshot (no per-frame allocation).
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

export class PlayerView {
  private crouch = 0;
  update(rig: CharacterRig, sim: RunSim, dt: number): void {
    const run = sim.phase !== 'crashed' && !sim.idle;
    const k = Math.min(1, Math.max(0, (sim.speed - SPEED.start) / (SPEED.cap - SPEED.start)));
    motion.x = sim.x; motion.y = sim.y; motion.z = sim.z; motion.yaw = sim.yaw;
    motion.speed = run ? FEEL.animSpeedMin + (FEEL.animSpeedMax - FEEL.animSpeedMin) * k : 0;
    motion.running = run; motion.vy = sim.vy; motion.grounded = !sim.airborne;
    motion.turningRate = sim.yawRate; motion.justJumped = sim.justJumped; motion.justLanded = sim.justLanded;
    motion.landImpactSpeed = sim.justLanded ? 6 : 0;
    rig.update(dt, motion);
    this.crouch = dampScalar(this.crouch, sim.sliding ? 1 : 0, 22, dt);
    const g = rig.group;
    g.scale.set(1, 1 - (1 - FEEL.slideDrop) * this.crouch, 1);
    if (this.crouch > 0.01) g.quaternion.multiply(tilt.setFromAxisAngle(AX, FEEL.slidePitch * this.crouch));
  }
}
