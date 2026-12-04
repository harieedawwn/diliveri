import { TUNING, type TuningConfig } from '../config/tuning';
import { dampAngle, dampScalar } from '../game/rules';
import type { PlayerInputFrame } from '../game/types';
import {
  PLAYER_RADIUS,
  moveAndSlideHorizontal,
  sampleGroundHeight,
  sampleGroundSlope,
} from '../world/collision';
import {
  CURVED_SKATE_WALLS,
  SKATE_RAILS,
  evaluateRailPoint,
  type CurvedSkateWall,
} from '../world/skateZoneData';
import type { CameraProfile, LocomotionMode, LocomotionState, LocomotionUpdateContext } from './types';

function wrapAngle(a: number): number {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

// Reusable scratch struct for zero-GC rail evaluation
const _railPt = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, length: 1 };

/**
 * Checks whether angle `a` lies inside the directed arc [startAngle, endAngle],
 * returning normalized progress u in [0, 1] or -1 if outside.
 */
function angleProgressOnArc(a: number, startAngle: number, endAngle: number): number {
  const span = endAngle - startAngle;
  if (Math.abs(span) < 1e-4) return -1;
  // Unwrap `a` closest to the arc midpoint so branch cuts at ±π never break wall rides
  const mid = (startAngle + endAngle) * 0.5;
  const rel = wrapAngle(a - mid);
  const unwrapped = mid + rel;
  const u = (unwrapped - startAngle) / span;
  return u >= -0.02 && u <= 1.02 ? u : -1;
}

/**
 * tier_4_gravboots ("Giày trọng lực"): skating on air.
 *
 * Feel pillars:
 * - Hover a few centimetres above ground; ice-skating glide with low drag.
 * - Holding a clean line builds flow speed gradually toward top speed (no instant boost).
 * - Sharp turns bleed a little speed; stopping hard requires deliberately holding brake (Shift)
 *   with a carving hockey-stop stance and spark spray.
 * - Rhythm "kick" strides via alternating stick rhythm or quick Shift tap give small skate pushes.
 * - Ramp jumps carry momentum; slope-aligned downward landings preserve/boost speed and protect fragile cargo.
 * - Parametric 3D rail grinding & curved wall-riding with zero positional jitter and clean edge exits.
 */
export class GravBootsLocomotion implements LocomotionMode {
  readonly id = 'tier_4_gravboots' as const;
  readonly tuningKeys: ReadonlyArray<keyof TuningConfig> = [
    'gravHoverHeight',
    'gravBaseSpeed',
    'gravTopSpeed',
    'gravLineBuildAccel',
    'gravTurnBleed',
    'gravCoastDrag',
    'gravBrakeDecel',
    'gravKickBoost',
    'gravJumpVelocity',
    'gravCameraDistance',
  ];

  // Internal private skate rhythm / rail / wall timers (reset on enter/exit)
  private hoverClock = 0;
  private kickCooldown = 0;
  private lastStickSign = 0;
  private stickSignTimer = 0;
  private sprintHoldTime = 0;
  private wasSprintHeld = false;

  private activeRailIdx = -1;
  private railT = 0;
  private railDir: 1 | -1 = 1;
  private railSpeed = 0;
  private railCooldown = 0;

  private activeWallIdx = -1;
  private wallAngle = 0;
  private wallDir: 1 | -1 = 1;
  private wallSpeed = 0;
  private wallCooldown = 0;

  getCameraProfile(): CameraProfile {
    return {
      distance: TUNING.gravCameraDistance,
      height: TUNING.gravCameraHeight,
      baseFov: TUNING.cameraBaseFov + 3,
      runFovBoost: TUNING.gravCameraFovBoost,
      lookAhead: TUNING.gravCameraLookAhead,
    };
  }

  enter(state: LocomotionState): void {
    this.hoverClock = 0;
    this.kickCooldown = 0;
    this.lastStickSign = 0;
    this.stickSignTimer = 0;
    this.sprintHoldTime = 0;
    this.wasSprintHeld = false;
    this.activeRailIdx = -1;
    this.railCooldown = 0;
    this.activeWallIdx = -1;
    this.wallCooldown = 0;

    state.gravActive = true;
    state.gravHoverY = TUNING.gravHoverHeight;
    state.gravMomentum = Math.min(1, state.speed / Math.max(1, TUNING.gravTopSpeed));
    state.gravCarveAngle = 0;
    state.gravSlopePitch = 0;
    state.gravStridePhase = 0;
    state.gravStrideSide = 1;
    state.gravKickPulse = 0;
    state.gravBraking = false;
    state.gravOnRail = false;
    state.gravWallRideSide = 0;
    state.gravJustKicked = false;
    state.gravJustRailLocked = false;
    state.gravJustWallLocked = false;
    state.gravSlopeLanded = false;
    state.isFlying = false;
    state.wingDeploy = 0;
    state.wingDeployVel = 0;
    state.braking = false;
    state.scarfEnergy = Math.max(0.28, state.gravMomentum);
  }

  exit(state: LocomotionState): void {
    this.activeRailIdx = -1;
    this.activeWallIdx = -1;
    state.gravActive = false;
    state.gravHoverY = 0;
    state.gravMomentum = 0;
    state.gravCarveAngle = 0;
    state.gravSlopePitch = 0;
    state.gravKickPulse = 0;
    state.gravBraking = false;
    state.gravOnRail = false;
    state.gravWallRideSide = 0;
    state.gravJustKicked = false;
    state.gravJustRailLocked = false;
    state.gravJustWallLocked = false;
    state.gravSlopeLanded = false;
    state.braking = false;
    state.scarfEnergy = 1.0;
  }

  update(dt: number, input: PlayerInputFrame, ctx: LocomotionUpdateContext): void {
    const s = ctx.state;
    const cargo = ctx.cargoEffect;
    const gripBonus = ctx.gripBonus ?? 1;
    const scarfBonus = ctx.scarfEnergyBonus ?? 1;

    // Reset per-step one-shot flags
    s.justJumped = false;
    s.justLanded = false;
    s.landImpactSpeed = 0;
    s.wallSlamImpactSpeed = 0;
    s.steppedThisFrame = false;
    s.justCrashed = false;
    s.gravActive = true;
    s.gravJustKicked = false;
    s.gravJustRailLocked = false;
    s.gravJustWallLocked = false;
    s.gravSlopeLanded = false;

    this.hoverClock += dt;
    this.kickCooldown = Math.max(0, this.kickCooldown - dt);
    this.railCooldown = Math.max(0, this.railCooldown - dt);
    this.wallCooldown = Math.max(0, this.wallCooldown - dt);
    this.stickSignTimer += dt;
    s.gravKickPulse = Math.max(0, (s.gravKickPulse ?? 0) - dt * 2.8);

    // Jump buffer & coyote
    if (input.jumpPressed) {
      s.jumpBufferTimer = TUNING.jumpBufferTime;
    } else if (s.jumpBufferTimer > 0) {
      s.jumpBufferTimer = Math.max(0, s.jumpBufferTimer - dt);
    }

    // Track Shift (momentum/brake button): short tap => rhythm stride kick; hold => hard brake!
    let buttonTapKick = false;
    if (input.sprint) {
      this.sprintHoldTime += dt;
    } else if (this.wasSprintHeld) {
      if (this.sprintHoldTime > 0 && this.sprintHoldTime <= 0.24) {
        buttonTapKick = true;
      }
      this.sprintHoldTime = 0;
    }
    this.wasSprintHeld = input.sprint;

    const topSpeed = TUNING.gravTopSpeed * (1 + (scarfBonus - 1) * 0.22);

    // =========================================================================
    // 1. RAIL GRINDING STATE (Parametric evaluation -> zero positional jitter!)
    // =========================================================================
    if (this.activeRailIdx >= 0) {
      const rail = SKATE_RAILS[this.activeRailIdx];
      s.gravOnRail = true;
      s.gravWallRideSide = 0;
      s.grounded = true;
      s.coyoteTimer = TUNING.coyoteTime;

      const brakingOnRail = input.sprint && this.sprintHoldTime > 0.14;
      s.gravBraking = brakingOnRail;
      s.braking = brakingOnRail;

      // Smooth rail flow acceleration (or controlled brake on rail)
      if (brakingOnRail) {
        this.railSpeed = Math.max(TUNING.gravRailSpeedMin * 0.55, this.railSpeed - TUNING.gravBrakeDecel * 0.75 * dt);
      } else {
        const targetRailSpd = Math.max(this.railSpeed, topSpeed * 0.92);
        this.railSpeed = Math.min(targetRailSpd, this.railSpeed + TUNING.gravRailAccel * dt);
        this.railSpeed = Math.max(this.railSpeed, TUNING.gravRailSpeedMin);
      }

      evaluateRailPoint(rail, this.railT, _railPt);
      const stepT = (this.railSpeed / Math.max(0.5, _railPt.length)) * dt * this.railDir;
      this.railT += stepT;

      // Pop off rail on jump!
      if (s.jumpBufferTimer > 0) {
        evaluateRailPoint(rail, Math.max(0, Math.min(1, this.railT)), _railPt);
        const dirSign = this.railDir;
        const horizLen = Math.hypot(_railPt.tx, _railPt.tz) || 1;
        s.vx = (_railPt.tx / horizLen) * dirSign * this.railSpeed;
        s.vz = (_railPt.tz / horizLen) * dirSign * this.railSpeed;
        s.vy = TUNING.gravJumpVelocity * 0.94 + Math.max(0, _railPt.ty * dirSign * this.railSpeed * 0.45);
        s.grounded = false;
        s.justJumped = true;
        s.jumpBufferTimer = 0;
        s.coyoteTimer = 0;
        s.gravOnRail = false;
        this.activeRailIdx = -1;
        this.railCooldown = 0.28;
      } else if (this.railT <= 0 || this.railT >= 1) {
        // Smooth exit launch off the end of the rail (never snags on edge!)
        const clampedT = this.railT <= 0 ? 0 : 1;
        evaluateRailPoint(rail, clampedT, _railPt);
        const dirSign = this.railDir;
        s.x = _railPt.x + _railPt.tx * dirSign * 0.25;
        s.y = _railPt.y + 0.08;
        s.z = _railPt.z + _railPt.tz * dirSign * 0.25;
        s.vx = _railPt.tx * dirSign * this.railSpeed;
        s.vz = _railPt.tz * dirSign * this.railSpeed;
        s.vy = Math.max(1.8, _railPt.ty * dirSign * this.railSpeed + 1.4);
        s.grounded = false;
        s.gravOnRail = false;
        this.activeRailIdx = -1;
        this.railCooldown = 0.24;
      } else {
        evaluateRailPoint(rail, this.railT, _railPt);
        const dirSign = this.railDir;
        s.x = _railPt.x;
        s.y = _railPt.y;
        s.z = _railPt.z;
        s.vx = _railPt.tx * dirSign * this.railSpeed;
        s.vy = _railPt.ty * dirSign * this.railSpeed;
        s.vz = _railPt.tz * dirSign * this.railSpeed;
        s.speed = Math.hypot(s.vx, s.vz);
        const railYaw = Math.atan2(_railPt.tx * dirSign, _railPt.tz * dirSign);
        s.yaw = dampAngle(s.yaw, railYaw, 16, dt);
        s.turningRate = 0;
        s.gravSlopePitch = dampScalar(
          s.gravSlopePitch ?? 0,
          Math.asin(Math.max(-0.6, Math.min(0.6, _railPt.ty * dirSign))),
          12,
          dt,
        );
        // Subtle balance lean driven by left/right input while grinding
        s.gravCarveAngle = dampScalar(s.gravCarveAngle ?? 0, input.moveX * 0.22, 10, dt);
        s.gravHoverY = 0.04;
        s.gravMomentum = Math.min(1, s.speed / topSpeed);
        s.scarfEnergy = Math.max(0.32, Math.min(1, s.gravMomentum * 1.05));
        s.running = true;
        return;
      }
    }

    // =========================================================================
    // 2. CURVED WALL-RIDING STATE (Parametric circular arc -> zero jitter!)
    // =========================================================================
    if (this.activeWallIdx >= 0) {
      const wall = CURVED_SKATE_WALLS[this.activeWallIdx];
      s.gravOnRail = false;
      s.grounded = false;
      s.coyoteTimer = TUNING.coyoteTime;
      s.gravBraking = false;
      s.braking = false;

      // Advance smoothly around the curved concrete wall arc
      const rideRadius = wall.rideSide === 'inner' ? wall.radius - 0.48 : wall.radius + 0.48;
      this.wallAngle += (this.wallSpeed / Math.max(1, rideRadius)) * dt * this.wallDir;

      // Gentle upward-then-downward wall-ride arc (reduced gravity so you soar around the curve!)
      s.vy -= TUNING.gravity * 0.28 * dt;
      s.y += s.vy * dt;

      // Keep slightly banked speed up along the wall
      this.wallSpeed = Math.max(TUNING.gravWallRideMinSpeed * 0.9, this.wallSpeed - 0.55 * dt);

      const u = angleProgressOnArc(this.wallAngle, wall.startAngle, wall.endAngle);
      const cosA = Math.cos(this.wallAngle);
      const sinA = Math.sin(this.wallAngle);
      // Tangent along arc in travel direction
      const tx = -sinA * this.wallDir;
      const tz = cosA * this.wallDir;
      // Inward normal pointing away from the wall surface
      const nx = wall.rideSide === 'inner' ? -cosA : cosA;
      const nz = wall.rideSide === 'inner' ? -sinA : sinA;

      if (s.jumpBufferTimer > 0) {
        // Wall-jump! Kicks cleanly away from the curved wall while carrying full arc speed
        s.vx = tx * this.wallSpeed + nx * 4.4;
        s.vz = tz * this.wallSpeed + nz * 4.4;
        s.vy = TUNING.gravJumpVelocity * 0.96;
        s.justJumped = true;
        s.jumpBufferTimer = 0;
        s.coyoteTimer = 0;
        s.gravWallRideSide = 0;
        this.activeWallIdx = -1;
        this.wallCooldown = 0.34;
      } else if (u < 0 || s.y <= wall.baseY + 0.08 || s.y >= wall.baseY + wall.height - 0.1) {
        // Clean exit off end/bottom/top of curved wall with full carried momentum!
        s.x = wall.cx + cosA * rideRadius + nx * 0.18;
        s.z = wall.cz + sinA * rideRadius + nz * 0.18;
        s.y = Math.max(wall.baseY + 0.05, Math.min(wall.baseY + wall.height, s.y));
        s.vx = tx * this.wallSpeed + nx * 1.4;
        s.vz = tz * this.wallSpeed + nz * 1.4;
        s.gravWallRideSide = 0;
        this.activeWallIdx = -1;
        this.wallCooldown = 0.28;
      } else {
        s.x = wall.cx + cosA * rideRadius;
        s.z = wall.cz + sinA * rideRadius;
        s.vx = tx * this.wallSpeed;
        s.vz = tz * this.wallSpeed;
        s.speed = this.wallSpeed;
        const wallYaw = Math.atan2(tx, tz);
        s.yaw = dampAngle(s.yaw, wallYaw, 15, dt);
        s.turningRate = (this.wallSpeed / Math.max(1, rideRadius)) * this.wallDir;
        // Side of wall relative to skater (+1 = wall on right, -1 = wall on left)
        const crossY = tx * nz - tz * nx;
        const wallSide = crossY >= 0 ? -1 : 1;
        s.gravWallRideSide = wallSide;
        s.gravCarveAngle = dampScalar(s.gravCarveAngle ?? 0, -wallSide * 0.58, 12, dt);
        s.gravSlopePitch = dampScalar(s.gravSlopePitch ?? 0, Math.atan2(s.vy, Math.max(1, this.wallSpeed)) * 0.65, 10, dt);
        s.gravHoverY = 0.08;
        s.gravMomentum = Math.min(1, s.speed / topSpeed);
        s.scarfEnergy = Math.max(0.35, s.gravMomentum);
        s.running = true;
        return;
      }
    }

    // =========================================================================
    // 3. FREE HOVER-SKATING ON GROUND & AIRBORNE MOMENTUM FLIGHT
    // =========================================================================
    s.gravOnRail = false;
    s.gravWallRideSide = 0;

    // Camera-relative desired direction (with subtle cargo control noise)
    let moveX = input.moveX;
    let moveY = input.moveY;
    if (cargo && (cargo.controlNoiseX !== 0 || cargo.controlNoiseZ !== 0)) {
      moveX += cargo.controlNoiseX * 0.65;
      moveY += cargo.controlNoiseZ * 0.45;
    }
    const inputMag = Math.min(1, Math.hypot(moveX, moveY));

    const fwdX = -Math.sin(ctx.cameraYaw);
    const fwdZ = -Math.cos(ctx.cameraYaw);
    const rightX = Math.cos(ctx.cameraYaw);
    const rightZ = -Math.sin(ctx.cameraYaw);

    let wishX = fwdX * moveY + rightX * moveX;
    let wishZ = fwdZ * moveY + rightZ * moveX;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 1e-4) {
      wishX /= wishLen;
      wishZ /= wishLen;
    } else {
      wishX = 0;
      wishZ = 0;
    }

    const horizSpeed = Math.hypot(s.vx, s.vz);
    const braking = s.grounded && input.sprint && this.sprintHoldTime > 0.16 && horizSpeed > 0.65;
    s.gravBraking = braking;
    s.braking = braking;

    // Rhythm skating "kick" detection:
    // (A) Alternating left-right carving strides on stick/WASD at skating cadence (0.22..1.10s)
    // (B) Quick tap on momentum button (Shift)
    let triggeredKick = false;
    if (s.grounded && !braking) {
      const stickSign = moveX > 0.35 ? 1 : moveX < -0.35 ? -1 : 0;
      if (stickSign !== 0 && this.lastStickSign !== 0 && stickSign !== this.lastStickSign) {
        if (this.stickSignTimer >= 0.2 && this.stickSignTimer <= 1.15 && inputMag > 0.4 && this.kickCooldown <= 0) {
          triggeredKick = true;
        }
        this.stickSignTimer = 0;
        this.lastStickSign = stickSign;
      } else if (stickSign !== 0 && this.lastStickSign === 0) {
        this.lastStickSign = stickSign;
        this.stickSignTimer = 0;
      }

      if (buttonTapKick && this.kickCooldown <= 0 && (inputMag > 0.15 || horizSpeed > 1.2)) {
        triggeredKick = true;
      }
    }

    // Current heading & skating velocity physics
    const prevYaw = s.yaw;
    let nextSpeed = horizSpeed;
    let travelDirX = horizSpeed > 0.25 ? s.vx / horizSpeed : Math.sin(s.yaw);
    let travelDirZ = horizSpeed > 0.25 ? s.vz / horizSpeed : Math.cos(s.yaw);

    const floatGrip = cargo ? cargo.gripMultiplier : 1;
    const effectiveGrip = Math.max(0.45, floatGrip * gripBonus);

    if (s.grounded) {
      if (braking) {
        // Deliberate hockey-stop brake: strong decel + slight sideways carving stance
        nextSpeed = Math.max(0, horizSpeed - TUNING.gravBrakeDecel * (0.85 + 0.2 * effectiveGrip) * dt);
        if (inputMag > 0.2) {
          const wishYaw = Math.atan2(wishX, wishZ);
          const turnRate = TUNING.gravTurnRateLow * 0.72;
          const diff = wrapAngle(wishYaw - s.yaw);
          s.yaw = wrapAngle(s.yaw + Math.max(-turnRate * dt, Math.min(turnRate * dt, diff)));
        }
        s.vx = travelDirX * nextSpeed;
        s.vz = travelDirZ * nextSpeed;
      } else if (inputMag > 0.08) {
        const wishYaw = Math.atan2(wishX, wishZ);
        const speedFrac = Math.min(1, horizSpeed / topSpeed);
        const maxTurnRate =
          (TUNING.gravTurnRateLow + (TUNING.gravTurnRateHigh - TUNING.gravTurnRateLow) * speedFrac) *
          (0.85 + 0.18 * effectiveGrip);

        // Starting from near rest points directly into the push direction
        const baseYaw = horizSpeed > 0.8 ? Math.atan2(travelDirX, travelDirZ) : s.yaw;
        const yawErr = wrapAngle(wishYaw - baseYaw);
        const stepTurn = Math.max(-maxTurnRate * dt, Math.min(maxTurnRate * dt, yawErr));
        const nextTravelYaw = wrapAngle(baseYaw + stepTurn);
        const absTurnRate = Math.abs(stepTurn) / Math.max(dt, 1e-4);

        // Gradual line-building acceleration (NO instant boost!):
        // Smooth initial push up to gravBaseSpeed, then steady flow build when holding a straight line
        const lineStraightness = Math.max(0, 1 - absTurnRate / 1.55);
        if (horizSpeed < TUNING.gravBaseSpeed) {
          const startupAccel = TUNING.gravLineBuildAccel * 2.35 * inputMag;
          nextSpeed = Math.min(TUNING.gravBaseSpeed, horizSpeed + startupAccel * dt);
        } else {
          // Only holding a clean line builds speed toward topSpeed
          const flowBuild = TUNING.gravLineBuildAccel * (0.28 + 0.72 * lineStraightness) * inputMag;
          nextSpeed = Math.min(topSpeed, horizSpeed + flowBuild * dt);
        }

        // Sharp turning bleeds a little speed (rewarding wide, graceful lines)
        if (absTurnRate > 0.55 && nextSpeed > 4.0) {
          const bleed = (absTurnRate - 0.55) * TUNING.gravTurnBleed * dt;
          nextSpeed = Math.max(3.5, nextSpeed - bleed);
        }

        // Slope assist: downhill builds speed smoothly; uphill resists slightly
        const slopePitch = sampleGroundSlope(s.x, s.z, nextTravelYaw, s.y);
        s.gravSlopePitch = dampScalar(s.gravSlopePitch ?? 0, slopePitch, 10, dt);
        if (slopePitch < -0.04) {
          nextSpeed = Math.min(topSpeed * 1.12, nextSpeed + Math.sin(-slopePitch) * 18.0 * dt);
        } else if (slopePitch > 0.06) {
          nextSpeed = Math.max(4.0, nextSpeed - Math.sin(slopePitch) * 5.2 * dt);
        }

        // Rhythm stride kick boost (small crisp push, tapered smoothly near top speed)
        if (triggeredKick) {
          const headroom = Math.max(0.28, 1 - nextSpeed / (topSpeed * 1.08));
          nextSpeed = Math.min(topSpeed * 1.06, nextSpeed + TUNING.gravKickBoost * headroom);
          this.kickCooldown = TUNING.gravKickCooldown;
          s.gravStrideSide = (s.gravStrideSide ?? 1) > 0 ? -1 : 1;
          s.gravKickPulse = 1.0;
          s.gravJustKicked = true;
        }

        travelDirX = Math.sin(nextTravelYaw);
        travelDirZ = Math.cos(nextTravelYaw);
        s.vx = travelDirX * nextSpeed;
        s.vz = travelDirZ * nextSpeed;
        s.yaw = dampAngle(s.yaw, nextTravelYaw, 14, dt);
      } else {
        // Ice-skating coast! Hard to stop without braking — glides smoothly for a long distance
        nextSpeed = Math.max(0, horizSpeed - TUNING.gravCoastDrag * dt);
        if (nextSpeed < 0.08) nextSpeed = 0;
        const slopePitch = horizSpeed > 0.4 ? sampleGroundSlope(s.x, s.z, Math.atan2(travelDirX, travelDirZ), s.y) : 0;
        s.gravSlopePitch = dampScalar(s.gravSlopePitch ?? 0, slopePitch, 8, dt);
        if (slopePitch < -0.05 && nextSpeed > 0.2) {
          nextSpeed = Math.min(topSpeed, nextSpeed + Math.sin(-slopePitch) * 14.0 * dt);
        }
        s.vx = travelDirX * nextSpeed;
        s.vz = travelDirZ * nextSpeed;
      }
    } else {
      // Airborne: preserve horizontal momentum with subtle air steering so long ramp jumps feel controllable
      if (inputMag > 0.08) {
        s.vx += wishX * 5.2 * dt;
        s.vz += wishZ * 5.2 * dt;
        const airSpd = Math.hypot(s.vx, s.vz);
        const cap = Math.max(horizSpeed, topSpeed * 1.05);
        if (airSpd > cap && airSpd > 0.01) {
          s.vx = (s.vx / airSpd) * cap;
          s.vz = (s.vz / airSpd) * cap;
        }
        const airYaw = Math.atan2(s.vx, s.vz);
        s.yaw = dampAngle(s.yaw, airYaw, 6, dt);
      }
      s.gravSlopePitch = dampScalar(s.gravSlopePitch ?? 0, Math.atan2(s.vy, Math.max(4, horizSpeed)) * 0.35, 6, dt);
    }

    // Apply shared cargo lateral forces & shoves (weight_shift, float_leak tilt, restless shove)
    if (cargo) {
      if (cargo.forceX !== 0 || cargo.forceZ !== 0) {
        s.vx += cargo.forceX * dt;
        s.vz += cargo.forceZ * dt;
      }
      if (cargo.impulseVx !== 0 || cargo.impulseVz !== 0) {
        s.vx += cargo.impulseVx;
        s.vz += cargo.impulseVz;
      }
    }

    // Smooth turning rate & carving body roll
    const yawDiff = wrapAngle(s.yaw - prevYaw);
    const rawTurnRate = dt > 1e-4 ? yawDiff / dt : 0;
    s.turningRate = dampScalar(s.turningRate, rawTurnRate, 10, dt);

    const speedNorm = Math.min(1, Math.hypot(s.vx, s.vz) / topSpeed);
    const targetCarve = braking
      ? 0.44 * (s.gravStrideSide ?? 1)
      : Math.max(-0.55, Math.min(0.55, -s.turningRate * (0.18 + 0.16 * speedNorm)));
    s.gravCarveAngle = dampScalar(s.gravCarveAngle ?? 0, targetCarve, 10, dt);

    // Coyote time & Ramp-Boosted Jump!
    if (s.grounded) {
      s.coyoteTimer = TUNING.coyoteTime;
    } else if (s.coyoteTimer > 0) {
      s.coyoteTimer = Math.max(0, s.coyoteTimer - dt);
    }

    if (s.jumpBufferTimer > 0 && s.coyoteTimer > 0) {
      const jumpSlope = sampleGroundSlope(s.x, s.z, s.yaw, s.y);
      const curSpd = Math.hypot(s.vx, s.vz);
      // Jumping off an upward launch ramp carries full momentum + steep vertical boost!
      const rampLift = jumpSlope > 0.04 ? Math.sin(jumpSlope) * curSpd * TUNING.gravRampLiftScale : 0;
      const liftMult = cargo ? 1 + (1 - cargo.gravityScale) * 0.25 : 1;
      s.vy = (TUNING.gravJumpVelocity + rampLift) * liftMult;
      if (jumpSlope > 0.08 && curSpd > 6) {
        // Tiny horizontal lip pop off launch ramps so gaps feel exhilarating
        const pop = 1.15;
        s.vx += Math.sin(s.yaw) * pop;
        s.vz += Math.cos(s.yaw) * pop;
      }
      s.grounded = false;
      s.coyoteTimer = 0;
      s.jumpBufferTimer = 0;
      s.justJumped = true;
    }

    // Horizontal move-and-slide against city + rooftop solids (preserve flow on shallow wall grazes!)
    const preSlideHoriz = Math.hypot(s.vx, s.vz);
    const slide = moveAndSlideHorizontal(s.x, s.y, s.z, s.vx, s.vz, dt, PLAYER_RADIUS);
    s.x = slide.x;
    s.z = slide.z;
    s.vx = slide.vx;
    s.vz = slide.vz;

    if (slide.hitWall) {
      const impactRatio = slide.wallImpactSpeed / Math.max(1, preSlideHoriz);
      const postSlideHoriz = Math.hypot(s.vx, s.vz);
      if (impactRatio < 0.45 && postSlideHoriz > 3.0) {
        // Shallow parapet graze: deflect smoothly along wall tangent so skating flow stays intact
        const tangentYaw = Math.atan2(s.vx, s.vz);
        s.yaw = dampAngle(s.yaw, tangentYaw, 14, dt);
      } else if (slide.wallImpactSpeed >= TUNING.wallSlamSpeed) {
        s.wallSlamImpactSpeed = slide.wallImpactSpeed;
        s.justCrashed = slide.wallImpactSpeed > TUNING.wallSlamSpeed * 1.45;
      }
    }

    // Vertical gravity & slope-aligned landing check
    const wasGrounded = s.grounded;
    const prevVy = s.vy;
    const gravScale = cargo ? cargo.gravityScale : 1;
    // Slightly floatier jump arc for gravboots (~86% gravity) so rooftop leaps feel graceful
    s.vy -= TUNING.gravity * 0.86 * gravScale * dt;
    s.y += s.vy * dt;

    // Larger step tolerance when grounded so skating smoothly up ramps never catches an edge!
    const stepAllowance = wasGrounded ? 0.88 : 0.46;
    const groundY = sampleGroundHeight(s.x, s.z, s.y, stepAllowance);

    if (s.y <= groundY) {
      s.y = groundY;
      if (!wasGrounded && prevVy < -1.4) {
        const rawFall = -prevVy;
        const postHoriz = Math.hypot(s.vx, s.vz);
        const landYaw = postHoriz > 0.5 ? Math.atan2(s.vx, s.vz) : s.yaw;
        const landSlope = sampleGroundSlope(s.x, s.z, landYaw, groundY);

        if (landSlope < -0.05 && postHoriz > 2.5) {
          // Slope-aligned landing! Absorbs vertical impact (sparing fragile cargo) & converts fall into speed!
          const sinDown = Math.sin(-landSlope);
          const cosDown = Math.cos(landSlope);
          const normalImpact = Math.max(0, rawFall * cosDown - postHoriz * sinDown * 1.15);
          const speedBoost = Math.min(4.4, rawFall * TUNING.gravSlopeLandBoost);
          const boosted = Math.min(topSpeed * 1.14, postHoriz + speedBoost);
          s.vx = (s.vx / postHoriz) * boosted;
          s.vz = (s.vz / postHoriz) * boosted;
          s.landImpactSpeed = normalImpact * 0.45;
          s.gravSlopeLanded = true;
        } else {
          // Hard flat landing: fragile parcels hate this!
          s.landImpactSpeed = rawFall;
        }
        s.justLanded = true;
      }
      s.vy = 0;
      s.grounded = true;
    } else if (wasGrounded && s.y - groundY <= 0.42 && s.vy <= 0.25) {
      // Stick cleanly onto downward ramps when cresting without unwanted micro-hops
      s.y = groundY;
      s.vy = 0;
      s.grounded = true;
    } else {
      s.grounded = false;
    }

    // =========================================================================
    // 4. RAIL & CURVED WALL ENTRY CHECKS (forgiving magnet capture, zero snagging)
    // =========================================================================
    const finalHorizSpd = Math.hypot(s.vx, s.vz);

    // Check Grind Rail Lock
    if (this.railCooldown <= 0 && finalHorizSpd >= 3.4 && s.vy <= 3.8) {
      let bestRailIdx = -1;
      let bestRailT = 0;
      let bestDistSq = 1.12 * 1.12;

      for (let i = 0; i < SKATE_RAILS.length; i++) {
        const rail = SKATE_RAILS[i];
        const rdx = rail.x1 - rail.x0;
        const rdz = rail.z1 - rail.z0;
        const segLenSq = rdx * rdx + rdz * rdz;
        if (segLenSq < 0.01) continue;
        const tRaw = ((s.x - rail.x0) * rdx + (s.z - rail.z0) * rdz) / segLenSq;
        if (tRaw < 0.01 || tRaw > 0.99) continue;

        evaluateRailPoint(rail, tRaw, _railPt);
        const ex = s.x - _railPt.x;
        const ez = s.z - _railPt.z;
        const dSq = ex * ex + ez * ez;
        const dy = s.y - _railPt.y;
        if (dSq < bestDistSq && dy >= -0.78 && dy <= 1.22) {
          bestDistSq = dSq;
          bestRailIdx = i;
          bestRailT = tRaw;
        }
      }

      if (bestRailIdx >= 0) {
        const rail = SKATE_RAILS[bestRailIdx];
        evaluateRailPoint(rail, bestRailT, _railPt);
        const dotDir = s.vx * _railPt.tx + s.vz * _railPt.tz;
        this.activeRailIdx = bestRailIdx;
        this.railT = bestRailT;
        this.railDir = dotDir >= 0 ? 1 : -1;
        this.railSpeed = Math.max(TUNING.gravRailSpeedMin, finalHorizSpd);
        s.x = _railPt.x;
        s.y = _railPt.y;
        s.z = _railPt.z;
        s.vy = 0;
        s.grounded = true;
        s.gravOnRail = true;
        s.gravJustRailLocked = true;
      }
    }

    // Check Curved Skate Wall Lock
    if (this.activeRailIdx < 0 && this.wallCooldown <= 0 && finalHorizSpd >= TUNING.gravWallRideMinSpeed * 0.92) {
      for (let i = 0; i < CURVED_SKATE_WALLS.length; i++) {
        const wall: CurvedSkateWall = CURVED_SKATE_WALLS[i];
        if (s.y < wall.baseY + 0.05 || s.y > wall.baseY + wall.height - 0.15) continue;
        const rx = s.x - wall.cx;
        const rz = s.z - wall.cz;
        const distR = Math.hypot(rx, rz);
        const targetR = wall.rideSide === 'inner' ? wall.radius - 0.48 : wall.radius + 0.48;
        if (Math.abs(distR - targetR) > 1.48) continue;

        const angle = Math.atan2(rz, rx);
        const u = angleProgressOnArc(angle, wall.startAngle, wall.endAngle);
        if (u < 0.02 || u > 0.98) continue;

        // Tangent unit vector for +angle direction is (-sinA, cosA)
        const tx = -Math.sin(angle);
        const tz = Math.cos(angle);
        const dotTang = (s.vx * tx + s.vz * tz) / Math.max(0.01, finalHorizSpd);
        if (Math.abs(dotTang) >= 0.34) {
          this.activeWallIdx = i;
          this.wallAngle = angle;
          this.wallDir = dotTang >= 0 ? 1 : -1;
          this.wallSpeed = Math.max(TUNING.gravWallRideMinSpeed, finalHorizSpd * 1.04);
          s.y = Math.max(wall.baseY + 0.45, s.y);
          s.vy = Math.max(2.6, s.vy + 2.2);
          s.grounded = false;
          s.gravJustWallLocked = true;
          break;
        }
      }
    }

    // =========================================================================
    // 5. FINAL TELEMETRY, HOVER HEIGHT & DIEGETIC SCARF MOMENTUM
    // =========================================================================
    s.speed = Math.hypot(s.vx, s.vz);
    s.running = s.speed > TUNING.gravBaseSpeed * 0.72;
    s.stopSettle = braking ? Math.min(1, s.speed / 10) : 0;

    // Gentle hover breathing above surface (drops smoothly toward 0 when airborne)
    const hoverBob = Math.sin(this.hoverClock * 5.2) * 0.018;
    s.gravHoverY = s.grounded ? TUNING.gravHoverHeight + hoverBob : 0.04;

    // Skating stride animation phase advances smoothly with speed
    if (s.grounded && !braking && s.speed > 0.6) {
      s.gravStridePhase = (s.gravStridePhase ?? 0) + dt * (2.6 + s.speed * 0.24);
    }

    // Scarf length & luminosity reflect live skating momentum directly!
    const liveMomentum = Math.max(0, Math.min(1, s.speed / topSpeed));
    s.gravMomentum = dampScalar(s.gravMomentum ?? 0, liveMomentum, 5.5, dt);
    s.scarfEnergy = Math.max(
      0.24,
      Math.min(1.0, 0.24 + s.gravMomentum * 0.76 + (s.gravKickPulse ?? 0) * 0.14),
    );
  }
}

export function createGravBootsLocomotion(): LocomotionMode {
  return new GravBootsLocomotion();
}
