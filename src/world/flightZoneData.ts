import type { OrderOffer } from '../game/types';
import { VI } from '../content/vi';

export interface FloatingIslandSpec {
  id: string;
  x: number;
  topY: number;
  z: number;
  radiusX: number;
  radiusZ: number;
  depth: number; // underside tapering rock spire depth
  kind: 'start' | 'meadow' | 'cliff' | 'spire_pad';
  treeCount: number;
}

export interface ThermalColumnSpec {
  id: string;
  x: number;
  z: number;
  baseY: number;
  topY: number;
  radius: number;
  strength: number; // multiplier around 1.0
}

export interface SkyRingSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number; // facing normal direction
  radius: number;
}

export interface CliffArchSpec {
  id: string;
  x: number;
  baseY: number;
  z: number;
  yaw: number;
  span: number;
  height: number;
  thickness: number;
}

export const CLOUD_SEA_Y = -10;
export const FLIGHT_WORLD_RADIUS = 195;

export const FLIGHT_SPAWN = {
  x: 0,
  y: 14.0,
  z: 8,
  yaw: Math.PI, // Facing north (-Z) straight across the floating archipelago toward the high landing pad
} as const;

export const FLIGHT_LANDING_PAD = {
  x: 0,
  y: 44.0,
  z: -124,
  doorX: 0,
  doorY: 44.0,
  doorZ: -130.5,
  radius: 13.5,
  deliverRadius: 5.2,
} as const;

/**
 * Handcrafted cluster of floating rock islands and cliffs above a sea of clouds.
 * Arranged so the player can either:
 * - Ride thermals lazily from island to island (chill mode)
 * - Dive down into the central valley / cloud sea, skim rock arches, and pull up fast (fast mode)
 */
export const FLOATING_ISLANDS: ReadonlyArray<FloatingIslandSpec> = [
  // 0. Low Starting Island — open cliff edge looking straight down the soaring corridor
  {
    id: 'low_start',
    x: 0,
    topY: 14,
    z: 6,
    radiusX: 15.5,
    radiusZ: 14.5,
    depth: 18,
    kind: 'start',
    treeCount: 4,
  },
  // 1. Mid-West Meadow Terrace — gentle first glide stop
  {
    id: 'west_terrace',
    x: -36,
    topY: 18,
    z: -34,
    radiusX: 14,
    radiusZ: 12,
    depth: 22,
    kind: 'meadow',
    treeCount: 4,
  },
  // 2. Mid-East Sunlit Cliff — dive-launch ridge overlooking the cloud sea
  {
    id: 'east_cliff',
    x: 38,
    topY: 25,
    z: -42,
    radiusX: 13,
    radiusZ: 15,
    depth: 28,
    kind: 'cliff',
    treeCount: 3,
  },
  // 3. Central Twin Rock Outcrop — natural canyon gap to bank & skim through
  {
    id: 'center_west_crag',
    x: -18,
    topY: 29,
    z: -74,
    radiusX: 9.5,
    radiusZ: 10.5,
    depth: 32,
    kind: 'cliff',
    treeCount: 2,
  },
  {
    id: 'center_east_crag',
    x: 20,
    topY: 32,
    z: -78,
    radiusX: 10,
    radiusZ: 11,
    depth: 34,
    kind: 'cliff',
    treeCount: 2,
  },
  // 4. Far-West High Step — calm thermal staging terrace for chill ascent
  {
    id: 'west_high_shelf',
    x: -44,
    topY: 36,
    z: -102,
    radiusX: 13,
    radiusZ: 11,
    depth: 29,
    kind: 'meadow',
    treeCount: 3,
  },
  // 5. Far-East Windward Pinnacle — scenic dive/skim turnpoint
  {
    id: 'east_pinnacle',
    x: 46,
    topY: 39,
    z: -104,
    radiusX: 11.5,
    radiusZ: 12.5,
    depth: 36,
    kind: 'cliff',
    treeCount: 2,
  },
  // 6. High Delivery Spire Island — flat landing pad + delivery door
  {
    id: 'high_pad',
    x: FLIGHT_LANDING_PAD.x,
    topY: FLIGHT_LANDING_PAD.y,
    z: FLIGHT_LANDING_PAD.z,
    radiusX: FLIGHT_LANDING_PAD.radius,
    radiusZ: FLIGHT_LANDING_PAD.radius,
    depth: 42,
    kind: 'spire_pad',
    treeCount: 3,
  },
  // 7. Distant backdrop floating monoliths (for horizon scale & sightlines)
  {
    id: 'backdrop_nw',
    x: -92,
    topY: 54,
    z: -158,
    radiusX: 18,
    radiusZ: 15,
    depth: 48,
    kind: 'cliff',
    treeCount: 2,
  },
  {
    id: 'backdrop_ne',
    x: 88,
    topY: 58,
    z: -162,
    radiusX: 17,
    radiusZ: 16,
    depth: 52,
    kind: 'cliff',
    treeCount: 2,
  },
];

/**
 * Natural stone cliff arches spanning open air corridors — thrilling to thread at high speed!
 */
export const FLIGHT_ARCHES: ReadonlyArray<CliffArchSpec> = [
  { id: 'arch_entry', x: 0, baseY: 10, z: -26, yaw: 0, span: 15, height: 15, thickness: 2.3 },
  { id: 'arch_valley', x: 1, baseY: 22, z: -76, yaw: 0.08, span: 17, height: 16, thickness: 2.5 },
  { id: 'arch_east', x: 36, baseY: 23, z: -72, yaw: -0.35, span: 14, height: 14, thickness: 2.1 },
];

/**
 * Rising warm air columns (visible as faint shimmering golden updraft particles).
 * Strategically placed so chill riders can effortlessly climb from cloud sea -> low island -> high pad.
 */
export const FLIGHT_THERMALS: ReadonlyArray<ThermalColumnSpec> = [
  // Right off the low start cliff for an immediate uplifting first flight!
  { id: 'thermal_launch', x: -12, z: -18, baseY: -10, topY: 36, radius: 9.5, strength: 1.05 },
  // East sunlit corridor updraft
  { id: 'thermal_east', x: 24, z: -36, baseY: -10, topY: 44, radius: 10.0, strength: 1.1 },
  // Deep valley recovery updraft (turns cloud-sea dive runs into effortless climbs)
  { id: 'thermal_valley', x: 0, z: -56, baseY: -12, topY: 46, radius: 11.5, strength: 1.18 },
  // West high climb beside terrace
  { id: 'thermal_west_high', x: -30, z: -86, baseY: -10, topY: 54, radius: 10.5, strength: 1.12 },
  // East ridge climb
  { id: 'thermal_east_high', x: 32, z: -96, baseY: -10, topY: 56, radius: 10.0, strength: 1.12 },
  // Final approach updraft right before the high landing pad
  { id: 'thermal_pad', x: 0, z: -100, baseY: 8, topY: 58, radius: 11.0, strength: 1.15 },
];

/**
 * Suspended stylized stone-and-gold sky rings along rewarding flight paths.
 */
export const FLIGHT_RINGS: ReadonlyArray<SkyRingSpec> = [
  { id: 'ring_1', x: 0, y: 17.5, z: -26, yaw: 0, radius: 4.8 },
  { id: 'ring_2', x: -20, y: 24, z: -48, yaw: 0.42, radius: 4.8 },
  { id: 'ring_3', x: 18, y: 28, z: -56, yaw: -0.35, radius: 4.8 },
  { id: 'ring_4', x: 1, y: 30, z: -76, yaw: 0.08, radius: 5.0 },
  { id: 'ring_5', x: -16, y: 40, z: -102, yaw: -0.45, radius: 4.8 },
  { id: 'ring_6', x: 0, y: 46.5, z: -106, yaw: 0, radius: 5.2 },
];

/**
 * Creates the single fragile test delivery offer for "Bãi thử bay".
 */
export function createFlightTestOffer(): OrderOffer {
  return {
    id: 'flight_test_fragile',
    templateId: 'flight_test_fragile',
    itemName: VI.flightTest.testOrderItem,
    customerNote: VI.flightTest.testOrderNote,
    destinationId: 'sky_pad',
    destinationName: VI.destinations.sky_pad.name,
    destinationAddress: VI.destinations.sky_pad.address,
    basePay: 75000,
    intactBonus: 25000,
    weightKg: 1.8,
    tags: ['fragile'],
    minStage: 0,
    handleAction: 'pat',
  };
}

/**
 * Returns the highest walkable floating island plateau directly beneath (x, z)
 * that is at or below currentY + maxStepHeight, or -Infinity if over open air.
 */
export function sampleFlightGroundHeight(
  x: number,
  z: number,
  currentY: number,
  maxStepHeight: number,
): number {
  let bestY = -Infinity;
  const limitY = currentY + maxStepHeight;

  for (let i = 0; i < FLOATING_ISLANDS.length; i++) {
    const isl = FLOATING_ISLANDS[i];
    const dx = (x - isl.x) / isl.radiusX;
    const dz = (z - isl.z) / isl.radiusZ;
    if (dx * dx + dz * dz <= 1.0) {
      if (isl.topY <= limitY && isl.topY > bestY) {
        bestY = isl.topY;
      }
    }
  }
  return bestY;
}

export interface FlightSolidBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  topY: number;
}

const FLIGHT_PLAYER_HEIGHT = 1.65;

/**
 * Solid architectural hitboxes in Bãi thử bay (delivery cottage, sanctuary columns, braziers, bench, monolith shrines).
 */
export const FLIGHT_SOLID_BOXES: ReadonlyArray<FlightSolidBox> = [
  // High Landing Pad Sky-Station Delivery Cottage (center at 0, 45.8, -130.8; door faces +Z at -128.65)
  {
    id: 'flight_delivery_cottage',
    minX: -2.55,
    maxX: 2.55,
    minZ: -132.95,
    maxZ: -128.65,
    minY: 43.8,
    topY: 49.5,
  },
  // Start Island (y=14) fluted sanctuary columns
  ...(
    [
      [-6.8, 4.2],
      [-5.6, 6.8],
      [6.8, 3.6],
      [5.8, 6.4],
      [-7.4, -2.5],
      [7.4, -2.0],
    ] as Array<[number, number]>
  ).map(([cx, cz], idx) => ({
    id: `flight_start_col_${idx}`,
    minX: cx - 0.55,
    maxX: cx + 0.55,
    minZ: cz - 0.55,
    maxZ: cz + 0.55,
    minY: 13.8,
    topY: 18.4,
  })),
  // Start Island 4 stone fire braziers
  ...(
    [
      [-2.35, 5.2],
      [2.35, 5.2],
      [-2.35, 1.1],
      [2.35, 1.1],
    ] as Array<[number, number]>
  ).map(([bx, bz], idx) => ({
    id: `flight_start_brazier_${idx}`,
    minX: bx - 0.42,
    maxX: bx + 0.42,
    minZ: bz - 0.42,
    maxZ: bz + 0.42,
    minY: 13.8,
    topY: 15.3,
  })),
  // Start Island stone resting bench
  {
    id: 'flight_start_bench',
    minX: -5.15,
    maxX: -3.25,
    minZ: -0.88,
    maxZ: 0.08,
    minY: 13.8,
    topY: 14.85,
  },
  // Outer Island Monolith Shrine twin pillars (open archway center stays flyable/walkable)
  ...(
    [
      [-36 - 1.75, 18, -34],
      [-36 + 1.75, 18, -34],
      [38 - 1.75, 25, -42],
      [38 + 1.75, 25, -42],
      [-44 - 1.75, 36, -102],
      [-44 + 1.75, 36, -102],
    ] as Array<[number, number, number]>
  ).map(([sx, sy, sz], idx) => ({
    id: `flight_shrine_pillar_${idx}`,
    minX: sx - 0.42,
    maxX: sx + 0.42,
    minZ: sz - 0.42,
    maxZ: sz + 0.42,
    minY: sy - 0.2,
    topY: sy + 4.4,
  })),
];

export interface FlightSlideResult {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  hitWall: boolean;
  wallImpactSpeed: number;
}

// Reusable scratch object to guarantee zero allocations per frame
const _slideOut: FlightSlideResult = {
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vz: 0,
  hitWall: false,
  wallImpactSpeed: 0,
};

/**
 * Resolves horizontal collision against tapered floating island rock undersides,
 * solid island structures (cottage, columns, braziers, shrines), and soft world radius.
 * Returns a reused scratch object (zero GC pressure inside fixed physics step).
 */
export function moveAndSlideFlight(
  x: number,
  y: number,
  z: number,
  vx: number,
  vz: number,
  dt: number,
  playerRadius = 0.42,
): Readonly<FlightSlideResult> {
  let nx = x + vx * dt;
  let nz = z + vz * dt;
  let outVx = vx;
  let outVz = vz;
  let hitWall = false;
  let maxImpact = 0;

  // Soft outer horizon boundary turns/pushes gently back toward the archipelago
  const radialDist = Math.hypot(nx, nz + 55);
  if (radialDist > FLIGHT_WORLD_RADIUS) {
    const inv = 1 / radialDist;
    const pushX = nx * inv;
    const pushZ = (nz + 55) * inv;
    nx = pushX * FLIGHT_WORLD_RADIUS;
    nz = pushZ * FLIGHT_WORLD_RADIUS - 55;
    const vn = outVx * pushX + outVz * pushZ;
    if (vn > 0) {
      outVx -= vn * pushX * 1.15;
      outVz -= vn * pushZ * 1.15;
    }
  }

  // Collide laterally against tapered island rock bodies when below their plateau rim
  for (let i = 0; i < FLOATING_ISLANDS.length; i++) {
    const isl = FLOATING_ISLANDS[i];
    // Above the walkable plateau or below the spire tip -> no lateral collision
    if (y >= isl.topY - 0.35 || y < isl.topY - isl.depth) continue;

    // Taper radius linearly/gently toward the rock tip underneath
    const depthFrac = Math.max(0, Math.min(1, (isl.topY - y) / isl.depth));
    const taper = Math.max(0.18, 1 - depthFrac * 0.78);
    const rx = isl.radiusX * taper + playerRadius;
    const rz = isl.radiusZ * taper + playerRadius;

    const dx = nx - isl.x;
    const dz = nz - isl.z;
    const ex = dx / rx;
    const ez = dz / rz;
    const eSq = ex * ex + ez * ez;

    if (eSq < 1.0 && eSq > 1e-8) {
      const eLen = Math.sqrt(eSq);
      const scale = 1.005 / eLen;
      nx = isl.x + dx * scale;
      nz = isl.z + dz * scale;

      // Approximate outward normal of the ellipse
      let normX = dx / (rx * rx);
      let normZ = dz / (rz * rz);
      const nLen = Math.hypot(normX, normZ);
      if (nLen > 1e-6) {
        normX /= nLen;
        normZ /= nLen;
        const vn = outVx * normX + outVz * normZ;
        if (vn < 0) {
          maxImpact = Math.max(maxImpact, -vn);
          outVx -= vn * normX;
          outVz -= vn * normZ;
        }
      }
      hitWall = true;
    }
  }

  // Collide laterally against solid structures on islands (2 passes for crisp corner sliding)
  const rSq = playerRadius * playerRadius;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < FLIGHT_SOLID_BOXES.length; i++) {
      const b = FLIGHT_SOLID_BOXES[i];
      if (y >= b.topY - 0.25 || y + FLIGHT_PLAYER_HEIGHT <= b.minY + 0.05) continue;

      const closestX = Math.max(b.minX, Math.min(nx, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(nz, b.maxZ));
      let dx = nx - closestX;
      let dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < rSq) {
        let normX = 0;
        let normZ = 0;
        let pen = 0;
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          normX = dx / dist;
          normZ = dz / dist;
          pen = playerRadius - dist;
        } else {
          // Center inside AABB: push out along nearest face
          const dLeft = Math.abs(nx - b.minX);
          const dRight = Math.abs(b.maxX - nx);
          const dTop = Math.abs(nz - b.minZ);
          const dBot = Math.abs(b.maxZ - nz);
          const m = Math.min(dLeft, dRight, dTop, dBot);
          if (m === dLeft) {
            normX = -1;
            pen = dLeft + playerRadius;
          } else if (m === dRight) {
            normX = 1;
            pen = dRight + playerRadius;
          } else if (m === dTop) {
            normZ = -1;
            pen = dTop + playerRadius;
          } else {
            normZ = 1;
            pen = dBot + playerRadius;
          }
        }
        nx += normX * pen;
        nz += normZ * pen;
        const vn = outVx * normX + outVz * normZ;
        if (vn < 0) {
          maxImpact = Math.max(maxImpact, -vn);
          outVx -= vn * normX;
          outVz -= vn * normZ;
        }
        hitWall = true;
      }
    }
  }

  _slideOut.x = nx;
  _slideOut.y = y;
  _slideOut.z = nz;
  _slideOut.vx = outVx;
  _slideOut.vz = outVz;
  _slideOut.hitWall = hitWall;
  _slideOut.wallImpactSpeed = maxImpact;
  return _slideOut;
}

/**
 * Samples smooth thermal updraft strength (0..1.2) at world position (x, y, z).
 */
export function sampleFlightThermal(x: number, y: number, z: number): number {
  let best = 0;
  for (let i = 0; i < FLIGHT_THERMALS.length; i++) {
    const t = FLIGHT_THERMALS[i];
    if (y < t.baseY - 2 || y > t.topY + 3) continue;
    const dSq = (x - t.x) * (x - t.x) + (z - t.z) * (z - t.z);
    const rSq = t.radius * t.radius;
    if (dSq >= rSq) continue;

    const radial = 1 - Math.sqrt(dSq) / t.radius;
    // Soft vertical fade near top so leaving a thermal feels breezy, never jerky
    const topFade = y > t.topY - 5 ? Math.max(0, (t.topY + 3 - y) / 8) : 1;
    const val = Math.pow(radial, 0.55) * topFade * t.strength;
    if (val > best) best = val;
  }
  return best;
}

/**
 * Computes terrain & cloud-sea proximity skim bonus factor (0..1).
 * Rewards swooping close to floating cliffs, skimming island grass, or slicing through the sea of clouds!
 */
export function sampleFlightSkimFactor(x: number, y: number, z: number, skimRadius: number): number {
  let best = 0;

  // 1. Cloud sea skim: cutting close to or through the upper cloud deck (CLOUD_SEA_Y .. CLOUD_SEA_Y + 6)
  const cloudDist = Math.abs(y - (CLOUD_SEA_Y + 1.5));
  if (cloudDist < skimRadius) {
    const cloudSkim = 1 - cloudDist / skimRadius;
    if (cloudSkim > best) best = cloudSkim;
  }

  // 2. Floating island & cliff proximity skim
  for (let i = 0; i < FLOATING_ISLANDS.length; i++) {
    const isl = FLOATING_ISLANDS[i];
    if (y > isl.topY + skimRadius || y < isl.topY - isl.depth - 2) continue;

    const avgR = (isl.radiusX + isl.radiusZ) * 0.5;
    const horizDist = Math.hypot(x - isl.x, z - isl.z);

    if (y >= isl.topY - 0.5 && horizDist <= avgR + 2) {
      // Skimming low over an island plateau
      const dy = Math.max(0, y - isl.topY);
      const s = Math.max(0, 1 - dy / skimRadius);
      if (s > best) best = s;
    } else if (y < isl.topY) {
      // Banking close to a rock cliff wall
      const depthFrac = Math.max(0, Math.min(1, (isl.topY - y) / isl.depth));
      const wallR = avgR * Math.max(0.22, 1 - depthFrac * 0.78);
      const wallDist = Math.abs(horizDist - wallR);
      if (wallDist < skimRadius) {
        const s = 1 - wallDist / skimRadius;
        if (s > best) best = s;
      }
    }
  }

  return Math.max(0, Math.min(1, best));
}

/**
 * Checks if player is currently passing through any sky ring. Returns ring index or -1.
 */
export function checkFlightRingPass(x: number, y: number, z: number): number {
  for (let i = 0; i < FLIGHT_RINGS.length; i++) {
    const r = FLIGHT_RINGS[i];
    const dx = x - r.x;
    const dy = y - r.y;
    const dz = z - r.z;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq < r.radius * r.radius) {
      return i;
    }
  }
  return -1;
}

/**
 * Lightweight camera arm raycast against floating islands and solid island buildings so camera never clips inside rock or cottages.
 */
export function raycastFlightCameraArm(
  ax: number,
  ay: number,
  az: number,
  cx: number,
  cy: number,
  cz: number,
): number {
  let minT = 1.0;
  // Sample 5 points along the arm (very cheap, smooth for elliptical tapered islands & solid structures)
  for (let s = 1; s <= 5; s++) {
    const t = s / 5;
    const px = ax + (cx - ax) * t;
    const py = ay + (cy - ay) * t;
    const pz = az + (cz - az) * t;
    for (let i = 0; i < FLOATING_ISLANDS.length; i++) {
      const isl = FLOATING_ISLANDS[i];
      if (py > isl.topY + 0.25 || py < isl.topY - isl.depth) continue;
      const depthFrac = Math.max(0, Math.min(1, (isl.topY - py) / isl.depth));
      const taper = Math.max(0.2, 1 - depthFrac * 0.78);
      const ex = (px - isl.x) / (isl.radiusX * taper + 0.5);
      const ez = (pz - isl.z) / (isl.radiusZ * taper + 0.5);
      if (ex * ex + ez * ez < 1.0) {
        minT = Math.min(minT, Math.max(0.32, t - 0.16));
      }
    }
    for (let i = 0; i < FLIGHT_SOLID_BOXES.length; i++) {
      const b = FLIGHT_SOLID_BOXES[i];
      if (
        px >= b.minX - 0.3 &&
        px <= b.maxX + 0.3 &&
        pz >= b.minZ - 0.3 &&
        pz <= b.maxZ + 0.3 &&
        py >= b.minY - 0.2 &&
        py <= b.topY + 0.25
      ) {
        minT = Math.min(minT, Math.max(0.32, t - 0.16));
      }
    }
  }
  return minT;
}
