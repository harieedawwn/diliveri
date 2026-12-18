// Pickup timers (spec §11). Pure; RunSim owns one instance and ticks it with scaled time.
import { PICKUPS } from '../config/tuning';
import type { PickupKind } from '../core/spawner';

export interface Upgrades { shield: number; flash: number; slowmo: number }
const tierIdx = (t: number): number => Math.max(0, Math.min(3, t));

export class Powerups {
  shieldT = 0; flashT = 0; slowT = 0;
  upgrades: Upgrades = { shield: 0, flash: 0, slowmo: 0 };

  clear(): void { this.shieldT = this.flashT = this.slowT = 0; }
  /** Slowmo (v5) no longer slows the world: it only pauses the tip drain (economy.drainTip). */
  get tipPaused(): boolean { return this.slowT > 0; }
  get speedMult(): number { return this.flashT > 0 ? PICKUPS.flash.speedMult : 1; }
  active(): PickupKind[] {
    const a: PickupKind[] = [];
    if (this.shieldT > 0) a.push('shield');
    if (this.flashT > 0) a.push('flash');
    if (this.slowT > 0) a.push('slowmo');
    return a;
  }
  /** Seconds a pickup lasts at the current upgrade tier. */
  duration(k: PickupKind): number {
    const tbl = k === 'shield' ? PICKUPS.shield.seconds : k === 'flash' ? PICKUPS.flash.seconds : PICKUPS.slowmo.seconds;
    return tbl[tierIdx(this.upgrades[k === 'slowmo' ? 'slowmo' : k])];
  }
  start(k: PickupKind): void {
    const d = this.duration(k);
    if (k === 'shield') this.shieldT = d; else if (k === 'flash') this.flashT = d; else this.slowT = d;
  }
  remaining(k: PickupKind): number { return k === 'shield' ? this.shieldT : k === 'flash' ? this.flashT : this.slowT; }
  /** Absorb one crash. False when no shield is up. */
  useShield(): boolean {
    if (this.shieldT <= 0) return false;
    this.shieldT = 0;
    return true;
  }
  /** Advance timers by game-time dt. Returns true on the frame Flash runs out. */
  tick(dt: number): boolean {
    this.shieldT = Math.max(0, this.shieldT - dt);
    this.slowT = Math.max(0, this.slowT - dt);
    const was = this.flashT > 0;
    this.flashT = Math.max(0, this.flashT - dt);
    return was && this.flashT === 0;
  }
}
