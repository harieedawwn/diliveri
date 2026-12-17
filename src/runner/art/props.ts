// Obstacles (spec §8). Each spans one lane (x ∈ ±1.5) and z ∈ [0, len]. Silhouette rule: low = low and wide,
// overhead = floating with open space underneath, full = tall and solid.
import * as THREE from 'three';
import { OBSTACLES, type ObstacleKind } from '../core/spawner';
import { box, cyl, ball, wheel, rotX, rotZ, glowMat, litMat, merged, type Part } from './geo';
import type { ArtEntry } from './registry';

const YEL = 0xf2c230, RED = 0xc8342b, WHITE = 0xf2f2f2, DARK = 0x2a2623, ORANGE = 0xf07a24;

function cone(x: number, z: number): Part[] {
  return [cyl(0.0, 0.2, 0.7, x, 0.05, z, ORANGE, 8), cyl(0.1, 0.14, 0.12, x, 0.3, z, WHITE, 8), box(0.5, 0.05, 0.5, x, 0, z, 0x333333)];
}
const manhole = (): Part[] => [
  cyl(0.6, 0.6, 0.05, 0, 0, 0.75, 0x151515, 12), cyl(0.5, 0.5, 0.06, 0.15, 0.02, 0.9, 0x6a6a68, 12),
  ...cone(-1.0, 0.25), ...cone(1.0, 1.25), ...cone(-0.55, 0.0 + 0.1),
];
const barrier = (): Part[] => {
  const p = [box(2.5, 0.28, 0.12, 0, 0.8, 0.5, RED), box(2.5, 0.28, 0.12, 0, 0.45, 0.5, WHITE)];
  for (let k = 0; k < 5; k++) p.push(rotZ(box(0.28, 0.28, 0.14, -1.0 + k * 0.5, 0.8, 0.5, WHITE), 0.6, -1.0 + k * 0.5, 0.94));
  for (const x of [-1.05, 1.05]) {
    p.push(rotX(box(0.1, 1.0, 0.1, x, 0, 0.2, 0x555555), 0.25, 0, 0.5), rotX(box(0.1, 1.0, 0.1, x, 0, 0.8, 0x555555), -0.25, 0, 0.5));
  }
  p.push(ball(0.12, 0, 1.08, 0.5, 0xffc23a, 6));
  return p;
};
const awning = (): Part[] => {
  const p: Part[] = [];
  for (let k = 0; k < 6; k++) {
    const c = k % 2 ? 0xf2e8d2 : 0x2f5f86;
    p.push(box(0.46, 0.1, 1.5, -1.15 + k * 0.46, 1.5, 0.75, c), box(0.46, 0.34, 0.08, -1.15 + k * 0.46, 1.16, 1.46, c));
  }
  for (const x of [-1.45, 1.45]) p.push(cyl(0.05, 0.05, 1.6, x, 0, 0.12, 0x555555, 6));
  return p;
};
const wires = (): Part[] => {
  const p = [cyl(0.07, 0.09, 2.4, -1.5, 0, 0.25, 0x6f6a62, 6), cyl(0.07, 0.09, 2.4, 1.5, 0, 0.25, 0x6f6a62, 6)];
  p.push(box(3.0, 0.04, 0.04, 0, 1.95, 0.25, DARK), box(3.0, 0.04, 0.04, 0, 1.75, 0.25, DARK));
  [0xc8342b, 0x2f7f5a, 0xe0a42b, 0x4a7fb0, 0xf2e8d2, 0xc8342b].forEach((c, k) => p.push(box(0.3, 0.55, 0.04, -1.1 + k * 0.45, 1.25 + (k % 2) * 0.1, 0.25, c)));
  return p;
};
const cart = (): Part[] => {
  const p = [box(1.5, 0.8, 1.2, 0, 0.55, 0.75, 0xa8764a), box(1.56, 0.1, 1.26, 0, 1.35, 0.75, 0x7a4d36)];
  for (const x of [-0.78, 0.78]) p.push(wheel(0.4, 0.1, x, 0, 0.9, DARK));
  for (let k = 0; k < 5; k++) p.push(ball(0.2, -0.55 + k * 0.28, 1.4, 0.55 + (k % 2) * 0.35, [0xe0642b, 0xd9b42b, 0x5f9a45, 0xc8342b, 0xe0642b][k], 6));
  p.push(cyl(0.04, 0.04, 2.0, 0.55, 0.5, 1.1, 0x555555, 6), cyl(0.0, 1.3, 0.5, 0.55, 2.2, 1.1, 0xc8342b, 10), cyl(0.0, 1.3, 0.12, 0.55, 2.2, 1.1, 0xf2e8d2, 10));
  p.push(box(0.1, 0.1, 0.9, -0.6, 0.9, 0.1, 0x7a4d36));
  return p;
};
const truck = (): Part[] => {
  const len = OBSTACLES.truck.len, cab = 1.9;
  const p = [box(2.2, 0.35, len - 0.1, 0, 0.35, len / 2, 0x3a3a3c), box(2.2, 2.0, len - cab - 0.3, 0, 0.7, (len - cab) / 2 + 0.1, WHITE)];
  p.push(box(2.2, 1.5, cab - 0.2, 0, 0.7, len - cab / 2, 0x2f6fb0), box(2.0, 0.6, 0.06, 0, 1.55, len - 0.08, 0x9fc4d8)); // cab + windshield (faces +Z)
  p.push(box(2.24, 0.28, len - cab - 0.3, 0, 1.7, (len - cab) / 2 + 0.1, 0x2f6fb0)); // blue stripe
  for (const x of [-0.75, 0.75]) p.push(box(0.3, 0.16, 0.08, x, 0.65, 0.06, 0xd8362b));
  for (const z of [1.2, len - 1.0]) for (const x of [-1.1, 1.1]) p.push(wheel(0.4, 0.22, x, 0, z, DARK));
  return p;
};
function motoGroup(): THREE.Object3D {
  const g = new THREE.Group();
  const body: Part[] = [box(0.34, 0.5, 1.5, 0, 0.35, 0.75, RED), box(0.4, 0.1, 0.8, 0, 0.9, 0.9, DARK), box(0.7, 0.06, 0.06, 0, 1.15, 0.28, 0x555555), cyl(0.05, 0.05, 0.5, 0, 0.5, 0.28, 0x555555, 6)];
  for (const z of [0.25, 1.25]) body.push(wheel(0.28, 0.12, 0, 0, z, DARK));
  body.push(box(0.5, 0.45, 0.28, 0, 0.95, 0.95, 0x4a7fb0), ball(0.17, 0, 1.4, 0.95, 0xf2c230, 8), box(0.42, 0.2, 0.3, 0, 1.45, 0.97, 0x333333)); // rider back, helmet
  body.push(box(0.1, 0.1, 0.5, -0.38, 1.0, 0.65, 0x4a7fb0), box(0.1, 0.1, 0.5, 0.38, 1.0, 0.65, 0x4a7fb0), box(0.5, 0.35, 0.3, 0, 0.6, 1.35, 0x7a4d36)); // arms, box rack
  g.add(new THREE.Mesh(merged('moto', () => body), litMat));
  g.add(new THREE.Mesh(merged('motoLight', () => [box(0.26, 0.2, 0.1, 0, 0.75, 0.04, 0xfff3b0), box(0.8, 0.02, 1.2, 0, 0.01, -0.4, 0xfff3b0)]), glowMat));
  return g;
}

const parts: Record<ObstacleKind, () => Part[]> = { manhole, barrier, awning, wires, cart, truck, moto: () => [] };
export const OBSTACLE_ART = Object.fromEntries(
  (Object.keys(OBSTACLES) as ObstacleKind[]).map((k) => [k, {
    variants: 1,
    make: () => (k === 'moto' ? motoGroup() : new THREE.Mesh(merged(k, parts[k]), litMat)),
  } satisfies ArtEntry]),
) as unknown as Record<ObstacleKind, ArtEntry>;
