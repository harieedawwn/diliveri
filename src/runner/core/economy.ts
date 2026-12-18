// Tip, payout, graze and continue rules (spec §7, §8, §12). Pure.
import { COINS, COLLISION, CONTINUE, ORDERS } from '../config/tuning';

export type OrderKind = 'standard' | 'hard';
export type Trait = 'standard' | 'hot' | 'fragile';

export interface RunMoney { tip: number; intact: boolean; chain: number; continuesUsed: number }

export const chainMultiplier = (chain: number): number =>
  ORDERS.chainMultipliers[Math.max(0, Math.min(chain, ORDERS.chainMultipliers.length - 1))];

/** Tip lost per second. Slowmo freezes the drain. */
export function tipDrainPerSecond(kind: OrderKind, trait: Trait, slowmo: boolean): number {
  if (slowmo) return 0;
  return ORDERS[kind].tipDrain * (trait === 'hot' ? ORDERS.hotDrainMult : 1);
}
export function drainTip(tip: number, kind: OrderKind, trait: Trait, dt: number, slowmo: boolean): number {
  return Math.max(0, tip - tipDrainPerSecond(kind, trait, slowmo) * dt);
}

/** Payout before rounding: (base + tip + intact bonus) x chain multiplier. */
export function payoutRaw(kind: OrderKind, tip: number, intact: boolean, chain: number): number {
  return (ORDERS[kind].base + Math.max(0, tip) + (intact ? ORDERS.intactBonus : 0)) * chainMultiplier(chain);
}
/** Banked cash: rounded half up to a whole number (237.5 -> 238). */
export const payout = (kind: OrderKind, tip: number, intact: boolean, chain: number): number =>
  Math.floor(payoutRaw(kind, tip, intact, chain) + 0.5);

/** Side-graze: -15 tip (Dễ vỡ: -40 and the intact bonus is lost). */
export function applyGraze(m: RunMoney, trait: Trait): RunMoney {
  const fragile = trait === 'fragile';
  return { ...m, tip: Math.max(0, m.tip - (fragile ? COLLISION.fragileGrazeTipLoss : COLLISION.grazeTipLoss)), intact: m.intact && !fragile };
}
/** Continue after a crash: tip x 0.5, intact lost, chain reset. Null when the 3rd crash cancels the order. */
export function applyContinue(m: RunMoney): RunMoney | null {
  if (m.continuesUsed >= CONTINUE.maxPerOrder) return null;
  return { tip: m.tip * CONTINUE.tipMult, intact: false, chain: 0, continuesUsed: m.continuesUsed + 1 };
}
/** Chain after a delivery (cap is applied by chainMultiplier). */
export const nextChain = (chain: number): number => chain + 1;

/** Tip coins: cash banked straight away, not tied to the order tip (spec v2 §8). */
export const coinCash = (n: number): number => n * COINS.value;
