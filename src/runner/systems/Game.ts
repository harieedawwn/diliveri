// Delivery loop and meta rules (spec §2, §7, §11–§14): orders, tip, chain, payout, crash/continue, shop, save.
// Pure TS (no React/three): the UI reads `view()`; RunSim reports events through callbacks.
import { CONTINUE, PICKUPS } from '../config/tuning';
import { applyContinue, applyGraze, chainMultiplier, coinCash, drainTip, nextChain, OrderKind, payout } from '../core/economy';
import { Heading, Node } from '../core/grid';
import { createOrder, createTickets, difficultyTier, Order } from '../core/orders';
import { freshSave, loadSave, MinimapPos, Save, writeSave } from '../core/save';
import type { CrashReason, RunSim } from '../state/RunSim';
import type { EndRunView, GameView, HudSnapshot, LastRunView, PendingView, Tab } from '../state/store';

type Publish = (p: Partial<GameView> & { endRun?: EndRunView | null }) => void;

export interface RunState {
  order: Order; tip: number; intact: boolean; continuesUsed: number; chain: number; orderIdx: number; runCash: number; delivered: number;
  orderCash: number; coinCash: number; bestMult: number;
}
export type Sfx = (e: 'pickup' | 'deliver' | 'crash' | 'graze' | 'button' | 'jump' | 'land' | 'swipe' | 'slide' | 'tick') => void;
type Storage = Parameters<typeof loadSave>[0];
const COURIERS = ['female', 'male'] as const;
const FRESH = { orderCash: 0, coinCash: 0, bestMult: 1 };

export class Game {
  save: Save;
  tickets: { standard: Order | null; hard: Order | null } = { standard: null, hard: null };
  run: RunState | null = null;
  screen: GameView['screen'] = 'main';
  /** World-time multiplier for the minimap hold (spec v2 §6); the scene multiplies its frame dt by this. */
  timeScale = 1;
  cancelled = false; crashReason: CrashReason | null = null;
  stamp: { amount: number; mult: number; key: number } | null = null;
  /** Last finished run (receipt on the main screen); kept in memory only. */
  lastRun: LastRunView | null = null;
  private nonce = 0; private stampKey = 0; private endKey = 0;

  constructor(readonly sim: RunSim, private storage?: Storage, readonly sfx: Sfx = () => {}, private publish: Publish = () => {}) {
    this.save = storage === undefined ? loadSave() : loadSave(storage);
    sim.power.upgrades = this.save.upgrades;
    sim.onCrash = (r) => this.crashed(r);
    sim.onDeliver = () => this.delivered();
    sim.onGraze = () => this.grazed();
    sim.onPickup = () => this.sfx('pickup');
    sim.onCoin = (n) => this.coined(n);
    this.toMain();
  }

  /** Seed the city (the ?seed= param wins over the saved seed for this session). */
  setSeed(seed: number): void { this.save.seed = seed; this.sim.seed = seed; this.toMain(); }
  private persist(): void { writeSave(this.save, this.storage); }
  private newTickets(): void {
    this.nonce++;
    this.tickets = createTickets(this.save.seed, this.save.lastNode, this.nonce, 0, 0);
  }

  /** Show the main screen: courier idles at the corner where the last run ended. */
  toMain(): void {
    const sim = this.sim, s = this.save;
    this.screen = 'main'; this.run = null; this.timeScale = 1; sim.seed = s.seed;
    sim.obstacles = false; sim.tier = 0; sim.setOrder(null);
    sim.reset(s.lastNode, s.lastHeading); sim.idle = true;
    this.newTickets();
    this.emit();
  }
  private begin(node: Node, heading: Heading, charges?: number): void {
    const r = this.run!, sim = this.sim;
    sim.idle = false; sim.obstacles = true; sim.tier = difficultyTier(r.order.kind, r.orderIdx);
    sim.setOrder(r.order);
    sim.reset(node, heading, { charges });
    this.screen = 'run'; this.cancelled = false; this.crashReason = null; this.stamp = null;
    this.emit();
  }
  startRun(kind: OrderKind): boolean {
    const order = this.tickets[kind];
    if (!order) return false;
    this.run = { order, tip: order.tipMax, intact: true, continuesUsed: 0, chain: 0, orderIdx: 0, runCash: 0, delivered: 0, ...FRESH };
    delete this.save.pending; this.persist();
    this.begin(this.save.lastNode, this.save.lastHeading);
    return true;
  }
  /** Tiếp tục đơn: respawn at the last junction passed, tip x 0.5, intact lost, chain reset, 1 U-turn charge. */
  startPending(): boolean {
    const p = this.save.pending;
    if (!p) return false;
    const m = applyContinue({ tip: p.tip, intact: true, chain: 0, continuesUsed: p.continuesUsed });
    if (!m) return false;
    this.run = { order: p.order, tip: m.tip, intact: m.intact, continuesUsed: m.continuesUsed, chain: m.chain, orderIdx: 0, runCash: 0, delivered: 0, ...FRESH };
    this.save.lastNode = p.respawnNode; this.save.lastHeading = p.respawnHeading;
    this.persist();
    this.begin(p.respawnNode, p.respawnHeading, CONTINUE.uTurnCharges);
    return true;
  }
  /** Đơn mới: drop the pending order, no penalty. */
  dropPending(): void { delete this.save.pending; this.persist(); this.newTickets(); this.emit(); }

  /** Per frame (real seconds): tip drains; Slowmo freezes it. */
  tick(dt: number): void {
    const r = this.run;
    if (!r || this.screen !== 'run') return;
    r.tip = drainTip(r.tip, r.order.kind, r.order.trait, dt, this.sim.power.slowT > 0);
  }
  private coined(n: number): void {
    const r = this.run;
    if (!r) return;
    const c = coinCash(n);
    this.save.cash += c; r.runCash += c; r.coinCash += c;
    this.sfx('pickup');
  }
  private grazed(): void {
    const r = this.run;
    if (!r) return;
    const m = applyGraze({ tip: r.tip, intact: r.intact, chain: r.chain, continuesUsed: r.continuesUsed }, r.order.trait);
    r.tip = m.tip; r.intact = m.intact;
    this.sfx('graze');
  }

  delivered(): void {
    const r = this.run, sim = this.sim;
    if (!r) return;
    const amount = payout(r.order.kind, r.tip, r.intact, r.chain), mult = chainMultiplier(r.chain);
    this.save.cash += amount; r.runCash += amount; r.orderCash += amount; r.delivered++; r.bestMult = Math.max(r.bestMult, mult);
    const b = this.save.best;
    b.delivered++; b.runCash = Math.max(b.runCash, r.runCash); b.chain = Math.max(b.chain, r.chain + 1);
    this.save.lastNode = sim.seg.from; this.save.lastHeading = sim.seg.heading;
    delete this.save.pending;
    this.stamp = { amount, mult, key: ++this.stampKey };
    r.chain = nextChain(r.chain); r.orderIdx++;
    let next: Order | null = null;
    for (let k = 0; k < 6 && !next; k++) {
      next = createOrder({ seed: this.save.seed, from: sim.seg.far, kind: 'standard', orderIndex: r.orderIdx, chain: r.chain, nonce: ++this.nonce });
    }
    this.sfx('deliver'); this.persist();
    if (!next) { this.keepLastRun(r); this.screen = 'main'; this.toMain(); return; }
    r.order = next; r.tip = next.tipMax; r.intact = true; r.continuesUsed = 0;
    sim.tier = difficultyTier('standard', r.orderIdx);
    sim.setOrder(next);
    this.emit();
  }

  crashed(reason: CrashReason): void {
    const r = this.run, sim = this.sim;
    this.sfx('crash');
    this.crashReason = reason; this.screen = 'crash'; this.cancelled = false;
    if (r) {
      const node = sim.seg.from, heading = sim.seg.heading;
      this.save.lastNode = node; this.save.lastHeading = heading;
      if (r.continuesUsed >= CONTINUE.maxPerOrder) { delete this.save.pending; this.cancelled = true; }
      else this.save.pending = { order: r.order, tip: r.tip, continuesUsed: r.continuesUsed, respawnNode: node, respawnHeading: heading };
      this.save.best.runCash = Math.max(this.save.best.runCash, r.runCash);
      this.keepLastRun(r);
    }
    const earned = r ? r.runCash : 0;
    this.run = null; this.persist();
    this.emit();
    this.publish({ endRun: { before: this.save.cash - earned, earned, key: ++this.endKey } });
  }
  private keepLastRun(r: RunState): void {
    this.lastRun = { delivered: r.delivered, orderCash: r.orderCash, coinCash: r.coinCash, bestMult: r.bestMult, earned: r.runCash };
  }
  /** Test/QA hook: crash right now. */
  forceCrash(reason: CrashReason = 'obstacle'): void { this.sim.phase = 'crashed'; this.crashed(reason); }

  // Shop (§13)
  upgradePrice(k: keyof Save['upgrades']): number | null {
    const t = this.save.upgrades[k];
    return t >= PICKUPS.upgradePrices.length ? null : PICKUPS.upgradePrices[t];
  }
  buyUpgrade(k: keyof Save['upgrades']): boolean {
    const price = this.upgradePrice(k);
    if (price === null || this.save.cash < price) return false;
    this.save.cash -= price; this.save.upgrades[k]++;
    this.persist(); this.emit(); return true;
  }
  /** Both couriers are free (v2): the choice is saved and the scene swaps the rig. */
  selectCourier(c: (typeof COURIERS)[number]): void {
    this.save.couriers.selected = c; this.persist(); this.emit();
  }
  setMinimapPos(p: MinimapPos): void { this.save.settings.minimap = p; this.persist(); this.emit(); }
  /** Dock tabs (main screen, orders, courier picker, upgrades, settings). Only from the menus, never mid-run. */
  openTab(t: Tab): void { if (this.screen === 'run') return; this.screen = t; this.emit(); }
  resetSave(): void { this.save = freshSave(this.save.seed); this.sim.power.upgrades = this.save.upgrades; this.persist(); this.toMain(); }

  pendingView(): PendingView | null {
    const p = this.save.pending;
    return p ? { order: p.order, tip: p.tip, continuesLeft: Math.max(0, CONTINUE.maxPerOrder - p.continuesUsed) } : null;
  }
  emit(): void {
    const s = this.save;
    this.publish({
      screen: this.screen, cash: s.cash, tickets: this.tickets, pending: this.pendingView(), courier: s.couriers.selected,
      minimapPos: s.settings.minimap, upgrades: { ...s.upgrades }, stamp: this.stamp, lastRun: this.lastRun,
    });
  }
  /** Fill the run part of the HUD snapshot (called a few times per second). */
  hud(h: HudSnapshot): HudSnapshot {
    const r = this.run, p = this.sim.power;
    if (r) {
      h.tip = r.tip; h.tipMax = r.order.tipMax; h.kind = r.order.kind; h.trait = r.order.trait;
      h.chain = r.chain; h.mult = chainMultiplier(r.chain); h.runCash = r.runCash;
    }
    h.cash = this.save.cash;
    h.shield = p.shieldT; h.flash = p.flashT; h.slow = p.slowT;
    h.shieldMax = p.duration('shield'); h.flashMax = p.duration('flash'); h.slowMax = p.duration('slowmo');
    return h;
  }
}
