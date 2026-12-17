import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frontageLayout, FRONTAGE_VARIANTS, junctionLayout, roadLayout, SLOTS } from './streetLayout';

const SHOP = /^(SHP_[A-F]|SHP_HALF_[AB]|ALLEY_GAP)$/;

test('frontage: deterministic, shops tile the slots, at most one alley', () => {
  for (let v = 0; v < FRONTAGE_VARIANTS; v++) {
    const a = frontageLayout(v);
    assert.deepEqual(a, frontageLayout(v));
    assert.ok(a.filter((p) => p.name === 'ALLEY_GAP').length <= 1);
    const shops = a.filter((p) => SHOP.test(p.name)).sort((p, q) => p.z - q.z);
    const width = shops.reduce((w, p) => w + (/HALF|ALLEY/.test(p.name) ? 2.5 : 5), 0);
    assert.equal(width, SLOTS * 5);
    for (const p of shops) assert.ok(p.z > 7.5 && p.z < 67.5, `${p.name} z=${p.z}`);
  }
});

test('frontage: sidewalk props stay clear of poles and off the lanes', () => {
  for (let v = 0; v < FRONTAGE_VARIANTS; v++) {
    const a = frontageLayout(v);
    const poles = a.filter((p) => p.name === 'POLE_WIRES' || p.name === 'LAMP').map((p) => p.z);
    for (const p of a.filter((q) => ['TREE_PLANTER', 'SCOOTERS_PARKED', 'STALL_SIDE', 'PLANTS_POTS'].includes(q.name))) {
      assert.ok(p.x >= 5.5, `${p.name} too close to the lanes`);
      assert.ok(poles.every((z) => Math.abs(z - p.z) > 3.5));
    }
  }
});

test('road: 5 road tiles; lanterns on one variant in four', () => {
  assert.equal(roadLayout(1).filter((p) => p.name === 'ROAD_15').length, 5);
  assert.ok(roadLayout(0).some((p) => p.name === 'LANTERN_STRING'));
  assert.ok(!roadLayout(1).some((p) => p.name === 'LANTERN_STRING'));
});

test('junction: four corner blocks, one in each quadrant', () => {
  const c = junctionLayout().filter((p) => p.name === 'SHP_CORNER');
  assert.equal(c.length, 4);
  const q = new Set(c.map((p) => `${Math.sign(p.x)}${Math.sign(p.z)}`));
  assert.equal(q.size, 4);
});
