import { TUNING, type TuningConfig } from '../config/tuning';
import { dampScalar, wrapAnglePi } from '../game/rules';
import type { LocomotionId, PlayerInputFrame } from '../game/types';
import {
  moveAndSlideHorizontal,
  sampleGroundHeight,
  sampleGroundSlope,
} from '../world/collision';
import { sampleCanalRampLaunch, sampleSpeedBumpCrest } from '../world/districtData';
import type {
  CameraProfile,
  LocomotionMode,
  LocomotionState,
  LocomotionUpdateContext,
} from './types';

export interface TwoWheelerProfile {
  readonly id: LocomotionId;
  readonly isMotorized: boolean;
  readonly colliderRadius: number;
  readonly tuningKeys: ReadonlyArray<keyof TuningConfig>;
  getSpecs(): {
    maxSpeed: number;
    downhillMaxSpeed: number;
    accel: number;
    brakeDecel: number;
    coastDrag: number;
    steerLow: number;
    steerHigh: number;
    leanMax: number;
    uphillDrag: number;
    downhillBoost: number;
    bumpHopScale: number;
    crashRebound: number;
    weightShiftMult: number;
    cameraDistance: number;
    cameraHeight: number;
    cameraLookAhead: number;
    cameraFovBoost: number;
  };
}

/**
 * Shared arcade two-wheeler locomotion engine powering both:
 * - tier_1_bike (Xe đạp khung thép): uphill effort with faster pedalling, airy downhill freewheel, nimble in alleys
 * - tier_2_moto (Xe máy giao hàng): crisp throttle, 4-speed RPM/gear shifts, stronger rear box sway on hard corners
 *
 * Zero per-frame allocations; reads TUNING live so ?debug sliders respond immediately.
 */
export class ArcadeTwoWheelerLocomotion implements LocomotionMode {
  readonly id: LocomotionId;
  readonly tuningKeys: ReadonlyArray<keyof TuningConfig>;
  private readonly profile: TwoWheelerProfile;

  private forwardSpeed = 0;
  private bumpCooldown = 0;
  private crashCooldown = 0;
  private pedalTickAccum = 0;
  private freewheelTickAccum = 0;
  private prevGear = 1;
  private boxSwayVel = 0;
  private pitchOffset = 0;
  private pitchOffsetVel = 0;

  constructor(profile: TwoWheelerProfile) {
    this.profile = profile;
    this.id = profile.id;
    this.tuningKeys = profile.tuningKeys;
  }

  getCameraProfile(): CameraProfile {
    const sp = this.profile.getSpecs();
    return {
      distance: sp.cameraDistance,
      height: sp.cameraHeight,
      baseFov: TUNING.cameraBaseFov + 2,
      runFovBoost: sp.cameraFovBoost,
      lookAhead: sp.cameraLookAhead,
    };
  }

  enter(state: LocomotionState): void {
    const fx = Math.sin(state.yaw);
    const fz = Math.cos(state.yaw);
    this.forwardSpeed = state.vx * fx + state.vz * fz;
    this.bumpCooldown = 0;
    this.crashCooldown = 0;
    this.pedalTickAccum = 0;
    this.freewheelTickAccum = 0;
    this.prevGear = 1;
    this.boxSwayVel = 0;
    this.pitchOffset = 0;
    this.pitchOffsetVel = 0;

    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.isFlying = false;
    state.wingDeploy = 0;
    state.wingDeployVel = 0;
    state.diveBlend = 0;
    state.flapPulse = 0;
    state.flareBlend = 0;
    state.flightPitch = 0;
    state.flightRoll = 0;
    state.inThermal = false;
    state.thermalStrength = 0;
    state.skimFactor = 0;
    state.vehicleLean = 0;
    state.vehiclePitch = sampleGroundSlope(state.x, state.z, state.yaw);
    state.steerAngle = 0;
    state.pedalCadence = 0;
    state.engineRpm = this.profile.isMotorized ? 0.14 : 0;
    state.engineGear = 1;
    state.boxSway = 0;
    state.braking = false;
    state.justShiftedGear = false;
    state.justCrashed = false;
    state.pedalTicked = false;
    state.freewheelTicked = false;
  }

  exit(state: LocomotionState): void {
    this.forwardSpeed = 0;
    this.pitchOffset = 0;
    this.pitchOffsetVel = 0;
    state.turningRate = 0;
    state.vehicleLean = 0;
    state.vehiclePitch = 0;
    state.steerAngle = 0;
    state.pedalCadence = 0;
    state.engineRpm = 0;
    state.engineGear = 1;
    state.boxSway = 0;
    state.braking = false;
    state.justShiftedGear = false;
    state.justCrashed = false;
    state.pedalTicked = false;
    state.freewheelTicked = false;
  }

  update(dt: number, input: PlayerInputFrame, ctx: LocomotionUpdateContext): void {
    const s = ctx.state;
    const cargo = ctx.cargoEffect;
    const sp = this.profile.getSpecs();

    // Reset per-step one-shot flags
    s.justJumped = false;
    s.justLanded = false;
    s.landImpactSpeed = 0;
    s.wallSlamImpactSpeed = 0;
    s.steppedThisFrame = false;
    s.justUnfoldedWings = false;
    s.justFlapped = false;
    s.justFoldedWings = false;
    s.justPassedRing = false;
    s.justShiftedGear = false;
    s.justCrashed = false;
    s.pedalTicked = false;
    s.freewheelTicked = false;

    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    this.crashCooldown = Math.max(0, this.crashCooldown - dt);

    // Sync forwardSpeed cleanly from state velocity (preserves external impulses like restless shove)
    const curFwdX = Math.sin(s.yaw);
    const curFwdZ = Math.cos(s.yaw);
    const curRightX = Math.cos(s.yaw);
    const curRightZ = -Math.sin(s.yaw);
    const measuredFwd = s.vx * curFwdX + s.vz * curFwdZ;
    let lateralVel = s.vx * curRightX + s.vz * curRightZ;
    this.forwardSpeed = measuredFwd;

    const gripMult = (cargo ? cargo.gripMultiplier : 1.0) * (ctx.gripBonus ?? 1.0);
    const gravityMult = cargo ? cargo.gravityScale : 1.0;
    const controlNoise = cargo ? cargo.controlNoiseX : 0;

    // 1. Sample terrain slope along heading (+uphill, -downhill)
    const slopePitch = s.grounded ? sampleGroundSlope(s.x, s.z, s.yaw, s.y) : 0;
    const sinSlope = Math.sin(slopePitch);

    // 2. Throttle, braking & reverse push
    const throttleIn = input.moveY;
    const braking = input.sprint || (throttleIn < -0.15 && this.forwardSpeed > 0.6);
    s.braking = braking;

    const absSpeed = Math.abs(this.forwardSpeed);
    const speedNormFlat = Math.min(1, absSpeed / Math.max(1, sp.maxSpeed));
    let longAccelApplied = 0;

    if (s.grounded) {
      if (braking) {
        const brakeForce = sp.brakeDecel * (0.65 + 0.35 * gripMult);
        if (this.forwardSpeed > 0) {
          const prevSpd = this.forwardSpeed;
          this.forwardSpeed = Math.max(0, this.forwardSpeed - brakeForce * dt);
          if (prevSpd > 0.4) longAccelApplied = -brakeForce;
        } else {
          const prevSpd = this.forwardSpeed;
          this.forwardSpeed = Math.min(0, this.forwardSpeed + brakeForce * dt);
          if (prevSpd < -0.4) longAccelApplied = brakeForce;
        }
      } else if (throttleIn > 0.05) {
        // Taper acceleration gently near flat top speed; downhill gravity can carry above flat cap!
        const topRatio = Math.max(0, Math.min(1, this.forwardSpeed / Math.max(1, sp.maxSpeed)));
        const torqueCurve = this.profile.isMotorized
          ? 1.15 - topRatio * 0.58 // Moto pulls punchy from standstill through mid-range
          : 1.0 - topRatio * 0.62; // Bike accelerates briskly off the line then tapers smoothly
        const driveAccel = sp.accel * throttleIn * Math.max(0.18, torqueCurve);
        if (this.forwardSpeed < sp.maxSpeed) {
          this.forwardSpeed = Math.min(sp.maxSpeed, this.forwardSpeed + driveAccel * dt);
          longAccelApplied = driveAccel;
        } else {
          // Already above flat top speed (e.g., downhill freewheel) -> let aerodynamic drag gently bleed it
          this.forwardSpeed = Math.max(
            sp.maxSpeed,
            this.forwardSpeed - sp.coastDrag * 0.55 * dt,
          );
        }
      } else if (throttleIn < -0.15 && this.forwardSpeed <= 0.6) {
        // Gentle foot-push reverse (max -2.8 m/s) for backing out of tight alleys
        const reverseCap = this.profile.isMotorized ? -2.8 : -2.4;
        this.forwardSpeed = Math.max(reverseCap, this.forwardSpeed + throttleIn * 7.5 * dt);
        longAccelApplied = throttleIn * 4.5;
      } else {
        // Coasting / free-wheeling drag
        const drag = sp.coastDrag * dt;
        if (Math.abs(this.forwardSpeed) <= drag) {
          this.forwardSpeed = 0;
        } else {
          this.forwardSpeed -= Math.sign(this.forwardSpeed) * drag;
        }
      }

      // 3. Slope physics: bike struggles uphill & flies freely downhill; moto climbs confidently
      if (sinSlope > 0.008) {
        const uphillForce = sp.uphillDrag * sinSlope;
        this.forwardSpeed -= uphillForce * dt;
        // Bike still creeps uphill when pedalling (never stalls backwards while holding W)
        if (throttleIn > 0.1 && this.forwardSpeed < 2.2) {
          this.forwardSpeed = Math.min(2.2, this.forwardSpeed + sp.accel * 0.6 * dt);
        }
      } else if (sinSlope < -0.008 && !braking) {
        const downhillForce = sp.downhillBoost * -sinSlope;
        this.forwardSpeed += downhillForce * dt;
      }

      // Clamp between reverse cap and downhill max speed
      this.forwardSpeed = Math.max(-3.0, Math.min(sp.downhillMaxSpeed, this.forwardSpeed));
    } else {
      // Gentle air drag while airborne over speed bumps
      this.forwardSpeed *= Math.exp(-0.35 * dt);
    }

    // 4. Steering that narrows smoothly with speed (+ subtle cargo noise)
    const rawSteer = -input.moveX + (controlNoise !== 0 ? controlNoise * 0.35 : 0);
    const clampedSteer = Math.max(-1, Math.min(1, rawSteer));

    // Steering authority: nimble when moving slowly in alleys, narrower arc at top speed
    const steerRateBase = sp.steerLow + (sp.steerHigh - sp.steerLow) * Math.min(1, speedNormFlat * 0.92);
    const brakeDriftActive = braking && Math.abs(clampedSteer) > 0.32 && absSpeed > 4.2;
    const brakeTurnBonus = brakeDriftActive ? 1.24 : braking && absSpeed > 2.5 ? 1.14 : 1.0;
    const airSteerMult = s.grounded ? 1.0 : 0.35;
    const moveGate = absSpeed > 0.12 ? Math.min(1, 0.34 + absSpeed / 2.2) : 0;
    const reverseFlip = this.forwardSpeed < -0.1 ? -1 : 1;

    const prevYaw = s.yaw;
    const yawDelta = clampedSteer * steerRateBase * brakeTurnBonus * airSteerMult * moveGate * reverseFlip * dt;
    s.yaw = wrapAnglePi(s.yaw + yawDelta);
    const actualTurnRate = dt > 1e-4 ? wrapAnglePi(s.yaw - prevYaw) / dt : 0;
    s.turningRate = dampScalar(s.turningRate, actualTurnRate, 12, dt);

    // Visual handlebar angle & banking lean into turns
    const targetSteerVisual = clampedSteer * (0.48 - 0.26 * speedNormFlat);
    s.steerAngle = dampScalar(s.steerAngle, targetSteerVisual, 14, dt);

    const leanSpeedFactor = Math.min(1, absSpeed / 4.0);
    const targetLean = Math.max(
      -sp.leanMax,
      Math.min(sp.leanMax, -clampedSteer * sp.leanMax * leanSpeedFactor * (brakeDriftActive ? 1.08 : 1)),
    );
    s.vehicleLean = dampScalar(s.vehicleLean, targetLean, 9.5, dt);

    // 5. Recompose world velocity with genuine tire slip-angle & controlled brake-drift
    const fwdX = Math.sin(s.yaw);
    const fwdZ = Math.cos(s.yaw);
    const rightX = Math.cos(s.yaw);
    const rightZ = -Math.sin(s.yaw);

    // Centrifugal tire slip transfers a realistic slice of forward momentum outward during fast turns
    if (s.grounded && absSpeed > 3.0) {
      const baseSlip = (this.profile.isMotorized ? 0.24 : 0.14) / Math.max(0.55, gripMult);
      const slipTransfer = brakeDriftActive ? baseSlip * 2.1 : baseSlip;
      lateralVel = Math.max(
        -4.8,
        Math.min(4.8, lateralVel - yawDelta * this.forwardSpeed * slipTransfer),
      );
    }

    // Lateral tire grip bleeds sideways slide (softer during controlled brake-drift, crisp on exit!)
    const lateralDamp = s.grounded
      ? (brakeDriftActive ? 4.4 : 9.8) * gripMult
      : 1.2;
    lateralVel *= Math.exp(-lateralDamp * dt);

    // Cornering centrifugal G-force pushes delivery box & amplifies weight_shift on moto!
    const cornerG = actualTurnRate * Math.max(0, this.forwardSpeed);
    const targetBoxSway = Math.max(
      -0.48,
      Math.min(
        0.48,
        -cornerG * (this.profile.isMotorized ? 0.025 : 0.007) +
          (cargo ? cargo.boxTiltZ * (this.profile.isMotorized ? sp.weightShiftMult : 0.65) : 0),
      ),
    );
    const swayAcc = (targetBoxSway - s.boxSway) * 52 - this.boxSwayVel * 7.5;
    this.boxSwayVel += swayAcc * dt;
    s.boxSway = Math.max(-0.55, Math.min(0.55, s.boxSway + this.boxSwayVel * dt));

    let vx = fwdX * this.forwardSpeed + rightX * lateralVel;
    let vz = fwdZ * this.forwardSpeed + rightZ * lateralVel;

    if (cargo) {
      // Scale weight_shift / lateral cargo forces cleanly (moto hard corners swing the box much harder!)
      const cornerAmplifier =
        this.profile.isMotorized && Math.abs(cornerG) > 6.5
          ? sp.weightShiftMult
          : this.profile.isMotorized
            ? 1.25
            : sp.weightShiftMult;
      vx += cargo.forceX * cornerAmplifier * dt + cargo.impulseVx;
      vz += cargo.forceZ * cornerAmplifier * dt + cargo.impulseVz;
    }

    // 6. East Canal launch ramps (physical leap across 6.2m canal!) + small air on speed bumps + coyote/buffer hop
    if (s.grounded) {
      s.coyoteTimer = 0.12;
    } else {
      s.coyoteTimer = Math.max(0, s.coyoteTimer - dt);
    }
    if (input.jumpPressed) {
      s.jumpBufferTimer = 0.14;
    } else {
      s.jumpBufferTimer = Math.max(0, s.jumpBufferTimer - dt);
    }

    if (s.grounded && this.bumpCooldown <= 0) {
      const canalLaunchVy = sampleCanalRampLaunch(s.x, s.z, vx);
      if (canalLaunchVy > 0) {
        s.vy = canalLaunchVy;
        // Carry clean forward horizontal speed across the 6.2m canal span on bicycle/motorbike
        const minCrossSpeed = 10.2;
        if (Math.abs(vx) < minCrossSpeed) {
          vx = Math.sign(vx) * minCrossSpeed;
          this.forwardSpeed = Math.max(this.forwardSpeed, minCrossSpeed);
        }
        s.grounded = false;
        s.coyoteTimer = 0;
        this.bumpCooldown = 0.7;
        s.justJumped = true;
      } else if (this.forwardSpeed > 5.2) {
        const crest = sampleSpeedBumpCrest(s.x, s.z);
        if (crest > 0.28) {
          const launchVy = Math.max(
            2.2,
            Math.min(5.2, this.forwardSpeed * sp.bumpHopScale * (0.65 + 0.35 * crest)),
          );
          s.vy = launchVy;
          s.grounded = false;
          s.coyoteTimer = 0;
          this.bumpCooldown = 0.55;
          s.justJumped = true;
        }
      }
    }
    if (s.jumpBufferTimer > 0 && s.coyoteTimer > 0) {
      // Gentle hop (stronger on nimble steel bike, modest suspension pop on heavier motorbike)
      const hopVel = this.profile.isMotorized ? 4.2 : 5.2;
      s.vy = hopVel * (1 + (1 - gravityMult) * 0.25);
      s.grounded = false;
      s.coyoteTimer = 0;
      s.jumpBufferTimer = 0;
      s.justJumped = true;
    }

    // 7. Horizontal move & slide + forgiving alley wall-scrape vs crisp head-on crash rebound
    const preSlideSpeed = Math.hypot(vx, vz);
    const slide = moveAndSlideHorizontal(
      s.x,
      s.y,
      s.z,
      vx,
      vz,
      dt,
      this.profile.colliderRadius,
    );
    s.x = slide.x;
    s.z = slide.z;
    s.vx = slide.vx;
    s.vz = slide.vz;

    if (slide.hitWall && slide.wallImpactSpeed > 0.6) {
      const impactRatio = slide.wallImpactSpeed / Math.max(1, preSlideSpeed);
      const isHardCrash =
        (impactRatio >= 0.44 && slide.wallImpactSpeed > 2.5) ||
        slide.wallImpactSpeed > 6.2;

      if (isHardCrash && this.crashCooldown <= 0) {
        s.wallSlamImpactSpeed = slide.wallImpactSpeed;
        s.justCrashed = true;
        this.crashCooldown = 0.42;

        // Rebound cleanly along wall normal & scrub forward speed slightly
        const reboundSpeed = Math.min(5.2, Math.max(1.6, slide.wallImpactSpeed * sp.crashRebound));
        s.vx = slide.vx * 0.45 + slide.hitNormalX * reboundSpeed;
        s.vz = slide.vz * 0.45 + slide.hitNormalZ * reboundSpeed;
        // Kick box sway & fork compression from impact
        this.boxSwayVel += (s.yaw >= 0 ? 1 : -1) * Math.min(5.5, slide.wallImpactSpeed * 0.45);
        this.pitchOffsetVel -= Math.min(2.2, slide.wallImpactSpeed * 0.25);
      } else if (!isHardCrash) {
        // Shallow glancing alley scrape: slide smoothly along wall without jarring bounce-back
        s.vx = slide.vx * 0.94 + slide.hitNormalX * 0.4;
        s.vz = slide.vz * 0.94 + slide.hitNormalZ * 0.4;
        this.boxSwayVel += (slide.hitNormalX * rightX + slide.hitNormalZ * rightZ) * 1.4;
      }
    }

    // 8. Vertical gravity & continuous terrain grounding (follows slopes & curbs smoothly)
    const wasGrounded = s.grounded;
    const prevVy = s.vy;

    if (!s.grounded) {
      s.vy -= TUNING.gravity * gravityMult * dt;
      s.y += s.vy * dt;
    }

    const groundY = sampleGroundHeight(s.x, s.z, s.y, TUNING.curbStepHeight + 0.16);
    if (s.y <= groundY + 0.04 && s.vy <= 0.15) {
      if (!wasGrounded) {
        s.justLanded = true;
        s.landImpactSpeed = Math.max(0, -prevVy);
        // Landing fork compression pulse
        this.pitchOffsetVel -= Math.min(1.8, Math.max(0.3, -prevVy * 0.22));
      }
      s.y = groundY;
      s.vy = 0;
      s.grounded = true;
    } else if (wasGrounded && s.y - groundY > 0.34) {
      // Dropped off a crest or lip -> small natural air!
      s.grounded = false;
    } else if (wasGrounded) {
      // Stick smoothly to downhill slopes without hopping every frame
      s.y = groundY;
      s.vy = 0;
    }

    s.speed = Math.hypot(s.vx, s.vz);
    s.running = s.speed > sp.maxSpeed * 0.72;

    // 9. Vehicle pitch follows slope + spring-damped throttle squat & braking fork-dive
    const pitchScale = longAccelApplied >= 0
      ? (this.profile.isMotorized ? 0.0055 : 0.0038)
      : (this.profile.isMotorized ? 0.0068 : 0.0052);
    const targetPitchOffset = s.grounded
      ? Math.max(-0.14, Math.min(0.11, longAccelApplied * pitchScale))
      : 0;
    const pitchSpringAcc = (targetPitchOffset - this.pitchOffset) * 38 - this.pitchOffsetVel * 8.4;
    this.pitchOffsetVel += pitchSpringAcc * dt;
    this.pitchOffset = Math.max(-0.16, Math.min(0.13, this.pitchOffset + this.pitchOffsetVel * dt));

    const targetPitch = s.grounded
      ? slopePitch + this.pitchOffset
      : Math.max(-0.24, Math.min(0.28, s.vy * 0.048));
    s.vehiclePitch = dampScalar(s.vehiclePitch, targetPitch, 12, dt);

    // 10. Rolling wheels + bicycle pedalling cadence OR motorbike 4-speed RPM/gears
    const signedRollSpeed = s.vx * fwdX + s.vz * fwdZ;
    const wheelRadius = this.profile.isMotorized ? 0.3 : 0.34;
    s.wheelSpin += (signedRollSpeed / wheelRadius) * dt;

    if (!this.profile.isMotorized) {
      // Bicycle: pedalling speeds up noticeably when pushing uphill, stops & clicks when freewheeling downhill!
      const isPedalling = throttleIn > 0.08 && !braking && s.grounded;
      const isFreewheeling = !isPedalling && signedRollSpeed > 3.5 && s.grounded;

      if (isPedalling) {
        // Uphill effort increases pedalling cadence visibly ("đạp dốc mệt")!
        const uphillEffort = Math.max(0, sinSlope) * 28.0;
        const targetCadence = 4.6 + Math.min(1, absSpeed / sp.maxSpeed) * 5.2 + uphillEffort;
        s.pedalCadence = dampScalar(s.pedalCadence, targetCadence, 10, dt);
        s.pedalPhase += s.pedalCadence * dt;

        // Subtle dry-chain tick every half revolution ("Sên hơi khô dầu")
        this.pedalTickAccum += s.pedalCadence * dt;
        if (this.pedalTickAccum >= Math.PI) {
          this.pedalTickAccum -= Math.PI;
          s.pedalTicked = true;
        }
      } else {
        s.pedalCadence = dampScalar(s.pedalCadence, 0, 8, dt);
        if (isFreewheeling) {
          this.freewheelTickAccum += signedRollSpeed * dt;
          if (this.freewheelTickAccum >= 2.2) {
            this.freewheelTickAccum = 0;
            s.freewheelTicked = true;
          }
        }
      }
      s.engineRpm = 0;
      s.engineGear = 1;
    } else {
      // Motorbike: crisp 4-speed gearbox with hysteresis & lively RPM sweep
      const spd = Math.max(0, signedRollSpeed);
      let gear = this.prevGear;
      if (gear === 1 && spd > 6.6) gear = 2;
      else if (gear === 2 && spd > 11.8) gear = 3;
      else if (gear === 3 && spd > 16.4) gear = 4;
      else if (gear === 4 && spd < 14.5) gear = 3;
      else if (gear === 3 && spd < 9.8) gear = 2;
      else if (gear === 2 && spd < 4.8) gear = 1;

      if (gear > this.prevGear) {
        s.justShiftedGear = true;
      }
      this.prevGear = gear;
      s.engineGear = gear;

      const gearLow = gear === 1 ? 0 : gear === 2 ? 4.8 : gear === 3 ? 9.8 : 14.5;
      const gearHigh = gear === 1 ? 7.2 : gear === 2 ? 12.6 : gear === 3 ? 17.4 : sp.downhillMaxSpeed;
      const inGearRatio = Math.max(0, Math.min(1, (spd - gearLow) / Math.max(1, gearHigh - gearLow)));
      const throttleBlip = throttleIn > 0.05 ? 0.14 * throttleIn : 0;
      const targetRpm = Math.min(1, 0.16 + inGearRatio * 0.72 + throttleBlip);
      s.engineRpm = dampScalar(s.engineRpm, targetRpm, 12, dt);
      s.pedalCadence = 0;
    }
  }
}
