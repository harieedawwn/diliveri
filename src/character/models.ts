import { useGLTF } from '@react-three/drei';
import type { CourierGender } from './types';

export type CourierModelId = CourierGender;

export interface CourierModelSpec {
  readonly id: CourierModelId;
  readonly file: string;
  readonly hasBuns: boolean;
  readonly hasSatchel: boolean;
}

export interface ClipMeta {
  readonly frames: number;
  readonly fps: number;
  readonly duration: number;
  readonly loop: boolean;
  readonly stride_m?: number;
  readonly speed_mps?: number;
  /** First/last frame of the loop-holdable middle (slide). */
  readonly hold_frames?: readonly [number, number];
}

/**
 * Courier outfit/character registry.
 * Adding a new outfit = drop one .glb into public/assets/characters/ + add 1 line here.
 */
export const COURIER_MODELS: Record<CourierModelId, CourierModelSpec> = {
  female: { id: 'female', file: 'courier_female.glb', hasBuns: true, hasSatchel: true },
  male: { id: 'male', file: 'courier_male.glb', hasBuns: false, hasSatchel: false },
};

/**
 * Clip stride & duration metadata matching public/assets/characters/clips.json.
 * Verified in animController.test.ts against the JSON file on disk so values never drift.
 */
export const CLIPS_META = {
  idle: { frames: 60, fps: 30, duration: 2.0, loop: true },
  walk: { frames: 32, fps: 30, duration: 1.0667, loop: true, stride_m: 1.1124, speed_mps: 1.043 },
  jog: { frames: 24, fps: 30, duration: 0.8, loop: true, stride_m: 4.1229, speed_mps: 5.154 },
  run: { frames: 18, fps: 30, duration: 0.6, loop: true, stride_m: 4.4088, speed_mps: 7.348 },
  turn_lean: { frames: 18, fps: 30, duration: 0.6, loop: true, stride_m: 4.4088, speed_mps: 7.348 },
  jump_start: { frames: 12, fps: 30, duration: 0.4, loop: false },
  air: { frames: 24, fps: 30, duration: 0.8, loop: true },
  land: { frames: 16, fps: 30, duration: 0.5333, loop: false },
  carry_idle: { frames: 72, fps: 30, duration: 2.4, loop: true },
  glide: { frames: 48, fps: 30, duration: 1.6, loop: true },
  slide: { frames: 18, fps: 30, duration: 0.6, loop: false, hold_frames: [4, 14] },
  toss: { frames: 24, fps: 30, duration: 0.8, loop: false },
  stumble: { frames: 14, fps: 30, duration: 0.4667, loop: false },
  fall: { frames: 36, fps: 30, duration: 1.2, loop: false },
  cheer: { frames: 36, fps: 30, duration: 1.2, loop: false },
  walk_phone: { frames: 72, fps: 30, duration: 2.4, loop: true, stride_m: 1.8315, speed_mps: 0.763 },
  pose_evan: { frames: 180, fps: 30, duration: 6.0, loop: true },
  pose_navy: { frames: 180, fps: 30, duration: 6.0, loop: true },
} as const satisfies Record<string, ClipMeta>;

export type CourierClipName = keyof typeof CLIPS_META;

export function getCourierModelSpec(id: CourierModelId): CourierModelSpec {
  return COURIER_MODELS[id] ?? COURIER_MODELS.female;
}

/**
 * Builds a BASE_URL-safe asset URL (works both at `/` locally and `/diliveri/` on Pages).
 */
export function getCourierModelUrl(id: CourierModelId): string {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const normBase = base.endsWith('/') ? base : `${base}/`;
  return `${normBase}assets/characters/${getCourierModelSpec(id).file}`;
}

/**
 * Loads a courier GLB via drei useGLTF with local MeshoptDecoder enabled
 * and Draco CDN disabled (zero runtime external network requests).
 */
export function useCourierGLTF(id: CourierModelId) {
  return useGLTF(getCourierModelUrl(id), false, true);
}

export function preloadCourierModel(id: CourierModelId): void {
  useGLTF.preload(getCourierModelUrl(id), false, true);
}

export function clearCourierModelCache(id: CourierModelId): void {
  useGLTF.clear(getCourierModelUrl(id));
}
