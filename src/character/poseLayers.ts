import * as THREE from 'three';
import { dampScalar } from '../runner/core/math';
import type { RigBones } from './rigBones';
import type { CharacterMotionSnapshot } from './types';

export type AddBoneEulerFn = (name: keyof RigBones, rx: number, ry: number, rz: number) => void;
export type SlerpRestEulerFn = (
  name: keyof RigBones,
  rx: number,
  ry: number,
  rz: number,
  t: number,
) => void;

export interface WingLagState {
  pitch: number;
  roll: number;
}

/**
 * Seated rider pose overrides for Tier 1 Bike (pedaling) and Tier 2 Moto (pegs + lean).
 */
export function applySeatedVehiclePose(
  motion: CharacterMotionSnapshot,
  blend: number,
  isMoto: boolean,
  slerpRestEuler: SlerpRestEulerFn,
): void {
  const pSinL = Math.sin(motion.pedalPhase);
  const pCosL = Math.cos(motion.pedalPhase);
  const pSinR = -pSinL;
  const pCosR = -pCosL;

  const thighL = isMoto ? 0.92 : 0.72 + pCosL * 0.34;
  const thighR = isMoto ? 0.92 : 0.72 + pCosR * 0.34;
  const shinL = isMoto ? -1.24 : -(0.88 + Math.max(-0.2, pCosL) * 0.48 + pSinL * 0.16);
  const shinR = isMoto ? -1.24 : -(0.88 + Math.max(-0.2, pCosR) * 0.48 + pSinR * 0.16);
  const spread = isMoto ? 0.18 : 0.11;

  slerpRestEuler('spine', isMoto ? 0.18 : 0.34, motion.steerAngle * 0.12, 0, blend);
  slerpRestEuler('chest', isMoto ? 0.12 : 0.22, motion.steerAngle * 0.15, 0, blend);

  slerpRestEuler('thigh_L', thighL, 0, -spread, blend);
  slerpRestEuler('thigh_R', thighR, 0, spread, blend);
  slerpRestEuler('shin_L', shinL, 0, 0, blend);
  slerpRestEuler('shin_R', shinR, 0, 0, blend);
  slerpRestEuler('foot_L', 0.22, 0, 0, blend);
  slerpRestEuler('foot_R', 0.22, 0, 0, blend);

  const armFwd = isMoto ? 0.96 : 1.08;
  const armOut = isMoto ? -0.22 : -0.28;
  const steerPush = motion.steerAngle * 0.26;
  const elbowBend = isMoto ? 0.42 : 0.32;

  slerpRestEuler('upper_arm_L', armFwd - steerPush, 0, armOut, blend);
  slerpRestEuler('upper_arm_R', armFwd + steerPush, 0, -armOut, blend);
  slerpRestEuler('forearm_L', elbowBend, 0, 0, blend);
  slerpRestEuler('forearm_R', elbowBend, 0, 0, blend);
}

/**
 * Tier 4 Gravboots skater crouch, alternating kick-glide, hockey-stop brake & rail balance.
 */
export function applyGravbootsSkaterPose(
  motion: CharacterMotionSnapshot,
  blend: number,
  brakeBlend: number,
  railBlend: number,
  slerpRestEuler: SlerpRestEulerFn,
): void {
  const mom = motion.gravMomentum ?? 0;
  const phase = motion.gravStridePhase ?? 0;
  const kick = motion.gravKickPulse ?? 0;
  const side = motion.gravStrideSide ?? 1;
  const gSin = Math.sin(phase);
  const glideF = Math.min(1, mom * 1.45);

  const pushL = Math.max(0, gSin) * (0.55 * glideF + kick * 0.45);
  const pushR = Math.max(0, -gSin) * (0.55 * glideF + kick * 0.45);
  const baseThigh = 0.34 + mom * 0.14 + brakeBlend * 0.22;
  const kneeBase = -(0.56 + mom * 0.22 + brakeBlend * 0.32);

  const pelvisYaw = -gSin * 0.16 * glideF + brakeBlend * 0.52 * side + railBlend * 0.34;
  slerpRestEuler('hips', 0, pelvisYaw, 0, blend);
  slerpRestEuler('spine', 0.22 + mom * 0.18 - brakeBlend * 0.22, -pelvisYaw * 0.5, 0, blend);

  slerpRestEuler('thigh_L', baseThigh - pushL * 0.65, 0, -0.14 - pushL * 0.26, blend);
  slerpRestEuler('thigh_R', baseThigh - pushR * 0.65, 0, 0.14 + pushR * 0.26, blend);
  slerpRestEuler('shin_L', Math.min(-0.18, kneeBase + pushL * 0.38), 0, 0, blend);
  slerpRestEuler('shin_R', Math.min(-0.18, kneeBase + pushR * 0.38), 0, 0, blend);

  const armAbduct = 0.08 + mom * 0.2 + brakeBlend * 0.42 + railBlend * 0.55;
  const armBack = -(0.22 + mom * 0.24);
  slerpRestEuler('upper_arm_L', armBack + gSin * 0.4 * glideF, 0, armAbduct, blend);
  slerpRestEuler('upper_arm_R', armBack - gSin * 0.4 * glideF, 0, -armAbduct, blend);
  slerpRestEuler('forearm_L', 0.36, 0, 0, blend);
  slerpRestEuler('forearm_R', 0.36, 0, 0, blend);
}

/**
 * Tier 6 Bio-Flight wing unfold scale, aerodynamic lag, flap sweep, and warm energy glow.
 */
export function applyGlideWingPose(
  dt: number,
  clock: number,
  motion: CharacterMotionSnapshot,
  deploy: number,
  bones: RigBones,
  lag: WingLagState,
  wingMat: THREE.MeshStandardMaterial | null,
  addBoneEuler: AddBoneEulerFn,
): void {
  const targetLagPitch = THREE.MathUtils.clamp(-motion.vy * 0.024, -0.24, 0.26);
  const targetLagRoll = THREE.MathUtils.clamp(-motion.flightRoll * 0.25, -0.22, 0.22);
  lag.pitch = dampScalar(lag.pitch, targetLagPitch, 7.5, dt);
  lag.roll = dampScalar(lag.roll, targetLagRoll, 7.5, dt);

  const d = Math.max(0.05, Math.min(1.25, deploy));
  const span = d * (1.08 - motion.diveBlend * 0.34);
  const chord = Math.min(1.18, 0.42 + d * 0.72) * (1 - motion.diveBlend * 0.2);
  const flutter = Math.sin(clock * (5.2 + motion.speed * 0.22)) * 0.07;
  const flapSweep = Math.sin(motion.flapPulse * Math.PI) * 0.58;
  const foldBack = Math.max(0, 1 - d) * 0.95 + motion.diveBlend * 0.85;

  if (bones.wing_L) {
    bones.wing_L.scale.set(chord, span, 1);
    addBoneEuler(
      'wing_L',
      lag.pitch - foldBack * 0.55 - flapSweep * 0.28,
      0,
      flutter + flapSweep + lag.roll,
    );
  }
  if (bones.wing_R) {
    bones.wing_R.scale.set(chord, span, 1);
    addBoneEuler(
      'wing_R',
      lag.pitch - foldBack * 0.55 - flapSweep * 0.28,
      0,
      -(flutter + flapSweep) + lag.roll,
    );
  }

  if (wingMat) {
    const energy = Math.max(0, Math.min(1, motion.scarfEnergy));
    wingMat.emissiveIntensity = 0.25 + 0.45 * energy + motion.flapPulse * 0.25;
  }
}
