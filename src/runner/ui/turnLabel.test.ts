import test from 'node:test';
import assert from 'node:assert/strict';
import { distLabel } from './turnLabel';

test('turn card distance: metres up to 150, then an ellipsis', () => {
  assert.equal(distLabel(60), '60 m');
  assert.equal(distLabel(150), '150 m');
  assert.equal(distLabel(160), '…');
});
