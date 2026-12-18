import assert from 'node:assert/strict';
import test from 'node:test';
import { exits, HEADINGS, Node, step } from '../core/grid';
import { planRoute, roundedMeters } from './route';

const SEED = 123;
/** First node/heading in a window whose exits match, to get all four actions from real city data. */
function find(want: (e: ReturnType<typeof exits>) => boolean): { n: Node; h: (typeof HEADINGS)[number] } {
  for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) for (const h of HEADINGS) if (want(exits(SEED, { i, j }, h))) return { n: { i, j }, h };
  throw new Error('no such junction');
}
const plan = (n: Node, h: (typeof HEADINGS)[number], dest: Node) => planRoute({ seed: SEED, far: n, heading: h, deadEnd: false, dest, edge: null });

test('route: left / right / straight come from the BFS first move', () => {
  const { n, h } = find((e) => e.left && e.right && e.straight);
  for (const want of ['left', 'right', 'straight'] as const) {
    // pick a destination 3 blocks out through that exit
    const hh = want === 'straight' ? h : HEADINGS.find((x) => x !== h && x !== { N: 'S', S: 'N', E: 'W', W: 'E' }[h] && plan(n, h, step(step(n, x), x)).action === want);
    assert.ok(hh, want);
    const dest = step(step(n, hh as typeof h), hh as typeof h);
    assert.equal(plan(n, h, dest).action, want);
  }
});

test('route: dead end means uturn; arriving means straight with a one-node route', () => {
  const { n, h } = find(() => true);
  assert.equal(planRoute({ seed: SEED, far: n, heading: h, deadEnd: true, dest: n, edge: null }).action, 'uturn');
  const here = plan(n, h, n);
  assert.equal(here.action, 'straight'); assert.equal(here.nodes.length, 1);
});

test('route: chained turn appears only for turn-then-turn and the polyline is connected', () => {
  let chainedSeen = 0;
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) for (const h of HEADINGS) {
    const p = plan({ i, j }, h, { i: i + 4, j: j - 3 });
    if (p.chained) { chainedSeen++; assert.notEqual(p.action, 'straight'); assert.notEqual(p.chained, 'straight'); }
    for (let k = 1; k < p.nodes.length; k++) assert.equal(Math.abs(p.nodes[k].i - p.nodes[k - 1].i) + Math.abs(p.nodes[k].j - p.nodes[k - 1].j), 1);
  }
  assert.ok(chainedSeen > 0);
});

test('roundedMeters: 10 m steps, never negative', () => {
  assert.equal(roundedMeters(121), 130); assert.equal(roundedMeters(120), 120); assert.equal(roundedMeters(-4), 0); assert.equal(roundedMeters(0.1), 10);
});
