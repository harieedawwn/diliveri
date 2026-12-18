// Pure decisions for the 3D menu scenes (no three.js): which way the walking courier turns at a corner, when the
// street camera cuts and to which framing, and how far a camera must stand so the courier stays under a screen share.
import type { Exits } from '../../core/grid';

export type Side = 'left' | 'right';
export type Framing = 'behind' | 'front' | 'side';
export const FRAMINGS: readonly Framing[] = ['behind', 'front', 'side'];

/**
 * Turn at a corner. Never into a cul-de-sac. Away from home (> leash blocks) the exit with the smallest distance home
 * wins (ties: a turn); otherwise straight when open, with `turnChance` of a turn. null = straight (or nothing usable: walk on).
 */
export function chooseTurn(
  ex: Exits, rnd: number, turnChance: number, homeFar: boolean, distAfter: (m: Side | 'straight') => number,
): Side | null {
  const open = (m: Side | 'straight') => ex[m] && !ex.cul[m];
  const moves = (['straight', 'left', 'right'] as const).filter(open);
  if (moves.length === 0) return null;
  if (homeFar) {
    let best = moves[0], bestD = distAfter(best);
    for (const m of moves) { // ties go to a turn: going straight never brings a walker back (it cannot U-turn)
      const d = distAfter(m);
      if (d < bestD || (d === bestD && best === 'straight')) { best = m; bestD = d; }
    }
    return best === 'straight' ? null : best;
  }
  const turns = moves.filter((m): m is Side => m !== 'straight');
  if (turns.length === 0) return null;
  if (moves.includes('straight') && rnd >= turnChance) return null;
  const k = Math.min(turns.length - 1, Math.floor((rnd / Math.max(turnChance, 1e-6)) * turns.length) % turns.length);
  return turns[k];
}

/** Hard-cut clock for the street: every cutMin..cutMax s, never while a menu panel animates, front shot ends early. */
export class CutClock {
  framing: Framing = 'behind';
  private left: number;
  private k = 0;
  constructor(private readonly min: number, private readonly max: number, private readonly rnd: () => number) {
    this.left = this.span();
  }
  private span(): number { return this.min + (this.max - this.min) * this.rnd(); }
  /** Advance; true = cut now (framing already switched to the next one). `force` asks for an early cut. */
  tick(dt: number, panelBusy: boolean, force = false): boolean {
    this.left -= dt;
    if (panelBusy || (this.left > 0 && !force)) return false;
    this.k = (this.k + 1) % FRAMINGS.length;
    this.framing = FRAMINGS[this.k];
    this.left = this.span();
    return true;
  }
  restart(framing: Framing = 'behind'): void { this.k = FRAMINGS.indexOf(framing); this.framing = framing; this.left = this.span(); }
}

/** Camera distance at which an object `height` tall fills `share` of a vertical fov (degrees). */
export function distanceForShare(vFovDeg: number, height: number, share: number): number {
  return height / (share * 2 * Math.tan((vFovDeg * Math.PI) / 360));
}

/** 0..1 ease used by the camera hand-offs. */
export function easeInOut(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}
