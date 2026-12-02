import { MAX_CARRY_SLOTS } from '../config/progression';
import { VI } from '../content/vi';
import type { GearId, PackingSlotItem } from '../game/types';
import type { GearDef, GridAnalysis, GridOrderLookup } from './types';

export const BACKPACK_SLOTS = 4;

/**
 * Default 2x2 backpack grid orthogonal adjacency map (4 slots):
 *   [ 0 (Trái trên) ] [ 1 (Phải trên) ]
 *   [ 2 (Trái dưới) ] [ 3 (Phải dưới) ]
 */
export const GRID_NEIGHBORS: ReadonlyArray<ReadonlyArray<number>> = [
  [1, 2],
  [0, 3],
  [0, 3],
  [1, 2],
];

/**
 * 3x2 expanded grid orthogonal adjacency maps for 5-slot and 6-slot packs:
 *   [ 0 ] [ 1 ] [ 2 ]
 *   [ 3 ] [ 4 ] ( [ 5 ] )
 */
const GRID_NEIGHBORS_5: ReadonlyArray<ReadonlyArray<number>> = [
  [1, 3],
  [0, 2, 4],
  [1],
  [0, 4],
  [1, 3],
];

const GRID_NEIGHBORS_6: ReadonlyArray<ReadonlyArray<number>> = [
  [1, 3],
  [0, 2, 4],
  [1, 5],
  [0, 4],
  [1, 3, 5],
  [2, 4],
];

/**
 * 4x2 enclosed van cargo bay layout (8 slots):
 *   [ 0 ] [ 1 ] [ 2 ] [ 3 ]   (Front wall behind cab)
 *   [ 4 ] [ 5 ] [ 6 ] [ 7 ]   (Rear doors with steel bolt latch)
 */
const GRID_NEIGHBORS_8: ReadonlyArray<ReadonlyArray<number>> = [
  [1, 4],
  [0, 2, 5],
  [1, 3, 6],
  [2, 7],
  [0, 5],
  [1, 4, 6],
  [2, 5, 7],
  [3, 6],
];

export function getGridColumns(slotCount: number): number {
  if (slotCount >= 8) return 4;
  return slotCount > 4 ? 3 : 2;
}

export function getGridNeighbors(slotCount: number): ReadonlyArray<ReadonlyArray<number>> {
  if (slotCount >= 8) return GRID_NEIGHBORS_8;
  if (slotCount >= 6) return GRID_NEIGHBORS_6;
  if (slotCount === 5) return GRID_NEIGHBORS_5;
  return GRID_NEIGHBORS;
}

export const GEAR_LIST: ReadonlyArray<GearDef> = [
  { id: 'calming_spray', name: VI.gear.calming_spray.name, effect: VI.gear.calming_spray.effect },
  { id: 'anchor_strap', name: VI.gear.anchor_strap.name, effect: VI.gear.anchor_strap.effect },
  { id: 'shock_foam', name: VI.gear.shock_foam.name, effect: VI.gear.shock_foam.effect },
  { id: 'heat_sink', name: VI.gear.heat_sink.name, effect: VI.gear.heat_sink.effect },
];

export function getGearDef(id: GearId): GearDef {
  return GEAR_LIST.find((g) => g.id === id) ?? GEAR_LIST[0];
}

export function createEmptyGridAnalysis(slotCount: number = MAX_CARRY_SLOTS): GridAnalysis {
  const len = Math.max(BACKPACK_SLOTS, slotCount);
  return {
    heatedSlots: Array<boolean>(len).fill(false),
    shieldedSlots: Array<boolean>(len).fill(false),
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
 * Pure evaluator of carrying-slot interactions (supports 4, 5, or 6 slots):
 * - temp_spike heats orthogonally adjacent parcel slots UNLESS a heat_sink sits adjacent
 *   to either the heat source or the target parcel.
 * - float_leak placed asymmetrically on the left column vs right column without anchor_strap
 *   and without counterweight on the opposite side tilts the carrier laterally.
 * - Counts active gear items (calming_spray, anchor_strap, shock_foam, heat_sink).
 */
export function evaluateGridInteractions(
  slots: ReadonlyArray<PackingSlotItem | null>,
  ordersById: GridOrderLookup,
  deliveredIds?: ReadonlySet<string>,
  out?: GridAnalysis,
): GridAnalysis {
  const slotCount = Math.max(BACKPACK_SLOTS, Math.min(MAX_CARRY_SLOTS, slots.length || BACKPACK_SLOTS));
  const neighbors = getGridNeighbors(slotCount);
  const cols = getGridColumns(slotCount);

  const res = out ?? createEmptyGridAnalysis(slotCount);
  for (let i = 0; i < res.heatedSlots.length; i++) {
    res.heatedSlots[i] = false;
    res.shieldedSlots[i] = false;
  }
  while (res.heatedSlots.length < slotCount) {
    res.heatedSlots.push(false);
    res.shieldedSlots.push(false);
  }

  res.floatTiltSide = 0;
  res.hasAnchorStrap = false;
  res.hasCalmingSpray = false;
  res.hasHeatSink = false;
  res.hasShockFoam = false;
  res.hasHeatConflict = false;
  res.hasHeatShieldActive = false;
  res.hasFloatTiltWarning = false;

  // 1. Detect gear presence & heat_sink shield coverage
  for (let i = 0; i < slotCount; i++) {
    const item = slots[i];
    if (!item || item.kind !== 'gear') continue;
    if (item.gearId === 'anchor_strap') res.hasAnchorStrap = true;
    if (item.gearId === 'calming_spray') res.hasCalmingSpray = true;
    if (item.gearId === 'shock_foam') res.hasShockFoam = true;
    if (item.gearId === 'heat_sink') {
      res.hasHeatSink = true;
      res.shieldedSlots[i] = true;
      const adj = neighbors[i];
      for (let k = 0; k < adj.length; k++) {
        res.shieldedSlots[adj[k]] = true;
      }
    }
  }

  let leftFloat = 0;
  let rightFloat = 0;
  let leftNormal = 0;
  let rightNormal = 0;

  // 2. Inspect active parcels for temp_spike adjacency & float_leak balance
  for (let i = 0; i < slotCount; i++) {
    const item = slots[i];
    if (!item || item.kind !== 'order') continue;
    if (deliveredIds?.has(item.orderId)) continue;
    const order = ordersById[item.orderId];
    if (!order) continue;

    const col = i % cols;
    const isLeft = col === 0;
    const isRight = col === cols - 1;
    const hasFloat = order.tags.includes('float_leak');
    if (hasFloat) {
      if (isLeft) leftFloat += 1;
      else if (isRight) rightFloat += 1;
    } else {
      if (isLeft) leftNormal += 1;
      else if (isRight) rightNormal += 1;
    }

    if (order.tags.includes('temp_spike')) {
      const adj = neighbors[i];
      for (let k = 0; k < adj.length; k++) {
        const n = adj[k];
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
    const oppositeWeight = floatDiff > 0 ? leftNormal : rightNormal;
    if (oppositeWeight === 0 || Math.abs(floatDiff) >= 2) {
      res.floatTiltSide = Math.sign(floatDiff);
      res.hasFloatTiltWarning = true;
    }
  }

  return res;
}
