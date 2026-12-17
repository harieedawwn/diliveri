// Route cues (road arrow, overhead sign) and the cul-de-sac warning sign. Street pieces now come from the kit (kitPieces.ts).
import * as THREE from 'three';
import { GRID } from '../config/tuning';
import { box, cyl, paint, type Part } from './geo';

const W = GRID.streetWidth;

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
