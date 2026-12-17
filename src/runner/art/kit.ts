// Blender art kit (docs/spec/art-kit.md): loads the 3 GLBs once, bakes each module's node transform into its
// geometry (the optimizer quantizes into node scale/translation) and indexes modules by node name.
// Static modules share ONE material per GLB material name; `assemble` merges many placed modules into one
// geometry per material, so a whole frontage is 1–2 draw calls.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyLook } from './shaders/lookPatch';

export interface KitPart { geo: THREE.BufferGeometry; mat: THREE.Material }
export interface Placed { name: string; x: number; y?: number; z: number; rot?: number; sx?: number }

const FILES = ['kit_street', 'kit_obstacles', 'kit_pickups'] as const;
const modules = new Map<string, KitPart[]>();
const mats = new Map<string, THREE.Material>();
const merged = new Map<string, KitPart[]>();
let loading: Promise<void> | null = null;

const base = (): string => {
  const b = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return `${b.endsWith('/') ? b : `${b}/`}assets/runner/`;
};

/** Quantized (normalized int) attributes cannot hold scaled positions: copy everything to Float32 first. */
function floatGeo(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(src.attributes)) {
    const n = a.count * a.itemSize, arr = new Float32Array(n);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = a.getComponent(i, c);
    g.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
  }
  if (src.index) g.setIndex(src.index.clone());
  return g;
}

function index(scene: THREE.Object3D): void {
  scene.updateMatrixWorld(true);
  for (const node of scene.children) {
    const parts: KitPart[] = [];
    node.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const raw = m.material as THREE.Material;
      const mat = mats.get(raw.name) ?? (mats.set(raw.name, raw), applyLook(raw), raw);
      parts.push({ geo: floatGeo(m.geometry).applyMatrix4(m.matrixWorld), mat });
    });
    modules.set(node.name, parts);
  }
}

/** Load the kit once (idempotent). */
export function loadKit(): Promise<void> {
  loading ??= (async () => {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltfs = await Promise.all(FILES.map((f) => loader.loadAsync(`${base()}${f}.glb`)));
    for (const g of gltfs) index(g.scene);
  })();
  return loading;
}
export const kitNames = (): string[] => [...modules.keys()];
export function kitBounds(name: string): THREE.Box3 {
  const b = new THREE.Box3();
  for (const p of modules.get(name) ?? []) { p.geo.computeBoundingBox(); b.union(p.geo.boundingBox!); }
  return b;
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

/** Merge placed modules into one shared geometry per material (cached by key). */
export function assemble(key: string, items: readonly Placed[]): KitPart[] {
  let out = merged.get(key);
  if (out) return out;
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const it of items) {
    const parts = modules.get(it.name);
    if (!parts) throw new Error(`kit module missing: ${it.name}`);
    m4.compose(p.set(it.x, it.y ?? 0, it.z), q.setFromAxisAngle(up, it.rot ?? 0), s.setScalar(it.sx ?? 1));
    for (const part of parts) {
      const g = part.geo.clone().applyMatrix4(m4);
      const list = byMat.get(part.mat);
      if (list) list.push(g); else byMat.set(part.mat, [g]);
    }
  }
  out = [...byMat].map(([mat, list]) => {
    const geo = mergeGeometries(list, false)!;
    list.forEach((g) => g.dispose());
    return { geo, mat };
  });
  merged.set(key, out);
  return out;
}

/** A mesh group sharing the cached assembled geometry (cheap: no geometry copy). */
export function assembled(key: string, items: readonly Placed[]): THREE.Group {
  const g = new THREE.Group();
  for (const part of assemble(key, items)) g.add(new THREE.Mesh(part.geo, part.mat));
  return g;
}
/** One kit module as shared-geometry meshes (obstacles, pickups). */
export function kitObject(name: string): THREE.Group {
  const g = new THREE.Group();
  const parts = modules.get(name);
  if (!parts) throw new Error(`kit module missing: ${name}`);
  for (const part of parts) g.add(new THREE.Mesh(part.geo, part.mat));
  return g;
}
