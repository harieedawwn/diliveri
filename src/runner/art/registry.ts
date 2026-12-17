// Art registry: kind -> factory. Scene code only asks this file for objects; P08 swaps the factories.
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
// - Guides: `roadArrow` is flat paint pointing +Z (scene yaws it). `sign` is an overhead gantry across the
//   road; `signArrow` is a vertical arrow pointing +X (= left as seen by the courier) in its own XY plane;
//   the scene rolls it about Z. The sign's post stands on the right (-X).
// - Factories may share geometries/materials; the scene never disposes them.
import type { Object3D } from 'three';
import type { ObstacleKind, PickupKind } from '../core/spawner';
import { PLACEHOLDERS } from './placeholders';

export type StreetKind = 'road' | 'frontage' | 'junction' | 'closedEnd' | 'deadEndWall' | 'deadEndSign';
export type GuideKind = 'roadArrow' | 'sign' | 'signArrow';
export type ArtKind = StreetKind | ObstacleKind | PickupKind | GuideKind | 'hitbox';

export interface ArtEntry {
  /** Number of visual variants; the scene passes variant ∈ [0, variants). */
  variants: number;
  make: (variant: number) => Object3D;
}

export const ART: Record<ArtKind, ArtEntry> = PLACEHOLDERS;

export const ALL_KINDS = Object.keys(ART) as ArtKind[];
