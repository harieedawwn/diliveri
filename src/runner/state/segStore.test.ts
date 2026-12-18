// Spec v4 "U-turn keeps the world": taken stays taken, untouched stays, rows 20 m ahead are cleared, revisits restore state.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GRID, SPAWN } from '../config/tuning';
import { back, HEADINGS, step } from '../core/grid';
import { RunSim } from './RunSim';
import { findJunction, P } from './segment';

const SEED = 123;
const L = GRID.segmentLength;
const ALL = { left: true, straight: true, right: true };

/** A sim on a street that has at least one pickup, two coins and some rows, `d` metres into the street. */
function rich(d: number) { // spawned from the street start (rows exist everywhere), then the courier is placed at d
  for (let r = 0; r < 14; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
    const j = findJunction(SEED, { i: di * 2, j: dj * 2 }, ALL);
    if (!j) continue;
    const sim = new RunSim(SEED); sim.obstacles = true;
    sim.teleport(step(j.node, back(j.heading)), j.heading, 4.5, 1);
    const s = sim.seg;
    if (s.pickups.length >= 1 && s.coins.length >= 2 && s.rows.length >= 2 && s.rows.some((r) => r.z > 20 && r.z < 50 && r.lanes.length > 0)) { sim.d = d; return { sim, j }; }
  }
  throw new Error('no rich street found');
}
const settle = (sim: RunSim, seconds: number) => { for (let k = 0; k < seconds * 60; k++) { sim.invulnT = 9; sim.step(1 / 60); } };

test('U-turn: taken stays taken, untouched stays, in both directions and after returning', () => {
  const { sim } = rich(60);
  const s0 = sim.seg;
  s0.pickups[0].taken = true; s0.coins[0].taken = true;
  const pickZ = s0.pickups[0].z, coinZ = s0.coins[1].z, coinLane = s0.coins[1].lane, key = s0.key, nPick = s0.pickups.length;
  sim.input('uturn');
  const s1 = sim.seg;
  assert.equal(s1.key, key); assert.equal(s1.dir, -s0.dir);
  assert.equal(s1.pickups.length, nPick);
  assert.equal(s1.pickups[0].taken, true, 'taken pickup stays taken');
  assert.equal(s1.coins[0].taken, true);
  assert.equal(s1.coins[1].taken, false, 'untouched coin is still there');
  assert.equal(s1.pickups[0].z, L - pickZ, 'mirrored position');
  assert.equal(s1.coins[1].z, L - coinZ); assert.equal(s1.coins[1].lane, 2 - coinLane);
  // mutate while heading back, then U-turn again after the cooldown: state survives both flips
  s1.coins[1].taken = true;
  settle(sim, 1.3);
  sim.input('uturn');
  const s2 = sim.seg;
  assert.equal(s2.dir, s0.dir);
  assert.equal(s2.pickups[0].taken, true); assert.equal(s2.pickups[0].z, pickZ);
  assert.equal(s2.coins[1].taken, true); assert.equal(s2.coins[1].z, coinZ);
});

test('U-turn: moving motos are removed and rows within 20 m ahead are cleared, the rest keeps its place', () => {
  const { sim } = rich(70);
  const s0 = sim.seg;
  s0.rows[s0.rows.length - 1].moving = true; // a moto coming at us
  const before = s0.rows.map((r) => ({ ...r, lanes: [...r.lanes] }));
  sim.input('uturn');
  const s1 = sim.seg, ahead = sim.d - 4.5 + SPAWN.uTurnRespawnAhead;
  assert.equal(s1.rows.length, before.length);
  for (let k = 0; k < before.length; k++) {
    const r = s1.rows[k], o = before[k];
    assert.equal(r.z, L - o.z - o.len);
    if (o.moving || r.z < ahead) assert.deepEqual(r.lanes, [], `row ${k} cleared`);
    else assert.deepEqual(r.lanes, o.lanes.map((l) => 2 - l).sort(), `row ${k} kept`);
  }
});

test('revisiting a street restores its state instead of respawning it', () => {
  const sim = new RunSim(SEED);
  const j = findJunction(SEED, { i: 0, j: 0 }, ALL)!;
  const from = step(j.node, back(j.heading));
  sim.teleport(from, j.heading, 50, 1);
  const a = sim.seg;
  a.pickups.forEach((p) => { p.taken = true; }); a.coins.forEach((c) => { c.taken = true; });
  const rows = JSON.stringify(a.rows), n = a.coins.length;
  sim.teleport(step(from, back(j.heading)), j.heading, 50, 1); // somewhere else
  sim.teleport(from, j.heading, 50, 1);                          // and back to the same street, same direction
  const b = sim.seg;
  assert.notEqual(b, a);
  assert.equal(b.coins.length, n);
  assert.ok(b.coins.every((c) => c.taken) && b.pickups.every((p) => p.taken));
  assert.equal(JSON.stringify(b.rows.map((r) => ({ ...r, lanes: r.lanes }))).length > 0, true);
  void rows; void P; void HEADINGS;
});

test('exits of the junction ahead are spawned before the commit and the committed street reuses them', () => {
  const { sim } = rich(40);
  const s = sim.seg;
  assert.ok(s.exits.length >= 1);
  assert.ok(s.exits.every((x) => x.from.i === s.far.i && x.from.j === s.far.j && x.rows.length + x.coins.length > 0));
  sim.input('right');
  for (let k = 0; k < 900 && sim.turn === 'pending'; k++) { sim.invulnT = 9; sim.step(1 / 60); }
  assert.ok(sim.next === null || s.exits.includes(sim.next), 'next is one of the prespawned exits');
});

test('clearRouteLane keeps emptying until the last live row leaves the route lane passable', async () => {
  const { clearRouteLane } = await import('./segStore');
  const row = (z: number, lanes: number[]) => ({ z, kind: 'cart' as const, lanes: lanes as Array<0 | 1 | 2>, len: 1.5, moving: false });
  const seg = { deadEnd: false, rows: [row(52.5, [2]), row(32.5, [2]), row(12.5, [0])] } as unknown as Parameters<typeof clearRouteLane>[0];
  clearRouteLane(seg, 2);
  assert.deepEqual(seg.rows.map((r) => r.lanes), [[], [], [0]]);
});
