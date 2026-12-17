// One side of a street: a 75 m row of shophouses built from a few modules, plus trees, poles and lanterns.
// The scene picks the variant from hash(edge), so the same edge always looks the same. Local +X = away from the road.
import { GRID } from '../config/tuning';
import { mulberry32 } from '../core/hash';
import { ball, box, cyl, gable, rotZ, shade, type Part } from './geo';

const L = GRID.segmentLength;
const X0 = GRID.streetWidth / 2; // building line
const FLOOR = 3.1;

const WALLS = [0xe9d3a8, 0xd9a58a, 0xb9c9b0, 0xe6c47e, 0xc7b8a6, 0xe2b9a0, 0xa9c0c4, 0xd8cfae];
const SHUTTER = [0x3f7d70, 0x7a4d36, 0x2f5f86, 0x5f7a3a];
const AWNING = [[0xc8342b, 0xf2e8d2], [0x2f7f5a, 0xf2e8d2], [0xe0a42b, 0xf2e8d2], [0x2f5f86, 0xf2e8d2]];
const ROOF = [0xa8553a, 0x8f4a35, 0x6e6a66];
const GLASS = 0x6f8fa0;
const DARK = 0x2a2623;

function shophouse(p: Part[], z: number, w: number, floors: number, rng: () => number, style: number): void {
  const wall = WALLS[Math.floor(rng() * WALLS.length)];
  const shut = SHUTTER[Math.floor(rng() * SHUTTER.length)];
  const [a1, a2] = AWNING[Math.floor(rng() * AWNING.length)];
  const h = floors * FLOOR + 0.6;
  const cz = z + w / 2, bw = w - 0.3, depth = 9;
  p.push(box(depth, h, bw, X0 + depth / 2, 0, cz, wall));
  p.push(box(0.5, 0.6, bw + 0.1, X0 + 0.05, 0, cz, shade(wall, -0.25))); // plinth
  // ground floor: rolling shutter or open stall, door, signboard
  const open = style === 3;
  p.push(box(0.12, 2.5, bw - 0.9, X0 - 0.02, 0.1, cz, open ? 0x3a2f28 : shut));
  if (!open) p.push(box(0.14, 0.18, bw - 0.9, X0 - 0.03, 1.1, cz, shade(shut, 0.25)));
  p.push(box(0.2, 0.55, bw - 1.2, X0 - 0.08, 2.65, cz, 0xf4ecd8)); // signboard
  p.push(box(0.22, 0.14, bw - 1.6, X0 - 0.1, 2.85, cz, a1));
  // striped awning (4 tilted strips)
  const sw = (bw - 0.6) / 4;
  for (let k = 0; k < 4; k++) {
    const aw = box(1.35, 0.07, sw - 0.02, X0 - 0.6, 3.25, z + 0.45 + sw * (k + 0.5), k % 2 ? a2 : a1);
    p.push(rotZ(aw, 0.32, X0, 3.35));
  }
  // upper floors: window + shutters (+ balcony rail on style 1)
  for (let f = 1; f < floors; f++) {
    const y = f * FLOOR + 0.7;
    const nWin = w > 4.6 ? 2 : 1;
    for (let k = 0; k < nWin; k++) {
      const wz = cz + (nWin === 1 ? 0 : (k - 0.5) * (bw * 0.5));
      p.push(box(0.1, 1.5, 1.0, X0 - 0.02, y, wz, GLASS));
      p.push(box(0.14, 1.5, 0.35, X0 - 0.04, y, wz - 0.68, shut));
      p.push(box(0.14, 1.5, 0.35, X0 - 0.04, y, wz + 0.68, shut));
      p.push(box(0.5, 0.1, 1.5, X0 - 0.2, y - 0.05, wz, shade(wall, -0.3))); // sill
    }
    if (style === 1) {
      p.push(box(0.9, 0.12, bw - 0.3, X0 - 0.45, f * FLOOR + 0.1, cz, shade(wall, -0.2)));
      p.push(box(0.08, 0.8, bw - 0.3, X0 - 0.88, f * FLOOR + 0.2, cz, DARK));
    }
  }
  // roof: tiled gable on odd styles, flat parapet + water tank otherwise
  if (style % 2 === 0) {
    p.push(box(depth + 0.2, 0.5, bw + 0.2, X0 + depth / 2, h, cz, shade(wall, -0.15)));
    if (rng() < 0.6) p.push(cyl(0.7, 0.7, 1.2, X0 + 5, h + 0.5, cz, 0xcfd4d8, 8));
  } else {
    const g = gable(depth + 0.8, bw + 0.3, 1.6, X0 + depth / 2 - 0.2, h, cz, ROOF[Math.floor(rng() * ROOF.length)]);
    g.rotateY(0); p.push(g);
  }
}

function streetTree(p: Part[], z: number, rng: () => number): void {
  const x = X0 - 0.9;
  p.push(cyl(0.12, 0.17, 2.6, x, 0.15, z, 0x6b4f3a, 6));
  const g = [0x4f8a3c, 0x5f9a45, 0x3f7a35][Math.floor(rng() * 3)];
  p.push(ball(1.5, x, 2.3, z, g, 8));
  p.push(ball(1.0, x + 0.4, 3.5, z + 0.5, shade(g, 0.12), 7));
}

function pole(p: Part[], z: number, wires: boolean): void {
  const x = X0 - 0.5;
  p.push(cyl(0.1, 0.13, 8, x, 0.15, z, 0x7a766e, 6));
  p.push(box(0.12, 0.12, 2.2, x, 7.3, z, 0x4a4540));
  p.push(box(0.5, 0.45, 0.35, x, 6.0, z + 0.3, 0x5f6366)); // transformer-ish box
  if (wires) for (let k = 0; k < 4; k++) p.push(box(0.05, 0.05, 37, x - 0.15, 7.0 - k * 0.2, z + 18.5, DARK)); // wire bundle
}

function lanterns(p: Part[], rng: () => number): void {
  for (let z = 4; z < L - 3; z += 3.2) {
    const x = X0 - 1.3;
    p.push(ball(0.32, x, 4.2 + rng() * 0.2, z, 0xd8362b, 6));
    p.push(box(0.04, 0.5, 0.04, x, 4.55, z, DARK));
  }
  p.push(box(0.05, 0.05, L, X0 - 1.3, 4.95, L / 2, DARK));
}

export function frontageParts(variant: number): Part[] {
  const rng = mulberry32(variant * 7919 + 13);
  const p: Part[] = [];
  for (let z = 0; z < L - 0.5;) {
    let w = 3.6 + rng() * 2.4;
    if (L - z - w < 3.4) w = L - z;
    const floors = 2 + Math.floor(rng() * 3);
    shophouse(p, z, w, floors, rng, Math.floor(rng() * 4));
    z += w;
  }
  for (let z = 7 + (variant % 3) * 3; z < L - 4; z += 19 + Math.floor(rng() * 6)) streetTree(p, z, rng);
  pole(p, 12 + (variant % 4) * 4, true);
  pole(p, 12 + (variant % 4) * 4 + 37, false);
  if (variant % 3 === 1) lanterns(p, rng);
  return p;
}
export const FRONTAGE_VARIANTS = 8;
