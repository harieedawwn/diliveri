import type { Box2D } from './neighbourhoodData';
import { SOLID_COLLIDERS, WALKABLE_SURFACES, WORLD_HALF_SIZE } from './neighbourhoodData';

export const PLAYER_RADIUS = 0.38;
export const PLAYER_HEIGHT = 1.65;

export interface MoveAndSlideResult {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  hitWall: boolean;
  wallImpactSpeed: number;
}

/**
 * Returns the highest walkable ground/curb elevation directly beneath (x, z)
 * that is at or below currentY + maxStepHeight.
 */
export function sampleGroundHeight(
  x: number,
  z: number,
  currentY: number,
  maxStepHeight: number,
  surfaces: ReadonlyArray<Box2D> = WALKABLE_SURFACES,
): number {
  let bestY = 0.025; // Base street elevation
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
 * Deterministic multi-pass circle-vs-AABB collision resolution with smooth wall sliding.
 * Projects velocity onto wall tangent so the player never jitters against corners or walls.
 */
export function moveAndSlideHorizontal(
  x: number,
  y: number,
  z: number,
  vx: number,
  vz: number,
  dt: number,
  radius: number = PLAYER_RADIUS,
  solids: ReadonlyArray<Box2D> = SOLID_COLLIDERS,
): MoveAndSlideResult {
  let nx = x + vx * dt;
  let nz = z + vz * dt;
  let outVx = vx;
  let outVz = vz;
  let hitWall = false;
  let maxImpactSpeed = 0;

  // Keep inside outer safety boundary
  const bound = WORLD_HALF_SIZE - 9;
  if (nx < -bound) {
    nx = -bound;
    if (outVx < 0) {
      maxImpactSpeed = Math.max(maxImpactSpeed, -outVx);
      outVx = 0;
      hitWall = true;
    }
  } else if (nx > bound) {
    nx = bound;
    if (outVx > 0) {
      maxImpactSpeed = Math.max(maxImpactSpeed, outVx);
      outVx = 0;
      hitWall = true;
    }
  }
  if (nz < -bound) {
    nz = -bound;
    if (outVz < 0) {
      maxImpactSpeed = Math.max(maxImpactSpeed, -outVz);
      outVz = 0;
      hitWall = true;
    }
  } else if (nz > bound) {
    nz = bound;
    if (outVz > 0) {
      maxImpactSpeed = Math.max(maxImpactSpeed, outVz);
      outVz = 0;
      hitWall = true;
    }
  }

  // 3 solver passes handle interior corners smoothly without jitter
  for (let pass = 0; pass < 3; pass++) {
    let anyPush = false;
    for (let i = 0; i < solids.length; i++) {
      const b = solids[i];
      if (y >= b.topY - 0.05) continue;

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
          maxImpactSpeed = Math.max(maxImpactSpeed, -vn);
          // Slide cleanly along tangent by subtracting normal component
          outVx -= vn * normalX;
          outVz -= vn * normalZ;
        }
      }
    }
    if (!anyPush) break;
  }

  return {
    x: nx,
    y,
    z: nz,
    vx: outVx,
    vz: outVz,
    hitWall,
    wallImpactSpeed: maxImpactSpeed,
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
  solids: ReadonlyArray<Box2D> = SOLID_COLLIDERS,
): number {
  const dx = cx - ax;
  const dy = cy - ay;
  const dz = cz - az;

  let closestT = 1.0;

  for (let i = 0; i < solids.length; i++) {
    const b = solids[i];
    const minX = b.minX - pad;
    const maxX = b.maxX + pad;
    const minY = -0.2;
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
