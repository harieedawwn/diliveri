export type GamePhase = 'title' | 'playing' | 'paused' | 'result';

export type ZoneId = 'neighbourhood' | 'flight_test';

export type CourierGender = 'female' | 'male';

export type DestinationId =
  | 'blue_gate'
  | 'corner_pottery'
  | 'alley_grocery'
  | 'courtyard_cafe'
  | 'tile_roof_house'
  | 'repair_shop'
  | 'sky_pad';

export type CargoTagId =
  | 'weight_shift'
  | 'fragile'
  | 'keep_moving'
  | 'restless'
  | 'float_leak'
  | 'temp_spike';

export type GearId = 'calming_spray' | 'anchor_strap' | 'shock_foam' | 'heat_sink';

export type CargoHandleAction = 'pat' | 'vent';

export type LocomotionId =
  | 'tier_0_foot'
  | 'tier_1_bike'
  | 'tier_2_moto'
  | 'tier_3_van'
  | 'tier_4_gravboots'
  | 'tier_5_mech'
  | 'tier_6_bio';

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
  weightKg: number;
  tags: CargoTagId[];
  minStage: number;
  handleAction: CargoHandleAction;
}

export type PackingSlotItem =
  | { kind: 'order'; orderId: string }
  | { kind: 'gear'; gearId: GearId };

export interface ActiveParcel {
  order: OrderOffer;
  slotIndex: number; // 0..3 in 2x2 backpack grid
  integrity: number; // 0..100
  delivered: boolean;
  deliveredIntegrity: number;
}

export interface ActiveRun {
  parcels: ActiveParcel[];
  slots: Array<PackingSlotItem | null>; // length 4 for on-foot backpack
  equippedGear: GearId[];
  foamCharges: number; // absorbs 1 heavy impact per shock_foam slot
  startedAt: number;
}

export interface OrderResultLine {
  order: OrderOffer;
  basePay: number;
  intactBonus: number;
  integrity: number;
  wasIntact: boolean;
}

export interface DeliveryResult {
  /** Primary/first order kept for single-order compatibility */
  order: OrderOffer;
  /** Full per-order breakdown for single or multi-order runs */
  items: OrderResultLine[];
  basePay: number;
  intactBonus: number;
  comboBonus: number;
  totalPay: number;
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
  type: 'pickup' | 'deliver' | 'orders' | 'handle';
  label: string;
  hint: string;
  orderId?: string;
  handleAction?: CargoHandleAction;
}

export interface DebugStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  quality: QualityTier;
}
