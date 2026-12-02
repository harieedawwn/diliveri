import * as THREE from 'three';

const TRAIL_COUNT = 28;
const SPARK_COUNT = 36;

interface TrailSample {
  x: number;
  y: number;
  z: number;
  nx: number; // right-hand lateral unit X
  nz: number; // right-hand lateral unit Z
  age: number; // seconds since stamped
  width: number;
}

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  scale: number;
}

const _dummy = new THREE.Object3D();
const _velDir = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

/**
 * Gravboots ground ribbon trail + pooled braking/rail spark spray.
 * Pure warm sunset-gold / ivory palette (no neon), zero per-frame allocations,
 * only 2 draw calls total (1 ribbon mesh + 1 InstancedMesh).
 */
export class SkateTrail {
  readonly group = new THREE.Group();

  private ribbonMesh: THREE.Mesh;
  private ribbonGeo: THREE.BufferGeometry;
  private ribbonMat: THREE.MeshBasicMaterial;
  private ribbonPositions: Float32Array;
  private ribbonColors: Float32Array;

  private samples: TrailSample[] = [];
  private sampleHead = 0;
  private sampleCount = 0;
  private lastStampX = 0;
  private lastStampY = 0;
  private lastStampZ = 0;
  private hasLastStamp = false;
  private sampleTimer = 0;

  private sparkMesh: THREE.InstancedMesh;
  private sparkGeo: THREE.BufferGeometry;
  private sparkMat: THREE.MeshBasicMaterial;
  private sparks: SparkParticle[] = [];
  private sparkCursor = 0;
  private sparkTime = 0;

  constructor() {
    this.group.name = 'SkateTrail';

    // --- 1. Faint luminous surface ribbon trail (1 draw call) ---
    this.ribbonPositions = new Float32Array(TRAIL_COUNT * 2 * 3);
    this.ribbonColors = new Float32Array(TRAIL_COUNT * 2 * 3);
    const indices: number[] = [];
    for (let i = 0; i < TRAIL_COUNT - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }

    this.ribbonGeo = new THREE.BufferGeometry();
    this.ribbonGeo.setAttribute('position', new THREE.BufferAttribute(this.ribbonPositions, 3));
    this.ribbonGeo.setAttribute('color', new THREE.BufferAttribute(this.ribbonColors, 3));
    this.ribbonGeo.setIndex(indices);

    this.ribbonMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.ribbonMesh = new THREE.Mesh(this.ribbonGeo, this.ribbonMat);
    this.ribbonMesh.frustumCulled = false;
    this.ribbonMesh.visible = false;
    this.group.add(this.ribbonMesh);

    for (let i = 0; i < TRAIL_COUNT; i++) {
      this.samples.push({ x: 0, y: -50, z: 0, nx: 1, nz: 0, age: 99, width: 0 });
    }

    // --- 2. Pooled spark spray InstancedMesh for hard braking & rail grinding (1 draw call) ---
    this.sparkGeo = new THREE.BoxGeometry(0.044, 0.28, 0.044);
    this.sparkMat = new THREE.MeshBasicMaterial({
      color: '#ffaa44',
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(this.sparkGeo, this.sparkMat, SPARK_COUNT);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < SPARK_COUNT; i++) {
      this.sparks.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.3,
        scale: 0,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    this.sparkMesh.visible = false;
    this.group.add(this.sparkMesh);
  }

  reset(): void {
    this.sampleHead = 0;
    this.sampleCount = 0;
    this.hasLastStamp = false;
    this.sampleTimer = 0;
    this.ribbonMesh.visible = false;
    for (let i = 0; i < TRAIL_COUNT; i++) {
      this.samples[i].age = 99;
      this.samples[i].width = 0;
    }
    for (let i = 0; i < SPARK_COUNT; i++) {
      this.sparks[i].active = false;
      _dummy.position.set(0, -50, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    this.sparkMesh.visible = false;
  }

  emitSparks(
    x: number,
    y: number,
    z: number,
    baseVx: number,
    baseVy: number,
    baseVz: number,
    count: number,
    spread = 2.4,
  ): void {
    const n = Math.min(count, 10);
    for (let i = 0; i < n; i++) {
      const p = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % SPARK_COUNT;
      // Deterministic-ish lightweight pseudo-random jitter
      this.sparkTime += 1.37;
      const r1 = Math.sin(this.sparkTime * 12.9898 + i * 3.1) * 0.5;
      const r2 = Math.cos(this.sparkTime * 78.233 + i * 5.7) * 0.5;
      const r3 = Math.abs(Math.sin(this.sparkTime * 45.164 + i * 1.9));

      p.active = true;
      p.x = x + r1 * 0.24;
      p.y = y + 0.05 + r3 * 0.08;
      p.z = z + r2 * 0.24;
      p.vx = baseVx + r1 * spread;
      p.vy = baseVy + 1.1 + r3 * 2.5;
      p.vz = baseVz + r2 * spread;
      p.age = 0;
      p.life = 0.24 + r3 * 0.22;
      p.scale = 0.75 + r3 * 0.85;
    }
  }

  update(
    dt: number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    speed: number,
    activeSurface: boolean,
    momentum: number,
    braking: boolean,
    onRail: boolean,
  ): void {
    const maxAge = 0.68;

    // Age existing trail points
    let aliveTrail = false;
    for (let i = 0; i < this.sampleCount; i++) {
      const s = this.samples[i];
      s.age += dt;
      if (s.age < maxAge) aliveTrail = true;
    }

    // Stamp new ribbon sample when gliding on road, ramp, rail, or curved wall
    this.sampleTimer += dt;
    if (activeSurface && speed > 1.8) {
      const dx = x - this.lastStampX;
      const dy = y - this.lastStampY;
      const dz = z - this.lastStampZ;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (!this.hasLastStamp || distSq >= 0.14 || this.sampleTimer >= 0.032) {
        this.sampleTimer = 0;
        // If courier teleported or jumped far, reset ribbon continuity
        if (this.hasLastStamp && distSq > 16) {
          this.sampleCount = 0;
          this.sampleHead = 0;
        }
        const invSpd = 1 / Math.max(0.2, Math.hypot(vx, vz));
        const nx = -vz * invSpd;
        const nz = vx * invSpd;

        const slot = this.samples[this.sampleHead];
        slot.x = x;
        slot.y = y + 0.038; // lifted slightly above road/rail to prevent z-fighting
        slot.z = z;
        slot.nx = nx;
        slot.nz = nz;
        slot.age = 0;
        slot.width = onRail
          ? 0.13
          : braking
            ? 0.24
            : 0.14 + momentum * 0.09;

        this.sampleHead = (this.sampleHead + 1) % TRAIL_COUNT;
        if (this.sampleCount < TRAIL_COUNT) this.sampleCount += 1;
        this.lastStampX = x;
        this.lastStampY = y;
        this.lastStampZ = z;
        this.hasLastStamp = true;
        aliveTrail = true;
      }
    } else if (!activeSurface) {
      this.hasLastStamp = false;
    }

    // Rebuild ribbon vertex buffer in chronological order (oldest -> newest)
    if (aliveTrail && this.sampleCount >= 2) {
      this.ribbonMesh.visible = true;
      const oldestIdx = this.sampleCount < TRAIL_COUNT ? 0 : this.sampleHead;
      for (let i = 0; i < TRAIL_COUNT; i++) {
        const clampedI = Math.min(i, this.sampleCount - 1);
        const s = this.samples[(oldestIdx + clampedI) % TRAIL_COUNT];
        const ageFade = Math.max(0, 1 - s.age / maxAge);
        const tailT = this.sampleCount > 1 ? clampedI / (this.sampleCount - 1) : 0;
        // Smooth taper toward tail
        const halfW = s.width * (0.18 + 0.82 * tailT) * Math.min(1, ageFade * 1.4);

        const vIdx = i * 6;
        this.ribbonPositions[vIdx] = s.x - s.nx * halfW;
        this.ribbonPositions[vIdx + 1] = s.y;
        this.ribbonPositions[vIdx + 2] = s.z - s.nz * halfW;

        this.ribbonPositions[vIdx + 3] = s.x + s.nx * halfW;
        this.ribbonPositions[vIdx + 4] = s.y;
        this.ribbonPositions[vIdx + 5] = s.z + s.nz * halfW;

        // Warm sunset coral-gold fading smoothly from bright gold at boots to terracotta-amber at tail
        const r = 0.94 + 0.06 * tailT;
        const g = 0.56 + 0.3 * tailT;
        const b = 0.25 + 0.3 * tailT;
        this.ribbonColors[vIdx] = r;
        this.ribbonColors[vIdx + 1] = g;
        this.ribbonColors[vIdx + 2] = b;
        this.ribbonColors[vIdx + 3] = r;
        this.ribbonColors[vIdx + 4] = g;
        this.ribbonColors[vIdx + 5] = b;
      }
      (this.ribbonGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.ribbonGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    } else {
      this.ribbonMesh.visible = false;
    }

    // Update pooled spark particles
    let anySpark = false;
    for (let i = 0; i < SPARK_COUNT; i++) {
      const p = this.sparks[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      anySpark = true;
      p.vy -= 12.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const t = 1 - p.age / p.life;
      const stretch = Math.min(2.4, 0.7 + Math.hypot(p.vx, p.vy, p.vz) * 0.14);
      _velDir.set(p.vx, p.vy, p.vz);
      if (_velDir.lengthSq() > 0.001) {
        _velDir.normalize();
        _quat.setFromUnitVectors(_upAxis, _velDir);
      } else {
        _quat.identity();
      }
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.quaternion.copy(_quat);
      _dummy.scale.set(p.scale * t, p.scale * t * stretch, p.scale * t);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    }

    this.sparkMesh.visible = anySpark;
    if (anySpark) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.ribbonGeo.dispose();
    this.ribbonMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
  }
}
