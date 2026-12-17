// Road, junction, closed frontage, cul-de-sac pieces and the route cues (road arrow, overhead sign).
import * as THREE from 'three';
import { GRID } from '../config/tuning';
import { box, cyl, gable, paint, shade, type Part } from './geo';

const L = GRID.segmentLength;
const W = GRID.streetWidth;
const RH = 4.5; // half road width (3 lanes x 3 m)
const SW = W / 2 - RH; // sidewalk width
const ASPHALT = 0x4b4a4c, WALK = 0xcdbb9c, WALK2 = 0xc2b08f, KERB = 0xa79a85, PAINT = 0xefe6d0, DARK = 0x2a2623;

function walkSlabs(p: Part[], sx: number, z0: number, len: number): void {
  const cx = sx * (RH + SW / 2);
  for (let z = z0, k = 0; z < z0 + len - 0.01; z += 2.5, k++) {
    const d = Math.min(2.5, z0 + len - z);
    p.push(box(SW, 0.16, d - 0.04, cx, 0, z + d / 2, k % 2 ? WALK : WALK2));
  }
  p.push(box(0.14, 0.2, len, sx * (RH + 0.02), 0, z0 + len / 2, KERB));
}

export function roadParts(): Part[] {
  const p = [box(RH * 2, 0.04, L, 0, -0.04, L / 2, ASPHALT)];
  for (const s of [-1, 1]) walkSlabs(p, s, 0, L);
  for (let z = 1.5; z < L - 1; z += 6) for (const x of [-1.5, 1.5]) p.push(box(0.13, 0.012, 3, x, 0, z + 1.5, PAINT));
  for (const x of [-RH + 0.25, RH - 0.25]) p.push(box(0.1, 0.012, L, x, 0, L / 2, 0xe0cf9a));
  for (let z = 10; z < L - 6; z += 17) p.push(box(0.9, 0.012, 0.9, ((z * 7) % 5) - 2.2, 0, z, shade(ASPHALT, -0.25))); // patches
  return p;
}

function cornerBlock(p: Part[], sx: number, sz: number, hue: number): void {
  const cx = sx * (W / 2 + 5), cz = sz * (W / 2 + 5);
  const wall = [0xe6c47e, 0xd9a58a, 0xb9c9b0, 0xc7b8a6][hue % 4];
  const h = 13 + (hue % 3) * 3.2;
  p.push(box(10, h, 10, cx, 0, cz, wall));
  p.push(box(10.2, 0.6, 10.2, cx, 0, cz, shade(wall, -0.25)));
  p.push(gable(10.6, 10.6, 1.8, cx, h, cz, 0x9a4f38));
  for (let f = 0; f < 3; f++) for (const k of [-2.4, 2.4]) {
    const y = 3.6 + f * 3.1;
    p.push(box(1.0, 1.4, 0.1, cx + k, y, cz - sz * 5.02, 0x6f8fa0)); // face toward the cross street
    p.push(box(0.1, 1.4, 1.0, cx - sx * 5.02, y, cz + k, 0x6f8fa0)); // face toward the avenue
  }
  p.push(box(1.4, 0.08, 6, cx - sx * 5.6, 3.2, cz, hue % 2 ? 0xc8342b : 0x2f7f5a)); // awning on the avenue face
  p.push(box(6, 0.08, 1.4, cx, 3.2, cz - sz * 5.6, hue % 2 ? 0x2f7f5a : 0xc8342b));
}

export function junctionParts(): Part[] {
  const p = [box(W, 0.04, W, 0, -0.04, 0, ASPHALT)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    p.push(box(SW, 0.16, SW, sx * (RH + SW / 2), 0, sz * (RH + SW / 2), WALK));
    cornerBlock(p, sx, sz, (sx + 1) + (sz + 1) / 2);
  }
  for (const s of [-1, 1]) for (let k = -4; k <= 4; k++) { // zebra crossings on both axes
    p.push(box(0.5, 0.012, 2.2, k * 1.0, 0, s * (RH + 0.9), PAINT));
    p.push(box(2.2, 0.012, 0.5, s * (RH + 0.9), 0, k * 1.0, PAINT));
  }
  p.push(cyl(0.1, 0.13, 7.5, RH + 1.4, 0.15, RH + 1.4, 0x7a766e, 6));
  return p;
}

export function closedParts(): Part[] {
  const p = [box(W, 0.16, 2.5, 0, 0, 1.25, WALK)];
  p.push(box(W, 12, 10, 0, 0, 7.5, 0xd9b98c));
  p.push(box(W + 0.4, 0.6, 10.2, 0, 0, 7.5, 0xa89576));
  p.push(box(W - 2, 2.5, 0.12, 0, 0.1, 2.46, 0x3f7d70)); // shutter door
  p.push(box(W - 4, 0.5, 0.2, 0, 2.7, 2.45, 0xf4ecd8));
  for (let k = 0; k < 6; k++) p.push(rotAwn(k));
  for (let f = 1; f < 3; f++) for (let k = -2; k <= 2; k++) p.push(box(1.1, 1.5, 0.1, k * 2.4, f * 3.2 + 0.4, 2.46, 0x6f8fa0));
  p.push(gable(W + 1, 10.4, 1.8, 0, 12, 7.5, 0x9a4f38));
  return p;
}
function rotAwn(k: number): Part {
  const a = box((W - 3) / 6 - 0.04, 0.07, 1.3, -(W - 3) / 2 + (k + 0.5) * ((W - 3) / 6), 3.3, 1.9, k % 2 ? 0xf2e8d2 : 0xc8342b);
  a.translate(0, -3.4, -2.5); a.rotateX(0.32); a.translate(0, 3.4, 2.5);
  return a;
}

export const deadEndWallParts = (): Part[] => {
  const p = [box(W, 2.4, 0.6, 0, 0, 0.3, 0xd9d4c7), box(RH * 2, 0.45, 0.66, 0, 1.4, 0.3, 0xc0392b)];
  for (let k = -3; k <= 3; k++) p.push(box(0.6, 0.45, 0.68, k * 1.2, 1.4, 0.3, 0xf2f2f2));
  for (const x of [-1, 1]) p.push(box(0.3, 2.9, 0.7, x * (W / 2 - 0.2), 0, 0.3, 0xa89f90));
  return p;
};
export function deadEndSignParts(): Part[] {
  const x = W / 2 - 1.5;
  const p = [cyl(0.06, 0.06, 2.6, x, 0, 0, 0x555555, 6)];
  p.push(box(1.6, 1.0, 0.08, x, 2.4, -0.06, 0xf2f2f2), box(1.45, 0.85, 0.1, x, 2.47, -0.07, 0xc8342b));
  p.push(box(1.1, 0.22, 0.12, x, 2.78, -0.09, 0xf2f2f2));
  return p;
}

function tri(w: number, len: number, z: number): Part {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, -len)]);
  const g = paint(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }), 0xffffff);
  g.rotateX(-Math.PI / 2); g.translate(0, 0.005, z);
  return g;
}
export const arrowParts = (): Part[] => [box(0.7, 0.014, 3.4, 0, 0, -0.7, 0xffffff), tri(2.4, 2.0, 2.0)];

export function signParts(): Part[] {
  const px = -(W / 2 - 1.2);
  const p = [cyl(0.12, 0.15, 7, px, 0, 0, 0x555555, 6), box(10, 0.2, 0.2, px + 5, 6.6, 0, 0x555555)];
  p.push(box(5.7, 2.2, 0.16, -3.5, 4.2, 0.05, 0xf2f2f2), box(5.4, 1.9, 0.2, -3.5, 4.35, 0.05, 0x1f6f43));
  for (const x of [-5.6, -1.4]) p.push(box(0.06, 0.5, 0.06, x, 6.4, 0, 0x333333));
  return p;
}
export const signArrowParts = (): Part[] => [box(1.7, 0.34, 0.06, 0, -0.17, 0, 0xffffff), box(0.34, 1.0, 0.06, 0.7, -0.5, 0, 0xffffff)];
