// Additive glow cards: ONE InstancedMesh of camera-facing quads with a 64x64 radial falloff (lanterns, headlights,
// pickups, drop pillar). Cards bend with the world and fade with the fog distance. Fill per frame, no allocations.
import * as THREE from 'three';
import { CAMERA, LOOK } from '../../config/tuning';
import { BEND_GLSL } from './lookPatch';

function radialTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const VERT = `
  varying vec2 vUv; varying vec3 vCol; varying float vDepth;
  void main() {
    vUv = uv;
    #ifdef USE_INSTANCING_COLOR
      vCol = instanceColor;
    #else
      vCol = vec3(1.0);
    #endif
    float size = length(vec3(instanceMatrix[0].x, instanceMatrix[0].y, instanceMatrix[0].z));
    vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mvPosition.xy += position.xy * size;
    ${BEND_GLSL}
    vDepth = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }`;
const FRAG = `
  uniform sampler2D uMap; uniform float uNear; uniform float uFar;
  varying vec2 vUv; varying vec3 vCol; varying float vDepth;
  void main() {
    float a = texture2D(uMap, vUv).a * (1.0 - smoothstep(uNear, uFar, vDepth));
    gl_FragColor = vec4(vCol * a, a);
  }`;

export class GlowCards {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private m = new THREE.Matrix4();
  private c = new THREE.Color();
  constructor() {
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uMap: { value: radialTexture() }, uNear: { value: CAMERA.fogNear }, uFar: { value: CAMERA.fogFar } },
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, LOOK.glowMax);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(LOOK.glowMax * 3), 3);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.count = 0;
  }
  begin(): void { this.n = 0; }
  /** Card of world size `size` metres centred on (x, y, z). */
  add(x: number, y: number, z: number, size: number, hex: number, gain = 1): void {
    if (this.n >= LOOK.glowMax) return;
    this.m.makeScale(size, size, size).setPosition(x, y, z);
    this.mesh.setMatrixAt(this.n, this.m);
    this.mesh.setColorAt(this.n, this.c.setHex(hex).multiplyScalar(gain));
    this.n++;
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
