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
