import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BioFlightLocomotion } from '../locomotion/flight';
import { MechFlightLocomotion } from '../locomotion/mech';
import type { LocomotionState } from '../locomotion/types';
import {
  ALL_TIER_IDS,
  ALL_UPGRADE_IDS,
  createDevRestoreSnapshot,
  DEFAULT_DEV_CHEATS,
  DEV_MONEY,
  DEV_REPUTATION,
  DEV_TELEPORT_SPOTS,
} from './devMode';
import type { PlayerInputFrame } from './types';

function makeBaseState(overrides?: Partial<LocomotionState>): LocomotionState {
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

function makeInput(overrides?: Partial<PlayerInputFrame>): PlayerInputFrame {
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

describe('Dev Mode configuration & save snapshot', () => {
  it('unlocks all 7 locomotion tiers and all 13 upgrades with high sandbox resources', () => {
    assert.equal(ALL_TIER_IDS.length, 7);
    assert.ok(ALL_TIER_IDS.includes('tier_0_foot'));
    assert.ok(ALL_TIER_IDS.includes('tier_5_mech'));
    assert.ok(ALL_TIER_IDS.includes('tier_6_bio'));
    assert.ok(ALL_UPGRADE_IDS.length >= 13);
    assert.ok(DEV_MONEY >= 99_000_000);
    assert.ok(DEV_REPUTATION >= 9_000);
    assert.equal(DEFAULT_DEV_CHEATS.godCargo, true);
    assert.equal(DEFAULT_DEV_CHEATS.infiniteEnergy, true);
    assert.equal(DEFAULT_DEV_CHEATS.freeFly, false);
  });

  it('snapshots career progress by value so later mutations cannot corrupt restored state', () => {
    const tiers = ['tier_0_foot', 'tier_1_bike'] as const;
    const sampleUpgrade = ALL_UPGRADE_IDS[0];
    const upgrades = [sampleUpgrade];
    const specials = ['special_crate_04'];
    const snap = createDevRestoreSnapshot({
      money: 45_000,
      reputation: 38,
      completedOrders: 4,
      unlockedTiers: [...tiers],
      purchasedUpgrades: [...upgrades],
      completedSpecialOrders: specials,
      equippedBodyTier: 'tier_0_foot',
      locomotionId: 'tier_0_foot',
    });

    specials.push('mutated');
    assert.equal(snap.money, 45_000);
    assert.equal(snap.reputation, 38);
    assert.deepEqual(snap.unlockedTiers, ['tier_0_foot', 'tier_1_bike']);
    assert.deepEqual(snap.purchasedUpgrades, [sampleUpgrade]);
    assert.deepEqual(snap.completedSpecialOrders, ['special_crate_04']);
  });

  it('defines finite coordinates for every quick-teleport destination', () => {
    const spots = Object.values(DEV_TELEPORT_SPOTS);
    assert.equal(spots.length, 8);
    for (const spot of spots) {
      assert.ok(Number.isFinite(spot.x));
      assert.ok(Number.isFinite(spot.y));
      assert.ok(Number.isFinite(spot.z));
      assert.ok(Number.isFinite(spot.yaw));
    }
  });
});

describe('Dev Mode city bio-flight & infinite energy physics', () => {
  it('lets tier_6_bio fly and flap over the main city with infinite scarf energy', () => {
    const flight = new BioFlightLocomotion();
    const s = makeBaseState({ x: 0, y: 12, z: 0, grounded: false, isFlying: true, wingDeploy: 1, vx: 0, vz: -12, speed: 12 });
    const dt = 1 / 60;

    for (let i = 0; i < 60; i++) {
      flight.update(
        dt,
        makeInput({ moveY: 1, jumpPressed: i % 15 === 0, jumpHeld: true }),
        {
          cameraYaw: 0,
          state: s,
          activeZone: 'neighbourhood',
          infiniteEnergy: true,
        },
      );
    }

    assert.equal(s.scarfEnergy, 1.0, 'infiniteEnergy should keep bio scarf energy pinned at 1.0');
    assert.ok(s.isFlying, 'should remain airborne while gliding and flapping over the city');
    assert.ok(s.y > 4, 'should stay above city streets without triggering sky-zone respawn');
  });

  it('keeps tier_5_mech heat at 0 and prevents overheat when infiniteEnergy is enabled', () => {
    const mech = new MechFlightLocomotion();
    const s = makeBaseState({ x: 0, y: 15, z: 0, grounded: false, isFlying: true });
    mech.enter(s);
    const dt = 1 / 60;

    for (let i = 0; i < 180; i++) {
      mech.update(
        dt,
        makeInput({ moveY: 1, sprint: true, jumpHeld: true }),
        {
          cameraYaw: 0,
          state: s,
          activeZone: 'neighbourhood',
          infiniteEnergy: true,
        },
      );
    }

    assert.equal(s.mechHeat, 0, 'infiniteEnergy should prevent any mech heat buildup');
    assert.equal(s.mechOverheated, false, 'infiniteEnergy should prevent mech overheat');
    assert.ok(s.speed > 10, 'mech should still accelerate powerfully during infinite-energy bursts');
  });
});
