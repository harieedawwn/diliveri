import type {
  CargoHandleAction,
  CargoTagId,
  DestinationId,
  LocomotionId,
  UpgradeEffectKind,
  UpgradeId,
  WorldLayerZoneId,
} from '../game/types';

/**
 * SINGLE SOURCE OF TRUTH FOR DILIVERI PROGRESSION & ECONOMY BALANCE.
 *
 * Target pacing from a fresh save:
 * - First 15 minutes deliver one meaningful upgrade every 3–5 minutes:
 *   0–3 min:  On-foot neighbourhood deliveries (~45–60k/min) -> Buy foot_grip (95k) or foot_slots (120k)
 *   3–6 min:  Hit Uy tín 45 -> Special Order #1 ("Kiện gỗ mã 04", 180k) -> Buy tier_1_bike (260k)
 *   6–10 min: Bike across East Canal into Quận Ven Sông (~85–110k/min) -> Buy bike_grip / bike_slots / bike_scarf (160–180k)
 *   10–15 min: Hit Uy tín 130 -> Special Order #2 ("Bình giữ lạnh công nghiệp", up to 360k) -> Buy tier_2_moto (620k)
 * - After 15 minutes (tier_2_moto+): upgrades and later movement tiers scale up smoothly and slow down.
 */

export const BASE_CARRY_SLOTS = 4;
export const MAX_FOOT_BIKE_MOTO_SLOTS = 6;
export const VAN_BAY_SLOTS = 8;
export const MAX_CARRY_SLOTS = 8;

export const REPUTATION_RULES = {
  /** Base Uy tín per delivered parcel with integrity >= 60% */
  perCleanDelivery: 8,
  /** Reduced Uy tín per delivered parcel if cracked below 60% */
  perDamagedDelivery: 3,
  /** Extra Uy tín when delivered intact (>= intactThreshold) */
  intactBonusRep: 6,
  /** Extra Uy tín when delivered within time limit */
  onTimeBonusRep: 5,
  /** Extra Uy tín per additional stop in a multi-order combo */
  comboExtraStopRep: 3,
  /** Extra Uy tín for completing a milestone special order */
  specialOrderBonusRep: 18,
} as const;

export interface ReputationRankSpec {
  stage: number;
  minReputation: number;
  labelKey: 'rank0' | 'rank1' | 'rank2' | 'rank3';
}

export const REPUTATION_RANKS: ReadonlyArray<ReputationRankSpec> = [
  { stage: 0, minReputation: 0, labelKey: 'rank0' },
  { stage: 1, minReputation: 45, labelKey: 'rank1' },
  { stage: 2, minReputation: 150, labelKey: 'rank2' },
  { stage: 3, minReputation: 280, labelKey: 'rank3' },
];

export interface TierUnlockSpec {
  id: LocomotionId;
  orderIndex: number;
  price: number;
  minReputation: number;
  requiresTier: LocomotionId | null;
  /** True when the movement mode is playable in the current world build */
  playableNow: boolean;
}

/** Strict bible section 2 order: foot -> bike -> moto -> van -> gravboots -> mech -> bio */
export const TIER_PROGRESSION: ReadonlyArray<TierUnlockSpec> = [
  {
    id: 'tier_0_foot',
    orderIndex: 0,
    price: 0,
    minReputation: 0,
    requiresTier: null,
    playableNow: true,
  },
  {
    id: 'tier_1_bike',
    orderIndex: 1,
    price: 260_000,
    minReputation: 45,
    requiresTier: 'tier_0_foot',
    playableNow: true,
  },
  {
    id: 'tier_2_moto',
    orderIndex: 2,
    price: 620_000,
    minReputation: 150,
    requiresTier: 'tier_1_bike',
    playableNow: true,
  },
  {
    id: 'tier_3_van',
    orderIndex: 3,
    price: 1_650_000,
    minReputation: 280,
    requiresTier: 'tier_2_moto',
    playableNow: true,
  },
  {
    id: 'tier_4_gravboots',
    orderIndex: 4,
    price: 3_400_000,
    minReputation: 520,
    requiresTier: 'tier_3_van',
    playableNow: true,
  },
  {
    id: 'tier_5_mech',
    orderIndex: 5,
    price: 6_800_000,
    minReputation: 850,
    requiresTier: 'tier_4_gravboots',
    playableNow: true,
  },
  {
    id: 'tier_6_bio',
    orderIndex: 6,
    price: 12_500_000,
    minReputation: 1_300,
    requiresTier: 'tier_5_mech',
    playableNow: false,
  },
];

export interface SmallUpgradeSpec {
  id: UpgradeId;
  tierId: LocomotionId;
  effectKind: UpgradeEffectKind;
  /** Numeric bonus: +1 for slots, +0.18 for grip (+18%), +0.25 for scarf energy (+25%) */
  effectValue: number;
  price: number;
  minReputation: number;
}

export const SMALL_UPGRADES: ReadonlyArray<SmallUpgradeSpec> = [
  // tier_0_foot upgrades (~2.5–4 min mark)
  {
    id: 'foot_grip',
    tierId: 'tier_0_foot',
    effectKind: 'grip',
    effectValue: 0.18,
    price: 95_000,
    minReputation: 15,
  },
  {
    id: 'foot_slots',
    tierId: 'tier_0_foot',
    effectKind: 'slots',
    effectValue: 1,
    price: 120_000,
    minReputation: 25,
  },
  // tier_1_bike upgrades (~7–10 min mark)
  {
    id: 'bike_grip',
    tierId: 'tier_1_bike',
    effectKind: 'grip',
    effectValue: 0.18,
    price: 160_000,
    minReputation: 65,
  },
  {
    id: 'bike_scarf',
    tierId: 'tier_1_bike',
    effectKind: 'scarf_energy',
    effectValue: 0.25,
    price: 170_000,
    minReputation: 75,
  },
  {
    id: 'bike_slots',
    tierId: 'tier_1_bike',
    effectKind: 'slots',
    effectValue: 1,
    price: 185_000,
    minReputation: 90,
  },
  // tier_2_moto upgrades (15+ min, slowing down)
  {
    id: 'moto_grip',
    tierId: 'tier_2_moto',
    effectKind: 'grip',
    effectValue: 0.18,
    price: 320_000,
    minReputation: 165,
  },
  {
    id: 'moto_scarf',
    tierId: 'tier_2_moto',
    effectKind: 'scarf_energy',
    effectValue: 0.3,
    price: 340_000,
    minReputation: 195,
  },
  // tier_3_van upgrades
  {
    id: 'van_grip',
    tierId: 'tier_3_van',
    effectKind: 'grip',
    effectValue: 0.22,
    price: 480_000,
    minReputation: 310,
  },
  {
    id: 'van_latch',
    tierId: 'tier_3_van',
    effectKind: 'scarf_energy',
    effectValue: 0.3,
    price: 520_000,
    minReputation: 340,
  },
  // tier_4_gravboots upgrades
  {
    id: 'grav_edges',
    tierId: 'tier_4_gravboots',
    effectKind: 'grip',
    effectValue: 0.24,
    price: 760_000,
    minReputation: 560,
  },
  {
    id: 'grav_scarf',
    tierId: 'tier_4_gravboots',
    effectKind: 'scarf_energy',
    effectValue: 0.35,
    price: 820_000,
    minReputation: 610,
  },
  // tier_5_mech upgrades
  {
    id: 'mech_thrusters',
    tierId: 'tier_5_mech',
    effectKind: 'grip',
    effectValue: 0.25,
    price: 1_450_000,
    minReputation: 910,
  },
  {
    id: 'mech_heatsink',
    tierId: 'tier_5_mech',
    effectKind: 'scarf_energy',
    effectValue: 0.4,
    price: 1_580_000,
    minReputation: 980,
  },
];

export interface SpecialOrderSpec {
  id: string;
  stageTrigger: number;
  minReputation: number;
  requiresTier: LocomotionId;
  destinationId: DestinationId;
  basePay: number;
  intactBonus: number;
  timeLimitSec?: number;
  timeBonus?: number;
  weightKg: number;
  tags: ReadonlyArray<CargoTagId>;
  handleAction: CargoHandleAction;
}

/**
 * First 2 of 3–5 milestone special orders at stage changes.
 * Appear inside the normal order app with unreasonably good pay and calm, slightly odd notes.
 */
export const SPECIAL_ORDERS: ReadonlyArray<SpecialOrderSpec> = [
  {
    id: 'special_crate_04',
    stageTrigger: 1,
    minReputation: 45,
    requiresTier: 'tier_0_foot',
    destinationId: 'tile_roof_house',
    basePay: 140_000,
    intactBonus: 40_000,
    weightKg: 4.2,
    tags: ['restless'],
    handleAction: 'pat',
  },
  {
    id: 'special_industrial_cooler',
    stageTrigger: 2,
    minReputation: 150,
    requiresTier: 'tier_1_bike',
    destinationId: 'pass_foot',
    basePay: 240_000,
    intactBonus: 60_000,
    timeLimitSec: 58,
    timeBonus: 60_000,
    weightKg: 5.4,
    tags: ['keep_moving', 'temp_spike'],
    handleAction: 'vent',
  },
  {
    id: 'special_tunnel_door',
    stageTrigger: 3,
    minReputation: 280,
    requiresTier: 'tier_3_van',
    destinationId: 'tunnel_door',
    basePay: 460_000,
    intactBonus: 110_000,
    timeLimitSec: 110,
    timeBonus: 90_000,
    weightKg: 14.5,
    tags: ['restless', 'float_leak'],
    handleAction: 'pat',
  },
  {
    id: 'special_weightless_glass',
    stageTrigger: 3,
    minReputation: 520,
    requiresTier: 'tier_4_gravboots',
    destinationId: 'wind_tower_deck',
    basePay: 680_000,
    intactBonus: 160_000,
    timeLimitSec: 95,
    timeBonus: 120_000,
    weightKg: 0.3,
    tags: ['fragile', 'keep_moving'],
    handleAction: 'vent',
  },
  {
    id: 'special_unclassified_living',
    stageTrigger: 3,
    minReputation: 850,
    requiresTier: 'tier_5_mech',
    destinationId: 'wind_station_summit',
    basePay: 1_250_000,
    intactBonus: 320_000,
    timeLimitSec: 88,
    timeBonus: 220_000,
    weightKg: 84.0,
    tags: ['restless', 'keep_moving'],
    handleAction: 'vent',
  },
];

export interface WorldZoneDecl {
  id: WorldLayerZoneId;
  requiredTier: LocomotionId;
  /** Destinations located inside this world layer */
  destinations: ReadonlyArray<DestinationId>;
  /** Bounding box in world XZ for schematic map display */
  mapBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** True when the zone exists in the playable 3D world right now */
  implemented: boolean;
}

/**
 * Declares which movement tier can physically reach each layer of the world.
 * Reaching locked zones is prevented by real terrain/architecture (canal gap, steep pass ramp,
 * highway viaduct, sky altitude) — never by invisible walls or text popups.
 */
export const WORLD_ZONES: ReadonlyArray<WorldZoneDecl> = [
  {
    id: 'old_neighbourhood',
    requiredTier: 'tier_0_foot',
    destinations: [
      'blue_gate',
      'corner_pottery',
      'alley_grocery',
      'courtyard_cafe',
      'tile_roof_house',
      'repair_shop',
    ],
    mapBounds: { minX: -48, maxX: 48, minZ: -48, maxZ: 48 },
    implemented: true,
  },
  {
    id: 'riverside_district',
    requiredTier: 'tier_1_bike',
    destinations: ['riverside_market', 'market_bakery', 'river_pier', 'ice_factory'],
    mapBounds: { minX: 52, maxX: 186, minZ: -44, maxZ: 34 },
    implemented: true,
  },
  {
    id: 'eastern_pass',
    requiredTier: 'tier_2_moto',
    destinations: ['pass_foot'],
    mapBounds: { minX: 158, maxX: 186, minZ: 34, maxZ: 54 },
    implemented: true,
  },
  {
    id: 'mountain_highway',
    requiredTier: 'tier_3_van',
    destinations: ['pass_overlook', 'tunnel_door'],
    mapBounds: { minX: 156, maxX: 290, minZ: 54, maxZ: 156 },
    implemented: true,
  },
  {
    id: 'industrial_ring',
    requiredTier: 'tier_3_van',
    destinations: ['unmarked_warehouse', 'container_yard_9'],
    mapBounds: { minX: 204, maxX: 290, minZ: -32, maxZ: 74 },
    implemented: true,
  },
  {
    id: 'elevated_rooftops',
    requiredTier: 'tier_4_gravboots',
    destinations: ['overpass_kiosk', 'rooftop_greenhouse', 'wind_tower_deck'],
    mapBounds: { minX: 30, maxX: 168, minZ: -116, maxZ: -48 },
    implemented: true,
  },
  {
    id: 'mountain_peaks',
    requiredTier: 'tier_5_mech',
    destinations: ['ridge_relay', 'crater_bunker', 'wind_station_summit'],
    mapBounds: { minX: -52, maxX: 24, minZ: -132, maxZ: -56 },
    implemented: true,
  },
  {
    id: 'sky_archipelago',
    requiredTier: 'tier_6_bio',
    destinations: ['sky_pad'],
    mapBounds: { minX: 184, maxX: 290, minZ: -112, maxZ: -62 },
    implemented: false,
  },
];

export function getDestinationZone(destId: DestinationId): WorldZoneDecl {
  return (
    WORLD_ZONES.find((z) => z.destinations.includes(destId)) ?? WORLD_ZONES[0]
  );
}

export function getTierSpec(id: LocomotionId): TierUnlockSpec {
  return TIER_PROGRESSION.find((t) => t.id === id) ?? TIER_PROGRESSION[0];
}

export function getUpgradeSpec(id: UpgradeId): SmallUpgradeSpec | undefined {
  return SMALL_UPGRADES.find((u) => u.id === id);
}
