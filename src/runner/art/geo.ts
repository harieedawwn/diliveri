// Shared helpers for the street art kit: coloured primitives merged into one vertex-coloured mesh per object
// (1 draw call each), one shared material. Positions use "min-y" semantics: y is the bottom of the shape.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyLook } from './shaders/lookPatch';

export type Part = THREE.BufferGeometry;
const col = new THREE.Color();

export const litMat = new THREE.MeshLambertMaterial({ vertexColors: true });
/** Slightly self-lit material for pickups, lanterns and headlights. */
export const glowMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x40362a });

applyLook(litMat);
applyLook(glowMat);

export function paint(g: Part, hex: number): Part {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  col.setHex(hex);
  const n = out.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { c[k * 3] = col.r; c[k * 3 + 1] = col.g; c[k * 3 + 2] = col.b; }
  out.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return out;
}

export function box(w: number, h: number, d: number, x: number, y: number, z: number, hex: number): Part {
  const g = paint(new THREE.BoxGeometry(w, h, d), hex);
  g.translate(x, y + h / 2, z);
  return g;
}
/** Vertical cylinder / cone (rTop = 0). */
export function cyl(rTop: number, rBot: number, h: number, x: number, y: number, z: number, hex: number, seg = 8): Part {
  const g = paint(new THREE.CylinderGeometry(rTop, rBot, h, seg), hex);
  g.translate(x, y + h / 2, z);
  return g;
}
export function ball(r: number, x: number, y: number, z: number, hex: number, seg = 8): Part {
  const g = paint(new THREE.SphereGeometry(r, seg, seg - 2), hex);
  g.translate(x, y + r, z);
  return g;
}
/** Wheel / disc standing on its side (axis along X). */
export function wheel(r: number, t: number, x: number, y: number, z: number, hex: number): Part {
  const g = paint(new THREE.CylinderGeometry(r, r, t, 10), hex);
  g.rotateZ(Math.PI / 2);
  g.translate(x, y + r, z);
  return g;
}
/** Gable roof prism: ridge along Z, footprint w × d, rise h. */
export function gable(w: number, d: number, h: number, x: number, y: number, z: number, hex: number): Part {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  const g = paint(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), hex);
  g.translate(x, y, z - d / 2);
  return g;
}
/** Rotate a finished part about its own origin (before the caller's translate already applied: use sparingly). */
export function rotX(p: Part, a: number, py = 0, pz = 0): Part {
  p.translate(0, -py, -pz); p.rotateX(a); p.translate(0, py, pz); return p;
}
export function rotY(p: Part, a: number): Part { p.rotateY(a); return p; }
export function rotZ(p: Part, a: number, px = 0, py = 0): Part {
  p.translate(-px, -py, 0); p.rotateZ(a); p.translate(px, py, 0); return p;
}

const cache = new Map<string, Part>();
export function merged(key: string, build: () => Part[]): Part {
  let g = cache.get(key);
  if (!g) {
    const parts = build();
    g = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    cache.set(key, g);
  }
  return g;
}
export const mesh = (key: string, build: () => Part[], material: THREE.Material = litMat): THREE.Mesh =>
  new THREE.Mesh(merged(key, build), material);

/** Hex colour nudged by t ∈ [-1, 1] toward black/white, for cheap facade variation. */
export function shade(hex: number, t: number): number {
  col.setHex(hex);
  if (t >= 0) col.lerp(new THREE.Color(0xffffff), t); else col.lerp(new THREE.Color(0x000000), -t);
  return col.getHex();
}
