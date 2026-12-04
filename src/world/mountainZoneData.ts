import type { Box2D } from './neighbourhoodData';

export interface MountainPlateau {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  baseY: number;
  topY: number;
  /** Decorative stepped strata skirt width */
  skirt: number;
  hasPad?: boolean;
  padColor?: string;
}

export interface CrosswindCorridor {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  /** Normalized horizontal wind direction */
  dirX: number;
  dirZ: number;
  /** Peak wind push magnitude (m/s equivalent) */
  speed: number;
  /** Gust phase offset */
  phase: number;
}

export interface CrosswindSample {
  vx: number;
  vz: number;
  strength: number; // 0..1 normalized intensity
}

export interface MountainMapRect {
  x: number;
  z: number;
  w: number;
  d: number;
  kind: 'peak' | 'pad' | 'tower';
}

export const MOUNTAIN_SPAWN = {
  x: 13.0,
  y: 18.0,
  z: -66.0,
  yaw: Math.PI * 0.78, // Facing NW across the wind canyon toward the twin ridges & towering Wind Station
};

export const MOUNTAIN_WIND_TOWER = {
  x: -9.0,
  z: -119.0,
  baseY: 32.0,
  deckY: 44.0,
  rotorY: 52.0,
  rotorZ: -124.8,
} as const;

export const MOUNTAIN_PLATEAUS: ReadonlyArray<MountainPlateau> = [
  // 1. Foothill staging mesa (connects visually above old neighbourhood & west of elevated rooftops)
  {
    id: 'mtn_foothill_pad',
    minX: 4,
    maxX: 22,
    minZ: -74,
    maxZ: -58,
    baseY: 0,
    topY: 18.0,
    skirt: 5.5,
    hasPad: true,
    padColor: '#df6b4e',
  },
  // 2. West Ridge Relay plateau (destination: ridge_relay)
  {
    id: 'mtn_west_ridge',
    minX: -34,
    maxX: -12,
    minZ: -86,
    maxZ: -64,
    baseY: 0,
    topY: 26.0,
    skirt: 6.5,
    hasPad: true,
    padColor: '#e0914f',
  },
  // 3. East Buttress shelf (rest ledge across the crosswind gorge)
  {
    id: 'mtn_east_buttress',
    minX: 0,
    maxX: 18,
    minZ: -110,
    maxZ: -90,
    baseY: 0,
    topY: 28.0,
    skirt: 6.0,
    hasPad: false,
  },
  // 4. North Crater Bunker shelf (destination: crater_bunker)
  {
    id: 'mtn_north_bunker',
    minX: -46,
    maxX: -24,
    minZ: -114,
    maxZ: -92,
    baseY: 0,
    topY: 30.5,
    skirt: 6.5,
    hasPad: true,
    padColor: '#5c8486',
  },
  // 5. Summit mountain peak supporting the high Wind Station tower
  {
    id: 'mtn_summit_peak',
    minX: -20,
    maxX: 2,
    minZ: -130,
    maxZ: -108,
    baseY: 0,
    topY: 32.0,
    skirt: 7.5,
    hasPad: false,
  },
  // 6. High-tower Wind Station summit landing deck (y = 44m, destination: wind_station_summit)
  {
    id: 'mtn_wind_station_deck',
    minX: -16.5,
    maxX: -1.5,
    minZ: -126.5,
    maxZ: -111.5,
    baseY: 42.6,
    topY: 44.0,
    skirt: 0,
    hasPad: true,
    padColor: '#df6b4e',
  },
];

export const CROSSWIND_ZONES: ReadonlyArray<CrosswindCorridor> = [
  // Gorge wind sweeping East across the canyon between foothill pad & west ridge
  {
    id: 'wind_south_gorge',
    minX: -24,
    maxX: 16,
    minZ: -96,
    maxZ: -71,
    minY: 14,
    maxY: 42,
    dirX: 0.96,
    dirZ: 0.28,
    speed: 15.5,
    phase: 0.0,
  },
  // High canyon crosswind whipping West between east buttress, north bunker & tower
  {
    id: 'wind_north_canyon',
    minX: -42,
    maxX: 16,
    minZ: -116,
    maxZ: -93,
    minY: 20,
    maxY: 50,
    dirX: -0.97,
    dirZ: -0.24,
    speed: 17.5,
    phase: 1.9,
  },
  // Summit ridge gale blowing past the high Wind Station tower
  {
    id: 'wind_summit_gale',
    minX: -30,
    maxX: 10,
    minZ: -132,
    maxZ: -108,
    minY: 34,
    maxY: 64,
    dirX: 0.92,
    dirZ: -0.39,
    speed: 18.5,
    phase: 3.4,
  },
];

export const MOUNTAIN_MAP_RECTS: ReadonlyArray<MountainMapRect> = [
  { x: 13, z: -66, w: 18, d: 16, kind: 'pad' },
  { x: -23, z: -75, w: 22, d: 22, kind: 'peak' },
  { x: 9, z: -100, w: 18, d: 20, kind: 'peak' },
  { x: -35, z: -103, w: 22, d: 22, kind: 'peak' },
  { x: -9, z: -119, w: 22, d: 22, kind: 'peak' },
  { x: -9, z: -119, w: 15, d: 15, kind: 'tower' },
];

export const MOUNTAIN_SOLID_COLLIDERS: Box2D[] = [
  // Solid rock cores underneath plateaus (topY slightly below deck so player lands cleanly on top)
  ...MOUNTAIN_PLATEAUS.filter((p) => p.id !== 'mtn_wind_station_deck').map((p) => ({
    id: `${p.id}_rock`,
    minX: p.minX + 0.3,
    maxX: p.maxX - 0.3,
    minZ: p.minZ + 0.3,
    maxZ: p.maxZ - 0.3,
    topY: p.topY - 0.14,
    solid: true,
  })),
  // Wind Station central steel support column (between summit peak y=32 and deck y=44)
  {
    id: 'wind_station_shaft',
    minX: -12.6,
    maxX: -5.4,
    minZ: -122.6,
    maxZ: -115.4,
    topY: 43.8,
    solid: true,
  },
  // Wind Station control cabin on rear-north edge of summit deck
  {
    id: 'wind_station_cabin',
    minX: -14.8,
    maxX: -10.4,
    minZ: -125.2,
    maxZ: -120.8,
    topY: 47.6,
    solid: true,
  },
  // Ridge Relay small equipment shack
  {
    id: 'ridge_relay_shack',
    minX: -32.2,
    maxX: -27.8,
    minZ: -83.8,
    maxZ: -79.4,
    topY: 29.2,
    solid: true,
  },
  // North Bunker bulkhead wall
  {
    id: 'crater_bunker_bulkhead',
    minX: -44.2,
    maxX: -39.2,
    minZ: -111.5,
    maxZ: -105.5,
    topY: 34.4,
    solid: true,
  },
];

/**
 * Samples the highest walkable mountain plateau or Wind Station deck directly beneath (x, z)
 * at or below currentY + maxStepHeight.
 */
export function sampleMountainZoneHeight(
  x: number,
  z: number,
  currentY: number,
  maxStepHeight: number,
): number | null {
  if (x < -54 || x > 28 || z < -136 || z > -52) return null;

  const limitY = currentY + maxStepHeight;
  let best: number | null = null;

  for (let i = 0; i < MOUNTAIN_PLATEAUS.length; i++) {
    const p = MOUNTAIN_PLATEAUS[i];
    if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) {
      if (p.topY <= limitY && (best === null || p.topY > best)) {
        best = p.topY;
      }
    }
  }
  return best;
}

/**
 * Samples the top-most mountain plateau or Wind Station deck at (x, z) regardless of currentY.
 * Used for beacon placement and delivery altitude matching.
 */
export function sampleMountainTopHeight(x: number, z: number): number | null {
  if (x < -54 || x > 28 || z < -136 || z > -52) return null;

  let best: number | null = null;
  for (let i = 0; i < MOUNTAIN_PLATEAUS.length; i++) {
    const p = MOUNTAIN_PLATEAUS[i];
    if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) {
      if (best === null || p.topY > best) {
        best = p.topY;
      }
    }
  }
  return best;
}

/**
 * Zero-allocation crosswind sampler for the Mountain Peaks & Wind Station canyons.
 * Smoothly feathers near corridor edges and applies slow organic gusts.
 */
export function sampleCrosswind(
  x: number,
  y: number,
  z: number,
  time: number,
  out: CrosswindSample,
): void {
  out.vx = 0;
  out.vz = 0;
  out.strength = 0;

  if (x < -50 || x > 24 || z < -136 || z > -66 || y < 12) return;

  let totalVx = 0;
  let totalVz = 0;
  let maxStrength = 0;

  for (let i = 0; i < CROSSWIND_ZONES.length; i++) {
    const w = CROSSWIND_ZONES[i];
    if (
      x < w.minX ||
      x > w.maxX ||
      z < w.minZ ||
      z > w.maxZ ||
      y < w.minY ||
      y > w.maxY
    ) {
      continue;
    }

    // Soft edge feathering over 3.5m horizontally & vertically so wind never snaps harshly
    const fx = Math.min(1, Math.min(x - w.minX, w.maxX - x) / 3.5);
    const fz = Math.min(1, Math.min(z - w.minZ, w.maxZ - z) / 3.5);
    const fy = Math.min(1, Math.min(y - w.minY, w.maxY - y) / 3.5);
    const edge = Math.max(0, Math.min(fx, fz, fy));
    const gust = 0.78 + 0.22 * Math.sin(time * 1.35 + w.phase);
    const factor = edge * gust;

    totalVx += w.dirX * w.speed * factor;
    totalVz += w.dirZ * w.speed * factor;
    const norm = Math.min(1, (w.speed * factor) / 18.0);
    if (norm > maxStrength) maxStrength = norm;
  }

  out.vx = totalVx;
  out.vz = totalVz;
  out.strength = maxStrength;
}
