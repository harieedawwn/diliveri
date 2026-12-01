import { TUNING } from '../config/tuning';
import { VI } from '../content/vi';
import type { DeliveryResult, DestinationId, OrderOffer } from './types';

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
 * Generates 3 distinct order offers for the Diliveri phone app.
 * Always prioritizes showing the iconic bible orders first on early shifts,
 * while avoiding repeating the most recently completed order.
 */
export function generateOrderOffers(
  completedCount: number,
  excludeTemplateId?: string,
): OrderOffer[] {
  const templates = VI.orderTemplates;
  const eligible = templates.filter((t) => t.id !== excludeTemplateId);

  // Deterministic rotation seeded by completedCount so orders feel varied across trips
  const startIdx = (completedCount * 2) % eligible.length;
  const picked: OrderOffer[] = [];

  for (let i = 0; i < 3 && i < eligible.length; i++) {
    const tpl = eligible[(startIdx + i) % eligible.length];
    const dest = VI.destinations[tpl.destinationId as DestinationId];
    picked.push({
      id: `${tpl.id}_${completedCount}_${i}`,
      templateId: tpl.id,
      itemName: tpl.itemName,
      customerNote: tpl.customerNote,
      destinationId: tpl.destinationId as DestinationId,
      destinationName: dest.name,
      destinationAddress: dest.address,
      basePay: tpl.basePay,
      intactBonus: tpl.intactBonus,
      tags: [],
    });
  }

  return picked;
}

/**
 * Computes integrity damage from either a hard landing or slamming into a wall.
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
 * Calculates final payout and intact bonus for a completed delivery.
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

  return {
    order,
    basePay,
    intactBonus,
    totalPay: basePay + intactBonus,
    integrity: clampedIntegrity,
    wasIntact,
  };
}
