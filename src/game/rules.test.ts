import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDeliveryResult,
  computeImpactDamage,
  dampAngle,
  generateOrderOffers,
  wrapAnglePi,
} from './rules';

test('wrapAnglePi normalizes arbitrary angles to [-PI, PI]', () => {
  assert.ok(Math.abs(wrapAnglePi(Math.PI * 3) - Math.PI) < 1e-6 || Math.abs(wrapAnglePi(Math.PI * 3) + Math.PI) < 1e-6);
  assert.ok(Math.abs(wrapAnglePi(-Math.PI * 1.5) - Math.PI * 0.5) < 1e-6);
  assert.ok(Math.abs(wrapAnglePi(0.5) - 0.5) < 1e-6);
});

test('dampAngle always rotates along the shortest arc across +/-PI seam', () => {
  const current = Math.PI - 0.1;
  const target = -Math.PI + 0.1;
  const next = dampAngle(current, target, 10, 0.05);
  // Shortest arc moves from +3.04 across +PI toward -3.04 (so |next| should stay near PI, never pass near 0)
  assert.ok(Math.abs(next) > 2.9, `expected angle near +/-PI, got ${next}`);
});

test('generateOrderOffers returns 3 distinct orders and excludes recent template', () => {
  const offers = generateOrderOffers(0);
  assert.equal(offers.length, 3);
  const ids = new Set(offers.map((o) => o.templateId));
  assert.equal(ids.size, 3);

  const nextOffers = generateOrderOffers(1, offers[0].templateId);
  assert.equal(nextOffers.length, 3);
  assert.ok(nextOffers.every((o) => o.templateId !== offers[0].templateId));
});

test('computeImpactDamage ignores light bumps and scales hard impacts', () => {
  assert.equal(computeImpactDamage('fall', 4.0), 0);
  assert.equal(computeImpactDamage('wall', 3.0), 0);
  assert.ok(computeImpactDamage('fall', 9.5) >= 6);
  assert.ok(computeImpactDamage('wall', 7.2) >= 6);
});

test('calculateDeliveryResult awards intact bonus only above integrity threshold', () => {
  const offer = generateOrderOffers(0)[0];
  const intact = calculateDeliveryResult(offer, 95);
  assert.equal(intact.wasIntact, true);
  assert.equal(intact.intactBonus, offer.intactBonus);
  assert.equal(intact.totalPay, intact.basePay + offer.intactBonus);

  const damaged = calculateDeliveryResult(offer, 72);
  assert.equal(damaged.wasIntact, false);
  assert.equal(damaged.intactBonus, 0);
  assert.equal(damaged.totalPay, damaged.basePay);
});

test('three consecutive deliveries accumulate earnings cleanly across distinct offers', () => {
  let money = 0;
  let completed = 0;
  let lastTemplateId: string | undefined;

  for (let trip = 0; trip < 3; trip++) {
    const offers = generateOrderOffers(completed, lastTemplateId);
    assert.equal(offers.length, 3);
    const chosen = offers[0];
    if (lastTemplateId) {
      assert.notEqual(chosen.templateId, lastTemplateId);
    }
    const result = calculateDeliveryResult(chosen, trip === 1 ? 82 : 100);
    money += result.totalPay;
    completed += 1;
    lastTemplateId = chosen.templateId;
  }

  assert.equal(completed, 3);
  assert.ok(money >= 80000, `expected accumulated pay >= 80000, got ${money}`);
});
