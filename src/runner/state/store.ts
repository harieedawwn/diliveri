// Screen + HUD state (zustand). The simulation lives in RunSim and the rules in systems/Game; this only mirrors
// what React needs to draw (screens, tickets, cash) plus a HUD snapshot a few times per second.
import { create } from 'zustand';
import type { CrashReason } from './RunSim';
import type { Order, OrderKind, Trait } from '../systems/types';
import type { Upgrades } from '../systems/powerups';

export type Screen = 'main' | 'run' | 'crash' | 'shop';
export interface PendingView { order: Order; tip: number; continuesLeft: number }
export interface StampView { amount: number; mult: number; key: number }
export interface HudSnapshot {
  speed: number; blocks: number; charges: number; pipsFlash: boolean; uturnHint: boolean; dropHint: 'left' | 'right' | null;
  tip: number; tipMax: number; kind: OrderKind; trait: Trait; chain: number; mult: number; cash: number; runCash: number;
  shield: number; flash: number; slow: number; shieldMax: number; flashMax: number; slowMax: number;
  fps: number; calls: number; tris: number;
}
export interface GameView {
  screen: Screen; paused: boolean; soundOn: boolean;
  cash: number; tickets: { standard: Order | null; hard: Order | null }; pending: PendingView | null;
  courier: 'female' | 'male'; owned: Array<'female' | 'male'>; upgrades: Upgrades;
  crashReason: CrashReason | null; cancelled: boolean; stamp: StampView | null;
}
interface RunStore extends GameView {
  hud: HudSnapshot;
  setHud: (h: HudSnapshot) => void;
  patch: (p: Partial<GameView>) => void;
}
export const EMPTY_HUD: HudSnapshot = {
  speed: 0, blocks: 0, charges: 0, pipsFlash: false, uturnHint: false, dropHint: null, tip: 0, tipMax: 1, kind: 'standard', trait: 'standard',
  chain: 0, mult: 1, cash: 0, runCash: 0, shield: 0, flash: 0, slow: 0, shieldMax: 1, flashMax: 1, slowMax: 1, fps: 0, calls: 0, tris: 0,
};
export const useRunStore = create<RunStore>((set) => ({
  screen: 'main', paused: false, soundOn: true, cash: 0, tickets: { standard: null, hard: null }, pending: null,
  courier: 'female', owned: ['female'], upgrades: { shield: 0, flash: 0, slowmo: 0 },
  crashReason: null, cancelled: false, stamp: null,
  hud: EMPTY_HUD,
  setHud: (hud) => set({ hud }),
  patch: (p) => set(p),
}));
