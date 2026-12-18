// Obstacles from kit_obstacles.glb (spec §8). Each spans one lane (x ∈ ±1.5) and z ∈ [0, len]; the kit model is
// centred on its footprint, so it is shifted by len/2. `moto` faces -Z (toward the courier).
import * as THREE from 'three';
import { OBSTACLES, type ObstacleKind } from '../core/spawner';
import { glowMat, paint } from './geo';
import { kitObject } from './kit';
import type { ArtEntry } from './registry';

// P14: gate is a placeholder on the awning meshes until art v2 brings its own model.
const MODEL: Record<ObstacleKind | 'awning2L' | 'gate2L', string> = {
  manhole: 'OBS_MANHOLE', barrier: 'OBS_BARRIER', awning: 'OBS_AWNING', gate: 'OBS_AWNING', cart: 'OBS_CART',
  truck: 'OBS_TRUCK', moto: 'OBS_MOTO', awning2L: 'OBS_AWNING_2L', gate2L: 'OBS_AWNING_2L',
};
const LEN = (k: keyof typeof MODEL): number => OBSTACLES[k.replace('2L', '') as ObstacleKind].len;

export const OBSTACLE_ART = Object.fromEntries(
  (Object.keys(MODEL) as (keyof typeof MODEL)[]).map((k) => [k, {
    variants: 1,
    make: () => {
      const g = new THREE.Group(), m = kitObject(MODEL[k]);
      m.position.z = LEN(k) / 2;
      if (k === 'moto') m.rotation.y = Math.PI;
      g.add(m);
      return g;
    },
  } satisfies ArtEntry]),
) as unknown as Record<keyof typeof MODEL, ArtEntry>;

/** Tip coin placeholder (art v2 brings a model): one InstancedMesh of gold discs, matrices written by WorldView. */
export function makeCoinMesh(max: number): THREE.InstancedMesh {
  const geo = paint(new THREE.CylinderGeometry(0.32, 0.32, 0.07, 14).rotateX(Math.PI / 2), 0xf2c230);
  const m = new THREE.InstancedMesh(geo, glowMat, max);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false; m.count = 0;
  return m;
}
