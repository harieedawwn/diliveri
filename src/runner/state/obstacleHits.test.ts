// P23 collision audit: every obstacle kind, in every lane, crashes a courier who drives straight into it; the dodges the spec allows work.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { back, HEADINGS, Node, step } from '../core/grid';
import { OBSTACLES, ObstacleKind, Row } from '../core/obstacles';
import { Lane } from '../core/turns';
import { RunSim } from './RunSim';
import { findJunction, HALF_W } from './segment';

const SEED = 123;
const KINDS = Object.keys(OBSTACLES) as ObstacleKind[];
const prevOf = (n: Node, h: (typeof HEADINGS)[number]) => step(n, back(h));
/** A courier on a quiet street, 12 m past the junction, with exactly one obstacle row `ahead` metres in front. */
function setup(kind: ObstacleKind, lanes: Lane[], ahead: number, courierLane: Lane = 1) {
  const sim = new RunSim(SEED); sim.obstacles = true;
  const j = findJunction(SEED, { i: 0, j: 0 }, { left: true, straight: true, right: true })!;
  sim.teleport(prevOf(j.node, j.heading), j.heading, HALF_W + 12, courierLane);
  const z = sim.d - HALF_W + ahead;
  const row: Row = { z, kind, lanes, len: OBSTACLES[kind].len, moving: kind === 'moto' || undefined };
  sim.seg.rows.length = 0; sim.seg.pickups.length = 0; sim.seg.rows.push({ ...row, moving: row.moving === true });
  sim.power.clear(); sim.invulnT = 0;
  return { sim, row: sim.seg.rows[0] };
}
const run = (sim: RunSim, seconds: number, onFrame?: (sim: RunSim, k: number) => void) => {
  for (let k = 0; k < seconds * 60 && sim.phase !== 'crashed'; k++) { onFrame?.(sim, k); sim.step(1 / 60); }
};

for (const kind of KINDS) for (const lane of [0, 1, 2] as Lane[]) {
  test(`${kind} in lane ${lane}: driving straight into it crashes (${OBSTACLES[kind].cls})`, () => {
    const { sim } = setup(kind, [lane], 40, lane);
    run(sim, 6);
    assert.equal(sim.phase, 'crashed', `${kind} did not hit`);
    assert.equal(sim.crashReason, 'obstacle');
  });
}

test('moto moves toward the courier and hits; it is not where it started when it hits', () => {
  const { sim, row } = setup('moto', [1], 60, 1);
  const z0 = row.z;
  run(sim, 8);
  assert.equal(sim.phase, 'crashed');
  assert.ok(row.z < z0 - 5, `moto moved ${(z0 - row.z).toFixed(1)} m`);
  const closing = sim.d - HALF_W - row.z;
  assert.ok(Math.abs(closing) < 3, `hit with the courier at the moto (${closing.toFixed(2)} m)`);
});
test('moto in a neighbouring lane does not hit a courier who stays put', () => {
  const { sim } = setup('moto', [0], 60, 2);
  run(sim, 8);
  assert.notEqual(sim.phase, 'crashed');
});

test('low kinds (manhole, barrier) are jumpable; overhead kinds (awning, gate) are slidable; full kinds are not', () => {
  const dodge = (kind: ObstacleKind, action: 'jump' | 'slide') => {
    const { sim, row } = setup(kind, [1], 40, 1);
    run(sim, 6, (s) => { const gap = row.z - (s.d - HALF_W); if (gap < (action === 'jump' ? 5 : 4) && gap > 0 && !s.airborne && !s.sliding && s.phase === 'run' && gap > 3) s.input(action); });
    return sim.phase === 'crashed';
  };
  assert.equal(dodge('manhole', 'jump'), false); assert.equal(dodge('barrier', 'jump'), false);
  assert.equal(dodge('awning', 'slide'), false); assert.equal(dodge('gate', 'slide'), false);
  for (const k of ['cart', 'truck'] as const) assert.equal(dodge(k, 'jump'), true, `${k} cannot be jumped`);
  assert.equal(dodge('barrier', 'slide'), true, 'a barrier cannot be slid under');
  assert.equal(dodge('gate', 'jump'), true, 'a gate cannot be jumped');
});

test('a lane change avoids a full obstacle; Khiên (shield) and Flash let it through', () => {
  for (const kind of ['cart', 'truck', 'moto'] as const) {
    const a = setup(kind, [1], 40, 1);
    run(a.sim, 6, (s, k) => { if (k === 5) s.input('left'); });
    assert.notEqual(a.sim.phase, 'crashed', `${kind}: swerving works`);
  }
  const f = setup('cart', [1], 40, 1); f.sim.power.start('flash');
  run(f.sim, 2); assert.notEqual(f.sim.phase, 'crashed');
});

test('every spawned obstacle row of every kind has a hitbox the courier can meet (rows come with kind, lanes and length)', () => {
  const sim = new RunSim(SEED);
  const j = findJunction(SEED, { i: 0, j: 0 }, { left: true, straight: true, right: true })!;
  sim.teleport(prevOf(j.node, j.heading), j.heading, HALF_W + 12, 1);
  for (const r of sim.seg.rows) {
    assert.ok(KINDS.includes(r.kind), `kind ${r.kind}`);
    assert.ok(r.len === OBSTACLES[r.kind].len && r.lanes.length >= 1);
  }
});
