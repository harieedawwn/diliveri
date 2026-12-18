// P16/P23 lane-based swipe-turn (v5) through the sim: window, pre-arm, buffer, T-stem, corner, lane kept, no yaw snap.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { back, HEADINGS, Node, step } from '../core/grid';
import { ExitSet, Lane } from '../core/turns';
import { RunSim } from './RunSim';
import { findJunction, P } from './segment';

const SEED = 123;
const prevOf = (n: Node, h: (typeof HEADINGS)[number]) => step(n, back(h));
function at(want: ExitSet, d: number, lane: Lane = 1) {
  const sim = new RunSim(SEED); sim.obstacles = false;
  const j = findJunction(SEED, { i: 0, j: 0 }, want)!;
  sim.teleport(prevOf(j.node, j.heading), j.heading, d, lane);
  return { sim, j };
}
const ALL = { left: true, straight: true, right: true };
const untilCommit = (sim: RunSim) => { for (let k = 0; k < 600 && sim.turn === 'pending' && sim.phase !== 'crashed'; k++) sim.step(1 / 60); };
const untilNext = (sim: RunSim, key: string) => { for (let k = 0; k < 900 && sim.seg.key === key && sim.phase !== 'crashed'; k++) sim.step(1 / 60); };

test('window: from the middle lane the first swipe is a lane change, the second (edge lane) turns', () => {
  const { sim } = at(ALL, P - 20);
  sim.input('right');
  assert.equal(sim.armed, null); assert.equal(sim.laneB, 2);
  sim.input('right'); // mid lane-change INTO the edge lane counts
  assert.equal(sim.armed, 'right');
  untilCommit(sim);
  assert.equal(sim.turn, 'right');
});
test('window: in the edge lane a swipe toward the exit turns at once; toward the far side it is a lane change', () => {
  const a = at(ALL, P - 20, 2).sim; a.input('right'); assert.equal(a.armed, 'right'); assert.equal(a.laneB, 2);
  const b = at(ALL, P - 20, 2).sim; b.input('left'); assert.equal(b.armed, null); assert.equal(b.laneB, 1);
});
test('before the window and not in the edge lane: plain lane change', () => {
  const { sim } = at(ALL, P - 50);
  sim.input('left');
  assert.equal(sim.armed, null); assert.equal(sim.laneB, 0);
});
test('pre-arm: edge lane + swipe toward the exit 50 m out arms; the other way disarms', () => {
  const { sim } = at(ALL, P - 50, 0);
  sim.input('left');
  assert.equal(sim.armed, 'left'); assert.equal(sim.laneB, 0);
  sim.input('right');
  assert.equal(sim.armed, null); assert.equal(sim.laneB, 1);
});
test('no input: straight on a +, corner auto-follows, T-stem crashes into the wall', () => {
  const a = at(ALL, P - 30).sim; untilCommit(a); assert.equal(a.turn, 'straight');
  const c = at({ left: false, straight: false, right: true }, P - 30).sim; untilCommit(c); assert.equal(c.turn, 'right');
  const t = at({ left: true, straight: false, right: true }, P - 30).sim; untilCommit(t); assert.equal(t.turn, 'crash');
  for (let k = 0; k < 120 && t.phase !== 'crashed'; k++) t.step(1 / 60);
  assert.equal(t.crashReason, 'wall');
});
test('a turn swipe in the air inside the window is applied on landing', () => {
  const { sim } = at(ALL, P - 7 - 16, 0);
  sim.input('jump'); sim.step(1 / 60);
  sim.input('left');
  assert.equal(sim.armed, null); assert.equal(sim.turnBuffer, 'left');
  for (let k = 0; k < 120 && sim.airborne; k++) sim.step(1 / 60);
  sim.step(1 / 60);
  assert.equal(sim.armed, 'left');
});
for (const dir of ['left', 'right'] as const) for (const lane of [1, dir === 'left' ? 0 : 2] as Lane[]) {
  test(`arc keeps lane ${lane} turning ${dir}, no yaw or position snap`, () => {
    const { sim } = at(ALL, P - 22, lane);
    const edge: Lane = dir === 'left' ? 0 : 2;
    sim.input(dir); if (lane !== edge) sim.input(dir); // from the middle: lane change, then the turn
    assert.equal(sim.armed, dir);
    const key = sim.seg.key;
    let px = sim.x, pz = sim.z, py = sim.yaw, maxStep = 0, maxYaw = 0;
    for (let k = 0; k < 900 && sim.seg.key === key; k++) {
      sim.step(1 / 60);
      maxStep = Math.max(maxStep, Math.hypot(sim.x - px, sim.z - pz));
      let dy = sim.yaw - py; if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI;
      maxYaw = Math.max(maxYaw, Math.abs(dy));
      px = sim.x; pz = sim.z; py = sim.yaw;
    }
    untilNext(sim, key);
    assert.equal(sim.laneA, edge, 'lane kept');
    assert.ok(maxStep < 0.75, `position step ${maxStep.toFixed(2)} m`);
    assert.ok(maxYaw < 0.2, `yaw step ${maxYaw.toFixed(3)} rad`);
    for (let k = 0; k < 10; k++) { sim.step(1 / 60); let dy = sim.yaw - py; if (dy > Math.PI) dy -= 2 * Math.PI; assert.ok(Math.abs(dy) < 0.05, 'no snap after the arc'); py = sim.yaw; }
  });
}

test('late grace: a swipe just after the commit line still turns from the edge lane or mid lane-change into it', () => {
  for (const [lane, into] of [[2, 2], [1, 2]] as Array<[Lane, Lane]>) {
    const { sim } = at(ALL, P - 7.5, lane); // 0.5 m before the commit line
    let k = 0;
    while (sim.toCommit > -0.5 && k++ < 300) sim.step(1 / 60); // now 0.5 m past it
    assert.equal(sim.turn, 'pending', 'commit is deferred by the grace');
    sim.laneA = lane; sim.laneB = into; sim.laneT = lane === into ? 0 : 0.3; // mid lane-change into the edge lane
    sim.input('right');
    assert.equal(sim.armed, 'right', `lane ${lane}`);
    untilCommit(sim);
    assert.equal(sim.turn, 'right');
  }
});
test('late grace: from the middle lane a swipe past the commit line is only a lane change', () => {
  const { sim } = at(ALL, P - 7.5, 1);
  let k = 0;
  while (sim.toCommit > -0.5 && k++ < 300) sim.step(1 / 60);
  sim.input('right');
  assert.equal(sim.armed, null); assert.equal(sim.laneB, 2);
});
test('late grace: a swipe after the grace is a plain lane change', () => {
  const { sim } = at(ALL, P - 7.5, 1);
  let k = 0;
  while (sim.turn === 'pending' && k++ < 300) sim.step(1 / 60);
  sim.input('right');
  assert.equal(sim.armed, null);
});
