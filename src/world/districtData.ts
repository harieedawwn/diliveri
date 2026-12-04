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
  // North market front row (spaced widely so bike/moto can weave through comfortably)
  { id: 'stall_n1', x: 99, z: -11.2, w: 4.8, d: 3.0, rotY: 0, canopyColor: '#d96b4e', crateColor: '#c99b6a' },
  { id: 'stall_n2', x: 106, z: -11.2, w: 4.8, d: 3.0, rotY: 0, canopyColor: '#7f9b6f', crateColor: '#b88b5a' },
  { id: 'stall_n3', x: 122, z: -11.2, w: 4.8, d: 3.0, rotY: 0, canopyColor: '#dfa154', crateColor: '#c79968' },
  { id: 'stall_n4', x: 129, z: -11.2, w: 4.8, d: 3.0, rotY: 0, canopyColor: '#5d92a2', crateColor: '#b98d5d' },
  // North market back row flanking the central hill avenue
  { id: 'stall_n5', x: 99, z: -16.8, w: 4.6, d: 2.8, rotY: 0, canopyColor: '#c8735b', crateColor: '#c49664' },
  { id: 'stall_n6', x: 129, z: -16.8, w: 4.6, d: 2.8, rotY: 0, canopyColor: '#7f9b6f', crateColor: '#c99b6a' },
  // South market front row
  { id: 'stall_s1', x: 99, z: 11.2, w: 4.8, d: 3.0, rotY: Math.PI, canopyColor: '#dfa154', crateColor: '#c49664' },
  { id: 'stall_s2', x: 106, z: 11.2, w: 4.8, d: 3.0, rotY: Math.PI, canopyColor: '#d96b4e', crateColor: '#b6895a' },
  { id: 'stall_s3', x: 122, z: 11.2, w: 4.8, d: 3.0, rotY: Math.PI, canopyColor: '#7f9b6f', crateColor: '#c99b6a' },
  { id: 'stall_s4', x: 129, z: 11.2, w: 4.8, d: 3.0, rotY: Math.PI, canopyColor: '#c8735b', crateColor: '#b88c5e' },
  // South market back row
  { id: 'stall_s5', x: 99, z: 16.8, w: 4.6, d: 2.8, rotY: Math.PI, canopyColor: '#5d92a2', crateColor: '#b98d5d' },
  { id: 'stall_s6', x: 129, z: 16.8, w: 4.6, d: 2.8, rotY: Math.PI, canopyColor: '#dfa154', crateColor: '#c79968' },
];

export const DISTRICT_BUILDINGS: BuildingSpec[] = [
  // --- Boulevard framing shops + narrow Vietnamese tube houses + second-row backdrop (x = 56..86) ---
  {
    id: 'blvd_n1',
    x: 62,
    z: -14.2,
    w: 10.6,
    d: 8.6,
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
    id: 'blvd_n_mid',
    x: 70.0,
    z: -14.5,
    w: 4.8,
    d: 9.2,
    h: 8.6,
    wallColor: '#f5ecd9',
    roofColor: '#5c8486',
    trimColor: '#d98a64',
    roofType: 'terrace',
    facing: 'S',
    hasAwning: true,
    awningColor: '#5d92a2',
    isShop: true,
  },
  {
    id: 'blvd_n2',
    x: 78,
    z: -14.2,
    w: 10.6,
    d: 8.6,
    h: 7.4,
    wallColor: '#e8dfd0',
    roofColor: '#9b6750',
    trimColor: '#8d9b8f',
    roofType: 'pitched',
    facing: 'S',
  },
  {
    id: 'blvd_n_back1',
    x: 61.5,
    z: -27.5,
    w: 12.2,
    d: 9.5,
    h: 8.8,
    wallColor: '#ece1ce',
    roofColor: '#b56c50',
    trimColor: '#c2ad93',
    roofType: 'pitched',
    facing: 'S',
  },
  {
    id: 'blvd_n_back2',
    x: 76.5,
    z: -27.5,
    w: 12.0,
    d: 9.5,
    h: 7.8,
    wallColor: '#f2e8d7',
    roofColor: '#8d6c5a',
    trimColor: '#b5a28c',
    roofType: 'terrace',
    facing: 'S',
  },
  {
    id: 'blvd_s1',
    x: 62,
    z: 14.2,
    w: 10.6,
    d: 8.6,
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
    id: 'blvd_s_mid',
    x: 70.0,
    z: 14.5,
    w: 4.8,
    d: 9.2,
    h: 8.2,
    wallColor: '#ede0cc',
    roofColor: '#c46c4f',
    trimColor: '#dfa154',
    roofType: 'pitched',
    facing: 'N',
    hasAwning: true,
    awningColor: '#d96b4e',
    isShop: true,
  },
  {
    id: 'blvd_s2',
    x: 78,
    z: 14.2,
    w: 10.6,
    d: 8.6,
    h: 7.8,
    wallColor: '#f3ebdc',
    roofColor: '#c96f52',
    trimColor: '#c4aa8f',
    roofType: 'terrace',
    facing: 'N',
  },
  {
    id: 'blvd_s_back1',
    x: 61.5,
    z: 27.5,
    w: 12.2,
    d: 9.5,
    h: 8.0,
    wallColor: '#e7ddcb',
    roofColor: '#9c634c',
    trimColor: '#8d9b8f',
    roofType: 'flat',
    facing: 'N',
  },
  {
    id: 'blvd_s_back2',
    x: 76.5,
    z: 27.5,
    w: 12.0,
    d: 9.5,
    h: 8.6,
    wallColor: '#f0e6d5',
    roofColor: '#be6a4c',
    trimColor: '#c8b094',
    roofType: 'pitched',
    facing: 'N',
  },

  // --- Market West, North Hill & East corner shophouses (strictly clear of north_gate_launch_ramp x=121.5..131.5) ---
  {
    id: 'mkt_w_n',
    x: 91.5,
    z: -25.0,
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
    id: 'hill_w_1',
    x: 101.2,
    z: -28.8,
    w: 8.0,
    d: 8.8,
    h: 6.4,
    wallColor: '#f4ecde',
    roofColor: '#c46c4f',
    trimColor: '#7f9b6f',
    roofType: 'pitched',
    facing: 'E',
    hasAwning: true,
    awningColor: '#d98a4e',
    isShop: true,
  },
  {
    id: 'hill_w_2',
    x: 101.2,
    z: -39.8,
    w: 8.0,
    d: 8.6,
    h: 7.2,
    wallColor: '#eae0ce',
    roofColor: '#8f6956',
    trimColor: '#c4aa8f',
    roofType: 'terrace',
    facing: 'E',
  },
  {
    id: 'mkt_w_s',
    x: 91.5,
    z: 27.0,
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
    x: 137.4,
    z: -23.0,
    w: 8.6,
    d: 13.0,
    h: 7.8,
    wallColor: '#f2e8d7',
    roofColor: '#c46c4f',
    trimColor: '#5c8c89',
    roofType: 'pitched',
    facing: 'W',
  },
  {
    id: 'hill_e_north',
    x: 141.0,
    z: -38.0,
    w: 9.4,
    d: 9.5,
    h: 7.4,
    wallColor: '#ede2cf',
    roofColor: '#a66248',
    trimColor: '#d09b72',
    roofType: 'terrace',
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

  // --- Hillside Terraced Houses filling the Slope Banks between Chợ Nhỏ & Đường ven sông ---
  {
    id: 'slope_n_villa',
    x: 149.2,
    z: -16.8,
    w: 9.2,
    d: 9.4,
    h: 7.2,
    wallColor: '#f3ebdc',
    roofColor: '#c86245',
    trimColor: '#cfa580',
    roofType: 'pitched',
    facing: 'S',
    hasAwning: true,
    awningColor: '#d97a58',
    isShop: true,
  },
  {
    id: 'slope_n_upper',
    x: 150.2,
    z: -31.5,
    w: 9.0,
    d: 10.4,
    h: 8.0,
    wallColor: '#e9dfd0',
    roofColor: '#8c6958',
    trimColor: '#5c8c89',
    roofType: 'terrace',
    facing: 'W',
  },
  {
    id: 'slope_mid_west',
    x: 138.2,
    z: 14.4,
    w: 6.2,
    d: 7.4,
    h: 6.4,
    wallColor: '#f0e4d2',
    roofColor: '#b56c50',
    trimColor: '#d48d63',
    roofType: 'flat',
    facing: 'W',
  },
  {
    id: 'slope_mid_house',
    x: 148.0,
    z: 14.4,
    w: 10.2,
    d: 7.4,
    h: 6.8,
    wallColor: '#f4ecde',
    roofColor: '#c46c4f',
    trimColor: '#8d9b8f',
    roofType: 'pitched',
    facing: 'N',
    hasAwning: true,
    awningColor: '#7f9b6f',
    isShop: true,
  },
  {
    id: 'slope_s_row',
    x: 144.8,
    z: 39.5,
    w: 12.6,
    d: 8.5,
    h: 7.4,
    wallColor: '#ebe0ce',
    roofColor: '#9c634c',
    trimColor: '#c2ad93',
    roofType: 'terrace',
    facing: 'N',
  },

  // --- Riverside ice factory & dense riverside shophouse row (perched at riverside elevation y = -3.8) ---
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
    id: 'river_n_corner',
    x: 162.5,
    z: -48.2,
    w: 11.5,
    d: 7.2,
    h: 7.8,
    wallColor: '#ece1ce',
    roofColor: '#b56c50',
    trimColor: '#c9b49b',
    roofType: 'terrace',
    facing: 'E',
  },
  {
    id: 'river_north_house',
    x: 162,
    z: -32,
    w: 11,
    d: 13.6,
    h: 7.4,
    wallColor: '#efe5d3',
    roofColor: '#c46c4f',
    trimColor: '#d09b72',
    roofType: 'pitched',
    facing: 'E',
  },
  {
    id: 'river_n_infill',
    x: 162,
    z: -22.2,
    w: 9.2,
    d: 4.8,
    h: 6.2,
    wallColor: '#f5ecd9',
    roofColor: '#5c8486',
    trimColor: '#dfa154',
    roofType: 'flat',
    facing: 'E',
    hasAwning: true,
    awningColor: '#d96b4e',
    isShop: true,
  },
  {
    id: 'river_mid_n_house',
    x: 162,
    z: -14.2,
    w: 9.5,
    d: 9.8,
    h: 6.8,
    wallColor: '#f3ebdc',
    roofColor: '#9c634c',
    trimColor: '#c9a684',
    roofType: 'terrace',
    facing: 'E',
    hasAwning: true,
    awningColor: '#dfa154',
    isShop: true,
  },
  {
    id: 'river_mid_s_house',
    x: 162,
    z: 14.2,
    w: 9.5,
    d: 9.8,
    h: 6.4,
    wallColor: '#ede2cf',
    roofColor: '#b56c50',
    trimColor: '#8d9b8f',
    roofType: 'flat',
    facing: 'E',
    hasAwning: true,
    awningColor: '#c8735b',
    isShop: true,
  },
];

export const DISTRICT_TREES: PropPoint[] = [
  // Boulevard shade trees & backyard garden grove
  { x: 54, z: -8.6, scale: 1.05 },
  { x: 64, z: -8.6, scale: 0.96 },
  { x: 74, z: -8.6, scale: 1.1 },
  { x: 86, z: -8.6, scale: 1.0 },
  { x: 54, z: 8.6, scale: 1.05 },
  { x: 64, z: 8.6, scale: 0.98 },
  { x: 74, z: 8.6, scale: 1.02 },
  { x: 86, z: 8.6, scale: 1.15 },
  { x: 53.5, z: -21.5, scale: 1.25 },
  { x: 69.5, z: -22.2, scale: 1.18 },
  { x: 85.2, z: -21.0, scale: 1.22 },
  { x: 53.5, z: 21.5, scale: 1.22 },
  { x: 69.5, z: 22.2, scale: 1.15 },
  { x: 85.2, z: 21.0, scale: 1.2 },
  // Market & North Market Hill shade trees (strictly clear of north_gate_launch_ramp x=121.5..131.5, z=-44.5..-26.5!)
  { x: 94.8, z: -20.2, scale: 1.1 },
  { x: 132.4, z: -19.8, scale: 1.05 },
  { x: 106.4, z: -34.8, scale: 1.12 },
  { x: 106.4, z: -24.2, scale: 1.04 },
  { x: 134.8, z: -36.5, scale: 1.14 }, // Relocated cleanly East of north_gate_launch_ramp!
  { x: 134.5, z: -44.2, scale: 1.2 },
  { x: 106.2, z: -46.2, scale: 1.22 },
  { x: 96.5, z: 20.8, scale: 1.02 },
  { x: 129.8, z: 20.8, scale: 1.06 },
  { x: 98.5, z: 34.8, scale: 1.12 },
  { x: 135.8, z: 35.0, scale: 1.15 },
  // Slope terrace lush flank trees
  { x: 141.5, z: -9.8, scale: 1.16 },
  { x: 148.5, z: -9.8, scale: 1.22 },
  { x: 155.8, z: -9.8, scale: 1.15 },
  { x: 141.8, z: 9.8, scale: 1.14 },
  { x: 149.0, z: 9.8, scale: 1.18 },
  { x: 155.8, z: 9.8, scale: 1.2 },
  { x: 143.2, z: -26.8, scale: 1.24 },
  { x: 154.6, z: -24.5, scale: 1.18 },
  { x: 153.5, z: 36.2, scale: 1.2 },
  // Riverside promenade weeping-style shade trees along embankment & back terrace
  { x: 184.4, z: -38.5, scale: 1.28 },
  { x: 184.4, z: -30.5, scale: 1.18 },
  { x: 184.4, z: -18.0, scale: 1.22 },
  { x: 184.4, z: -9.5, scale: 1.26 },
  { x: 184.4, z: -1.5, scale: 1.22 },
  { x: 184.4, z: 12.2, scale: 1.24 },
  { x: 184.4, z: 23.5, scale: 1.2 },
  { x: 184.4, z: 33.5, scale: 1.28 },
  { x: 170.5, z: -46.8, scale: 1.32 },
  { x: 178.5, z: -46.8, scale: 1.26 },
];

export const DISTRICT_LAMPS: PropPoint[] = [
  { x: 58, z: -7.4, rotY: 0 },
  { x: 74, z: 7.4, rotY: Math.PI },
  { x: 84, z: -7.4, rotY: 0 },
  { x: 100, z: -7.5, rotY: 0 },
  { x: 126, z: 7.5, rotY: Math.PI },
  { x: 144, z: -7.4, rotY: 0 },
  { x: 156, z: 7.4, rotY: Math.PI },
  { x: 183.4, z: -34, rotY: -Math.PI / 2 },
  { x: 183.4, z: -14, rotY: -Math.PI / 2 },
  { x: 183.4, z: 9, rotY: -Math.PI / 2 },
  { x: 183.4, z: 28, rotY: -Math.PI / 2 },
];

/** Shared prop coordinates (used by both RiversideDistrict rendering & buildDistrictColliders so visuals === hitboxes) */
export const DISTRICT_PARASOLS: ReadonlyArray<[number, number]> = [
  [105.6, -16.0],
  [122.4, -16.0],
  [105.6, 16.0],
  [122.4, 16.0],
  [184.3, -20.5],
  [184.3, 18.2],
  [184.3, -12.5],
  [167.8, -22.2], // Café table right outside river_n_infill shop!
];

export const DISTRICT_PLANTERS: ReadonlyArray<[number, number]> = [
  [57.5, -8.3],
  [67.5, -8.3],
  [79.5, -8.3],
  [88.2, -8.3],
  [57.5, 8.3],
  [67.5, 8.3],
  [79.5, 8.3],
  [88.2, 8.3],
  [105.6, -19.2],
  [122.4, -19.2],
  [105.6, 19.2],
  [122.4, 19.2],
  [108.4, -36.5],
  [119.6, -36.5],
  [167.4, -14.5],
  [167.4, 14.5],
  [184.5, -34.5],
  [184.5, -15.5],
  [184.5, -5.5],
  [184.5, 9.2],
  [184.5, 21.5],
  [184.5, 36.2],
];

export const DISTRICT_BENCHES: ReadonlyArray<{ x: number; z: number; rotY: number }> = [
  { x: 61.5, z: -8.1, rotY: 0 },
  { x: 81.5, z: 8.1, rotY: Math.PI },
  { x: 109.2, z: -18.9, rotY: 0 },
  { x: 118.8, z: 18.9, rotY: Math.PI },
  { x: 184.6, z: -29.0, rotY: -Math.PI / 2 },
  { x: 184.6, z: -7.5, rotY: -Math.PI / 2 },
  { x: 184.6, z: 14.8, rotY: -Math.PI / 2 },
  { x: 184.6, z: 26.8, rotY: -Math.PI / 2 },
];

export const DISTRICT_PARKED_SCOOTERS: ReadonlyArray<{ x: number; z: number; rotY: number }> = [
  { x: 62.5, z: -8.1, rotY: 0.4 },
  { x: 76.2, z: 8.1, rotY: -0.5 },
  { x: 96.4, z: -8.2, rotY: 0.25 },
  { x: 131.6, z: 8.2, rotY: -2.8 },
  { x: 109.8, z: -39.2, rotY: 0.6 },
  { x: 167.6, z: -10.8, rotY: 1.3 },
  { x: 167.6, z: 11.2, rotY: 1.8 },
  { x: 167.6, z: -31.8, rotY: 1.45 },
];

export const DISTRICT_UTILITY_POLES: ReadonlyArray<[number, number]> = [
  [56.2, -8.7],
  [72.0, -8.7],
  [88.0, -8.7],
  [104.0, -8.4],
  [124.0, -8.4],
  [136.5, -8.6],
  [56.2, 8.7],
  [72.0, 8.7],
  [88.0, 8.7],
  [104.0, 8.4],
  [124.0, 8.4],
  [136.5, 8.6],
];

export const RIVERSIDE_TEA_PAVILION = { x: 184.2, z: 4.0, halfW: 1.55, halfD: 2.05 } as const;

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
    const baseY = sampleDistrictTerrainHeight(st.x, st.z);
    solids.push({
      id: st.id,
      minX: st.x - st.w * 0.5,
      maxX: st.x + st.w * 0.5,
      minZ: st.z - st.d * 0.5,
      maxZ: st.z + st.d * 0.5,
      topY: baseY + 3.1,
      solid: true,
    });
  }

  // Boulevard north/south low walls keeping corridor tidy between x=46..90
  solids.push(
    { id: 'blvd_wall_n', minX: 46.5, maxX: 90, minZ: -9.8, maxZ: -8.8, topY: 2.2, solid: true },
    { id: 'blvd_wall_s', minX: 46.5, maxX: 90, minZ: 8.8, maxZ: 9.8, topY: 2.2, solid: true },
    // Gateway welcome pillars at x = 46.2 flanking East exit
    { id: 'gateway_pillar_n', minX: 45.45, maxX: 46.95, minZ: -8.55, maxZ: -7.05, topY: 3.8, solid: true },
    { id: 'gateway_pillar_s', minX: 45.45, maxX: 46.95, minZ: 7.05, maxZ: 8.55, topY: 3.8, solid: true },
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
    // Riverside stone embankment railing preventing riding or jumping off the slope into Sông Chiều
    { id: 'river_rail_e', minX: 185.6, maxX: 189.2, minZ: -44, maxZ: 45.5, topY: RIVERSIDE_ROAD_Y + 5.2, solid: true },
    // North end of riverside road; south crest opens directly onto Đèo Đông (keep flank block west of pass)
    { id: 'river_end_n', minX: 158, maxX: 189.2, minZ: -44.8, maxZ: -42.5, topY: RIVERSIDE_ROAD_Y + 4.8, solid: true },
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

  // Gooseneck streetlamps & wooden utility poles
  DISTRICT_LAMPS.forEach((l, i) => {
    solids.push({
      id: `dist_lamp_${i}`,
      minX: l.x - 0.2,
      maxX: l.x + 0.2,
      minZ: l.z - 0.2,
      maxZ: l.z + 0.2,
      topY: sampleDistrictTerrainHeight(l.x, l.z) + 5.2,
      solid: true,
    });
  });

  DISTRICT_UTILITY_POLES.forEach(([px, pz], i) => {
    solids.push({
      id: `dist_pole_${i}`,
      minX: px - 0.22,
      maxX: px + 0.22,
      minZ: pz - 0.22,
      maxZ: pz + 0.22,
      topY: sampleDistrictTerrainHeight(px, pz) + 7.2,
      solid: true,
    });
  });

  // Market & Riverside café parasol tables
  DISTRICT_PARASOLS.forEach(([px, pz], i) => {
    const py = sampleDistrictTerrainHeight(px, pz) + (px >= 182.4 ? 0.14 : 0);
    solids.push({
      id: `dist_parasol_${i}`,
      minX: px - 0.68,
      maxX: px + 0.68,
      minZ: pz - 0.68,
      maxZ: pz + 0.68,
      topY: py + 2.7,
      solid: true,
    });
  });

  // Terracotta flower planters
  DISTRICT_PLANTERS.forEach(([px, pz], i) => {
    const py = sampleDistrictTerrainHeight(px, pz) + (px >= 182.4 ? 0.14 : 0);
    solids.push({
      id: `dist_planter_${i}`,
      minX: px - 0.44,
      maxX: px + 0.44,
      minZ: pz - 0.44,
      maxZ: pz + 0.44,
      topY: py + 1.05,
      solid: true,
    });
  });

  // Roadside wooden benches
  DISTRICT_BENCHES.forEach((b, i) => {
    const py = sampleDistrictTerrainHeight(b.x, b.z) + (b.x >= 182.4 ? 0.14 : 0);
    const alongZ = Math.abs(Math.sin(b.rotY)) > 0.5;
    const hw = alongZ ? 0.34 : 0.92;
    const hd = alongZ ? 0.92 : 0.34;
    solids.push({
      id: `dist_bench_${i}`,
      minX: b.x - hw,
      maxX: b.x + hw,
      minZ: b.z - hd,
      maxZ: b.z + hd,
      topY: py + 0.95,
      solid: true,
    });
  });

  // Parked curbside scooters / bikes
  DISTRICT_PARKED_SCOOTERS.forEach((s, i) => {
    const py = sampleDistrictTerrainHeight(s.x, s.z);
    solids.push({
      id: `dist_scooter_${i}`,
      minX: s.x - 0.55,
      maxX: s.x + 0.55,
      minZ: s.z - 0.55,
      maxZ: s.z + 0.55,
      topY: py + 1.15,
      solid: true,
    });
  });

  // Riverside Tea Pavilion Gazebo corner posts (player can walk inside pavilion, collides cleanly with posts)
  {
    const gx = RIVERSIDE_TEA_PAVILION.x;
    const gz = RIVERSIDE_TEA_PAVILION.z;
    const gy = RIVERSIDE_ROAD_Y + 0.14;
    let pIdx = 0;
    for (const sx of [-RIVERSIDE_TEA_PAVILION.halfW + 0.15, RIVERSIDE_TEA_PAVILION.halfW - 0.15]) {
      for (const sz of [-RIVERSIDE_TEA_PAVILION.halfD + 0.15, RIVERSIDE_TEA_PAVILION.halfD - 0.15]) {
        solids.push({
          id: `river_pavilion_post_${pIdx++}`,
          minX: gx + sx - 0.18,
          maxX: gx + sx + 0.18,
          minZ: gz + sz - 0.18,
          maxZ: gz + sz + 0.18,
          topY: gy + 3.2,
          solid: true,
        });
      }
    }
  }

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
