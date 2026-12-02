import { SMALL_UPGRADES, TIER_PROGRESSION } from '../config/progression';
import type {
  LocomotionId,
  QualitySetting,
  SaveDataV1,
  SaveDataV2,
  UpgradeId,
} from './types';

export const SAVE_KEY_V2 = 'diliveri_save_v2';
export const SAVE_KEY_V1 = 'diliveri_save_v1';

const VALID_TIER_IDS = new Set<string>(TIER_PROGRESSION.map((t) => t.id));
const VALID_UPGRADE_IDS = new Set<string>(SMALL_UPGRADES.map((u) => u.id));

export const DEFAULT_SAVE: SaveDataV2 = {
  version: 2,
  money: 0,
  reputation: 0,
  completedOrders: 0,
  unlockedTiers: ['tier_0_foot'],
  purchasedUpgrades: [],
  completedSpecialOrders: [],
  muted: true,
  gender: 'female',
  quality: 'auto',
};

function sanitizeNonNegInt(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.round(val)) : fallback;
}

function sanitizeQuality(q: unknown): QualitySetting {
  return q === 'auto' || q === 'low' || q === 'medium' || q === 'high' ? q : 'auto';
}

function sanitizeTiers(raw: unknown): LocomotionId[] {
  const out = new Set<LocomotionId>(['tier_0_foot']);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && VALID_TIER_IDS.has(item)) {
        out.add(item as LocomotionId);
      }
    }
  }
  return Array.from(out);
}

function sanitizeUpgrades(raw: unknown): UpgradeId[] {
  const out = new Set<UpgradeId>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && VALID_UPGRADE_IDS.has(item)) {
        out.add(item as UpgradeId);
      }
    }
  }
  return Array.from(out);
}

function sanitizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.filter((x): x is string => typeof x === 'string' && x.length > 0)));
}

/**
 * Pure, crash-proof save migration from any legacy SaveDataV1 or partial/corrupt object into SaveDataV2.
 */
export function migrateSaveData(parsed: unknown): SaveDataV2 {
  if (!parsed || typeof parsed !== 'object') {
    return {
      ...DEFAULT_SAVE,
      unlockedTiers: [...DEFAULT_SAVE.unlockedTiers],
      purchasedUpgrades: [],
      completedSpecialOrders: [],
    };
  }

  const obj = parsed as Record<string, unknown>;

  if (obj.version === 2) {
    return {
      version: 2,
      money: sanitizeNonNegInt(obj.money, 0),
      reputation: sanitizeNonNegInt(obj.reputation, 0),
      completedOrders: sanitizeNonNegInt(obj.completedOrders, 0),
      unlockedTiers: sanitizeTiers(obj.unlockedTiers),
      purchasedUpgrades: sanitizeUpgrades(obj.purchasedUpgrades),
      completedSpecialOrders: sanitizeStringList(obj.completedSpecialOrders),
      muted: typeof obj.muted === 'boolean' ? obj.muted : true,
      gender: obj.gender === 'male' || obj.gender === 'female' ? obj.gender : 'female',
      quality: sanitizeQuality(obj.quality),
    };
  }

  if (obj.version === 1) {
    const v1 = obj as Partial<SaveDataV1>;
    const completedOrders = sanitizeNonNegInt(v1.completedOrders, 0);
    // Grant fair equivalent reputation for legacy completed orders so returning players keep momentum
    const migratedReputation = completedOrders * 18;
    return {
      version: 2,
      money: sanitizeNonNegInt(v1.money, 0),
      reputation: migratedReputation,
      completedOrders,
      unlockedTiers: ['tier_0_foot'],
      purchasedUpgrades: [],
      completedSpecialOrders: [],
      muted: typeof v1.muted === 'boolean' ? v1.muted : true,
      gender: v1.gender === 'male' || v1.gender === 'female' ? v1.gender : 'female',
      quality: sanitizeQuality(v1.quality),
    };
  }

  // Unknown future/corrupt schema: safely preserve any recognizable money/gender/settings without crashing
  return {
    version: 2,
    money: sanitizeNonNegInt(obj.money, 0),
    reputation: sanitizeNonNegInt(obj.reputation, 0),
    completedOrders: sanitizeNonNegInt(obj.completedOrders, 0),
    unlockedTiers: sanitizeTiers(obj.unlockedTiers),
    purchasedUpgrades: sanitizeUpgrades(obj.purchasedUpgrades),
    completedSpecialOrders: sanitizeStringList(obj.completedSpecialOrders),
    muted: typeof obj.muted === 'boolean' ? obj.muted : true,
    gender: obj.gender === 'male' || obj.gender === 'female' ? obj.gender : 'female',
    quality: sanitizeQuality(obj.quality),
  };
}

export function loadSave(): SaveDataV2 {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return migrateSaveData(null);
    }
    const rawV2 = window.localStorage.getItem(SAVE_KEY_V2);
    if (rawV2) {
      return migrateSaveData(JSON.parse(rawV2));
    }
    const rawV1 = window.localStorage.getItem(SAVE_KEY_V1);
    if (rawV1) {
      const migrated = migrateSaveData(JSON.parse(rawV1));
      writeSave(migrated);
      return migrated;
    }
    return migrateSaveData(null);
  } catch {
    return migrateSaveData(null);
  }
}

export function writeSave(data: SaveDataV2): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(SAVE_KEY_V2, JSON.stringify(data));
  } catch {
    // Ignore quota/private-mode storage errors silently
  }
}

export function clearSave(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(SAVE_KEY_V2);
    window.localStorage.removeItem(SAVE_KEY_V1);
  } catch {
    // Ignore storage errors
  }
}
