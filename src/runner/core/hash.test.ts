import test from 'node:test';
import assert from 'node:assert/strict';
import { hash32, hash01, mulberry32 } from './hash';

test('hash is deterministic and spread', () => {
  assert.equal(hash32(1, 2, 3), hash32(1, 2, 3));
  assert.notEqual(hash32(1, 2, 3), hash32(3, 2, 1));
  let sum = 0;
  for (let i = 0; i < 4000; i++) { const h = hash01(7, i); assert.ok(h >= 0 && h < 1); sum += h; }
  assert.ok(Math.abs(sum / 4000 - 0.5) < 0.03);
});
test('mulberry32 repeats per seed', () => {
  const a = mulberry32(5), b = mulberry32(5), c = mulberry32(6);
  const xs = [a(), a(), a()];
  assert.deepEqual(xs, [b(), b(), b()]);
  assert.notEqual(xs[0], c());
});
