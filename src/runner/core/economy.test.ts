import test from 'node:test';
import assert from 'node:assert/strict';
import { applyContinue, applyGraze, chainMultiplier, drainTip, payout, payoutRaw, tipDrainPerSecond } from './economy';
import { speedAt } from './speed';

test('§7 example: Standard, 10 s, no graze, chain x1.25 = 237.5 -> 238', () => {
  const tip = drainTip(80, 'standard', 'standard', 10, false);
  assert.equal(tip, 50);
  assert.equal(payoutRaw('standard', tip, true, 1), 237.5);
  assert.equal(payout('standard', tip, true, 1), 238);
});
test('chain multipliers cap at x2', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 9].map(chainMultiplier), [1, 1.25, 1.5, 2, 2, 2]);
});
test('drain: hot x2, slowmo freezes, floor 0', () => {
  assert.equal(tipDrainPerSecond('standard', 'standard', false), 3);
  assert.equal(tipDrainPerSecond('hard', 'hot', false), 6);
  assert.equal(tipDrainPerSecond('hard', 'hot', true), 0);
  assert.equal(drainTip(10, 'standard', 'standard', 99, false), 0);
});
test('hard payout with all bonuses and no tip left keeps base', () => {
  assert.equal(payout('hard', 0, false, 0), 180);
  assert.equal(payout('hard', 150, true, 3), (180 + 150 + 40) * 2);
});
test('graze: -15 tip; fragile -40 and no intact', () => {
  const m = { tip: 80, intact: true, chain: 2, continuesUsed: 0 };
  assert.deepEqual(applyGraze(m, 'standard'), { ...m, tip: 65 });
  assert.deepEqual(applyGraze(m, 'fragile'), { ...m, tip: 40, intact: false });
  assert.equal(applyGraze({ ...m, tip: 5 }, 'standard').tip, 0);
});
test('continue: tip x0.5, intact lost, chain reset; 3rd crash cancels', () => {
  let m: ReturnType<typeof applyContinue> = { tip: 80, intact: true, chain: 3, continuesUsed: 0 };
  m = applyContinue(m!);
  assert.deepEqual(m, { tip: 40, intact: false, chain: 0, continuesUsed: 1 });
  m = applyContinue(m!);
  assert.equal(m!.continuesUsed, 2);
  assert.equal(applyContinue(m!), null);
});
test('speed: 12 start, 14 from order 2, ramps to 20', () => {
  assert.equal(speedAt(0, 0), 12);
  assert.equal(speedAt(0, 1), 14);
  assert.equal(speedAt(90, 0), 16);
  assert.equal(speedAt(500, 3), 20);
});
