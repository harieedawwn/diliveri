// 0.35 s fade-in for street pieces that enter the pool inside the visible range (spec v4 "World streaming").
// Pieces share materials, so a fading piece borrows transparent clones of them and gets the originals back afterwards.
// Allocates only when a fade starts (a segment change), never per frame.
import * as THREE from 'three';

interface Fade { obj: THREE.Object3D; meshes: THREE.Mesh[]; orig: Array<THREE.Material | THREE.Material[]>; clones: THREE.Material[]; t: number }
const cloneOf = (m: THREE.Material): THREE.Material => {
  const c = m.clone();
  c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; // same patched program as the shared material
  c.transparent = true; c.opacity = 0;
  return c;
};

export class PieceFade {
  private list: Fade[] = [];
  constructor(private seconds: number) {}
  get active(): number { return this.list.length; }

  start(obj: THREE.Object3D): void {
    this.end(obj);
    const f: Fade = { obj, meshes: [], orig: [], clones: [], t: 0 };
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      f.meshes.push(m); f.orig.push(m.material);
      const swap = Array.isArray(m.material) ? m.material.map(cloneOf) : cloneOf(m.material);
      f.clones.push(...(Array.isArray(swap) ? swap : [swap]));
      m.material = swap;
    });
    this.list.push(f);
  }
  /** Stop and restore (the piece left the pool, or the fade is over). */
  end(obj: THREE.Object3D): void {
    const k = this.list.findIndex((f) => f.obj === obj);
    if (k < 0) return;
    const f = this.list[k];
    for (let i = 0; i < f.meshes.length; i++) f.meshes[i].material = f.orig[i];
    for (const c of f.clones) c.dispose();
    this.list.splice(k, 1);
  }
  tick(dt: number): void {
    for (let k = this.list.length - 1; k >= 0; k--) {
      const f = this.list[k];
      f.t += dt;
      if (f.t >= this.seconds) { this.end(f.obj); continue; }
      const o = f.t / this.seconds;
      for (let i = 0; i < f.clones.length; i++) f.clones[i].opacity = o;
    }
  }
}
