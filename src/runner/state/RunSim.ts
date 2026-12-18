// Per-frame run simulation (plain TS, no React, no three). step() allocates nothing; segment changes do.
import { CAMERA, FEEL, GRID, OBSTACLE, PICKUPS, PLAYER, SPAWN, TURN, UTURN } from '../config/tuning';
import { back, edgeEnds, edgeKey, Heading, Node, step } from '../core/grid';
import type { Order } from '../core/orders';
import { PickupKind, turnWindow } from '../core/spawner';
import { distanceBlocks } from '../core/router';
import { checkDrop, checkPickups } from '../systems/events';
import { Powerups } from '../systems/powerups';
import { collectCoins } from '../core/coins';
import { checkCollision, culDeSacWallZ, hitsWall, PlayerBody, resolveGraze } from '../core/collision';
import { speedAt } from '../core/speed';
import { Lane, Side } from '../core/turns';
import { flashSteer, releaseTurnBuffer, turnSwipe } from './junctionInput';
import { blocksTo, commitTurn, FWD, guideAt, HALF_W, headingYaw, makeSeg, P, RIGHT, Seg } from './segment';
import { TurnArc } from './turnArc';

export type Action = 'left' | 'right' | 'jump' | 'slide' | 'uturn';
export type CrashReason = 'obstacle' | 'wall' | 'graze';
export const COMMIT_D = P - TURN.commitBeforeCenter; // distance from the segment's start node centre
const ENTRY_D = HALF_W; // street starts at the edge of the junction square
const ARC_D = P - TURN.arcRadius; // the arc starts here (after the commit line)
const ease = (t: number): number => t * t * (3 - 2 * t);
const G = (8 * PLAYER.jumpApex) / (PLAYER.jumpAirSeconds * PLAYER.jumpAirSeconds);
const V0 = (4 * PLAYER.jumpApex) / PLAYER.jumpAirSeconds;
const TEST_DEST: readonly [number, number][] = [[3, -3], [-2, -4], [-4, 2], [3, 3]];

export class RunSim {
  seed: number;
  seg!: Seg;
  next: Seg | null = null; // known after the commit line
  turn: 'pending' | 'straight' | 'left' | 'right' | 'crash' = 'pending';
  phase: 'run' | 'arc' | 'crashed' = 'run';
  crashReason: CrashReason | null = null;
  d = 0; time = 0; runTime = 0; speed = 0;
  laneA: Lane = 1; laneB: Lane = 1; laneT = 0; laneDir: 1 | -1 = 1;
  y = 0; vy = 0; airborne = false; slideT = 0; fastFall = false;
  justJumped = false; justLanded = false; private jumpPulse = false; // jump input lands between steps: shown for one step
  charges: number = UTURN.startCharges; junctions = 0;
  penaltyT = 0; invulnT = 0; pivotT = 0; graceT = 0; shakeT = 0; lastGrazeAt: number | null = null;
  buffered: Action | null = null;
  armed: Side | null = null; // v2 §3: turn chosen for the junction ahead (blinker)
  turnBuffer: Side | null = null; // turn swipe made in the air / mid-slide inside the window
  pipsFlash = 0; // U-turn pips flash when a double-tap is refused (no charge, arc, past the commit line, cooldown)
  uturnCd = 0; uturnQueued = false; // hidden cooldown after any U-turn or turn; one double-tap is queued during it
  dest: Node = { i: 0, j: 0 }; destIdx = 0;
  /** Bumped when segments change (scene rebuilds pieces/obstacles). */
  version = 0;
  obstacles = true;
  idle = false; // main screen: courier stands at the corner, nothing moves
  tier = 0; // difficulty tier of the active order (spawner + speed)
  power = new Powerups();
  order: Order | null = null;
  dropDone = false;
  toss: { seg: Seg; z: number; lane: number; age: number } | null = null; // parcel toss toward the door after a delivery
  onDeliver: (() => void) | null = null;
  onPickup: ((k: PickupKind) => void) | null = null;
  onShield: (() => void) | null = null;
  onCoin: ((n: number) => void) | null = null;
  onGraze: (() => void) | null = null;
  // Outputs, world space
  x = 0; z = 0; yaw = 0; travelYaw = 0; yawRate = 0; lat = 0; latVel = 0; // yawRate signed (rad/s), latVel m/s (+ right)
  onCrash: ((r: CrashReason) => void) | null = null;
  readonly visits = new Map<string, number>();
  readonly arc = new TurnArc();
  private body: PlayerBody = { z: 0, laneFrom: 1, laneTo: 1, t: 0, y: 0, sliding: false };

  constructor(seed: number) { this.seed = seed; this.reset(); }

  reset(start: Node = { i: 0, j: 1 }, heading: Heading = 'N', opts: { charges?: number } = {}): void {
    this.power.clear(); this.dropDone = false; this.toss = null; this.phase = 'run'; this.crashReason = null; this.runTime = 0; this.time = 0;
    this.laneA = this.laneB = 1; this.laneT = 0; this.y = 0; this.vy = 0; this.airborne = false; this.slideT = 0;
    this.charges = opts.charges ?? UTURN.startCharges; this.junctions = 0; this.penaltyT = this.invulnT = this.pivotT = this.graceT = this.shakeT = 0;
    this.lastGrazeAt = null; this.buffered = null; this.uturnCd = 0; this.uturnQueued = false; this.armed = this.turnBuffer = null; this.destIdx = 0; this.visits.clear();
    this.speed = speedAt(0, this.tier);
    this.dest = this.pickDest(start);
    this.enter(start, heading, ENTRY_D, this.speed * SPAWN.firstSecondsClear);
  }

  /** Nearest end of the order's street (BFS), or a test destination when no order is active. */
  private pickDest(from: Node): Node {
    if (!this.order) return this.destFrom(from);
    const [a, b] = edgeEnds(this.order.edge);
    return distanceBlocks(this.seed, from, a) <= distanceBlocks(this.seed, from, b) ? a : b;
  }
  /** Set (or clear) the active order: guide, distance and obstacle-free drop zone follow it. */
  setOrder(o: Order | null): void {
    this.order = o; this.dropDone = false;
    if (!this.seg) return;
    this.dest = this.pickDest(this.seg.far);
    for (const sg of [this.seg, this.next]) if (sg) {
      if (!sg.deadEnd) sg.guide = guideAt(this.seed, sg.far, sg.heading, this.dest, o?.edge ?? null);
      sg.blocks = blocksTo(this.seed, sg.far, this.dest, o?.edge ?? null);
    }
    this.version++;
  }
  private destFrom(n: Node): Node {
    const o = TEST_DEST[this.destIdx++ % TEST_DEST.length];
    return { i: n.i + o[0], j: n.j + o[1] };
  }
  private segOpts(startZ?: number) {
    const drop = this.order ? { key: edgeKey(this.order.edge), dropS: this.order.dropS, side: this.order.side } : null;
    return { seed: this.seed, speed: this.speed, dest: this.dest, edge: this.order?.edge ?? null, visits: this.visits, startZ, noRows: !this.obstacles, tier: this.tier, drop, active: this.power.active() };
  }
  /** Enter a segment at distance d from its start node. */
  enter(from: Node, heading: Heading, d: number, startZ?: number, seg?: Seg): void {
    if (!this.order && from.i === this.dest.i && from.j === this.dest.j) this.dest = this.destFrom(from);
    else if (this.order) this.dest = this.pickDest(from);
    this.seg = seg ?? makeSeg(from, heading, this.segOpts(startZ));
    this.next = null; this.turn = 'pending'; this.armed = this.turnBuffer = null; this.d = d; this.version++;
  }

  input(a: Action): void {
    if (this.phase === 'crashed') return;
    if (a === 'uturn') return this.inputUturn();
    if ((a === 'left' || a === 'right') && this.phase === 'run' && this.turn === 'pending' && !turnSwipe(this, a)) return;
    if (!this.apply(a)) this.buffered = a;
  }
  get toCommit(): number { return COMMIT_D - this.d; }
  /** Late grace in metres: the commit is deferred this far past the commit line (never beyond where the arc starts). */
  get graceM(): number { return Math.min(this.speed * TURN.lateGraceSeconds, ARC_D - COMMIT_D - 0.05); }
  get window(): number { return turnWindow(this.speed); }
  /** Try an action now; false = buffer it. */
  private apply(a: Action): boolean {
    switch (a) {
      case 'left': case 'right': {
        if (this.laneA !== this.laneB) return false;
        const to = this.laneA + (a === 'left' ? -1 : 1);
        if (to < 0 || to > 2) return true;
        this.laneB = to as Lane; this.laneT = 0; this.laneDir = 1; return true;
      }
      case 'jump':
        if (this.airborne) return false;
        this.slideT = 0; this.airborne = true; this.vy = V0; this.jumpPulse = true; return true;
      case 'slide':
        if (this.airborne) { this.fastFall = true; this.vy = Math.min(this.vy, -FEEL.fastFallSpeed); return true; }
        if (this.slideT > 0) return false;
        this.slideT = PLAYER.slideSeconds; return true;
      case 'uturn': return this.uTurn();
    }
  }

  /** Double-tap: only fires on a clear street; refused attempts flash the pips, a cooldown one is queued once. */
  private inputUturn(): void {
    if (this.uturnCd > 0 && this.phase === 'run' && this.turn === 'pending') { this.uturnQueued = true; this.pipsFlash = 0.35; return; }
    if (!this.canUturn()) { this.pipsFlash = 0.6; return; }
    this.uTurn();
  }
  private canUturn(): boolean {
    return this.phase === 'run' && this.turn === 'pending' && this.uturnCd <= 0 && this.pivotT <= 0 && this.d >= ENTRY_D && this.charges > 0;
  }
  private uTurn(): boolean {
    this.uturnCd = UTURN.cooldownSeconds;
    this.charges--;
    const h = back(this.seg.heading);
    const from = this.seg.far;
    const d = P - this.d;
    this.laneA = (2 - this.laneA) as Lane; this.laneB = (2 - this.laneB) as Lane;
    this.enter(from, h, d, d - ENTRY_D + SPAWN.uTurnRespawnAhead);
    this.penaltyT = UTURN.penaltySeconds; this.invulnT = UTURN.invulnSeconds; this.pivotT = FEEL.pivotSeconds;
    return true;
  }

  get sliding(): boolean { return this.slideT > 0 && !this.airborne; }
  get laneNow(): Lane { return (this.laneT > 0.5 ? this.laneB : this.laneA) as Lane; }

  step(dt: number): void {
    this.justJumped = this.jumpPulse; this.jumpPulse = false; this.justLanded = false;
    if (this.phase === 'crashed' || this.idle) { this.yawRate = 0; if (this.idle) this.place(); return; }
    this.time += dt; this.runTime += dt;
    this.penaltyT = Math.max(0, this.penaltyT - dt); this.invulnT = Math.max(0, this.invulnT - dt);
    this.pivotT = Math.max(0, this.pivotT - dt); this.uturnCd = Math.max(0, this.uturnCd - dt); this.graceT = Math.max(0, this.graceT - dt);
    this.shakeT = Math.max(0, this.shakeT - dt); this.pipsFlash = Math.max(0, this.pipsFlash - dt);
    if (this.power.tick(dt)) this.invulnT = Math.max(this.invulnT, PICKUPS.flash.graceSeconds);
    this.speed = speedAt(this.runTime, this.tier) * (this.penaltyT > 0 ? 1 - UTURN.speedPenalty : 1) * this.power.speedMult;
    if (this.buffered && this.apply(this.buffered)) this.buffered = null;
    if (this.uturnQueued && this.uturnCd <= 0) { this.uturnQueued = false; if (this.canUturn()) this.uTurn(); else this.pipsFlash = 0.6; }
    const lat0 = this.lat;
    this.stepLane(dt);
    this.stepVertical(dt);
    releaseTurnBuffer(this);
    const prevYaw = this.yaw;
    if (this.phase === 'arc') this.stepArc(dt); else this.stepStreet(dt);
    if ((this.phase as string) === 'crashed') return;
    let dy = this.yaw - prevYaw;
    if (dy > Math.PI) dy -= 2 * Math.PI; else if (dy < -Math.PI) dy += 2 * Math.PI;
    this.yawRate = dt > 0 ? dy / dt : 0;
    this.latVel = dt > 0 && this.phase === 'run' ? (this.lat - lat0) / dt : this.latVel;
  }

  private stepLane(dt: number): void {
    if (this.laneA === this.laneB) return;
    this.laneT += (this.laneDir * dt) / FEEL.laneLerpSeconds;
    if (this.laneT >= 1) { this.laneA = this.laneB; this.laneT = 0; }
    else if (this.laneT <= 0) { this.laneB = this.laneA; this.laneT = 0; this.laneDir = 1; }
  }
  private stepVertical(dt: number): void {
    if (this.slideT > 0 && !this.airborne) this.slideT -= dt;
    if (!this.airborne) return;
    this.vy -= G * dt; this.y += this.vy * dt;
    if (this.y <= 0) {
      this.y = 0; this.vy = 0; this.airborne = false; this.justLanded = true;
      if (this.fastFall) { this.fastFall = false; this.slideT = PLAYER.slideSeconds; }
    }
  }

  private stepStreet(dt: number): void {
    this.d += this.speed * dt;
    const rows = this.seg.rows;
    for (let k = 0; k < rows.length; k++) if (rows[k].moving) rows[k].z -= OBSTACLE.motoSpeed * dt;
    if (this.power.flashT > 0 && this.turn === 'pending') flashSteer(this);
    if (this.turn === 'pending' && this.d >= COMMIT_D + this.graceM) this.commit();
    if ((this.turn === 'left' || this.turn === 'right') && this.d >= ARC_D) return this.startArc();
    if (this.seg.deadEnd && hitsWall(this.d - ENTRY_D, culDeSacWallZ())) return this.crash('wall');
    if (this.turn === 'crash' && hitsWall(this.d, P + HALF_W)) return this.crash('wall');
    if (this.turn === 'straight' && this.d >= P) {
      const nx = this.next!;
      this.junctionPassed();
      this.enter(nx.from, nx.heading, this.d - P, undefined, nx);
    }
    this.collide();
    this.place();
    checkDrop(this);
    checkPickups(this);
    const got = collectCoins(this.seg.coins, this.d - ENTRY_D, this.lat);
    if (got) this.onCoin?.(got);
  }

  private commit(): void {
    const { result, heading } = commitTurn(this.seed, this.seg, this.armed);
    this.turn = result; this.turnBuffer = null;
    if (result === 'left' || result === 'right') this.uturnCd = UTURN.cooldownSeconds;
    if (result === 'crash') return;
    this.next = makeSeg(this.seg.far, heading, this.segOpts());
    this.version++;
  }
  private startArc(): void {
    const h = this.seg.heading;
    this.arc.start(this.seg.far.i * P, this.seg.far.j * P, FWD[h], RIGHT[h], this.turn === 'right' ? 1 : -1, this.speed);
    this.phase = 'arc';
    this.arc.place(this.latNow());
  }
  private stepArc(dt: number): void {
    const a = this.arc;
    const left = a.step(dt, this.latNow());
    this.x = a.x; this.z = a.z; this.travelYaw = a.travelYaw; this.yaw = a.bodyYaw; this.lat = this.latNow();
    if (left < 0) return;
    const nx = this.next!;
    this.phase = 'run';
    this.junctionPassed();
    this.enter(nx.from, nx.heading, TURN.arcRadius + left * this.speed, undefined, nx);
    this.place();
  }

  private junctionPassed(): void {
    this.junctions++;
    if (this.junctions % UTURN.junctionsPerCharge === 0) this.charges = Math.min(UTURN.maxCharges, this.charges + 1);
  }

  private latNow(): number {
    const t = this.laneT;
    return (this.laneA + (this.laneB - this.laneA) * t - 1) * GRID.laneWidth;
  }

  private collide(): void {
    if (!this.obstacles || this.invulnT > 0 || this.power.flashT > 0) return;
    const b = this.body;
    b.z = this.d - ENTRY_D; b.laneFrom = this.laneA; b.laneTo = this.laneB; b.t = this.laneT;
    b.y = this.y; b.sliding = this.sliding;
    const res = checkCollision(b, this.seg.rows);
    if (res === 'crash') return this.crash('obstacle');
    if (res !== 'graze' || this.graceT > 0) return;
    if (resolveGraze(this.lastGrazeAt, this.time) === 'crash') return this.crash('graze');
    this.lastGrazeAt = this.time; this.graceT = FEEL.grazeCooldown; this.shakeT = CAMERA.shakeSeconds;
    this.laneDir = -1; // bounce back to the lane we came from
    this.onGraze?.();
  }

  /** Shield: the obstacle in front is knocked away, then 1 s of invulnerability. */
  private absorb(): void {
    const z = this.d - ENTRY_D;
    for (const r of this.seg.rows) if (z >= r.z - 1.2 && z <= r.z + r.len + 1.2) r.lanes = [];
    this.invulnT = PICKUPS.shield.invulnSeconds; this.version++;
    this.onShield?.();
  }
  private crash(r: CrashReason): void {
    if (r !== 'wall' && this.power.useShield()) return this.absorb();
    this.phase = 'crashed'; this.crashReason = r; this.buffered = null;
    this.onCrash?.(r);
  }

  /** World position from segment coordinates. */
  private place(): void {
    const s = this.seg, f = FWD[s.heading], r = RIGHT[s.heading];
    this.lat = this.latNow();
    this.x = s.from.i * P + f.x * this.d + r.x * this.lat;
    this.z = s.from.j * P + f.z * this.d + r.z * this.lat;
    this.travelYaw = headingYaw(s.heading);
    this.yaw = this.travelYaw + (this.pivotT > 0 ? Math.PI * ease(this.pivotT / FEEL.pivotSeconds) : 0);
  }

  /** Test hook: put the courier at distance d along the street from `from` toward `heading`. */
  teleport(from: Node, heading: Heading, d: number, lane: Lane = 1): void {
    this.phase = 'run'; this.crashReason = null; this.laneA = this.laneB = lane; this.laneT = 0;
    this.y = 0; this.vy = 0; this.airborne = false; this.slideT = 0; this.buffered = null;
    this.enter(from, heading, d, d - ENTRY_D + 10);
    this.place();
  }
  /** Next node straight ahead (for tests). */
  get ahead(): Node { return step(this.seg.from, this.seg.heading); }
}
