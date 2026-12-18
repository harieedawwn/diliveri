import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAMERA } from '../config/tuning';

test('v3 close camera stays inside the hard limits (height <= 3.5 m, distance <= 6 m with full kick)', () => {
  assert.ok(CAMERA.height <= 3.5);
  assert.ok(CAMERA.back + (CAMERA.fovSpeedKick + CAMERA.fovFlashKick) * CAMERA.kickPullback <= 6);
  assert.ok(CAMERA.fovMin <= CAMERA.fovMax && CAMERA.fovMax <= 72);
});
