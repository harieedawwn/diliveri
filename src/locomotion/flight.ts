import { TUNING } from '../config/tuning';
import { dampAngle, dampScalar, wrapAnglePi } from '../game/rules';
import type { PlayerInputFrame } from '../game/types';
import { moveAndSlideHorizontal, sampleGroundHeight } from '../world/collision';
import {
  CLOUD_SEA_Y,
  checkFlightRingPass,
  moveAndSlideFlight,
  sampleFlightGroundHeight,
  sampleFlightSkimFactor,
  sampleFlightThermal,
} from '../world/flightZoneData';
import type {
  CameraProfile,
  LocomotionMode,
  LocomotionState,
  LocomotionUpdateContext,
} from './types';

/**
 * tier_6_bio: Thể sinh học và cánh thật —
 * "Đôi cánh mọc liền từ vai, hòa vào tà khăn choàng. Phản xạ tức thì,
 * nương theo gió để lượn êm hoặc khép cánh bổ nhào lấy tốc độ cực đại."
 *
 * Implements the shared LocomotionMode interface cleanly with zero per-frame allocations:
 * - Grounded on islands: nimble walk/run + cliff launch jump.
 * - Jump + hold Space (or tap Space mid-air): scarf unfurls into glowing wings (~0.4s spring overshoot).
 * - Chill mode: gentle banking turns, slow sink, effortless lift in warm thermals, scarf refills.
 * - Fast mode: hold momentum button (Shift / Bổ nhào) to tuck wings and dive fast;
 *   release to spread wings and convert kinetic dive speed into forward/upward surge!
 * - Flap: tap Space / Đập cánh for lift at the cost of scarf energy.
 * - Skim bonus: swooping close to floating rocks or slicing through the cloud sea builds speed.
 * - Landing flare: pulling back near an island cushions touchdown so fragile parcels survive intact.
 */
export class BioFlightLocomotion implements LocomotionMode {
  readonly id = 'tier_6_bio' as const;
  readonly tuningKeys = [
    'flightWingUnfoldTime',
    'flightCruiseSpeed',
    'flightMaxDiveSpeed',
    'flightGlideSink',
    'flightTurnRate',
    'flightDiveAccel',
    'flightPullOutConversion',
    'flightThermalLift',
    'flightFlapImpulseY',
    'flightFlapEnergyCost',
    'flightSkimBoost',
    'flightCameraDistance',
    'flightMaxFovBoost',
  ] as const;

  getCameraProfile(): CameraProfile {
    return {
      distance: TUNING.flightCameraDistance,
      height: TUNING.cameraHeight + 0.35,
      baseFov: TUNING.cameraBaseFov + 3,
      runFovBoost: TUNING.flightMaxFovBoost,
      lookAhead: TUNING.flightCameraLookAhead,
    };
  }

  enter(state: LocomotionState): void {
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.stopSettle = 0;
    state.isFlying = false;
    state.wingDeploy = 0;
    state.wingDeployVel = 0;
    state.diveBlend = 0;
    state.flapPulse = 0;
    state.flareBlend = 0;
    state.flightPitch = 0;
    state.flightRoll = 0;
    state.scarfEnergy = 1.0;
    state.inThermal = false;
    state.thermalStrength = 0;
    state.skimFactor = 0;
    state.airHoldTimer = 0;
    state.flapCooldown = 0;
    state.ringCooldown = 0;
  }

  exit(state: LocomotionState): void {
    state.isFlying = false;
    state.wingDeploy = 0;
    state.wingDeployVel = 0;
    state.diveBlend = 0;
    state.flightPitch = 0;
    state.flightRoll = 0;
    state.flareBlend = 0;
    state.inThermal = false;
    state.thermalStrength = 0;
    state.skimFactor = 0;
  }

  update(dt: number, input: PlayerInputFrame, ctx: LocomotionUpdateContext): void {
    const s = ctx.state;
    s.justJumped = false;
    s.justLanded = false;
    s.landImpactSpeed = 0;
    s.wallSlamImpactSpeed = 0;
    s.steppedThisFrame = false;
    s.justUnfoldedWings = false;
    s.justFlapped = false;
    s.justFoldedWings = false;
    s.justPassedRing = false;

    s.flapCooldown = Math.max(0, s.flapCooldown - dt);
    s.ringCooldown = Math.max(0, s.ringCooldown - dt);
    s.flapPulse = Math.max(0, s.flapPulse - dt * 2.8);

    // 1. Sample thermal & skim fields once per fixed step
    const inCity = ctx.activeZone === 'neighbourhood';
    const thermal = inCity ? 0 : sampleFlightThermal(s.x, s.y, s.z);
    s.thermalStrength = thermal;
    s.inThermal = thermal > 0.08;
    s.skimFactor =
      s.isFlying && !inCity ? sampleFlightSkimFactor(s.x, s.y, s.z, TUNING.flightSkimRadius) : 0;

    if (ctx.infiniteEnergy) {
      s.scarfEnergy = 1.0;
    }

    if (!s.isFlying) {
      this.updateGroundedOrJump(dt, input, ctx);
    } else {
      this.updateFlight(dt, input, ctx);
    }

    if (ctx.infiniteEnergy) {
      s.scarfEnergy = 1.0;
    }

    // 2. Second-order spring wing unfurl/fold (~0.4s with gentle organic overshoot, 100% interruptible!)
    const wingTarget = s.isFlying ? 1.0 : 0.0;
    // Scale spring frequency smoothly if user tweaks flightWingUnfoldTime in ?debug
    const timeScale = 0.4 / Math.max(0.15, TUNING.flightWingUnfoldTime);
    const k = TUNING.flightWingSpringStiffness * timeScale * timeScale;
    const c = TUNING.flightWingSpringDamping * timeScale;
    const wingAcc = (wingTarget - s.wingDeploy) * k - s.wingDeployVel * c;
    s.wingDeployVel += wingAcc * dt;
    s.wingDeploy += s.wingDeployVel * dt;

    if (s.wingDeploy < 0) {
      s.wingDeploy = 0;
      if (s.wingDeployVel < 0) s.wingDeployVel = 0;
    } else if (s.wingDeploy > 1.24) {
      s.wingDeploy = 1.24;
      s.wingDeployVel *= 0.5;
    }
  }

  private updateGroundedOrJump(
    dt: number,
    input: PlayerInputFrame,
    ctx: LocomotionUpdateContext,
  ): void {
    const s = ctx.state;
    const cargo = ctx.cargoEffect;

    // Camera-relative ground movement on floating islands
    const sinCam = Math.sin(ctx.cameraYaw);
    const cosCam = Math.cos(ctx.cameraYaw);
    const fwdX = -sinCam;
    const fwdZ = -cosCam;
    const rightX = cosCam;
    const rightZ = -sinCam;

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

    const maxSpeed = input.sprint ? TUNING.runSpeed * 1.1 : TUNING.walkSpeed * 1.05;
    const targetVx = wishX * maxSpeed * wishMag;
    const targetVz = wishZ * maxSpeed * wishMag;

    const grip = (cargo ? cargo.gripMultiplier : 1) * (ctx.gripBonus ?? 1);
    const controlMult = (s.grounded ? 1 : TUNING.airControl) * grip;
    const baseLambda = hasInput ? TUNING.groundAccel / 2.65 : TUNING.groundDecel / 2.0;
    const blend = 1 - Math.exp(-Math.max(0.5, baseLambda * controlMult) * dt);
    s.vx += (targetVx - s.vx) * blend;
    s.vz += (targetVz - s.vz) * blend;
    if (!hasInput && s.vx * s.vx + s.vz * s.vz < 0.0036) {
      s.vx = 0;
      s.vz = 0;
    }

    if (cargo) {
      s.vx += cargo.forceX * dt + cargo.impulseVx;
      s.vz += cargo.forceZ * dt + cargo.impulseVz;
    }

    // Refill scarf energy rapidly when resting on solid island ground
    if (s.grounded) {
      s.scarfEnergy = Math.min(1, s.scarfEnergy + dt * 0.45);
      s.coyoteTimer = TUNING.coyoteTime;
      s.airHoldTimer = 0;
    } else {
      s.coyoteTimer = Math.max(0, s.coyoteTimer - dt);
    }

    if (input.jumpPressed) {
      s.jumpBufferTimer = TUNING.jumpBufferTime;
    } else {
      s.jumpBufferTimer = Math.max(0, s.jumpBufferTimer - dt);
    }

    // Ground jump
    if (s.jumpBufferTimer > 0 && s.coyoteTimer > 0) {
      s.vy = TUNING.jumpVelocity * 1.12;
      s.grounded = false;
      s.coyoteTimer = 0;
      s.jumpBufferTimer = 0;
      s.justJumped = true;
      s.airHoldTimer = 0;
    }

    // Scarf-to-wings unfold trigger:
    // (a) Jump + hold Space in air (~0.15s) -> seamless reflex spread
    // (b) Second Space tap while airborne -> instant spread
    // (c) Running/falling off a high cliff edge into open sky while holding Space -> auto spread
    if (!s.grounded) {
      if (input.jumpHeld) {
        s.airHoldTimer += dt;
      } else {
        s.airHoldTimer = 0;
      }

      const secondAirTap = input.jumpPressed && !s.justJumped && s.coyoteTimer <= 0;
      const heldLaunch = s.airHoldTimer >= 0.15;
      const inCity = ctx.activeZone === 'neighbourhood';
      const checkGround = inCity
        ? sampleGroundHeight(s.x, s.z, s.y, 0.2)
        : sampleFlightGroundHeight(s.x, s.z, s.y, 0.2);
      const deepDropRescue = s.vy < -7.5 && checkGround < s.y - 4.0;

      if (secondAirTap || heldLaunch || deepDropRescue) {
        this.enterFlight(s);
        return;
      }
    }

    // Horizontal & vertical collision (city terrain when in neighbourhood, floating islands in flight_test)
    const inCity = ctx.activeZone === 'neighbourhood';
    const slide = inCity
      ? moveAndSlideHorizontal(s.x, s.y, s.z, s.vx, s.vz, dt)
      : moveAndSlideFlight(s.x, s.y, s.z, s.vx, s.vz, dt);
    s.x = slide.x;
    s.z = slide.z;
    s.vx = slide.vx;
    s.vz = slide.vz;
    if (slide.hitWall && slide.wallImpactSpeed > 0.5) {
      s.wallSlamImpactSpeed = slide.wallImpactSpeed;
    }

    const prevGrounded = s.grounded;
    const preLandVy = s.vy;
    const gravScale = cargo ? cargo.gravityScale : 1;
    s.vy += -TUNING.gravity * gravScale * dt;
    s.y += s.vy * dt;

    const groundY = inCity
      ? sampleGroundHeight(s.x, s.z, s.y, prevGrounded ? 0.3 : 0.08)
      : sampleFlightGroundHeight(s.x, s.z, s.y, prevGrounded ? 0.3 : 0.08);
    if (groundY > -1e5 && s.y <= groundY + 0.02 && s.vy <= 0) {
      s.y = groundY;
      if (!prevGrounded && preLandVy < -2.2) {
        s.justLanded = true;
        s.landImpactSpeed = -preLandVy;
      }
      s.vy = 0;
      s.grounded = true;
    } else if (prevGrounded && groundY > -1e5 && s.y > groundY && s.y - groundY <= 0.34 && s.vy <= 0) {
      s.y = dampScalar(s.y, groundY, 26, dt);
      if (Math.abs(s.y - groundY) < 0.01) s.y = groundY;
      s.vy = 0;
      s.grounded = true;
    } else {
      s.grounded = false;
    }

    // Relax flight orientation smoothly back to neutral on ground
    s.diveBlend = dampScalar(s.diveBlend, 0, 12, dt);
    s.flareBlend = dampScalar(s.flareBlend, 0, 12, dt);
    s.flightPitch = dampScalar(s.flightPitch, 0, 10, dt);
    s.flightRoll = dampScalar(s.flightRoll, 0, 10, dt);

    const finalSpeed = Math.hypot(s.vx, s.vz);
    s.speed = finalSpeed;
    s.running = finalSpeed > TUNING.walkSpeed * 1.15;

    let targetTurnRate = 0;
    if (finalSpeed > 0.15) {
      const targetYaw = Math.atan2(s.vx, s.vz);
      const prevYaw = s.yaw;
      s.yaw = dampAngle(s.yaw, targetYaw, 12, dt);
      targetTurnRate = wrapAnglePi(s.yaw - prevYaw) / Math.max(dt, 1e-4);
    }
    s.turningRate = dampScalar(s.turningRate, targetTurnRate, 10, dt);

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

  private enterFlight(s: LocomotionState): void {
    s.isFlying = true;
    s.grounded = false;
    s.justUnfoldedWings = true;
    s.airHoldTimer = 0;
    s.flapCooldown = 0.25;

    // Ensure crisp initial forward glide speed along facing yaw so takeoff feels immediate and buoyant
    const horizSpeed = Math.hypot(s.vx, s.vz);
    const launchSpeed = Math.max(horizSpeed, TUNING.flightCruiseSpeed * 0.88);
    s.vx = Math.sin(s.yaw) * launchSpeed;
    s.vz = Math.cos(s.yaw) * launchSpeed;
    // Catch downward fall gently into a buoyant hover-glide arc
    s.vy = Math.max(s.vy * 0.35 + 1.8, 2.2);
    s.speed = Math.hypot(s.vx, s.vy, s.vz);
  }

  private updateFlight(
    dt: number,
    input: PlayerInputFrame,
    ctx: LocomotionUpdateContext,
  ): void {
    const s = ctx.state;
    const cargo = ctx.cargoEffect;

    // 1. Instant-reflex steering & banking (body is pure reflexes — responsive on stick + 1 button)
    const steerX = input.moveX + (cargo ? cargo.controlNoiseX * 0.5 : 0);
    const pitchIn = input.moveY + (cargo ? cargo.controlNoiseZ * 0.4 : 0);
    const isDiving = input.sprint; // Momentum button held = tuck wings & dive!

    const prevDive = s.diveBlend;
    s.diveBlend = dampScalar(s.diveBlend, isDiving ? 1.0 : 0.0, isDiving ? 11.5 : 13.0, dt);

    // Banking turn: moveX > 0 turns right (clockwise looking down => yaw decreases in Three.js +Z=0, +X=PI/2)
    const turnScale = isDiving ? 0.72 : 1.0;
    const yawRate = -steerX * TUNING.flightTurnRate * turnScale;
    s.yaw = wrapAnglePi(s.yaw + yawRate * dt);
    s.turningRate = dampScalar(s.turningRate, yawRate, 12, dt);

    const targetRoll = Math.max(
      -TUNING.flightBankMax,
      Math.min(TUNING.flightBankMax, -steerX * TUNING.flightBankMax * (isDiving ? 0.65 : 1.0)),
    );
    s.flightRoll = dampScalar(s.flightRoll, targetRoll, 9.5, dt);

    const fwdX = Math.sin(s.yaw);
    const fwdZ = Math.cos(s.yaw);

    // Current horizontal airspeed projected along heading (keeps turns tight & silky without drift mush)
    let horizSpeed = Math.hypot(s.vx, s.vz);
    const totalSpeed = Math.hypot(horizSpeed, s.vy);

    // 2. Detect Dive Pull-Out (releasing momentum button after building dive speed!)
    // Energy conservation: convert downward speed into forward/upward soaring surge with small loss!
    if (!isDiving && prevDive > 0.38 && s.vy < -3.0) {
      const diveDownSpeed = -s.vy;
      const converted = diveDownSpeed * TUNING.flightPullOutConversion;
      // Split kinetic energy into crisp forward rush + exhilarating upward climb arc!
      horizSpeed = Math.min(TUNING.flightMaxDiveSpeed, horizSpeed + converted * 0.68);
      s.vy = Math.min(13.5, converted * 0.52 + 1.8);
      s.flapPulse = Math.max(s.flapPulse, 0.55);
    }

    // 3. Dive vs Glide longitudinal & vertical aerodynamics
    let flare = 0;
    if (isDiving) {
      // Folded wings: pitch steeply down, accelerate fast with gravity!
      const diveTargetPitch = TUNING.flightDiveMaxPitch + Math.max(0, -pitchIn) * 0.25;
      s.flightPitch = dampScalar(s.flightPitch, diveTargetPitch, 7.5, dt);

      // Steep acceleration building both downward and forward kinetic speed
      s.vy -= TUNING.flightDiveAccel * 0.72 * dt;
      horizSpeed += TUNING.flightDiveAccel * 0.58 * dt;
      if (s.vy < -TUNING.flightMaxDiveSpeed * 0.78) {
        s.vy = -TUNING.flightMaxDiveSpeed * 0.78;
      }
      horizSpeed = Math.min(TUNING.flightMaxDiveSpeed, horizSpeed);
    } else {
      // Spread wings: calm, buoyant gliding with gentle stick pitch control
      // Pulling stick back (pitchIn < -0.2) flares nose up to slow down for gentle landings OR convert speed into climb!
      const inCityZone = ctx.activeZone === 'neighbourhood';
      const groundBelow = inCityZone
        ? sampleGroundHeight(s.x, s.z, s.y, 0.5)
        : sampleFlightGroundHeight(s.x, s.z, s.y, 0.5);
      const altAbovePad = groundBelow > -1e5 ? Math.max(0, s.y - groundBelow) : 99;
      const nearLanding = altAbovePad < 6.5;

      // Auto gentle flare assist when pulling back OR approaching a landing pad calmly
      if (pitchIn < -0.18) {
        flare = Math.min(1, (-pitchIn - 0.12) / 0.88);
      } else if (nearLanding && horizSpeed < TUNING.flightCruiseSpeed * 1.1) {
        flare = Math.max(flare, (1 - altAbovePad / 6.5) * 0.55);
      }

      // Target glide pitch: mild nose-down on forward stick, gentle flare-up on back stick
      const targetPitch = -pitchIn * 0.34 + flare * 0.22;
      s.flightPitch = dampScalar(s.flightPitch, targetPitch, 8.0, dt);

      // Convert excess airspeed above cruise into smooth lift when pulling back!
      const excessSpeed = Math.max(0, horizSpeed - TUNING.flightCruiseSpeed);
      if (pitchIn < -0.15 && excessSpeed > 0.5) {
        const climbConvert = Math.min(excessSpeed, 9.5 * dt) * (-pitchIn);
        horizSpeed -= climbConvert * 0.72;
        s.vy += climbConvert * 1.15;
      }

      // Gentle pitch-down forward stick trades a bit of altitude for brisk cruising speed
      if (pitchIn > 0.2) {
        horizSpeed += pitchIn * 4.5 * dt;
        s.vy -= pitchIn * 2.2 * dt;
      }

      // Natural aerodynamic glide sink + flare cushioning + subtle coordinated bank buoyancy
      const bankBuoyancy = Math.min(0.28, Math.abs(s.flightRoll) * 0.36);
      const targetVy = -TUNING.flightGlideSink * Math.max(0.32, 1 - flare * 0.52 - bankBuoyancy);
      const liftRate = s.vy < targetVy ? 4.4 : 2.1; // Strong wing lift catches drops quickly, lets climbs arc smoothly!
      s.vy = dampScalar(s.vy, targetVy, liftRate, dt);

      // Gentle drag pulls extreme post-dive speed smoothly back toward cruise (while preserving long momentum!)
      const targetCruise = flare > 0.25 ? TUNING.flightMinSpeed * 0.85 : TUNING.flightCruiseSpeed;
      const dragLambda = flare > 0.25 ? TUNING.flightFlareDrag : TUNING.flightGlideDrag;
      if (horizSpeed > targetCruise) {
        horizSpeed = dampScalar(horizSpeed, targetCruise, dragLambda, dt);
      } else {
        // Gentle wing cruise sustain so stick-only chill flying never stalls out awkwardly
        horizSpeed = dampScalar(horizSpeed, Math.max(TUNING.flightMinSpeed, targetCruise * 0.92), 1.4, dt);
      }
    }

    s.flareBlend = dampScalar(s.flareBlend, flare, 9.5, dt);

    // 4. Warm Thermal Columns: effortless calm climb without input + rapid scarf energy refill!
    const scarfBonus = Math.max(1, ctx.scarfEnergyBonus ?? 1);
    if (s.thermalStrength > 0.05) {
      const targetThermalVy = TUNING.flightThermalLift * s.thermalStrength;
      if (s.vy < targetThermalVy) {
        s.vy = dampScalar(s.vy, targetThermalVy, isDiving ? 1.4 : 4.6, dt);
      }
      s.scarfEnergy = Math.min(
        1,
        s.scarfEnergy + TUNING.flightThermalEnergyRate * s.thermalStrength * scarfBonus * dt,
      );
    } else if (!isDiving && horizSpeed <= TUNING.flightCruiseSpeed * 1.12) {
      // Gliding calmly slowly refills scarf energy
      s.scarfEnergy = Math.min(1, s.scarfEnergy + TUNING.flightGlideEnergyRate * scarfBonus * dt);
    }

    // 5. Terrain & Cloud-Sea Skim Speed Bonus
    if (s.skimFactor > 0.05) {
      horizSpeed = Math.min(
        TUNING.flightMaxDiveSpeed * 0.96,
        horizSpeed + TUNING.flightSkimBoost * s.skimFactor * dt,
      );
      s.scarfEnergy = Math.min(1, s.scarfEnergy + 0.07 * s.skimFactor * scarfBonus * dt);
    }

    // 6. Wing Flap (Space / Đập cánh): buoyant lift + forward kick, costs scarf energy (scaled by scarf upgrades)
    const effectiveFlapCost = TUNING.flightFlapEnergyCost / scarfBonus;
    if (
      input.jumpPressed &&
      s.flapCooldown <= 0 &&
      s.scarfEnergy >= effectiveFlapCost * 0.55
    ) {
      const power = Math.min(1, s.scarfEnergy / effectiveFlapCost);
      s.scarfEnergy = Math.max(0, s.scarfEnergy - effectiveFlapCost);
      s.vy = Math.max(s.vy * 0.45, 0) + TUNING.flightFlapImpulseY * (0.65 + 0.35 * power);
      horizSpeed = Math.min(
        TUNING.flightMaxDiveSpeed,
        horizSpeed + TUNING.flightFlapForwardBoost * power,
      );
      s.flapCooldown = TUNING.flightFlapCooldown;
      s.flapPulse = 1.0;
      s.justFlapped = true;
    }

    // 7. Recompose velocity smoothly along facing heading (damp direction only so dive/skim/flap speed is preserved!)
    const prevH = Math.hypot(s.vx, s.vz);
    const alignLambda = isDiving ? 6.5 : 9.5;
    if (prevH > 0.25) {
      const curDirX = s.vx / prevH;
      const curDirZ = s.vz / prevH;
      let dirX = dampScalar(curDirX, fwdX, alignLambda, dt);
      let dirZ = dampScalar(curDirZ, fwdZ, alignLambda, dt);
      const dirLen = Math.hypot(dirX, dirZ);
      if (dirLen > 1e-4) {
        dirX /= dirLen;
        dirZ /= dirLen;
        s.vx = dirX * horizSpeed;
        s.vz = dirZ * horizSpeed;
      } else {
        s.vx = fwdX * horizSpeed;
        s.vz = fwdZ * horizSpeed;
      }
    } else {
      s.vx = fwdX * horizSpeed;
      s.vz = fwdZ * horizSpeed;
    }

    if (cargo) {
      s.vx += cargo.forceX * dt + cargo.impulseVx;
      s.vz += cargo.forceZ * dt + cargo.impulseVz;
      s.vy += cargo.forceY * 0.45 * dt;
    }

    // 8. Move & resolve collisions (city buildings/mountains or floating islands)
    const inCity = ctx.activeZone === 'neighbourhood';
    const preWallH = Math.hypot(s.vx, s.vz);
    const slide = inCity
      ? moveAndSlideHorizontal(s.x, s.y, s.z, s.vx, s.vz, dt)
      : moveAndSlideFlight(s.x, s.y, s.z, s.vx, s.vz, dt);
    s.x = slide.x;
    s.z = slide.z;
    s.vx = slide.vx;
    s.vz = slide.vz;
    if (slide.hitWall) {
      const postWallH = Math.hypot(s.vx, s.vz);
      const impactRatio = slide.wallImpactSpeed / Math.max(1, preWallH);
      if (impactRatio < 0.5 && postWallH > 3.0) {
        // Glancing mid-air cliff/wall brush: swoop cleanly along wall tangent instead of stalling
        const slideYaw = Math.atan2(s.vx, s.vz);
        s.yaw = dampAngle(s.yaw, slideYaw, 10, dt);
      } else if (slide.wallImpactSpeed > 1.2) {
        s.wallSlamImpactSpeed = slide.wallImpactSpeed;
      }
    }

    const preLandVy = s.vy;
    s.y += s.vy * dt;

    // 9. Sky Ring Check (flight_test archipelago only)
    if (!inCity && s.ringCooldown <= 0) {
      const ringIdx = checkFlightRingPass(s.x, s.y, s.z);
      if (ringIdx >= 0) {
        s.ringCooldown = 1.4;
        s.justPassedRing = true;
        s.scarfEnergy = Math.min(1, s.scarfEnergy + 0.32);
        const boost = 4.2;
        s.vx += fwdX * boost;
        s.vz += fwdZ * boost;
        s.vy = Math.max(s.vy, 1.8);
      }
    }

    // 10. Cloud Sea Soft Buoyant Floor (flight_test only — city uses real terrain below)
    if (!inCity && s.y < CLOUD_SEA_Y) {
      const depth = CLOUD_SEA_Y - s.y;
      s.vy += (14.5 + depth * 6.0) * dt;
      if (s.y < CLOUD_SEA_Y - 2.2) {
        s.y = CLOUD_SEA_Y - 2.2;
        s.vy = Math.max(s.vy, 4.8);
      }
      s.scarfEnergy = Math.min(1, s.scarfEnergy + dt * 0.25);
    }

    // 11. Touchdown detection on terrain / rooftops / floating islands -> fold wings smoothly back into scarf!
    const groundY = inCity
      ? sampleGroundHeight(s.x, s.z, s.y + 0.35, 0.45)
      : sampleFlightGroundHeight(s.x, s.z, s.y + 0.35, 0.45);
    if (groundY > -1e5 && s.y <= groundY + 0.08 && s.vy <= 0.6) {
      s.y = groundY;
      // Careful flared landing cushions effective impact speed so fragile parcels survive intact!
      const rawImpact = Math.max(0, -preLandVy);
      const flareCushion = 1 - s.flareBlend * 0.45;
      const effectiveImpact = isDiving ? rawImpact * 1.25 : rawImpact * flareCushion;

      s.vy = 0;
      s.vx *= 0.48;
      s.vz *= 0.48;
      s.grounded = true;
      s.isFlying = false;
      s.justLanded = true;
      s.justFoldedWings = true;
      s.landImpactSpeed = effectiveImpact;
      s.diveBlend = 0;
    }

    s.speed = Math.hypot(s.vx, s.vy, s.vz);
    s.running = totalSpeed > TUNING.flightCruiseSpeed * 1.15;
  }
}
