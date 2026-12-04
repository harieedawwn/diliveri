import { TUNING } from '../config/tuning';
import { dampAngle, dampScalar, wrapAnglePi } from '../game/rules';
import type { PlayerInputFrame } from '../game/types';
import { moveAndSlideHorizontal, sampleGroundHeight, sampleGroundSlope } from '../world/collision';
import type {
  CameraProfile,
  LocomotionMode,
  LocomotionState,
  LocomotionUpdateContext,
} from './types';

/**
 * tier_0_foot: Đi bộ — Giày vải mòn đế. Chậm nhưng lách được mọi con hẻm.
 * Fixed-timestep kinematic capsule controller with real weight, slope feel,
 * apex hang-time, crisp descent, curb step-up, coyote time, jump buffering, and smooth wall sliding.
 */
export class FootLocomotion implements LocomotionMode {
  readonly id = 'tier_0_foot' as const;
  readonly tuningKeys = [
    'walkSpeed',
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

    // Subtle terrain slope modulation: uphill feels grounded and slightly weightier, downhill flows smoothly
    let slopeSpeedMult = 1;
    if (s.grounded && hasInput) {
      const moveYaw = Math.atan2(wishX, wishZ);
      const slope = sampleGroundSlope(s.x, s.z, moveYaw, s.y);
      slopeSpeedMult = 1 - Math.max(-0.12, Math.min(0.16, slope * 0.42));
    }

    const maxSpeed = (input.sprint ? TUNING.runSpeed : TUNING.walkSpeed) * slopeSpeedMult;
    const targetVx = wishX * maxSpeed * wishMag;
    const targetVz = wishZ * maxSpeed * wishMag;

    // 2. Weighted exponential acceleration, turnaround pivot & deceleration (never linear/binary!)
    const grip = (cargo ? cargo.gripMultiplier : 1) * (ctx.gripBonus ?? 1);
    const controlMult = (s.grounded ? 1 : TUNING.airControl) * grip;
    const prevSpeed = Math.hypot(s.vx, s.vz);

    let turningAround = false;
    if (hasInput && prevSpeed > 1.6) {
      const dot = (s.vx * wishX + s.vz * wishZ) / prevSpeed;
      turningAround = dot < -0.25;
    }

    const baseLambda = hasInput
      ? turningAround
        ? TUNING.groundAccel / 2.2
        : TUNING.groundAccel / 2.9
      : TUNING.groundDecel / 2.05;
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

    // 5. Vertical physics with apex hang-time, crisp falling gravity & smooth slope-sticking
    const prevGrounded = s.grounded;
    const preLandVy = s.vy;
    const gravityScale = cargo ? cargo.gravityScale : 1;
    const extraLiftY = cargo && !s.grounded ? cargo.forceY : 0;
    let arcGravityMult = 1.0;
    if (!s.grounded) {
      if (Math.abs(s.vy) < 1.85 && input.jumpHeld) {
        // Gentle apex hang-time makes platform landings predictable and fun
        arcGravityMult = 0.72;
      } else if (s.vy < -0.15) {
        // Slightly weightier descent eliminates floaty jumping
        arcGravityMult = 1.26;
      }
    }
    s.vy += (-TUNING.gravity * gravityScale * arcGravityMult + extraLiftY) * dt;
    s.y += s.vy * dt;

    const stepAllow = prevGrounded ? TUNING.curbStepHeight : 0.04;
    const groundY = sampleGroundHeight(s.x, s.z, s.y, stepAllow);
    const stepDownAllow = Math.max(TUNING.curbStepHeight, 0.42);

    if (s.y <= groundY + 0.002 && s.vy <= 0) {
      s.y = groundY;
      if (!prevGrounded && preLandVy < -2.2) {
        s.justLanded = true;
        s.landImpactSpeed = -preLandVy;
      }
      s.vy = 0;
      s.grounded = true;
    } else if (prevGrounded && s.y > groundY && s.y - groundY <= stepDownAllow && s.vy <= 0) {
      // Stick smoothly to downhill slopes and curbs without accidental micro-hops
      s.y = dampScalar(s.y, groundY, 28, dt);
      if (Math.abs(s.y - groundY) < 0.01) s.y = groundY;
      s.vy = 0;
      s.grounded = true;
    } else {
      s.grounded = false;
    }

    // 6. Shortest-arc speed-dependent character yaw turning
    const finalSpeed = Math.hypot(s.vx, s.vz);
    s.speed = finalSpeed;
    s.running = finalSpeed > TUNING.walkSpeed * 1.15;

    let targetTurnRate = 0;
    if (finalSpeed > 0.15) {
      const targetYaw = Math.atan2(s.vx, s.vz);
      const speedFrac = Math.min(1, finalSpeed / Math.max(0.1, TUNING.runSpeed));
      const turnLambda =
        TUNING.turnSpeedSlow + (TUNING.turnSpeedFast - TUNING.turnSpeedSlow) * speedFrac;
      const prevYaw = s.yaw;
      s.yaw = dampAngle(s.yaw, targetYaw, turnLambda, dt);
      targetTurnRate = wrapAnglePi(s.yaw - prevYaw) / Math.max(dt, 1e-4);
    }
    s.turningRate = dampScalar(s.turningRate, targetTurnRate, 10, dt);

    // 7. Footstep cadence synced to actual distance traveled
    if (s.grounded && finalSpeed > 0.35) {
      s.stepDistanceAccum += finalSpeed * dt;
      const stride = s.running ? 1.55 : 1.15;
      if (s.stepDistanceAccum >= stride) {
        s.stepDistanceAccum -= stride;
        s.steppedThisFrame = true;
      }
    } else if (!s.grounded) {
      s.stepDistanceAccum = 0;
    }
  }
}
