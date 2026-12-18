import test from 'node:test';
import assert from 'node:assert/strict';
import { dropZ, isPassable, OBSTACLES, passableLanes, reachable, rowGap, spawnSegment, SpawnParams, turnWindow } from './spawner';
import { hash32, mulberry32 } from './hash';
import { GRID, ORDERS } from '../config/tuning';
import { Lane } from './turns';

const L = GRID.segmentLength;
function params(k: number): SpawnParams {
  const r = mulberry32(hash32(k, 123));
  return {
    seed: 1000 + (k % 7), edge: { i: Math.floor(r() * 20) - 10, j: Math.floor(r() * 20) - 10, v: r() < 0.5 ? 0 : 1 },
    direction: r() < 0.5 ? 1 : -1, visitCount: Math.floor(r() * 4), speed: 12 + r() * 8,
    routeLane: r() < 0.85 ? (Math.floor(r() * 3) as Lane) : null, orderIndex: k % 5,
    dropS: r() < 0.3 ? 25 + Math.floor(r() * 30) : undefined, dropLane: r() < 0.9 ? (Math.floor(r() * 3) as Lane) : undefined, startZ: r() < 0.2 ? 20 + r() * 20 : undefined,
    deadEnd: r() < 0.1, activePickups: r() < 0.3 ? ['shield'] : [],
  };
}

test('spawner property test over 500 seeded segments', () => {
  let rowCount = 0, motos = 0, twoLane = 0, pickups = 0;
  for (let k = 0; k < 500; k++) {
    const p = params(k);
    const res = spawnSegment(p);
    const { rows, pickups: pk } = res;
    assert.deepEqual(spawnSegment(p), res, 'deterministic');
    const zMax = L - turnWindow(p.speed) - (p.deadEnd ? GRID.culDeSacWallFromEnd : 0);
    const dz = p.dropS === undefined ? null : dropZ(p.dropS, p.direction);
    if (dz !== null && p.dropLane !== undefined) {
      const before = rows.filter((r) => r.z + r.len <= dz - ORDERS.dropClearRadius).pop();
      if (before) assert.ok(isPassable(before, p.dropLane), 'last row before the drop zone leaves the drop lane passable');
    }
    rows.forEach((r, n) => {
      rowCount++;
      assert.ok(passableLanes(r).length >= 1, 'passable lane');
      assert.ok(r.lanes.length < 3 && new Set(r.lanes).size === r.lanes.length);
      assert.ok(r.z >= 15 && r.z >= (p.startZ ?? 0), `first 15 m / startZ empty (z=${r.z})`);
      assert.ok(r.z + r.len <= zMax + 1e-9, `turn window empty (z=${r.z} len=${r.len})`);
      if (dz !== null && (p.dropLane === undefined || r.lanes.includes(p.dropLane))) {
        assert.ok(r.z >= dz + ORDERS.dropClearRadius || r.z + r.len <= dz - ORDERS.dropClearRadius, 'drop lane clear +-15 m');
      }
      if (p.orderIndex === 0) { assert.notEqual(r.kind, 'moto'); assert.equal(r.lanes.length, 1); }
      if (r.len !== OBSTACLES[r.kind].len) assert.fail('len');
      if (r.kind === 'moto') {
        motos++;
        assert.ok(r.moving);
        rows.forEach((o, m) => { if (m !== n) assert.ok(o.z + o.len <= r.z - 25 || o.z >= r.z + 25, '25 m around moto'); });
      }
      if (r.lanes.length === 2) twoLane++;
      if (n > 0) {
        const q = rows[n - 1];
        assert.ok(reachable(q, r, p.speed), 'lane-change limit');
        if (q.kind !== 'moto' && r.kind !== 'moto') assert.ok(r.z - (q.z + q.len) >= rowGap(p.speed, p.orderIndex) - 1e-9, `gap ${r.z - q.z - q.len}`);
      }
    });
    if (rows.length && p.routeLane !== null && !p.deadEnd) assert.ok(isPassable(rows[rows.length - 1], p.routeLane), 'route lane passable');
    for (const s of pk) {
      pickups++;
      assert.ok(s.z >= 18 && s.z <= zMax);
      assert.ok(!p.activePickups?.includes(s.kind));
      rows.forEach((r) => { if (Math.abs(r.z - s.z) < 20) assert.ok(!r.lanes.includes(s.lane), 'pickup lane free'); });
    }
  }
  assert.ok(rowCount > 500 && motos > 5 && twoLane > 10 && pickups > 60, `coverage rows=${rowCount} moto=${motos} two=${twoLane} pickups=${pickups}`);
});

test('first order: nothing before 15 m, none after the last row slot', () => {
  const { rows } = spawnSegment({ seed: 5, edge: { i: 1, j: 1, v: 0 }, direction: 1, visitCount: 0, speed: 12, routeLane: 1, orderIndex: 0 });
  assert.ok(rows.length >= 1 && rows[0].z >= 15);
});

test('~1 pickup per 2 segments', () => {
  let n = 0;
  for (let k = 0; k < 400; k++) n += spawnSegment({ ...params(k), startZ: undefined }).pickups.length;
  assert.ok(n > 80 && n < 260, `pickups ${n}`);
});
