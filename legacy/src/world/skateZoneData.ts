import type { Box2D, RoadRect } from './neighbourhoodData';

/**
 * Elevated Rooftop & Overpass Skate Zone ("Tầng mái & Cầu vượt") for tier_4_gravboots.
 *
 * Physical progression gate (NO invisible walls):
 * - At North Market Hill (x = 122..131, z = -26..-44), a steep concrete launch ramp climbs
 *   from y = 2.0m to y = 6.2m pointing North across a 14m architectural gap to the Overpass
 *   Entry Deck (y = 8.4m, z = -58).
 * - On foot/bike/van, the 14m uphill gap is physically unjumpable; with Gravboots flow speed
 *   (16–23 m/s) + ramp jump momentum, the courier clears it cleanly and lands on the overpass.
 *
 * Skate geometry primitives:
 * - Sloped ramps (launch ramps & downward slope-aligned landing ramps)
 * - Parametric 3D grind rails (evaluated smoothly via t in [0, 1], zero positional jitter)
 * - Parametric curved skate walls (cylindrical quarter-pipe/banked arcs for smooth wall-riding)
 */

export const OVERPASS_Y = 8.4;
export const EAST_ROOF_Y = 12.6;
export const SKYBRIDGE_Y = 13.8;
export const WIND_TOWER_Y = 17.5;

export const ROOFTOP_SPAWN = {
  x: 102,
  y: OVERPASS_Y,
  z: -65,
  yaw: Math.PI * 0.5, // Looking East down the overpass toward the rails, launch ramp & curved wall
} as const;

export const ELEVATED_DESTINATIONS = {
  overpass_kiosk: { x: 114, z: -64, y: OVERPASS_Y },
  rooftop_greenhouse: { x: 154, z: -100, y: EAST_ROOF_Y },
  wind_tower_deck: { x: 45, z: -96, y: WIND_TOWER_Y },
} as const;

export interface SkateDeck {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
  /** Building/pillar base height underneath for stylized architectural columns */
  baseY: number;
  color: string;
  trimColor: string;
}

export interface SkateRamp {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Axis along which elevation changes ('x' or 'z') */
  axis: 'x' | 'z';
  /** Elevation at min side of axis */
  startY: number;
  /** Elevation at max side of axis */
  endY: number;
  color: string;
}

export interface SkateRail {
  id: string;
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  /** Optional subtle upward arch height at midpoint t = 0.5 */
  archY: number;
}

export interface CurvedSkateWall {
  id: string;
  /** Arc center in world XZ */
  cx: number;
  cz: number;
  /** Arc radius (m) */
  radius: number;
  /** Start & end angle in radians (atan2(z - cz, x - cx)) */
  startAngle: number;
  endAngle: number;
  baseY: number;
  height: number;
  /** Which face of the cylindrical arc skaters ride: 'inner' (concave bowl) or 'outer' */
  rideSide: 'inner' | 'outer';
}

export const SKATE_DECKS: ReadonlyArray<SkateDeck> = [
  // 1. North Sky Overpass (Cầu vượt Bắc)
  {
    id: 'overpass_deck',
    minX: 90,
    maxX: 144,
    minZ: -73,
    maxZ: -57,
    topY: OVERPASS_Y,
    baseY: -1.0,
    color: '#e6ddd0',
    trimColor: '#c96b4d',
  },
  // 2. East Rooftop Terrace (Vườn kính sân thượng)
  {
    id: 'east_rooftop_deck',
    minX: 134,
    maxX: 166,
    minZ: -109,
    maxZ: -81,
    topY: EAST_ROOF_Y,
    baseY: -1.0,
    color: '#ece3d5',
    trimColor: '#5c8486',
  },
  // 3. Central Rooftop Skybridge (Sân thượng nối cầu)
  {
    id: 'central_skybridge_deck',
    minX: 74,
    maxX: 134,
    minZ: -105,
    maxZ: -87,
    topY: SKYBRIDGE_Y,
    baseY: -1.0,
    color: '#e9e0d2',
    trimColor: '#d27c54',
  },
  // 4. Tall Wind Tower Deck (Tháp gió tầng cao)
  {
    id: 'wind_tower_deck',
    minX: 33,
    maxX: 59,
    minZ: -109,
    maxZ: -83,
    topY: WIND_TOWER_Y,
    baseY: -1.0,
    color: '#f0e7d8',
    trimColor: '#c96b4d',
  },
  // 5. Mid-west stepping terrace (safety & combo line under return rail)
  {
    id: 'west_step_roof',
    minX: 60,
    maxX: 88,
    minZ: -78,
    maxZ: -62,
    topY: 11.4,
    baseY: -1.0,
    color: '#e5dcd0',
    trimColor: '#8d9b8f',
  },
];

export const SKATE_RAMPS: ReadonlyArray<SkateRamp> = [
  // Physical progression gate ramp from North Market Hill up toward Overpass (-Z rises)
  {
    id: 'north_gate_launch_ramp',
    minX: 121.5,
    maxX: 131.5,
    minZ: -44.5,
    maxZ: -26.5,
    axis: 'z',
    startY: 6.25, // north end (z = -44.5)
    endY: 1.95, // south end (z = -26.5, matches North Market Hill cleanly)
    color: '#d9cbb8',
  },
  // Overpass North Launch Ramp toward East Rooftop (-Z rises)
  {
    id: 'overpass_to_east_ramp',
    minX: 134.5,
    maxX: 143.5,
    minZ: -76.5,
    maxZ: -66.5,
    axis: 'z',
    startY: 11.5,
    endY: OVERPASS_Y,
    color: '#d9cbb8',
  },
  // East Rooftop South Landing Ramp (sloped downward heading North -Z to absorb landing cleanly!)
  {
    id: 'east_landing_slope',
    minX: 136.0,
    maxX: 152.0,
    minZ: -88.0,
    maxZ: -81.0,
    axis: 'z',
    startY: EAST_ROOF_Y, // z = -88 (deck level)
    endY: EAST_ROOF_Y + 1.15, // z = -81 (entry lip sloping down into terrace!)
    color: '#e2d7c7',
  },
  // East Rooftop -> Central Skybridge gentle ascent ramp (-X rises)
  {
    id: 'east_to_skybridge_ramp',
    minX: 126.0,
    maxX: 138.0,
    minZ: -102.0,
    maxZ: -90.0,
    axis: 'x',
    startY: SKYBRIDGE_Y, // x = 126
    endY: EAST_ROOF_Y, // x = 138
    color: '#ded2c2',
  },
  // Central Skybridge West Launch Ramp toward Tall Wind Tower (-X rises)
  {
    id: 'skybridge_to_tower_ramp',
    minX: 66.5,
    maxX: 78.5,
    minZ: -101.0,
    maxZ: -91.0,
    axis: 'x',
    startY: 16.5, // x = 66.5 launch lip
    endY: SKYBRIDGE_Y, // x = 78.5 deck level
    color: '#d9cbb8',
  },
  // Wind Tower East Landing Slope (sloping down heading West -X for buttery fragile-safe landings!)
  {
    id: 'tower_landing_slope',
    minX: 52.0,
    maxX: 59.0,
    minZ: -101.0,
    maxZ: -91.0,
    axis: 'x',
    startY: WIND_TOWER_Y, // x = 52
    endY: WIND_TOWER_Y + 1.1, // x = 59
    color: '#e2d7c7',
  },
  // Return slope from West Step Roof down to Overpass (+X descends)
  {
    id: 'west_step_to_overpass_ramp',
    minX: 83.0,
    maxX: 93.0,
    minZ: -72.0,
    maxZ: -62.0,
    axis: 'x',
    startY: 11.4, // x = 83
    endY: OVERPASS_Y, // x = 93
    color: '#ded2c2',
  },
];

export const SKATE_RAILS: ReadonlyArray<SkateRail> = [
  // Overpass South Edge Grind Rail (great starter rail right from ROOFTOP_SPAWN)
  {
    id: 'rail_overpass_south',
    x0: 94,
    y0: OVERPASS_Y + 0.72,
    z0: -59.0,
    x1: 138,
    y1: OVERPASS_Y + 0.72,
    z1: -59.0,
    archY: 0,
  },
  // Overpass North Edge Grind Rail (starts cleanly past Overpass Kiosk so zero wall intersection)
  {
    id: 'rail_overpass_north',
    x0: 115.6,
    y0: OVERPASS_Y + 0.72,
    z0: -71.2,
    x1: 134.5,
    y1: OVERPASS_Y + 0.72,
    z1: -71.2,
    archY: 0,
  },
  // Express Sky Rail bridging Overpass directly up to East Rooftop Terrace
  {
    id: 'rail_overpass_to_east',
    x0: 138,
    y0: OVERPASS_Y + 1.05,
    z0: -68.0,
    x1: 146,
    y1: EAST_ROOF_Y + 0.82,
    z1: -84.0,
    archY: 0.75,
  },
  // Central Skybridge Center Grind Rail
  {
    id: 'rail_skybridge_center',
    x0: 128,
    y0: SKYBRIDGE_Y + 0.75,
    z0: -96.0,
    x1: 80,
    y1: SKYBRIDGE_Y + 0.75,
    z1: -96.0,
    archY: 0.25,
  },
  // High Cable Rail spanning Skybridge -> Tall Wind Tower
  {
    id: 'rail_skybridge_to_tower',
    x0: 76,
    y0: SKYBRIDGE_Y + 0.95,
    z0: -90.2,
    x1: 56,
    y1: WIND_TOWER_Y + 0.8,
    z1: -90.2,
    archY: 0.85,
  },
  // Thrilling Express Descent Rail from Wind Tower -> West Step Roof -> Overpass
  {
    id: 'rail_tower_return',
    x0: 54,
    y0: WIND_TOWER_Y + 0.65,
    z0: -84.5,
    x1: 84,
    y1: 11.4 + 0.78,
    z1: -69.0,
    archY: 0.4,
  },
  // Street-level practice rail along East Boulevard north curb (so players can try grinding right in town!)
  {
    id: 'rail_street_practice',
    x0: 60,
    y0: 0.75,
    z0: -5.4,
    x1: 86,
    y1: 0.75,
    z1: -5.4,
    archY: 0,
  },
];

export const CURVED_SKATE_WALLS: ReadonlyArray<CurvedSkateWall> = [
  // 1. East Rooftop Sweeping Corner Wall — curves skaters cleanly from North (-Z) to West (-X)
  {
    id: 'wall_east_corner',
    cx: 146,
    cz: -92,
    radius: 15.2,
    startAngle: -0.08, // East-ish
    endAngle: -Math.PI * 0.56, // North-ish (note: in XZ, angle = atan2(z - cz, x - cx), so -PI/2 is North -Z!)
    baseY: EAST_ROOF_Y,
    height: 4.4,
    rideSide: 'inner',
  },
  // 2. Tall Wind Tower Curved Bowl Wall — wraps the West rim of the tower deck for high-bank carving
  {
    id: 'wall_tower_west_bowl',
    cx: 47,
    cz: -96,
    radius: 11.8,
    startAngle: Math.PI * 0.62,
    endAngle: Math.PI * 1.38,
    baseY: WIND_TOWER_Y,
    height: 4.6,
    rideSide: 'inner',
  },
];

/** Schematic road/deck rectangles for minimap & MapModal */
export const ELEVATED_MAP_RECTS: RoadRect[] = [
  { x: 126.5, z: -35.5, w: 10, d: 18, kind: 'road', y: 4.1 }, // Launch ramp
  { x: 117, z: -65, w: 54, d: 16, kind: 'road', y: OVERPASS_Y }, // Overpass
  { x: 150, z: -95, w: 32, d: 28, kind: 'road', y: EAST_ROOF_Y }, // East Rooftop
  { x: 104, z: -96, w: 60, d: 18, kind: 'road', y: SKYBRIDGE_Y }, // Central Skybridge
  { x: 46, z: -96, w: 26, d: 26, kind: 'road', y: WIND_TOWER_Y }, // Wind Tower
  { x: 74, z: -70, w: 28, d: 16, kind: 'road', y: 11.4 }, // West Step Roof
];

/**
 * Evaluates a point and unit tangent along a SkateRail at parameter t in [0, 1].
 * Zero allocations when writing into caller-provided output object.
 */
export function evaluateRailPoint(
  rail: SkateRail,
  t: number,
  out: { x: number; y: number; z: number; tx: number; ty: number; tz: number; length: number },
): void {
  const tc = Math.max(0, Math.min(1, t));
  const dx = rail.x1 - rail.x0;
  const dy = rail.y1 - rail.y0;
  const dz = rail.z1 - rail.z0;
  const arch = 4 * tc * (1 - tc) * rail.archY;
  const dArch = 4 * (1 - 2 * tc) * rail.archY;

  out.x = rail.x0 + dx * tc;
  out.y = rail.y0 + dy * tc + arch;
  out.z = rail.z0 + dz * tc;

  const tyRaw = dy + dArch;
  const len = Math.hypot(dx, tyRaw, dz) || 1;
  out.tx = dx / len;
  out.ty = tyRaw / len;
  out.tz = dz / len;
  out.length = Math.hypot(dx, dy, dz) || 1;
}

/**
 * Samples the highest elevated rooftop/overpass/ramp surface beneath (x, z)
 * that is at or below currentY + maxStepHeight, or null if none applies.
 */
export function sampleElevatedZoneHeight(
  x: number,
  z: number,
  currentY: number,
  maxStepHeight: number,
): number | null {
  let bestY: number | null = null;
  const limitY = currentY + maxStepHeight;

  for (let i = 0; i < SKATE_DECKS.length; i++) {
    const d = SKATE_DECKS[i];
    if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) {
      if (d.topY <= limitY && (bestY === null || d.topY > bestY)) {
        bestY = d.topY;
      }
    }
  }

  for (let i = 0; i < SKATE_RAMPS.length; i++) {
    const r = SKATE_RAMPS[i];
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      const t =
        r.axis === 'x'
          ? (x - r.minX) / Math.max(0.001, r.maxX - r.minX)
          : (z - r.minZ) / Math.max(0.001, r.maxZ - r.minZ);
      const tc = Math.max(0, Math.min(1, t));
      const ry = r.startY + (r.endY - r.startY) * tc;
      if (ry <= limitY && (bestY === null || ry > bestY)) {
        bestY = ry;
      }
    }
  }

  return bestY;
}

/**
 * Unbounded top surface elevation inside elevated rooftops (used for destination beacons).
 */
export function sampleElevatedTopHeight(x: number, z: number): number | null {
  return sampleElevatedZoneHeight(x, z, 100, 100);
}

/**
 * Small solid props on the elevated decks (kiosk booth, greenhouse frame, wind tower mast base).
 * Kept compact & well clear of landing ramps and rail lines so skaters never snag!
 */
export const ELEVATED_SOLID_COLLIDERS: Box2D[] = [
  // Overpass kiosk booth tucked on north-west corner of overpass deck
  {
    id: 'overpass_kiosk_booth',
    minX: 109.5,
    maxX: 114.0,
    minZ: -71.8,
    maxZ: -68.2,
    topY: OVERPASS_Y + 3.4,
    solid: true,
  },
  // Rooftop greenhouse glass house tucked on north-east corner of east terrace
  {
    id: 'rooftop_greenhouse_house',
    minX: 156.5,
    maxX: 164.0,
    minZ: -106.5,
    maxZ: -98.0,
    topY: EAST_ROOF_Y + 4.2,
    solid: true,
  },
  // Wind tower control mast base tucked on north-west corner of tower deck
  {
    id: 'wind_tower_mast_base',
    minX: 35.5,
    maxX: 40.5,
    minZ: -106.5,
    maxZ: -101.5,
    topY: WIND_TOWER_Y + 12.0,
    solid: true,
  },
];
