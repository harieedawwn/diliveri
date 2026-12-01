import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDeliveryResult,
  calculateRunResult,
  computeImpactDamage,
  dampAngle,
  generateOrderOffers,
  getReputationStage,
  wrapAnglePi,
} from './rules';

test('wrapAnglePi normalizes arbitrary angles to [-PI, PI]', () => {
  assert.ok(
    Math.abs(wrapAnglePi(Math.PI * 3) - Math.PI) < 1e-6 ||
      Math.abs(wrapAnglePi(Math.PI * 3) + Math.PI) < 1e-6,
  );
  assert.ok(Math.abs(wrapAnglePi(-Math.PI * 1.5) - Math.PI * 0.5) < 1e-6);
  assert.ok(Math.abs(wrapAnglePi(0.5) - 0.5) < 1e-6);
});

test('dampAngle always rotates along the shortest arc across +/-PI seam', () => {
  const current = Math.PI - 0.1;
  const target = -Math.PI + 0.1;
  const next = dampAngle(current, target, 10, 0.05);
  assert.ok(Math.abs(next) > 2.9, `expected angle near +/-PI, got ${next}`);
});

test('generateOrderOffers stages normal orders early and introduces strange tags later', () => {
  const stage0 = generateOrderOffers(0);
  assert.equal(stage0.length, 4);
  assert.equal(getReputationStage(0), 0);
  assert.ok(
    stage0.every((o) => o.minStage === 0),
    'early shift should offer everyday Stage 0 orders',
  );

  const stage1 = generateOrderOffers(2, stage0[0].templateId);
  assert.equal(stage1.length, 4);
  assert.ok(stage1.every((o) => o.templateId !== stage0[0].templateId));
  assert.ok(
    stage1.some((o) => o.minStage >= 1),
    'stage 1 should introduce strange cargo orders',
  );

  const stage2 = generateOrderOffers(5);
  assert.ok(
    stage2.some((o) => o.minStage === 2),
    'stage 2 should surface surreal-calm orders',
  );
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

test('calculateRunResult computes Tiền công, Thưởng giữ nguyên, Thưởng ghép đơn, and average Độ nguyên vẹn for multi-order runs', () => {
  const offers = generateOrderOffers(2);
  const runResult = calculateRunResult([
    { order: offers[0], deliveredIntegrity: 100 },
    { order: offers[1], deliveredIntegrity: 80 },
    { order: offers[2], deliveredIntegrity: 96 },
  ]);

  assert.equal(runResult.items.length, 3);
  assert.equal(runResult.comboBonus, 24000); // 2 extra orders * 12,000đ
  assert.equal(runResult.integrity, Math.round((100 + 80 + 96) / 3));
  assert.equal(runResult.intactBonus, offers[0].intactBonus + offers[2].intactBonus);
  assert.equal(
    runResult.totalPay,
    runResult.basePay + runResult.intactBonus + runResult.comboBonus,
  );
});
