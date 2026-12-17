import * as THREE from 'three';

const STREAK_COUNT = 26;

/**
 * Ultra-subtle sunlit air-streak lines around the camera periphery at high dive / skim speeds.
 * Single LineSegments draw call, zero per-frame allocations, depthWrite = false.
 */
export class SpeedLines {
  readonly lines: THREE.LineSegments;

  private geometry: THREE.BufferGeometry;
  private material: THREE.LineBasicMaterial;
  private positions: Float32Array;
  private angles: Float32Array;
  private radii: Float32Array;
  private phases: Float32Array;
  private time = 0;

  constructor() {
    this.positions = new Float32Array(STREAK_COUNT * 2 * 3);
    this.angles = new Float32Array(STREAK_COUNT);
    this.radii = new Float32Array(STREAK_COUNT);
    this.phases = new Float32Array(STREAK_COUNT);

    for (let i = 0; i < STREAK_COUNT; i++) {
      this.angles[i] = (i / STREAK_COUNT) * Math.PI * 2 + (i % 3) * 0.14;
      this.radii[i] = 1.55 + (i % 5) * 0.28;
      this.phases[i] = (i * 0.37) % 1;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    this.material = new THREE.LineBasicMaterial({
      color: '#fff6e4',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });

    this.lines = new THREE.LineSegments(this.geometry, this.material);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 15;
    this.lines.visible = false;
  }

  /**
   * Aligns streaks in front of the active camera and fades them gently at high flight speeds.
   */
  update(dt: number, camera: THREE.Camera, intensity: number): void {
    const clamped = Math.max(0, Math.min(1, intensity));
    if (clamped < 0.02) {
      this.lines.visible = false;
      return;
    }

    this.lines.visible = true;
    this.time += dt * (2.6 + clamped * 3.8);
    this.material.opacity = clamped * 0.3;

    // Anchor right on camera transform (zero allocations)
    this.lines.position.copy(camera.position);
    this.lines.quaternion.copy(camera.quaternion);

    const pos = this.positions;
    for (let i = 0; i < STREAK_COUNT; i++) {
      const prog = (this.phases[i] + this.time) % 1;
      const ang = this.angles[i];
      const r = this.radii[i] * (1.05 - clamped * 0.14);
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * r * 0.62;
      const zFront = -6.8 + prog * 5.8;
      const len = 0.75 + clamped * 1.15;

      const idx = i * 6;
      pos[idx + 0] = x;
      pos[idx + 1] = y;
      pos[idx + 2] = zFront;
      pos[idx + 3] = x * 1.07;
      pos[idx + 4] = y * 1.07;
      pos[idx + 5] = zFront + len;
    }

    const attr = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
