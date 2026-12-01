import { VI } from '../content/vi';
import type { GearId, PackingSlotItem } from '../game/types';
import type { GearDef, GridAnalysis, GridOrderLookup } from './types';

export const BACKPACK_SLOTS = 4;

/**
 * 2x2 backpack grid orthogonal adjacency map:
 *   [ 0 (Trái trên) ] [ 1 (Phải trên) ]
 *   [ 2 (Trái dưới) ] [ 3 (Phải dưới) ]
 */
export const GRID_NEIGHBORS: ReadonlyArray<ReadonlyArray<number>> = [
  [1, 2],
  [0, 3],
  [0, 3],
  [1, 2],
];

export const GEAR_LIST: ReadonlyArray<GearDef> = [
  { id: 'calming_spray', name: VI.gear.calming_spray.name, effect: VI.gear.calming_spray.effect },
  { id: 'anchor_strap', name: VI.gear.anchor_strap.name, effect: VI.gear.anchor_strap.effect },
  { id: 'shock_foam', name: VI.gear.shock_foam.name, effect: VI.gear.shock_foam.effect },
  { id: 'heat_sink', name: VI.gear.heat_sink.name, effect: VI.gear.heat_sink.effect },
];

export function getGearDef(id: GearId): GearDef {
  return GEAR_LIST.find((g) => g.id === id) ?? GEAR_LIST[0];
}

export function createEmptyGridAnalysis(): GridAnalysis {
  return {
    heatedSlots: [false, false, false, false],
    shieldedSlots: [false, false, false, false],
    floatTiltSide: 0,
    hasAnchorStrap: false,
    hasCalmingSpray: false,
    hasHeatSink: false,
    hasShockFoam: false,
    hasHeatConflict: false,
    hasHeatShieldActive: false,
    hasFloatTiltWarning: false,
  };
}

/**
 * Pure evaluator of 2x2 carrying-slot interactions:
 * - temp_spike heats orthogonally adjacent parcel slots UNLESS a heat_sink sits adjacent
 *   to either the heat source or the target parcel.
 * - float_leak placed only on the left column (0,2) or right column (1,3) without anchor_strap
 *   and without a counterweight on the opposite side tilts the carrier laterally.
 * - Counts active gear items (calming_spray, anchor_strap, shock_foam, heat_sink).
 */
export function evaluateGridInteractions(
  slots: ReadonlyArray<PackingSlotItem | null>,
  ordersById: GridOrderLookup,
  deliveredIds?: ReadonlySet<string>,
  out?: GridAnalysis,
): GridAnalysis {
  const res = out ?? createEmptyGridAnalysis();
  res.heatedSlots[0] = false;
  res.heatedSlots[1] = false;
  res.heatedSlots[2] = false;
  res.heatedSlots[3] = false;
  res.shieldedSlots[0] = false;
  res.shieldedSlots[1] = false;
  res.shieldedSlots[2] = false;
  res.shieldedSlots[3] = false;
  res.floatTiltSide = 0;
  res.hasAnchorStrap = false;
  res.hasCalmingSpray = false;
  res.hasHeatSink = false;
  res.hasShockFoam = false;
  res.hasHeatConflict = false;
  res.hasHeatShieldActive = false;
  res.hasFloatTiltWarning = false;

  // 1. Detect gear presence & heat_sink shield coverage
  for (let i = 0; i < BACKPACK_SLOTS; i++) {
    const item = slots[i];
    if (!item || item.kind !== 'gear') continue;
    if (item.gearId === 'anchor_strap') res.hasAnchorStrap = true;
    if (item.gearId === 'calming_spray') res.hasCalmingSpray = true;
    if (item.gearId === 'shock_foam') res.hasShockFoam = true;
    if (item.gearId === 'heat_sink') {
      res.hasHeatSink = true;
      res.shieldedSlots[i] = true;
      for (const n of GRID_NEIGHBORS[i]) {
        res.shieldedSlots[n] = true;
      }
    }
  }

  let leftFloat = 0;
  let rightFloat = 0;
  let leftNormal = 0;
  let rightNormal = 0;

  // 2. Inspect active parcels for temp_spike adjacency & float_leak balance
  for (let i = 0; i < BACKPACK_SLOTS; i++) {
    const item = slots[i];
    if (!item || item.kind !== 'order') continue;
    if (deliveredIds?.has(item.orderId)) continue;
    const order = ordersById[item.orderId];
    if (!order) continue;

    const isLeft = i === 0 || i === 2;
    const hasFloat = order.tags.includes('float_leak');
    if (hasFloat) {
      if (isLeft) leftFloat += 1;
      else rightFloat += 1;
    } else {
      if (isLeft) leftNormal += 1;
      else rightNormal += 1;
    }

    if (order.tags.includes('temp_spike')) {
      for (const n of GRID_NEIGHBORS[i]) {
        const neighborItem = slots[n];
        if (!neighborItem || neighborItem.kind !== 'order') continue;
        if (deliveredIds?.has(neighborItem.orderId)) continue;
        const neighborOrder = ordersById[neighborItem.orderId];
        if (!neighborOrder) continue;

        // A heat_sink adjacent to either the temp_spike parcel or the neighbour absorbs heat
        const shielded = res.shieldedSlots[i] || res.shieldedSlots[n];
        if (shielded) {
          res.hasHeatShieldActive = true;
        } else {
          res.heatedSlots[n] = true;
          res.hasHeatConflict = true;
        }
      }
    }
  }

  // Asymmetric float_leak tilts the carrier toward the buoyant side unless anchored or balanced
  const floatDiff = rightFloat - leftFloat;
  if (!res.hasAnchorStrap && floatDiff !== 0) {
    // If both sides have equal float, floatDiff is 0; counterweight on the opposite side softens tilt
    const oppositeWeight = floatDiff > 0 ? leftNormal : rightNormal;
    if (oppositeWeight === 0 || Math.abs(floatDiff) >= 2) {
      res.floatTiltSide = Math.sign(floatDiff);
      res.hasFloatTiltWarning = true;
    }
  }

  return res;
}
