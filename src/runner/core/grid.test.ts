import test from 'node:test';
import assert from 'node:assert/strict';
import { back, canEnter, edgeBetween, edgeEnds, edgeState, exits, HEADINGS, isAvenue, left, Node, right, routable, step } from './grid';
import { bfsDistances, bestExit, bestExitToEdge, distanceBlocks, distanceToEdgeBlocks } from './router';
import { mulberry32 } from './hash';

const SEEDS = [1, 42, 20261217];
const N = 20; // 40 x 40 sample: -20..19

test('same seed gives same edges; seeds differ', () => {
  let diff = 0;
  for (let i = -5; i < 5; i++) for (let j = -5; j < 5; j++) {
    const a = edgeState(7, { i, j }, { i: i + 1, j });
    assert.deepEqual(a, edgeState(7, { i, j }, { i: i + 1, j }));
    if (JSON.stringify(a) !== JSON.stringify(edgeState(8, { i, j }, { i: i + 1, j }))) diff++;
  }
  assert.ok(diff > 5);
});

test('headings turn correctly', () => {
  assert.equal(left('N'), 'W'); assert.equal(right('N'), 'E'); assert.equal(back('N'), 'S');
  assert.equal(left('E'), 'N'); assert.equal(right('S'), 'W');
});

test('edge state is symmetric, avenues always open', () => {
  for (const seed of SEEDS) for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) {
    for (const h of ['E', 'S'] as const) {
      const a: Node = { i, j }, b = step(a, h);
      const s1 = edgeState(seed, a, b), s2 = edgeState(seed, b, a);
      assert.deepEqual(s1, s2);
      if (isAvenue(edgeBetween(a, b)!)) assert.equal(s1.kind, 'open');
    }
  }
});

test('every node has >= 2 routable edges (40x40, 3 seeds)', () => {
  for (const seed of SEEDS) for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) {
    const n = HEADINGS.filter((h) => routable(seed, { i, j }, h)).length;
    assert.ok(n >= 2, `seed ${seed} node ${i},${j} has ${n}`);
  }
});

test('cul-de-sacs: exist, never on avenues, closed from the far end, not routable', () => {
  let culs = 0;
  for (const seed of SEEDS) for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) {
    for (const h of ['E', 'S'] as const) {
      const a: Node = { i, j }, b = step(a, h), s = edgeState(seed, a, b);
      if (s.kind !== 'culDeSac') continue;
      culs++;
      assert.ok(!isAvenue(edgeBetween(a, b)!));
      const open = s.openFrom, far = open.i === a.i && open.j === a.j ? b : a;
      assert.ok(canEnter(seed, open, open === a || (open.i === a.i && open.j === a.j) ? h : back(h)));
      const farH = HEADINGS.find((x) => { const t = step(far, x); return t.i === open.i && t.j === open.j; })!;
      assert.ok(!canEnter(seed, far, farH), 'closed from far end');
      assert.ok(!routable(seed, open, back(farH)));
    }
  }
  assert.ok(culs > 50, `cul-de-sacs found: ${culs}`);
});

test('exits() excludes back and counts cul-de-sac openings', () => {
  const seed = 42;
  let sawCul = false;
  for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) for (const hd of HEADINGS) {
    const e = exits(seed, { i, j }, hd);
    assert.equal(e.straight, canEnter(seed, { i, j }, hd));
    if (e.cul.left || e.cul.right || e.cul.straight) sawCul = true;
  }
  assert.ok(sawCul);
});

test('BFS finds a path between 200 random node pairs', () => {
  const rnd = mulberry32(99);
  const pick = (): Node => ({ i: Math.floor(rnd() * 40) - 20, j: Math.floor(rnd() * 40) - 20 });
  for (let k = 0; k < 200; k++) {
    const a = pick(), b = pick(), seed = SEEDS[k % 3];
    const d = distanceBlocks(seed, a, b);
    assert.ok(Number.isFinite(d), `no path ${a.i},${a.j} -> ${b.i},${b.j}`);
    assert.ok(d >= Math.abs(a.i - b.i) + Math.abs(a.j - b.j));
  }
});

test('bestExit walks to the destination with the shortest distance', () => {
  const seed = 42;
  const dest: Node = { i: 5, j: -3 };
  let n: Node = { i: -2, j: 4 };
  let h = 'E' as (typeof HEADINGS)[number];
  let d0 = distanceBlocks(seed, n, dest);
  for (let k = 0; k < 60 && d0 > 0; k++) {
    const b = bestExit(seed, n, h, dest)!;
    assert.equal(b.dist, d0);
    const nh = b.move === 'straight' ? h : b.move === 'left' ? left(h) : b.move === 'right' ? right(h) : back(h);
    n = step(n, nh); h = nh; d0--;
    assert.equal(distanceBlocks(seed, n, dest), d0);
  }
  assert.equal(d0, 0);
  assert.equal(bestExit(seed, n, h, dest), null);
});

test('edge destination: along the edge at its end, else via distance', () => {
  const seed = 42;
  const e = edgeBetween({ i: 2, j: 0 }, { i: 3, j: 0 })!;
  const [a] = edgeEnds(e);
  assert.equal(bestExitToEdge(seed, a, 'E', e)?.move, 'straight');
  assert.equal(bestExitToEdge(seed, a, 'N', e)?.move, 'right');
  assert.equal(distanceToEdgeBlocks(seed, a, e), 1);
  assert.equal(distanceToEdgeBlocks(seed, { i: -1, j: 0 }, e), 4);
  assert.ok(bfsDistances(seed, [a], { i0: -3, i1: 3, j0: -3, j1: 3 }).size > 10);
});
