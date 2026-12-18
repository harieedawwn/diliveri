// Art registry: kind -> factory. Scene code only asks this file for objects. Street, obstacles and pickups come
// from the Blender kit (needs loadKit() first); route guides and the drop point stay procedural.
//
// Conventions every factory follows (scene code relies on them):
// - Origin on the ground (y = 0). Local +Z = the courier's travel direction, local +X = the courier's LEFT
//   (glTF convention: a model facing +Z has its right hand on -X).
// - Street pieces: `road` spans x ∈ [-W/2, W/2], z ∈ [0, L]. `frontage` is one side of a street: it sits on
//   x ≥ 0, i.e. the left side (the scene rotates it 180° for the right side), z ∈ [0, L]. `junction` is the W×W square centred
//   on the origin with its four corner blocks. `closedEnd` is the building face that closes a junction side;
//   its front face is at z = 0 and it extends toward +Z. `deadEndWall`/`deadEndSign` stand at z = 0 across the road.
// - Obstacles span one lane (centred on x = 0) and z ∈ [0, len] (len from core/spawner OBSTACLES).
//   `moto` faces -Z (toward the courier).
// - Guides: `roadArrow` is three soft glowing chevrons painted flat, pointing +Z (scene yaws it). `sign` is an overhead gantry across the
//   road; `signArrow` is a vertical arrow pointing +X (= left as seen by the courier) in its own XY plane;
//   the scene rolls it about Z. The sign's post stands on the right (-X).
// - Factories may share geometries/materials; the scene never disposes them.
import type { Object3D } from 'three';
import type { ObstacleKind, PickupKind } from '../core/spawner';
import * as THREE from 'three';
import { OBSTACLE_ART } from './props';
import { DROP_ART, PICKUP_ART } from './pickups';
import { closedPiece, deadEndPiece, frontagePiece, junctionPiece, roadPiece } from './kitPieces';
import { FRONTAGE_VARIANTS, ROAD_VARIANTS } from './streetLayout';
import { deadEndSignParts, makeChevrons, signArrowParts, signParts } from './street';
import { mesh } from './geo';

export type StreetKind = 'road' | 'frontage' | 'junction' | 'closedEnd' | 'deadEndWall' | 'deadEndSign';
export type GuideKind = 'roadArrow' | 'sign' | 'signArrow';
export type ArtKind = StreetKind | ObstacleKind | 'awning2L' | 'gate2L' | PickupKind | GuideKind | 'hitbox' | 'dropPoint';

export interface ArtEntry {
  /** Number of visual variants; the scene passes variant ∈ [0, variants). */
  variants: number;
  make: (variant: number) => Object3D;
}

const one = (key: string, build: () => import('./geo').Part[]): ArtEntry => ({ variants: 1, make: () => mesh(key, build) });
const wire = new THREE.MeshBasicMaterial({ color: 0xff00ff, wireframe: true });

export const ART: Record<ArtKind, ArtEntry> = {
  road: { variants: ROAD_VARIANTS, make: roadPiece },
  frontage: { variants: FRONTAGE_VARIANTS, make: frontagePiece },
  junction: { variants: 1, make: junctionPiece },
  closedEnd: { variants: 1, make: closedPiece },
  deadEndWall: { variants: 1, make: deadEndPiece },
  deadEndSign: one('deadEndSign', deadEndSignParts),
  roadArrow: { variants: 1, make: makeChevrons },
  sign: one('sign', signParts),
  signArrow: one('signArrow', signArrowParts),
  hitbox: { variants: 1, make: () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0.5), wire) },
  dropPoint: DROP_ART,
  ...OBSTACLE_ART,
  ...PICKUP_ART,
};

export const ALL_KINDS = Object.keys(ART) as ArtKind[];
