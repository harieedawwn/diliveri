import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CargoEffectFrame } from '../cargo/types';
import { resetTuning } from '../config/tuning';
import type { PlayerInputFrame } from '../game/types';
import { MOUNTAIN_SPAWN, sampleCrosswind, sampleMountainTopHeight } from '../world/mountainZoneData';
import { BioFlightLocomotion } from './flight';
import { FootLocomotion } from './foot';
import { MechFlightLocomotion } from './mech';
import type { LocomotionState } from './types';

function makeState(overrides: Partial<LocomotionState> = {}): LocomotionState {
  return {
    x: MOUNTAIN_SPAWN.x,
    y: MOUNTAIN_SPAWN.y,
    z: MOUNTAIN_SPAWN.z,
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

describe('tier_5_mech (Khung cơ khí và cánh phản lực)', () => {
  it('accelerates hard in a straight line on thrust bursts and builds thruster heat', () => {
    resetTuning();
    const mech = new MechFlightLocomotion();
    const state = makeState({ x: 0, y: 35, z: -85, grounded: false, yaw: 0 });
    mech.enter(state);

    let firedBurst = false;
    for (let i = 0; i < 60; i++) {
      mech.update(
        1 / 60,
        makeInput({ moveY: 1, sprint: true, jumpHeld: true, jumpPressed: i === 0 }),
        { cameraYaw: Math.PI, state },
      );
      if (state.mechJustBurst) firedBurst = true;
    }

    assert.equal(firedBurst, true, 'should trigger a burst ignition event');
    assert.ok(state.speed > 18, `expected hard straight-line surge > 18 m/s, got ${state.speed}`);
    assert.ok((state.mechHeat ?? 0) > 0.3, `expected heat buildup > 0.3, got ${state.mechHeat}`);
    assert.ok(state.y > 38, `expected vertical climb during burst, got y=${state.y}`);
  });

  it('has noticeably slower turn response and higher directional inertia than tier_6_bio', () => {
    resetTuning();
    const mech = new MechFlightLocomotion();
    const bio = new BioFlightLocomotion();

    // Start both flying fast straight South (+Z, yaw=0) then command a 90-degree turn East (+X)
    const mechState = makeState({
      x: 0,
      y: 40,
      z: -80,
      vx: 0,
      vz: 20,
      speed: 20,
      yaw: 0,
      grounded: false,
      isFlying: true,
    });
    mech.enter(mechState);

    const bioState = makeState({
      x: 0,
      y: 40,
      z: -80,
      vx: 0,
      vz: 20,
      speed: 20,
      yaw: 0,
      grounded: false,
      isFlying: true,
    });
    bio.enter(bioState);
    bioState.isFlying = true;
    bioState.wingDeploy = 1;

    // 0.35s of hard right turn input
    for (let i = 0; i < 21; i++) {
      const inp = makeInput({ moveX: 1, moveY: 0, sprint: false });
      mech.update(1 / 60, inp, { cameraYaw: Math.PI, state: mechState });
      bio.update(1 / 60, inp, { cameraYaw: Math.PI, state: bioState });
    }

    const mechVelHeading = Math.atan2(mechState.vx, mechState.vz);
    const bioVelHeading = Math.atan2(bioState.vx, bioState.vz);
    assert.ok(
      Math.abs(mechState.mechTurnLag ?? 0) > 0.35,
      `mech should exhibit clear turn lag, got ${mechState.mechTurnLag}`,
    );
    assert.ok(
      Math.abs(mechVelHeading) < Math.abs(bioVelHeading) - 0.15,
      `mech velocity inertia (${mechVelHeading.toFixed(2)}) should bend noticeably slower than bio flight (${bioVelHeading.toFixed(2)})`,
    );
  });

  it('overheats at heat >= 1.0, locks out thrust bursts into cool-down glide, and recovers cleanly', () => {
    resetTuning();
    const mech = new MechFlightLocomotion();
    const state = makeState({ x: 0, y: 55, z: -85, grounded: false, yaw: 0 });
    mech.enter(state);

    let sawOverheat = false;
    // Sustain continuous bursts until overheat triggers
    for (let i = 0; i < 360; i++) {
      mech.update(
        1 / 60,
        makeInput({ moveY: 1, sprint: true, jumpHeld: true, jumpPressed: i % 24 === 0 }),
        { cameraYaw: Math.PI, state },
      );
      if (state.mechJustOverheated) {
        sawOverheat = true;
        break;
      }
    }

    assert.equal(sawOverheat, true, 'sustained bursts must trigger overheat');
    assert.equal(state.mechOverheated, true);

    // Trying to thrust while overheated must be locked out & mech sinks in cool-down glide
    const yBeforeLock = state.y;
    for (let i = 0; i < 30; i++) {
      mech.update(
        1 / 60,
        makeInput({ moveY: 1, sprint: true, jumpHeld: true, jumpPressed: i === 0 }),
        { cameraYaw: Math.PI, state },
      );
      assert.equal(state.mechBurstActive, false, 'burst must stay locked during overheat');
    }
    assert.ok(state.y < yBeforeLock, 'overheated mech must sink in forced cool-down glide');

    // Keep gliding until heat cools below recovery threshold
    let sawCooled = false;
    for (let i = 0; i < 360; i++) {
      mech.update(1 / 60, makeInput({ moveY: 1 }), { cameraYaw: Math.PI, state });
      if (state.mechJustCooled) {
        sawCooled = true;
        break;
      }
    }
    assert.equal(sawCooled, true, 'mech must recover from overheat once cooled');
    assert.equal(state.mechOverheated, false);
  });

  it('barely feels heavy/anomalous cargo lateral forces compared to on-foot movement', () => {
    resetTuning();
    const mech = new MechFlightLocomotion();
    const foot = new FootLocomotion();

    const cargo: CargoEffectFrame = {
      forceX: 12.0,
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
    };

    const mechState = makeState({ x: 0, y: 0.16, z: 0, grounded: true });
    mech.enter(mechState);
    const footState = makeState({ x: 0, y: 0.16, z: 0, grounded: true });
    foot.enter(footState);

    for (let i = 0; i < 30; i++) {
      mech.update(1 / 60, makeInput(), { cameraYaw: 0, state: mechState, cargoEffect: cargo });
      foot.update(1 / 60, makeInput(), { cameraYaw: 0, state: footState, cargoEffect: cargo });
    }

    assert.ok(
      Math.abs(mechState.vx) < Math.abs(footState.vx) * 0.3,
      `mech lateral drift (${mechState.vx.toFixed(2)}) should be <30% of on-foot drift (${footState.vx.toFixed(2)})`,
    );
  });

  it('samples strong mountain crosswinds and pushes through them on thrust bursts without NaN', () => {
    resetTuning();
    const wind = { vx: 0, vz: 0, strength: 0 };
    sampleCrosswind(-5, 28, -84, 1.0, wind);
    assert.ok(wind.strength > 0.5, `expected strong gorge crosswind > 0.5, got ${wind.strength}`);

    const summitY = sampleMountainTopHeight(-9, -119);
    assert.equal(summitY, 44.0, 'Wind Station summit deck should sit at y = 44m');

    const mech = new MechFlightLocomotion();
    const state = makeState({ x: -5, y: 28, z: -84, grounded: false, yaw: Math.PI });
    mech.enter(state);

    // Burst North (-Z) right across the East-blowing gorge crosswind
    for (let i = 0; i < 45; i++) {
      mech.update(1 / 30, makeInput({ moveY: 1, sprint: true, jumpHeld: true }), {
        cameraYaw: 0,
        state,
      });
    }

    assert.ok(Number.isFinite(state.x) && Number.isFinite(state.y) && Number.isFinite(state.z));
    assert.ok(state.z < -95, `mech should punch forward across crosswind canyon, got z=${state.z}`);
    assert.ok(
      Math.abs(state.vx) < Math.abs(state.vz) * 0.35,
      `bursting mech should hold straight line through crosswind (vx=${state.vx.toFixed(2)}, vz=${state.vz.toFixed(2)})`,
    );
  });

  it('fires heavy footsteps on the ground and heavy hydraulic landing trigger on touchdown', () => {
    resetTuning();
    const mech = new MechFlightLocomotion();
    const state = makeState({
      x: MOUNTAIN_SPAWN.x,
      y: MOUNTAIN_SPAWN.y,
      z: MOUNTAIN_SPAWN.z,
      grounded: true,
    });
    mech.enter(state);

    let heavySteps = 0;
    for (let i = 0; i < 60; i++) {
      mech.update(1 / 60, makeInput({ moveY: 1 }), { cameraYaw: Math.PI, state });
      if (state.mechHeavyStep) heavySteps++;
    }
    assert.ok(heavySteps >= 2, `expected >= 2 heavy mech footsteps in 1s, got ${heavySteps}`);

    // Drop onto foothill pad from 5m above
    state.x = MOUNTAIN_SPAWN.x;
    state.z = MOUNTAIN_SPAWN.z;
    state.y = MOUNTAIN_SPAWN.y + 4.5;
    state.vy = -5.5;
    state.grounded = false;

    let sawHeavyLand = false;
    for (let i = 0; i < 120; i++) {
      mech.update(1 / 60, makeInput(), { cameraYaw: Math.PI, state });
      if (state.mechHeavyLand) {
        sawHeavyLand = true;
        break;
      }
    }
    assert.equal(sawHeavyLand, true, 'touchdown from drop must fire mechHeavyLand');
  });
});
