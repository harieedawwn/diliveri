// Pickups (Khiên / Flash / Slowmo) from kit_pickups.glb, and the drop point. WorldView floats, bobs and spins them.
// No text or emoji in 3D: colour + shape tell them apart.
import * as THREE from 'three';
import { GRID } from '../config/tuning';
import { box, rotY, glowMat, merged, type Part } from './geo';
import { kitObject } from './kit';
import type { ArtEntry } from './registry';

/** Kit pickups are modelled around y = 1 m; the world view floats the group at 1 m, so the model drops by 1 m. */
const floating = (name: string): THREE.Object3D => {
  const g = new THREE.Group(), m = kitObject(name);
  m.position.y = -1;
  g.add(m);
  return g;
};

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
  shield: { variants: 1, make: () => floating('PU_SHIELD') },
  flash: { variants: 1, make: () => floating('PU_FLASH') },
  slowmo: { variants: 1, make: () => floating('PU_SLOWMO') },
};
export const DROP_ART: ArtEntry = { variants: 1, make: () => new THREE.Mesh(merged('dropPoint', dropPoint), glowMat) };
