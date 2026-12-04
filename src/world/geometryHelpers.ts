import * as THREE from 'three';

const _bottom = new THREE.Color();
const _top = new THREE.Color();
const _mix = new THREE.Color();

/**
 * Bakes a subtle vertical vertex-color gradient onto any BufferGeometry
 * (slightly darker warm shade near ground / bottom, sunlit brighter on top).
 * Multiplies cleanly with both material.color and InstancedMesh.setColorAt!
 */
export function applyVerticalGradient<T extends THREE.BufferGeometry>(
  geo: T,
  bottomHex = '#d5c7ba',
  topHex = '#ffffff',
  power = 0.85,
): T {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const pos = geo.getAttribute('position');
  if (!bb || !pos) return geo;

  const minY = bb.min.y;
  const spanY = Math.max(1e-4, bb.max.y - minY);
  const colors = new Float32Array(pos.count * 3);

  _bottom.set(bottomHex);
  _top.set(topHex);

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.pow(Math.max(0, Math.min(1, (y - minY) / spanY)), power);
    _mix.copy(_bottom).lerp(_top, t);
    colors[i * 3 + 0] = _mix.r;
    colors[i * 3 + 1] = _mix.g;
    colors[i * 3 + 2] = _mix.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Generates a smooth radial CanvasTexture for ground contact AO pads,
 * sunlit floating pollen, and warm dusk lamp glow halos.
 */
export function createSoftRadialTexture(
  innerRgba: string,
  midRgba: string,
  outerRgba: string,
  size = 64,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.5, midRgba);
  grad.addColorStop(1, outerRgba);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a sculpted organic rock/crag geometry from a subdivided dodecahedron with
 * deterministic multi-octave harmonic displacement, strata ledges, and baked vertical gradient.
 */
export function createSculptedRockGeometry(
  rx: number,
  ry: number,
  rz: number,
  seed: number,
  bottomHex = '#765e50',
  topHex = '#d5b292',
  detail = 1,
): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(1, detail);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const ridge1 = Math.sin(ang * 3 + seed * 1.7 + y * 1.9) * 0.14;
    const ridge2 = Math.cos(ang * 5 - seed * 2.3 + y * 3.1) * 0.08;
    const strata = Math.sin(y * 6.5 + seed) * 0.045;
    // Gently flatten top shoulder and broaden base slightly so crags look grounded
    const yProfile = y < 0 ? 1.0 + Math.abs(y) * 0.14 : 1.0 - y * 0.1;
    const radial = (1.0 + ridge1 + ridge2 + strata) * yProfile;
    const yClamped = y > 0.72 ? 0.72 + (y - 0.72) * 0.45 : y;
    pos.setXYZ(i, x * rx * radial, yClamped * ry, z * rz * radial);
  }
  geo.computeVertexNormals();
  return applyVerticalGradient(geo, bottomHex, topHex, 0.75);
}

/**
 * Creates a sculpted terraced cliff column (superellipse footprint with horizontal rock strata,
 * vertical erosion facets, and a flat top cap flush with +height/2) for mountain plateaus.
 */
export function createSculptedCliffColumnGeometry(
  width: number,
  height: number,
  depth: number,
  skirtFlare: number,
  seed: number,
  bottomHex = '#6a5d58',
  topHex = '#cfb69b',
): THREE.BufferGeometry {
  const radSegs = 24;
  const heightSegs = 7;
  const geo = new THREE.CylinderGeometry(1, 1, height, radSegs, heightSegs, false);
  const pos = geo.getAttribute('position');
  const halfW = width * 0.5;
  const halfD = depth * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const rLen = Math.hypot(vx, vz);
    if (rLen < 1e-4) continue;

    // Superellipse mapping (power 0.65) turns cylinder into a soft rounded-rectangular mesa matching colliders!
    const nx = vx / rLen;
    const nz = vz / rLen;
    const sx = Math.sign(nx) * Math.pow(Math.abs(nx), 0.62);
    const sz = Math.sign(nz) * Math.pow(Math.abs(nz), 0.62);

    const t = Math.max(0, Math.min(1, (vy + height * 0.5) / Math.max(0.01, height))); // 0 bottom -> 1 top
    const ang = Math.atan2(nz, nx);
    // Keep the top rim flush (zero protrusion above plateau), flare and sculpt dramatically lower down
    const flare = (1 - t) * (1 - t) * skirtFlare;
    const strataStep = t > 0.94 ? 0 : Math.sin(t * Math.PI * 5 + seed) * 0.045 * (1 - t * 0.6);
    const cragNoise =
      t > 0.94
        ? 0
        : (Math.sin(ang * 4 + seed * 1.9 + t * 3.0) * 0.065 +
            Math.cos(ang * 7 - seed * 1.3 + t * 5.0) * 0.035) *
          (1 - t * 0.75);

    const rx = (halfW + flare) * (1 + strataStep + cragNoise);
    const rz = (halfD + flare) * (1 + strataStep + cragNoise);
    pos.setXYZ(i, sx * rx * rLen, vy, sz * rz * rLen);
  }
  geo.computeVertexNormals();
  return applyVerticalGradient(geo, bottomHex, topHex, 0.8);
}

