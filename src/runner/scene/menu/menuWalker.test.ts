import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distanceBlocks } from '../../core/router';
import { MENU_WALK } from '../../config/menuTuning';
import { MenuWalker } from './menuWalker';

for (const seed of [1, 7, 42]) {
  test(`menu walk (seed ${seed}): walks at walk speed, turns at some corners, never hits a wall, stays near home (one-way corners can force a detour)`, () => {
    const w = new MenuWalker(seed), home = { i: 0, j: 1 };
    w.reset(seed, home, 'N', 0);
    let turns = 0, maxAway = 0, lastPhase = w.sim.phase, dist = 0, px = w.sim.x, pz = w.sim.z;
    for (let k = 0; k < 30 * 600; k++) { // 10 minutes at 30 fps
      w.step(1 / 30);
      assert.equal(w.restarted, false, 'walked into a dead end');
      if (w.sim.phase === 'arc' && lastPhase !== 'arc') turns++;
      lastPhase = w.sim.phase;
      dist += Math.hypot(w.sim.x - px, w.sim.z - pz); px = w.sim.x; pz = w.sim.z;
      maxAway = Math.max(maxAway, distanceBlocks(seed, w.sim.seg.from, home));
    }
    assert.ok(turns >= 1, `no corner turned in 10 min (seed ${seed})`);
    assert.ok(maxAway <= MENU_WALK.leashBlocks + 4, `walked ${maxAway} blocks away`);
    const v = dist / 600;
    assert.ok(Math.abs(v - MENU_WALK.speed) < 0.15, `walk speed ${v.toFixed(3)} m/s`);
  });
}
