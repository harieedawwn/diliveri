// Obstacles from kit_obstacles.glb (spec §8, art kit v2). Each spans one lane (x ∈ ±1.5) and z ∈ [0, len]; the kit
// model's x/z bounds centre is moved onto the hitbox centre (0, len/2). `moto` faces -Z (toward the courier).
import * as THREE from 'three';
import { OBSTACLES, type ObstacleKind } from '../core/spawner';
import { glowMat, paint } from './geo';
import { assemble, kitBounds, kitObject } from './kit';
import type { ArtEntry } from './registry';

const MODEL: Record<ObstacleKind | 'awning2L' | 'gate2L', string> = {
  manhole: 'OBS_MANHOLE', barrier: 'OBS_BARRIER', awning: 'OBS_AWNING', gate: 'OBS_GATE', cart: 'OBS_CART',
  truck: 'OBS_TRUCK', moto: 'OBS_MOTO', awning2L: 'OBS_AWNING_2L', gate2L: 'OBS_GATE_2L',
};
const LEN = (k: keyof typeof MODEL): number => OBSTACLES[k.replace('2L', '') as ObstacleKind].len;

export const OBSTACLE_ART = Object.fromEntries(
  (Object.keys(MODEL) as (keyof typeof MODEL)[]).map((k) => [k, {
    variants: 1,
    make: () => {
      const g = new THREE.Group(), m = kitObject(MODEL[k]), c = kitBounds(MODEL[k]).getCenter(new THREE.Vector3());
      const flip = k === 'moto' ? -1 : 1;
      if (flip < 0) m.rotation.y = Math.PI;
      m.position.set(-c.x * flip, 0, LEN(k) / 2 - c.z * flip);
      g.add(m);
      return g;
    },
  } satisfies ArtEntry]),
) as unknown as Record<keyof typeof MODEL, ArtEntry>;

/** Tip coins: one InstancedMesh of the kit's COIN_TIP (0.5 m, parcel emboss, faces Z), matrices written by WorldView. */
export function makeCoinMesh(max: number): THREE.InstancedMesh {
  let geo: THREE.BufferGeometry, mat: THREE.Material;
  try {
    [{ geo, mat }] = assemble('coin', [{ name: 'COIN_TIP', x: 0, z: 0 }]);
  } catch { // kit not loaded (tests): plain gold disc
    geo = paint(new THREE.CylinderGeometry(0.25, 0.25, 0.07, 14).rotateX(Math.PI / 2), 0xf2c230); mat = glowMat;
  }
  const m = new THREE.InstancedMesh(geo, mat, max);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false; m.count = 0;
  return m;
}
