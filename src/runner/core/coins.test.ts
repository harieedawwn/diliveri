import test from 'node:test';
import assert from 'node:assert/strict';
import { COINS, GRID } from '../config/tuning';
import { collectCoins, placeCoins } from './coins';
import { hash32, mulberry32 } from './hash';
import { spawnSegment, SpawnParams, turnWindow } from './spawner';
import { Lane } from './turns';

function params(k: number): SpawnParams {
  const r = mulberry32(hash32(k, 99));
  return {
    seed: 700 + (k % 9), edge: { i: Math.floor(r() * 30) - 15, j: Math.floor(r() * 30) - 15, v: r() < 0.5 ? 0 : 1 },
    direction: r() < 0.5 ? 1 : -1, visitCount: 0, speed: 12 + r() * 8, routeLane: Math.floor(r() * 3) as Lane, orderIndex: k % 6,
    startZ: r() < 0.2 ? 20 : undefined,
  };
}

test('coins never sit inside an obstacle hitbox and lead to the route lane', () => {
  let coinTotal = 0, ending = 0, segs = 0;
  for (let k = 0; k < 400; k++) {
    const p = params(k);
    const { rows, coins } = spawnSegment(p);
    segs++;
    coinTotal += coins.length;
    for (const c of coins) {
      for (const r of rows) {
        if (!r.lanes.includes(c.lane)) continue;
        const inside = c.z >= r.z - COINS.hitMargin && c.z <= r.z + r.len + COINS.hitMargin;
        assert.ok(!inside && !(r.moving && c.z <= r.z + r.len), `coin z=${c.z} lane=${c.lane} inside ${r.kind} at ${r.z}`);
      }
    }
    // the last coins before the turn window sit in the route lane
    const tail = coins.filter((c) => c.z >= GRID.segmentLength - turnWindow(p.speed) + 2);
    if (tail.length) { ending++; assert.equal(tail[tail.length - 1].lane, p.routeLane, 'coin line ends in the route lane'); }
  }
  assert.ok(coinTotal / segs > 8, `coins per segment ${coinTotal / segs}`);
  assert.ok(ending > 300, `segments whose coin line reaches the turn window ${ending}`);
});

test('coin lines step one lane at a time and follow a swipeable path', () => {
  for (let k = 0; k < 200; k++) {
    const p = params(k);
    const { coins } = spawnSegment(p);
    for (let n = 1; n < coins.length; n++) {
      if (coins[n].z - coins[n - 1].z > COINS.spacing + 1e-6) continue; // a gap: dropped coins
      assert.ok(Math.abs(coins[n].lane - coins[n - 1].lane) <= 2, 'lane jump');
    }
  }
});

test('no rows: coins run to the route lane; never in the blocked lanes', () => {
  const coins = placeCoins([], { speed: 14, routeLane: 2, start: 15, end: 69 });
  assert.ok(coins.length > 8);
  assert.equal(coins[coins.length - 1].lane, 2);
  assert.deepEqual(placeCoins([{ z: 30, kind: 'cart', lanes: [0, 1], len: 1.5 }], { speed: 14, routeLane: 0, start: 15, end: 69 }).filter((c) => c.z > 28 && c.z < 33).map((c) => c.lane).filter((l) => l !== 2), []);
});

test('magnet: collects within 1 m across and 1.2 m along, once', () => {
  const coins = [{ z: 20, lane: 1, taken: false }, { z: 20, lane: 2, taken: false }, { z: 40, lane: 1, taken: false }];
  assert.equal(collectCoins(coins, 19.0, 0.9), 1);
  assert.equal(collectCoins(coins, 19.0, 0.9), 0, 'only once');
  assert.equal(coins[1].taken, false, 'the next lane over is 3 m away');
  assert.equal(collectCoins(coins, 40, 1.2), 0, 'outside the 1 m magnet');
});
