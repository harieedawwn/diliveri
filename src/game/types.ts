export type GamePhase = 'title' | 'playing' | 'paused' | 'result';

export type DestinationId =
  | 'blue_gate'
  | 'corner_pottery'
  | 'alley_grocery'
  | 'courtyard_cafe'
  | 'tile_roof_house'
  | 'repair_shop';

export type CargoTagId =
  | 'weight_shift'
  | 'fragile'
  | 'keep_moving'
  | 'restless'
  | 'float_leak'
  | 'temp_spike';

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
  tags: CargoTagId[];
}

export interface ActiveDelivery {
  order: OrderOffer;
  pickedUp: boolean;
  integrity: number; // 0..100
  startedAt: number;
}

export interface DeliveryResult {
  order: OrderOffer;
  basePay: number;
  intactBonus: number;
  totalPay: number;
  integrity: number;
  wasIntact: boolean;
}

export interface SaveDataV1 {
  version: 1;
  money: number;
  completedOrders: number;
  muted: boolean;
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
  type: 'pickup' | 'deliver' | 'orders';
  label: string;
  hint: string;
}

export interface DebugStats {
  fps: number;
  drawCalls: number;
  triangles: number;
}
