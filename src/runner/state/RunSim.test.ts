// P10 regression + edge cases for the run simulation (U-turn rules, turn arc input, cul-de-sacs, guide to the order's street).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OBSTACLE, ORDERS, SPAWN } from '../config/tuning';
import { back, edgeEnds, edgeState, HEADINGS, Node, step } from '../core/grid';
import { createOrder } from '../core/orders';
import { spawnSegment } from '../core/spawner';
import { Game } from '../systems/Game';
import { RunSim } from './RunSim';
import { findJunction, makeSeg, P } from './segment';

const SEED = 123;
const prevOf = (n: Node, h: (typeof HEADINGS)[number]) => step(n, back(h));
const plus = () => findJunction(SEED, { i: 0, j: 0 }, { left: true, straight: true, right: true })!;
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
function onStreet(d: number, lane: 0 | 1 | 2 = 1) {
  const sim = new RunSim(SEED); sim.obstacles = false;
  const j = plus();
  sim.teleport(prevOf(j.node, j.heading), j.heading, d, lane);
  return { sim, j };
}
function findCul(): { open: Node; closed: Node } {
  for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) for (const h of HEADINGS) {
    const a = { i, j }, b = step(a, h), st = edgeState(SEED, a, b);
    if (st.kind === 'culDeSac') return { open: st.openFrom, closed: st.openFrom.i === a.i && st.openFrom.j === a.j ? b : a };
  }
  throw new Error('no cul-de-sac near origin');
}

test('U-turn with 0 charges: pips flash, no charge spent, nothing moves', () => {
  const { sim } = onStreet(30);
  sim.charges = 0;
  const key = sim.seg.key, heading = sim.seg.heading, d = sim.d;
  sim.input('uturn');
  assert.ok(sim.pipsFlash > 0);
  assert.equal(sim.charges, 0);
  assert.equal(sim.seg.heading, heading);
  assert.equal(sim.seg.key, key);
  assert.equal(sim.pivotT, 0);
  assert.equal(sim.d, d);
});

test('U-turn: same street, one charge, speed penalty, invulnerable pivot', () => {
  const { sim } = onStreet(30);
  const key = sim.seg.key, before = sim.charges, h = sim.seg.heading;
  sim.input('uturn');
  assert.equal(sim.seg.key, key);
  assert.equal(sim.seg.heading, back(h));
  assert.equal(sim.charges, before - 1);
  assert.ok(sim.invulnT > 0 && sim.penaltyT > 0 && sim.pivotT > 0);
  sim.input('uturn'); // second double-tap inside the pivot is ignored
  assert.equal(sim.charges, before - 1);
});

test('U-turn after the commit line (turn decided) does nothing and costs nothing', () => {
  const { sim } = onStreet(P - 8);
  for (let k = 0; k < 60 && sim.turn === 'pending'; k++) sim.step(1 / 60);
  assert.notEqual(sim.turn, 'pending');
  const c = sim.charges, h = sim.seg.heading;
  sim.input('uturn');
  assert.equal(sim.charges, c);
  assert.equal(sim.seg.heading, h);
});

test('input during the turn arc: lanes stay free, a U-turn is dropped (spec v2 §3)', () => {
  const { sim, j } = onStreet(P - 30, 0);
  sim.input('left'); // inside the window: arms the left turn
  for (let k = 0; k < 300 && sim.phase !== 'arc'; k++) sim.step(1 / 60);
  assert.equal(sim.phase, 'arc');
  const charges = sim.charges;
  sim.input('right');
  assert.notEqual(sim.laneA, sim.laneB, 'lane change starts inside the arc');
  sim.buffered = null;
  sim.input('uturn');
  assert.equal(sim.buffered, null, 'U-turn is not buffered');
  for (let k = 0; k < 60 && sim.phase === 'arc'; k++) sim.step(1 / 60);
  assert.equal(sim.phase, 'run');
  assert.equal(sim.charges >= charges, true, 'no charge spent by a tap made during the arc');
  assert.notEqual(sim.seg.heading, back(j.heading));
});

test('cul-de-sac: wall only from the open end; U-turn hint inside; leaving it is a normal street', () => {
  const { open, closed } = findCul();
  const dir = HEADINGS.find((h) => step(open, h).i === closed.i && step(open, h).j === closed.j)!;
  const opts = { seed: SEED, speed: 12, dest: { i: 9, j: 9 }, visits: new Map<string, number>(), noRows: true };
  const inside = makeSeg(open, dir, opts);
  assert.equal(inside.deadEnd, true);
  assert.equal(inside.guide.move, 'back');
  const leaving = makeSeg(closed, back(dir), opts);
  assert.equal(leaving.deadEnd, false);
});

test('guide leads onto the order street: at its end node the move is a real exit with a lane', () => {
  const sim = new RunSim(SEED);
  const o = createOrder({ seed: SEED, from: { i: 0, j: 1 }, kind: 'standard', orderIndex: 0, chain: 0, nonce: 1 })!;
  sim.setOrder(o);
  const [a, b] = edgeEnds(o.edge);
  let checked = 0;
  for (const [n, other] of [[a, b], [b, a]]) for (const h of HEADINGS) {
    const prev = step(n, back(h));
    if (edgeState(SEED, prev, n).kind !== 'open' || (prev.i === other.i && prev.j === other.j)) continue;
    const seg = makeSeg(prev, h, { seed: SEED, speed: 12, dest: n, edge: o.edge, visits: new Map(), noRows: true });
    assert.notEqual(seg.guide.move, null, `no guide at order end ${n.i},${n.j} heading ${h}`);
    assert.equal(seg.blocks, 1);
    checked++;
  }
  assert.ok(checked > 0);
});

test('spawner: nothing within 25 m of a moto, edge to edge, in both directions', () => {
  let motos = 0;
  for (let seed = 1; seed < 400; seed++) {
    const r = spawnSegment({ seed, edge: { i: 1, j: 1, v: 0 }, direction: 1, visitCount: 0, speed: 14, routeLane: 1, orderIndex: 4 });
    for (const m of r.rows) if (m.kind === 'moto') {
      motos++;
      for (const o of r.rows) if (o !== m) {
        const gap = o.z > m.z ? o.z - (m.z + m.len) : m.z - (o.z + o.len);
        assert.ok(gap >= OBSTACLE.motoClear - 1e-9, `seed ${seed}: ${o.kind} ${gap.toFixed(2)} m from moto`);
      }
    }
  }
  assert.ok(motos > 20);
  assert.ok(SPAWN.emptyAfterTurn > 0);
});

test('crash during Flash: wall still kills; a new run starts without Flash or Khiên', () => {
  const sim = new RunSim(SEED), game = new Game(sim, mem());
  game.startRun('standard');
  sim.power.start('flash');
  (sim as unknown as { crash(r: string): void }).crash('wall');
  assert.equal(sim.phase, 'crashed');
  game.toMain();
  assert.ok(game.startRun('standard'));
  assert.equal(sim.power.flashT, 0);
  assert.equal(sim.power.shieldT, 0);
});

test('crash during Khiên: absorbs one obstacle crash, not a wall; second crash kills', () => {
  const sim = new RunSim(SEED), game = new Game(sim, mem());
  game.startRun('standard');
  const crash = (r: string) => (sim as unknown as { crash(r: string): void }).crash(r);
  sim.power.start('shield');
  crash('obstacle');
  assert.equal(sim.phase, 'run');
  assert.ok(sim.invulnT >= 1);
  assert.equal(sim.power.shieldT, 0);
  crash('obstacle');
  assert.equal(sim.phase, 'crashed');
  game.toMain(); game.startRun('standard');
  sim.power.start('shield');
  crash('wall');
  assert.equal(sim.phase, 'crashed', 'a wall is not absorbed');
  assert.equal(ORDERS.standard.base, 100);
});

test('U-turn cooldown: a second double-tap inside 1.2 s is queued once and fires when it ends', () => {
  const { sim } = onStreet(60);
  sim.input('uturn');
  assert.equal(sim.charges, 1);
  const key = sim.seg.key;
  sim.input('uturn'); sim.input('uturn'); // buffered once, not twice
  assert.equal(sim.uturnQueued, true); assert.ok(sim.pipsFlash > 0);
  assert.equal(sim.charges, 1); assert.equal(sim.seg.key, key);
  for (let k = 0; k < 200 && sim.charges === 1; k++) sim.step(1 / 60);
  assert.equal(sim.charges, 0, 'queued U-turn fired');
  assert.ok(sim.runTime >= 1.2 - 0.02, `fired after the cooldown (${sim.runTime.toFixed(2)} s)`);
  assert.equal(sim.uturnQueued, false);
});
test('U-turn refused in the arc / past the commit line flashes the pips and queues nothing', () => {
  const { sim } = onStreet(P - 8);
  sim.input('right');
  for (let k = 0; k < 60 && sim.turn === 'pending'; k++) sim.step(1 / 60);
  assert.notEqual(sim.turn, 'pending');
  sim.pipsFlash = 0; sim.input('uturn');
  assert.ok(sim.pipsFlash > 0); assert.equal(sim.uturnQueued, false);
});
test('turn cooldown: a U-turn right after a turn waits for the cooldown', () => {
  const { sim, j } = onStreet(P - 25);
  sim.input('left'); sim.input('left'); // two swipes from the middle: lane change, then the turn (armed mid lane-change)
  assert.equal(sim.armed, 'left');
  const key = sim.seg.key;
  for (let k = 0; k < 900 && sim.seg.key === key; k++) sim.step(1 / 60);
  assert.ok(sim.uturnCd > 0, 'cooldown running after the turn');
  const c = sim.charges; sim.input('uturn');
  assert.equal(sim.charges, c); assert.equal(sim.uturnQueued, true);
  void j;
});
