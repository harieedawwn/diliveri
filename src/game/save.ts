import type { SaveDataV1 } from './types';

const SAVE_KEY = 'diliveri_save_v1';

export const DEFAULT_SAVE: SaveDataV1 = {
  version: 1,
  money: 0,
  completedOrders: 0,
  muted: true,
};

export function loadSave(): SaveDataV1 {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_SAVE };
    }
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<SaveDataV1>;
    if (parsed.version !== 1) return { ...DEFAULT_SAVE };

    return {
      version: 1,
      money: typeof parsed.money === 'number' && Number.isFinite(parsed.money) ? Math.max(0, Math.round(parsed.money)) : 0,
      completedOrders:
        typeof parsed.completedOrders === 'number' && Number.isFinite(parsed.completedOrders)
          ? Math.max(0, Math.round(parsed.completedOrders))
          : 0,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : true,
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function writeSave(data: SaveDataV1): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota/private-mode storage errors silently
  }
}
