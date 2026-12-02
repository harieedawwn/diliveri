import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_RADIUS,
  findSafeDismountSpot,
  moveAndSlideHorizontal,
  raycastCameraArm,
  sampleGroundHeight,
  sampleGroundSlope,
} from './collision';
import { RIVERSIDE_ROAD_Y, VEHICLE_SPAWNS, sampleDistrictTerrainHeight } from './districtData';
import { sampleMountainTopHeight } from './mountainZoneData';
import type { Box2D } from './neighbourhoodData';
import { DEPOT_POINT, DESTINATION_LIST, PLAYER_SPAWN } from './neighbourhoodData';
import { sampleElevatedTopHeight } from './skateZoneData';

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

test('spawn, depot, parked vehicles, and all destinations across both districts are clear of solid colliders', () => {
  const points = [
    { name: 'spawn', x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z },
    { name: 'depot', x: DEPOT_POINT.x, z: DEPOT_POINT.z },
    { name: 'bike_spawn', x: VEHICLE_SPAWNS.bike.x, z: VEHICLE_SPAWNS.bike.z },
    { name: 'moto_spawn', x: VEHICLE_SPAWNS.moto.x, z: VEHICLE_SPAWNS.moto.z },
    ...DESTINATION_LIST.map((d) => ({ name: d.id, x: d.x, z: d.z })),
  ];

  for (const pt of points) {
    const mtnY = sampleMountainTopHeight(pt.x, pt.z);
    const elevY = sampleElevatedTopHeight(pt.x, pt.z);
    const y = (mtnY !== null ? mtnY : elevY !== null ? elevY : sampleDistrictTerrainHeight(pt.x, pt.z)) + 0.16;
    const res = moveAndSlideHorizontal(pt.x, y, pt.z, 0, 0, 0.016);
    assert.equal(res.hitWall, false, `point "${pt.name}" overlaps a solid collider!`);
  }
});

test('Quận Ven Sông slope descends smoothly to Riverside Road and reports downhill/uphill slope signs', () => {
  const marketY = sampleDistrictTerrainHeight(114, 0);
  const midSlopeY = sampleDistrictTerrainHeight(152, 0);
  const riversideY = sampleDistrictTerrainHeight(175, 0);

  assert.ok(Math.abs(marketY - 0.025) < 0.05);
  assert.ok(midSlopeY < marketY - 1.2 && midSlopeY > riversideY + 1.2);
  assert.ok(Math.abs(riversideY - RIVERSIDE_ROAD_Y) < 0.05);

  // Heading East (+X, yaw = +PI/2) down the riverside slope -> negative slope
  const slopeDown = sampleGroundSlope(152, 0, Math.PI * 0.5);
  assert.ok(slopeDown < -0.08, `expected negative downhill slope, got ${slopeDown}`);

  // Heading West (-X, yaw = -PI/2) back up the riverside slope -> positive slope
  const slopeUp = sampleGroundSlope(152, 0, -Math.PI * 0.5);
  assert.ok(slopeUp > 0.08, `expected positive uphill slope, got ${slopeUp}`);
});

test('findSafeDismountSpot always returns a grounded collision-free position', () => {
  const spots = [
    findSafeDismountSpot(VEHICLE_SPAWNS.bike.x, VEHICLE_SPAWNS.bike.y, VEHICLE_SPAWNS.bike.z, VEHICLE_SPAWNS.bike.yaw),
    findSafeDismountSpot(VEHICLE_SPAWNS.moto.x, VEHICLE_SPAWNS.moto.y, VEHICLE_SPAWNS.moto.z, VEHICLE_SPAWNS.moto.yaw),
    findSafeDismountSpot(175.5, RIVERSIDE_ROAD_Y, 0, 0),
  ];

  for (const spot of spots) {
    assert.ok(Number.isFinite(spot.x) && Number.isFinite(spot.y) && Number.isFinite(spot.z));
    const groundY = sampleGroundHeight(spot.x, spot.z, spot.y + 0.3, 0.6);
    assert.ok(Math.abs(spot.y - groundY) < 0.08, `dismount spot not grounded: y=${spot.y}, ground=${groundY}`);
    const col = moveAndSlideHorizontal(spot.x, spot.y, spot.z, 0, 0, 0.016);
    assert.equal(col.hitWall, false, 'dismount spot overlaps a solid collider!');
  }
});
