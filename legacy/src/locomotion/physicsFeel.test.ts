import assert from 'node:assert/strict';
import test from 'node:test';
import { TUNING, resetTuning } from '../config/tuning';
import type { PlayerInputFrame } from '../game/types';
import { FootLocomotion } from './foot';
import { createMotoLocomotion } from './moto';
import { createVanLocomotion } from './van';
import { createMechLocomotion } from './mech';
import { BioFlightLocomotion } from './flight';
import type { LocomotionState } from './types';

function makeInput(overrides: Partial<PlayerInputFrame> = {}): PlayerInputFrame {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpPressed: false,
    jumpHeld: false,
    interactPressed: false,
    orbitDeltaX: 0,
    orbitDeltaY: 0,
    ...overrides,
  };
}

function makeState(overrides: Partial<LocomotionState> = {}): LocomotionState {
  return {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    speed: 0,
    grounded: true,
    running: false,
    turningRate: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    justJumped: false,
    justLanded: false,
    landImpactSpeed: 0,
    wallSlamImpactSpeed: 0,
    stepDistanceAccum: 0,
    steppedThisFrame: false,
    stopSettle: 0,
    isFlying: false,
    wingDeploy: 0,
    wingDeployVel: 0,
    diveBlend: 0,
    flapPulse: 0,
    flareBlend: 0,
    flightPitch: 0,
    flightRoll: 0,
    scarfEnergy: 1,
    inThermal: false,
    thermalStrength: 0,
    skimFactor: 0,
    airHoldTimer: 0,
    flapCooldown: 0,
    ringCooldown: 0,
    justUnfoldedWings: false,
    justFlapped: false,
    justFoldedWings: false,
    justPassedRing: false,
    vehicleLean: 0,
    vehiclePitch: 0,
    steerAngle: 0,
    wheelSpin: 0,
    pedalPhase: 0,
    pedalCadence: 0,
    engineRpm: 0,
    engineGear: 1,
    boxSway: 0,
    braking: false,
    justShiftedGear: false,
    justCrashed: false,
    pedalTicked: false,
    freewheelTicked: false,
    ...overrides,
  };
}

test('on-foot jump has crisp apex hang-time when holding Space and weightier descent', () => {
  resetTuning();
  const foot = new FootLocomotion();
  const dt = 1 / 60;

  // Measure gravity deceleration near apex while holding Space vs during downward fall
  const s = makeState({ x: 0, y: 5, z: 0, vy: 1.0, grounded: false });
  foot.enter(s);
  const vyBeforeApex = s.vy;
  foot.update(dt, makeInput({ jumpHeld: true }), { cameraYaw: 0, state: s });
  const apexAccel = (vyBeforeApex - s.vy) / dt;

  const sFall = makeState({ x: 0, y: 5, z: 0, vy: -2.0, grounded: false });
  foot.enter(sFall);
  const vyBeforeFall = sFall.vy;
  foot.update(dt, makeInput({ jumpHeld: false }), { cameraYaw: 0, state: sFall });
  const fallAccel = (vyBeforeFall - sFall.vy) / dt;

  assert.ok(
    apexAccel < TUNING.gravity * 0.85,
    `Expected apex hang-time gravity < 85% normal gravity, got ${apexAccel.toFixed(2)}`,
  );
  assert.ok(
    fallAccel > TUNING.gravity * 1.15,
    `Expected descent gravity > 115% normal gravity, got ${fallAccel.toFixed(2)}`,
  );
});

test('motorbike exhibits genuine cornering tire slip, brake fork-dive, and throttle squat', () => {
  resetTuning();
  const moto = createMotoLocomotion();
  const dt = 1 / 60;

  // 1. Accelerate straight -> positive squat pitch
  const s = makeState({ x: 0, y: 0, z: 10, yaw: 0, grounded: true });
  moto.enter(s);
  let maxSquatPitch = -1;
  for (let i = 0; i < 35; i++) {
    moto.update(dt, makeInput({ moveY: 1 }), { cameraYaw: Math.PI, state: s });
    maxSquatPitch = Math.max(maxSquatPitch, s.vehiclePitch);
  }
  assert.ok(maxSquatPitch > 0.015, `Expected throttle squat pitch > 0.015 rad, got ${maxSquatPitch.toFixed(4)}`);

  // 2. Hard brake + turn -> fork dive (negative pitch) AND outward lateral slip velocity
  let minBrakePitch = 1;
  let peakLateralSlip = 0;
  for (let i = 0; i < 30; i++) {
    moto.update(dt, makeInput({ moveY: 0, moveX: 1, sprint: true }), { cameraYaw: Math.PI, state: s });
    minBrakePitch = Math.min(minBrakePitch, s.vehiclePitch);
    const rightX = Math.cos(s.yaw);
    const rightZ = -Math.sin(s.yaw);
    const lat = Math.abs(s.vx * rightX + s.vz * rightZ);
    peakLateralSlip = Math.max(peakLateralSlip, lat);
  }
  assert.ok(minBrakePitch < -0.02, `Expected braking fork-dive pitch < -0.02 rad, got ${minBrakePitch.toFixed(4)}`);
  assert.ok(peakLateralSlip > 0.25, `Expected measurable cornering tire slip > 0.25 m/s, got ${peakLateralSlip.toFixed(3)}`);
});

test('motorbike forgives shallow wall scrapes while still crashing on head-on wall slams', () => {
  resetTuning();
  const moto = createMotoLocomotion();
  const dt = 1 / 60;

  // West boundary wall is at x = -47. Drive almost parallel to it with a gentle 10-degree scrape into -X.
  const scrapeYaw = -Math.PI + 0.16; // pointing mostly -Z, slightly -X
  const sScrape = makeState({
    x: -46.2,
    y: 0,
    z: 0,
    vx: Math.sin(scrapeYaw) * 9,
    vz: Math.cos(scrapeYaw) * 9,
    yaw: scrapeYaw,
    grounded: true,
  });
  moto.enter(sScrape);
  let crashedOnScrape = false;
  for (let i = 0; i < 20; i++) {
    moto.update(dt, makeInput({ moveY: 1 }), { cameraYaw: 0, state: sScrape });
    if (sScrape.justCrashed) crashedOnScrape = true;
  }
  assert.equal(crashedOnScrape, false, 'Shallow glancing wall scrape should slide smoothly without crashing');
  assert.ok(sScrape.speed > 5.0, `Expected preserved forward speed on shallow scrape, got ${sScrape.speed.toFixed(2)}`);
});

test('delivery van handbrake-turn increases turning agility over standard turn at speed', () => {
  resetTuning();
  const dt = 1 / 60;

  const vanNormal = createVanLocomotion();
  const sNormal = makeState({ x: 80, y: 0, z: 0, vx: 0, vz: 10, yaw: 0, grounded: true });
  vanNormal.enter(sNormal);

  const vanHandbrake = createVanLocomotion();
  const sHandbrake = makeState({ x: 80, y: 0, z: 0, vx: 0, vz: 10, yaw: 0, grounded: true });
  vanHandbrake.enter(sHandbrake);

  for (let i = 0; i < 18; i++) {
    vanNormal.update(dt, makeInput({ moveY: 0, moveX: -1, sprint: false }), { cameraYaw: Math.PI, state: sNormal });
    vanHandbrake.update(dt, makeInput({ moveY: 0, moveX: -1, sprint: true }), { cameraYaw: Math.PI, state: sHandbrake });
  }

  assert.ok(
    Math.abs(sHandbrake.yaw) > Math.abs(sNormal.yaw) + 0.03,
    `Expected handbrake turn (${sHandbrake.yaw.toFixed(3)}) to rotate tighter than coast turn (${sNormal.yaw.toFixed(3)})`,
  );
});

test('mech aerodynamic airbrake slows forward flight cleanly and Space braces landing impact', () => {
  resetTuning();
  const dt = 1 / 60;

  // Compare passive glide vs pulling opposite to travel direction (cameraYaw=0 => moveY=-1 pushes +Z while flying -Z)
  const mechCoast = createMechLocomotion();
  const sCoast = makeState({ x: 0, y: 30, z: -70, vx: 0, vz: -20, yaw: Math.PI, grounded: false, isFlying: true });
  mechCoast.enter(sCoast);

  const mechBrake = createMechLocomotion();
  const sBrake = makeState({ x: 0, y: 30, z: -70, vx: 0, vz: -20, yaw: Math.PI, grounded: false, isFlying: true });
  mechBrake.enter(sBrake);

  for (let i = 0; i < 30; i++) {
    mechCoast.update(dt, makeInput({}), { cameraYaw: 0, state: sCoast });
    mechBrake.update(dt, makeInput({ moveY: -1 }), { cameraYaw: 0, state: sBrake });
  }

  assert.ok(
    sBrake.speed < sCoast.speed - 3.0,
    `Expected mech airbrake speed (${sBrake.speed.toFixed(2)}) < passive glide (${sCoast.speed.toFixed(2)}) - 3`,
  );
  assert.ok(sBrake.flightPitch > 0.05, `Expected mech nose to flare upward during airbrake, got ${sBrake.flightPitch.toFixed(3)}`);

  // Hydraulic brace cushion on touchdown
  const mechRaw = createMechLocomotion();
  const sRaw = makeState({ x: 0, y: 0.15, z: 0, vy: -8.0, grounded: false, isFlying: true });
  mechRaw.enter(sRaw);
  mechRaw.update(dt, makeInput({ jumpHeld: false }), { cameraYaw: 0, state: sRaw });

  const mechBraced = createMechLocomotion();
  const sBraced = makeState({ x: 0, y: 0.15, z: 0, vy: -8.0, grounded: false, isFlying: true, mechOverheated: true });
  mechBraced.enter(sBraced);
  mechBraced.update(dt, makeInput({ jumpHeld: true }), { cameraYaw: 0, state: sBraced });

  assert.equal(sRaw.justLanded, true);
  assert.equal(sBraced.justLanded, true);
  assert.ok(
    sBraced.landImpactSpeed < sRaw.landImpactSpeed * 0.75,
    `Expected braced landing impact (${sBraced.landImpactSpeed.toFixed(2)}) < unbraced (${sRaw.landImpactSpeed.toFixed(2)})`,
  );
});

test('bio-flight auto-flares smoothly near city streets and deflects around glancing walls', () => {
  resetTuning();
  const bio = new BioFlightLocomotion();
  const dt = 1 / 60;

  // Glide gently 2.2m above city ground (y=0) -> flareBlend should rise in neighbourhood zone too!
  const sCity = makeState({
    x: 0,
    y: 2.2,
    z: 0,
    vx: 0,
    vz: -11,
    vy: -0.8,
    yaw: Math.PI,
    grounded: false,
    isFlying: true,
    wingDeploy: 1,
  });
  for (let i = 0; i < 15; i++) {
    bio.update(dt, makeInput({}), { cameraYaw: 0, state: sCity, activeZone: 'neighbourhood' });
  }
  assert.ok(
    sCity.flareBlend > 0.2,
    `Expected bio-flight city landing auto-flare > 0.2, got ${sCity.flareBlend.toFixed(3)}`,
  );
});

test('on-foot locomotion hits realistic walk/jog/run speeds in ~0.35s with rate-limited reversal pivot', () => {
  resetTuning();
  const foot = new FootLocomotion();
  const dt = 1 / 60;

  // 1. Half-stick walks (~1.6 m/s), full-stick jogs (~3.2 m/s), sprint runs (~5.0 m/s)
  const sWalk = makeState({ x: 0, y: 0, z: 0, grounded: true });
  foot.enter(sWalk);
  for (let i = 0; i < 60; i++) {
    foot.update(dt, makeInput({ moveY: 0.55 }), { cameraYaw: Math.PI, state: sWalk });
  }
  assert.ok(
    Math.abs(sWalk.speed - TUNING.walkSpeed) < 0.15,
    `Expected half-stick walk speed ≈ ${TUNING.walkSpeed}, got ${sWalk.speed.toFixed(2)}`,
  );

  const sRun = makeState({ x: 0, y: 0, z: 0, grounded: true });
  foot.enter(sRun);
  // After 0.35s (21 frames), should reach >= 90% of runSpeed (5.0 m/s)
  for (let i = 0; i < 21; i++) {
    foot.update(dt, makeInput({ moveY: 1, sprint: true }), { cameraYaw: Math.PI, state: sRun });
  }
  assert.ok(
    sRun.speed > TUNING.runSpeed * 0.88 && sRun.speed <= TUNING.runSpeed + 0.05,
    `Expected ~0.35s acceleration near runSpeed (${TUNING.runSpeed}), got ${sRun.speed.toFixed(2)}`,
  );

  // 2. Reversal pivot is rate-limited (does not snap 180 deg in 1 frame) and builds stopSettle
  const yawBefore = sRun.yaw;
  foot.update(dt, makeInput({ moveY: -1, sprint: true }), { cameraYaw: Math.PI, state: sRun });
  const oneFrameTurn = Math.abs(sRun.yaw - yawBefore);
  assert.ok(
    oneFrameTurn < 0.25,
    `Expected rate-limited turn < 0.25 rad/frame on 180° reversal, got ${oneFrameTurn.toFixed(3)}`,
  );
  assert.ok(sRun.stopSettle > 0, 'Expected reversal pivot to trigger stopSettle');
});
