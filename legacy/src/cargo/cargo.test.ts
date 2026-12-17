import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARGO_TAG_REGISTRY,
  CargoSimulator,
  evaluateGridInteractions,
} from './index';
import type { CargoTagId, OrderOffer, PackingSlotItem } from '../game/types';

function makeOrder(
  id: string,
  tags: CargoTagId[],
  handleAction: 'pat' | 'vent' = 'pat',
): OrderOffer {
  return {
    id,
    templateId: id,
    itemName: `Kiện ${id}`,
    customerNote: 'Ghi chú ngắn.',
    destinationId: 'blue_gate',
    destinationName: 'Nhà cửa sắt xanh',
    destinationAddress: 'Hẻm 12',
    basePay: 40000,
    intactBonus: 12000,
    weightKg: 3.0,
    tags,
    minStage: 0,
    handleAction,
  };
}

test('CARGO_TAG_REGISTRY contains all 6 bible cargo tags', () => {
  const expected: CargoTagId[] = [
    'weight_shift',
    'fragile',
    'keep_moving',
    'restless',
    'float_leak',
    'temp_spike',
  ];
  for (const id of expected) {
    assert.ok(CARGO_TAG_REGISTRY[id], `Missing tag in registry: ${id}`);
    assert.equal(CARGO_TAG_REGISTRY[id].id, id);
  }
});

test('weight_shift pulls carrier laterally in turns and tilts the parcel', () => {
  const sim = new CargoSimulator();
  const order = makeOrder('ws', ['weight_shift']);
  const slots: Array<PackingSlotItem | null> = [{ kind: 'order', orderId: order.id }, null, null, null];
  sim.loadForTest([{ order, slotIndex: 0 }], slots);

  let maxLatForce = 0;
  let maxTilt = 0;
  for (let i = 0; i < 60; i++) {
    const eff = sim.update(1 / 60, 5.5, 0, 0, -5.5, 0, 2.2, true, false);
    maxLatForce = Math.max(maxLatForce, Math.abs(eff.forceX));
    maxTilt = Math.max(maxTilt, Math.abs(eff.boxTiltZ));
  }
  assert.ok(maxLatForce > 2.5, `expected strong lateral pull, got ${maxLatForce}`);
  assert.ok(maxTilt > 0.1, `expected visible parcel tilt, got ${maxTilt}`);
});

test('fragile amplifies heavy impacts while sparing soft landings', () => {
  const sim = new CargoSimulator();
  const order = makeOrder('fr', ['fragile']);
  const slots: Array<PackingSlotItem | null> = [{ kind: 'order', orderId: order.id }, null, null, null];
  sim.loadForTest([{ order, slotIndex: 0 }], slots);

  assert.equal(sim.evaluateImpact('fall', 4.0, 0), 0);
  const hardDmg = sim.evaluateImpact('fall', 10.0, 12);
  assert.ok(hardDmg >= 24, `expected fragile to amplify impact damage, got ${hardDmg}`);
});

test('keep_moving stays quiet under 3s standstill then builds instability past 3s', () => {
  const sim = new CargoSimulator();
  const order = makeOrder('km', ['keep_moving']);
  const slots: Array<PackingSlotItem | null> = [{ kind: 'order', orderId: order.id }, null, null, null];
  sim.loadForTest([{ order, slotIndex: 0 }], slots);

  // Stand still for 1.5s -> zero integrity loss
  let earlyLoss = 0;
  for (let i = 0; i < 90; i++) {
    earlyLoss += sim.update(1 / 60, 0, 0, 0, 0, 0, 0, true, false).integrityLoss;
  }
  assert.equal(earlyLoss, 0);

  // Stand still for another 3s (total 4.5s > 3s grace) -> shaking + scarf flash + loss
  let lateLoss = 0;
  let maxShake = 0;
  let maxScarf = 0;
  for (let i = 0; i < 180; i++) {
    const eff = sim.update(1 / 60, 0, 0, 0, 0, 0, 0, true, false);
    lateLoss += eff.integrityLoss;
    maxShake = Math.max(maxShake, eff.boxShake);
    maxScarf = Math.max(maxScarf, eff.scarfInstability);
  }
  assert.ok(lateLoss > 2, `expected integrity loss past 3s, got ${lateLoss}`);
  assert.ok(maxShake > 0.5, `expected box shake, got ${maxShake}`);
  assert.ok(maxScarf > 0.6, `expected scarf instability flash, got ${maxScarf}`);
});

test('restless builds agitation, prompts calming, calms with calming_spray for 10s, and shoves if ignored', () => {
  const sim = new CargoSimulator();
  const order = makeOrder('rs', ['restless'], 'vent');
  const slots: Array<PackingSlotItem | null> = [
    { kind: 'order', orderId: order.id },
    { kind: 'gear', gearId: 'calming_spray' },
    null,
    null,
  ];
  sim.loadForTest([{ order, slotIndex: 0 }], slots);

  // Advance 6 seconds -> needsHandle becomes true with handleAction = 'vent'
  let sawPrompt = false;
  let sawScratch = false;
  for (let i = 0; i < 360; i++) {
    const eff = sim.update(1 / 60, 3.0, 0, 0, -3.0, 0, 0, true, false);
    if (eff.needsHandle && eff.handleAction === 'vent') sawPrompt = true;
    if (eff.soundEvent === 'cargo_scratch') sawScratch = true;
  }
  assert.equal(sawPrompt, true);
  assert.equal(sawScratch, true);

  // Handle cargo -> calms down and calming_spray holds calmTimer ~10s
  const handled = sim.handleCargo();
  assert.equal(handled, true);
  assert.equal(sim.getParcels()[0].agitation, 0);
  assert.ok(sim.getParcels()[0].calmTimer >= 9.9);

  // Now test outburst shove when ignored (without calming spray)
  const simShove = new CargoSimulator();
  simShove.loadForTest([{ order, slotIndex: 0 }], [{ kind: 'order', orderId: order.id }, null, null, null]);
  let shoved = false;
  for (let i = 0; i < 900; i++) {
    const eff = simShove.update(1 / 60, 2.0, 0, 0, -2.0, 0, 0, true, false);
    if (Math.hypot(eff.impulseVx, eff.impulseVz) > 3.0) {
      shoved = true;
      break;
    }
  }
  assert.equal(shoved, true, 'expected ignored restless parcel to shove carrier');
});

test('temp_spike wakes adjacent restless much faster, and heat_sink shields it completely', () => {
  const hot = makeOrder('hot', ['temp_spike']);
  const live = makeOrder('live', ['restless']);

  // Unshielded adjacent (slot 0 and slot 1)
  const simHot = new CargoSimulator();
  simHot.loadForTest(
    [
      { order: hot, slotIndex: 0 },
      { order: live, slotIndex: 1 },
    ],
    [{ kind: 'order', orderId: hot.id }, { kind: 'order', orderId: live.id }, null, null],
  );
  assert.equal(simHot.grid.heatedSlots[1], true);

  // Shielded with heat_sink adjacent to hot in slot 2
  const simShielded = new CargoSimulator();
  simShielded.loadForTest(
    [
      { order: hot, slotIndex: 0 },
      { order: live, slotIndex: 1 },
    ],
    [
      { kind: 'order', orderId: hot.id },
      { kind: 'order', orderId: live.id },
      { kind: 'gear', gearId: 'heat_sink' },
      null,
    ],
  );
  assert.equal(simShielded.grid.heatedSlots[1], false);
  assert.equal(simShielded.grid.hasHeatShieldActive, true);

  for (let i = 0; i < 180; i++) {
    simHot.update(1 / 60, 3, 0, 0, -3, 0, 0, true, false);
    simShielded.update(1 / 60, 3, 0, 0, -3, 0, 0, true, false);
  }
  const hotAgitation = simHot.getParcels()[1].agitation;
  const shieldedAgitation = simShielded.getParcels()[1].agitation;
  assert.ok(
    hotAgitation > shieldedAgitation * 1.8,
    `expected heated restless (${hotAgitation}) to wake far faster than shielded (${shieldedAgitation})`,
  );
});

test('float_leak lifts carrier, tilts when off-center, and is neutralized by anchor_strap', () => {
  const fl = makeOrder('fl', ['float_leak']);
  const slotsOffCenter: Array<PackingSlotItem | null> = [
    null,
    { kind: 'order', orderId: fl.id }, // right column only
    null,
    null,
  ];
  const analysis = evaluateGridInteractions(slotsOffCenter, { [fl.id]: fl });
  assert.equal(analysis.floatTiltSide, 1);
  assert.equal(analysis.hasFloatTiltWarning, true);

  const sim = new CargoSimulator();
  sim.loadForTest([{ order: fl, slotIndex: 1 }], slotsOffCenter);
  const eff = sim.update(1 / 60, 4.0, 0, 0, -4.0, 0, 0, false, true);
  assert.ok(eff.gravityScale < 0.7, `expected reduced gravity, got ${eff.gravityScale}`);
  assert.ok(eff.gripMultiplier < 0.6, `expected reduced grip, got ${eff.gripMultiplier}`);
  assert.ok(eff.tiltBias > 0.2, `expected lateral tilt bias, got ${eff.tiltBias}`);

  // With anchor_strap in slot 0 -> lift & tilt suppressed
  const simAnchored = new CargoSimulator();
  simAnchored.loadForTest(
    [{ order: fl, slotIndex: 1 }],
    [{ kind: 'gear', gearId: 'anchor_strap' }, { kind: 'order', orderId: fl.id }, null, null],
  );
  const anchoredEff = simAnchored.update(1 / 60, 4.0, 0, 0, -4.0, 0, 0, false, true);
  assert.equal(anchoredEff.gravityScale, 1);
  assert.equal(anchoredEff.gripMultiplier, 1);
  assert.equal(anchoredEff.tiltBias, 0);
});
