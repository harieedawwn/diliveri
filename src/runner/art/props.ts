// Obstacles from kit_obstacles.glb (spec §8). Each spans one lane (x ∈ ±1.5) and z ∈ [0, len]; the kit model is
// centred on its footprint, so it is shifted by len/2. `moto` faces -Z (toward the courier).
import * as THREE from 'three';
import { OBSTACLES, type ObstacleKind } from '../core/spawner';
import { kitObject } from './kit';
import type { ArtEntry } from './registry';

const MODEL: Record<ObstacleKind | 'awning2L' | 'wires2L', string> = {
  manhole: 'OBS_MANHOLE', barrier: 'OBS_BARRIER', awning: 'OBS_AWNING', wires: 'OBS_WIRES', cart: 'OBS_CART',
  truck: 'OBS_TRUCK', moto: 'OBS_MOTO', awning2L: 'OBS_AWNING_2L', wires2L: 'OBS_WIRES_2L',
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
