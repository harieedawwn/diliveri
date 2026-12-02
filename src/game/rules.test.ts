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

  const stage1 = generateOrderOffers(45, stage0[0].templateId);
  assert.equal(stage1.length, 4);
  assert.ok(stage1.every((o) => o.templateId !== stage0[0].templateId));
  assert.ok(
    stage1.some((o) => o.minStage >= 1),
    'stage 1 (Uy tín >= 45) should introduce strange cargo orders',
  );

  const stage2 = generateOrderOffers(150);
  assert.ok(
    stage2.some((o) => o.minStage === 2),
    'stage 2 (Uy tín >= 150) should surface surreal-calm orders',
  );
});

test('computeImpactDamage ignores light bumps and scales hard impacts', () => {
  assert.equal(computeImpactDamage('fall', 4.0), 0);
  assert.equal(computeImpactDamage('wall', 3.0), 0);
  assert.ok(computeImpactDamage('fall', 9.5) >= 6);
  assert.ok(computeImpactDamage('wall', 7.2) >= 6);
});

test('calculateDeliveryResult awards intact bonus only above integrity threshold and computes Uy tín', () => {
  const offer = generateOrderOffers(0)[0];
  const intact = calculateDeliveryResult(offer, 95);
  assert.equal(intact.wasIntact, true);
  assert.equal(intact.intactBonus, offer.intactBonus);
  assert.equal(intact.totalPay, intact.basePay + offer.intactBonus);
  assert.ok(intact.reputationGain >= 14, `expected clean+intact Uy tín >= 14, got ${intact.reputationGain}`);

  const damaged = calculateDeliveryResult(offer, 52);
  assert.equal(damaged.wasIntact, false);
  assert.equal(damaged.intactBonus, 0);
  assert.equal(damaged.totalPay, damaged.basePay);
  assert.ok(
    damaged.reputationGain < intact.reputationGain,
    'damaged delivery should award strictly less Uy tín than intact delivery',
  );
});

test('calculateRunResult computes Tiền công, Thưởng giữ nguyên, Thưởng đúng giờ, Thưởng ghép đơn, Uy tín, and average Độ nguyên vẹn', () => {
  const offers = generateOrderOffers({
    reputation: 45,
    completedOrders: 3,
    unlockedTiers: ['tier_0_foot', 'tier_1_bike'],
    completedSpecialOrders: ['special_crate_04'],
  });
  const timedOffer = offers.find((o) => typeof o.timeLimitSec === 'number');
  assert.ok(timedOffer, 'expected at least one timed Quận Ven Sông order in offers');

  const otherOffers = offers.filter((o) => o.id !== timedOffer.id);
  const runResult = calculateRunResult([
    { order: timedOffer, deliveredIntegrity: 100, deliveredElapsedSec: timedOffer.timeLimitSec! - 10 },
    { order: otherOffers[0], deliveredIntegrity: 80, deliveredElapsedSec: 999 },
    { order: otherOffers[1], deliveredIntegrity: 96, deliveredElapsedSec: 999 },
  ]);

  assert.equal(runResult.items.length, 3);
  assert.equal(runResult.comboBonus, 24000); // 2 extra orders * 12,000đ
  assert.equal(runResult.timeBonus, timedOffer.timeBonus);
  assert.equal(runResult.items[0].wasOnTime, true);
  assert.equal(runResult.integrity, Math.round((100 + 80 + 96) / 3));
  assert.equal(
    runResult.totalPay,
    runResult.basePay + runResult.intactBonus + runResult.timeBonus + runResult.comboBonus,
  );
  assert.ok(runResult.reputationGain >= 40, `expected combo + on-time Uy tín >= 40, got ${runResult.reputationGain}`);

  // Late delivery of timed order receives 0 timeBonus
  const late = calculateDeliveryResult(timedOffer, 100, 90, timedOffer.timeLimitSec! + 15);
  assert.equal(late.timeBonus, 0);
  assert.equal(late.items[0].wasOnTime, false);
});
