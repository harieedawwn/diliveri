import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TUNING, VISUAL_PALETTE } from '../config/tuning';
import { RIVER_LEVEL_Y } from './districtData';
import { applyVerticalGradient } from './geometryHelpers';

/**
 * Always-mounted, ultra-lightweight (3 draw calls) continuous world backdrop:
 * 1. Continuous shimmering Sông Chiều river spanning z = -210..+240 so water flows seamlessly
 *    past Quận Ven Sông, right beneath the Elevated Highway viaduct piers, and beside Khu công nghiệp.
 * 2. Vast warm lower-valley ground floor (y = -5.65) eliminating any floating map edges when viewed
 *    from Elevated Rooftops (+17.5m), Đèo Đông (+9.8m), or Mountain Peaks (+44m).
 * 3. Encircling distant sunset hills & mountain silhouettes fading organically into the afternoon horizon fog.
 */
export function WorldBackdrop() {
  const riverMatRef = useRef<THREE.ShaderMaterial>(null);

  const riverShader = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWaterDeep: { value: new THREE.Color('#6a95a2') },
        uWaterShallow: { value: new THREE.Color('#95b9c0') },
        uSunHighlight: { value: new THREE.Color('#ffe2b2') },
        uFogColor: { value: new THREE.Color(VISUAL_PALETTE.horizonFog) },
        uFogNear: { value: TUNING.fogNear },
        uFogFar: { value: TUNING.fogFar },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uWaterDeep;
        uniform vec3 uWaterShallow;
        uniform vec3 uSunHighlight;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          float wave1 = sin(vWorldPos.z * 0.36 + uTime * 1.12 + sin(vWorldPos.x * 0.2));
          float wave2 = sin(vWorldPos.x * 0.52 - vWorldPos.z * 0.22 + uTime * 0.8);
          float wave3 = cos(vWorldPos.x * 0.17 + vWorldPos.z * 0.28 - uTime * 0.55);
          float ripple = (wave1 + wave2 + wave3 * 0.5) / 2.5;
          // Gentle shallow band near both West riverside embankment (x~186) & East industrial quay (x~207)
          float distWestBank = smoothstep(0.0, 14.0, abs(vWorldPos.x - 186.0));
          float distEastBank = smoothstep(0.0, 12.0, abs(vWorldPos.x - 207.0));
          float shore = clamp(distWestBank * distEastBank, 0.0, 1.0);
          vec3 col = mix(uWaterShallow, uWaterDeep, 0.35 + 0.65 * shore);
          float glint = smoothstep(0.46, 0.92, ripple) * (0.34 + 0.2 * shore);
          col = mix(col, uSunHighlight, glint);

          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = smoothstep(uFogNear, uFogFar, dist);
          col = mix(col, uFogColor, fogFactor);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, []);

  // Encircling horizon hill & mountain range silhouettes far outside every playable zone (1 draw call!)
  const horizonRingGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const ridges: Array<[number, number, number, number, number]> = [
      // Far North mountain range behind MountainWindZone & Elevated Rooftops
      [-118, -195, 74, 48, 1.25],
      [-32, -218, 86, 62, 1.3],
      [62, -206, 78, 52, 1.25],
      [158, -195, 72, 40, 1.2],
      [256, -172, 68, 34, 1.2],
      // Far East hills beyond Khu công nghiệp & Hầm tối
      [352, -78, 66, 32, 1.25],
      [365, 18, 72, 36, 1.3],
      [358, 118, 70, 38, 1.25],
      [338, 205, 68, 34, 1.2],
      // Far South hills beyond Đèo Đông & Highway
      [232, 224, 78, 38, 1.3],
      [126, 212, 74, 34, 1.25],
      [22, 188, 68, 28, 1.2],
      [-76, 168, 64, 26, 1.2],
      // Far West rolling hills beyond Khu phố cũ
      [-155, 86, 66, 30, 1.25],
      [-162, -16, 70, 34, 1.25],
      [-152, -112, 68, 38, 1.25],
    ];

    for (let i = 0; i < ridges.length; i++) {
      const [hx, hz, r, h, stretchX] = ridges[i];
      const g = new THREE.SphereGeometry(r, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
      // Subtle organic silhouette irregularity
      const pos = g.getAttribute('position');
      for (let v = 0; v < pos.count; v++) {
        const vx = pos.getX(v);
        const vy = pos.getY(v);
        const vz = pos.getZ(v);
        const ang = Math.atan2(vz, vx);
        const peakMod = 1 + 0.1 * Math.sin(ang * 3 + i * 1.9) + 0.06 * Math.cos(ang * 5 - i);
        pos.setXYZ(v, vx * stretchX, vy * (h / r) * peakMod, vz);
      }
      g.translate(hx, -6.2, hz);
      g.computeVertexNormals();
      parts.push(applyVerticalGradient(g, '#b89f8d', '#f1e1ce', 0.78));
    }

    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    return merged;
  }, []);

  const hillMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#d4beb0',
        roughness: 0.96,
        metalness: 0,
        vertexColors: true,
      }),
    [],
  );

  const valleyFloorMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#c7b59c',
        roughness: 0.96,
        metalness: 0,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      riverShader.dispose();
      horizonRingGeo?.dispose();
      hillMat.dispose();
      valleyFloorMat.dispose();
    };
  }, [riverShader, horizonRingGeo, hillMat, valleyFloorMat]);

  useFrame((state) => {
    const mat = riverMatRef.current;
    if (!mat) return;
    mat.uniforms.uTime.value = state.clock.elapsedTime;
    if (state.scene.fog instanceof THREE.Fog) {
      mat.uniforms.uFogNear.value = state.scene.fog.near;
      mat.uniforms.uFogFar.value = state.scene.fog.far;
      mat.uniforms.uFogColor.value.copy(state.scene.fog.color);
    }
  });

  return (
    <group name="WorldBackdrop">
      {/* Continuous lower valley floor far beneath every zone so high altitudes never reveal an abrupt map edge */}
      <mesh
        position={[110, -5.65, 10]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={valleyFloorMat}
        receiveShadow={false}
      >
        <planeGeometry args={[780, 760]} />
      </mesh>

      {/* Continuous shimmering Sông Chiều water channel flowing past Riverside, under Highway Viaduct & beside Industrial Quay */}
      <mesh
        position={[248, RIVER_LEVEL_Y, 15]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={riverShader}
      >
        <planeGeometry args={[128, 440, 1, 1]} />
        <primitive object={riverShader} ref={riverMatRef} attach="material" />
      </mesh>

      {/* Encircling distant golden-hour mountain & hill horizon silhouettes */}
      {horizonRingGeo && <mesh geometry={horizonRingGeo} material={hillMat} />}
    </group>
  );
}
