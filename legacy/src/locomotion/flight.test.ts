import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNING } from '../config/tuning';
import { computeImpactDamage } from '../game/rules';
import type { PlayerInputFrame } from '../game/types';
import {
  CLOUD_SEA_Y,
  FLIGHT_LANDING_PAD,
  FLIGHT_SPAWN,
  FLIGHT_THERMALS,
  sampleFlightGroundHeight,
  sampleFlightSkimFactor,
  sampleFlightThermal,
} from '../world/flightZoneData';
import { BioFlightLocomotion } from './flight';
import type { LocomotionState } from './types';

function makeInput(overrides: Partial<PlayerInputFrame> = {}): PlayerInputFrame {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpHeld: false,
    jumpPressed: false,
    interactPressed: false,
    orbitDeltaX: 0,
    orbitDeltaY: 0,
    ...overrides,
  };
}

function makeState(overrides: Partial<LocomotionState> = {}): LocomotionState {
  return {
    x: FLIGHT_SPAWN.x,
    y: FLIGHT_SPAWN.y,
    z: FLIGHT_SPAWN.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: FLIGHT_SPAWN.yaw,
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
    scarfEnergy: 1.0,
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

test('jump + hold unfolds scarf into wings with spring overshoot (~0.4s) and lands smoothly', () => {
  const mode = new BioFlightLocomotion();
  const state = makeState();
  mode.enter(state);

  const dt = 1 / 60;
  // Frame 1: jump off start island while holding jump
  mode.update(dt, makeInput({ moveY: 1, jumpPressed: true, jumpHeld: true }), {
    cameraYaw: 0,
    state,
  });
  assert.equal(state.justJumped, true);
  assert.equal(state.grounded, false);

  let unfolded = false;
  let peakDeploy = 0;
  // Hold jump in air for 0.6s -> wings must unfold & show organic spring overshoot
  for (let i = 0; i < 36; i++) {
    mode.update(dt, makeInput({ moveY: 1, jumpHeld: true }), { cameraYaw: 0, state });
    if (state.justUnfoldedWings) unfolded = true;
    if (state.wingDeploy > peakDeploy) peakDeploy = state.wingDeploy;
  }

  assert.equal(unfolded, true, 'expected wings to unfold during jump + hold');
  assert.equal(state.isFlying, true);
  assert.ok(peakDeploy > 1.01, `expected gentle spring overshoot > 1.01, got ${peakDeploy}`);
  assert.ok(Number.isFinite(state.wingDeploy));
});

test('chill glide sustains airspeed, sinks slowly, and banks responsively', () => {
  const mode = new BioFlightLocomotion();
  const state = makeState({
    x: 70,
    y: 72,
    z: 20,
    vx: 0,
    vy: 0,
    vz: -TUNING.flightCruiseSpeed,
    yaw: Math.PI,
    grounded: false,
    isFlying: true,
    wingDeploy: 1,
  });

  const dt = 1 / 60;
  const startYaw = state.yaw;
  for (let i = 0; i < 45; i++) {
    mode.update(dt, makeInput({ moveX: 0.75 }), { cameraYaw: 0, state });
  }

  const horizSpeed = Math.hypot(state.vx, state.vz);
  assert.ok(horizSpeed >= TUNING.flightMinSpeed, `glide speed too low: ${horizSpeed}`);
  assert.ok(state.vy > -TUNING.flightGlideSink * 1.4 && state.vy <= 0.2, `unexpected glide vy: ${state.vy}`);
  assert.notEqual(state.yaw, startYaw);
  assert.ok(state.flightRoll < -0.15, `expected banking roll on right turn, got ${state.flightRoll}`);
});

test('warm thermal column lifts player with zero input and refills scarf energy', () => {
  const mode = new BioFlightLocomotion();
  const thermal = FLIGHT_THERMALS[0];
  const state = makeState({
    x: thermal.x,
    y: 12,
    z: thermal.z,
    vx: 0,
    vy: -1.5,
    vz: -TUNING.flightCruiseSpeed,
    yaw: Math.PI,
    grounded: false,
    isFlying: true,
    wingDeploy: 1,
    scarfEnergy: 0.3,
  });

  assert.ok(sampleFlightThermal(thermal.x, 12, thermal.z) > 0.8);

  const startY = state.y;
  const dt = 1 / 60;
  for (let i = 0; i < 60; i++) {
    // Keep courier circling inside thermal center with zero stick input
    state.x = thermal.x;
    state.z = thermal.z;
    mode.update(dt, makeInput(), { cameraYaw: 0, state });
  }

  assert.equal(state.inThermal, true);
  assert.ok(state.y > startY + 2.5, `expected thermal climb > 2.5m, got ${state.y - startY}`);
  assert.ok(state.scarfEnergy > 0.55, `expected scarf energy refill, got ${state.scarfEnergy}`);
});

test('dive builds speed rapidly and pull-out converts speed into forward/upward surge', () => {
  const mode = new BioFlightLocomotion();
  const state = makeState({
    x: 0,
    y: 65,
    z: -40,
    vx: 0,
    vy: 0,
    vz: -TUNING.flightCruiseSpeed,
    yaw: Math.PI,
    grounded: false,
    isFlying: true,
    wingDeploy: 1,
  });

  const dt = 1 / 60;
  // Hold momentum button (dive) for 0.8s
  for (let i = 0; i < 48; i++) {
    mode.update(dt, makeInput({ sprint: true }), { cameraYaw: 0, state });
  }
  const diveHoriz = Math.hypot(state.vx, state.vz);
  assert.ok(state.diveBlend > 0.8, `expected diveBlend > 0.8, got ${state.diveBlend}`);
  assert.ok(state.vy < -5.5, `expected fast dive descent, got vy=${state.vy}`);
  assert.ok(diveHoriz > TUNING.flightCruiseSpeed + 2, `expected speed gain in dive, got ${diveHoriz}`);

  // Release momentum button -> pull-out converts kinetic dive speed into forward + upward surge!
  mode.update(dt, makeInput({ sprint: false }), { cameraYaw: 0, state });
  const pullHoriz = Math.hypot(state.vx, state.vz);
  assert.ok(state.vy > 1.5, `expected upward pull-out surge vy > 1.5, got ${state.vy}`);
  assert.ok(pullHoriz > TUNING.flightCruiseSpeed + 3, `expected high post-pullout speed, got ${pullHoriz}`);
});

test('flap gives upward lift, consumes scarf energy, and stops when energy is empty', () => {
  const mode = new BioFlightLocomotion();
  const state = makeState({
    x: 0,
    y: 40,
    z: -40,
    vx: 0,
    vy: -1,
    vz: -TUNING.flightCruiseSpeed,
    yaw: Math.PI,
    grounded: false,
    isFlying: true,
    wingDeploy: 1,
    scarfEnergy: 1.0,
  });

  const dt = 1 / 60;
  mode.update(dt, makeInput({ jumpPressed: true }), { cameraYaw: 0, state });
  assert.equal(state.justFlapped, true);
  assert.ok(state.vy > 4.5, `expected flap lift, got vy=${state.vy}`);
  assert.ok(state.scarfEnergy < 0.85, `expected scarf energy drain, got ${state.scarfEnergy}`);

  // Empty energy -> flap should not fire
  state.scarfEnergy = 0.02;
  state.flapCooldown = 0;
  mode.update(dt, makeInput({ jumpPressed: true }), { cameraYaw: 0, state });
  assert.equal(state.justFlapped, false);
});

test('skimming near cloud sea adds measurable speed boost', () => {
  const skim = sampleFlightSkimFactor(0, CLOUD_SEA_Y + 1.5, -45, TUNING.flightSkimRadius);
  assert.ok(skim > 0.85, `expected strong cloud skim factor, got ${skim}`);

  const mode = new BioFlightLocomotion();
  const state = makeState({
    x: 0,
    y: CLOUD_SEA_Y + 2.0,
    z: -35,
    vx: 0,
    vy: 0,
    vz: -TUNING.flightCruiseSpeed,
    yaw: Math.PI,
    grounded: false,
    isFlying: true,
    wingDeploy: 1,
  });

  const dt = 1 / 60;
  for (let i = 0; i < 30; i++) {
    state.y = CLOUD_SEA_Y + 2.0; // Hold skim altitude right over cloud deck
    mode.update(dt, makeInput(), { cameraYaw: 0, state });
  }

  const speed = Math.hypot(state.vx, state.vz);
  assert.ok(speed > TUNING.flightCruiseSpeed + 0.8, `expected skim speed boost, got ${speed}`);
});

test('flared touchdown on high landing pad protects fragile parcel while dive slam damages it', () => {
  const mode = new BioFlightLocomotion();
  const dt = 1 / 60;
  assert.equal(
    sampleFlightGroundHeight(FLIGHT_LANDING_PAD.x, FLIGHT_LANDING_PAD.z, FLIGHT_LANDING_PAD.y + 1, 0.5),
    FLIGHT_LANDING_PAD.y,
  );

  // 1. Gentle flared touchdown
  const gentle = makeState({
    x: FLIGHT_LANDING_PAD.x,
    y: FLIGHT_LANDING_PAD.y + 0.15,
    z: FLIGHT_LANDING_PAD.z,
    vx: 0,
    vy: -2.2,
    vz: -7.5,
    yaw: Math.PI,
    grounded: false,
    isFlying: true,
    wingDeploy: 1,
    flareBlend: 0.8,
  });
  for (let i = 0; i < 15 && !gentle.justLanded; i++) {
    mode.update(dt, makeInput({ moveY: -0.8 }), { cameraYaw: 0, state: gentle });
  }
  assert.equal(gentle.grounded, true);
  assert.equal(gentle.isFlying, false);
  assert.equal(computeImpactDamage('fall', gentle.landImpactSpeed), 0);

  // 2. Steep dive slam onto the pad
  const slam = makeState({
    x: FLIGHT_LANDING_PAD.x,
    y: FLIGHT_LANDING_PAD.y + 0.15,
    z: FLIGHT_LANDING_PAD.z,
    vx: 0,
    vy: -13.5,
    vz: -18,
    yaw: Math.PI,
    grounded: false,
    isFlying: true,
    wingDeploy: 1,
    diveBlend: 1,
  });
  mode.update(dt, makeInput({ sprint: true }), { cameraYaw: 0, state: slam });
  assert.equal(slam.grounded, true);
  assert.ok(computeImpactDamage('fall', slam.landImpactSpeed) > 0, 'dive slam should damage fragile parcel');
});
