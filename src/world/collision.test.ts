import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_RADIUS,
  moveAndSlideHorizontal,
  raycastCameraArm,
  sampleGroundHeight,
} from './collision';
import type { Box2D } from './neighbourhoodData';
import { DEPOT_POINT, DESTINATIONS, PLAYER_SPAWN } from './neighbourhoodData';

const wallBox: Box2D[] = [
  { id: 'test_wall', minX: 2, maxX: 6, minZ: -5, maxZ: 5, topY: 6, solid: true },
];

const curbSurfaces: Box2D[] = [
  { id: 'curb', minX: 0, maxX: 4, minZ: -2, maxZ: 2, topY: 0.16, solid: false },
];

test('moveAndSlideHorizontal slides smoothly along a wall without penetrating', () => {
  // Approaching wall at x=2 diagonally with vx=+5, vz=+3
  const res = moveAndSlideHorizontal(1.65, 0.16, 0, 5, 3, 0.05, PLAYER_RADIUS, wallBox);
  assert.equal(res.hitWall, true);
  assert.ok(res.x <= 2 - PLAYER_RADIUS + 0.002, `penetrated wall: x=${res.x}`);
  assert.ok(Math.abs(res.vx) < 0.01, `normal velocity not zeroed: vx=${res.vx}`);
  assert.ok(res.vz > 2.5, `tangent sliding velocity lost: vz=${res.vz}`);
  assert.ok(res.wallImpactSpeed >= 4.9, `expected wall impact speed ~5, got ${res.wallImpactSpeed}`);
});

test('sampleGroundHeight allows stepping up curbs within maxStepHeight', () => {
  const onRoad = sampleGroundHeight(-1, 0, 0.025, 0.24, curbSurfaces);
  assert.equal(onRoad, 0.025);

  const onCurb = sampleGroundHeight(1, 0, 0.025, 0.24, curbSurfaces);
  assert.equal(onCurb, 0.16);

  const tooHigh = sampleGroundHeight(1, 0, 0.025, 0.05, curbSurfaces);
  assert.equal(tooHigh, 0.025);
});

test('raycastCameraArm pulls camera in front of wall obstruction', () => {
  // Anchor at x=0, camera wants to be at x=4 (behind wall starting at x=2)
  const frac = raycastCameraArm(0, 1.5, 0, 4, 1.5, 0, 0.35, wallBox);
  assert.ok(frac < 0.5, `expected camera pull-in fraction < 0.5, got ${frac}`);
  assert.ok(frac >= 0.22, `fraction should respect minimum clamp, got ${frac}`);

  // Clear sightline to x=-4 should return 1.0
  const clear = raycastCameraArm(0, 1.5, 0, -4, 1.5, 0, 0.35, wallBox);
  assert.equal(clear, 1.0);
});

test('spawn, depot, and all 6 handcrafted destinations are clear of solid building colliders', () => {
  const points = [
    { name: 'spawn', x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z },
    { name: 'depot', x: DEPOT_POINT.x, z: DEPOT_POINT.z },
    ...Object.values(DESTINATIONS).map((d) => ({ name: d.id, x: d.x, z: d.z })),
  ];

  for (const pt of points) {
    const res = moveAndSlideHorizontal(pt.x, 0.16, pt.z, 0, 0, 0.016);
    assert.equal(res.hitWall, false, `point "${pt.name}" overlaps a solid collider!`);
  }
});
