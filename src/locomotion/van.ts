import { TUNING, type TuningConfig } from '../config/tuning';
import { dampScalar, wrapAnglePi } from '../game/rules';
import type { LocomotionId, PlayerInputFrame } from '../game/types';
import {
  moveAndSlideHorizontal,
  sampleGroundHeight,
} from '../world/collision';
import { sampleCanalRampLaunch } from '../world/districtData';
import type {
  CameraProfile,
  LocomotionMode,
  LocomotionState,
  LocomotionUpdateContext,
} from './types';

const VAN_COLLIDER_RADIUS = 1.18;
const HALF_TRACK = 0.88;
const HALF_WHEELBASE = 1.56;
const WHEEL_RADIUS = 0.37;
const MAX_SUBSTEP_DT = 1 / 60;
const UPSIDE_DOWN_THRESHOLD_RAD = 1.35; // ~77 degrees rolled onto side or roof

/**
 * Arcade 4-wheel suspension van locomotion (tier_3_van — Xe tải thùng kín).
 *
 * Feel:
 * - Heavier, wider, slower to turn than motorbike with smooth steering inertia.
 * - 4-wheel corner ground sampling drives real chassis pitch/roll & independent wheel bounce.
 * - Pronounced body roll in corners + nose squat on throttle & dive under heavy braking.
 * - Strong low-end torque climbs steep Đèo Đông mountain pass grades confidently.
 * - Fixed substeps (<= 1/60 s) guarantee identical, oscillation-free control at 30 fps and 60 fps.
 * - Never gets stuck flipped: spending 3 s upside down triggers a smooth automatic self-right.
 */
export class VanLocomotion implements LocomotionMode {
  readonly id: LocomotionId = 'tier_3_van';
  readonly tuningKeys: ReadonlyArray<keyof TuningConfig> = [
    'vanMaxSpeed',
    'vanAccel',
    'vanBrakeDecel',
    'vanSteerLow',
    'vanSteerHigh',
    'vanBodyRollMax',
    'vanSuspStiffness',
    'vanSuspDamping',
    'vanCameraDistance',
    'vanCameraHeight',
    'vanAutoRightSec',
  ];

  private forwardSpeed = 0;
  private steerSmoothed = 0;
  private suspOffset = 0;
  private suspVel = 0;
  private bodyRoll = 0;
  private bodyRollVel = 0;
  private bodyPitchOffset = 0;
  private bodyPitchVel = 0;
  private flipRoll = 0;
  private flipRollVel = 0;
  private upsideDownTimer = 0;
  private autoRighting = false;
  private prevGroundCenterY = 0;
  private prevGear = 1;
  private crashCooldown = 0;
  private rampCooldown = 0;
  private shudderClock = 0;

  getCameraProfile(): CameraProfile {
    return {
      distance: TUNING.vanCameraDistance,
      height: TUNING.vanCameraHeight,
      baseFov: TUNING.cameraBaseFov + 3,
      runFovBoost: TUNING.vanCameraFovBoost,
      lookAhead: TUNING.vanCameraLookAhead,
    };
  }

  enter(state: LocomotionState): void {
    const fx = Math.sin(state.yaw);
    const fz = Math.cos(state.yaw);
    this.forwardSpeed = state.vx * fx + state.vz * fz;
    this.steerSmoothed = 0;
    this.suspOffset = 0;
    this.suspVel = 0;
    this.bodyRoll = 0;
    this.bodyRollVel = 0;
    this.bodyPitchOffset = 0;
    this.bodyPitchVel = 0;
    this.flipRoll = state.vanFlipRoll ?? 0;
    this.flipRollVel = 0;
    this.upsideDownTimer = state.vanUpsideDownTimer ?? 0;
    this.autoRighting = false;
    this.prevGroundCenterY = state.y;
    this.prevGear = 1;
    this.crashCooldown = 0;
    this.rampCooldown = 0;
    this.shudderClock = 0;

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
    state.vehiclePitch = 0;
    state.steerAngle = 0;
    state.pedalCadence = 0;
    state.engineRpm = 0.14;
    state.engineGear = 1;
    state.boxSway = 0;
    state.braking = false;
    state.justShiftedGear = false;
    state.justCrashed = false;
    state.pedalTicked = false;
    state.freewheelTicked = false;

    state.vanSuspY = 0;
    state.vanBodyRoll = 0;
    state.vanBodyPitch = 0;
    state.vanFlipRoll = this.flipRoll;
    state.vanUpsideDownTimer = this.upsideDownTimer;
    state.vanAutoRighting = false;
    state.vanWheelCompressFL = 0;
    state.vanWheelCompressFR = 0;
    state.vanWheelCompressRL = 0;
    state.vanWheelCompressRR = 0;
    state.vanRearLift = 0;
    state.vanStalled = false;
  }

  exit(state: LocomotionState): void {
    this.forwardSpeed = 0;
    this.steerSmoothed = 0;
    state.turningRate = 0;
    state.vehicleLean = 0;
    state.steerAngle = 0;
    state.engineRpm = 0;
    state.engineGear = 1;
    state.braking = false;
    state.justShiftedGear = false;
    state.justCrashed = false;
  }

  /**
   * Forces a rollover angle (e.g. from an extreme embankment drop or automated flip test)
   * so the 3-second auto-right safety mechanism can be exercised deterministically.
   */
  forceFlip(state: LocomotionState, rollRad: number = Math.PI): void {
    this.flipRoll = rollRad;
    this.flipRollVel = 0;
    this.upsideDownTimer = 0;
    this.autoRighting = false;
    state.vanFlipRoll = rollRad;
    state.vanUpsideDownTimer = 0;
    state.vanAutoRighting = false;
  }

  update(dt: number, input: PlayerInputFrame, ctx: LocomotionUpdateContext): void {
    const safeDt = Math.min(0.05, Math.max(0.0001, dt));
    const steps = safeDt > MAX_SUBSTEP_DT * 1.08 ? Math.ceil(safeDt / MAX_SUBSTEP_DT) : 1;
    const subDt = safeDt / steps;

    const s = ctx.state;
    // Reset per-frame one-shot events once before substeps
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

    for (let i = 0; i < steps; i++) {
      this.stepPhysics(subDt, input, ctx);
    }
  }

  private stepPhysics(dt: number, input: PlayerInputFrame, ctx: LocomotionUpdateContext): void {
    const s = ctx.state;
    const cargo = ctx.cargoEffect;
    const incident = ctx.vanIncident;
    const latchLocked = ctx.vanLatchLocked ?? true;

    this.crashCooldown = Math.max(0, this.crashCooldown - dt);
    this.rampCooldown = Math.max(0, this.rampCooldown - dt);
    this.shudderClock += dt;

    // Sync any external flipRoll injection (e.g. tests mutating state.vanFlipRoll)
    if (typeof s.vanFlipRoll === 'number' && Math.abs(s.vanFlipRoll - this.flipRoll) > 0.25) {
      this.flipRoll = s.vanFlipRoll;
    }

    // 1. Auto-right safety check (never unrecoverable if flipped upside down)
    const isUpsideDown = Math.abs(this.flipRoll) > UPSIDE_DOWN_THRESHOLD_RAD;
    if (isUpsideDown && !this.autoRighting) {
      this.upsideDownTimer += dt;
      if (this.upsideDownTimer >= TUNING.vanAutoRightSec) {
        this.autoRighting = true;
        this.upsideDownTimer = 0;
        // Small upward hop clear of the pavement as chassis rights itself
        s.vy = Math.max(s.vy, 2.8);
        s.grounded = false;
      }
    } else if (!isUpsideDown) {
      this.upsideDownTimer = Math.max(0, this.upsideDownTimer - dt * 2.5);
    }

    if (this.autoRighting) {
      const springAcc = -this.flipRoll * 38 - this.flipRollVel * 9.5;
      this.flipRollVel += springAcc * dt;
      this.flipRoll += this.flipRollVel * dt;
      if (Math.abs(this.flipRoll) < 0.03 && Math.abs(this.flipRollVel) < 0.15) {
        this.flipRoll = 0;
        this.flipRollVel = 0;
        this.autoRighting = false;
      }
    } else if (!isUpsideDown && Math.abs(this.flipRoll) > 0.0005) {
      // Passive self-stabilizing return when slightly tilted (< 77 deg)
      const returnAcc = -this.flipRoll * 18 - this.flipRollVel * 6.5;
      this.flipRollVel += returnAcc * dt;
      this.flipRoll += this.flipRollVel * dt;
    }

    const immobilizedByFlip = isUpsideDown || this.autoRighting;

    // 2. Decompose current velocity into heading frame
    const curFwdX = Math.sin(s.yaw);
    const curFwdZ = Math.cos(s.yaw);
    const curRightX = Math.cos(s.yaw);
    const curRightZ = -Math.sin(s.yaw);
    this.forwardSpeed = s.vx * curFwdX + s.vz * curFwdZ;
    let lateralVel = s.vx * curRightX + s.vz * curRightZ;

    // 3. Four-wheel raycast/height-field sampling around van footprint
    const hFL = sampleGroundHeight(
      s.x + curFwdX * HALF_WHEELBASE - curRightX * HALF_TRACK,
      s.z + curFwdZ * HALF_WHEELBASE - curRightZ * HALF_TRACK,
      s.y,
      0.85,
    );
    const hFR = sampleGroundHeight(
      s.x + curFwdX * HALF_WHEELBASE + curRightX * HALF_TRACK,
      s.z + curFwdZ * HALF_WHEELBASE + curRightZ * HALF_TRACK,
      s.y,
      0.85,
    );
    const hRL = sampleGroundHeight(
      s.x - curFwdX * HALF_WHEELBASE - curRightX * HALF_TRACK,
      s.z - curFwdZ * HALF_WHEELBASE - curRightZ * HALF_TRACK,
      s.y,
      0.85,
    );
    const hRR = sampleGroundHeight(
      s.x - curFwdX * HALF_WHEELBASE + curRightX * HALF_TRACK,
      s.z - curFwdZ * HALF_WHEELBASE + curRightZ * HALF_TRACK,
      s.y,
      0.85,
    );
    const centerGroundY = sampleGroundHeight(s.x, s.z, s.y, 0.72);
    // Clamp per-wheel ground deltas so passing a curb lip or bridge seam never spikes chassis tilt
    const cFL = centerGroundY + Math.max(-0.45, Math.min(0.45, hFL - centerGroundY));
    const cFR = centerGroundY + Math.max(-0.45, Math.min(0.45, hFR - centerGroundY));
    const cRL = centerGroundY + Math.max(-0.45, Math.min(0.45, hRL - centerGroundY));
    const cRR = centerGroundY + Math.max(-0.45, Math.min(0.45, hRR - centerGroundY));
    const frontAvgY = 0.5 * (cFL + cFR);
    const rearAvgY = 0.5 * (cRL + cRR);
    const leftAvgY = 0.5 * (cFL + cRL);
    const rightAvgY = 0.5 * (cFR + cRR);

    const terrainPitch = Math.atan2(frontAvgY - rearAvgY, HALF_WHEELBASE * 2);
    const terrainRoll = Math.atan2(leftAvgY - rightAvgY, HALF_TRACK * 2);
    const sinSlope = Math.sin(terrainPitch);

    // 4. Incident disruptions (stall, sideways pull, rollback/rear lift)
    const stalled = Boolean(incident?.stalled);
    const incidentPull = incident?.lateralPull ?? 0;
    const rollbackFactor = incident?.rollbackFactor ?? 0;
    const shudder = incident?.shudder ?? 0;
    s.vanStalled = stalled;

    const baseGrip = (cargo ? cargo.gripMultiplier : 1.0) * (ctx.gripBonus ?? 1.0);
    const gripMult = Math.max(0.35, baseGrip * (1 - rollbackFactor * 0.48));
    const gravityMult = cargo ? Math.max(0.75, cargo.gravityScale) : 1.0;

    // 5. Throttle, braking & reverse (heavier, steadier acceleration than motorbike)
    const throttleIn = immobilizedByFlip ? 0 : input.moveY;
    const braking = input.sprint || (throttleIn < -0.15 && this.forwardSpeed > 0.7);
    s.braking = braking;

    const absSpeed = Math.abs(this.forwardSpeed);
    const speedNorm = Math.min(1, absSpeed / Math.max(1, TUNING.vanMaxSpeed));
    let longAccelApplied = 0;

    if (s.grounded) {
      if (immobilizedByFlip) {
        const drag = 12 * dt;
        this.forwardSpeed =
          Math.abs(this.forwardSpeed) <= drag
            ? 0
            : this.forwardSpeed - Math.sign(this.forwardSpeed) * drag;
      } else if (braking) {
        const brakeForce = TUNING.vanBrakeDecel * (0.55 + 0.45 * gripMult);
        if (this.forwardSpeed > 0) {
          this.forwardSpeed = Math.max(0, this.forwardSpeed - brakeForce * dt);
          longAccelApplied = -brakeForce;
        } else {
          this.forwardSpeed = Math.min(0, this.forwardSpeed + brakeForce * dt);
          longAccelApplied = brakeForce;
        }
      } else if (stalled) {
        // Engine dead: van coasts/drags to a halt, urging player to pull over and open rear doors
        const stallDrag = (TUNING.vanCoastDrag + 2.4) * dt;
        if (Math.abs(this.forwardSpeed) <= stallDrag) {
          this.forwardSpeed = 0;
        } else {
          this.forwardSpeed -= Math.sign(this.forwardSpeed) * stallDrag;
        }
      } else if (throttleIn > 0.05) {
        // Strong diesel torque curve: confident off-line pull and steady climb up Đèo Đông
        const topRatio = Math.max(0, Math.min(1, this.forwardSpeed / Math.max(1, TUNING.vanMaxSpeed)));
        const torqueCurve = 1.08 - topRatio * 0.6;
        const driveAccel = TUNING.vanAccel * throttleIn * Math.max(0.22, torqueCurve);
        if (this.forwardSpeed < TUNING.vanMaxSpeed) {
          this.forwardSpeed = Math.min(TUNING.vanMaxSpeed, this.forwardSpeed + driveAccel * dt);
          longAccelApplied = driveAccel;
        } else {
          this.forwardSpeed = Math.max(
            TUNING.vanMaxSpeed,
            this.forwardSpeed - TUNING.vanCoastDrag * 0.45 * dt,
          );
        }
      } else if (throttleIn < -0.15 && this.forwardSpeed <= 0.7) {
        const revAccel = 6.2;
        this.forwardSpeed = Math.max(
          -TUNING.vanReverseSpeed,
          this.forwardSpeed + throttleIn * revAccel * dt,
        );
        longAccelApplied = throttleIn * revAccel;
      } else {
        const drag = TUNING.vanCoastDrag * dt;
        if (Math.abs(this.forwardSpeed) <= drag) {
          this.forwardSpeed = 0;
        } else {
          this.forwardSpeed -= Math.sign(this.forwardSpeed) * drag;
        }
      }

      // Slope response (van climbs steep pass cleanly, rolls faster downhill)
      if (sinSlope > 0.008) {
        this.forwardSpeed -= TUNING.vanUphillDrag * sinSlope * dt;
        if (!stalled && !immobilizedByFlip && throttleIn > 0.1 && this.forwardSpeed < 5.4) {
          this.forwardSpeed = Math.min(5.4, this.forwardSpeed + TUNING.vanAccel * 0.65 * dt);
        }
      } else if (sinSlope < -0.008 && !braking) {
        this.forwardSpeed += TUNING.vanDownhillBoost * -sinSlope * dt;
      }

      // Float_rollback incident actively tugs the van backward when rear traction floats!
      if (rollbackFactor > 0.05 && !braking) {
        const pullBack = (3.4 + Math.max(0, sinSlope) * 14.0) * rollbackFactor;
        this.forwardSpeed -= pullBack * dt;
      }

      this.forwardSpeed = Math.max(
        -TUNING.vanReverseSpeed,
        Math.min(TUNING.vanMaxSpeed + 3.5, this.forwardSpeed),
      );
    } else {
      this.forwardSpeed *= Math.exp(-0.28 * dt);
    }

    // 6. Heavy steering with smooth wheel inertia + handbrake-turn assist + incident lateral pull
    const cargoNoise = cargo ? cargo.controlNoiseX * (latchLocked ? 0.16 : 0.28) : 0;
    const rawSteerTarget = immobilizedByFlip
      ? 0
      : Math.max(-1, Math.min(1, -input.moveX + cargoNoise + incidentPull * 0.58));
    this.steerSmoothed = dampScalar(this.steerSmoothed, rawSteerTarget, TUNING.vanSteerInertia, dt);

    const handbrakeTurn = braking && Math.abs(this.steerSmoothed) > 0.35 && absSpeed > 4.2 && !immobilizedByFlip;
    const steerRate =
      (TUNING.vanSteerLow +
        (TUNING.vanSteerHigh - TUNING.vanSteerLow) * Math.min(1, speedNorm * 0.9)) *
      (handbrakeTurn ? 1.22 : 1.0);
    const airSteerMult = s.grounded ? 1.0 : 0.15;
    const moveGate = absSpeed > 0.12 ? Math.min(1, 0.24 + absSpeed / 2.8) : 0;
    const reverseFlip = this.forwardSpeed < -0.1 ? -1 : 1;

    const prevYaw = s.yaw;
    const yawDelta = this.steerSmoothed * steerRate * airSteerMult * moveGate * reverseFlip * dt;
    s.yaw = wrapAnglePi(s.yaw + yawDelta);
    const actualTurnRate = dt > 1e-4 ? wrapAnglePi(s.yaw - prevYaw) / dt : 0;
    s.turningRate = dampScalar(s.turningRate, actualTurnRate, 9, dt);

    // Front wheel visual angle
    s.steerAngle = dampScalar(
      s.steerAngle,
      this.steerSmoothed * (0.44 - 0.18 * speedNorm),
      11,
      dt,
    );

    // 7. Recompose world velocity + rear-tire cornering slip + cargo/incident lateral forces
    const fwdX = Math.sin(s.yaw);
    const fwdZ = Math.cos(s.yaw);
    const rightX = Math.cos(s.yaw);
    const rightZ = -Math.sin(s.yaw);

    if (s.grounded && absSpeed > 3.2) {
      const slipFactor = handbrakeTurn ? 0.32 : 0.14;
      lateralVel = Math.max(
        -3.8,
        Math.min(3.8, lateralVel - yawDelta * this.forwardSpeed * slipFactor),
      );
    }

    const lateralDamp = s.grounded ? (handbrakeTurn ? 4.8 : 8.6) * gripMult : 0.9;
    lateralVel *= Math.exp(-lateralDamp * dt);
    if (Math.abs(incidentPull) > 0.05 && absSpeed > 1.2) {
      lateralVel += incidentPull * 4.4 * dt;
    }

    let vx = fwdX * this.forwardSpeed + rightX * lateralVel;
    let vz = fwdZ * this.forwardSpeed + rightZ * lateralVel;

    if (cargo && !immobilizedByFlip) {
      // Enclosed van chassis absorbs more cargo jitter than a motorbike, especially when latched
      const vanCargoScale = latchLocked ? 0.42 : 0.72;
      vx += cargo.forceX * vanCargoScale * dt + cargo.impulseVx * vanCargoScale;
      vz += cargo.forceZ * vanCargoScale * dt + cargo.impulseVz * vanCargoScale;
    }

    // Smooth East Canal crossing ramp launch (van wheelbase bridges the wooden ramp cleanly)
    if (s.grounded && this.rampCooldown <= 0) {
      const canalLaunchVy = sampleCanalRampLaunch(s.x, s.z, vx);
      if (canalLaunchVy > 0) {
        s.vy = Math.max(4.6, canalLaunchVy * 0.92);
        const minCrossSpeed = 10.6;
        if (Math.abs(vx) < minCrossSpeed) {
          vx = Math.sign(vx || 1) * minCrossSpeed;
          this.forwardSpeed = Math.max(this.forwardSpeed, minCrossSpeed);
        }
        s.grounded = false;
        this.rampCooldown = 0.85;
      }
    }

    // 8. Horizontal collision & slide (shallow wall scrapes glide smoothly; steep hits thump & rebound)
    const preSlideSpeed = Math.hypot(vx, vz);
    const slide = moveAndSlideHorizontal(s.x, s.y, s.z, vx, vz, dt, VAN_COLLIDER_RADIUS);
    s.x = slide.x;
    s.z = slide.z;
    s.vx = slide.vx;
    s.vz = slide.vz;

    if (slide.hitWall && slide.wallImpactSpeed > 0.6) {
      const impactRatio = slide.wallImpactSpeed / Math.max(1, preSlideSpeed);
      const isHardCrash =
        (impactRatio >= 0.44 && slide.wallImpactSpeed > 2.3) ||
        slide.wallImpactSpeed > 5.8;

      if (isHardCrash && this.crashCooldown <= 0) {
        s.wallSlamImpactSpeed = slide.wallImpactSpeed;
        s.justCrashed = true;
        this.crashCooldown = 0.48;
        const rebound = Math.min(3.8, Math.max(1.2, slide.wallImpactSpeed * TUNING.vanCrashRebound));
        s.vx = slide.vx * 0.42 + slide.hitNormalX * rebound;
        s.vz = slide.vz * 0.42 + slide.hitNormalZ * rebound;
        // Heavy chassis thump into suspension
        this.suspVel -= Math.min(2.4, slide.wallImpactSpeed * 0.25);
      } else if (!isHardCrash) {
        s.vx = slide.vx * 0.94 + slide.hitNormalX * 0.32;
        s.vz = slide.vz * 0.94 + slide.hitNormalZ * 0.32;
      }
    }

    // 9. Vertical grounding & 4-wheel suspension bounce spring-damper
    const wasGrounded = s.grounded;
    const prevVy = s.vy;
    if (!s.grounded) {
      s.vy -= TUNING.gravity * gravityMult * dt;
      s.y += s.vy * dt;
    }

    const groundY = sampleGroundHeight(s.x, s.z, s.y, 0.52);
    if (s.y <= groundY + 0.06 && s.vy <= 0.2) {
      if (!wasGrounded) {
        s.justLanded = true;
        s.landImpactSpeed = Math.max(0, -prevVy);
        // Compress suspension strongly on landing bounce
        this.suspVel -= Math.min(3.2, Math.max(0.5, -prevVy * 0.42));
      }
      s.y = groundY;
      s.vy = 0;
      s.grounded = true;
    } else if (wasGrounded && s.y - groundY > 0.42) {
      s.grounded = false;
    } else if (wasGrounded) {
      s.y = groundY;
      s.vy = 0;
    }

    // Excite suspension from terrain elevation changes (bumps, curb ramps, pass transitions)
    const groundDelta = centerGroundY - this.prevGroundCenterY;
    this.prevGroundCenterY = centerGroundY;
    if (s.grounded && Math.abs(groundDelta) < 0.65) {
      this.suspVel -= groundDelta * 14.0;
    }

    // Semi-implicit spring-damper for vertical chassis bounce
    const suspAcc =
      -this.suspOffset * TUNING.vanSuspStiffness - this.suspVel * TUNING.vanSuspDamping;
    this.suspVel += suspAcc * dt;
    this.suspOffset = Math.max(-0.22, Math.min(0.24, this.suspOffset + this.suspVel * dt));

    // 10. Pronounced body roll in corners + rhythmic creature shudder inside box
    const cornerG = actualTurnRate * Math.max(0, this.forwardSpeed);
    const shudderWave =
      shudder > 0.02
        ? Math.sin(this.shudderClock * 11.5) * 0.085 * shudder
        : 0;
    const targetRoll = Math.max(
      -TUNING.vanBodyRollMax,
      Math.min(
        TUNING.vanBodyRollMax,
        -cornerG * 0.017 + terrainRoll * 0.72 + shudderWave,
      ),
    );
    const rollAcc = (targetRoll - this.bodyRoll) * 32 - this.bodyRollVel * 7.2;
    this.bodyRollVel += rollAcc * dt;
    this.bodyRoll = Math.max(-0.32, Math.min(0.32, this.bodyRoll + this.bodyRollVel * dt));

    // Pitch squat on acceleration / nose dive under braking + float_rollback rear lift
    const rearLift = rollbackFactor * 0.24;
    const targetPitchOffset = Math.max(
      -0.11,
      Math.min(0.11, longAccelApplied * 0.0042 - rearLift * 0.22),
    );
    const pitchAcc = (targetPitchOffset - this.bodyPitchOffset) * 28 - this.bodyPitchVel * 7.4;
    this.bodyPitchVel += pitchAcc * dt;
    this.bodyPitchOffset = Math.max(
      -0.14,
      Math.min(0.14, this.bodyPitchOffset + this.bodyPitchVel * dt),
    );

    const totalPitch = s.grounded
      ? terrainPitch + this.bodyPitchOffset
      : Math.max(-0.2, Math.min(0.2, s.vy * 0.035));

    // Individual wheel compression offsets for articulated 4-wheel visual bounce
    const clampW = (v: number) => Math.max(-0.14, Math.min(0.16, v));
    s.vanWheelCompressFL = clampW((hFL - centerGroundY) * 0.65 - this.suspOffset * 0.8 + this.bodyRoll * 0.35);
    s.vanWheelCompressFR = clampW((hFR - centerGroundY) * 0.65 - this.suspOffset * 0.8 - this.bodyRoll * 0.35);
    s.vanWheelCompressRL = clampW((hRL - centerGroundY) * 0.65 - this.suspOffset * 0.8 + this.bodyRoll * 0.35 - rearLift * 0.45);
    s.vanWheelCompressRR = clampW((hRR - centerGroundY) * 0.65 - this.suspOffset * 0.8 - this.bodyRoll * 0.35 - rearLift * 0.45);

    s.vanSuspY = this.suspOffset;
    s.vanBodyRoll = this.bodyRoll;
    s.vanBodyPitch = totalPitch;
    s.vanFlipRoll = this.flipRoll;
    s.vanUpsideDownTimer = this.upsideDownTimer;
    s.vanAutoRighting = this.autoRighting;
    s.vanRearLift = rearLift;

    s.vehicleLean = this.bodyRoll + this.flipRoll;
    s.vehiclePitch = totalPitch;
    s.boxSway = this.bodyRoll * 0.7;

    // 11. Wheel spin & 5-speed heavy diesel gearbox
    s.speed = Math.hypot(s.vx, s.vz);
    s.running = s.speed > TUNING.vanMaxSpeed * 0.65;
    const signedRoll = s.vx * fwdX + s.vz * fwdZ;
    s.wheelSpin += (signedRoll / WHEEL_RADIUS) * dt;

    if (stalled || immobilizedByFlip) {
      s.engineRpm = dampScalar(s.engineRpm, 0, 9, dt);
      s.engineGear = 1;
      this.prevGear = 1;
    } else {
      const spd = Math.max(0, signedRoll);
      let gear = this.prevGear;
      if (gear === 1 && spd > 4.2) gear = 2;
      else if (gear === 2 && spd > 8.0) gear = 3;
      else if (gear === 3 && spd > 12.2) gear = 4;
      else if (gear === 4 && spd > 16.0) gear = 5;
      else if (gear === 5 && spd < 14.2) gear = 4;
      else if (gear === 4 && spd < 10.6) gear = 3;
      else if (gear === 3 && spd < 6.4) gear = 2;
      else if (gear === 2 && spd < 3.0) gear = 1;

      if (gear !== this.prevGear) {
        s.justShiftedGear = true;
      }
      this.prevGear = gear;
      s.engineGear = gear;

      const low = gear === 1 ? 0 : gear === 2 ? 3.0 : gear === 3 ? 6.4 : gear === 4 ? 10.6 : 14.2;
      const high = gear === 1 ? 4.6 : gear === 2 ? 8.6 : gear === 3 ? 12.8 : gear === 4 ? 16.6 : TUNING.vanMaxSpeed + 2;
      const ratio = Math.max(0, Math.min(1, (spd - low) / Math.max(1, high - low)));
      const loadBlip = throttleIn > 0.05 ? 0.14 * throttleIn + Math.max(0, sinSlope) * 0.2 : 0;
      const targetRpm = Math.min(1, 0.14 + ratio * 0.68 + loadBlip);
      s.engineRpm = dampScalar(s.engineRpm, targetRpm, 8.5, dt);
    }
  }
}

export function createVanLocomotion(): VanLocomotion {
  return new VanLocomotion();
}
