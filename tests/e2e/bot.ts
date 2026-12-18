// Headless bot harness: real RunSim + Game, 60 Hz fixed step, invariants checked every frame (P10).
import { createRequire } from 'node:module';
import { GRID, OBSTACLE, ORDERS, SPAWN, UTURN } from '../../src/runner/config/tuning';
import { edgeEnds, edgeState, exits } from '../../src/runner/core/grid';
import { dropLaneOf, dropZ, OBSTACLES, passableLanes, reachable, Row } from '../../src/runner/core/spawner';
import { RunSim } from '../../src/runner/state/RunSim';
import { HALF_W, P, Seg } from '../../src/runner/state/segment';
import { Game } from '../../src/runner/systems/Game';

const { botStep } = createRequire(import.meta.url)('./botcore.cjs') as { botStep: (sim: RunSim, k: unknown) => void };
export const BOT_K = {
  entry: HALF_W, pitch: P, motoSpeed: OBSTACLE.motoSpeed,
  exitsOf: (sim: RunSim) => exits(sim.seed, sim.seg.far, sim.seg.heading),
  dropAhead: (sim: RunSim) => {
    const o = sim.order;
    if (!o || sim.dropDone || `${o.edge.i},${o.edge.j},${o.edge.v}` !== sim.seg.key) return null;
    return { lane: dropLaneOf(o.side, sim.seg.dir), z: dropZ(o.dropS, sim.seg.dir) };
  },
  cls: Object.fromEntries(Object.entries(OBSTACLES).map(([k, v]) => [k, v.cls])),
};
export const memStorage = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

export interface BotResult {
  seed: number; delivered: number; crashes: Record<string, number>; continues: number; cancelled: number;
  frames: number; seconds: number; violations: string[]; segments: number; uturns: number; maxSpeed: number;
}

/** Spawner constraints (spec §8) for one freshly entered segment. */
export function segViolations(seg: Seg, speed: number, startZ: number, routeLane: number | null, dropZ: number | null, dropLane: number | null = null): string[] {
  const out: string[] = [];
  const rows = seg.rows as unknown as Row[];
  const zMax = GRID.segmentLength - SPAWN.emptyBeforeCommit - (seg.deadEnd ? GRID.culDeSacWallFromEnd : 0);
  rows.forEach((r, k) => {
    const where = `${seg.key}@${r.z.toFixed(1)}:${r.kind}`;
    if (passableLanes(r).length < 1) out.push(`unavoidable row ${where}`);
    if (r.z < Math.max(SPAWN.emptyAfterTurn, startZ) - 1e-6) out.push(`row inside empty start zone ${where} (startZ ${startZ})`);
    if (r.z + r.len > zMax + 1e-6) out.push(`row inside empty zone before commit/wall ${where}`);
    const prev = rows[k - 1];
    if (prev) {
      if (r.z - (prev.z + prev.len) < Math.min(SPAWN.minGapMeters, SPAWN.minGapSeconds * speed) - 1e-6) out.push(`gap too small ${where}`);
      if (!reachable(prev, r, speed)) out.push(`rows not linked by lane changes ${where}`);
    }
    if (r.kind === 'moto') for (const o of rows) if (o !== r && Math.abs(o.z - r.z) < OBSTACLE.motoClear - 1e-6 && !(o.z > r.z && o.z - r.z >= 0)) { /* handled below */ }
    if (r.kind === 'moto') for (const o of rows) {
      if (o === r) continue;
      const gapAhead = o.z - (r.z + r.len), gapBehind = r.z - (o.z + o.len);
      if ((gapAhead >= 0 && gapAhead < OBSTACLE.motoClear - 1e-6) || (gapBehind >= 0 && gapBehind < OBSTACLE.motoClear - 1e-6)) out.push(`moto too close to ${o.kind} ${where}`);
    }
    const R = ORDERS.dropClearRadius; // P11: only the drop lane is kept clear
    if (dropZ !== null && r.z < dropZ + R && r.z + r.len > dropZ - R && (dropLane === null || r.lanes.includes(dropLane as 0 | 1 | 2))) out.push(`obstacle within ±${R} m of the drop ${where}`);
  });
  const last = rows[rows.length - 1];
  if (last && routeLane !== null && !seg.deadEnd && !passableLanes(last).includes(routeLane as 0 | 1 | 2)) out.push(`route lane ${routeLane} blocked on last row ${seg.key}`);
  return out;
}

const payoutSpec = (kind: 'standard' | 'hard', tip: number, intact: boolean, chain: number): number => {
  const base = kind === 'standard' ? 100 : 180;
  const mult = [1, 1.25, 1.5, 2][Math.min(chain, 3)];
  return Math.floor((base + tip + (intact ? 40 : 0)) * mult + 0.5);
};

export interface BotOpts { orders?: number; maxSeconds?: number; kind?: 'standard' | 'hard'; chaosEvery?: number }
/** chaosEvery: force a crash every N seconds of run time to exercise crash/continue/cancel. */
export function runBot(seed: number, o: BotOpts = {}): BotResult {
  const targetOrders = o.orders ?? 3, maxSeconds = o.maxSeconds ?? 1200, kind = o.kind ?? 'standard';
  const store = memStorage();
  const sim = new RunSim(seed);
  const game = new Game(sim, store);
  game.setSeed(seed);
  const res: BotResult = { seed, delivered: 0, crashes: {}, continues: 0, cancelled: 0, frames: 0, seconds: 0, violations: [], segments: 0, uturns: 0, maxSpeed: 0 };
  const bad = (m: string) => { if (res.violations.length < 40) res.violations.push(`seed ${seed} t=${res.seconds.toFixed(1)}: ${m}`); };

  const deliver = sim.onDeliver!;
  sim.onDeliver = () => { // payout = spec formula
    const r = game.run!, before = game.save.cash;
    const exp = payoutSpec(r.order.kind, r.tip, r.intact, r.chain);
    if (r.order.kind !== 'standard' && r.order.kind !== 'hard') bad('bad order kind');
    deliver();
    if (game.save.cash - before !== exp) bad(`payout ${game.save.cash - before} != spec ${exp} (tip ${r.tip} intact ${r.intact} chain ${r.chain})`);
    res.delivered++;
  };
  const crashed = sim.onCrash!;
  sim.onCrash = (reason) => { // continue respawn = last junction passed, facing the entered street
    const node = { ...sim.seg.from }, heading = sim.seg.heading;
    crashed(reason);
    res.crashes[reason] = (res.crashes[reason] ?? 0) + 1;
    const p = game.save.pending;
    if (p && (p.respawnNode.i !== node.i || p.respawnNode.j !== node.j || p.respawnHeading !== heading)) bad(`pending respawn ${JSON.stringify(p.respawnNode)}/${p.respawnHeading} != ${JSON.stringify(node)}/${heading}`);
  };

  const start = () => {
    if (!game.startRun(kind)) bad('no ticket to start');
    const o = game.run!.order;
    const [a, b] = edgeEnds(o.edge);
    if (edgeState(seed, a, b).kind !== 'open') bad(`order targets a non-open edge ${JSON.stringify(o.edge)}`);
  };
  start();
  let lastSeg: Seg | null = null;
  const dt = 1 / 60;
  const maxFrames = maxSeconds * 60;
  let lastCharges = sim.charges, nextChaos = o.chaosEvery ?? Infinity;
  while (res.delivered < targetOrders && res.frames < maxFrames) {
    if (game.screen === 'crash') { // stamp -> main -> Tiếp tục đơn (or fresh order after a cancel)
      game.toMain();
      const p = game.save.pending;
      if (p) {
        const tipBefore = p.tip, used = p.continuesUsed;
        game.startPending();
        res.continues++;
        const s = sim.seg;
        if (s.from.i !== p.respawnNode.i || s.from.j !== p.respawnNode.j || s.heading !== p.respawnHeading) bad('continue did not spawn at the respawn node/heading');
        if (sim.charges !== 1) bad(`continue charges ${sim.charges} != 1`);
        if (game.run!.tip !== tipBefore * 0.5 || game.run!.intact || game.run!.chain !== 0 || game.run!.continuesUsed !== used + 1) bad('continue rule broken');
        if (sim.laneA !== 1 || sim.power.active().length) bad('continue lane/pickups not reset');
      } else { res.cancelled++; start(); }
      lastSeg = null; continue;
    }
    if (sim.seg !== lastSeg) {
      lastSeg = sim.seg; res.segments++;
      const o = sim.order, drop = o && o.edge && `${o.edge.i},${o.edge.j},${o.edge.v}` === sim.seg.key ? (sim.seg.dir > 0 ? o.dropS : GRID.segmentLength - o.dropS) : null;
      const startZ = sim.d - HALF_W > 1 ? sim.d - HALF_W + 10 : 0; // continue / u-turn respawn ahead of the courier
      for (const v of segViolations(sim.seg, sim.speed, startZ, sim.seg.guide.lane, drop, drop !== null && o ? dropLaneOf(o.side, sim.seg.dir) : null)) bad(v);
      if (!sim.seg.rows.length && sim.obstacles && sim.runTime > 5) { /* empty segments are legal */ }
    }
    if (res.seconds >= nextChaos && sim.phase === 'run') { nextChaos = res.seconds + (o.chaosEvery ?? Infinity); sim.phase = 'crashed'; sim.onCrash!('obstacle'); continue; }
    botStep(sim, BOT_K);
    sim.step(dt); game.tick(dt);
    res.frames++; res.seconds += dt;
    if (!(Number.isFinite(sim.x) && Number.isFinite(sim.z) && Number.isFinite(sim.y) && Number.isFinite(sim.speed))) { bad('non-finite sim state'); break; }
    if (sim.laneA < 0 || sim.laneA > 2 || sim.laneB < 0 || sim.laneB > 2) bad('lane out of range');
    if (sim.charges < 0 || sim.charges > UTURN.maxCharges) bad(`charges ${sim.charges}`);
    if (sim.charges < lastCharges && sim.pivotT > 0) res.uturns++;
    lastCharges = sim.charges;
    res.maxSpeed = Math.max(res.maxSpeed, sim.speed);
    if (game.run && (game.run.tip < 0 || game.run.tip > ORDERS.hard.tip + 1e-6)) bad(`tip out of range ${game.run.tip}`);
    if (game.save.cash < 0 || !Number.isInteger(game.save.cash)) bad(`cash not a non-negative integer ${game.save.cash}`);
  }
  if (res.delivered < targetOrders) bad(`only ${res.delivered}/${targetOrders} delivered in ${maxSeconds}s`);
  return res;
}
