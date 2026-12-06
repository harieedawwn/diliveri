import { TUNING } from '../config/tuning';
import { dampAngle, dampScalar, wrapAnglePi } from '../game/rules';
import type { PlayerInputFrame } from '../game/types';
import { moveAndSlideHorizontal, sampleGroundHeight } from '../world/collision';
import type {
  CameraProfile,
  LocomotionMode,
  LocomotionState,
  LocomotionUpdateContext,
} from './types';

/**
 * tier_0_foot: Đi bộ — Giày vải mòn đế. Chậm nhưng lách được mọi con hẻm.
 * Fixed-timestep kinematic capsule controller with real weight, curb step-up,
 * coyote time, jump buffering, and smooth wall sliding.
 */
export class FootLocomotion implements LocomotionMode {
  readonly id = 'tier_0_foot' as const;
  readonly tuningKeys = [
    'walkSpeed',
    'jogSpeed',
    'runSpeed',
    'groundAccel',
    'groundDecel',
    'airControl',
    'turnSpeedSlow',
    'turnSpeedFast',
    'jumpVelocity',
    'gravity',
    'coyoteTime',
    'jumpBufferTime',
    'curbStepHeight',
  ] as const;

  getCameraProfile(): CameraProfile {
    return {
      distance: TUNING.cameraDistance,
      height: TUNING.cameraHeight,
      baseFov: TUNING.cameraBaseFov,
      runFovBoost: TUNING.cameraRunFovBoost,
      lookAhead: TUNING.cameraLookAhead,
    };
  }

  enter(state: LocomotionState): void {
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.stopSettle = 0;
  }

  exit(_state: LocomotionState): void {
    // Nothing to release for on-foot mode
  }

  update(dt: number, input: PlayerInputFrame, ctx: LocomotionUpdateContext): void {
    const s = ctx.state;
    s.justJumped = false;
    s.justLanded = false;
    s.landImpactSpeed = 0;
    s.wallSlamImpactSpeed = 0;
    s.steppedThisFrame = false;

    // 1. Convert camera-relative 2D input to world XZ desired direction
    // Camera sits behind player at (+sin(camYaw), +cos(camYaw)); forward is (-sin(camYaw), -cos(camYaw))
    const sinCam = Math.sin(ctx.cameraYaw);
    const cosCam = Math.cos(ctx.cameraYaw);

    const fwdX = -sinCam;
    const fwdZ = -cosCam;
    const rightX = cosCam;
    const rightZ = -sinCam;

    const cargo = ctx.cargoEffect;
    const inputX = input.moveX + (cargo ? cargo.controlNoiseX : 0);
    const inputY = input.moveY + (cargo ? cargo.controlNoiseZ : 0);

    let wishX = fwdX * inputY + rightX * inputX;
    let wishZ = fwdZ * inputY + rightZ * inputX;
    const wishMagSq = wishX * wishX + wishZ * wishZ;
    const hasInput = wishMagSq > 1e-4;
    let wishMag = 0;

    if (hasInput) {
      wishMag = Math.min(1, Math.sqrt(wishMagSq));
      const inv = 1 / Math.sqrt(wishMagSq);
      wishX *= inv;
      wishZ *= inv;
    } else {
      wishX = 0;
      wishZ = 0;
    }

    // Map analog magnitude smoothly: half-stick -> walkSpeed (1.6), full-stick -> jogSpeed (3.2), sprint -> runSpeed (5.0)
    const desiredSpeed = !hasInput
      ? 0
      : input.sprint
        ? TUNING.runSpeed * wishMag
        : wishMag <= 0.55
          ? TUNING.walkSpeed * (wishMag / 0.55)
          : TUNING.walkSpeed + (TUNING.jogSpeed - TUNING.walkSpeed) * ((wishMag - 0.55) / 0.45);
    const targetVx = wishX * desiredSpeed;
    const targetVz = wishZ * desiredSpeed;

    // 2. Weighted exponential acceleration (~0.35s to top speed), reversal pivot & deceleration
    const grip = (cargo ? cargo.gripMultiplier : 1) * (ctx.gripBonus ?? 1);
    const controlMult = (s.grounded ? 1 : TUNING.airControl) * grip;
    const prevSpeed = Math.hypot(s.vx, s.vz);

    let turningAround = false;
    if (hasInput && prevSpeed > 1.2) {
      const dot = (s.vx * wishX + s.vz * wishZ) / prevSpeed;
      turningAround = dot < -0.3;
    }

    const baseLambda = hasInput
      ? turningAround
        ? TUNING.groundAccel / 2.65
        : TUNING.groundAccel / 2.15
      : TUNING.groundDecel / 1.9;
    const blend = 1 - Math.exp(-Math.max(0.5, baseLambda * controlMult) * dt);
    s.vx += (targetVx - s.vx) * blend;
    s.vz += (targetVz - s.vz) * blend;
    if (!hasInput && s.vx * s.vx + s.vz * s.vz < 0.0036) {
      s.vx = 0;
      s.vz = 0;
    }

    // Apply external forces & sudden shove impulses from carried cargo tags
    if (cargo) {
      s.vx += cargo.forceX * dt + cargo.impulseVx;
      s.vz += cargo.forceZ * dt + cargo.impulseVz;
      // Cap horizontal speed so cargo pulls feel dramatic without launching through walls
      const maxCargoSpeed = TUNING.runSpeed * 1.45;
      const curSpSq = s.vx * s.vx + s.vz * s.vz;
      if (curSpSq > maxCargoSpeed * maxCargoSpeed) {
        const invSp = maxCargoSpeed / Math.sqrt(curSpSq);
        s.vx *= invSp;
        s.vz *= invSp;
      }
    }

    // Small settle lean when stopping from a brisk walk/run or planting feet on a 180° turnaround
    const currSpeed = Math.hypot(s.vx, s.vz);
    if ((!hasInput && prevSpeed > 2.2 && currSpeed < 1.8 && s.grounded) || (turningAround && s.grounded)) {
      s.stopSettle = Math.min(1, s.stopSettle + (turningAround ? 0.35 : 0.65) * Math.min(1, dt * 16));
    }
    s.stopSettle = dampScalar(s.stopSettle, 0, 8.5, dt);

    // 3. Coyote time & jump buffering
    if (s.grounded) {
      s.coyoteTimer = TUNING.coyoteTime;
    } else {
      s.coyoteTimer = Math.max(0, s.coyoteTimer - dt);
    }

    if (input.jumpPressed) {
      s.jumpBufferTimer = TUNING.jumpBufferTime;
    } else {
      s.jumpBufferTimer = Math.max(0, s.jumpBufferTimer - dt);
    }

    if (s.jumpBufferTimer > 0 && s.coyoteTimer > 0) {
      const floatBoost = cargo && cargo.gravityScale < 1 ? 1 + (1 - cargo.gravityScale) * 0.35 : 1;
      s.vy = TUNING.jumpVelocity * floatBoost;
      s.grounded = false;
      s.coyoteTimer = 0;
      s.jumpBufferTimer = 0;
      s.justJumped = true;
    }

    // Variable jump height cut when button released early while ascending
    if (!input.jumpHeld && s.vy > 2.0) {
      s.vy *= Math.exp(-9.5 * dt);
    }

    // 4. Horizontal movement & smooth multi-pass wall sliding
    const slide = moveAndSlideHorizontal(s.x, s.y, s.z, s.vx, s.vz, dt);
    s.x = slide.x;
    s.z = slide.z;
    s.vx = slide.vx;
    s.vz = slide.vz;
    if (slide.hitWall && slide.wallImpactSpeed > 0.5) {
      s.wallSlamImpactSpeed = slide.wallImpactSpeed;
    }

    // 5. Vertical physics with crisp apex hang-time & weightier descent
    const prevGrounded = s.grounded;
    const preLandVy = s.vy;
    const baseGravScale = cargo ? cargo.gravityScale : 1;
    const apexHang = !s.grounded && input.jumpHeld && Math.abs(s.vy) < 1.65 ? 0.72 : 1.0;
    const fallWeight = !s.grounded && s.vy < -0.4 ? 1.28 : 1.0;
    const gravityScale = baseGravScale * apexHang * fallWeight;
    const extraLiftY = cargo && !s.grounded ? cargo.forceY : 0;
    s.vy += (-TUNING.gravity * gravityScale + extraLiftY) * dt;
    s.y += s.vy * dt;

    const stepAllow = prevGrounded ? TUNING.curbStepHeight : 0.04;
    const groundY = sampleGroundHeight(s.x, s.z, s.y, stepAllow);

    if (s.y <= groundY + 0.002 && s.vy <= 0) {
      s.y = groundY;
      if (!prevGrounded && preLandVy < -2.2) {
        s.justLanded = true;
        s.landImpactSpeed = -preLandVy;
      }
      s.vy = 0;
      s.grounded = true;
    } else if (prevGrounded && s.y > groundY && s.y - groundY <= TUNING.curbStepHeight && s.vy <= 0) {
      // Stepping smoothly down off a curb without popping into air
      s.y = dampScalar(s.y, groundY, 24, dt);
      if (Math.abs(s.y - groundY) < 0.01) s.y = groundY;
      s.vy = 0;
      s.grounded = true;
    } else {
      s.grounded = false;
    }

    // 6. Rate-limited shortest-arc turning with small pivot on reversals
    const finalSpeed = Math.hypot(s.vx, s.vz);
    s.speed = finalSpeed;
    s.running = finalSpeed > TUNING.jogSpeed * 1.12;

    let targetTurnRate = 0;
    if (finalSpeed > 0.12 || hasInput) {
      const targetYaw =
        turningAround && hasInput
          ? Math.atan2(wishX, wishZ)
          : finalSpeed > 0.12
            ? Math.atan2(s.vx, s.vz)
            : Math.atan2(wishX, wishZ);
      const speedFrac = Math.min(1, finalSpeed / Math.max(0.1, TUNING.runSpeed));
      const turnLambda =
        TUNING.turnSpeedSlow + (TUNING.turnSpeedFast - TUNING.turnSpeedSlow) * speedFrac;
      const maxTurnRate = turningAround ? 7.2 : 9.6 - 3.6 * speedFrac;
      const prevYaw = s.yaw;
      const dampedYaw = dampAngle(s.yaw, targetYaw, turnLambda, dt);
      const maxStep = maxTurnRate * dt;
      const step = Math.max(-maxStep, Math.min(maxStep, wrapAnglePi(dampedYaw - prevYaw)));
      s.yaw = wrapAnglePi(prevYaw + step);
      targetTurnRate = step / Math.max(dt, 1e-4);
    }
    s.turningRate = dampScalar(s.turningRate, targetTurnRate, 10, dt);

    // 7. Footstep cadence synced to GLB clip half-strides (walk 1.11m, jog 1.40m, run 1.59m per 2 steps)
    if (s.grounded && finalSpeed > 0.25) {
      s.stepDistanceAccum += finalSpeed * dt;
      const stepStride = s.running ? 0.794 : finalSpeed > TUNING.walkSpeed * 1.2 ? 0.7 : 0.556;
      if (s.stepDistanceAccum >= stepStride) {
        s.stepDistanceAccum -= stepStride;
        s.steppedThisFrame = true;
      }
    } else if (!s.grounded) {
      s.stepDistanceAccum = 0;
    }
  }
}
