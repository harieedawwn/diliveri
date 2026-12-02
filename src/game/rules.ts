import {
  BASE_CARRY_SLOTS,
  MAX_CARRY_SLOTS,
  MAX_FOOT_BIKE_MOTO_SLOTS,
  REPUTATION_RANKS,
  REPUTATION_RULES,
  SMALL_UPGRADES,
  SPECIAL_ORDERS,
  TIER_PROGRESSION,
  VAN_BAY_SLOTS,
  getDestinationZone,
  getTierSpec,
  getUpgradeSpec,
} from '../config/progression';
import type { ReputationRankSpec } from '../config/progression';
import { TUNING } from '../config/tuning';
import { VI } from '../content/vi';
import type {
  ActiveParcel,
  CargoHandleAction,
  CargoTagId,
  DeliveryResult,
  DestinationId,
  LocomotionId,
  OrderOffer,
  OrderResultLine,
  UpgradeBonusSummary,
  UpgradeId,
} from './types';

export interface OrderOfferQuery {
  reputation: number;
  completedOrders: number;
  unlockedTiers: ReadonlyArray<LocomotionId>;
  completedSpecialOrders: ReadonlyArray<string>;
  excludeTemplateId?: string;
  count?: number;
}

export interface PurchaseCheckResult {
  ok: boolean;
  reason?: 'owned' | 'requires_tier' | 'reputation' | 'money' | 'pending' | 'unknown';
  missingTier?: LocomotionId;
  requiredReputation?: number;
}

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
 * Resolves the player's current Uy tín rank tier from REPUTATION_RANKS.
 */
export function getReputationRank(reputation: number): ReputationRankSpec {
  let current = REPUTATION_RANKS[0];
  for (let i = 0; i < REPUTATION_RANKS.length; i++) {
    if (reputation >= REPUTATION_RANKS[i].minReputation) {
      current = REPUTATION_RANKS[i];
    }
  }
  return current;
}

/**
 * Maps Uy tín score to order strangeness stage (0..3):
 * - Stage 0 (0–44 Uy tín): everyday neighbourhood orders
 * - Stage 1 (45–129 Uy tín): strange parcels & Special Order #1 ("Kiện gỗ mã 04")
 * - Stage 2 (130–259 Uy tín): surreal calm parcels & Special Order #2 ("Bình giữ lạnh công nghiệp")
 * - Stage 3 (260+ Uy tín): high-rank routes & late-game orders
 */
export function getReputationStage(reputation: number): number {
  return getReputationRank(reputation).stage;
}

/**
 * Computes combined passive bonuses from all purchased small upgrades.
 */
export function getUpgradeBonuses(
  purchasedUpgrades: ReadonlyArray<UpgradeId>,
  unlockedTiers?: ReadonlyArray<LocomotionId>,
): UpgradeBonusSummary {
  let extraSlots = 0;
  let gripAdd = 0;
  let scarfAdd = 0;

  for (let i = 0; i < purchasedUpgrades.length; i++) {
    const spec = getUpgradeSpec(purchasedUpgrades[i]);
    if (!spec) continue;
    if (spec.effectKind === 'slots') extraSlots += spec.effectValue;
    else if (spec.effectKind === 'grip') gripAdd += spec.effectValue;
    else if (spec.effectKind === 'scarf_energy') scarfAdd += spec.effectValue;
  }

  const hasVan = Boolean(unlockedTiers?.includes('tier_3_van'));
  const totalSlots = hasVan
    ? Math.min(MAX_CARRY_SLOTS, VAN_BAY_SLOTS)
    : Math.min(MAX_FOOT_BIKE_MOTO_SLOTS, BASE_CARRY_SLOTS + extraSlots);

  return {
    extraSlots,
    totalSlots,
    gripMultiplier: 1 + gripAdd,
    scarfEnergyMultiplier: 1 + scarfAdd,
  };
}

/**
 * Validates whether a movement tier can be purchased right now in strict bible order.
 */
export function canBuyTier(
  tierId: LocomotionId,
  state: {
    money: number;
    reputation: number;
    unlockedTiers: ReadonlyArray<LocomotionId>;
  },
): PurchaseCheckResult {
  const spec = getTierSpec(tierId);
  if (state.unlockedTiers.includes(tierId)) {
    return { ok: false, reason: 'owned' };
  }
  if (!spec.playableNow) {
    return { ok: false, reason: 'pending', requiredReputation: spec.minReputation };
  }
  if (spec.requiresTier && !state.unlockedTiers.includes(spec.requiresTier)) {
    return { ok: false, reason: 'requires_tier', missingTier: spec.requiresTier };
  }
  if (state.reputation < spec.minReputation) {
    return { ok: false, reason: 'reputation', requiredReputation: spec.minReputation };
  }
  if (state.money < spec.price) {
    return { ok: false, reason: 'money' };
  }
  return { ok: true };
}

/**
 * Validates whether a per-tier small upgrade can be purchased right now.
 */
export function canBuyUpgrade(
  upgradeId: UpgradeId,
  state: {
    money: number;
    reputation: number;
    unlockedTiers: ReadonlyArray<LocomotionId>;
    purchasedUpgrades: ReadonlyArray<UpgradeId>;
  },
): PurchaseCheckResult {
  const spec = getUpgradeSpec(upgradeId);
  if (!spec) return { ok: false, reason: 'unknown' };
  if (state.purchasedUpgrades.includes(upgradeId)) {
    return { ok: false, reason: 'owned' };
  }
  if (!state.unlockedTiers.includes(spec.tierId)) {
    return { ok: false, reason: 'requires_tier', missingTier: spec.tierId };
  }
  if (state.reputation < spec.minReputation) {
    return { ok: false, reason: 'reputation', requiredReputation: spec.minReputation };
  }
  if (state.money < spec.price) {
    return { ok: false, reason: 'money' };
  }
  return { ok: true };
}

/**
 * Returns true if the player can currently afford any unowned tier or small upgrade.
 */
export function hasAnyAffordablePurchase(state: {
  money: number;
  reputation: number;
  unlockedTiers: ReadonlyArray<LocomotionId>;
  purchasedUpgrades: ReadonlyArray<UpgradeId>;
}): boolean {
  for (let i = 0; i < TIER_PROGRESSION.length; i++) {
    if (canBuyTier(TIER_PROGRESSION[i].id, state).ok) return true;
  }
  for (let i = 0; i < SMALL_UPGRADES.length; i++) {
    if (canBuyUpgrade(SMALL_UPGRADES[i].id, state).ok) return true;
  }
  return false;
}

/**
 * Builds an OrderOffer from a milestone special order specification.
 */
function buildSpecialOffer(
  spec: (typeof SPECIAL_ORDERS)[number],
  completedOrders: number,
): OrderOffer {
  const copy = VI.specialOrders[spec.id as keyof typeof VI.specialOrders];
  const dest = VI.destinations[spec.destinationId];
  return {
    id: `${spec.id}_${completedOrders}`,
    templateId: spec.id,
    itemName: copy.itemName,
    customerNote: copy.customerNote,
    destinationId: spec.destinationId,
    destinationName: dest.name,
    destinationAddress: dest.address,
    basePay: spec.basePay,
    intactBonus: spec.intactBonus,
    timeLimitSec: spec.timeLimitSec,
    timeBonus: spec.timeBonus,
    weightKg: spec.weightKg,
    tags: [...spec.tags],
    minStage: spec.stageTrigger,
    handleAction: spec.handleAction,
    isSpecial: true,
    specialId: spec.id,
    mechOnly: spec.requiresTier === 'tier_5_mech',
  };
}

/**
 * Generates reputation- and zone-appropriate order offers for the Diliveri app.
 * - Only offers destinations in zones reachable by the player's unlocked movement tiers.
 * - Surfaces eligible uncompleted stage-change special orders right inside the app.
 */
export function generateOrderOffers(
  queryOrReputation: OrderOfferQuery | number,
  excludeTemplateIdArg?: string,
  countArg: number = 4,
): OrderOffer[] {
  const q: OrderOfferQuery =
    typeof queryOrReputation === 'number'
      ? {
          reputation: queryOrReputation,
          completedOrders: Math.floor(queryOrReputation / 20),
          unlockedTiers:
            queryOrReputation >= 150
              ? ['tier_0_foot', 'tier_1_bike', 'tier_2_moto']
              : queryOrReputation >= 45
                ? ['tier_0_foot', 'tier_1_bike']
                : ['tier_0_foot'],
          completedSpecialOrders: [],
          excludeTemplateId: excludeTemplateIdArg,
          count: countArg,
        }
      : queryOrReputation;

  const count = q.count ?? 4;
  const stage = getReputationStage(q.reputation);
  const unlockedSet = new Set<LocomotionId>(q.unlockedTiers);
  unlockedSet.add('tier_0_foot');
  const completedSpecialSet = new Set<string>(q.completedSpecialOrders);

  const picked: OrderOffer[] = [];
  const usedDestinations = new Set<string>();
  const usedTemplates = new Set<string>();

  // 1. Eligible milestone special orders appear right inside the normal order app
  for (let i = 0; i < SPECIAL_ORDERS.length && picked.length < count; i++) {
    const spec = SPECIAL_ORDERS[i];
    if (completedSpecialSet.has(spec.id)) continue;
    if (q.reputation < spec.minReputation) continue;
    if (!unlockedSet.has(spec.requiresTier)) continue;
    const offer = buildSpecialOffer(spec, q.completedOrders);
    picked.push(offer);
    usedDestinations.add(offer.destinationId);
    usedTemplates.add(offer.templateId);
  }

  const allTemplates = VI.orderTemplates;

  // Only destinations whose world zone is unlocked by current movement tiers
  const zoneReachable = allTemplates.filter((t) => {
    const zone = getDestinationZone(t.destinationId as DestinationId);
    return unlockedSet.has(zone.requiredTier);
  });

  const stageEligible = zoneReachable.filter(
    (t) => t.minStage <= stage && t.id !== q.excludeTemplateId,
  );
  const pool =
    stageEligible.length >= Math.max(1, count - picked.length)
      ? stageEligible
      : zoneReachable.filter((t) => t.id !== q.excludeTemplateId);

  const pushTemplate = (tpl: (typeof allTemplates)[number]) => {
    usedDestinations.add(tpl.destinationId);
    usedTemplates.add(tpl.id);
    const dest = VI.destinations[tpl.destinationId as DestinationId];
    const timeLimitSec = 'timeLimitSec' in tpl ? tpl.timeLimitSec : undefined;
    const timeBonus = 'timeBonus' in tpl ? tpl.timeBonus : undefined;
    picked.push({
      id: `${tpl.id}_${q.completedOrders}_${picked.length}`,
      templateId: tpl.id,
      itemName: tpl.itemName,
      customerNote: tpl.customerNote,
      destinationId: tpl.destinationId as DestinationId,
      destinationName: dest.name,
      destinationAddress: dest.address,
      basePay: tpl.basePay,
      intactBonus: tpl.intactBonus,
      timeLimitSec,
      timeBonus,
      weightKg: tpl.weightKg,
      tags: [...tpl.tags] as CargoTagId[],
      minStage: tpl.minStage,
      handleAction: tpl.handleAction as CargoHandleAction,
      mechOnly: 'mechOnly' in tpl ? Boolean(tpl.mechOnly) : undefined,
    });
  };

  // 1a. When tier_5_mech is unlocked, feature up to 2 heavy mech-only mountain/wind-station orders
  if (unlockedSet.has('tier_5_mech') && picked.length < count) {
    const mechZonePool = pool.filter((t) => {
      const z = getDestinationZone(t.destinationId as DestinationId);
      return z.requiredTier === 'tier_5_mech';
    });
    if (mechZonePool.length > 0) {
      const mStart = q.completedOrders % mechZonePool.length;
      const targetMech = Math.min(picked.length + 2, count);
      for (
        let offset = 0;
        offset < mechZonePool.length && picked.length < targetMech;
        offset++
      ) {
        const tpl = mechZonePool[(mStart + offset) % mechZonePool.length];
        if (usedDestinations.has(tpl.destinationId) || usedTemplates.has(tpl.id)) continue;
        pushTemplate(tpl);
      }
    }
  }

  // 1b. When tier_3_van is unlocked, feature up to 2 strange van-zone orders (Mountain Pass / Industrial / Tunnel)
  if (unlockedSet.has('tier_3_van') && picked.length < count) {
    const vanZonePool = pool.filter((t) => {
      const z = getDestinationZone(t.destinationId as DestinationId);
      return z.requiredTier === 'tier_3_van';
    });
    if (vanZonePool.length > 0) {
      const vStart = q.completedOrders % vanZonePool.length;
      const targetVan = Math.min(picked.length + 2, count);
      for (
        let offset = 0;
        offset < vanZonePool.length && picked.length < targetVan;
        offset++
      ) {
        const tpl = vanZonePool[(vStart + offset) % vanZonePool.length];
        if (usedDestinations.has(tpl.destinationId) || usedTemplates.has(tpl.id)) continue;
        pushTemplate(tpl);
      }
    }
  }

  // 2. When Quận Ven Sông / Chân đèo Đông is unlocked, prioritize up to 2 timed district orders
  const timedDistrictPool = pool.filter(
    (t) => 'timeLimitSec' in t && typeof t.timeLimitSec === 'number',
  );
  if (timedDistrictPool.length > 0 && picked.length < count) {
    const dStart = q.completedOrders % timedDistrictPool.length;
    const targetTimed = Math.min(picked.length + 2, count);
    for (
      let offset = 0;
      offset < timedDistrictPool.length && picked.length < targetTimed;
      offset++
    ) {
      const tpl = timedDistrictPool[(dStart + offset) % timedDistrictPool.length];
      if (usedDestinations.has(tpl.destinationId) || usedTemplates.has(tpl.id)) continue;
      pushTemplate(tpl);
    }
  }

  // 3. When stage >= 1, guarantee strange/surreal orders from the unlocked reputation stage
  if (stage >= 1 && picked.length < count) {
    const unlockedStagePool = pool.filter((t) => t.minStage === Math.min(stage, 2));
    const strangePool = pool.filter((t) => t.minStage >= 1);
    const featured = unlockedStagePool.length > 0 ? unlockedStagePool : strangePool;
    const featStart = q.completedOrders % Math.max(1, featured.length);
    const targetFeatured = Math.min(picked.length + 1, count);

    for (let offset = 0; offset < featured.length && picked.length < targetFeatured; offset++) {
      const tpl = featured[(featStart + offset) % featured.length];
      if (usedDestinations.has(tpl.destinationId) || usedTemplates.has(tpl.id)) continue;
      pushTemplate(tpl);
    }
  }

  const startIdx = (q.completedOrders * 2) % Math.max(1, pool.length);

  // 4. Fill remaining offers with distinct destinations
  for (let offset = 0; offset < pool.length && picked.length < count; offset++) {
    const tpl = pool[(startIdx + offset) % pool.length];
    if (usedDestinations.has(tpl.destinationId) || usedTemplates.has(tpl.id)) continue;
    pushTemplate(tpl);
  }

  // 5. Fallback fill if destinations collided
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
 * Calculates total Uy tín gained from a completed run based on cleanliness, on-time delivery,
 * multi-order combo, and milestone special orders.
 */
export function calculateReputationGain(
  items: ReadonlyArray<OrderResultLine>,
  comboCount: number = items.length,
): number {
  let rep = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    rep +=
      item.integrity >= 60
        ? REPUTATION_RULES.perCleanDelivery
        : REPUTATION_RULES.perDamagedDelivery;
    if (item.wasIntact) rep += REPUTATION_RULES.intactBonusRep;
    if (item.wasOnTime) rep += REPUTATION_RULES.onTimeBonusRep;
    if (item.order.isSpecial) rep += REPUTATION_RULES.specialOrderBonusRep;
  }
  if (comboCount >= 2) {
    rep += (comboCount - 1) * REPUTATION_RULES.comboExtraStopRep;
  }
  return rep;
}

/**
 * Calculates final payout, intact bonus, on-time bonus, and Uy tín gain for a single completed delivery.
 */
export function calculateDeliveryResult(
  order: OrderOffer,
  integrity: number,
  intactThreshold: number = TUNING.intactThreshold,
  elapsedSec?: number,
): DeliveryResult {
  const clampedIntegrity = Math.max(0, Math.min(100, Math.round(integrity)));
  const wasIntact = clampedIntegrity >= intactThreshold;
  const integrityMultiplier = clampedIntegrity >= 40 ? 1 : 0.7;
  const basePay = Math.round((order.basePay * integrityMultiplier) / 1000) * 1000;
  const intactBonus = wasIntact ? order.intactBonus : 0;
  const hasTimer = typeof order.timeLimitSec === 'number' && typeof order.timeBonus === 'number';
  const wasOnTime =
    hasTimer && typeof elapsedSec === 'number' ? elapsedSec <= order.timeLimitSec! : false;
  const timeBonus = wasOnTime ? order.timeBonus! : 0;

  const line: OrderResultLine = {
    order,
    basePay,
    intactBonus,
    timeBonus,
    wasOnTime,
    integrity: clampedIntegrity,
    wasIntact,
  };

  return {
    order,
    items: [line],
    basePay,
    intactBonus,
    timeBonus,
    comboBonus: 0,
    totalPay: basePay + intactBonus + timeBonus,
    reputationGain: calculateReputationGain([line], 1),
    integrity: clampedIntegrity,
    wasIntact,
  };
}

/**
 * Calculates combined payout and Uy tín gain for a single or multi-order run (1–6 orders),
 * including Tiền công, Thưởng giữ nguyên, Thưởng đúng giờ, Thưởng ghép đơn, and average Độ nguyên vẹn.
 */
export function calculateRunResult(
  parcels: ReadonlyArray<Pick<ActiveParcel, 'order' | 'deliveredIntegrity' | 'deliveredElapsedSec'>>,
  intactThreshold: number = TUNING.intactThreshold,
  comboBonusPerExtra: number = TUNING.comboBonusPerExtraOrder,
): DeliveryResult {
  const items: OrderResultLine[] = [];
  let totalBasePay = 0;
  let totalIntactBonus = 0;
  let totalTimeBonus = 0;
  let integritySum = 0;

  for (const p of parcels) {
    const clampedIntegrity = Math.max(0, Math.min(100, Math.round(p.deliveredIntegrity)));
    const wasIntact = clampedIntegrity >= intactThreshold;
    const mult = clampedIntegrity >= 40 ? 1 : 0.7;
    const basePay = Math.round((p.order.basePay * mult) / 1000) * 1000;
    const intactBonus = wasIntact ? p.order.intactBonus : 0;
    const hasTimer =
      typeof p.order.timeLimitSec === 'number' && typeof p.order.timeBonus === 'number';
    const wasOnTime =
      hasTimer && typeof p.deliveredElapsedSec === 'number'
        ? p.deliveredElapsedSec <= p.order.timeLimitSec!
        : false;
    const timeBonus = wasOnTime ? p.order.timeBonus! : 0;

    items.push({
      order: p.order,
      basePay,
      intactBonus,
      timeBonus,
      wasOnTime,
      integrity: clampedIntegrity,
      wasIntact,
    });
    totalBasePay += basePay;
    totalIntactBonus += intactBonus;
    totalTimeBonus += timeBonus;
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
    timeBonus: totalTimeBonus,
    comboBonus,
    totalPay: totalBasePay + totalIntactBonus + totalTimeBonus + comboBonus,
    reputationGain: calculateReputationGain(items, items.length),
    integrity: avgIntegrity,
    wasIntact: allIntact,
  };
}
