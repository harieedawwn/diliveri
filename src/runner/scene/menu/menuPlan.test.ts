import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Exits } from '../../core/grid';
import { chooseTurn, CutClock, distanceForShare, easeInOut } from './menuPlan';

const ex = (l: boolean, s: boolean, r: boolean, cul: Partial<Exits['cul']> = {}): Exits =>
  ({ left: l, straight: s, right: r, cul: { left: false, straight: false, right: false, ...cul } });

test('chooseTurn: straight when open and the roll misses, never into a cul-de-sac', () => {
  assert.equal(chooseTurn(ex(true, true, true), 0.9, 0.45, false, () => 0), null);
  assert.equal(chooseTurn(ex(true, false, true, { left: true }), 0.9, 0.45, false, () => 0), 'right');
  assert.equal(chooseTurn(ex(false, false, true, { right: true }), 0.1, 0.45, false, () => 0), null);
});

test('chooseTurn: a corner with no straight always turns', () => {
  const t = chooseTurn(ex(true, false, false), 0.99, 0.45, false, () => 0);
  assert.equal(t, 'left');
});

test('chooseTurn: far from home takes the exit that leads back', () => {
  const d = { straight: 3, left: 1, right: 2 };
  assert.equal(chooseTurn(ex(true, true, true), 0.99, 0.45, true, (m) => d[m]), 'left');
  assert.equal(chooseTurn(ex(true, true, true), 0.99, 0.45, true, (m) => (m === 'straight' ? 0 : 5)), null);
});

test('CutClock: cuts every 6..9 s, cycles framings, holds while a panel animates', () => {
  const c = new CutClock(6, 9, () => 0.5); // 7.5 s spans
  assert.equal(c.tick(7, false), false);
  assert.equal(c.tick(1, true), false); // due, but the panel is busy
  assert.equal(c.tick(0.1, false), true);
  assert.equal(c.framing, 'front');
  assert.equal(c.tick(0.1, false, true), true); // forced early cut
  assert.equal(c.framing, 'side');
  c.tick(8, false);
  assert.equal(c.framing, 'behind');
});

test('distanceForShare keeps a 1.5 m courier at 1/3 of a 52 deg screen', () => {
  const d = distanceForShare(52, 1.5, 1 / 3);
  const share = 1.5 / (2 * d * Math.tan((52 * Math.PI) / 360));
  assert.ok(Math.abs(share - 1 / 3) < 1e-9);
  assert.equal(easeInOut(0), 0);
  assert.equal(easeInOut(1), 1);
});
