// Menu-scene extras on one courier (P22, art kit v3): the PROP_PHONE node (hidden on load, scaled in/out with
// walk_phone), the `eyes_happy` morph target eased over 0.25 s, and a brightness dim for the courier standing back
// in the picker. Collected once from the cloned GLB; update() allocates nothing.
import * as THREE from 'three';

const EYES_EASE_S = 0.25;
const PHONE_LAMBDA = 14;

interface MorphSlot { mesh: THREE.Mesh; index: number }

const smooth = (t: number): number => t * t * (3 - 2 * t);

export class MenuLook {
  private phone: THREE.Object3D | null = null;
  private readonly phoneBase = new THREE.Vector3(1, 1, 1);
  private phoneScale = 0;
  private phoneWant = 0;
  private readonly eyes: MorphSlot[] = [];
  private eyesFrom = 0;
  private eyesTo = 0;
  private eyesT = 1;
  private readonly tinted: { mat: THREE.MeshStandardMaterial; base: THREE.Color }[] = [];
  private dim = 1;

  constructor(root: THREE.Object3D, mats: readonly THREE.Material[]) {
    root.traverse((o) => {
      if (o.name === 'PROP_PHONE') { this.phone = o; this.phoneBase.copy(o.scale); o.visible = false; } // core glTF has no node visibility
      const m = o as THREE.Mesh;
      const idx = m.isMesh ? m.morphTargetDictionary?.eyes_happy : undefined;
      if (idx !== undefined && m.morphTargetInfluences) { m.morphTargetInfluences[idx] = 0; this.eyes.push({ mesh: m, index: idx }); }
    });
    for (const mat of mats) {
      if (mat instanceof THREE.MeshStandardMaterial) this.tinted.push({ mat, base: mat.color.clone() });
    }
  }

  setPhone(on: boolean): void { this.phoneWant = on ? 1 : 0; }

  setHappy(w: number): void {
    const target = Math.max(0, Math.min(1, w));
    if (target === this.eyesTo) return;
    this.eyesFrom = this.current(); this.eyesTo = target; this.eyesT = 0;
  }

  setDim(k: number): void {
    if (Math.abs(k - this.dim) < 1e-3) return;
    this.dim = k;
    for (const t of this.tinted) t.mat.color.copy(t.base).multiplyScalar(k);
  }

  private current(): number { return this.eyesFrom + (this.eyesTo - this.eyesFrom) * smooth(Math.min(1, this.eyesT)); }

  update(dt: number): void {
    if (this.phone) {
      this.phoneScale += (this.phoneWant - this.phoneScale) * (1 - Math.exp(-PHONE_LAMBDA * dt));
      if (this.phoneWant === 0 && this.phoneScale < 0.02) this.phoneScale = 0;
      this.phone.visible = this.phoneScale > 0;
      this.phone.scale.copy(this.phoneBase).multiplyScalar(Math.max(1e-3, this.phoneScale));
    }
    if (this.eyesT < 1) {
      this.eyesT = Math.min(1, this.eyesT + dt / EYES_EASE_S);
      const w = this.current();
      for (const e of this.eyes) e.mesh.morphTargetInfluences![e.index] = w;
    }
  }
}
