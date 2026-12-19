// Platform UI state (zustand): overlays that sit above the whole game.
import { create } from 'zustand';

interface PlatformState {
  landscape: boolean;
  contextLost: boolean;
  zaloBannerHidden: boolean;
  iosHintVisible: boolean;
  set: (p: Partial<Omit<PlatformState, 'set'>>) => void;
}
export const usePlatform = create<PlatformState>((set) => ({
  landscape: false, contextLost: false, zaloBannerHidden: false, iosHintVisible: false,
  set: (p) => set(p),
}));
