import * as THREE from 'three';
import { TUNING } from '../config/tuning';

const PHYS_NODES = 9;
const SEG_LEN = 0.138; // ~1.10m graceful sweep, never crumples on floor
const RIBBON_SAMPLES = 22; // Catmull-Rom upsampled cross-sections for silky curvature
const WIDTH_ROOT = 0.175;
const WIDTH_TIP = 0.205;
const THICKNESS_ROOT = 0.026; // Soft plush fabric thickness matching 3D model sheets!
const THICKNESS_TIP = 0.008;

const _dir = new THREE.Vector3();
const _side = new THREE.Vector3();
const _norm = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _pSample = new THREE.Vector3();
const _pNext = new THREE.Vector3();
const _packCenter = new THREE.Vector3();
const _calmEmissive = new THREE.Color('#ffb566');
const _alertEmissive = new THREE.Color('#ff6426');
const _heatEmissive = new THREE.Color('#ff4a1a');

/**
 * Generates high-craft Starlight Wing-Scarf textures matching both Diliveri 3D model sheets:
 * coral-terracotta -> warm sunset peach -> luminous golden-cream sculpted 3-feather tail,
 * a faint warm luminous glow along the scarf perimeter edge, and crisp small sparkle points.
 */
function createScarfTextures(): {
  albedo: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 512;

  const cAlbedo = document.createElement('canvas');
  cAlbedo.width = w;
  cAlbedo.height = h;
  const ctx = cAlbedo.getContext('2d')!;

  const cEmissive = document.createElement('canvas');
  cEmissive.width = w;
  cEmissive.height = h;
  const eCtx = cEmissive.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Organic tapered scarf silhouette ending in 3 sculpted glowing feather tips
  const traceScarfShape = (t: CanvasRenderingContext2D) => {
    t.beginPath();
    t.moveTo(w * 0.1, 0);
    t.lineTo(w * 0.9, 0);
    t.bezierCurveTo(w * 0.95, h * 0.35, w * 0.98, h * 0.68, w * 0.9, h * 0.88);
    // Feather 3 (outer right)
    t.quadraticCurveTo(w * 0.86, h * 0.96, w * 0.78, h * 0.97);
    t.quadraticCurveTo(w * 0.72, h * 0.88, w * 0.68, h * 0.82);
    // Feather 2 (center longest golden feather tip)
    t.quadraticCurveTo(w * 0.62, h * 0.96, w * 0.5, h * 0.995);
    t.quadraticCurveTo(w * 0.38, h * 0.96, w * 0.32, h * 0.82);
    // Feather 1 (outer left)
    t.quadraticCurveTo(w * 0.28, h * 0.88, w * 0.22, h * 0.97);
    t.quadraticCurveTo(w * 0.14, h * 0.96, w * 0.1, h * 0.88);
    t.bezierCurveTo(w * 0.02, h * 0.68, w * 0.05, h * 0.35, w * 0.1, 0);
    t.closePath();
  };

  ctx.save();
  traceScarfShape(ctx);
  ctx.clip();
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#df6549');
  grad.addColorStop(0.42, '#ea7f55');
  grad.addColorStop(0.72, '#f7b06a');
  grad.addColorStop(0.89, '#ffe29e');
  grad.addColorStop(1.0, '#fff7db');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Faint warm glowing trim along the outer scarf border (visible in albedo too)
  traceScarfShape(ctx);
  ctx.strokeStyle = 'rgba(255, 232, 180, 0.55)';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Subtle feather shaft lines near tips
  ctx.strokeStyle = 'rgba(255, 246, 214, 0.45)';
  ctx.lineWidth = 3;
  for (const fx of [w * 0.24, w * 0.5, w * 0.76]) {
    ctx.beginPath();
    ctx.moveTo(fx, h * 0.66);
    ctx.lineTo(fx, h * 0.95);
    ctx.stroke();
  }
  ctx.restore();

  // Emissive map: soft glowing feathered tip gradient + warm perimeter edge glow + crisp sparkles
  eCtx.save();
  traceScarfShape(eCtx);
  eCtx.clip();
  const eGrad = eCtx.createLinearGradient(0, 0, 0, h);
  eGrad.addColorStop(0.0, '#140604');
  eGrad.addColorStop(0.5, '#3b190b');
  eGrad.addColorStop(0.8, '#bd7232');
  eGrad.addColorStop(1.0, '#fff0c2');
  eCtx.fillStyle = eGrad;
  eCtx.fillRect(0, 0, w, h);

  // Faint warm glow tracing the entire outer edge of the scarf!
  traceScarfShape(eCtx);
  eCtx.strokeStyle = 'rgba(255, 214, 145, 0.85)';
  eCtx.lineWidth = 14;
  eCtx.stroke();
  traceScarfShape(eCtx);
  eCtx.strokeStyle = 'rgba(255, 242, 200, 0.72)';
  eCtx.lineWidth = 5;
  eCtx.stroke();
  eCtx.restore();

  const drawStar = (target: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
    target.save();
    target.fillStyle = '#fffdf0';
    target.beginPath();
    target.moveTo(cx, cy - r);
    target.quadraticCurveTo(cx, cy, cx + r * 0.62, cy);
    target.quadraticCurveTo(cx, cy, cx, cy + r);
    target.quadraticCurveTo(cx, cy, cx - r * 0.62, cy);
    target.quadraticCurveTo(cx, cy, cx, cy - r);
    target.closePath();
    target.fill();
    target.restore();
  };

  // Main 4-point star diamonds matching the 3D sheet energy gauge dots
  const stars: Array<[number, number, number]> = [
    [w * 0.52, h * 0.18, 13],
    [w * 0.36, h * 0.34, 17],
    [w * 0.61, h * 0.48, 21],
    [w * 0.43, h * 0.62, 23],
    [w * 0.56, h * 0.75, 18],
    [w * 0.34, h * 0.71, 11],
    [w * 0.68, h * 0.31, 10],
  ];
  for (const [sx, sy, sr] of stars) {
    drawStar(ctx, sx, sy, sr);
    drawStar(eCtx, sx, sy, sr * 1.18);
  }

  // Tiny crisp sparkle pinpoints scattered near the glowing edge & center
  const sparkles: Array<[number, number, number]> = [
    [w * 0.24, h * 0.22, 3.2],
    [w * 0.74, h * 0.41, 3.4],
    [w * 0.26, h * 0.54, 3.6],
    [w * 0.72, h * 0.62, 3.2],
    [w * 0.48, h * 0.41, 3.0],
    [w * 0.38, h * 0.81, 3.5],
    [w * 0.64, h * 0.83, 3.2],
    [w * 0.21, h * 0.68, 2.8],
    [w * 0.79, h * 0.53, 2.8],
  ];
  for (const [px, py, pr] of sparkles) {
    ctx.fillStyle = '#fffdf0';
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();

    eCtx.fillStyle = '#ffffff';
    eCtx.beginPath();
    eCtx.arc(px, py, pr * 1.35, 0, Math.PI * 2);
    eCtx.fill();
  }

  const albedo = new THREE.CanvasTexture(cAlbedo);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = 4;

  const emissive = new THREE.CanvasTexture(cEmissive);
  emissive.colorSpace = THREE.SRGBColorSpace;
  emissive.anisotropy = 4;

  return { albedo, emissive };
}

/**
 * Thickened 3D pillowed Catmull-Rom Spline Verlet Starlight Scarf anchored at the courier's collar.
 * Uses a closed 4-vertex beveled cloth cross-section (top, bottom, and soft side edges) in 1 draw call
 * so the scarf reads as substantial plush woven fabric with a warm glowing edge and crisp sparkle points.
 */
export class ScarfRibbon {
  readonly mesh: THREE.Mesh;

  private curr: THREE.Vector3[] = [];
  private prev: THREE.Vector3[] = [];
  private spline: THREE.CatmullRomCurve3;
  private geometry: THREE.BufferGeometry;
  private material: THREE.MeshStandardMaterial;
  private textures: { albedo: THREE.CanvasTexture; emissive: THREE.CanvasTexture };
  private positions: Float32Array;
  private colors: Float32Array;
  private windTime = 0;
  private initialized = false;
  private heatBufferDirty = false;

  constructor() {
    for (let i = 0; i < PHYS_NODES; i++) {
      this.curr.push(new THREE.Vector3(-i * 0.06, 1.2 - i * 0.04, -i * SEG_LEN));
      this.prev.push(new THREE.Vector3(-i * 0.06, 1.2 - i * 0.04, -i * SEG_LEN));
    }
    this.spline = new THREE.CatmullRomCurve3(this.curr, false, 'centripetal', 0.5);

    // 4 vertices per sample cross-section:
    // 0: top-left, 1: top-right, 2: bottom-left, 3: bottom-right
    this.geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(RIBBON_SAMPLES * 4 * 3);
    this.colors = new Float32Array(RIBBON_SAMPLES * 4 * 3);
    this.colors.fill(1);
    const uvs = new Float32Array(RIBBON_SAMPLES * 4 * 2);
    const indices: number[] = [];

    for (let i = 0; i < RIBBON_SAMPLES; i++) {
      const v = 1 - i / (RIBBON_SAMPLES - 1);
      const uvBase = i * 8;
      // Top face UVs
      uvs[uvBase + 0] = 0;
      uvs[uvBase + 1] = v;
      uvs[uvBase + 2] = 1;
      uvs[uvBase + 3] = v;
      // Bottom face UVs
      uvs[uvBase + 4] = 0;
      uvs[uvBase + 5] = v;
      uvs[uvBase + 6] = 1;
      uvs[uvBase + 7] = v;

      if (i < RIBBON_SAMPLES - 1) {
        const cur = i * 4;
        const nxt = (i + 1) * 4;
        // Top face (cur+0, nxt+0, cur+1, nxt+1)
        indices.push(cur + 0, nxt + 0, cur + 1, cur + 1, nxt + 0, nxt + 1);
        // Bottom face (flipped winding)
        indices.push(cur + 2, cur + 3, nxt + 2, cur + 3, nxt + 3, nxt + 2);
        // Left bevel thickness wall (only along solid body before feathered tips so alpha cutout stays clean)
        if (i < RIBBON_SAMPLES - 4) {
          indices.push(cur + 0, cur + 2, nxt + 0, cur + 2, nxt + 2, nxt + 0);
          // Right bevel thickness wall
          indices.push(cur + 1, nxt + 1, cur + 3, cur + 3, nxt + 1, nxt + 3);
        }
      }
    }
    // Root cap
    indices.push(0, 1, 2, 1, 3, 2);

    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex(indices);

    this.textures = createScarfTextures();
    this.material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      map: this.textures.albedo,
      emissive: _calmEmissive,
      emissiveMap: this.textures.emissive,
      emissiveIntensity: 1.32,
      alphaTest: 0.25,
      roughness: 0.6,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = false;
  }

  reset(anchorPos: THREE.Vector3, backDir: THREE.Vector3): void {
    for (let i = 0; i < PHYS_NODES; i++) {
      const frac = i / (PHYS_NODES - 1);
      this.curr[i]
        .copy(anchorPos)
        .addScaledVector(backDir, i * SEG_LEN * 0.92)
        .addScaledVector(_up, -Math.pow(frac, 1.3) * 0.42);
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
    isAirborne = false,
    scarfEnergy = 1.0,
    airSpeed = 0,
    mechHeat = 0,
    mechOverheated = false,
    extWindX = 0,
    extWindZ = 0,
    wingDeploy = 0,
  ): void {
    if (!this.initialized) {
      this.reset(anchorPos, backDir);
    }

    const clampedDt = Math.min(dt, 0.04);
    const dtSq = clampedDt * clampedDt;
    this.windTime += clampedDt;

    // Diegetic scarf status: long & luminous at full energy; when mechHeat rises, keep scarf visible & taut so heat creep reads clearly!
    // Retract scarf smoothly into collar as scarf transforms into bio-wings (wingDeploy 0 -> 0.55)
    const wingFold = Math.max(0, Math.min(1, 1 - wingDeploy * 1.75));
    const energy = mechHeat > 0.01 ? 0.72 + 0.28 * Math.max(0, 1 - mechHeat * 0.45) : Math.max(0, Math.min(1, scarfEnergy));
    const activeSegLen = SEG_LEN * (0.48 + 0.64 * energy) * (0.1 + 0.9 * wingFold);
    const speedFactor = Math.min(1.6, airSpeed / 16);

    this.curr[0].copy(anchorPos);
    this.prev[0].copy(anchorPos);

    const idleMotionScale = Math.min(1, airSpeed / 4.2);
    const gust = 0.88 + 0.28 * Math.sin(this.windTime * 1.85);
    const ambientScale = (0.28 + 0.72 * idleMotionScale) * gust;
    const windX = Math.cos(this.windTime * 0.55) * (TUNING.scarfWindStrength * 0.58) * ambientScale + extWindX * 1.15;
    const windZ = Math.sin(this.windTime * 0.42) * (TUNING.scarfWindStrength * 0.42) * ambientScale + extWindZ * 1.15;
    const extWindMag = Math.hypot(extWindX, extWindZ);

    const damping = Math.exp(-(4.1 + speedFactor * 2.1) * clampedDt);
    const gravScale = isAirborne ? 0.18 : 0.88 - Math.min(0.46, speedFactor * 0.42);

    // Analytical clearance sphere representing the courier's torso & backpack so the scarf never clips through
    _packCenter
      .copy(anchorPos)
      .addScaledVector(backDir, -0.15)
      .addScaledVector(_up, -0.24);
    const packClearRadius = 0.265;
    const packClearRadSq = packClearRadius * packClearRadius;

    for (let i = 1; i < PHYS_NODES; i++) {
      const c = this.curr[i];
      const p = this.prev[i];

      const vx = (c.x - p.x) * damping;
      const vy = (c.y - p.y) * damping;
      const vz = (c.z - p.z) * damping;

      p.copy(c);

      const flutterFreq = 4.8 + speedFactor * 8.5 + extWindMag * 0.65;
      const flutterAmp =
        0.24 + idleMotionScale * 0.45 + (isAirborne ? 0.6 + speedFactor * 0.78 : 0) + extWindMag * 0.16;
      const flutter = Math.sin(this.windTime * flutterFreq - i * 0.78) * flutterAmp;
      const backPush = (i <= 2 ? 3.8 : 1.95) + idleMotionScale * 2.4 + speedFactor * 14.2;
      const ax = windX + backDir.x * backPush + flutter;
      const ay =
        -TUNING.scarfGravity * gravScale +
        Math.cos(this.windTime * (4.1 + speedFactor * 5.0) - i * 0.62) * (0.28 + idleMotionScale * 0.26) +
        (isAirborne ? 2.1 : 0.22);
      const az = windZ + backDir.z * backPush;

      c.x += vx + ax * dtSq;
      c.y += vy + ay * dtSq;
      c.z += vz + az * dtSq;

      if (!isAirborne && c.y < floorY + 0.32) {
        c.y = floorY + 0.32;
      }
    }

    // 5 constraint relaxation passes + backpack/shoulder push-out for clean inextensible drape
    for (let iter = 0; iter < 5; iter++) {
      this.curr[0].copy(anchorPos);
      for (let i = 1; i < PHYS_NODES; i++) {
        const a = this.curr[i - 1];
        const b = this.curr[i];
        _dir.subVectors(b, a);
        const len = _dir.length();
        if (len > 1e-5) {
          const diff = (len - activeSegLen) / len;
          if (i === 1) {
            b.addScaledVector(_dir, -diff);
          } else {
            a.addScaledVector(_dir, diff * 0.32);
            b.addScaledVector(_dir, -diff * 0.68);
          }
        }
        // Keep upper scarf segments outside the courier's torso/backpack silhouette
        if (i <= 5) {
          _dir.subVectors(b, _packCenter);
          const dSq = _dir.lengthSq();
          if (dSq < packClearRadSq && dSq > 1e-6) {
            const d = Math.sqrt(dSq);
            b.addScaledVector(_dir, (packClearRadius - d) / d);
          }
        }
      }
    }

    // Upsample thickened 3D cloth ribbon along Catmull-Rom spline (tapers to 0 as wings unfold)
    const widthBoost = (isAirborne ? 1.16 : 1.0) * (0.78 + 0.26 * energy) * wingFold;
    const posArr = this.positions;

    for (let i = 0; i < RIBBON_SAMPLES; i++) {
      const t = i / (RIBBON_SAMPLES - 1);
      this.spline.getPoint(t, _pSample);

      if (i < RIBBON_SAMPLES - 1) {
        this.spline.getPoint((i + 1) / (RIBBON_SAMPLES - 1), _pNext);
        _dir.subVectors(_pNext, _pSample);
      } else {
        this.spline.getPoint((i - 1) / (RIBBON_SAMPLES - 1), _pNext);
        _dir.subVectors(_pSample, _pNext);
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

      _norm.crossVectors(_side, _dir);
      if (_norm.lengthSq() < 1e-6) {
        _norm.set(0, 1, 0);
      } else {
        _norm.normalize();
      }

      const profile = WIDTH_ROOT + (WIDTH_TIP - WIDTH_ROOT) * t + Math.sin(t * Math.PI) * 0.048;
      const halfW = profile * widthBoost * 0.5;
      const halfThick = (THICKNESS_ROOT + (THICKNESS_TIP - THICKNESS_ROOT) * t) * 0.5;

      const idx = i * 12;
      posArr[idx + 0] = _pSample.x - _side.x * halfW + _norm.x * halfThick;
      posArr[idx + 1] = _pSample.y - _side.y * halfW + _norm.y * halfThick;
      posArr[idx + 2] = _pSample.z - _side.z * halfW + _norm.z * halfThick;
      posArr[idx + 3] = _pSample.x + _side.x * halfW + _norm.x * halfThick;
      posArr[idx + 4] = _pSample.y + _side.y * halfW + _norm.y * halfThick;
      posArr[idx + 5] = _pSample.z + _side.z * halfW + _norm.z * halfThick;
      posArr[idx + 6] = _pSample.x - _side.x * halfW - _norm.x * halfThick;
      posArr[idx + 7] = _pSample.y - _side.y * halfW - _norm.y * halfThick;
      posArr[idx + 8] = _pSample.z - _side.z * halfW - _norm.z * halfThick;
      posArr[idx + 9] = _pSample.x + _side.x * halfW - _norm.x * halfThick;
      posArr[idx + 10] = _pSample.y + _side.y * halfW - _norm.y * halfThick;
      posArr[idx + 11] = _pSample.z + _side.z * halfW - _norm.z * halfThick;
    }

    const attr = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    this.geometry.computeVertexNormals();

    // Progressive warm heat creep along the scarf (skip GPU color upload when cool for mobile perf!)
    const heatClamped = Math.max(0, Math.min(1, mechHeat));
    const overheatPulse = mechOverheated ? 0.5 + 0.5 * Math.sin(this.windTime * 16) : 0;
    const heatActive = heatClamped > 0.008 || mechOverheated;
    if (heatActive || this.heatBufferDirty) {
      const colArr = this.colors;
      if (heatActive) {
        for (let i = 0; i < RIBBON_SAMPLES; i++) {
          const t = i / (RIBBON_SAMPLES - 1);
          const creep =
            heatClamped > 0.01
              ? Math.max(0, Math.min(1, (heatClamped * 1.15 - t) / 0.22))
              : 0;
          const hotFactor = mechOverheated ? Math.max(creep, 0.78 + 0.22 * overheatPulse) : creep;
          const r = 1.0 + hotFactor * 0.48;
          const g = 1.0 - hotFactor * 0.46;
          const b = 1.0 - hotFactor * 0.76;
          const base = i * 12;
          for (let v = 0; v < 4; v++) {
            colArr[base + v * 3 + 0] = r;
            colArr[base + v * 3 + 1] = g;
            colArr[base + v * 3 + 2] = b;
          }
        }
        this.heatBufferDirty = true;
      } else {
        colArr.fill(1);
        this.heatBufferDirty = false;
      }
      const colorAttr = this.geometry.getAttribute('color') as THREE.BufferAttribute;
      colorAttr.needsUpdate = true;
    }

    if (mechOverheated) {
      this.material.emissive.copy(_heatEmissive);
      this.material.emissiveIntensity = 1.85 + overheatPulse * 1.15;
    } else if (instabilityFlash > 0.01) {
      const pulse = 0.5 + 0.5 * Math.sin(this.windTime * 22);
      this.material.emissive.copy(_alertEmissive);
      this.material.emissiveIntensity = 1.25 + instabilityFlash * (1.1 + 0.55 * pulse);
    } else if (heatClamped > 0.04) {
      this.material.emissive.copy(_calmEmissive).lerp(_heatEmissive, heatClamped);
      this.material.emissiveIntensity = 1.05 + heatClamped * 1.45;
    } else {
      const shimmer = 0.06 * Math.sin(this.windTime * 2.8);
      this.material.emissive.copy(_calmEmissive);
      const baseEnergyGlow = 0.34 + 1.06 * energy + (isAirborne ? 0.24 * energy : 0);
      this.material.emissiveIntensity = baseEnergyGlow + shimmer;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.textures.albedo.dispose();
    this.textures.emissive.dispose();
  }
}
