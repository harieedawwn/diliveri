import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPEED, UTURN } from '../config/tuning';
import { footSlide, pickTier, tierTimeScale } from './locomotion';

test('run tier at run speeds, plays near 1x at the start speed', () => {
  assert.equal(pickTier(SPEED.start, 'run'), 'run');
  assert.ok(Math.abs(tierTimeScale(SPEED.start, 'run') - 1) < 0.05);
});
test('feet slide <= 10 % from the U-turn penalty speed to the cap', () => {
  for (let v = SPEED.start * (1 - UTURN.speedPenalty); v <= SPEED.cap; v += 0.5) {
    const t = pickTier(v, 'run');
    assert.ok(footSlide(v, t) <= 0.1, `${v} m/s ${t}: ${footSlide(v, t)}`);
  }
});
test('tier switch has hysteresis (no flicker around the threshold)', () => {
  let t: 'jog' | 'run' = 'run', flips = 0;
  for (let k = 0; k < 200; k++) { const v = 9.9 + Math.sin(k) * 0.2; const n = pickTier(v, t); if (n !== t) flips++; t = n; }
  assert.ok(flips <= 1, `flips ${flips}`);
});
