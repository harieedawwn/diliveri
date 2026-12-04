import type { Box2D, BuildingSpec, RoadRect } from './neighbourhoodData';
import { EASTERN_PASS_RAMP, RIVERSIDE_ROAD_Y } from './districtData';

/**
 * Connected van-tier world layers extending smoothly from the top of EASTERN_PASS_RAMP:
 *
 * 1. Đèo Đông (Mountain Pass):
 *    x in [168.5..182.5], z = 45.8..114.0 -> climbs continuously from y = +0.65m to y = +9.8m
 *    Summit turn & Overlook (Trạm gác Đèo Đông): x in [168.5..194.0], z = 114.0..134.0, y = +9.8m
 *
 * 2. Đường cao tốc (Elevated Highway Viaduct) & Hầm tối (Dark Tunnel):
 *    Viaduct spans East across Sông Chiều: x = 194.0..268.0, z in [114.0..132.0], y = +9.8m -> +8.4m
 *    Dark Tunnel dead-end spur: x = 264.0..294.0, z in [115.5..130.5], y = +8.4m -> glowing Cửa sáng cuối hầm tối
 *    North off-ramp into Khu công nghiệp: x in [238.0..254.0], z = 114.0..68.0, y = +8.6m -> +1.2m
 *
 * 3. Khu công nghiệp (Industrial Area):
 *    Broad concrete yard east of Sông Chiều: x = 208.0..286.0, z = -28.0..68.0, y = +1.2m
 *    Features Kho không biển hiệu (windowless unmarked warehouse) & Bãi container số 9.
 */

export const PASS_SUMMIT_Y = 9.8;
export const HIGHWAY_EAST_Y = 8.4;
export const INDUSTRIAL_Y = 1.2;

export const VAN_DESTINATIONS = {
  pass_overlook: { x: 174.5, z: 126.5, y: PASS_SUMMIT_Y },
  tunnel_door: { x: 288.2, z: 123.0, y: HIGHWAY_EAST_Y },
  unmarked_warehouse: { x: 241.0, z: 4.0, y: INDUSTRIAL_Y },
  container_yard_9: { x: 263.5, z: -12.0, y: INDUSTRIAL_Y },
} as const;

export const VAN_ZONE_ROAD_RECTS: RoadRect[] = [
  // Mountain pass south ascent
  { x: 175.5, z: 80, w: 14, d: 68, kind: 'road', y: 5.2 },
  // Pass summit bend & overlook apron
  { x: 181, z: 123, w: 26, d: 20, kind: 'road', y: PASS_SUMMIT_Y },
  // Elevated highway viaduct over Sông Chiều
  { x: 230, z: 123, w: 74, d: 18, kind: 'road', y: 9.0 },
  // Dark highway tunnel bore
  { x: 279, z: 123, w: 30, d: 15, kind: 'road', y: HIGHWAY_EAST_Y },
  // Off-ramp descending north into Khu công nghiệp
  { x: 246, z: 91, w: 16, d: 46, kind: 'road', y: 4.9 },
  // Industrial concrete yard & circulation avenues
  { x: 247, z: 20, w: 78, d: 96, kind: 'plaza', y: INDUSTRIAL_Y },
];

export interface ContainerProp {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotY: number;
  color: string;
}

export interface SiloProp {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export const INDUSTRIAL_BUILDINGS: BuildingSpec[] = [
  // Kho không biển hiệu — stark, windowless, zero-sign concrete warehouse facing East
  {
    id: 'unmarked_warehouse_bldg',
    x: 225.5,
    z: 4.0,
    w: 22,
    d: 18,
    h: 9.2,
    wallColor: '#e4ddd1',
    roofColor: '#565c66',
    trimColor: '#484d56',
    roofType: 'flat',
    facing: 'E',
  },
  // Industrial shed north-west
  {
    id: 'ind_shed_nw',
    x: 224.0,
    z: -18.5,
    w: 20,
    d: 13,
    h: 7.4,
    wallColor: '#ddd5c7',
    roofColor: '#69727b',
    trimColor: '#8d959b',
    roofType: 'pitched',
    facing: 'E',
  },
  // Industrial logistics hall south-west
  {
    id: 'ind_shed_sw',
    x: 223.5,
    z: 42.0,
    w: 19,
    d: 20,
    h: 8.4,
    wallColor: '#e0d6c6',
    roofColor: '#8a5d4a',
    trimColor: '#5b616b',
    roofType: 'flat',
    facing: 'E',
  },
  // Pass summit guard booth (Trạm gác Đèo Đông)
  {
    id: 'pass_overlook_booth',
    x: 165.8,
    z: 127.0,
    w: 5.4,
    d: 6.4,
    h: 3.8,
    wallColor: '#efe5d4',
    roofColor: '#b96449',
    trimColor: '#50555e',
    roofType: 'flat',
    facing: 'E',
  },
];

export const INDUSTRIAL_CONTAINERS: ContainerProp[] = [
  { x: 274, z: -20, w: 6.4, h: 2.8, d: 2.6, rotY: 0, color: '#b96449' },
  { x: 274, z: -16.6, w: 6.4, h: 2.8, d: 2.6, rotY: 0, color: '#587886' },
  { x: 274, z: -16.6, w: 6.4, h: 2.8, d: 2.6, rotY: 0, color: '#7d8e74' }, // upper stack visual handled in VanZones
  { x: 274, z: -5.5, w: 6.4, h: 2.8, d: 2.6, rotY: 0, color: '#c48f4e' },
  { x: 274, z: 6.0, w: 6.4, h: 2.8, d: 2.6, rotY: 0, color: '#566471' },
  { x: 274, z: 16.5, w: 6.4, h: 2.8, d: 2.6, rotY: 0, color: '#b96449' },
  { x: 274, z: 28.0, w: 6.4, h: 2.8, d: 2.6, rotY: 0, color: '#6b7e72' },
  { x: 274, z: 41.0, w: 6.4, h: 2.8, d: 2.6, rotY: 0, color: '#587886' },
  { x: 256, z: 36.0, w: 2.6, h: 2.8, d: 6.4, rotY: 0, color: '#c48f4e' },
  { x: 256, z: 46.0, w: 2.6, h: 2.8, d: 6.4, rotY: 0, color: '#566471' },
];

export const INDUSTRIAL_SILOS: SiloProp[] = [
  { x: 276, z: 54, radius: 3.4, height: 13.5 },
  { x: 267, z: 56, radius: 3.4, height: 11.8 },
  { x: 214, z: 22, radius: 2.8, height: 10.6 },
];

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Returns the continuous elevation of the van-tier zones (Đèo Đông, Đường cao tốc, Hầm tối, Khu công nghiệp),
 * or null if (x, z) lies inside the earlier Neighbourhood / Riverside District footprint.
 */
export function sampleVanZonesTerrainHeight(x: number, z: number): number | null {
  // 1. Mountain Pass ascent (z = 45.8..114.0 along x = 164..186)
  if (x >= 164 && x <= 188 && z > EASTERN_PASS_RAMP.endZ && z <= 114.0) {
    const t = smoothstep01((z - EASTERN_PASS_RAMP.endZ) / (114.0 - EASTERN_PASS_RAMP.endZ));
    return EASTERN_PASS_RAMP.topY + (PASS_SUMMIT_Y - EASTERN_PASS_RAMP.topY) * t;
  }

  // 2. Pass summit plateau & bend (x = 162..194, z = 114..136)
  if (x >= 162 && x <= 194 && z > 114.0 && z <= 138.0) {
    return PASS_SUMMIT_Y;
  }

  // 3. Elevated Highway Viaduct & Dark Tunnel spur (x = 194..295, z = 113..134)
  if (x > 194 && x <= 296 && z >= 113.0 && z <= 134.0) {
    if (x >= 264) {
      return HIGHWAY_EAST_Y;
    }
    const t = smoothstep01((x - 194) / (264 - 194));
    return PASS_SUMMIT_Y + (HIGHWAY_EAST_Y - PASS_SUMMIT_Y) * t;
  }

  // 4. Highway North Off-Ramp descending into Khu công nghiệp (x = 236..256, z = 68..113)
  if (x >= 236 && x <= 256 && z >= 68.0 && z < 113.0) {
    // Match viaduct elevation smoothly at z = 113 (where x ~ 246 -> y ~ 8.64m)
    const topT = smoothstep01((246 - 194) / (264 - 194));
    const topRampY = PASS_SUMMIT_Y + (HIGHWAY_EAST_Y - PASS_SUMMIT_Y) * topT;
    const t = smoothstep01((113.0 - z) / (113.0 - 68.0));
    return topRampY + (INDUSTRIAL_Y - topRampY) * t;
  }

  // 5. Industrial Area yard east of Sông Chiều (x = 206..292, z = -32..68)
  if (x >= 206 && x <= 292 && z >= -32.0 && z < 68.0) {
    return INDUSTRIAL_Y;
  }

  // Fallback for elevated approach transition just beyond riverside south end
  if (z > EASTERN_PASS_RAMP.endZ && x > 188 && x < 206) {
    return RIVERSIDE_ROAD_Y;
  }

  return null;
}

function buildVanZoneColliders(): { solids: Box2D[]; surfaces: Box2D[] } {
  const solids: Box2D[] = [];
  const surfaces: Box2D[] = [];

  // Industrial buildings + pass overlook booth
  for (const b of INDUSTRIAL_BUILDINGS) {
    const baseY = sampleVanZonesTerrainHeight(b.x, b.z) ?? INDUSTRIAL_Y;
    solids.push({
      id: b.id,
      minX: b.x - b.w * 0.5,
      maxX: b.x + b.w * 0.5,
      minZ: b.z - b.d * 0.5,
      maxZ: b.z + b.d * 0.5,
      topY: baseY + b.h,
      solid: true,
    });
  }

  // Container stacks
  INDUSTRIAL_CONTAINERS.forEach((c, idx) => {
    solids.push({
      id: `ind_container_${idx}`,
      minX: c.x - c.w * 0.5,
      maxX: c.x + c.w * 0.5,
      minZ: c.z - c.d * 0.5,
      maxZ: c.z + c.d * 0.5,
      topY: INDUSTRIAL_Y + c.h + 1.5,
      solid: true,
    });
  });

  // Silos
  INDUSTRIAL_SILOS.forEach((s, idx) => {
    solids.push({
      id: `ind_silo_${idx}`,
      minX: s.x - s.radius,
      maxX: s.x + s.radius,
      minZ: s.z - s.radius,
      maxZ: s.z + s.radius,
      topY: INDUSTRIAL_Y + s.height,
      solid: true,
    });
  });

  // --- Road guardrails & physical tunnel / cliff boundaries so the van cannot drive off into void ---
  solids.push(
    // Mountain Pass west rock cliff wall & east stone guardrail (z = 45.8..114)
    { id: 'pass_cliff_w', minX: 165.0, maxX: 168.4, minZ: 44.0, maxZ: 136.0, topY: PASS_SUMMIT_Y + 8.0, solid: true },
    { id: 'pass_rail_e', minX: 182.6, maxX: 184.4, minZ: 44.0, maxZ: 113.8, topY: PASS_SUMMIT_Y + 2.6, solid: true },
    // Pass summit south barrier (z = 133..135, x = 166..266)
    { id: 'highway_rail_s', minX: 166.0, maxX: 266.0, minZ: 132.2, maxZ: 134.0, topY: PASS_SUMMIT_Y + 3.0, solid: true },
    // Highway north guardrail west of off-ramp (x = 183..237.6)
    { id: 'highway_rail_n_w', minX: 183.0, maxX: 237.6, minZ: 112.2, maxZ: 114.0, topY: PASS_SUMMIT_Y + 3.0, solid: true },
    // Highway north guardrail east of off-ramp (x = 254.4..266)
    { id: 'highway_rail_n_e', minX: 254.4, maxX: 266.0, minZ: 112.2, maxZ: 114.0, topY: PASS_SUMMIT_Y + 3.0, solid: true },

    // Dark Tunnel walls & dead-end door wall (x = 264..294, z = 115.5..130.5)
    { id: 'tunnel_wall_n', minX: 264.0, maxX: 295.0, minZ: 112.5, maxZ: 115.6, topY: HIGHWAY_EAST_Y + 7.5, solid: true },
    { id: 'tunnel_wall_s', minX: 264.0, maxX: 295.0, minZ: 130.4, maxZ: 134.0, topY: HIGHWAY_EAST_Y + 7.5, solid: true },
    { id: 'tunnel_end_wall', minX: 292.4, maxX: 295.5, minZ: 114.0, maxZ: 132.0, topY: HIGHWAY_EAST_Y + 7.5, solid: true },

    // Off-ramp west & east viaduct guardrails (z = 68..113)
    { id: 'offramp_rail_w', minX: 236.2, maxX: 237.8, minZ: 68.0, maxZ: 113.5, topY: PASS_SUMMIT_Y + 2.6, solid: true },
    { id: 'offramp_rail_e', minX: 254.2, maxX: 255.8, minZ: 68.0, maxZ: 113.5, topY: PASS_SUMMIT_Y + 2.6, solid: true },

    // Industrial yard perimeter walls / riverfront embankment (x = 207..288, z = -30..69)
    { id: 'ind_wall_w', minX: 206.0, maxX: 208.0, minZ: -31.0, maxZ: 70.0, topY: INDUSTRIAL_Y + 3.2, solid: true },
    { id: 'ind_wall_e', minX: 286.0, maxX: 288.2, minZ: -31.0, maxZ: 70.0, topY: INDUSTRIAL_Y + 3.2, solid: true },
    { id: 'ind_wall_n', minX: 206.0, maxX: 288.2, minZ: -31.0, maxZ: -29.0, topY: INDUSTRIAL_Y + 3.2, solid: true },
    { id: 'ind_wall_s_w', minX: 206.0, maxX: 237.6, minZ: 68.2, maxZ: 70.0, topY: INDUSTRIAL_Y + 3.2, solid: true },
    { id: 'ind_wall_s_e', minX: 254.4, maxX: 288.2, minZ: 68.2, maxZ: 70.0, topY: INDUSTRIAL_Y + 3.2, solid: true },

    // Parked Industrial Forklift near unmarked warehouse yard
    {
      id: 'ind_forklift',
      minX: 237.2,
      maxX: 240.6,
      minZ: -4.55,
      maxZ: -3.05,
      topY: INDUSTRIAL_Y + 2.9,
      solid: true,
    },
    // Yard floodlight mast
    {
      id: 'ind_floodlight_mast',
      minX: 266.42,
      maxX: 267.18,
      minZ: 33.62,
      maxZ: 34.38,
      topY: INDUSTRIAL_Y + 12.5,
      solid: true,
    },
    // Highway overhead gantry steel legs
    {
      id: 'highway_gantry_leg_n',
      minX: 255.55,
      maxX: 256.45,
      minZ: 112.95,
      maxZ: 113.85,
      minY: HIGHWAY_EAST_Y - 0.4,
      topY: HIGHWAY_EAST_Y + 8.5,
      solid: true,
    },
    {
      id: 'highway_gantry_leg_s',
      minX: 255.55,
      maxX: 256.45,
      minZ: 132.15,
      maxZ: 133.05,
      minY: HIGHWAY_EAST_Y - 0.4,
      topY: HIGHWAY_EAST_Y + 8.5,
      solid: true,
    },
  );

  // West Quay Harbor Gantry Crane 4 A-frame legs (cx = 211.5, cz = -5.5)
  const craneLegs: Array<[number, number]> = [
    [211.5 - 2.1, -5.5 - 3.4],
    [211.5 + 2.1, -5.5 - 3.4],
    [211.5 - 2.1, -5.5 + 3.4],
    [211.5 + 2.1, -5.5 + 3.4],
  ];
  craneLegs.forEach(([lx, lz], idx) => {
    solids.push({
      id: `ind_crane_leg_${idx}`,
      minX: lx - 0.52,
      maxX: lx + 0.52,
      minZ: lz - 0.52,
      maxZ: lz + 0.52,
      topY: INDUSTRIAL_Y + 14.5,
      solid: true,
    });
  });

  // Stacked cargo pallets
  const palletSpots: Array<[number, number]> = [
    [237.4, -15.5],
    [237.4, -21.5],
    [234.8, 36.5],
    [234.8, 46.0],
    [268.2, -16.5],
    [268.2, 16.5],
  ];
  palletSpots.forEach(([px, pz], idx) => {
    solids.push({
      id: `ind_pallet_${idx}`,
      minX: px - 0.95,
      maxX: px + 0.95,
      minZ: pz - 0.85,
      maxZ: pz + 0.85,
      topY: INDUSTRIAL_Y + 1.85,
      solid: true,
    });
  });

  // Timber cable spools
  const spoolSpots: Array<[number, number]> = [
    [235.2, 29.0],
    [235.2, 31.8],
  ];
  spoolSpots.forEach(([sx, sz], idx) => {
    solids.push({
      id: `ind_spool_${idx}`,
      minX: sx - 1.05,
      maxX: sx + 1.05,
      minZ: sz - 0.55,
      maxZ: sz + 0.55,
      topY: INDUSTRIAL_Y + 2.1,
      solid: true,
    });
  });

  // Oil drum clusters
  const drumClusters: Array<[number, number]> = [
    [237.4, 10.8],
    [268.2, -2.2],
    [268.2, 25.2],
  ];
  drumClusters.forEach(([dx, dz], idx) => {
    solids.push({
      id: `ind_drums_${idx}`,
      minX: dx - 0.38,
      maxX: dx + 1.08,
      minZ: dz - 0.98,
      maxZ: dz + 0.62,
      topY: INDUSTRIAL_Y + 1.05,
      solid: true,
    });
  });

  return { solids, surfaces };
}

const builtVanZones = buildVanZoneColliders();
export const VAN_ZONE_SOLID_COLLIDERS: Box2D[] = builtVanZones.solids;
export const VAN_ZONE_WALKABLE_SURFACES: Box2D[] = builtVanZones.surfaces;
