import * as THREE from 'three';

const POOL_SIZE = 32;
const _dummy = new THREE.Object3D();

interface DustParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  baseScale: number;
}

/**
 * Zero-GC pooled InstancedMesh particle ring buffer for footstep puffs and landing dust.
 */
export class DustParticles {
  readonly mesh: THREE.InstancedMesh;
  private pool: DustParticle[] = [];
  private cursor = 0;
  private geometry: THREE.BufferGeometry;
  private material: THREE.MeshStandardMaterial;

  constructor() {
    this.geometry = new THREE.SphereGeometry(0.14, 7, 6);
    this.material = new THREE.MeshStandardMaterial({
      color: '#efe3d2',
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });

    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, POOL_SIZE);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;

    for (let i = 0; i < POOL_SIZE; i++) {
      this.pool.push({
        active: false,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.4,
        baseScale: 0.5,
      });
      _dummy.position.set(0, -10, 0);
      _dummy.scale.setScalar(0.0001);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  emit(x: number, y: number, z: number, count: number, spread = 0.7, scale = 0.65): void {
    for (let i = 0; i < count; i++) {
      const p = this.pool[this.cursor];
      this.cursor = (this.cursor + 1) % POOL_SIZE;
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * spread;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.22;
      p.y = y + 0.08;
      p.z = z + (Math.random() - 0.5) * 0.22;
      p.vx = Math.cos(angle) * spd;
      p.vy = 0.45 + Math.random() * 0.55;
      p.vz = Math.sin(angle) * spd;
      p.age = 0;
      p.life = 0.34 + Math.random() * 0.22;
      p.baseScale = scale * (0.75 + Math.random() * 0.5);
    }
  }

  update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      dirty = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      const t = p.age / p.life;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy *= Math.exp(-3.5 * dt);
      p.vx *= Math.exp(-3.0 * dt);
      p.vz *= Math.exp(-3.0 * dt);

      const s = p.baseScale * (0.6 + t * 0.9) * (1 - t);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.setScalar(Math.max(0.001, s));
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
