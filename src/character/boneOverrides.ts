import * as THREE from 'three';
import { TUNING } from '../runner/config/charTuning';
import { dampScalar, wrapAnglePi } from '../runner/core/math';
import {
  applyGlideWingPose,
  applyGravbootsSkaterPose,
  applySeatedVehiclePose,
  type WingLagState,
} from './poseLayers';
import { BONE_NAMES, type RigBones } from './rigBones';
import type { CharacterMotionSnapshot } from './types';

export { collectRigBones, type RigBones } from './rigBones';

const _euler = new THREE.Euler();
const _qDelta = new THREE.Quaternion();
const _qTarget = new THREE.Quaternion();
const _vZero = new THREE.Vector3(0.001, 0.001, 0.001);

/**
 * Post-mixer procedural layers for the GLB courier:
 * - Collapses baked GLB scarf tail inside the collar so ScarfRibbon is the sole flowing tail
 * - Turn lean, hip twist, accel/decel tilt, landing squash spring, soft waypoint head look-at
 * - Delegates seated bike/moto, gravboots skating, and glide wing poses to poseLayers.ts
 */
export class CourierBoneOverrides {
  private readonly bones: RigBones;
  private readonly restQuats = new Map<string, THREE.Quaternion>();

  private leanRoll = 0;
  private leanPitch = 0;
  private hipTwist = 0;
  private headYaw = 0;
  private squashY = 1;
  private squashVel = 0;
  private gravBlend = 0;
  private gravBrakeBlend = 0;
  private gravRailBlend = 0;
  private flightBlend = 0;
  private wingUnfold = 0;
  private readonly wingLag: WingLagState = { pitch: 0, roll: 0 };
  private prevSpeed = 0;
  private smoothAccel = 0;
  private clock = 0;

  private readonly boundAddEuler = this.addBoneEuler.bind(this);
  private readonly boundSlerpRest = this.slerpRestEuler.bind(this);

  constructor(bones: RigBones) {
    this.bones = bones;
    for (const name of BONE_NAMES) {
      const b = bones[name];
      if (b) this.restQuats.set(name, b.quaternion.clone());
    }
  }

  apply(
    dt: number,
    motion: CharacterMotionSnapshot,
    bodyRoot: THREE.Group,
    modelScene: THREE.Object3D,
    wingsObj: THREE.Object3D | null,
    wingMat: THREE.MeshStandardMaterial | null,
  ): void {
    this.clock += dt;

    if (this.bones.scarf_01) {
      this.bones.scarf_01.position.set(0, 0.015, -0.04);
      this.bones.scarf_01.scale.copy(_vZero);
    }

    const rideBlend = Math.max(0, Math.min(1, motion.mountBlend));
    this.flightBlend = dampScalar(this.flightBlend, motion.isFlying ? 1 : 0, 10, dt);
    this.gravBlend = dampScalar(this.gravBlend, motion.gravActive ? 1 : 0, 10.5, dt);
    this.gravBrakeBlend = dampScalar(
      this.gravBrakeBlend,
      motion.gravActive && motion.gravBraking ? 1 : 0,
      12,
      dt,
    );
    this.gravRailBlend = dampScalar(
      this.gravRailBlend,
      motion.gravActive && motion.gravOnRail ? 1 : 0,
      14,
      dt,
    );
    const gBlend = this.gravBlend * (1 - rideBlend) * (1 - this.flightBlend);
    const onFootMask = (1 - rideBlend) * (1 - this.flightBlend) * (1 - gBlend);

    if (motion.justJumped) {
      this.squashY = 1.11;
      this.squashVel = 0.72;
    } else if (motion.justLanded) {
      const impact = THREE.MathUtils.clamp(motion.landImpactSpeed / 8.0, 0.15, 1.0);
      this.squashY = 1 - 0.18 * impact;
      this.squashVel = -1.8 * impact;
    }
    const sqAcc = (1 - this.squashY) * 185 - this.squashVel * 17.5;
    this.squashVel += sqAcc * dt;
    this.squashY = THREE.MathUtils.clamp(this.squashY + this.squashVel * dt, 0.76, 1.2);
    const invXZ = 1 / Math.sqrt(Math.max(0.7, this.squashY));
    bodyRoot.scale.set(invXZ, this.squashY, invXZ);

    const rawAccel =
      motion.forwardAccel !== undefined
        ? motion.forwardAccel
        : (motion.speed - this.prevSpeed) / Math.max(dt, 1e-3);
    this.prevSpeed = motion.speed;
    this.smoothAccel = dampScalar(
      this.smoothAccel,
      THREE.MathUtils.clamp(rawAccel, -10, 10),
      9,
      dt,
    );

    const speedNorm = Math.min(1, motion.speed / Math.max(0.5, TUNING.runSpeed));
    const footRoll = THREE.MathUtils.clamp(
      -motion.turningRate * TUNING.leanFactor * Math.max(0.25, speedNorm) -
        motion.cargoTiltBias * 0.12,
      -0.28,
      0.28,
    );
    const footPitch = THREE.MathUtils.clamp(
      this.smoothAccel * 0.016 + motion.stopSettle * 0.09,
      -0.14,
      0.2,
    );

    const isMoto = motion.vehicleMode === 'moto';
    const glidePitch =
      0.52 + motion.diveBlend * 0.56 - motion.flareBlend * 0.38 - motion.flightPitch * 0.45;
    const gravPitch = THREE.MathUtils.clamp(-(motion.gravSlopePitch ?? 0) * 0.72, -0.32, 0.32);
    const gravRoll = THREE.MathUtils.clamp(
      (motion.gravCarveAngle ?? 0) + (motion.gravWallRideSide ?? 0) * 0.4,
      -0.64,
      0.64,
    );

    const targetRootPitch =
      footPitch * onFootMask +
      glidePitch * this.flightBlend * (1 - rideBlend) +
      -motion.vehiclePitch * rideBlend +
      gravPitch * gBlend;
    const targetRootRoll =
      footRoll * onFootMask +
      motion.flightRoll * this.flightBlend * (1 - rideBlend) +
      motion.vehicleLean * rideBlend +
      gravRoll * gBlend;

    this.leanPitch = dampScalar(this.leanPitch, targetRootPitch, 11, dt);
    this.leanRoll = dampScalar(this.leanRoll, targetRootRoll, 11, dt);
    bodyRoot.rotation.set(this.leanPitch, 0, this.leanRoll);

    const mountHopArc = Math.sin(rideBlend * Math.PI) * 0.22;
    const seatY = (isMoto ? 0.14 : 0.22) + mountHopArc;
    const seatZ = isMoto ? -0.1 : -0.23;
    const gravHover = (motion.gravHoverY ?? 0) - 0.06 * (0.4 + (motion.gravMomentum ?? 0) * 0.6);
    bodyRoot.position.set(0, 0, 0);
    modelScene.position.set(0, seatY * rideBlend + gravHover * gBlend, seatZ * rideBlend);

    const targetHipTwist = THREE.MathUtils.clamp(
      motion.turningRate * 0.09 * speedNorm * onFootMask,
      -0.22,
      0.22,
    );
    this.hipTwist = dampScalar(this.hipTwist, targetHipTwist, 10, dt);
    if (Math.abs(this.hipTwist) > 0.002) {
      this.addBoneEuler('hips', 0, this.hipTwist, 0);
      this.addBoneEuler('spine', 0, -this.hipTwist * 0.45, -this.leanRoll * 0.35 * onFootMask);
    }

    let desiredHeadYaw = THREE.MathUtils.clamp(
      motion.turningRate * 0.15 + motion.steerAngle * 0.22 * rideBlend,
      -0.4,
      0.4,
    );
    if (motion.lookTargetX !== undefined && motion.lookTargetZ !== undefined) {
      const dx = motion.lookTargetX - motion.x;
      const dz = motion.lookTargetZ - motion.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > 2.25 && distSq < 65 * 65) {
        const relYaw = wrapAnglePi(Math.atan2(dx, dz) - motion.yaw);
        if (Math.abs(relYaw) < 1.35) {
          desiredHeadYaw = THREE.MathUtils.clamp(relYaw * 0.45, -0.45, 0.45);
        }
      }
    }
    this.headYaw = dampScalar(this.headYaw, desiredHeadYaw, 7.5, dt);
    if (Math.abs(this.headYaw) > 0.002) {
      this.addBoneEuler('neck', 0, this.headYaw * 0.35, 0);
      this.addBoneEuler('head', -this.leanPitch * 0.45, this.headYaw * 0.65, 0);
    }

    if (rideBlend > 0.005) {
      applySeatedVehiclePose(motion, rideBlend, isMoto, this.boundSlerpRest);
    }
    if (gBlend > 0.005) {
      applyGravbootsSkaterPose(
        motion,
        gBlend,
        this.gravBrakeBlend,
        this.gravRailBlend,
        this.boundSlerpRest,
      );
    }

    const mechEquipped = Boolean(motion.mechActive) && rideBlend < 0.4;
    const rawWing = mechEquipped
      ? 0
      : motion.wingDeploy > 0.001
        ? motion.wingDeploy
        : motion.isFlying
          ? 1
          : 0;
    this.wingUnfold = dampScalar(this.wingUnfold, rawWing, 14, dt);
    const showWings = !mechEquipped && this.wingUnfold > 0.02;

    if (wingsObj) wingsObj.visible = showWings;
    if (showWings) {
      applyGlideWingPose(
        dt,
        this.clock,
        motion,
        this.wingUnfold,
        this.bones,
        this.wingLag,
        wingMat,
        this.boundAddEuler,
      );
    }
  }

  private addBoneEuler(name: keyof RigBones, rx: number, ry: number, rz: number): void {
    const bone = this.bones[name];
    if (!bone) return;
    _euler.set(rx, ry, rz, 'XYZ');
    _qDelta.setFromEuler(_euler);
    bone.quaternion.multiply(_qDelta);
  }

  private slerpRestEuler(
    name: keyof RigBones,
    rx: number,
    ry: number,
    rz: number,
    t: number,
  ): void {
    const bone = this.bones[name];
    const rest = this.restQuats.get(name);
    if (!bone || !rest) return;
    _euler.set(rx, ry, rz, 'XYZ');
    _qDelta.setFromEuler(_euler);
    _qTarget.copy(rest).multiply(_qDelta);
    bone.quaternion.slerp(_qTarget, t);
  }
}
