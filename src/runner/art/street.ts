// Route cues (road arrow, overhead sign) and the cul-de-sac warning sign. Street pieces now come from the kit (kitPieces.ts).
import * as THREE from 'three';
import { GRID } from '../config/tuning';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, cyl, type Part } from './geo';
import { applyLook } from './shaders/lookPatch';

const W = GRID.streetWidth;

export function deadEndSignParts(): Part[] {
  const x = W / 2 - 1.5;
  const p = [cyl(0.06, 0.06, 2.6, x, 0, 0, 0x555555, 6)];
  p.push(box(1.6, 1.0, 0.08, x, 2.4, -0.06, 0xf2f2f2), box(1.45, 0.85, 0.1, x, 2.47, -0.07, 0xc8342b));
  p.push(box(1.1, 0.22, 0.12, x, 2.78, -0.09, 0xf2f2f2));
  return p;
}

/** One flat chevron `^` pointing +Z: arm half-width w, tip rise h, stroke t, starting at z0. Two triangles per arm. */
function chevron(w: number, h: number, t: number, z0: number): THREE.BufferGeometry {
  const v = [[-w, 0], [0, h], [w, 0], [w, -t], [0, h - t], [-w, -t]]; // outer tip, arms, inner tip
  const pos: number[] = [];
  for (const k of [[0, 1, 4], [0, 4, 5], [1, 2, 3], [1, 3, 4]]) for (const i of k) pos.push(v[i][0], 0, v[i][1] + z0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
const glow = (opacity: number): THREE.Material => {
  const m = new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  applyLook(m, false); // same world bend and fog as the street, so it lies on the road at any distance
  return m;
};
let chevronMats: THREE.Material[] | null = null;
/** Route arrow (v4): three soft glowing chevrons painted on the target lane, a wide dim halo under a thin bright core. No solid blocks. */
export function makeChevrons(): THREE.Object3D {
  chevronMats ??= [glow(0.2), glow(0.55)];
  const g = new THREE.Group();
  const layers: Array<[number, number]> = [[1.0, 0.5], [0.8, 0.22]]; // [width scale, stroke] halo first, then core
  layers.forEach(([ws, st], li) => {
    const parts = [0, 1, 2].map((k) => chevron(1.1 * ws + (li === 0 ? 0.25 : 0), 0.9 + (li === 0 ? 0.12 : 0), st + (li === 0 ? 0.14 : 0), k * 1.9 - (li === 0 ? 0.05 : 0)));
    const geo = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    const m = new THREE.Mesh(geo, chevronMats![li]);
    m.position.y = li === 0 ? 0.018 : 0.022; m.renderOrder = 2;
    g.add(m);
  });
  return g;
}

export function signParts(): Part[] {
  const px = -(W / 2 - 1.2);
  const p = [cyl(0.12, 0.15, 7, px, 0, 0, 0x555555, 6), box(10, 0.2, 0.2, px + 5, 6.6, 0, 0x555555)];
  p.push(box(5.7, 2.2, 0.16, -3.5, 4.2, 0.05, 0xf2f2f2), box(5.4, 1.9, 0.2, -3.5, 4.35, 0.05, 0x1f6f43));
  for (const x of [-5.6, -1.4]) p.push(box(0.06, 0.5, 0.06, x, 6.4, 0, 0x333333));
  return p;
}
export const signArrowParts = (): Part[] => [box(1.7, 0.34, 0.06, 0, -0.17, 0, 0xffffff), box(0.34, 1.0, 0.06, 0.7, -0.5, 0, 0xffffff)];
