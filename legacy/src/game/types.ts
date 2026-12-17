export type GamePhase = 'title' | 'playing' | 'paused' | 'result';

export type ZoneId = 'neighbourhood' | 'flight_test';

export type WorldLayerZoneId =
  | 'old_neighbourhood'
  | 'riverside_district'
  | 'eastern_pass'
  | 'mountain_highway'
  | 'industrial_ring'
  | 'elevated_rooftops'
  | 'mountain_peaks'
  | 'sky_archipelago';

export type CourierGender = 'female' | 'male';

export type VehicleKind = 'bike' | 'moto' | 'van';

export type DestinationId =
  | 'blue_gate'
  | 'corner_pottery'
  | 'alley_grocery'
  | 'courtyard_cafe'
  | 'tile_roof_house'
  | 'repair_shop'
  | 'riverside_market'
  | 'market_bakery'
  | 'river_pier'
  | 'ice_factory'
  | 'pass_foot'
  | 'pass_overlook'
  | 'unmarked_warehouse'
  | 'container_yard_9'
  | 'tunnel_door'
  | 'overpass_kiosk'
  | 'rooftop_greenhouse'
  | 'wind_tower_deck'
  | 'ridge_relay'
  | 'wind_station_summit'
  | 'crater_bunker'
  | 'sky_pad';

export type CargoTagId =
  | 'weight_shift'
  | 'fragile'
  | 'keep_moving'
  | 'restless'
  | 'float_leak'
  | 'temp_spike';

export type GearId = 'calming_spray' | 'anchor_strap' | 'shock_foam' | 'heat_sink';

export type CargoHandleAction = 'pat' | 'vent' | 'tug';

export type RoadsideIncidentType = 'creature_stall' | 'pressure_pull' | 'float_rollback';

export type RoadsideIncidentPhase = 'idle' | 'active_driving' | 'doors_open' | 'resolved';

export interface RoadsideIncidentSnapshot {
  type: RoadsideIncidentType | null;
  phase: RoadsideIncidentPhase;
  /** 0..1 resolution progress while handling at the open rear doors */
  progress: number;
  /** 0..1 intensity of anomaly animation (crate rocking, steam hissing, floating height) */
  intensity: number;
  /** True when engine is stalled by the incident until resolved */
  stalled: boolean;
  /** Lateral steering pull (-1..1) during driving */
  lateralPull: number;
  /** Backward roll tendency (0..1) and rear suspension lift during driving */
  rollbackFactor: number;
  /** Action verb for hands-on resolution */
  actionKind: CargoHandleAction;
}

export type LocomotionId =
  | 'tier_0_foot'
  | 'tier_1_bike'
  | 'tier_2_moto'
  | 'tier_3_van'
  | 'tier_4_gravboots'
  | 'tier_5_mech'
  | 'tier_6_bio';

export type UpgradeId =
  | 'foot_grip'
  | 'foot_slots'
  | 'bike_grip'
  | 'bike_scarf'
  | 'bike_slots'
  | 'moto_grip'
  | 'moto_scarf'
  | 'van_grip'
  | 'van_latch'
  | 'grav_edges'
  | 'grav_scarf'
  | 'mech_thrusters'
  | 'mech_heatsink';

export type UpgradeEffectKind = 'slots' | 'grip' | 'scarf_energy';

export interface UpgradeBonusSummary {
  extraSlots: number;
  totalSlots: number;
  gripMultiplier: number;
  scarfEnergyMultiplier: number;
}

export interface OrderOffer {
  id: string;
  templateId: string;
  itemName: string;
  customerNote: string;
  destinationId: DestinationId;
  destinationName: string;
  destinationAddress: string;
  basePay: number;
  intactBonus: number;
  /** Optional target delivery time in seconds (vehicle-suited longer runs) */
  timeLimitSec?: number;
  /** Bonus earned when delivered within timeLimitSec (Thưởng đúng giờ) */
  timeBonus?: number;
  weightKg: number;
  tags: CargoTagId[];
  minStage: number;
  handleAction: CargoHandleAction;
  /** Optional stage-transition special order marker */
  isSpecial?: boolean;
  specialId?: string;
  /** True when the parcel is too heavy/extreme for anything lighter than tier_5_mech */
  mechOnly?: boolean;
}

export type PackingSlotItem =
  | { kind: 'order'; orderId: string }
  | { kind: 'gear'; gearId: GearId };

export interface ActiveParcel {
  order: OrderOffer;
  slotIndex: number; // 0..totalSlots-1 in carrying grid
  integrity: number; // 0..100
  delivered: boolean;
  deliveredIntegrity: number;
  /** Elapsed run seconds when this stop was delivered (used for timeBonus) */
  deliveredElapsedSec?: number;
}

export interface ActiveRun {
  parcels: ActiveParcel[];
  slots: Array<PackingSlotItem | null>;
  equippedGear: GearId[];
  foamCharges: number; // absorbs 1 heavy impact per shock_foam slot
  startedAt: number;
}

export interface OrderResultLine {
  order: OrderOffer;
  basePay: number;
  intactBonus: number;
  timeBonus: number;
  integrity: number;
  wasIntact: boolean;
  wasOnTime: boolean;
}

export interface DeliveryResult {
  /** Primary/first order kept for single-order compatibility */
  order: OrderOffer;
  /** Full per-order breakdown for single or multi-order runs */
  items: OrderResultLine[];
  basePay: number;
  intactBonus: number;
  timeBonus: number;
  comboBonus: number;
  totalPay: number;
  reputationGain: number;
  integrity: number;
  wasIntact: boolean;
}

export type QualityTier = 'low' | 'medium' | 'high';
export type QualitySetting = 'auto' | QualityTier;

export interface SaveDataV1 {
  version: 1;
  money: number;
  completedOrders: number;
  muted: boolean;
  gender: CourierGender;
  quality?: QualitySetting;
}

export interface SaveDataV2 {
  version: 2;
  money: number;
  reputation: number;
  completedOrders: number;
  unlockedTiers: LocomotionId[];
  purchasedUpgrades: UpgradeId[];
  completedSpecialOrders: string[];
  muted: boolean;
  gender: CourierGender;
  quality: QualitySetting;
}

export interface PlayerInputFrame {
  moveX: number; // -1..1 (right positive)
  moveY: number; // -1..1 (forward positive)
  sprint: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  interactPressed: boolean;
  orbitDeltaX: number;
  orbitDeltaY: number;
}

export interface ContextualPrompt {
  type:
    | 'pickup'
    | 'deliver'
    | 'orders'
    | 'handle'
    | 'mount'
    | 'dismount'
    | 'van_doors'
    | 'van_incident';
  label: string;
  hint: string;
  orderId?: string;
  handleAction?: CargoHandleAction;
  vehicleKind?: VehicleKind;
  incidentProgress?: number;
}

export interface DebugStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  quality: QualityTier;
}
