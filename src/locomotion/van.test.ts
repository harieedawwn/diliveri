import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateGridInteractions, getGridColumns, getGridNeighbors } from '../cargo/gear';
import { RoadsideIncidentController } from '../cargo/incidents';
import { TUNING } from '../config/tuning';
import { getUpgradeBonuses } from '../game/rules';
import type { ActiveParcel, OrderOffer, PackingSlotItem, PlayerInputFrame } from '../game/types';
import { moveAndSlideHorizontal, sampleGroundHeight } from '../world/collision';
import { VEHICLE_SPAWNS } from '../world/districtData';
import { DESTINATIONS } from '../world/neighbourhoodData';
import { sampleVanZonesTerrainHeight } from '../world/vanZonesData';
import { createMotoLocomotion } from './moto';
import type { LocomotionState } from './types';
import { createVanLocomotion } from './van';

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

function makeState(x = 0, z = 0, yaw = 0): LocomotionState {
  const y = sampleGroundHeight(x, z, 2, 2);
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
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
  };
}

function makeTestParcel(tags: OrderOffer['tags'], id = 'p1'): ActiveParcel {
  const order: OrderOffer = {
    id,
    templateId: 'van_crate_04',
    itemName: 'Kiện gỗ mã 04',
    destinationId: 'unmarked_warehouse',
    destinationName: 'Kho không biển hiệu',
    destinationAddress: 'Lô 7, Khu công nghiệp',
    weightKg: 14,
    tags,
    customerNote: 'Thùng có tiếng cào nhẹ bên trong. Đừng mở.',
    basePay: 220_000,
    intactBonus: 60_000,
    minStage: 3,
    handleAction: 'pat',
  };
  return {
    order,
    slotIndex: 0,
    integrity: 100,
    delivered: false,
    deliveredIntegrity: 100,
  };
}

describe('tier_3_van driving physics & 30 fps stability', () => {
  it('accelerates smoothly, turns heavier than motorbike, and develops corner body roll', () => {
    const van = createVanLocomotion();
    const moto = createMotoLocomotion();
    // Wide open Industrial / Highway straightaway with generous lateral clearance
    const vanState = makeState(235, 65, Math.PI * 0.5);
    const motoState = makeState(235, 65, Math.PI * 0.5);
    van.enter(vanState);
    moto.enter(motoState);

    let maxVanSpeed = 0;
    let maxVanRoll = 0;
    let maxVanTurnRate = 0;
    let maxMotoTurnRate = 0;
    let sawGearShift = false;
    // Accelerate straight (1.6 s) then carve a gentle corner (0.6 s)
    for (let i = 0; i < 135; i++) {
      const steerX = i > 95 ? 0.85 : 0;
      const inp = makeInput({ moveY: 1, moveX: steerX });
      van.update(1 / 60, inp, { cameraYaw: 0, state: vanState });
      moto.update(1 / 60, inp, { cameraYaw: 0, state: motoState });
      maxVanSpeed = Math.max(maxVanSpeed, vanState.speed);
      maxVanRoll = Math.max(maxVanRoll, Math.abs(vanState.vanBodyRoll ?? 0));
      if (i > 95) {
        maxVanTurnRate = Math.max(maxVanTurnRate, Math.abs(vanState.turningRate));
        maxMotoTurnRate = Math.max(maxMotoTurnRate, Math.abs(motoState.turningRate));
      }
      if (vanState.justShiftedGear) sawGearShift = true;
    }

    assert.ok(maxVanSpeed > 10, `expected van cruise speed > 10, got ${maxVanSpeed}`);
    assert.ok(sawGearShift, 'expected van diesel gearbox to shift up while accelerating');
    assert.ok(maxVanRoll > 0.04, `expected noticeable corner body roll > 0.04 rad, got ${maxVanRoll}`);
    assert.ok(
      maxVanTurnRate < maxMotoTurnRate,
      `van (${maxVanTurnRate.toFixed(2)} rad/s) should turn heavier/slower than motorbike (${maxMotoTurnRate.toFixed(2)} rad/s)`,
    );
  });

  it('remains completely stable and controllable at 30 fps (dt = 1/30) with zero NaN or oscillation', () => {
    const van60 = createVanLocomotion();
    const van30 = createVanLocomotion();
    const s60 = makeState(0, -2, Math.PI * 0.5);
    const s30 = makeState(0, -2, Math.PI * 0.5);
    van60.enter(s60);
    van30.enter(s30);

    // Simulate 3 full seconds of driving + cornering + braking at both 60 fps and 30 fps
    for (let i = 0; i < 180; i++) {
      const t = i / 60;
      const inp = makeInput({
        moveY: t < 2.2 ? 1 : 0,
        moveX: t > 0.8 && t < 1.8 ? 0.7 : 0,
        sprint: t >= 2.2,
      });
      van60.update(1 / 60, inp, { cameraYaw: 0, state: s60 });
    }
    for (let i = 0; i < 90; i++) {
      const t = i / 30;
      const inp = makeInput({
        moveY: t < 2.2 ? 1 : 0,
        moveX: t > 0.8 && t < 1.8 ? 0.7 : 0,
        sprint: t >= 2.2,
      });
      van30.update(1 / 30, inp, { cameraYaw: 0, state: s30 });
    }

    assert.ok(Number.isFinite(s30.x) && Number.isFinite(s30.y) && Number.isFinite(s30.z));
    assert.ok(Number.isFinite(s30.vanSuspY ?? 0) && Math.abs(s30.vanSuspY ?? 0) <= 0.25);
    assert.ok(Number.isFinite(s30.vanBodyRoll ?? 0) && Math.abs(s30.vanBodyRoll ?? 0) <= 0.35);
    // Speeds and final positions between 30 fps and 60 fps should match tightly thanks to fixed substeps
    assert.ok(
      Math.hypot(s30.x - s60.x, s30.z - s60.z) < 1.5,
      `30fps vs 60fps drift too large: (${s30.x.toFixed(2)}, ${s30.z.toFixed(2)}) vs (${s60.x.toFixed(2)}, ${s60.z.toFixed(2)})`,
    );
  });

  it('auto-rights smoothly after 3.0 seconds upside down so the van is never stuck', () => {
    const van = createVanLocomotion();
    const s = makeState(0, -2, 0);
    van.enter(s);

    // Flip van onto its roof (PI rad)
    van.forceFlip(s, Math.PI);
    assert.ok(Math.abs(s.vanFlipRoll ?? 0) > 3.0);

    // After 2.0 s it should still be waiting to auto-right
    for (let i = 0; i < 120; i++) {
      van.update(1 / 60, makeInput(), { cameraYaw: 0, state: s });
    }
    assert.ok(Math.abs(s.vanFlipRoll ?? 0) > 2.0, 'should wait ~3s before auto-righting');

    // Step another 2.5 s (total 4.5 s > 3.0 s) -> auto-right completes smoothly back near 0 rad
    for (let i = 0; i < 150; i++) {
      van.update(1 / 60, makeInput(), { cameraYaw: 0, state: s });
    }
    assert.ok(
      Math.abs(s.vanFlipRoll ?? 0) < 0.05,
      `expected van to auto-right cleanly to ~0 rad, got ${s.vanFlipRoll}`,
    );
    assert.equal(s.vanAutoRighting, false);
  });
});

describe('roadside incidents (5-20s hands-on rear-door resolution)', () => {
  it('resolves creature_stall, pressure_pull, and float_rollback cleanly within 10s', () => {
    const ctrl = new RoadsideIncidentController();

    // 1. creature_stall -> stalls engine, 4 pats calm it
    ctrl.triggerIncident('creature_stall');
    const driveRes = ctrl.step({
      dt: 1 / 60,
      drivingVan: true,
      vanSpeed: 10,
      parcels: [makeTestParcel(['restless'])],
      latchLocked: true,
      hasVanLatchUpgrade: false,
      interactHeld: false,
      interactPressed: false,
    });
    assert.equal(driveRes.forceInput.stalled, true);

    ctrl.openRearDoors();
    let resolved = false;
    for (let pat = 0; pat < 5; pat++) {
      const r = ctrl.step({
        dt: 0.5,
        drivingVan: false,
        vanSpeed: 0,
        parcels: [makeTestParcel(['restless'])],
        latchLocked: true,
        hasVanLatchUpgrade: false,
        interactHeld: false,
        interactPressed: true,
      });
      if (r.justResolved) {
        resolved = true;
        break;
      }
    }
    assert.ok(resolved, 'creature_stall should resolve in <= 5 pats');

    // 2. pressure_pull -> pulls steering sideways, holding vent resolves in <= 4 s
    ctrl.reset();
    ctrl.triggerIncident('pressure_pull');
    const pullRes = ctrl.step({
      dt: 1 / 60,
      drivingVan: true,
      vanSpeed: 11,
      parcels: [makeTestParcel(['temp_spike'])],
      latchLocked: true,
      hasVanLatchUpgrade: false,
      interactHeld: false,
      interactPressed: false,
    });
    assert.ok(Math.abs(pullRes.forceInput.lateralPull) > 0.5);

    ctrl.openRearDoors();
    resolved = false;
    for (let i = 0; i < 240; i++) {
      const r = ctrl.step({
        dt: 1 / 60,
        drivingVan: false,
        vanSpeed: 0,
        parcels: [makeTestParcel(['temp_spike'])],
        latchLocked: true,
        hasVanLatchUpgrade: false,
        interactHeld: true,
        interactPressed: i === 0,
      });
      if (r.justResolved) {
        resolved = true;
        break;
      }
    }
    assert.ok(resolved, 'pressure_pull should resolve within 4 s of venting');

    // 3. float_rollback -> rolls van backwards, 4 tugs strap it down
    ctrl.reset();
    ctrl.triggerIncident('float_rollback');
    const floatRes = ctrl.step({
      dt: 1 / 60,
      drivingVan: true,
      vanSpeed: 8,
      parcels: [makeTestParcel(['float_leak'])],
      latchLocked: false,
      hasVanLatchUpgrade: false,
      interactHeld: false,
      interactPressed: false,
    });
    assert.ok(floatRes.forceInput.rollbackFactor > 0.5);

    ctrl.openRearDoors();
    resolved = false;
    for (let tug = 0; tug < 5; tug++) {
      const r = ctrl.step({
        dt: 0.4,
        drivingVan: false,
        vanSpeed: 0,
        parcels: [makeTestParcel(['float_leak'])],
        latchLocked: false,
        hasVanLatchUpgrade: false,
        interactHeld: false,
        interactPressed: true,
      });
      if (r.justResolved) {
        resolved = true;
        break;
      }
    }
    assert.ok(resolved, 'float_rollback should resolve in <= 5 tugs');
  });

  it('slows organic incident buildup when the steel rear latch is locked', () => {
    const unlockedCtrl = new RoadsideIncidentController();
    const lockedCtrl = new RoadsideIncidentController();
    const parcels = [makeTestParcel(['restless'])];

    let unlockedSec = 0;
    for (let i = 0; i < 1800; i++) {
      unlockedSec += 0.05;
      const r = unlockedCtrl.step({
        dt: 0.05,
        drivingVan: true,
        vanSpeed: 12,
        parcels,
        latchLocked: false,
        hasVanLatchUpgrade: false,
        interactHeld: false,
        interactPressed: false,
      });
      if (r.justTriggered) break;
    }

    let lockedSec = 0;
    for (let i = 0; i < 1800; i++) {
      lockedSec += 0.05;
      const r = lockedCtrl.step({
        dt: 0.05,
        drivingVan: true,
        vanSpeed: 12,
        parcels,
        latchLocked: true,
        hasVanLatchUpgrade: true,
        interactHeld: false,
        interactPressed: false,
      });
      if (r.justTriggered) break;
    }

    assert.ok(
      lockedSec > unlockedSec + 6,
      `expected locked latch (${lockedSec.toFixed(1)}s) to delay buildup longer than unlocked (${unlockedSec.toFixed(1)}s)`,
    );
  });
});

describe('van 8-slot cargo bay & new zones geometry', () => {
  it('expands carrying capacity to 8 slots (4x2) when tier_3_van is unlocked', () => {
    const bonuses = getUpgradeBonuses([], ['tier_0_foot', 'tier_1_bike', 'tier_2_moto', 'tier_3_van']);
    assert.equal(bonuses.totalSlots, 8);
    assert.equal(getGridColumns(8), 4);
    assert.deepEqual(getGridNeighbors(8)[0], [1, 4]);
    assert.deepEqual(getGridNeighbors(8)[5], [1, 4, 6]);

    const hotOrder = makeTestParcel(['temp_spike'], 'hot').order;
    const coldOrder = makeTestParcel(['fragile'], 'frag').order;
    const slots: Array<PackingSlotItem | null> = [
      { kind: 'order', orderId: 'hot' },
      { kind: 'order', orderId: 'frag' },
      null,
      null,
      null,
      null,
      null,
      null,
    ];
    const analysis = evaluateGridInteractions(slots, { hot: hotOrder, frag: coldOrder });
    assert.equal(analysis.hasHeatConflict, true);
  });

  it('keeps van Depot spawn and all 4 new van destinations grounded and collision-free', () => {
    // Depot van spawn should not collide
    const depotCheck = moveAndSlideHorizontal(
      VEHICLE_SPAWNS.van.x,
      VEHICLE_SPAWNS.van.y,
      VEHICLE_SPAWNS.van.z,
      0,
      0,
      1 / 60,
      1.1,
    );
    assert.equal(depotCheck.hitWall, false, 'van depot spawn must be clear of colliders');

    // Mountain pass climbs smoothly above 7m at Trạm gác Đèo Đông
    const passH = sampleVanZonesTerrainHeight(
      DESTINATIONS.pass_overlook.x,
      DESTINATIONS.pass_overlook.z,
    );
    assert.ok(passH !== null && passH > 6.0, `expected pass_overlook height > 6m, got ${passH}`);

    // All 4 new destinations are reachable with finite ground elevation and clear of solid colliders
    const vanDests = [
      'pass_overlook',
      'unmarked_warehouse',
      'container_yard_9',
      'tunnel_door',
    ] as const;
    for (const id of vanDests) {
      const d = DESTINATIONS[id];
      const gy = sampleGroundHeight(d.x, d.z, 12, 12);
      assert.ok(Number.isFinite(gy) && gy >= 0, `${id} must have valid ground elevation, got ${gy}`);
      const slide = moveAndSlideHorizontal(d.x, gy, d.z, 0, 0, 1 / 60, 0.9);
      assert.equal(slide.hitWall, false, `destination ${id} should be clear of solid colliders`);
    }

    // Verify van camera profile is higher and further back than motorbike
    const vanCam = createVanLocomotion().getCameraProfile();
    const motoCam = createMotoLocomotion().getCameraProfile();
    assert.ok(vanCam.distance > motoCam.distance, 'van camera should sit further back');
    assert.ok(vanCam.height > motoCam.height, 'van camera should sit higher');
    assert.equal(TUNING.vanAutoRightSec, 3.0);
  });
});
