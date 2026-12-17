import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laneForMove } from './segment';

test('route lane matches the §5 turn table', () => {
  const all = { left: true, straight: true, right: true };
  assert.equal(laneForMove(all, 'left'), 0);
  assert.equal(laneForMove(all, 'straight'), 1);
  assert.equal(laneForMove(all, 'right'), 2);
  assert.equal(laneForMove({ left: true, straight: false, right: true }, 'straight'), null); // T-stem: no straight
  assert.equal(laneForMove({ left: false, straight: true, right: true }, 'straight'), 1);
  assert.equal(laneForMove({ left: true, straight: false, right: false }, 'left'), 0); // corner: any lane, natural first
  assert.equal(laneForMove(all, 'back'), null);
});
