import {
  DISTRICT_SOLID_COLLIDERS,
  DISTRICT_WALKABLE_SURFACES,
  sampleDistrictTerrainHeight,
} from './districtData';
import type { Box2D } from './neighbourhoodData';
import { SOLID_COLLIDERS, WALKABLE_SURFACES, WORLD_HALF_SIZE } from './neighbourhoodData';
import {
  VAN_ZONE_SOLID_COLLIDERS,
  VAN_ZONE_WALKABLE_SURFACES,
  sampleVanZonesTerrainHeight,
} from './vanZonesData';
import {
  ELEVATED_SOLID_COLLIDERS,
  sampleElevatedZoneHeight,
} from './skateZoneData';
import {
  MOUNTAIN_SOLID_COLLIDERS,
  sampleMountainZoneHeight,
} from './mountainZoneData';

export const PLAYER_RADIUS = 0.38;
export const PLAYER_HEIGHT = 1.65;

export const ALL_SOLID_COLLIDERS: Box2D[] = [
  ...SOLID_COLLIDERS,
  ...DISTRICT_SOLID_COLLIDERS,
  ...VAN_ZONE_SOLID_COLLIDERS,
  ...ELEVATED_SOLID_COLLIDERS,
  ...MOUNTAIN_SOLID_COLLIDERS,
];

export const ALL_WALKABLE_SURFACES: Box2D[] = [
  ...WALKABLE_SURFACES,
  ...DISTRICT_WALKABLE_SURFACES,
  ...VAN_ZONE_WALKABLE_SURFACES,
];

/**
 * Combined continuous terrain height across Khu phố cũ, Quận Ven Sông, Đèo Đông,
 * Đường cao tốc, Hầm tối, and Khu công nghiệp.
 */
export function sampleWorldTerrainHeight(x: number, z: number): number {
  const vanY = sampleVanZonesTerrainHeight(x, z);
  if (vanY !== null) return vanY;
  return sampleDistrictTerrainHeight(x, z);
}

export interface MoveAndSlideResult {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  hitWall: boolean;
  wallImpactSpeed: number;
  hitNormalX: number;
  hitNormalZ: number;
}

/**
 * Returns the highest walkable ground/curb/slope elevation directly beneath (x, z)
 * that is at or below currentY + maxStepHeight.
 */
export function sampleGroundHeight(
  x: number,
  z: number,
  currentY: number,
  maxStepHeight: number,
  surfaces: ReadonlyArray<Box2D> = ALL_WALKABLE_SURFACES,
): number {
  let bestY = sampleWorldTerrainHeight(x, z);
  const elevY = sampleElevatedZoneHeight(x, z, currentY, maxStepHeight);
  if (elevY !== null && elevY > bestY) {
    bestY = elevY;
  }
  const mtnY = sampleMountainZoneHeight(x, z, currentY, maxStepHeight);
  if (mtnY !== null && mtnY > bestY) {
    bestY = mtnY;
  }
  const limitY = currentY + maxStepHeight;
  for (let i = 0; i < surfaces.length; i++) {
    const s = surfaces[i];
    if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
      if (s.topY <= limitY && s.topY > bestY) {
        bestY = s.topY;
      }
    }
  }
  return bestY;
}

/**
 * Samples the longitudinal ground slope pitch (radians) along a given heading yaw.
 * Positive slope means climbing uphill; negative means descending downhill.
 * Optional currentY allows accurate slope sampling on elevated rooftop ramps as well as street terrain.
 */
export function sampleGroundSlope(x: number, z: number, yaw: number, currentY?: number): number {
  const step = 0.75;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  if (typeof currentY === 'number') {
    const hAhead = sampleGroundHeight(x + fx * step, z + fz * step, currentY, 1.35);
    const hBehind = sampleGroundHeight(x - fx * step, z - fz * step, currentY, 1.35);
    // Ignore cliff drop-offs (> 2.0m over 1.5m) so edges don't produce fake slopes
    if (Math.abs(hAhead - hBehind) > 2.0) return 0;
    return Math.atan2(hAhead - hBehind, step * 2);
  }
  const hAhead = sampleWorldTerrainHeight(x + fx * step, z + fz * step);
  const hBehind = sampleWorldTerrainHeight(x - fx * step, z - fz * step);
  if (Math.abs(hAhead - hBehind) > 2.2) return 0;
  return Math.atan2(hAhead - hBehind, step * 2);
}

/**
 * Finds a safe, collision-free grounded dismount position beside a vehicle.
 * Checks left side, right side, rear, and center so the player never clips a wall
 * or falls through the ground when getting off a bicycle, motorbike, or van.
 */
export function findSafeDismountSpot(
  vx: number,
  vy: number,
  vz: number,
  yaw: number,
  solids: ReadonlyArray<Box2D> = ALL_SOLID_COLLIDERS,
  sideDistance: number = 1.05,
): { x: number; y: number; z: number } {
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const fwdX = Math.sin(yaw);
  const fwdZ = Math.cos(yaw);

  const offsets: Array<[number, number]> = [
    [-rightX * sideDistance, -rightZ * sideDistance], // Left side (driver / kickstand side)
    [rightX * sideDistance, rightZ * sideDistance], // Right side
    [-fwdX * (sideDistance + 1.8), -fwdZ * (sideDistance + 1.8)], // Behind
    [0, 0], // Fallback directly on spot
  ];

  for (const [ox, oz] of offsets) {
    const cx = vx + ox;
    const cz = vz + oz;
    const groundY = sampleGroundHeight(cx, cz, vy + 0.8, 1.2);
    const check = moveAndSlideHorizontal(cx, groundY, cz, 0, 0, 0.016, PLAYER_RADIUS, solids);
    if (!check.hitWall) {
      return {
        x: check.x,
        y: sampleGroundHeight(check.x, check.z, groundY + 0.5, 1.0),
        z: check.z,
      };
    }
  }

  const fallbackY = sampleGroundHeight(vx, vz, vy + 0.8, 1.2);
  return { x: vx, y: fallbackY, z: vz };
}

/**
 * Deterministic multi-pass circle-vs-AABB collision resolution with smooth wall sliding.
 * Projects velocity onto wall tangent so actors never jitter against corners or walls,
 * and outputs hitNormalX/hitNormalZ so vehicles can perform crisp rebound impulses.
 */
export function moveAndSlideHorizontal(
  x: number,
  y: number,
  z: number,
  vx: number,
  vz: number,
  dt: number,
  radius: number = PLAYER_RADIUS,
  solids: ReadonlyArray<Box2D> = ALL_SOLID_COLLIDERS,
): MoveAndSlideResult {
  let nx = x;
  let nz = z;
  let outVx = vx;
  let outVz = vz;
  let hitWall = false;
  let maxImpactSpeed = 0;
  let hitNormalX = 0;
  let hitNormalZ = 0;

  const totalDist = Math.hypot(vx * dt, vz * dt);
  const maxSubstep = Math.max(0.28, radius * 0.75);
  const substeps = totalDist > maxSubstep ? Math.min(8, Math.ceil(totalDist / maxSubstep)) : 1;
  const subDt = dt / substeps;

  for (let sub = 0; sub < substeps; sub++) {
    nx += outVx * subDt;
    nz += outVz * subDt;

    // Keep inside combined connected outer world bounds (Neighbourhood + Riverside + Elevated Rooftops + Mountain Peaks + Đèo Đông + Highway + Industrial)
    const inMountainSector = nz < -50 && nx <= 30;
    const minXBound = inMountainSector ? -52.0 : -(WORLD_HALF_SIZE - 9); // -47 in city, -52 in northern mountains
    const maxXBound = 294.2;
    const minZBound =
      nx >= -52 && nx <= 26
        ? y > 9.5 || nz < -50
          ? -134.0
          : -(WORLD_HALF_SIZE - 9)
        : nx > 26 && nx <= 174
          ? -116.0
          : -(WORLD_HALF_SIZE - 9);
    const maxZBound = 135.5;

    if (nx < minXBound) {
      nx = minXBound;
      if (outVx < 0) {
        maxImpactSpeed = Math.max(maxImpactSpeed, -outVx);
        outVx = 0;
        hitWall = true;
        hitNormalX = 1;
        hitNormalZ = 0;
      }
    } else if (nx > maxXBound) {
      nx = maxXBound;
      if (outVx > 0) {
        maxImpactSpeed = Math.max(maxImpactSpeed, outVx);
        outVx = 0;
        hitWall = true;
        hitNormalX = -1;
        hitNormalZ = 0;
      }
    }
    if (nz < minZBound) {
      nz = minZBound;
      if (outVz < 0) {
        maxImpactSpeed = Math.max(maxImpactSpeed, -outVz);
        outVz = 0;
        hitWall = true;
        hitNormalX = 0;
        hitNormalZ = 1;
      }
    } else if (nz > maxZBound) {
      nz = maxZBound;
      if (outVz > 0) {
        maxImpactSpeed = Math.max(maxImpactSpeed, outVz);
        outVz = 0;
        hitWall = true;
        hitNormalX = 0;
        hitNormalZ = -1;
      }
    }

    // 3 solver passes handle interior corners smoothly without jitter
    for (let pass = 0; pass < 3; pass++) {
      let anyPush = false;
      for (let i = 0; i < solids.length; i++) {
        const b = solids[i];
        if (y >= b.topY - 0.05) continue;
        if (b.minY !== undefined && y + PLAYER_HEIGHT <= b.minY + 0.05) continue;

        const closestX = Math.max(b.minX, Math.min(nx, b.maxX));
        const closestZ = Math.max(b.minZ, Math.min(nz, b.maxZ));
        const dx = nx - closestX;
        const dz = nz - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          anyPush = true;
          hitWall = true;

          let normalX = 0;
          let normalZ = 0;
          let penetration = 0;

          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            normalX = dx / dist;
            normalZ = dz / dist;
            penetration = radius - dist;
          } else {
            // Center penetrated inside box: push out along shallowest axis
            const penLeft = Math.abs(nx - b.minX);
            const penRight = Math.abs(b.maxX - nx);
            const penTop = Math.abs(nz - b.minZ);
            const penBottom = Math.abs(b.maxZ - nz);
            const minPen = Math.min(penLeft, penRight, penTop, penBottom);
            if (minPen === penLeft) {
              normalX = -1;
              penetration = penLeft + radius;
            } else if (minPen === penRight) {
              normalX = 1;
              penetration = penRight + radius;
            } else if (minPen === penTop) {
              normalZ = -1;
              penetration = penTop + radius;
            } else {
              normalZ = 1;
              penetration = penBottom + radius;
            }
          }

          nx += normalX * (penetration + 0.0005);
          nz += normalZ * (penetration + 0.0005);

          // Velocity component moving into the wall
          const vn = outVx * normalX + outVz * normalZ;
          if (vn < 0) {
            const impact = -vn;
            if (impact >= maxImpactSpeed) {
              maxImpactSpeed = impact;
              hitNormalX = normalX;
              hitNormalZ = normalZ;
            }
            // Slide cleanly along tangent by subtracting normal component
            outVx -= vn * normalX;
            outVz -= vn * normalZ;
          }
        }
      }
      if (!anyPush) break;
    }
  }

  return {
    x: nx,
    y,
    z: nz,
    vx: outVx,
    vz: outVz,
    hitWall,
    wallImpactSpeed: maxImpactSpeed,
    hitNormalX,
    hitNormalZ,
  };
}

/**
 * Sphere-padded slab raycast from anchor (ax, ay, az) to desired camera (cx, cy, cz).
 * Returns fraction t in [minFrac, 1] so the camera smoothly pulls in before clipping walls.
 */
export function raycastCameraArm(
  ax: number,
  ay: number,
  az: number,
  cx: number,
  cy: number,
  cz: number,
  pad: number = 0.35,
  solids: ReadonlyArray<Box2D> = ALL_SOLID_COLLIDERS,
): number {
  const dx = cx - ax;
  const dy = cy - ay;
  const dz = cz - az;

  let closestT = 1.0;

  for (let i = 0; i < solids.length; i++) {
    const b = solids[i];
    const minX = b.minX - pad;
    const maxX = b.maxX + pad;
    const minY = b.minY !== undefined ? b.minY - pad : -6.0;
    const maxY = b.topY + pad;
    const minZ = b.minZ - pad;
    const maxZ = b.maxZ + pad;

    let tmin = 0.0;
    let tmax = closestT;

    // X slab
    if (Math.abs(dx) < 1e-8) {
      if (ax < minX || ax > maxX) continue;
    } else {
      const inv = 1 / dx;
      let t1 = (minX - ax) * inv;
      let t2 = (maxX - ax) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    // Y slab
    if (Math.abs(dy) < 1e-8) {
      if (ay < minY || ay > maxY) continue;
    } else {
      const inv = 1 / dy;
      let t1 = (minY - ay) * inv;
      let t2 = (maxY - ay) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    // Z slab
    if (Math.abs(dz) < 1e-8) {
      if (az < minZ || az > maxZ) continue;
    } else {
      const inv = 1 / dz;
      let t1 = (minZ - az) * inv;
      let t2 = (maxZ - az) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (tmin >= 0 && tmin < closestT) {
      closestT = tmin;
    }
  }

  return Math.max(0.22, closestT);
}
