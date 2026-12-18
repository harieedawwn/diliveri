// Full-screen dip used to hide hard cuts (0.25 s). A clip-space quad: no camera maths, drawn last, invisible (no draw
// call) while its opacity is 0.
import * as THREE from 'three';
import { MENU_CAM } from '../../config/menuTuning';

export class MenuFade {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  private t = -1; // <0 idle; 0..fadeOut going dark; fadeOut..fadeOut+fadeIn coming back
  private cutDone = true;
  private cut: (() => void) | null = null;

  constructor() {
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(MENU_CAM.fadeColor) }, uA: { value: 0 } },
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform vec3 uColor; uniform float uA; void main(){ gl_FragColor = vec4(uColor, uA); }',
      transparent: true, depthTest: false, depthWrite: false, fog: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1e9;
    this.mesh.visible = false;
  }

  get busy(): boolean { return this.t >= 0; }

  /** Dip to dark, run `cut` at full dark, come back. `fromDark` starts already dark (scene just appeared). */
  dip(cut: () => void, fromDark = false): void {
    this.cut = cut; this.cutDone = false;
    this.t = fromDark ? MENU_CAM.fadeOut : 0;
  }

  update(dt: number): void {
    if (this.t < 0) return;
    const { fadeOut, fadeIn } = MENU_CAM;
    this.t += dt;
    if (!this.cutDone && this.t >= fadeOut) { this.cutDone = true; this.cut?.(); this.cut = null; }
    const a = this.t < fadeOut ? this.t / fadeOut : 1 - (this.t - fadeOut) / fadeIn;
    if (this.t >= fadeOut + fadeIn) { this.t = -1; this.mesh.visible = false; this.mat.uniforms.uA.value = 0; return; }
    this.mat.uniforms.uA.value = Math.max(0, Math.min(1, a));
    this.mesh.visible = true;
  }
}
