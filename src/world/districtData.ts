import type { Box2D, BuildingSpec, PropPoint, RoadRect } from './neighbourhoodData';

export interface SpeedBumpSpec {
  id: string;
  x: number;
  z: number;
  /** Width along X (meters) */
  lenX: number;
  /** Width along Z (meters) */
  lenZ: number;
  /** Peak height above road surface (meters) */
  height: number;
  /** Direction of travel across bump ('x' or 'z') */
  axis: 'x' | 'z';
}

export interface MarketStallSpec {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  rotY: number;
  canopyColor: string;
  crateColor: string;
}

// Initial parked vehicle coordinates right in front of the Diliveri Depot courtyard (immediately visible from spawn!)
export const VEHICLE_SPAWNS = {
  bike: { x: -8.8, y: 0.16, z: 8.6, yaw: Math.PI * 0.56 },
  moto: { x: -3.2, y: 0.025, z: 4.0, yaw: Math.PI * 0.54 },
  van: { x: -2.4, y: 0.025, z: 12.6, yaw: 0 },
} as const;

/**
 * District layout overview (connects seamlessly to Neighbourhood's East avenue at x = 46, z = 0):
 * - Connecting Boulevard: x = 46..92, z in [-6.5, 6.5], y = 0.025, 2 speed bumps at x=64 & x=80
 * - Market District (Chợ Nhỏ): x = 92..136, z in [-40, 40], wide 14m avenue + colourful market stalls
 * - North Market Hill: z = -18..-40 rising smoothly to y = +2.35m (tests bicycle uphill pedal effort!)
 * - Main Riverside Slope: x = 136..168, z in [-7.5, 7.5], descends smoothly y = 0.025 -> -3.8m
 * - South Return Slope: x = 136..168, z in [21, 33], connects y = 0.025 <-> -3.8m for full loop
 * - Riverside Promenade Road (Đường ven sông): x = 168..186, z in [-42, 42], y = -3.8m along Sông Chiều
 */
export const DISTRICT_CENTER = { x: 138, z: 0 };
export const RIVER_LEVEL_Y = -4.85;
export const RIVERSIDE_ROAD_Y = -3.8;
export const MARKET_HILL_TOP_Y = 2.35;

/**
 * Physical world barrier between Khu phố cũ (tier_0_foot) and Quận Ven Sông (tier_1_bike):
 * A 6.2m-wide sunken drainage canal (x = 48.4..54.6) with twin wooden launch ramps.
 * - On foot (sprint 6.2 m/s, jump 6.4 m/s): max horizontal leap is ~4.7m (< 6.2m) and
 *   East concrete canal wall (+1.50m) exceeds foot jump height (~1.14m). West service stairs
 *   let walkers climb cleanly back to Khu phố cũ with zero softlock.
 * - On bicycle / motorbike: hitting either wooden ramp at speed launches smoothly ~7–11m across!
 */
export const EAST_CANAL = {
  westRampStart: 46.0,
  minX: 48.4,
  maxX: 54.6,
  eastRampEnd: 57.0,
  bedY: -1.55,
  rampLipY: 0.46,
  halfZ: 8.8,
} as const;

/**
 * Physical steep pass ramp at the south end of Đường ven sông leading toward Chân đèo Đông / highway viaduct.
 * Steep climb (~32°) visually & physically communicates the higher-tier mountain pass ahead.
 */
export const EASTERN_PASS_RAMP = {
  minX: 168.5,
  maxX: 182.5,
  startZ: 38.6,
  endZ: 45.8,
  topY: 0.65,
} as const;

export const SPEED_BUMPS: SpeedBumpSpec[] = [
  { id: 'bump_blvd_1', x: 66, z: 0, lenX: 2.6, lenZ: 12.2, height: 0.22, axis: 'x' },
  { id: 'bump_blvd_2', x: 80, z: 0, lenX: 2.6, lenZ: 12.2, height: 0.24, axis: 'x' },
  { id: 'bump_crest', x: 135.5, z: 0, lenX: 2.8, lenZ: 13.0, height: 0.22, axis: 'x' },
  { id: 'bump_river_1', x: 175.5, z: -12, lenX: 12.4, lenZ: 2.6, height: 0.21, axis: 'z' },
];

export const DISTRICT_ROAD_RECTS: RoadRect[] = [
  // Connecting boulevard starting on East bank of East Canal (x = 54.6..93)
  { x: 73.8, z: 0, w: 38.4, d: 13, kind: 'road', y: 0.025 },
  // Market main east-west avenue
  { x: 114, z: 0, w: 46, d: 14, kind: 'road', y: 0.025 },
  // Market plaza north & south pedestrian/bike aprons
  { x: 114, z: -14, w: 38, d: 14, kind: 'plaza', y: 0.025 },
  { x: 114, z: 14, w: 38, d: 14, kind: 'plaza', y: 0.025 },
  // Market south cross road leading to southern return ramp
  { x: 114, z: 27, w: 44, d: 10, kind: 'road', y: 0.025 },
  // North market hill road & upper bakery terrace (elevation handled continuously)
  { x: 114, z: -30, w: 12, d: 22, kind: 'road', y: 0.025 },
  // Main riverside slope (visual mesh built continuously along slope; rect used for minimap)
  { x: 152, z: 0, w: 34, d: 14, kind: 'road', y: -1.9 },
  // South return slope (visual mesh built continuously; rect used for minimap)
  { x: 152, z: 27, w: 34, d: 11, kind: 'road', y: -1.9 },
  // Riverside promenade road
  { x: 175.5, z: 0, w: 15, d: 84, kind: 'road', y: RIVERSIDE_ROAD_Y },
  // Riverside stone embankment walkway
  { x: 184.5, z: 0, w: 4.2, d: 84, kind: 'sidewalk', y: RIVERSIDE_ROAD_Y + 0.14 },
];

export const MARKET_STALLS: MarketStallSpec[] = [
  // North market row (spaced widely so bike/moto can weave through comfortably)
  { id: 'stall_n1', x: 99, z: -11.2, w: 4.8, d: 3.0, rotY: 0, canopyColor: '#d96b4e', crateColor: '#c99b6a' },
  { id: 'stall_n2', x: 106, z: -11.2, w: 4.8, d: 3.0, rotY: 0, canopyColor: '#7f9b6f', crateColor: '#b88b5a' },
  { id: 'stall_n3', x: 122, z: -11.2, w: 4.8, d: 3.0, rotY: 0, canopyColor: '#dfa154', crateColor: '#c79968' },
  { id: 'stall_n4', x: 129, z: -11.2, w: 4.8, d: 3.0, rotY: 0, canopyColor: '#5d92a2', crateColor: '#b98d5d' },
  // South market row
  { id: 'stall_s1', x: 99, z: 11.2, w: 4.8, d: 3.0, rotY: Math.PI, canopyColor: '#dfa154', crateColor: '#c49664' },
  { id: 'stall_s2', x: 106, z: 11.2, w: 4.8, d: 3.0, rotY: Math.PI, canopyColor: '#d96b4e', crateColor: '#b6895a' },
  { id: 'stall_s3', x: 122, z: 11.2, w: 4.8, d: 3.0, rotY: Math.PI, canopyColor: '#7f9b6f', crateColor: '#c99b6a' },
  { id: 'stall_s4', x: 129, z: 11.2, w: 4.8, d: 3.0, rotY: Math.PI, canopyColor: '#c8735b', crateColor: '#b88c5e' },
];

export const DISTRICT_BUILDINGS: BuildingSpec[] = [
  // Boulevard framing shops (north & south of connecting avenue x = 56..86)
  {
    id: 'blvd_n1',
    x: 62,
    z: -13.5,
    w: 11,
    d: 8.5,
    h: 6.8,
    wallColor: '#f1e7d6',
    roofColor: '#be6a4c',
    trimColor: '#c89b72',
    roofType: 'terrace',
    facing: 'S',
    hasAwning: true,
    awningColor: '#d97a58',
    isShop: true,
  },
  {
    id: 'blvd_n2',
    x: 78,
    z: -13.5,
    w: 11,
    d: 8.5,
    h: 7.4,
    wallColor: '#e8dfd0',
    roofColor: '#9b6750',
    trimColor: '#8d9b8f',
    roofType: 'pitched',
    facing: 'S',
  },
  {
    id: 'blvd_s1',
    x: 62,
    z: 13.5,
    w: 11,
    d: 8.5,
    h: 6.4,
    wallColor: '#efe4d2',
    roofColor: '#b56c50',
    trimColor: '#cfa580',
    roofType: 'flat',
    facing: 'N',
    hasAwning: true,
    awningColor: '#7f9b6f',
    isShop: true,
  },
  {
    id: 'blvd_s2',
    x: 78,
    z: 13.5,
    w: 11,
    d: 8.5,
    h: 7.8,
    wallColor: '#f3ebdc',
    roofColor: '#c96f52',
    trimColor: '#c4aa8f',
    roofType: 'terrace',
    facing: 'N',
  },

  // Market West & East corner shophouses
  {
    id: 'mkt_w_n',
    x: 92,
    z: -25,
    w: 8.8,
    d: 14,
    h: 7.2,
    wallColor: '#efe5d4',
    roofColor: '#ba694c',
    trimColor: '#d48d63',
    roofType: 'terrace',
    facing: 'E',
  },
  {
    id: 'mkt_w_s',
    x: 92,
    z: 27,
    w: 8.8,
    d: 14,
    h: 6.6,
    wallColor: '#e9decb',
    roofColor: '#8e6d5a',
    trimColor: '#c2ad93',
    roofType: 'flat',
    facing: 'E',
  },
  {
    id: 'mkt_e_n',
    x: 134,
    z: -26,
    w: 8.8,
    d: 15,
    h: 7.8,
    wallColor: '#f2e8d7',
    roofColor: '#c46c4f',
    trimColor: '#5c8c89',
    roofType: 'pitched',
    facing: 'W',
  },
  // Bakery at top of North Market Hill (Lò bánh mì dốc Bắc)
  {
    id: 'mkt_bakery_house',
    x: 114,
    z: -43.5,
    w: 12,
    d: 6.5,
    h: 5.8,
    wallColor: '#f5ecd9',
    roofColor: '#d4744e',
    trimColor: '#dfa154',
    roofType: 'pitched',
    facing: 'S',
    hasAwning: true,
    awningColor: '#d96b4e',
    isShop: true,
  },
  // South market framing terrace houses
  {
    id: 'mkt_s_row1',
    x: 108,
    z: 38.5,
    w: 14,
    d: 8.5,
    h: 7.0,
    wallColor: '#ece1ce',
    roofColor: '#a66248',
    trimColor: '#c8b094',
    roofType: 'flat',
    facing: 'N',
  },
  {
    id: 'mkt_s_row2',
    x: 126,
    z: 38.5,
    w: 14,
    d: 8.5,
    h: 6.4,
    wallColor: '#f1e7d5',
    roofColor: '#bd6d50',
    trimColor: '#8f9e8f',
    roofType: 'terrace',
    facing: 'N',
  },

  // Riverside ice factory & riverside shophouses (perched at riverside elevation y = -3.8)
  {
    id: 'river_ice_building',
    x: 162,
    z: 39.5,
    w: 14,
    d: 8.5,
    h: 6.5,
    wallColor: '#e4ecef',
    roofColor: '#5c8090',
    trimColor: '#5c8c89',
    roofType: 'flat',
    facing: 'N',
    hasAwning: true,
    awningColor: '#5d92a2',
    isShop: true,
  },
  {
    id: 'river_north_house',
    x: 162,
    z: -32,
    w: 11,
    d: 14,
    h: 7.4,
    wallColor: '#efe5d3',
    roofColor: '#c46c4f',
    trimColor: '#d09b72',
    roofType: 'pitched',
    facing: 'E',
  },
  {
    id: 'river_mid_n_house',
    x: 162,
    z: -14.5,
    w: 9.5,
    d: 10,
    h: 6.8,
    wallColor: '#f3ebdc',
    roofColor: '#9c634c',
    trimColor: '#c9a684',
    roofType: 'terrace',
    facing: 'E',
  },
  {
    id: 'river_mid_s_house',
    x: 162,
    z: 14.2,
    w: 9.5,
    d: 10,
    h: 6.4,
    wallColor: '#ede2cf',
    roofColor: '#b56c50',
    trimColor: '#8d9b8f',
    roofType: 'flat',
    facing: 'E',
  },
];

export const DISTRICT_TREES: PropPoint[] = [
  // Boulevard shade trees
  { x: 54, z: -8.6, scale: 1.05 },
  { x: 70, z: -8.6, scale: 1.1 },
  { x: 86, z: -8.6, scale: 1.0 },
  { x: 54, z: 8.6, scale: 1.05 },
  { x: 70, z: 8.6, scale: 1.0 },
  { x: 86, z: 8.6, scale: 1.15 },
  // Market & hill trees
  { x: 96, z: -20, scale: 1.1 },
  { x: 130, z: -20, scale: 1.05 },
  { x: 102, z: -36, scale: 1.15 },
  { x: 134.5, z: -39.5, scale: 1.1 },
  { x: 98, z: 20.5, scale: 1.0 },
  { x: 128, z: 20.5, scale: 1.05 },
  // Slope flanks
  { x: 145, z: -9.8, scale: 1.2 },
  { x: 156, z: -9.8, scale: 1.15 },
  { x: 145, z: 9.8, scale: 1.15 },
  { x: 156, z: 9.8, scale: 1.2 },
  // Riverside weeping-style shade trees along embankment
  { x: 184.4, z: -36, scale: 1.25 },
  { x: 184.4, z: -18, scale: 1.2 },
  { x: 184.4, z: -4, scale: 1.3 },
  { x: 184.4, z: 12, scale: 1.22 },
  { x: 184.4, z: 32, scale: 1.28 },
];

export const DISTRICT_LAMPS: PropPoint[] = [
  { x: 58, z: -7.2, rotY: 0 },
  { x: 74, z: 7.2, rotY: Math.PI },
  { x: 100, z: -7.5, rotY: 0 },
  { x: 126, z: 7.5, rotY: Math.PI },
  { x: 148, z: -7.4, rotY: 0 },
  { x: 183.4, z: -30, rotY: -Math.PI / 2 },
  { x: 183.4, z: -10, rotY: -Math.PI / 2 },
  { x: 183.4, z: 10, rotY: -Math.PI / 2 },
  { x: 183.4, z: 30, rotY: -Math.PI / 2 },
];

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Continuous base elevation of the combined Neighbourhood + Riverside District terrain (excluding curbs/sidewalks).
 * - Neighbourhood & Market plaza: y = 0.025
 * - North Market Hill (x in [94..134], z from -18 to -38): rises smoothly to +2.35m
 * - Main & South Slopes (x from 136 to 168): descends smoothly from 0.025 to -3.8m
 * - Riverside Promenade (x >= 168): y = -3.8m
 * - Speed bumps add smooth cosine humps on top of road surface!
 */
export function sampleDistrictTerrainHeight(x: number, z: number): number {
  let y = 0.025;

  // 0. East Canal Gap (x = 46.0..57.0): physical terrain barrier requiring bicycle/motorbike speed to leap
  if (x >= EAST_CANAL.westRampStart && x <= EAST_CANAL.eastRampEnd && Math.abs(z) <= EAST_CANAL.halfZ) {
    if (x < EAST_CANAL.minX) {
      // West wooden launch ramp rising toward East bank (center travel lane |z| <= 5.4)
      if (Math.abs(z) <= 5.4) {
        const t = (x - EAST_CANAL.westRampStart) / (EAST_CANAL.minX - EAST_CANAL.westRampStart);
        return 0.025 + (EAST_CANAL.rampLipY - 0.025) * t * t;
      }
      return 0.025;
    }
    if (x > EAST_CANAL.maxX) {
      // East wooden return launch ramp rising toward West bank
      if (Math.abs(z) <= 5.4) {
        const t = (EAST_CANAL.eastRampEnd - x) / (EAST_CANAL.eastRampEnd - EAST_CANAL.maxX);
        return 0.025 + (EAST_CANAL.rampLipY - 0.025) * t * t;
      }
      return 0.025;
    }
    // Inside the 6.2m canal channel: West side stone steps (|z| in 5.5..8.6) allow smooth exit back to Khu phố cũ
    if (Math.abs(z) >= 5.5 && x <= EAST_CANAL.minX + 2.8) {
      const stairT = 1 - (x - EAST_CANAL.minX) / 2.8;
      return EAST_CANAL.bedY + (0.025 - EAST_CANAL.bedY) * stairT;
    }
    return EAST_CANAL.bedY;
  }

  // 1. East slope descent into the Riverside District (smooth cosine-like S-curve across x = 136..168)
  if (x > 136) {
    const t = smoothstep01((x - 136) / (168 - 136));
    y = 0.025 + (RIVERSIDE_ROAD_Y - 0.025) * t;
  }

  // 2. North Market Hill (climbable rise on north side of market square, x in [94..134], z < -17)
  if (x >= 92 && x <= 136 && z < -17) {
    const zBlend = smoothstep01((-17 - z) / (36 - 17));
    const xEdge =
      smoothstep01((x - 92) / 6) * smoothstep01((136 - x) / 6);
    y += (MARKET_HILL_TOP_Y - 0.025) * zBlend * xEdge;
  }

  // 2b. Steep Eastern Pass ramp at south end of Riverside road leading up toward the highway pass
  if (
    x >= EASTERN_PASS_RAMP.minX &&
    x <= EASTERN_PASS_RAMP.maxX &&
    z > EASTERN_PASS_RAMP.startZ &&
    z <= EASTERN_PASS_RAMP.endZ + 1.2
  ) {
    const t = smoothstep01(
      (z - EASTERN_PASS_RAMP.startZ) / (EASTERN_PASS_RAMP.endZ - EASTERN_PASS_RAMP.startZ),
    );
    y = RIVERSIDE_ROAD_Y + (EASTERN_PASS_RAMP.topY - RIVERSIDE_ROAD_Y) * t;
  }

  // 3. Road speed bumps (subtle smooth humps that give small air when crossed fast!)
  for (let i = 0; i < SPEED_BUMPS.length; i++) {
    const b = SPEED_BUMPS[i];
    const halfX = b.lenX * 0.5;
    const halfZ = b.lenZ * 0.5;
    if (Math.abs(x - b.x) <= halfX && Math.abs(z - b.z) <= halfZ) {
      const u =
        b.axis === 'x'
          ? (x - b.x) / halfX
          : (z - b.z) / halfZ;
      const profile = Math.cos(u * Math.PI * 0.5);
      y += b.height * profile * profile;
    }
  }

  return y;
}

/**
 * Returns upward launch velocity (m/s) when a bicycle or motorbike hits either wooden
 * launch ramp lip of the East Canal at sufficient forward speed. Returns 0 otherwise.
 */
export function sampleCanalRampLaunch(x: number, z: number, vx: number): number {
  if (Math.abs(z) > 5.4) return 0;
  // West lip heading East into Quận Ven Sông
  if (x >= EAST_CANAL.minX - 1.1 && x <= EAST_CANAL.minX + 0.15 && vx >= 6.8) {
    return 6.6;
  }
  // East lip heading West back to Khu phố cũ
  if (x >= EAST_CANAL.maxX - 0.15 && x <= EAST_CANAL.maxX + 1.1 && vx <= -6.8) {
    return 6.6;
  }
  return 0;
}

/**
 * Returns the bump launch impulse factor (0..1) when crossing a speed bump crest at speed.
 */
export function sampleSpeedBumpCrest(x: number, z: number): number {
  for (let i = 0; i < SPEED_BUMPS.length; i++) {
    const b = SPEED_BUMPS[i];
    const halfX = b.lenX * 0.5;
    const halfZ = b.lenZ * 0.5;
    if (Math.abs(x - b.x) <= halfX && Math.abs(z - b.z) <= halfZ) {
      const u = b.axis === 'x' ? Math.abs(x - b.x) / halfX : Math.abs(z - b.z) / halfZ;
      if (u <= 0.45) {
        return 1 - u / 0.45;
      }
    }
  }
  return 0;
}

/**
 * Builds static 2D solid colliders and walkable surfaces for the Riverside & Market District.
 */
function buildDistrictColliders(): { solids: Box2D[]; surfaces: Box2D[] } {
  const solids: Box2D[] = [];
  const surfaces: Box2D[] = [];

  for (const b of DISTRICT_BUILDINGS) {
    const baseY = sampleDistrictTerrainHeight(b.x, b.z);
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

  for (const st of MARKET_STALLS) {
    solids.push({
      id: st.id,
      minX: st.x - st.w * 0.5,
      maxX: st.x + st.w * 0.5,
      minZ: st.z - st.d * 0.5,
      maxZ: st.z + st.d * 0.5,
      topY: 3.1,
      solid: true,
    });
  }

  // Boulevard north/south low walls keeping corridor tidy between x=46..90
  solids.push(
    { id: 'blvd_wall_n', minX: 46.5, maxX: 90, minZ: -9.8, maxZ: -8.8, topY: 2.2, solid: true },
    { id: 'blvd_wall_s', minX: 46.5, maxX: 90, minZ: 8.8, maxZ: 9.8, topY: 2.2, solid: true },
    // Sheer concrete East retaining wall inside the East Canal:
    // Anyone jumping OVER the canal at y > -0.05 sails cleanly over; anyone down inside the canal (y = -1.55)
    // physically hits the concrete bank wall instead of stepping up on foot.
    {
      id: 'canal_east_retaining_wall',
      minX: EAST_CANAL.maxX - 0.25,
      maxX: EAST_CANAL.maxX + 0.15,
      minZ: -EAST_CANAL.halfZ,
      maxZ: EAST_CANAL.halfZ,
      topY: -0.04,
      solid: true,
    },
    // Riverside stone embankment railing preventing riding into the river
    { id: 'river_rail_e', minX: 185.6, maxX: 187.2, minZ: -44, maxZ: 44, topY: RIVERSIDE_ROAD_Y + 2.0, solid: true },
    // North end of riverside road; south crest opens directly onto Đèo Đông (keep flank block west of pass)
    { id: 'river_end_n', minX: 158, maxX: 187, minZ: -44.5, maxZ: -42.5, topY: RIVERSIDE_ROAD_Y + 2.4, solid: true },
    { id: 'river_end_s_west', minX: 158, maxX: 168.4, minZ: 45.6, maxZ: 47.4, topY: EASTERN_PASS_RAMP.topY + 2.4, solid: true },
    // Slope terrace retaining dividers between main slope (z in -7..7) and south return slope (z in 21..33)
    { id: 'slope_bank_n', minX: 138, maxX: 157, minZ: -38, maxZ: -9.5, topY: 3.5, solid: true },
    { id: 'slope_bank_mid', minX: 138, maxX: 157, minZ: 9.5, maxZ: 19.5, topY: 3.5, solid: true },
  );

  // Tree trunk colliders inside playable bounds
  DISTRICT_TREES.forEach((t, i) => {
    solids.push({
      id: `dist_tree_${i}`,
      minX: t.x - 0.4,
      maxX: t.x + 0.4,
      minZ: t.z - 0.4,
      maxZ: t.z + 0.4,
      topY: sampleDistrictTerrainHeight(t.x, t.z) + 4.0,
      solid: true,
    });
  });

  // Embankment raised sidewalk surface
  surfaces.push({
    id: 'river_embankment',
    minX: 182.4,
    maxX: 186.2,
    minZ: -42,
    maxZ: 42,
    topY: RIVERSIDE_ROAD_Y + 0.14,
    solid: false,
  });

  return { solids, surfaces };
}

const builtDistrict = buildDistrictColliders();
export const DISTRICT_SOLID_COLLIDERS: Box2D[] = builtDistrict.solids;
export const DISTRICT_WALKABLE_SURFACES: Box2D[] = builtDistrict.surfaces;
