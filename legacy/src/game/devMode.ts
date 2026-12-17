import { SMALL_UPGRADES, TIER_PROGRESSION } from '../config/progression';
import { MOUNTAIN_SPAWN, MOUNTAIN_WIND_TOWER } from '../world/mountainZoneData';
import { PLAYER_SPAWN } from '../world/neighbourhoodData';
import { ROOFTOP_SPAWN } from '../world/skateZoneData';
import { HIGHWAY_EAST_Y, INDUSTRIAL_Y, PASS_SUMMIT_Y } from '../world/vanZonesData';
import type { LocomotionId, UpgradeId } from './types';

export const DEV_MONEY = 99_999_000;
export const DEV_REPUTATION = 9_999;

export const ALL_TIER_IDS: ReadonlyArray<LocomotionId> = TIER_PROGRESSION.map((t) => t.id);
export const ALL_UPGRADE_IDS: ReadonlyArray<UpgradeId> = SMALL_UPGRADES.map((u) => u.id);

export type WearableBodyTier =
  | 'tier_0_foot'
  | 'tier_4_gravboots'
  | 'tier_5_mech'
  | 'tier_6_bio';

export interface DevCheatFlags {
  /** Parcels stay at 100% integrity (immune to impact & continuous damage) */
  godCargo: boolean;
  /** Mech never overheats and bio-flight scarf energy stays at 100% */
  infiniteEnergy: boolean;
  /** Boosts movement speed & thrust responsiveness */
  superSpeed: boolean;
  /** 3D free-flight / noclip ignoring gravity and walls */
  freeFly: boolean;
}

export const DEFAULT_DEV_CHEATS: DevCheatFlags = {
  godCargo: true,
  infiniteEnergy: true,
  superSpeed: false,
  freeFly: false,
};

export interface DevRestoreSnapshot {
  money: number;
  reputation: number;
  completedOrders: number;
  unlockedTiers: LocomotionId[];
  purchasedUpgrades: UpgradeId[];
  completedSpecialOrders: string[];
  equippedBodyTier: WearableBodyTier;
  locomotionId: LocomotionId;
}

export type DevTeleportId =
  | 'depot'
  | 'riverside'
  | 'pass_summit'
  | 'tunnel_door'
  | 'industrial'
  | 'rooftops'
  | 'mountain_spawn'
  | 'wind_summit';

export interface DevTeleportSpot {
  id: DevTeleportId;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export const DEV_TELEPORT_SPOTS: Record<DevTeleportId, DevTeleportSpot> = {
  depot: {
    id: 'depot',
    x: PLAYER_SPAWN.x,
    y: PLAYER_SPAWN.y,
    z: PLAYER_SPAWN.z,
    yaw: PLAYER_SPAWN.yaw,
  },
  riverside: {
    id: 'riverside',
    x: 92,
    y: 0.4,
    z: -4,
    yaw: Math.PI * 0.5,
  },
  pass_summit: {
    id: 'pass_summit',
    x: 175.5,
    y: PASS_SUMMIT_Y,
    z: 118,
    yaw: Math.PI * 0.5,
  },
  tunnel_door: {
    id: 'tunnel_door',
    x: 266,
    y: HIGHWAY_EAST_Y,
    z: 123,
    yaw: Math.PI * 0.5,
  },
  industrial: {
    id: 'industrial',
    x: 246,
    y: INDUSTRIAL_Y,
    z: 22,
    yaw: Math.PI,
  },
  rooftops: {
    id: 'rooftops',
    x: ROOFTOP_SPAWN.x,
    y: ROOFTOP_SPAWN.y,
    z: ROOFTOP_SPAWN.z,
    yaw: ROOFTOP_SPAWN.yaw,
  },
  mountain_spawn: {
    id: 'mountain_spawn',
    x: MOUNTAIN_SPAWN.x,
    y: MOUNTAIN_SPAWN.y,
    z: MOUNTAIN_SPAWN.z,
    yaw: MOUNTAIN_SPAWN.yaw,
  },
  wind_summit: {
    id: 'wind_summit',
    x: MOUNTAIN_WIND_TOWER.x,
    y: MOUNTAIN_WIND_TOWER.deckY + 0.1,
    z: MOUNTAIN_WIND_TOWER.z + 3.5,
    yaw: 0,
  },
};

export function createDevRestoreSnapshot(state: {
  money: number;
  reputation: number;
  completedOrders: number;
  unlockedTiers: ReadonlyArray<LocomotionId>;
  purchasedUpgrades: ReadonlyArray<UpgradeId>;
  completedSpecialOrders: ReadonlyArray<string>;
  equippedBodyTier: WearableBodyTier;
  locomotionId: LocomotionId;
}): DevRestoreSnapshot {
  return {
    money: state.money,
    reputation: state.reputation,
    completedOrders: state.completedOrders,
    unlockedTiers: [...state.unlockedTiers],
    purchasedUpgrades: [...state.purchasedUpgrades],
    completedSpecialOrders: [...state.completedSpecialOrders],
    equippedBodyTier: state.equippedBodyTier,
    locomotionId: state.locomotionId,
  };
}
