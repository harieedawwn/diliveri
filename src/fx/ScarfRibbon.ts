import * as THREE from 'three';
import { TUNING } from '../config/tuning';

const NODE_COUNT = 12;
const SEG_LEN = 0.165;
const WIDTH_ROOT = 0.175;
const WIDTH_TIP = 0.085;

const _dir = new THREE.Vector3();
const _side = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _baseColor = new THREE.Color('#df6b4e');
const _alertEmissive = new THREE.Color('#ff8f42');
const _calmEmissive = new THREE.Color('#3a150b');

/**
 * Physical Verlet ribbon scarf anchored at the courier's collar.
 * Acts as a diegetic status indicator: trails with velocity/wind, and pulses warm
 * emissive glow when cargo experiences instability or impact.
 */
export class ScarfRibbon {
  readonly mesh: THREE.Mesh;

  private curr: THREE.Vector3[] = [];
  private prev: THREE.Vector3[] = [];
  private geometry: THREE.BufferGeometry;
  private material: THREE.MeshStandardMaterial;
  private positions: Float32Array;
  private windTime = 0;
  private initialized = false;

  constructor() {
    for (let i = 0; i < NODE_COUNT; i++) {
      this.curr.push(new THREE.Vector3(0, 1.2, -i * SEG_LEN));
      this.prev.push(new THREE.Vector3(0, 1.2, -i * SEG_LEN));
    }

    this.geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(NODE_COUNT * 2 * 3);
    const uvs = new Float32Array(NODE_COUNT * 2 * 2);
    const indices: number[] = [];

    for (let i = 0; i < NODE_COUNT; i++) {
      const v = i / (NODE_COUNT - 1);
      uvs[i * 4 + 0] = 0;
      uvs[i * 4 + 1] = v;
      uvs[i * 4 + 2] = 1;
      uvs[i * 4 + 3] = v;

      if (i < NODE_COUNT - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }

    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex(indices);

    this.material = new THREE.MeshStandardMaterial({
      color: _baseColor,
      emissive: _calmEmissive,
      emissiveIntensity: 0.12,
      roughness: 0.68,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = false;
  }

  reset(anchorPos: THREE.Vector3, backDir: THREE.Vector3): void {
    for (let i = 0; i < NODE_COUNT; i++) {
      this.curr[i]
        .copy(anchorPos)
        .addScaledVector(backDir, i * SEG_LEN * 0.9)
        .addScaledVector(_up, -i * 0.03);
      this.prev[i].copy(this.curr[i]);
    }
    this.initialized = true;
  }

  update(
    dt: number,
    anchorPos: THREE.Vector3,
    backDir: THREE.Vector3,
    floorY: number,
    instabilityFlash: number,
  ): void {
    if (!this.initialized) {
      this.reset(anchorPos, backDir);
    }

    const clampedDt = Math.min(dt, 0.04);
    const dtSq = clampedDt * clampedDt;
    this.windTime += clampedDt;

    // Pin root node to courier collar
    this.curr[0].copy(anchorPos);
    this.prev[0].copy(anchorPos);

    // Late-afternoon breeze + gentle flutter wave
    const gust = 0.75 + 0.35 * Math.sin(this.windTime * 1.9);
    const windX = Math.cos(this.windTime * 0.6) * TUNING.scarfWindStrength * gust;
    const windZ = Math.sin(this.windTime * 0.45) * TUNING.scarfWindStrength * 0.7 * gust;

    const damping = Math.exp(-3.6 * clampedDt);

    for (let i = 1; i < NODE_COUNT; i++) {
      const c = this.curr[i];
      const p = this.prev[i];

      const vx = (c.x - p.x) * damping;
      const vy = (c.y - p.y) * damping;
      const vz = (c.z - p.z) * damping;

      p.copy(c);

      const flutter = Math.sin(this.windTime * 6.5 - i * 0.75) * 0.55;
      const backPush = i <= 2 ? 2.6 : 0.75;
      const ax = windX + backDir.x * backPush + flutter;
      const ay = -TUNING.scarfGravity + Math.cos(this.windTime * 5.2 - i * 0.6) * 0.35;
      const az = windZ + backDir.z * backPush;

      c.x += vx + ax * dtSq;
      c.y += vy + ay * dtSq;
      c.z += vz + az * dtSq;

      // Keep scarf above the ground
      if (c.y < floorY + 0.08) {
        c.y = floorY + 0.08;
      }
    }

    // Distance constraint iterations (4 passes keep ribbon taut & silky)
    for (let iter = 0; iter < 4; iter++) {
      this.curr[0].copy(anchorPos);
      for (let i = 1; i < NODE_COUNT; i++) {
        const a = this.curr[i - 1];
        const b = this.curr[i];
        _dir.subVectors(b, a);
        const len = _dir.length();
        if (len > 1e-5) {
          const diff = (len - SEG_LEN) / len;
          if (i === 1) {
            b.addScaledVector(_dir, -diff);
          } else {
            a.addScaledVector(_dir, diff * 0.35);
            b.addScaledVector(_dir, -diff * 0.65);
          }
        }
      }
    }

    // Rebuild ribbon strip vertices in-place (zero allocation)
    const posArr = this.positions;
    for (let i = 0; i < NODE_COUNT; i++) {
      const p = this.curr[i];
      if (i < NODE_COUNT - 1) {
        _dir.subVectors(this.curr[i + 1], p);
      } else {
        _dir.subVectors(p, this.curr[i - 1]);
      }

      if (_dir.lengthSq() < 1e-8) {
        _dir.set(0, 0, -1);
      } else {
        _dir.normalize();
      }

      _side.crossVectors(_dir, _up);
      if (_side.lengthSq() < 1e-6) {
        _side.set(1, 0, 0);
      } else {
        _side.normalize();
      }

      const t = i / (NODE_COUNT - 1);
      const halfW = (WIDTH_ROOT + (WIDTH_TIP - WIDTH_ROOT) * t) * 0.5;

      const idx = i * 6;
      posArr[idx + 0] = p.x - _side.x * halfW;
      posArr[idx + 1] = p.y - _side.y * halfW;
      posArr[idx + 2] = p.z - _side.z * halfW;

      posArr[idx + 3] = p.x + _side.x * halfW;
      posArr[idx + 4] = p.y + _side.y * halfW;
      posArr[idx + 5] = p.z + _side.z * halfW;
    }

    const attr = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    this.geometry.computeVertexNormals();

    // Diegetic warm flash when cargo gets bumped / unstable
    if (instabilityFlash > 0.01) {
      const pulse = 0.5 + 0.5 * Math.sin(this.windTime * 22);
      this.material.emissive.copy(_alertEmissive);
      this.material.emissiveIntensity = 0.25 + instabilityFlash * (0.9 + 0.5 * pulse);
    } else {
      this.material.emissive.copy(_calmEmissive);
      this.material.emissiveIntensity = 0.14;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
