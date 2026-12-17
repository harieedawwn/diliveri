// Pickups (Khiên / Flash / Slowmo) and the drop point. Pickups float and bob via onBeforeRender (no per-frame
// allocation, no scene hook needed). No text or emoji in 3D: colour + shape tell them apart.
import * as THREE from 'three';
import { GRID } from '../config/tuning';
import { box, cyl, rotY, rotZ, glowMat, litMat, merged, type Part } from './geo';
import type { ArtEntry } from './registry';

const FLOAT_Y = 1.15;
const bob = (o: THREE.Object3D, phase: number): void => {
  o.onBeforeRender = () => {
    const t = performance.now() / 1000 + phase;
    o.position.y = FLOAT_Y + Math.sin(t * 2.2) * 0.1;
    o.rotation.y = Math.sin(t * 1.3) * 0.5;
  };
};
let seq = 0;
function floating(key: string, build: () => Part[]): THREE.Object3D {
  const g = new THREE.Group();
  const m = new THREE.Mesh(merged(key, build), glowMat);
  m.position.y = FLOAT_Y;
  bob(m, seq++ * 1.7);
  g.add(m);
  g.add(new THREE.Mesh(merged('pickupShadow', () => [cyl(0.5, 0.5, 0.01, 0, 0.01, 0, 0x2a2623, 12)]), litMat));
  return g;
}

const shield = (): Part[] => {
  const hex = (r: number, t: number, y: number, c: number) => { const g = cyl(r, r, t, 0, 0, 0, c, 6); g.rotateX(Math.PI / 2); g.translate(0, y - 0.0, 0); return g; };
  const tip = cyl(0.0, 0.46, 0.32, 0, -0.62, 0, 0x2f8a4a, 6); tip.rotateX(Math.PI); tip.translate(0, 0.0, 0);
  return [hex(0.55, 0.16, 0.15, 0x2f8a4a), hex(0.38, 0.2, 0.15, 0x7fd18b), box(0.12, 0.5, 0.24, 0, -0.1, 0, 0xf2f2f2), box(0.5, 0.12, 0.24, 0, 0.15, 0, 0xf2f2f2), tip];
};
const flash = (): Part[] => [
  rotZ(box(0.26, 0.8, 0.2, 0.12, 0.0, 0, 0xf08a24), -0.35, 0.12, 0.4),
  rotZ(box(0.26, 0.8, 0.2, -0.12, -0.7, 0, 0xf08a24), -0.35, -0.12, -0.3),
  box(0.7, 0.2, 0.2, 0, -0.05, 0, 0xffc23a),
];
const slowmo = (): Part[] => [
  cyl(0.0, 0.45, 0.45, 0, 0.07, 0, 0x4cc3d9, 10), cyl(0.45, 0.0, 0.45, 0, -0.52, 0, 0x4cc3d9, 10),
  cyl(0.55, 0.55, 0.1, 0, 0.5, 0, 0xf2f2f2, 10), cyl(0.55, 0.55, 0.1, 0, -0.6, 0, 0xf2f2f2, 10),
];

/** Door highlight on the left frontage (+X) and a ground ring on the road at the origin. */
function dropPoint(): Part[] {
  const x = GRID.streetWidth / 2, p: Part[] = [];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    p.push(rotY(box(0.5, 0.02, 0.18, Math.cos(a) * 1.6, 0.012, Math.sin(a) * 1.6, 0xf2c230), -a));
  }
  p.push(box(0.1, 2.9, 2.2, x - 0.14, 0.05, 0, 0xf2c230)); // glowing door frame
  p.push(box(0.12, 2.6, 1.6, x - 0.18, 0.1, 0, 0x3a2f28), box(0.14, 0.2, 2.2, x - 0.2, 2.75, 0, 0xc8342b));
  return p;
}

export const PICKUP_ART: Record<'shield' | 'flash' | 'slowmo', ArtEntry> = {
  shield: { variants: 1, make: () => floating('shield', shield) },
  flash: { variants: 1, make: () => floating('flash', flash) },
  slowmo: { variants: 1, make: () => floating('slowmo', slowmo) },
};
export const DROP_ART: ArtEntry = { variants: 1, make: () => new THREE.Mesh(merged('dropPoint', dropPoint), glowMat) };
