import { TUNING } from '../config/tuning';
import { dampAngle, dampScalar, wrapAnglePi } from '../game/rules';
import type { PlayerInputFrame } from '../game/types';
import { moveAndSlideHorizontal, sampleGroundHeight } from '../world/collision';
import { sampleCrosswind, type CrosswindSample } from '../world/mountainZoneData';
import type {
  CameraProfile,
  LocomotionMode,
  LocomotionState,
  LocomotionUpdateContext,
} from './types';

// Module-level zero-allocation scratch for crosswind sampling
const _wind: CrosswindSample = { vx: 0, vz: 0, strength: 0 };

/**
 * tier_5_mech: Khung cơ khí và cánh phản lực —
 * "Giáp khớp cứng và bộ đẩy nhiệt. Bốc tốc thẳng rất gắt, chịu tải nặng,
 * nhưng đổi hướng bị trễ và nhanh nóng máy."
 *
 * Deliberately opposite philosophy to tier_6_bio:
 * - Power & straight-line thrust bursts instead of effortless thermal gliding.
 * - Noticeable turn lag & heavy velocity inertia instead of instant reflexes.
 * - Hard heat budget: bursts build heat quickly; hitting 1.0 forces a cool-down
 *   glide ("Quá nhiệt bộ đẩy") readable from scarf heat creep and glowing jet vents.
 * - Massive cargo & crosswind stability: heavy parcels barely sway it, and bursts
 *   punch straight through strong mountain crosswinds ("Gió ngang mạnh").
 */
export class MechFlightLocomotion implements LocomotionMode {
  readonly id = 'tier_5_mech' as const;
  readonly tuningKeys = [
    'mechWalkSpeed',
    'mechBurstAccel',
    'mechBurstLift',
    'mechMaxSpeed',
    'mechYawLagRate',
    'mechVelTurnRate',
    'mechHeatPerBurst',
    'mechHeatPerThrustSec',
    'mechCoolRateGlide',
    'mechOverheatRecover',
    'mechCargoForceScale',
    'mechWindResist',
    'mechCameraDistance',
    'mechCameraFovBoost',
  ] as const;

  private windClock = 0;
  private burstImpulseCooldown = 0;
  private wasBursting = false;

  getCameraProfile(): CameraProfile {
    return {
      distance: TUNING.mechCameraDistance,
      height: TUNING.mechCameraHeight,
      baseFov: TUNING.cameraBaseFov + 2,
      runFovBoost: TUNING.mechCameraFovBoost,
      lookAhead: TUNING.mechCameraLookAhead,
    };
  }

  enter(state: LocomotionState): void {
    this.burstImpulseCooldown = 0;
    this.wasBursting = false;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.stopSettle = 0;
    state.isFlying = !state.grounded;
    state.mechActive = true;
    state.mechHeat = state.mechHeat ?? 0;
    state.mechOverheated = state.mechOverheated ?? false;
    state.mechBurstActive = false;
    state.mechBurstPulse = 0;
    state.mechThrustLevel = 0;
    state.mechWingSpread = state.grounded ? 0.12 : 1.0;
    state.mechTurnLag = 0;
    state.mechWindX = 0;
    state.mechWindZ = 0;
    state.mechWindStrength = 0;
    state.mechJustBurst = false;
    state.mechJustOverheated = false;
    state.mechJustCooled = false;
    state.mechHeavyStep = false;
    state.mechHeavyLand = false;
    state.flightPitch = 0;
    state.flightRoll = 0;
    state.scarfEnergy = Math.max(0, 1 - (state.mechHeat ?? 0));
  }

  exit(state: LocomotionState): void {
    this.wasBursting = false;
    state.mechActive = false;
    state.mechBurstActive = false;
    state.mechBurstPulse = 0;
    state.mechThrustLevel = 0;
    state.mechWingSpread = 0;
    state.mechTurnLag = 0;
    state.mechWindX = 0;
    state.mechWindZ = 0;
    state.mechWindStrength = 0;
    state.isFlying = false;
    state.flightPitch = 0;
    state.flightRoll = 0;
  }

  update(dt: number, input: PlayerInputFrame, ctx: LocomotionUpdateContext): void {
    const s = ctx.state;
    const cargo = ctx.cargoEffect;
    const gripBonus = Math.max(1, ctx.gripBonus ?? 1);
    const heatEfficiency = Math.max(1, ctx.scarfEnergyBonus ?? 1);

    this.windClock += dt;
    this.burstImpulseCooldown = Math.max(0, this.burstImpulseCooldown - dt);

    // Clear per-frame one-shot flags
    s.justJumped = false;
    s.justLanded = false;
    s.landImpactSpeed = 0;
    s.wallSlamImpactSpeed = 0;
    s.steppedThisFrame = false;
    s.mechActive = true;
    s.mechJustBurst = false;
    s.mechJustOverheated = false;
    s.mechJustCooled = false;
    s.mechHeavyStep = false;
    s.mechHeavyLand = false;

    let heat = ctx.infiniteEnergy ? 0 : (s.mechHeat ?? 0);
    let overheated = ctx.infiniteEnergy ? false : Boolean(s.mechOverheated);
    s.mechBurstPulse = Math.max(0, (s.mechBurstPulse ?? 0) - dt * 2.6);

    // 1. Sample mountain crosswind corridor at mech position (zero-GC)
    sampleCrosswind(s.x, s.y, s.z, this.windClock, _wind);
    s.mechWindX = _wind.vx;
    s.mechWindZ = _wind.vz;
    s.mechWindStrength = _wind.strength;

    // 2. Camera-relative steering input (heavily damped cargo noise)
    const sinCam = Math.sin(ctx.cameraYaw);
    const cosCam = Math.cos(ctx.cameraYaw);
    const camFwdX = -sinCam;
    const camFwdZ = -cosCam;
    const camRightX = cosCam;
    const camRightZ = -sinCam;

    const noiseScale = TUNING.mechCargoForceScale;
    const inX = input.moveX + (cargo ? cargo.controlNoiseX * noiseScale : 0);
    const inY = input.moveY + (cargo ? cargo.controlNoiseZ * noiseScale : 0);
    let wishX = camRightX * inX + camFwdX * inY;
    let wishZ = camRightZ * inX + camFwdZ * inY;
    const wishMag = Math.hypot(wishX, wishZ);
    if (wishMag > 1) {
      wishX /= wishMag;
      wishZ /= wishMag;
    }
    const hasWish = wishMag > 0.08;

    // 3. Determine jump / launch / thrust-burst intent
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

    // Ground launch: Space jumps straight up; Shift+Space or Shift while airborne fires jet burst
    let launchedThisFrame = false;
    if (s.jumpBufferTimer > 0 && s.coyoteTimer > 0) {
      s.vy = TUNING.mechJumpVelocity;
      s.grounded = false;
      s.isFlying = true;
      s.coyoteTimer = 0;
      s.jumpBufferTimer = 0;
      s.justJumped = true;
      launchedThisFrame = true;
    }

    // Can also ignite jet takeoff directly from ground if holding Shift + moving or pressing Space
    const wantsBurst = !overheated && (input.sprint || (!s.grounded && input.jumpHeld));
    if (s.grounded && !overheated && input.sprint && input.jumpHeld) {
      s.vy = TUNING.mechJumpVelocity * 0.92;
      s.grounded = false;
      s.isFlying = true;
      launchedThisFrame = true;
    }

    const prevYaw = s.yaw;

    if (s.grounded) {
      // --- HEAVY MECHANICAL GROUND STOMPING ---
      s.isFlying = false;
      s.mechBurstActive = false;
      this.wasBursting = false;

      const targetSpeed = hasWish ? TUNING.mechWalkSpeed * Math.min(1, wishMag) : 0;
      const targetVx = hasWish ? wishX * targetSpeed : 0;
      const targetVz = hasWish ? wishZ * targetSpeed : 0;

      // Ground acceleration is weighted & deliberate
      const accelLambda = hasWish ? 8.5 : 10.5;
      s.vx = dampScalar(s.vx, targetVx, accelLambda, dt);
      s.vz = dampScalar(s.vz, targetVz, accelLambda, dt);

      // Heavy armored frame barely budges from cargo lateral shift on the ground
      if (cargo) {
        s.vx += cargo.forceX * TUNING.mechCargoForceScale * 0.25 * dt;
        s.vz += cargo.forceZ * TUNING.mechCargoForceScale * 0.25 * dt;
        s.vx += cargo.impulseVx * TUNING.mechCargoForceScale;
        s.vz += cargo.impulseVz * TUNING.mechCargoForceScale;
      }

      if (hasWish) {
        const desiredYaw = Math.atan2(wishX, wishZ);
        s.mechTurnLag = wrapAnglePi(desiredYaw - s.yaw);
        // Heavy armored turn rate on ground
        s.yaw = dampAngle(s.yaw, desiredYaw, 5.4, dt);
      } else {
        s.mechTurnLag = dampScalar(s.mechTurnLag ?? 0, 0, 8, dt);
      }

      s.flightPitch = dampScalar(s.flightPitch, 0, 8, dt);
      s.flightRoll = dampScalar(s.flightRoll, 0, 8, dt);
      s.mechWingSpread = dampScalar(s.mechWingSpread ?? 0.12, 0.14, 6.5, dt);
      s.mechThrustLevel = dampScalar(s.mechThrustLevel ?? 0, 0, 10, dt);

      // Fast heat dissipation on the ground
      heat = Math.max(0, heat - TUNING.mechCoolRateGround * heatEfficiency * dt);
      if (overheated && heat <= TUNING.mechOverheatRecover) {
        overheated = false;
        s.mechJustCooled = true;
      }

      const moved = moveAndSlideHorizontal(s.x, s.y, s.z, s.vx, s.vz, dt, 0.44);
      s.x = moved.x;
      s.z = moved.z;
      s.vx = moved.vx;
      s.vz = moved.vz;
      if (moved.hitWall) {
        s.wallSlamImpactSpeed = moved.wallImpactSpeed * 0.6;
      }

      // Check ground support (forgiving step-down keeps heavy stomping grounded on rocky trails)
      const groundY = sampleGroundHeight(s.x, s.z, s.y, TUNING.curbStepHeight + 0.14);
      if (s.y <= groundY + 0.26) {
        s.y = groundY;
        s.vy = 0;
        s.grounded = true;
      } else {
        s.grounded = false;
        s.isFlying = true;
      }

      // Heavy mechanical footstep cadence
      const horizSpeed = Math.hypot(s.vx, s.vz);
      s.speed = horizSpeed;
      s.running = false;
      if (s.grounded && horizSpeed > 0.45) {
        s.stepDistanceAccum += horizSpeed * dt;
        if (s.stepDistanceAccum >= TUNING.mechStepStride) {
          s.stepDistanceAccum -= TUNING.mechStepStride;
          s.steppedThisFrame = true;
          s.mechHeavyStep = true;
        }
      } else {
        s.stepDistanceAccum = 0;
      }
    } else {
      // --- HEAVY MACHINE FLIGHT (THRUST BURSTS + TURN LAG + INERTIA + HEAT) ---
      s.isFlying = true;
      const bursting = wantsBurst && !overheated;
      s.mechBurstActive = bursting;

      // 1. Heading yaw turns with noticeable heavy mechanical delay (opposite of bio flight!)
      const turnRate =
        TUNING.mechYawLagRate * (0.85 + 0.15 * gripBonus) * (bursting ? 0.82 : 1.0);
      if (hasWish) {
        const desiredYaw = Math.atan2(wishX, wishZ);
        const diff = wrapAnglePi(desiredYaw - s.yaw);
        s.mechTurnLag = diff;
        const maxStep = turnRate * dt;
        const step = Math.max(-maxStep, Math.min(maxStep, diff));
        s.yaw = wrapAnglePi(s.yaw + step);
      } else {
        s.mechTurnLag = dampScalar(s.mechTurnLag ?? 0, 0, 4.5, dt);
      }

      const fwdX = Math.sin(s.yaw);
      const fwdZ = Math.cos(s.yaw);

      // 2. Burst ignition impulse + continuous straight-line jet acceleration
      const freshBurstTap =
        bursting &&
        (!this.wasBursting || (input.jumpPressed && !launchedThisFrame)) &&
        this.burstImpulseCooldown <= 0;

      if (freshBurstTap) {
        s.vx += fwdX * TUNING.mechBurstImpulse;
        s.vz += fwdZ * TUNING.mechBurstImpulse;
        s.vy = Math.min(13.5, Math.max(s.vy + 3.4, 4.6));
        heat += TUNING.mechHeatPerBurst / heatEfficiency;
        s.mechJustBurst = true;
        s.mechBurstPulse = 1.0;
        this.burstImpulseCooldown = 0.28;
      }
      this.wasBursting = bursting;

      let airbraking = false;
      if (bursting) {
        // Hard straight-line thrust along mech nose heading
        const accel = TUNING.mechBurstAccel * (0.94 + 0.06 * gripBonus);
        s.vx += fwdX * accel * dt;
        s.vz += fwdZ * accel * dt;

        // Vertical lift: climb decisively when Space held, or hold altitude gently when Shift-boosting forward
        const targetClimbVy = input.jumpHeld ? 7.8 : 0.85;
        const liftAccel = input.jumpHeld ? TUNING.mechBurstLift : TUNING.mechBurstLift * 0.72;
        if (s.vy < targetClimbVy) {
          s.vy = Math.min(targetClimbVy, s.vy + liftAccel * dt);
        } else {
          s.vy = dampScalar(s.vy, targetClimbVy, 2.2, dt);
        }

        // Continuous heat buildup while jets are roaring
        heat += (TUNING.mechHeatPerThrustSec / heatEfficiency) * dt;
      } else {
        // Unpowered glide or forced Overheat cool-down glide
        const targetSink = overheated ? -TUNING.mechOverheatGlideSink : -TUNING.mechGlideSink;
        const gravScale = cargo ? 1 - (1 - cargo.gravityScale) * 0.25 : 1;
        if (s.vy > targetSink) {
          s.vy -= TUNING.gravity * 0.56 * gravScale * dt;
          if (s.vy < targetSink) s.vy = targetSink;
        } else {
          s.vy = dampScalar(s.vy, targetSink, 2.8, dt);
        }

        // Aerodynamic airbrake when pulling stick opposite to velocity vector (makes precision landings fun!)
        const curHoriz = Math.hypot(s.vx, s.vz);
        let dragRate = TUNING.mechAirDrag;
        if (hasWish && curHoriz > 2.8) {
          const velDotWish = (s.vx * wishX + s.vz * wishZ) / curHoriz;
          if (velDotWish < -0.45) {
            airbraking = true;
            dragRate += (-velDotWish - 0.35) * 4.2;
          }
        }

        const dragFactor = Math.exp(-dragRate * dt);
        s.vx *= dragFactor;
        s.vz *= dragFactor;

        // Heat cools while gliding (radiator fins open!)
        heat = Math.max(0, heat - TUNING.mechCoolRateGlide * heatEfficiency * dt);
        if (overheated && heat <= TUNING.mechOverheatRecover) {
          overheated = false;
          s.mechJustCooled = true;
        }
      }

      // Dev Mode infinite energy: zero heat buildup & never overheats
      if (ctx.infiniteEnergy) {
        heat = 0;
        overheated = false;
      }

      // Check overheat trigger ("Quá nhiệt bộ đẩy")
      if (!overheated && heat >= 1.0) {
        heat = 1.0;
        overheated = true;
        s.mechBurstActive = false;
        s.mechJustOverheated = true;
        this.wasBursting = false;
      }

      // 3. Heavy velocity inertia: align horizontal velocity slowly toward nose heading
      const hSpeed = Math.hypot(s.vx, s.vz);
      if (hSpeed > 0.5) {
        const alignLambda =
          (bursting ? TUNING.mechVelTurnRate * 1.45 : TUNING.mechVelTurnRate) *
          (0.9 + 0.1 * gripBonus);
        const targetVx = fwdX * hSpeed;
        const targetVz = fwdZ * hSpeed;
        s.vx = dampScalar(s.vx, targetVx, alignLambda, dt);
        s.vz = dampScalar(s.vz, targetVz, alignLambda, dt);
      }

      // 4. Strong mountain crosswind push — heavily resisted by the mech chassis, especially during bursts!
      if (_wind.strength > 0.01) {
        const windFactor = bursting ? TUNING.mechBurstWindResist : TUNING.mechWindResist;
        s.vx += _wind.vx * windFactor * dt;
        s.vz += _wind.vz * windFactor * dt;
      }

      // 5. Heavy cargo stability: cargo lateral & restless forces barely budge the armored frame
      if (cargo) {
        s.vx += cargo.forceX * TUNING.mechCargoForceScale * dt;
        s.vz += cargo.forceZ * TUNING.mechCargoForceScale * dt;
        s.vx += cargo.impulseVx * TUNING.mechCargoForceScale;
        s.vz += cargo.impulseVz * TUNING.mechCargoForceScale;
      }

      // Clamp maximum straight-line jet speed & altitude ceiling
      const postSpeed = Math.hypot(s.vx, s.vz);
      if (postSpeed > TUNING.mechMaxSpeed) {
        const sc = TUNING.mechMaxSpeed / postSpeed;
        s.vx *= sc;
        s.vz *= sc;
      }
      if (s.y > 68 && s.vy > 0) {
        s.vy = Math.min(s.vy, 0);
      }

      // 6. Move horizontally with solid cliff/tower collision & integrate altitude
      const moved = moveAndSlideHorizontal(s.x, s.y, s.z, s.vx, s.vz, dt, 0.48);
      s.x = moved.x;
      s.z = moved.z;
      s.vx = moved.vx;
      s.vz = moved.vz;
      if (moved.hitWall && moved.wallImpactSpeed > 1.0) {
        s.wallSlamImpactSpeed = moved.wallImpactSpeed * 0.72;
      }

      const prevY = s.y;
      const prevVy = s.vy;
      s.y += s.vy * dt;

      // Landing detection on mountains, Wind Station deck, rooftops, or city streets
      const groundY = sampleGroundHeight(s.x, s.z, prevY, 0.65);
      if (s.y <= groundY + 0.04 && s.vy <= 0.1) {
        s.y = groundY;
        const impact = Math.abs(prevVy);
        s.vy = 0;
        s.grounded = true;
        s.isFlying = false;
        s.mechBurstActive = false;
        this.wasBursting = false;
        s.justLanded = true;
        // Hydraulic shock struts absorb impact; holding Space braces legs for an even softer cargo touchdown!
        const braceMult = input.jumpHeld ? 0.42 : 0.65;
        s.landImpactSpeed = impact * braceMult;
        if (impact > 2.2) {
          s.mechHeavyLand = true;
        }
        // Heavy landing bleed
        s.vx *= 0.45;
        s.vz *= 0.45;
      }

      // Visual flight attitude (wings wide during flight, pitch forward on bursts, flare up on airbrake)
      const targetSpread = overheated ? 1.0 : bursting ? 0.92 : 1.0;
      s.mechWingSpread = dampScalar(s.mechWingSpread ?? 0.2, targetSpread, 7.5, dt);
      const targetThrust = bursting ? 1.0 : 0.0;
      s.mechThrustLevel = dampScalar(s.mechThrustLevel ?? 0, targetThrust, bursting ? 14 : 6.5, dt);

      const targetPitch = bursting
        ? input.jumpHeld
          ? 0.22
          : -0.28
        : airbraking
          ? 0.16
          : overheated
            ? -0.2
            : -0.08;
      const targetRoll = Math.max(
        -TUNING.mechBankMax,
        Math.min(TUNING.mechBankMax, -(s.mechTurnLag ?? 0) * 0.55),
      );
      s.flightPitch = dampScalar(s.flightPitch, targetPitch, 5.5, dt);
      s.flightRoll = dampScalar(s.flightRoll, targetRoll, 5.2, dt);

      s.speed = Math.hypot(s.vx, s.vz);
      s.running = bursting;
    }

    s.mechHeat = Math.max(0, Math.min(1, heat));
    s.mechOverheated = overheated;
    // Mirror cool headroom into scarfEnergy so shared status readers stay consistent
    s.scarfEnergy = Math.max(0, 1 - s.mechHeat);
    s.turningRate = wrapAnglePi(s.yaw - prevYaw) / Math.max(dt, 1e-4);
  }
}

export function createMechLocomotion(): LocomotionMode {
  return new MechFlightLocomotion();
}
