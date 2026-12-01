import { TUNING } from '../config/tuning';
import { VI } from '../content/vi';
import type {
  ActiveParcel,
  CargoHandleAction,
  CargoTagId,
  DeliveryResult,
  DestinationId,
  OrderOffer,
  OrderResultLine,
} from './types';

/**
 * Wraps an angle difference strictly into [-PI, PI] so character rotation
 * always takes the shortest arc and never spins the long way round.
 */
export function wrapAnglePi(angle: number): number {
  let a = (angle + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

/**
 * Frame-rate independent exponential damping for angles along the shortest arc.
 */
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const diff = wrapAnglePi(target - current);
  const t = 1 - Math.exp(-lambda * dt);
  return wrapAnglePi(current + diff * t);
}

/**
 * Frame-rate independent exponential scalar damping.
 */
export function dampScalar(current: number, target: number, lambda: number, dt: number): number {
  const t = 1 - Math.exp(-lambda * dt);
  return current + (target - current) * t;
}

/**
 * Maps completed order count to progression stage:
 * - Stage 0 (0–1 completed): mostly everyday parcels (fragile, keep_moving, weight_shift)
 * - Stage 1 (2–4 completed): strange parcels appear (restless, temp_spike, float_leak)
 * - Stage 2 (5+ completed): surreal calm parcels & trickier tag combinations
 */
export function getReputationStage(completedCount: number): number {
  if (completedCount >= 4) return 2;
  if (completedCount >= 1) return 1;
  return 0;
}

/**
 * Generates stage-appropriate distinct order offers for the Diliveri phone app.
 * Offers 4 orders (so players can accept 1–4 orders into their 4-slot backpack)
 * while prioritizing distinct destinations and excluding the most recently completed template.
 */
export function generateOrderOffers(
  completedCount: number,
  excludeTemplateId?: string,
  count: number = 4,
): OrderOffer[] {
  const stage = getReputationStage(completedCount);
  const allTemplates = VI.orderTemplates;

  const stageEligible = allTemplates.filter(
    (t) => t.minStage <= stage && t.id !== excludeTemplateId,
  );
  const pool =
    stageEligible.length >= count
      ? stageEligible
      : allTemplates.filter((t) => t.id !== excludeTemplateId);

  const picked: OrderOffer[] = [];
  const usedDestinations = new Set<string>();
  const usedTemplates = new Set<string>();

  const pushTemplate = (tpl: (typeof allTemplates)[number]) => {
    usedDestinations.add(tpl.destinationId);
    usedTemplates.add(tpl.id);
    const dest = VI.destinations[tpl.destinationId as DestinationId];
    picked.push({
      id: `${tpl.id}_${completedCount}_${picked.length}`,
      templateId: tpl.id,
      itemName: tpl.itemName,
      customerNote: tpl.customerNote,
      destinationId: tpl.destinationId as DestinationId,
      destinationName: dest.name,
      destinationAddress: dest.address,
      basePay: tpl.basePay,
      intactBonus: tpl.intactBonus,
      weightKg: tpl.weightKg,
      tags: [...tpl.tags] as CargoTagId[],
      minStage: tpl.minStage,
      handleAction: tpl.handleAction as CargoHandleAction,
    });
  };

  // When stage >= 1, guarantee at least 2 strange/surreal orders from the unlocked stage tier
  if (stage >= 1) {
    const unlockedPool = pool.filter((t) => t.minStage === stage);
    const strangePool = pool.filter((t) => t.minStage >= 1);
    const featured = unlockedPool.length > 0 ? unlockedPool : strangePool;
    const featStart = completedCount % Math.max(1, featured.length);
    const targetFeatured = Math.min(2, count, featured.length);

    for (let offset = 0; offset < featured.length && picked.length < targetFeatured; offset++) {
      const tpl = featured[(featStart + offset) % featured.length];
      if (usedDestinations.has(tpl.destinationId) || usedTemplates.has(tpl.id)) continue;
      pushTemplate(tpl);
    }
  }

  const startIdx = (completedCount * 2) % Math.max(1, pool.length);

  // Pass 1: fill remaining offers with distinct destinations
  for (let offset = 0; offset < pool.length && picked.length < count; offset++) {
    const tpl = pool[(startIdx + offset) % pool.length];
    if (usedDestinations.has(tpl.destinationId) || usedTemplates.has(tpl.id)) continue;
    pushTemplate(tpl);
  }

  // Pass 2: fill any remaining slots if destinations collided
  for (let offset = 0; offset < pool.length && picked.length < count; offset++) {
    const tpl = pool[(startIdx + offset) % pool.length];
    if (usedTemplates.has(tpl.id)) continue;
    pushTemplate(tpl);
  }

  return picked;
}

/**
 * Computes base integrity damage from either a hard landing or slamming into a wall.
 */
export function computeImpactDamage(
  kind: 'fall' | 'wall',
  impactSpeed: number,
  config = TUNING,
): number {
  const threshold = kind === 'fall' ? config.hardFallSpeed : config.wallSlamSpeed;
  if (impactSpeed <= threshold) return 0;

  const scale = kind === 'fall' ? config.fallDamageScale : config.wallDamageScale;
  const raw = (impactSpeed - threshold) * scale;
  return Math.min(35, Math.max(6, Math.round(raw)));
}

/**
 * Calculates final payout and intact bonus for a single completed delivery.
 */
export function calculateDeliveryResult(
  order: OrderOffer,
  integrity: number,
  intactThreshold: number = TUNING.intactThreshold,
): DeliveryResult {
  const clampedIntegrity = Math.max(0, Math.min(100, Math.round(integrity)));
  const wasIntact = clampedIntegrity >= intactThreshold;
  const integrityMultiplier = clampedIntegrity >= 40 ? 1 : 0.7;
  const basePay = Math.round((order.basePay * integrityMultiplier) / 1000) * 1000;
  const intactBonus = wasIntact ? order.intactBonus : 0;

  const line: OrderResultLine = {
    order,
    basePay,
    intactBonus,
    integrity: clampedIntegrity,
    wasIntact,
  };

  return {
    order,
    items: [line],
    basePay,
    intactBonus,
    comboBonus: 0,
    totalPay: basePay + intactBonus,
    integrity: clampedIntegrity,
    wasIntact,
  };
}

/**
 * Calculates combined payout for a single or multi-order run (1–4 orders),
 * including Tiền công, Thưởng giữ nguyên, Thưởng ghép đơn, and average Độ nguyên vẹn.
 */
export function calculateRunResult(
  parcels: ReadonlyArray<Pick<ActiveParcel, 'order' | 'deliveredIntegrity'>>,
  intactThreshold: number = TUNING.intactThreshold,
  comboBonusPerExtra: number = TUNING.comboBonusPerExtraOrder,
): DeliveryResult {
  const items: OrderResultLine[] = [];
  let totalBasePay = 0;
  let totalIntactBonus = 0;
  let integritySum = 0;

  for (const p of parcels) {
    const clampedIntegrity = Math.max(0, Math.min(100, Math.round(p.deliveredIntegrity)));
    const wasIntact = clampedIntegrity >= intactThreshold;
    const mult = clampedIntegrity >= 40 ? 1 : 0.7;
    const basePay = Math.round((p.order.basePay * mult) / 1000) * 1000;
    const intactBonus = wasIntact ? p.order.intactBonus : 0;

    items.push({
      order: p.order,
      basePay,
      intactBonus,
      integrity: clampedIntegrity,
      wasIntact,
    });
    totalBasePay += basePay;
    totalIntactBonus += intactBonus;
    integritySum += clampedIntegrity;
  }

  const count = Math.max(1, items.length);
  const avgIntegrity = Math.round(integritySum / count);
  const comboBonus = items.length >= 2 ? (items.length - 1) * comboBonusPerExtra : 0;
  const allIntact = items.every((i) => i.wasIntact);

  return {
    order: items[0].order,
    items,
    basePay: totalBasePay,
    intactBonus: totalIntactBonus,
    comboBonus,
    totalPay: totalBasePay + totalIntactBonus + comboBonus,
    integrity: avgIntegrity,
    wasIntact: allIntact,
  };
}
