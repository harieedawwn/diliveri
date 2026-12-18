// Boot progress (spec v5 "Loading"): weighted tasks run in parallel; `progress` is the real weighted completion 0..1,
// `ready` flips when every task is done. The loading screen reads it; the main screen waits for `ready`.
import { create } from 'zustand';

export const BOOT_WEIGHTS = { art: 0.4, courier: 0.25, rig: 0.15, ui: 0.15, fonts: 0.05 } as const;
export type BootTask = keyof typeof BOOT_WEIGHTS;

interface BootState {
  frac: Record<BootTask, number>;
  progress: number;
  ready: boolean;
  set: (t: BootTask, f: number) => void;
}

const zero = (): Record<BootTask, number> => ({ art: 0, courier: 0, rig: 0, ui: 0, fonts: 0 });
export const total = (f: Record<BootTask, number>): number => (Object.keys(BOOT_WEIGHTS) as BootTask[]).reduce((s, k) => s + BOOT_WEIGHTS[k] * f[k], 0);

export const useBoot = create<BootState>((set, get) => ({
  frac: zero(), progress: 0, ready: false,
  set: (t, f) => {
    const frac = { ...get().frac, [t]: Math.max(get().frac[t], Math.min(1, f)) };
    const progress = total(frac);
    set({ frac, progress, ready: (Object.keys(frac) as BootTask[]).every((k) => frac[k] >= 1) });
  },
}));
