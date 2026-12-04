import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TUNING, VISUAL_PALETTE } from '../config/tuning';
import { runtimeState, useGameStore } from '../game/store';
import { applyVerticalGradient } from './geometryHelpers';

export const HORIZON_COLOR = VISUAL_PALETTE.horizonFog;

const _sunDir = new THREE.Vector3();
const _sunRight = new THREE.Vector3();
const _sunUp = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _rimDir = new THREE.Vector3();
const _cloudDummy = new THREE.Object3D();

const SKY_VERT = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uTopColor;
uniform vec3 uMidColor;
uniform vec3 uHorizonColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSunDiscColor;
varying vec3 vWorldDir;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec3 dir = normalize(vWorldDir);
  float h = clamp(dir.y, 0.0, 1.0);

  // Smooth late-afternoon gradient: warm golden horizon blending cleanly into luminous pale sky blue
  vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.16, h));
  col = mix(col, uTopColor, smoothstep(0.09, 0.56, h));

  // Warm sunset atmospheric scatter concentrated near the sun azimuth
  vec3 sunDir = normalize(uSunDir);
  float sunAmt = max(dot(dir, sunDir), 0.0);
  float wideGlow = pow(sunAmt, 4.0) * (1.0 - smoothstep(0.0, 0.6, h)) * 0.22;
  float halo = pow(sunAmt, 16.0) * 0.30;
  float disc = smoothstep(0.9962, 0.9988, sunAmt);

  col += uSunColor * (wideGlow + halo);
  col = mix(col, uSunDiscColor, disc * 0.94);

  // Triangular-PDF screen-space dither to eliminate 8-bit sky gradient banding
  float n1 = hash12(gl_FragCoord.xy);
  float n2 = hash12(gl_FragCoord.xy + vec2(17.13, 31.7));
  float dither = (n1 + n2 - 1.0) * (1.35 / 255.0);
  col += vec3(dither);

  gl_FragColor = vec4(col, 1.0);
}
`;

interface CloudSpec {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rotY: number;
  speed: number;
}

const CLOUD_SPECS: CloudSpec[] = [
  { x: -46, y: 24, z: -76, sx: 16, sy: 4.8, sz: 8.8, rotY: 0.3, speed: 0.32 },
  { x: 22, y: 26, z: -82, sx: 18, sy: 5.2, sz: 9.5, rotY: -0.25, speed: 0.26 },
  { x: 72, y: 23, z: -28, sx: 14, sy: 4.4, sz: 8.2, rotY: 0.75, speed: 0.29 },
  { x: -78, y: 24, z: 14, sx: 16, sy: 4.6, sz: 8.8, rotY: -0.5, speed: 0.24 },
  { x: 58, y: 27, z: 60, sx: 15, sy: 4.8, sz: 8.2, rotY: 1.1, speed: 0.28 },
  { x: -16, y: 28, z: 76, sx: 18, sy: 5.4, sz: 9.8, rotY: 0.15, speed: 0.22 },
  { x: -66, y: 25, z: 62, sx: 14, sy: 4.4, sz: 7.6, rotY: -0.9, speed: 0.31 },
  { x: 78, y: 25, z: 28, sx: 13, sy: 4.2, sz: 7.8, rotY: 0.45, speed: 0.25 },
  { x: -6, y: 34, z: -52, sx: 12, sy: 3.9, sz: 7.2, rotY: -0.1, speed: 0.21 },
];

/** Builds a soft, sculpted multi-puff cloud geometry with sunlit warm top and peach-shaded bottom. */
function buildCloudGeometry(): THREE.BufferGeometry {
  const puffs: Array<[number, number, number, number, number, number]> = [
    [0.0, 0.12, 0.0, 0.62, 0.44, 0.56],
    [-0.46, -0.02, 0.06, 0.48, 0.34, 0.44],
    [0.48, -0.04, -0.04, 0.46, 0.32, 0.42],
    [-0.18, 0.24, -0.1, 0.42, 0.36, 0.4],
    [0.24, 0.18, 0.14, 0.4, 0.32, 0.38],
  ];
  const parts: THREE.BufferGeometry[] = [];
  for (const [px, py, pz, sx, sy, sz] of puffs) {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i);
      // Softly flatten cloud undersides like stylized afternoon cumulus
      if (y < -0.15) {
        y = -0.15 + (y + 0.15) * 0.35;
      }
      pos.setXYZ(i, pos.getX(i) * sx + px, y * sy + py, pos.getZ(i) * sz + pz);
    }
    g.computeVertexNormals();
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return applyVerticalGradient(merged, VISUAL_PALETTE.cloudBottom, VISUAL_PALETTE.cloudTop, 0.7);
}

/**
 * Builds a 360° atmospheric layered mountain range silhouette ring hugging the sky dome horizon.
 * Bottom fades cleanly into horizonFog so every zone enjoys a scenic Journey/A Short Hike vista.
 */
function buildMountainRingGeometry(
  radius: number,
  baseY: number,
  minH: number,
  maxH: number,
  seed: number,
  bottomHex: string,
  topHex: string,
): THREE.BufferGeometry {
  const segs = 96;
  const positions: number[] = [];
  const colors: number[] = [];
  const botCol = new THREE.Color(bottomHex);
  const topCol = new THREE.Color(topHex);
  const peakCol = new THREE.Color(topHex).lerp(new THREE.Color('#f7d9b6'), 0.28);
  const cMix = new THREE.Color();

  const ridgeHeight = (ang: number) => {
    const w1 = Math.sin(ang * 3 + seed) * 0.45 + 0.5;
    const w2 = Math.sin(ang * 7 - seed * 1.7) * 0.28 + 0.5;
    const w3 = Math.cos(ang * 13 + seed * 2.4) * 0.16 + 0.5;
    const sharp = Math.pow(Math.max(0, Math.sin(ang * 5 + seed * 0.8) * 0.5 + 0.5), 1.6);
    const n = Math.max(0, Math.min(1, w1 * 0.42 + w2 * 0.3 + w3 * 0.12 + sharp * 0.24));
    return minH + n * (maxH - minH);
  };

  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const x0 = Math.cos(a0) * radius;
    const z0 = Math.sin(a0) * radius;
    const x1 = Math.cos(a1) * radius;
    const z1 = Math.sin(a1) * radius;
    const h0 = ridgeHeight(a0);
    const h1 = ridgeHeight(a1);
    const t0 = Math.min(1, (h0 - minH) / Math.max(0.01, maxH - minH));
    const t1 = Math.min(1, (h1 - minH) / Math.max(0.01, maxH - minH));

    // Inner-facing quad (2 triangles)
    positions.push(
      x0, baseY, z0,
      x1, baseY, z1,
      x1, baseY + h1, z1,
      x0, baseY, z0,
      x1, baseY + h1, z1,
      x0, baseY + h0, z0,
    );

    cMix.copy(topCol).lerp(peakCol, t0 * 0.7);
    const r0 = cMix.r, g0 = cMix.g, b0 = cMix.b;
    cMix.copy(topCol).lerp(peakCol, t1 * 0.7);
    const r1 = cMix.r, g1 = cMix.g, b1 = cMix.b;

    colors.push(
      botCol.r, botCol.g, botCol.b,
      botCol.r, botCol.g, botCol.b,
      r1, g1, b1,
      botCol.r, botCol.g, botCol.b,
      r1, g1, b1,
      r0, g0, b0,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a low distant coastal town, pagoda/lighthouse spire & terraced foothills band
 * just inside the mid mountain ridge so the horizon feels inhabited and layered.
 */
function buildDistantSkylineBandGeometry(radius: number, baseY: number): THREE.BufferGeometry {
  const segs = 128;
  const positions: number[] = [];
  const colors: number[] = [];
  const botCol = new THREE.Color(VISUAL_PALETTE.horizonFog);
  const topCol = new THREE.Color('#c99d8b');
  const spireCol = new THREE.Color('#d8aa92');

  const profileH = (idx: number) => {
    const ang = (idx / segs) * Math.PI * 2;
    const hill = 4.2 + Math.sin(ang * 4 + 1.1) * 2.2 + Math.cos(ang * 9 - 0.6) * 1.1;
    // Occasional gentle distant town roofline cluster or coastal lighthouse/pagoda spire
    const cluster = Math.sin(ang * 6 + 0.4) > 0.55 ? ((idx * 37) % 5) * 0.55 + 1.2 : 0;
    const isSpire = idx === 18 || idx === 62 || idx === 104;
    return hill + cluster + (isSpire ? 4.8 : 0);
  };

  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const x0 = Math.cos(a0) * radius;
    const z0 = Math.sin(a0) * radius;
    const x1 = Math.cos(a1) * radius;
    const z1 = Math.sin(a1) * radius;
    const h0 = profileH(i);
    const h1 = profileH((i + 1) % segs);
    const c0 = h0 > 9.5 ? spireCol : topCol;
    const c1 = h1 > 9.5 ? spireCol : topCol;

    positions.push(
      x0, baseY, z0,
      x1, baseY, z1,
      x1, baseY + h1, z1,
      x0, baseY, z0,
      x1, baseY + h1, z1,
      x0, baseY + h0, z0,
    );
    colors.push(
      botCol.r, botCol.g, botCol.b,
      botCol.r, botCol.g, botCol.b,
      c1.r, c1.g, c1.b,
      botCol.r, botCol.g, botCol.b,
      c1.r, c1.g, c1.b,
      c0.r, c0.g, c0.b,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Graceful V-winged stylized soaring bird silhouette (2 triangles, 1 draw call for entire flock). */
function buildBirdSilhouetteGeo(): THREE.BufferGeometry {
  const verts = new Float32Array([
    // Left wing
    0.0, 0.0, 0.24,
    -0.95, 0.14, -0.22,
    0.0, -0.02, -0.18,
    // Right wing
    0.0, 0.0, 0.24,
    0.0, -0.02, -0.18,
    0.95, 0.14, -0.22,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

const SKY_BIRD_COUNT = 14;
const SKY_BIRD_SEEDS = Array.from({ length: SKY_BIRD_COUNT }, (_, i) => ({
  orbitRadius: 34 + (i % 5) * 14 + ((i * 7) % 9),
  altitude: 19 + (i % 4) * 5.2,
  speed: (0.09 + (i % 3) * 0.025) * (i % 2 === 0 ? 1 : -1),
  phase: (i / SKY_BIRD_COUNT) * Math.PI * 2,
  scale: 0.72 + (i % 3) * 0.18,
}));

function computeSunDir(azimuth: number, elevation: number, out: THREE.Vector3): THREE.Vector3 {
  const cosEl = Math.cos(elevation);
  return out
    .set(Math.sin(azimuth) * cosEl, Math.sin(elevation), Math.cos(azimuth) * cosEl)
    .normalize();
}

interface SkyAndLightsProps {
  isSoftwareGl: boolean;
}

const _skyTopCity = new THREE.Color(VISUAL_PALETTE.skyZenith);
const _skyMidCity = new THREE.Color(VISUAL_PALETTE.skyMid);
const _skyHorizCity = new THREE.Color(VISUAL_PALETTE.horizonFog);

// Higher, brighter sunlit altitude palette in the same warm late-afternoon family for "Bãi thử bay"
const _skyTopFlight = new THREE.Color('#64a7db');
const _skyMidFlight = new THREE.Color('#eddcc8');
const _skyHorizFlight = new THREE.Color('#f4e2c8');

export function SkyAndLights({ isSoftwareGl }: SkyAndLightsProps) {
  const { gl, scene } = useThree();
  const effectiveQuality = useGameStore((s) => s.effectiveQuality);
  const activeZone = useGameStore((s) => s.activeZone);

  const sunRef = useRef<THREE.DirectionalLight>(null);
  const rimRef = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const skyDomeRef = useRef<THREE.Mesh>(null);
  const vistaGroupRef = useRef<THREE.Group>(null);
  const cloudsRef = useRef<THREE.InstancedMesh>(null);
  const birdsRef = useRef<THREE.InstancedMesh>(null);
  const cloudDriftRef = useRef(0);

  const sunTarget = useMemo(() => new THREE.Object3D(), []);
  const rimTarget = useMemo(() => new THREE.Object3D(), []);

  const shadowMapSize = effectiveQuality === 'high' ? 1024 : 512;
  const castSunShadow = !isSoftwareGl && effectiveQuality !== 'low';
  const visibleCloudCount =
    effectiveQuality === 'low' ? 0 : effectiveQuality === 'medium' ? 5 : CLOUD_SPECS.length;

  const skyMaterial = useMemo(() => {
    const initialSun = computeSunDir(TUNING.sunAzimuth, TUNING.sunElevation, new THREE.Vector3());
    return new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(VISUAL_PALETTE.skyZenith) },
        uMidColor: { value: new THREE.Color(VISUAL_PALETTE.skyMid) },
        uHorizonColor: { value: new THREE.Color(VISUAL_PALETTE.horizonFog) },
        uSunDir: { value: initialSun },
        uSunColor: { value: new THREE.Color(VISUAL_PALETTE.sunHalo) },
        uSunDiscColor: { value: new THREE.Color(VISUAL_PALETTE.sunDisc) },
      },
    });
  }, []);

  const cloudGeo = useMemo(() => buildCloudGeometry(), []);
  const cloudMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        vertexColors: true,
        fog: true,
      }),
    [],
  );

  // 3-layer 360° panoramic horizon mountain & coastal skyline bands + soaring birds
  const { farRidgeGeo, midRidgeGeo, skylineBandGeo, vistaMat, birdGeo, birdMat } = useMemo(() => {
    const farRidge = buildMountainRingGeometry(
      132,
      -9.5,
      14.5,
      36.0,
      1.3,
      VISUAL_PALETTE.horizonFog,
      '#b69dab',
    );
    const midRidge = buildMountainRingGeometry(
      125,
      -8.5,
      8.5,
      23.0,
      4.2,
      VISUAL_PALETTE.horizonFog,
      '#c39b96',
    );
    const skylineBand = buildDistantSkylineBandGeometry(118, -7.8);
    const vMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      vertexColors: true,
      fog: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const bGeo = buildBirdSilhouetteGeo();
    const bMat = new THREE.MeshBasicMaterial({
      color: '#5a4946',
      side: THREE.DoubleSide,
      fog: true,
    });
    return {
      farRidgeGeo: farRidge,
      midRidgeGeo: midRidge,
      skylineBandGeo: skylineBand,
      vistaMat: vMat,
      birdGeo: bGeo,
      birdMat: bMat,
    };
  }, []);

  // Set up PMREM RoomEnvironment and horizon-matched fog once
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = TUNING.envIntensity;
    scene.background = new THREE.Color(HORIZON_COLOR);
    scene.fog = new THREE.Fog(HORIZON_COLOR, TUNING.fogNear, TUNING.fogFar);
    scene.add(sunTarget);
    scene.add(rimTarget);

    pmrem.dispose();

    return () => {
      scene.remove(sunTarget);
      scene.remove(rimTarget);
      scene.environment = null;
      envTex.dispose();
      skyMaterial.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      farRidgeGeo.dispose();
      midRidgeGeo.dispose();
      skylineBandGeo.dispose();
      vistaMat.dispose();
      birdGeo.dispose();
      birdMat.dispose();
    };
  }, [
    gl,
    scene,
    sunTarget,
    rimTarget,
    skyMaterial,
    cloudGeo,
    cloudMat,
    farRidgeGeo,
    midRidgeGeo,
    skylineBandGeo,
    vistaMat,
    birdGeo,
    birdMat,
  ]);

  // Update shadow map enabled state & resolution cleanly when quality tier changes
  useEffect(() => {
    gl.shadowMap.enabled = castSunShadow;
    gl.shadowMap.needsUpdate = true;
    const sun = sunRef.current;
    if (!sun) return;
    sun.castShadow = castSunShadow;
    sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    if (sun.shadow.map) {
      sun.shadow.map.dispose();
      sun.shadow.map = null;
    }
    sun.shadow.needsUpdate = true;
  }, [gl, castSunShadow, shadowMapSize]);

  // Update sky dome scale & horizon fog cleanly on zone switch
  useEffect(() => {
    const isFlight = activeZone === 'flight_test';
    const horiz = isFlight ? _skyHorizFlight : _skyHorizCity;
    skyMaterial.uniforms.uTopColor.value.copy(isFlight ? _skyTopFlight : _skyTopCity);
    skyMaterial.uniforms.uMidColor.value.copy(isFlight ? _skyMidFlight : _skyMidCity);
    skyMaterial.uniforms.uHorizonColor.value.copy(horiz);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(horiz);
    }
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(horiz);
    }
    if (skyDomeRef.current) {
      skyDomeRef.current.scale.setScalar(isFlight ? 2.4 : 1.0);
    }
    if (vistaGroupRef.current) {
      vistaGroupRef.current.scale.setScalar(isFlight ? 2.3 : 1.0);
    }
  }, [activeZone, scene, skyMaterial]);

  // Keep directional sun shadow texel-snapped, rim light tracking character, and clouds drifting gently
  useFrame((_state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const isFlight = useGameStore.getState().activeZone === 'flight_test';
    const elevation = isFlight ? Math.min(1.05, TUNING.sunElevation + 0.16) : TUNING.sunElevation;
    computeSunDir(TUNING.sunAzimuth, elevation, _sunDir);

    // Sync live ?debug tuning sliders to sky, lights, fog, and exposure
    skyMaterial.uniforms.uSunDir.value.copy(_sunDir);
    gl.toneMappingExposure = TUNING.toneMappingExposure * (isFlight ? 1.06 : 1.0);
    scene.environmentIntensity = TUNING.envIntensity * (isFlight ? 1.15 : 1.0);
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.near = isFlight ? 84 : TUNING.fogNear;
      scene.fog.far = isFlight ? 305 : TUNING.fogFar;
    }

    if (hemiRef.current) {
      hemiRef.current.intensity = TUNING.hemiIntensity * (isFlight ? 1.18 : 1.0);
    }

    const sun = sunRef.current;
    if (sun) {
      sun.intensity = TUNING.sunIntensity * (isFlight ? 1.12 : 1.0);
      const halfExt = isFlight ? TUNING.shadowHalfExtent * 1.45 : TUNING.shadowHalfExtent;
      const texelSize = (halfExt * 2) / shadowMapSize;

      // Light-space texel snapping: project player onto sun's orthonormal right/up basis so shadows NEVER crawl diagonally
      _sunRight.crossVectors(_worldUp, _sunDir);
      if (_sunRight.lengthSq() < 1e-6) {
        _sunRight.set(1, 0, 0);
      } else {
        _sunRight.normalize();
      }
      _sunUp.crossVectors(_sunDir, _sunRight).normalize();

      const px = runtimeState.playerX;
      const py = isFlight ? runtimeState.playerY : 0;
      const pz = runtimeState.playerZ;
      const projR = Math.round((px * _sunRight.x + py * _sunRight.y + pz * _sunRight.z) / texelSize) * texelSize;
      const projU = Math.round((px * _sunUp.x + py * _sunUp.y + pz * _sunUp.z) / texelSize) * texelSize;
      const projD = px * _sunDir.x + py * _sunDir.y + pz * _sunDir.z;

      const snappedX = _sunRight.x * projR + _sunUp.x * projU + _sunDir.x * projD;
      const snappedY = _sunRight.y * projR + _sunUp.y * projU + _sunDir.y * projD;
      const snappedZ = _sunRight.z * projR + _sunUp.z * projU + _sunDir.z * projD;

      sunTarget.position.set(snappedX, snappedY, snappedZ);
      sunTarget.updateMatrixWorld();

      sun.position.set(
        snappedX + _sunDir.x * 52,
        snappedY + _sunDir.y * 52,
        snappedZ + _sunDir.z * 52,
      );
      sun.target = sunTarget;
    }

    // Subtle non-shadow-casting rim light opposite the sun separating the courier from background
    const rim = rimRef.current;
    if (rim) {
      rim.intensity = TUNING.rimIntensity * (isFlight ? 1.15 : 1.0);
      _rimDir.set(-_sunDir.x * 0.9, 0.36, -_sunDir.z * 0.9).normalize();
      rimTarget.position.set(runtimeState.playerX, runtimeState.playerY + 1.0, runtimeState.playerZ);
      rimTarget.updateMatrixWorld();
      rim.position.set(
        runtimeState.playerX + _rimDir.x * 16,
        runtimeState.playerY + 1.0 + _rimDir.y * 16,
        runtimeState.playerZ + _rimDir.z * 16,
      );
      rim.target = rimTarget;
    }

    if (skyDomeRef.current) {
      skyDomeRef.current.position.set(
        runtimeState.playerX,
        isFlight ? runtimeState.playerY * 0.5 : 0,
        runtimeState.playerZ,
      );
    }
    if (vistaGroupRef.current) {
      vistaGroupRef.current.position.set(
        runtimeState.playerX,
        isFlight ? Math.max(-18, runtimeState.playerY * 0.35 - 12) : runtimeState.playerY * 0.14,
        runtimeState.playerZ,
      );
    }

    cloudDriftRef.current += dt;
    const tSky = cloudDriftRef.current;

    // Slow stylized afternoon cloud drift (1 single draw call)
    const clouds = cloudsRef.current;
    if (clouds && visibleCloudCount > 0) {
      const altitudeBoost = isFlight ? 42 : 0;
      for (let i = 0; i < visibleCloudCount; i++) {
        const c = CLOUD_SPECS[i];
        const wrappedX = ((c.x + tSky * c.speed + 100) % 200) - 100;
        _cloudDummy.position.set(
          wrappedX + runtimeState.playerX * 0.25,
          c.y + altitudeBoost,
          c.z + runtimeState.playerZ * 0.25,
        );
        _cloudDummy.rotation.set(0, c.rotY, 0);
        _cloudDummy.scale.set(c.sx, c.sy, c.sz);
        _cloudDummy.updateMatrix();
        clouds.setMatrixAt(i, _cloudDummy.matrix);
      }
      clouds.instanceMatrix.needsUpdate = true;
    }

    // Gliding high-altitude golden-hour birds circling peacefully overhead (1 draw call)
    const birds = birdsRef.current;
    if (birds && effectiveQuality !== 'low') {
      const altBase = isFlight ? runtimeState.playerY + 14 : Math.max(0, runtimeState.playerY * 0.55);
      for (let i = 0; i < SKY_BIRD_COUNT; i++) {
        const b = SKY_BIRD_SEEDS[i];
        const ang = b.phase + tSky * b.speed;
        const bx = runtimeState.playerX * 0.65 + Math.cos(ang) * b.orbitRadius;
        const bz = runtimeState.playerZ * 0.65 + Math.sin(ang) * b.orbitRadius;
        const by = altBase + b.altitude + Math.sin(tSky * 1.4 + i) * 1.3;
        const heading = b.speed > 0 ? -ang : -ang + Math.PI;
        const flap = 0.65 + Math.sin(tSky * 6.2 + i * 1.9) * 0.45;
        _cloudDummy.position.set(bx, by, bz);
        _cloudDummy.rotation.set(0, heading, b.speed > 0 ? 0.16 : -0.16);
        _cloudDummy.scale.set(b.scale, b.scale * flap, b.scale);
        _cloudDummy.updateMatrix();
        birds.setMatrixAt(i, _cloudDummy.matrix);
      }
      birds.instanceMatrix.needsUpdate = true;
    }
  });

  const initSunPos: [number, number, number] = [
    Math.sin(TUNING.sunAzimuth) * Math.cos(TUNING.sunElevation) * 46,
    Math.sin(TUNING.sunElevation) * 46,
    Math.cos(TUNING.sunAzimuth) * Math.cos(TUNING.sunElevation) * 46,
  ];

  return (
    <>
      {/* Banding-free late-afternoon gradient sky dome with soft sun disc & halo */}
      <mesh ref={skyDomeRef} material={skyMaterial} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[138, 28, 18]} />
      </mesh>

      {/* 3-layer 360° atmospheric mountain range & distant coastal skyline silhouette */}
      <group ref={vistaGroupRef}>
        <mesh geometry={farRidgeGeo} material={vistaMat} renderOrder={-9} frustumCulled={false} />
        <mesh geometry={midRidgeGeo} material={vistaMat} renderOrder={-8} frustumCulled={false} />
        <mesh geometry={skylineBandGeo} material={vistaMat} renderOrder={-7} frustumCulled={false} />
      </group>

      {/* Large soft stylized afternoon clouds (1 InstancedMesh draw call) */}
      {visibleCloudCount > 0 && (
        <instancedMesh
          ref={cloudsRef}
          args={[cloudGeo, cloudMat, visibleCloudCount]}
          frustumCulled={false}
          renderOrder={-5}
        />
      )}

      {/* High-altitude gliding sky birds (1 InstancedMesh draw call) */}
      {effectiveQuality !== 'low' && (
        <instancedMesh
          ref={birdsRef}
          args={[birdGeo, birdMat, SKY_BIRD_COUNT]}
          frustumCulled={false}
          renderOrder={-4}
        />
      )}

      {/* Cool sky fill + warm terracotta ground bounce */}
      <hemisphereLight
        ref={hemiRef}
        args={[VISUAL_PALETTE.hemiSkyColor, VISUAL_PALETTE.hemiGroundColor, TUNING.hemiIntensity]}
      />

      {/* Single shadow-casting warm low late-afternoon sun */}
      <directionalLight
        ref={sunRef}
        color={VISUAL_PALETTE.sunColor}
        intensity={TUNING.sunIntensity}
        position={initSunPos}
        castShadow={castSunShadow}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-near={4}
        shadow-camera-far={100}
        shadow-camera-left={-TUNING.shadowHalfExtent}
        shadow-camera-right={TUNING.shadowHalfExtent}
        shadow-camera-top={TUNING.shadowHalfExtent}
        shadow-camera-bottom={-TUNING.shadowHalfExtent}
        shadow-bias={TUNING.shadowBias}
        shadow-normalBias={TUNING.shadowNormalBias}
      />

      {/* Subtle rim backlight separating the courier cleanly from buildings and street */}
      <directionalLight
        ref={rimRef}
        color={VISUAL_PALETTE.rimColor}
        intensity={TUNING.rimIntensity}
        position={[-initSunPos[0] * 0.4, 8, -initSunPos[2] * 0.4]}
        castShadow={false}
      />
    </>
  );
}
