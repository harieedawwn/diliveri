import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateGridInteractions, getGridColumns } from '../cargo/gear';
import {
  SMALL_UPGRADES,
  TIER_PROGRESSION,
  WORLD_ZONES,
  getTierSpec,
  getUpgradeSpec,
} from '../config/progression';
import { VI } from '../content/vi';
import { createBikeLocomotion } from '../locomotion/bike';
import { FootLocomotion } from '../locomotion/foot';
import type { LocomotionState } from '../locomotion/types';
import { sampleDistrictTerrainHeight } from '../world/districtData';
import {
  calculateRunResult,
  canBuyTier,
  canBuyUpgrade,
  generateOrderOffers,
  getUpgradeBonuses,
} from './rules';
import { migrateSaveData } from './save';
import type { LocomotionId, OrderOffer, PackingSlotItem, PlayerInputFrame, UpgradeId } from './types';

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

function makeLocState(overrides: Partial<LocomotionState> = {}): LocomotionState {
  return {
    x: 42,
    y: 0.025,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.PI * 0.5,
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

test('fresh save progression reaches foot -> bicycle -> motorbike within ~15 minutes in strict bible order', () => {
  let money = 0;
  let reputation = 0;
  let completedOrders = 0;
  let elapsedMin = 0;
  const unlockedTiers: LocomotionId[] = ['tier_0_foot'];
  const purchasedUpgrades: UpgradeId[] = [];
  const completedSpecialOrders: string[] = [];

  // Strict bible order check: cannot buy tier_2_moto before tier_1_bike even with infinite money & rep
  const skipCheck = canBuyTier('tier_2_moto', {
    money: 99_999_999,
    reputation: 999,
    unlockedTiers,
  });
  assert.equal(skipCheck.ok, false);
  assert.equal(skipCheck.reason, 'requires_tier');
  assert.equal(skipCheck.missingTier, 'tier_1_bike');

  // Cannot buy bike_grip before owning tier_1_bike
  const lockedUpgrade = canBuyUpgrade('bike_grip', {
    money: 99_999_999,
    reputation: 999,
    unlockedTiers,
    purchasedUpgrades,
  });
  assert.equal(lockedUpgrade.ok, false);
  assert.equal(lockedUpgrade.reason, 'requires_tier');

  const runDelivery = (offersToRun: OrderOffer[], durationMin: number, onTime = true) => {
    const result = calculateRunResult(
      offersToRun.map((o) => ({
        order: o,
        deliveredIntegrity: 96,
        deliveredElapsedSec: o.timeLimitSec ? (onTime ? o.timeLimitSec - 8 : o.timeLimitSec + 10) : 30,
      })),
    );
    money += result.totalPay;
    reputation += result.reputationGain;
    completedOrders += offersToRun.length;
    elapsedMin += durationMin;
    for (const o of offersToRun) {
      if (o.specialId && !completedSpecialOrders.includes(o.specialId)) {
        completedSpecialOrders.push(o.specialId);
      }
    }
    return result;
  };

  // --- Minutes 0..3.5: On-foot runs in Khu phố cũ (only neighbourhood destinations offered) ---
  const initialOffers = generateOrderOffers({
    reputation,
    completedOrders,
    unlockedTiers,
    completedSpecialOrders,
  });
  const oldZoneDests = new Set(WORLD_ZONES[0].destinations);
  assert.ok(
    initialOffers.every((o) => oldZoneDests.has(o.destinationId)),
    'fresh save must only offer Khu phố cũ destinations while on foot',
  );

  // Run 1 (1.5 min, 2-order combo on foot)
  runDelivery(initialOffers.slice(0, 2), 1.5);
  // Run 2 (1.5 min, 2-order combo on foot)
  const offers2 = generateOrderOffers({
    reputation,
    completedOrders,
    unlockedTiers,
    completedSpecialOrders,
  });
  runDelivery(offers2.slice(0, 2), 1.5);

  // By ~3 min, player can afford foot_grip (95k) or foot_slots (120k)
  assert.ok(elapsedMin <= 3.5);
  assert.equal(
    canBuyUpgrade('foot_slots', { money, reputation, unlockedTiers, purchasedUpgrades }).ok,
    true,
    `expected foot_slots purchasable by 3 min (money=${money}, rep=${reputation})`,
  );
  money -= getUpgradeSpec('foot_slots')!.price;
  purchasedUpgrades.push('foot_slots');
  assert.equal(getUpgradeBonuses(purchasedUpgrades).totalSlots, 5);

  // --- Minutes 3.5..6.5: Uy tín >= 45 triggers Special Order #1 ("Kiện gỗ mã 04") -> Buy Bicycle ---
  assert.ok(reputation >= 45, `expected Uy tín >= 45 after 4 clean foot orders, got ${reputation}`);
  const offers3 = generateOrderOffers({
    reputation,
    completedOrders,
    unlockedTiers,
    completedSpecialOrders,
  });
  const special1 = offers3.find((o) => o.specialId === 'special_crate_04');
  assert.ok(special1, 'Special Order #1 (Kiện gỗ mã 04) must appear once Uy tín >= 45');
  assert.equal(special1.itemName, VI.specialOrders.special_crate_04.itemName);
  assert.equal(special1.customerNote, VI.specialOrders.special_crate_04.customerNote);

  runDelivery([special1, offers3[1]], 2.0);
  const bikeUnlockMin = elapsedMin;
  assert.ok(bikeUnlockMin <= 6.5, `expected bicycle reachable by ~6 min, took ${bikeUnlockMin} min`);
  assert.equal(
    canBuyTier('tier_1_bike', { money, reputation, unlockedTiers }).ok,
    true,
    `expected tier_1_bike affordable (money=${money}, rep=${reputation})`,
  );
  money -= getTierSpec('tier_1_bike').price;
  unlockedTiers.push('tier_1_bike');

  // --- Minutes 6.5..10.5: Bike opens Quận Ven Sông timed runs -> Buy bike_grip ---
  const bikeOffers1 = generateOrderOffers({
    reputation,
    completedOrders,
    unlockedTiers,
    completedSpecialOrders,
  });
  assert.ok(
    bikeOffers1.some((o) => typeof o.timeLimitSec === 'number'),
    'unlocking bicycle should unlock timed Quận Ven Sông orders',
  );
  assert.ok(
    !bikeOffers1.some((o) => o.specialId === 'special_crate_04'),
    'completed special order #1 must not repeat',
  );
  runDelivery(bikeOffers1.slice(0, 3), 2.5);

  assert.equal(
    canBuyUpgrade('bike_grip', { money, reputation, unlockedTiers, purchasedUpgrades }).ok,
    true,
    `expected bike_grip affordable around ~8 min (money=${money}, rep=${reputation})`,
  );
  money -= getUpgradeSpec('bike_grip')!.price;
  purchasedUpgrades.push('bike_grip');

  // --- Minutes 10.5..15: Hit Uy tín 150 -> Special Order #2 ("Bình giữ lạnh công nghiệp") -> Buy Motorbike ---
  assert.ok(reputation >= 150, `expected Uy tín >= 150 after bike combo run, got ${reputation}`);
  const bikeOffers2 = generateOrderOffers({
    reputation,
    completedOrders,
    unlockedTiers,
    completedSpecialOrders,
  });
  const special2 = bikeOffers2.find((o) => o.specialId === 'special_industrial_cooler');
  assert.ok(special2, 'Special Order #2 (Bình giữ lạnh công nghiệp) must appear once Uy tín >= 150 & bike owned');
  assert.equal(special2.itemName, VI.specialOrders.special_industrial_cooler.itemName);
  assert.equal(special2.customerNote, VI.specialOrders.special_industrial_cooler.customerNote);

  runDelivery([special2, bikeOffers2[1], bikeOffers2[2]], 3.0);

  // One more quick 2-stop bike run if slightly short of 620k
  if (money < getTierSpec('tier_2_moto').price) {
    const bikeOffers3 = generateOrderOffers({
      reputation,
      completedOrders,
      unlockedTiers,
      completedSpecialOrders,
    });
    runDelivery(bikeOffers3.slice(0, 2), 2.0);
  }

  assert.ok(
    elapsedMin <= 15.0,
    `expected fresh save -> foot -> bicycle -> motorbike within 15 min, took ${elapsedMin.toFixed(1)} min`,
  );
  assert.equal(
    canBuyTier('tier_2_moto', { money, reputation, unlockedTiers }).ok,
    true,
    `expected tier_2_moto affordable by 15 min (money=${money}, rep=${reputation})`,
  );

  // Later tiers slow down substantially after motorbike
  assert.ok(
    getTierSpec('tier_3_van').price >= getTierSpec('tier_2_moto').price * 2.5,
    'tier_3_van price should scale up meaningfully after the first 15 minutes',
  );
  assert.equal(TIER_PROGRESSION.length, 7);
  assert.ok(SMALL_UPGRADES.length >= 6);
});

test('save migration converts V1 saves to V2 without crashing and recovers from corrupt input', () => {
  const legacyV1 = {
    version: 1,
    money: 145000,
    completedOrders: 3,
    muted: false,
    gender: 'male',
    quality: 'high',
  };

  const migrated = migrateSaveData(legacyV1);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.money, 145000);
  assert.equal(migrated.completedOrders, 3);
  assert.equal(migrated.reputation, 54);
  assert.deepEqual(migrated.unlockedTiers, ['tier_0_foot']);
  assert.deepEqual(migrated.purchasedUpgrades, []);
  assert.equal(migrated.muted, false);
  assert.equal(migrated.gender, 'male');
  assert.equal(migrated.quality, 'high');

  // Corrupt / null / invalid tier IDs never throw
  const corrupt = migrateSaveData({
    version: 2,
    money: -500,
    reputation: Number.NaN,
    unlockedTiers: ['bogus_tier', 'tier_1_bike'],
    purchasedUpgrades: ['invalid_id', 'foot_slots'],
    gender: 'alien',
    quality: 'ultra',
  });
  assert.equal(corrupt.version, 2);
  assert.equal(corrupt.money, 0);
  assert.equal(corrupt.reputation, 0);
  assert.deepEqual(corrupt.unlockedTiers, ['tier_0_foot', 'tier_1_bike']);
  assert.deepEqual(corrupt.purchasedUpgrades, ['foot_slots']);
  assert.equal(corrupt.gender, 'female');
  assert.equal(corrupt.quality, 'auto');

  const fromNull = migrateSaveData(null);
  assert.equal(fromNull.version, 2);
  assert.equal(fromNull.money, 0);
  assert.deepEqual(fromNull.unlockedTiers, ['tier_0_foot']);
});

test('dynamic 5-slot and 6-slot packing grids evaluate adjacency, heat shields, and float tilt accurately', () => {
  assert.equal(getGridColumns(4), 2);
  assert.equal(getGridColumns(5), 3);
  assert.equal(getGridColumns(6), 3);

  const heatOrder: OrderOffer = {
    id: 'hot',
    templateId: 'hot',
    itemName: 'Hot',
    customerNote: '',
    destinationId: 'corner_pottery',
    destinationName: '',
    destinationAddress: '',
    basePay: 50000,
    intactBonus: 10000,
    weightKg: 3,
    tags: ['temp_spike'],
    minStage: 1,
    handleAction: 'vent',
  };
  const liveOrder: OrderOffer = {
    ...heatOrder,
    id: 'live',
    templateId: 'live',
    tags: ['restless'],
  };
  const floatOrder: OrderOffer = {
    ...heatOrder,
    id: 'float',
    templateId: 'float',
    tags: ['float_leak'],
  };
  const ordersById = { hot: heatOrder, live: liveOrder, float: floatOrder };

  // 3-column 6-slot grid:
  //   row0 = [heat_sink (0), hot (1), float (2)]
  //   row1 = [null (3), live (4), null (5)]
  // hot (1) is orthogonally adjacent to live (4) and float (2), AND adjacent to heat_sink (0),
  // so heat_sink shields hot -> hasHeatConflict=false & hasHeatShieldActive=true!
  // Meanwhile float (2, right column) has zero normal counterweight in left column (0 is gear, 3 is null),
  // so floatTiltSide > 0 and hasFloatTiltWarning = true!
  const slots6: Array<PackingSlotItem | null> = [
    { kind: 'gear', gearId: 'heat_sink' },
    { kind: 'order', orderId: 'hot' },
    { kind: 'order', orderId: 'float' },
    null,
    { kind: 'order', orderId: 'live' },
    null,
  ];
  const analysis6 = evaluateGridInteractions(slots6, ordersById);
  assert.equal(analysis6.heatedSlots.length, 6);
  assert.equal(analysis6.hasHeatConflict, false);
  assert.equal(analysis6.hasHeatShieldActive, true);
  assert.equal(analysis6.hasFloatTiltWarning, true);
  assert.ok(analysis6.floatTiltSide > 0, 'right-column float_leak should bias tilt positive');

  // Adjacent hot (0) and live (1) without heat_sink triggers heat conflict on 5-slot grid
  const slots5: Array<PackingSlotItem | null> = [
    { kind: 'order', orderId: 'hot' },
    { kind: 'order', orderId: 'live' },
    null,
    null,
    null,
  ];
  const analysis5 = evaluateGridInteractions(slots5, ordersById);
  assert.equal(analysis5.heatedSlots.length, 5);
  assert.equal(analysis5.hasHeatConflict, true);
  assert.equal(analysis5.heatedSlots[1], true);
});

test('East Canal physically blocks foot crossing (no invisible wall) while allowing West stair recovery and bike ramp jump', () => {
  const dt = 1 / 60;
  const camYaw = -Math.PI * 0.5; // camera behind player facing East (+X)

  // 1. On foot: sprint straight East off the West wooden ramp lip and jump at maximum speed
  const foot = new FootLocomotion();
  const footState = makeLocState({ x: 44.0, y: 0.025, z: 0, yaw: Math.PI * 0.5 });
  foot.enter(footState);

  let jumped = false;
  for (let i = 0; i < 160; i++) {
    const shouldJump = !jumped && footState.x >= 47.9;
    if (shouldJump) jumped = true;
    foot.update(
      dt,
      makeInput({ moveY: 1, sprint: true, jumpPressed: shouldJump, jumpHeld: shouldJump }),
      { cameraYaw: camYaw, state: footState },
    );
  }
  assert.equal(jumped, true, 'expected foot runner to jump at West canal lip');
  assert.ok(
    footState.x < 54.6,
    `foot runner must be physically blocked by the 6.2m East Canal & sheer retaining wall, got x=${footState.x.toFixed(2)}`,
  );

  // 2. Zero softlock: from the canal bed, West side service stairs at z=7.0 climb smoothly back to ground level
  const bedH = sampleDistrictTerrainHeight(51.5, 0);
  const stairMidH = sampleDistrictTerrainHeight(49.8, 7.0);
  const westGroundH = sampleDistrictTerrainHeight(47.8, 7.0);
  assert.ok(bedH < -1.4, `expected deep canal bed, got y=${bedH}`);
  assert.ok(stairMidH > bedH + 0.5 && stairMidH < westGroundH, 'West service stairs should bridge canal bed back to street');

  // 3. On bicycle: accelerate from West approach across ramp -> launches cleanly over 6.2m canal onto Quận Ven Sông!
  const bike = createBikeLocomotion();
  const bikeState = makeLocState({ x: 32.0, y: 0.025, z: 0, yaw: Math.PI * 0.5, vx: 6, speed: 6 });
  bike.enter(bikeState);
  let launchedInAir = false;
  for (let i = 0; i < 200; i++) {
    bike.update(dt, makeInput({ moveY: 1 }), { cameraYaw: camYaw, state: bikeState });
    if (bikeState.x > 48.2 && bikeState.x < 54.8 && !bikeState.grounded && bikeState.vy > 2.5) {
      launchedInAir = true;
    }
  }
  assert.equal(launchedInAir, true, 'expected bicycle to launch airborne over the East Canal ramp');
  assert.ok(
    bikeState.x > 56.0,
    `expected bicycle to clear the East Canal and reach Quận Ven Sông, got x=${bikeState.x.toFixed(2)}`,
  );
});
