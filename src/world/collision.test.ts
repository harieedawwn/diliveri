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
import {
  DISTRICT_BUILDINGS,
  DISTRICT_TREES,
  RIVERSIDE_ROAD_Y,
  RIVERSIDE_TEA_PAVILION,
  VEHICLE_SPAWNS,
  sampleDistrictTerrainHeight,
} from './districtData';
import {
  FLIGHT_LANDING_PAD,
  FLIGHT_SPAWN,
  moveAndSlideFlight,
} from './flightZoneData';
import { MOUNTAIN_SPAWN, sampleMountainTopHeight } from './mountainZoneData';
import type { Box2D } from './neighbourhoodData';
import {
  DEPOT_POINT,
  DESTINATION_LIST,
  LANDMARK_TOWER,
  PLAYER_SPAWN,
} from './neighbourhoodData';
import { OVERPASS_Y, SKATE_RAMPS, sampleElevatedTopHeight } from './skateZoneData';
import { INDUSTRIAL_Y, VAN_DESTINATIONS } from './vanZonesData';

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

test('spawn, depot, parked vehicles, and all destinations across all zones are clear of solid colliders', () => {
  const points = [
    { name: 'spawn', x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z },
    { name: 'depot', x: DEPOT_POINT.x, z: DEPOT_POINT.z },
    { name: 'bike_spawn', x: VEHICLE_SPAWNS.bike.x, z: VEHICLE_SPAWNS.bike.z },
    { name: 'moto_spawn', x: VEHICLE_SPAWNS.moto.x, z: VEHICLE_SPAWNS.moto.z },
    { name: 'van_spawn', x: VEHICLE_SPAWNS.van.x, z: VEHICLE_SPAWNS.van.z },
    { name: 'mountain_spawn', x: MOUNTAIN_SPAWN.x, z: MOUNTAIN_SPAWN.z },
    { name: 'pass_overlook', x: VAN_DESTINATIONS.pass_overlook.x, z: VAN_DESTINATIONS.pass_overlook.z },
    { name: 'tunnel_door', x: VAN_DESTINATIONS.tunnel_door.x, z: VAN_DESTINATIONS.tunnel_door.z },
    { name: 'unmarked_warehouse', x: VAN_DESTINATIONS.unmarked_warehouse.x, z: VAN_DESTINATIONS.unmarked_warehouse.z },
    { name: 'container_yard_9', x: VAN_DESTINATIONS.container_yard_9.x, z: VAN_DESTINATIONS.container_yard_9.z },
    ...DESTINATION_LIST.map((d) => ({ name: d.id, x: d.x, z: d.z })),
  ];

  for (const pt of points) {
    const mtnY = sampleMountainTopHeight(pt.x, pt.z);
    const elevY = sampleElevatedTopHeight(pt.x, pt.z);
    const y = (mtnY !== null ? mtnY : elevY !== null ? elevY : sampleDistrictTerrainHeight(pt.x, pt.z)) + 0.16;
    const res = moveAndSlideHorizontal(pt.x, y, pt.z, 0, 0, 0.016);
    assert.equal(res.hitWall, false, `point "${pt.name}" (${pt.x}, ${pt.z}, y=${y.toFixed(2)}) overlaps a solid collider!`);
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

test('anti-noclip: every zone structure blocks penetration while elevated minY colliders stay clear underneath', () => {
  const solidTargets = [
    // Neighbourhood landmark water tower
    { name: 'landmark_water_tower', x: LANDMARK_TOWER.x, y: 0.5, z: LANDMARK_TOWER.z },
    // Quận Ven Sông infill house, back-row market stall, tea pavilion corner post
    { name: 'riverside_blvd_n_mid', x: 75.0, y: 0.5, z: -14.8 },
    { name: 'riverside_hill_w_1', x: 103.5, y: 1.4, z: -31.0 },
    { name: 'riverside_tea_post', x: RIVERSIDE_TEA_PAVILION.x - 1.85, y: RIVERSIDE_ROAD_Y + 0.4, z: RIVERSIDE_TEA_PAVILION.z - 1.85 },
    // Elevated Skate Zone: highrise apartment core underneath east rooftop, viaduct pier, Overpass Kiosk booth
    { name: 'highrise_east_core', x: 150.0, y: 0.5, z: -95.0 },
    { name: 'overpass_kiosk_booth', x: 111.75, y: OVERPASS_Y + 0.4, z: -70.0 },
    // Industrial Area: forklift, gantry crane leg, cargo pallet
    { name: 'ind_forklift', x: 238.4, y: INDUSTRIAL_Y + 0.4, z: -3.8 },
    { name: 'ind_crane_leg', x: 209.4, y: INDUSTRIAL_Y + 0.4, z: -8.9 },
    { name: 'ind_pallet', x: 237.4, y: INDUSTRIAL_Y + 0.4, z: -15.5 },
    // Mountain Wind Zone: summit radar dome, east buttress gazebo post
    { name: 'summit_radar_dome_w', x: -6.8, y: 44.2, z: -124.4 },
    { name: 'mtn_gazebo_post', x: 11.2, y: 28.2, z: -97.8 },
  ];

  for (const t of solidTargets) {
    const res = moveAndSlideHorizontal(t.x, t.y, t.z, 0, 0, 0.016);
    assert.equal(res.hitWall, true, `anti-noclip failed: "${t.name}" did not block at (${t.x}, ${t.y}, ${t.z})`);
  }

  // Elevated minY colliders must NOT block a player on the ground directly underneath
  const underKiosk = moveAndSlideHorizontal(111.75, 0.2, -70.0, 0, 0, 0.016);
  assert.equal(underKiosk.hitWall, false, 'Overpass Kiosk rooftop collider should not block street underneath!');
});

test('north_gate_launch_ramp is clear of trees and buildings and rides smoothly without abutment snags', () => {
  const ramp = SKATE_RAMPS.find((r) => r.id === 'north_gate_launch_ramp');
  assert.ok(ramp, 'north_gate_launch_ramp must exist');
  if (!ramp) return;

  // Verify no District tree pierces the ramp footprint
  for (const tree of DISTRICT_TREES) {
    const insideRamp: boolean =
      tree.x >= ramp.minX - 0.6 &&
      tree.x <= ramp.maxX + 0.6 &&
      tree.z >= ramp.minZ - 0.6 &&
      tree.z <= ramp.maxZ + 0.6;
    assert.equal(insideRamp, false, `tree at (${tree.x}, ${tree.z}) pierces north_gate_launch_ramp!`);
  }

  // Verify no District building overlaps the ramp footprint
  for (const b of DISTRICT_BUILDINGS) {
    const overlapX: boolean = b.x + b.w * 0.5 > ramp.minX - 0.4 && b.x - b.w * 0.5 < ramp.maxX + 0.4;
    const overlapZ: boolean = b.z + b.d * 0.5 > ramp.minZ - 0.4 && b.z - b.d * 0.5 < ramp.maxZ + 0.4;
    assert.equal(overlapX && overlapZ, false, `building "${b.id}" overlaps north_gate_launch_ramp!`);
  }

  // Sample climbing up the centerline from south lip to north crest: zero wall snags!
  const midX = (ramp.minX + ramp.maxX) * 0.5;
  for (let i = 0; i <= 12; i++) {
    const frac = i / 12;
    const z: number = ramp.maxZ - frac * (ramp.maxZ - ramp.minZ);
    const groundY = sampleGroundHeight(midX, z, ramp.endY + frac * (ramp.startY - ramp.endY) + 0.3, 0.5);
    const res = moveAndSlideHorizontal(midX, groundY, z, 0, -6, 0.016);
    assert.equal(res.hitWall, false, `climbing north_gate_launch_ramp snagged at z=${z.toFixed(2)}, y=${groundY.toFixed(2)}`);
  }
});

test('Flight Test Zone blocks noclip into delivery cottage & start sanctuary columns while keeping spawn and porch clear', () => {
  const spawnRes = moveAndSlideFlight(FLIGHT_SPAWN.x, FLIGHT_SPAWN.y, FLIGHT_SPAWN.z, 0, 0, 0.016);
  assert.equal(spawnRes.hitWall, false, 'Flight spawn should be clear');

  // Walking north from landing pad into the Sky-Station Delivery Cottage (z = -128.65)
  const hitCottage = moveAndSlideFlight(0, FLIGHT_LANDING_PAD.y + 0.1, -128.4, 0, -5, 0.05);
  assert.equal(hitCottage.hitWall, true, 'Delivery cottage must block noclip');
  assert.ok(hitCottage.z >= -128.65 + 0.41, `penetrated delivery cottage front wall: z=${hitCottage.z}`);

  // Start island column blocks walking through
  const hitCol = moveAndSlideFlight(-6.8, FLIGHT_SPAWN.y + 0.1, 4.2, 0, 0, 0.016);
  assert.equal(hitCol.hitWall, true, 'Start sanctuary column must block noclip');
});

test('high-speed vehicles cannot tunnel through riverside balustrade or thin walls', () => {
  // Fast motorbike approaching river_rail_e (minX = 185.6) at 48 m/s over a 50ms frame (2.4m travel)
  const res = moveAndSlideHorizontal(184.4, RIVERSIDE_ROAD_Y + 0.4, 0, 48, 0, 0.05, 0.55);
  assert.equal(res.hitWall, true, 'river_rail_e must stop high-speed motorbike');
  assert.ok(res.x <= 185.6 - 0.54, `tunneled into river past balustrade: x=${res.x}`);
});
