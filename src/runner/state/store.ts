// Screen + HUD state (zustand). The simulation itself lives in RunSim; this only mirrors a few numbers
// a few times per second for React.
import { create } from 'zustand';
import type { CrashReason } from './RunSim';

export interface HudSnapshot {
  speed: number; blocks: number; charges: number; pipsFlash: boolean; uturnHint: boolean;
  fps: number; calls: number; tris: number;
}
interface RunStore {
  screen: 'run' | 'crashed';
  crashReason: CrashReason | null;
  hud: HudSnapshot;
  setHud: (h: HudSnapshot) => void;
  crashed: (r: CrashReason) => void;
  restarted: () => void;
}
export const useRunStore = create<RunStore>((set) => ({
  screen: 'run',
  crashReason: null,
  hud: { speed: 0, blocks: 0, charges: 0, pipsFlash: false, uturnHint: false, fps: 0, calls: 0, tris: 0 },
  setHud: (hud) => set({ hud }),
  crashed: (crashReason) => set({ screen: 'crashed', crashReason }),
  restarted: () => set({ screen: 'run', crashReason: null }),
}));
