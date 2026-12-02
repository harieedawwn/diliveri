import test from 'node:test';
import assert from 'node:assert/strict';
import type { CargoEffectFrame } from '../cargo/types';
import { TUNING } from '../config/tuning';
import type { PlayerInputFrame } from '../game/types';
import { createBikeLocomotion } from './bike';
import { createMotoLocomotion } from './moto';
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

function makeCargoEffect(overrides: Partial<CargoEffectFrame> = {}): CargoEffectFrame {
  return {
    forceX: 0,
    forceY: 0,
    forceZ: 0,
    impulseVx: 0,
    impulseVz: 0,
    controlNoiseX: 0,
    controlNoiseZ: 0,
    gripMultiplier: 1,
    gravityScale: 1,
    tiltBias: 0,
    integrityLoss: 0,
    scarfInstability: 0,
    boxShake: 0,
    boxTiltZ: 0,
    boxLiftY: 0,
    cameraTrauma: 0,
    soundEvent: null,
    warningText: null,
    needsHandle: false,
    handleAction: 'pat',
    maxInstability: 0,
    ...overrides,
  };
}

function makeState(overrides: Partial<LocomotionState> = {}): LocomotionState {
  return {
    x: 68,
    y: 0.025,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.PI * 0.5, // Facing East (+X) along the wide boulevard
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

test('motorbike accelerates noticeably faster and reaches higher top speed than bicycle', () => {
  const bike = createBikeLocomotion();
  const moto = createMotoLocomotion();

  const bikeState = makeState({ x: 68, z: 0 });
  const motoState = makeState({ x: 68, z: 0 });
  bike.enter(bikeState);
  moto.enter(motoState);

  const dt = 1 / 60;
  // Camera behind player facing East (+X -> cameraYaw = -PI/2)
  const camYaw = -Math.PI * 0.5;
  let motoShifted = false;

  for (let i = 0; i < 120; i++) {
    bike.update(dt, makeInput({ moveY: 1 }), { cameraYaw: camYaw, state: bikeState });
    moto.update(dt, makeInput({ moveY: 1 }), { cameraYaw: camYaw, state: motoState });
    if (motoState.justShiftedGear) motoShifted = true;
  }

  assert.ok(
    motoState.speed > bikeState.speed + 3.5,
    `expected moto (${motoState.speed.toFixed(1)}) >> bike (${bikeState.speed.toFixed(1)})`,
  );
  assert.ok(motoState.engineGear >= 2 || motoShifted, 'expected motorbike to shift gears as speed rises');
  assert.ok(bikeState.pedalPhase > 2, 'expected bicycle cranks to rotate while pedalling');
});

test('bicycle works harder uphill (slower, faster pedal cadence) and free-wheels fast downhill', () => {
  const bike = createBikeLocomotion();
  const dt = 1 / 60;

  // 1. Climb uphill westwards up the riverside slope (x=162 -> 140, yaw = -PI/2, cameraYaw = +PI/2)
  const upState = makeState({ x: 162, y: -3.2, z: 0, yaw: -Math.PI * 0.5, vx: -7, speed: 7 });
  bike.enter(upState);
  let maxUpCadence = 0;
  for (let i = 0; i < 90; i++) {
    bike.update(dt, makeInput({ moveY: 1 }), { cameraYaw: Math.PI * 0.5, state: upState });
    if (upState.pedalCadence > maxUpCadence) maxUpCadence = upState.pedalCadence;
  }

  // 2. Coast downhill eastwards down the riverside slope (x=140 -> 165, yaw = +PI/2, zero throttle)
  const downState = makeState({ x: 140, y: -0.3, z: 0, yaw: Math.PI * 0.5, vx: 8.5, speed: 8.5 });
  bike.enter(downState);
  let freewheeled = false;
  for (let i = 0; i < 95; i++) {
    bike.update(dt, makeInput({ moveY: 0 }), { cameraYaw: -Math.PI * 0.5, state: downState });
    if (downState.freewheelTicked) freewheeled = true;
  }

  assert.ok(
    upState.speed < TUNING.bikeMaxSpeed * 0.85,
    `expected bicycle uphill slowdown, got speed=${upState.speed.toFixed(2)}`,
  );
  assert.ok(maxUpCadence > 10, `expected brisk uphill pedal cadence, got ${maxUpCadence.toFixed(2)}`);
  assert.ok(
    downState.speed > TUNING.bikeMaxSpeed + 0.5,
    `expected bicycle downhill free-wheel boost above flat max, got ${downState.speed.toFixed(2)}`,
  );
  assert.equal(freewheeled, true, 'expected audible free-wheel hub ticks while coasting downhill');
});

test('hard motorbike corners swing the delivery box stronger than bicycle (weight_shift feel)', () => {
  const bike = createBikeLocomotion();
  const moto = createMotoLocomotion();
  const dt = 1 / 60;
  const camYaw = -Math.PI * 0.5;

  const cargo = makeCargoEffect({ forceZ: 2.8, boxTiltZ: 0.14 });

  const bikeState = makeState({ x: 108, z: 0, vx: 9, speed: 9 });
  const motoState = makeState({ x: 108, z: 0, vx: 15, speed: 15 });
  bike.enter(bikeState);
  moto.enter(motoState);

  let peakBikeSway = 0;
  let peakMotoSway = 0;
  for (let i = 0; i < 45; i++) {
    bike.update(dt, makeInput({ moveY: 1, moveX: 1 }), { cameraYaw: camYaw, state: bikeState, cargoEffect: cargo });
    moto.update(dt, makeInput({ moveY: 1, moveX: 1 }), { cameraYaw: camYaw, state: motoState, cargoEffect: cargo });
    peakBikeSway = Math.max(peakBikeSway, Math.abs(bikeState.boxSway));
    peakMotoSway = Math.max(peakMotoSway, Math.abs(motoState.boxSway));
  }

  assert.ok(
    peakMotoSway > peakBikeSway * 1.4,
    `expected stronger motorbike box sway (${peakMotoSway.toFixed(3)}) vs bike (${peakBikeSway.toFixed(3)})`,
  );
  assert.ok(Math.abs(motoState.vehicleLean) > 0.12, 'expected clear lean angle into turn');
});

test('hitting a speed bump at speed gives a small clean air hop and wall crashes rebound cleanly', () => {
  const moto = createMotoLocomotion();
  const dt = 1 / 60;
  const camYaw = -Math.PI * 0.5;

  // Ride straight across the boulevard speed bump at x = 64
  const bumpState = makeState({ x: 61.5, y: 0.025, z: 0, vx: 14, speed: 14 });
  moto.enter(bumpState);
  let gotAir = false;
  for (let i = 0; i < 30; i++) {
    moto.update(dt, makeInput({ moveY: 1 }), { cameraYaw: camYaw, state: bumpState });
    if (!bumpState.grounded && bumpState.vy > 0.5) gotAir = true;
  }
  assert.equal(gotAir, true, 'expected small air hop over speed bump at high speed');

  // Crash straight into the solid West gate wall at x = -46
  const crashState = makeState({ x: -42.0, y: 0.025, z: 0, yaw: -Math.PI * 0.5, vx: -13, speed: 13 });
  moto.enter(crashState);
  let crashed = false;
  let impactSpeed = 0;
  for (let i = 0; i < 45; i++) {
    moto.update(dt, makeInput({ moveY: 1 }), { cameraYaw: Math.PI * 0.5, state: crashState });
    if (crashState.justCrashed) {
      crashed = true;
      impactSpeed = Math.max(impactSpeed, crashState.wallSlamImpactSpeed);
      break;
    }
  }
  assert.equal(crashed, true, 'expected crisp wall crash detection');
  assert.ok(impactSpeed > 4.0, `expected measurable wallSlamImpactSpeed, got ${impactSpeed}`);
  assert.ok(Number.isFinite(crashState.x) && Number.isFinite(crashState.vx), 'no NaN after crash rebound');
});
