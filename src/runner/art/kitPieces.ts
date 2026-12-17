// Street pieces built from the Blender kit: one merged, shared geometry per variant (1–2 draw calls each).
import type { Object3D } from 'three';
import { assembled } from './kit';
import { closedLayout, deadEndLayout, frontageLayout, junctionLayout, roadLayout } from './streetLayout';

export const roadPiece = (v: number): Object3D => assembled(`road${v}`, roadLayout(v));
export const frontagePiece = (v: number): Object3D => assembled(`frontage${v}`, frontageLayout(v));
export const junctionPiece = (): Object3D => assembled('junction', junctionLayout());
export const closedPiece = (): Object3D => assembled('closed', closedLayout());
export const deadEndPiece = (): Object3D => assembled('deadEnd', deadEndLayout());
