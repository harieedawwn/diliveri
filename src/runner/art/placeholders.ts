// Greybox factories for every art kind (P07). Colour code: low = yellow, overhead = blue, full = red,
// moto = red with a headlight. Each object is one merged mesh with vertex colours (1 draw call).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GRID } from '../config/tuning';
import { OBSTACLES } from '../core/spawner';
import { mulberry32 } from '../core/hash';
import type { ArtEntry, ArtKind } from './registry';

const L = GRID.segmentLength;
const W = GRID.streetWidth;
const ROAD_HALF = 4.5; // 3 lanes x 3 m
const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const wire = new THREE.MeshBasicMaterial({ color: 0xff00ff, wireframe: true });
const col = new THREE.Color();

type Part = THREE.BufferGeometry;
/** Axis-aligned box with min corner semantics: centre (x, y + h/2, z). */
function box(w: number, h: number, d: number, x: number, y: number, z: number, hex: number): Part {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.translate(x, y + h / 2, z);
  col.setHex(hex);
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { c[k * 3] = col.r; c[k * 3 + 1] = col.g; c[k * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}
const cache = new Map<string, THREE.BufferGeometry>();
function merged(key: string, build: () => Part[]): THREE.BufferGeometry {
  let g = cache.get(key);
  if (!g) { const parts = build(); g = mergeGeometries(parts)!; parts.forEach((p) => p.dispose()); cache.set(key, g); }
  return g;
}
const mesh = (key: string, build: () => Part[]): THREE.Object3D => new THREE.Mesh(merged(key, build), mat);

const BUILDING = [0x9a9488, 0xb3a58f, 0x8c8f96, 0xa88f7a, 0x9fa596, 0xbcb3a3];
function frontageParts(variant: number): Part[] {
  const rng = mulberry32(variant * 7919 + 13);
  const parts: Part[] = [];
  for (let z = 0; z < L - 0.5;) {
    const w = Math.min(L - z, 6 + Math.floor(rng() * 9));
    const h = 7 + Math.floor(rng() * 5) * 3.2;
    parts.push(box(10, h, w - 0.4, W / 2 + 5, 0, z + w / 2, BUILDING[Math.floor(rng() * BUILDING.length)]));
    parts.push(box(1.2, 0.25, w - 0.6, W / 2 + 0.6, 3.2, z + w / 2, 0x6e5a44)); // awning ledge
    z += w;
  }
  return parts;
}
function roadParts(): Part[] {
  const parts = [box(ROAD_HALF * 2, 0.02, L, 0, -0.02, L / 2, 0x4a4b4f)];
  for (const s of [-1, 1]) parts.push(box(W / 2 - ROAD_HALF, 0.15, L, s * (ROAD_HALF + (W / 2 - ROAD_HALF) / 2), 0, L / 2, 0x9b958a));
  for (let z = 2; z < L - 2; z += 6) for (const x of [-1.5, 1.5]) parts.push(box(0.12, 0.01, 2.6, x, 0, z + 1.3, 0xe6e1d3));
  return parts;
}
function junctionParts(): Part[] {
  const parts = [box(W, 0.02, W, 0, -0.02, 0, 0x4f5054)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    parts.push(box(W / 2 - ROAD_HALF, 0.15, W / 2 - ROAD_HALF, sx * (ROAD_HALF + 1.25), 0, sz * (ROAD_HALF + 1.25), 0x9b958a));
    parts.push(box(10, 16, 10, sx * (W / 2 + 5), 0, sz * (W / 2 + 5), 0x8f8a80));
  }
  return parts;
}
const closedParts = (): Part[] => [box(W, 0.15, 2.5, 0, 0, 1.25, 0x9b958a), box(W, 13, 10, 0, 0, 7.5, 0x8a8478), box(W - 2, 0.3, 1, 0, 3.2, 3, 0x6e5a44)];
const deadEndWallParts = (): Part[] => [box(W, 2.4, 0.6, 0, 0, 0.3, 0xd9d4c7), box(ROAD_HALF * 2, 0.5, 0.7, 0, 1.2, 0.3, 0xc0392b)];
function deadEndSignParts(): Part[] {
  const parts = [box(0.15, 2.2, 0.15, W / 2 - 1.5, 0, 0, 0x555555)];
  for (let k = 0; k < 4; k++) parts.push(box(0.4, 0.5, 0.08, W / 2 - 1.5 - 0.6 + k * 0.4, 2.2, 0, k % 2 ? 0xffffff : 0xc0392b));
  return parts;
}

const YELLOW = 0xf2c230, BLUE = 0x3a78c8, RED = 0xc8342b;
const obstacleParts: Record<string, () => Part[]> = {
  manhole: () => [box(1.6, 0.05, 1.5, 0, 0, 0.75, 0x1d1d1d), box(0.35, 0.3, 0.35, -1.0, 0, 0.2, YELLOW), box(0.35, 0.3, 0.35, 1.0, 0, 1.3, YELLOW)],
  barrier: () => [box(2.4, 0.25, 0.15, 0, 0.75, 0.5, YELLOW), box(2.4, 0.2, 0.15, 0, 0.35, 0.5, 0x222222), box(0.12, 1, 0.8, -1.1, 0, 0.5, YELLOW), box(0.12, 1, 0.8, 1.1, 0, 0.5, YELLOW)],
  awning: () => [box(2.8, 0.5, 1.5, 0, 1.15, 0.75, BLUE), box(0.12, 1.15, 0.12, -1.35, 0, 0.1, 0x555555), box(0.12, 1.15, 0.12, 1.35, 0, 0.1, 0x555555)],
  wires: () => [box(2.8, 0.12, 0.12, 0, 1.2, 0.25, BLUE), box(2.8, 0.12, 0.12, 0, 1.45, 0.25, BLUE), box(0.15, 2.4, 0.15, 1.45, 0, 0.25, 0x555555)],
  cart: () => [box(1.6, 1.6, 1.5, 0, 0.2, 0.75, RED), box(2.2, 0.15, 2.0, 0, 2.3, 0.75, 0xf08a5d)],
  truck: () => [box(2.2, 2.6, 6, 0, 0.3, 3, RED), box(2.2, 2.0, 2, 0, 0.3, 7, 0xe8e8e8)],
  moto: () => [box(0.7, 1.1, 1.5, 0, 0.2, 0.75, RED), box(0.4, 0.3, 0.1, 0, 1.0, 0, 0xfff3b0), box(0.5, 0.7, 0.5, 0, 1.3, 0.9, 0x333333)],
};
const pickupParts = (hex: number) => (): Part[] => [box(0.7, 0.7, 0.7, 0, 0.9, 0, hex)];
const arrowParts = (): Part[] => [box(0.5, 0.02, 2.4, 0, 0.01, -0.6, 0xffffff), box(1.6, 0.02, 0.6, 0, 0.01, 0.8, 0xffffff), box(1.0, 0.02, 0.5, 0, 0.01, 1.3, 0xffffff)];
const signParts = (): Part[] => [box(0.25, 6, 0.25, -(W / 2 - 1.2), 0, 0, 0x555555), box(5.5, 2.0, 0.2, -(ROAD_HALF - 1), 5.2, 0, 0x1f6f43)];
const signArrowParts = (): Part[] => [box(1.4, 0.3, 0.05, 0, 0, 0, 0xffffff), box(0.3, 0.9, 0.05, 0.6, 0, 0, 0xffffff)];

const one = (key: string, build: () => Part[]): ArtEntry => ({ variants: 1, make: () => mesh(key, build) });
const entries: Partial<Record<ArtKind, ArtEntry>> = {
  road: one('road', roadParts),
  frontage: { variants: 6, make: (v) => mesh(`frontage${v}`, () => frontageParts(v)) },
  junction: one('junction', junctionParts),
  closedEnd: one('closedEnd', closedParts),
  deadEndWall: one('deadEndWall', deadEndWallParts),
  deadEndSign: one('deadEndSign', deadEndSignParts),
  shield: one('shield', pickupParts(0x3fae5a)),
  flash: one('flash', pickupParts(0xf08a24)),
  slowmo: one('slowmo', pickupParts(0x4cc3d9)),
  roadArrow: one('roadArrow', arrowParts),
  sign: one('sign', signParts),
  signArrow: one('signArrow', signArrowParts),
  hitbox: { variants: 1, make: () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0.5), wire) },
};
for (const k of Object.keys(OBSTACLES)) entries[k as ArtKind] = one(k, obstacleParts[k]);

export const PLACEHOLDERS = entries as Record<ArtKind, ArtEntry>;
