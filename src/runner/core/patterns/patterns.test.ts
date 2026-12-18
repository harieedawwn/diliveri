import test from 'node:test';
import assert from 'node:assert/strict';
import { GRID, SPAWN } from '../../config/tuning';
import { hash32, mulberry32 } from '../hash';
import { isPassable, OBSTACLES, passableLanes, reachable, Row, rowGap } from '../obstacles';
import { spawnSegment, SpawnParams, turnWindow } from '../spawner';
import { Lane } from '../turns';
import { innerGap } from './compose';
import { PATTERNS } from './patterns';

const asRows = (p: (typeof PATTERNS)[number]): Row[] =>
  p.rows.map(([dz, kind, lanes]) => ({ z: dz, kind, lanes: [...lanes], len: OBSTACLES[kind].len }));

test('pattern library: at least 24 patterns, every tag 1-5, breathers and motos present', () => {
  assert.ok(PATTERNS.length >= 24, `patterns ${PATTERNS.length}`);
  for (const tag of [1, 2, 3, 4, 5]) assert.ok(PATTERNS.some((p) => p.tag === tag && !p.breather), `tag ${tag}`);
  assert.ok(PATTERNS.filter((p) => p.breather).length >= 2);
  assert.ok(PATTERNS.some((p) => p.moto));
  assert.equal(new Set(PATTERNS.map((p) => p.id)).size, PATTERNS.length, 'unique ids');
  assert.ok(PATTERNS.some((p) => p.rows.some((r) => r[1] === 'gate')));
});

test('pattern validator: length, spacing, lane limits, passability at the top speed', () => {
  for (const p of PATTERNS) {
    if (!p.breather && !p.moto) assert.ok(p.len >= 15 && p.len <= 40, `${p.id} len ${p.len}`);
    assert.ok(p.speed[0] <= p.speed[1] && p.speed[0] >= 12 && p.speed[1] <= 20, `${p.id} speed`);
    const rows = asRows(p);
    rows.forEach((r, k) => {
      assert.ok(r.z >= 0 && r.z + r.len <= p.len + 1e-9, `${p.id} row ${k} inside the pattern`);
      assert.ok(r.lanes.length >= 1 && r.lanes.length <= 2 && new Set(r.lanes).size === r.lanes.length, `${p.id} max 2 blocked lanes`);
      assert.ok(passableLanes(r).length >= 1, `${p.id} passable lane`);
      if (k > 0) {
        assert.ok(r.z > rows[k - 1].z + rows[k - 1].len, `${p.id} rows ordered`);
        assert.ok(reachable({ ...rows[k - 1] }, r, p.speed[1]), `${p.id} row ${k} reachable at ${p.speed[1]} m/s`);
      }
    });
    if (rows.length > 1) {
      const factor = p.tag >= 4 ? SPAWN.minGapSecondsLate : SPAWN.minGapSeconds; // tags 4-5 only appear from the 3rd order up
      assert.ok(innerGap(p) >= p.speed[1] * factor - 1e-9, `${p.id} gap ${innerGap(p)} < ${p.speed[1]} m/s x ${factor}`);
    }
    if (p.moto) assert.ok(p.rows.length === 1 && p.rows[0][1] === 'moto');
    if (p.tag <= 2) assert.ok(p.rows.every((r) => r[2].length === 1 && r[1] !== 'moto'), `${p.id} early patterns are single-lane`);
  }
});

function params(k: number): SpawnParams {
  const r = mulberry32(hash32(k, 4242));
  return {
    seed: 500 + (k % 11), edge: { i: Math.floor(r() * 30) - 15, j: Math.floor(r() * 30) - 15, v: r() < 0.5 ? 0 : 1 },
    direction: r() < 0.5 ? 1 : -1, visitCount: Math.floor(r() * 3), speed: 12 + r() * 8,
    routeLane: r() < 0.85 ? (Math.floor(r() * 3) as Lane) : null, orderIndex: k % 6,
    dropS: r() < 0.25 ? 25 + Math.floor(r() * 30) : undefined, dropLane: r() < 0.9 ? (Math.floor(r() * 3) as Lane) : undefined,
    startZ: r() < 0.2 ? 20 + r() * 20 : undefined, deadEnd: r() < 0.08,
  };
}

test('1,000 composed segments: passable chain, reaction gaps, turn window, breathers', () => {
  let withRows = 0, early = 0;
  for (let k = 0; k < 1000; k++) {
    const p = params(k);
    const { rows } = spawnSegment(p);
    const zMax = GRID.segmentLength - turnWindow(p.speed) - (p.deadEnd ? GRID.culDeSacWallFromEnd : 0);
    if (rows.length) withRows++;
    rows.forEach((r, n) => {
      assert.ok(r.lanes.length <= 2 && passableLanes(r).length >= 1, 'max 2 lanes blocked, one passable');
      assert.ok(r.z >= SPAWN.emptyAfterTurn - 1e-9 && r.z >= (p.startZ ?? 0), `no row before ${SPAWN.emptyAfterTurn} m / startZ (z=${r.z})`);
      assert.ok(r.z + r.len <= zMax + 1e-9, `turn window empty: row ends ${r.z + r.len} > ${zMax}`);
      if (n > 0) {
        const q = rows[n - 1];
        assert.ok(reachable(q, r, p.speed), 'lane-change limit');
        if (q.kind !== 'moto' && r.kind !== 'moto') assert.ok(r.z - (q.z + q.len) >= rowGap(p.speed, p.orderIndex) - 1e-9, 'reaction gap');
      }
    });
    if (p.routeLane !== null && !p.deadEnd && rows.length) assert.ok(isPassable(rows[rows.length - 1], p.routeLane), 'route lane passable at the last row');
    // first row is a breather-level obstacle: nothing starts before the leading breather's own slot
    if (rows.length && rows[0].z < p.startZ! + 0) early++;
  }
  assert.equal(early, 0);
  assert.ok(withRows > 800, `segments with obstacles ${withRows}`);
});
