import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { runtimeState } from '../game/store';

// Late-afternoon golden horizon color shared between sky shader and scene fog
export const HORIZON_COLOR = '#ebd1b4';
const SUN_DIR = new THREE.Vector3(-0.62, 0.44, -0.65).normalize();
const SHADOW_HALF_EXTENT = 26;
const SHADOW_MAP_SIZE = 1024;
const SHADOW_TEXEL_SIZE = (SHADOW_HALF_EXTENT * 2) / SHADOW_MAP_SIZE;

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
varying vec3 vWorldDir;

void main() {
  vec3 dir = normalize(vWorldDir);
  float h = clamp(dir.y, 0.0, 1.0);
  // Smooth afternoon sky gradient: pale sky blue -> soft apricot -> horizon fog color
  vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
  col = mix(col, uTopColor, smoothstep(0.18, 0.78, h));

  // Soft sunset sun disc + gentle halo
  float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
  float halo = pow(sunAmt, 14.0) * 0.28;
  float disc = smoothstep(0.9965, 0.9988, sunAmt);
  col += uSunColor * halo;
  col = mix(col, vec3(1.0, 0.96, 0.87), disc * 0.95);

  gl_FragColor = vec4(col, 1.0);
}
`;

interface SkyAndLightsProps {
  isSoftwareGl: boolean;
}

export function SkyAndLights({ isSoftwareGl }: SkyAndLightsProps) {
  const { gl, scene } = useThree();
  const sunRef = useRef<THREE.DirectionalLight>(null);
  const sunTarget = useMemo(() => new THREE.Object3D(), []);
  const skyDomeRef = useRef<THREE.Mesh>(null);

  const skyMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTopColor: { value: new THREE.Color('#86b5d4') },
          uMidColor: { value: new THREE.Color('#efd3b5') },
          uHorizonColor: { value: new THREE.Color(HORIZON_COLOR) },
          uSunDir: { value: SUN_DIR.clone() },
          uSunColor: { value: new THREE.Color('#ffd39e') },
        },
      }),
    [],
  );

  // Set up PMREM RoomEnvironment and horizon-matched fog once
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.45;
    scene.background = new THREE.Color(HORIZON_COLOR);
    scene.fog = new THREE.Fog(HORIZON_COLOR, 36, 126);
    scene.add(sunTarget);

    pmrem.dispose();

    return () => {
      scene.remove(sunTarget);
      scene.environment = null;
      envTex.dispose();
      skyMaterial.dispose();
    };
  }, [gl, scene, sunTarget, skyMaterial]);

  // Snap directional shadow camera tightly around player in texel increments so shadows NEVER crawl
  useFrame(() => {
    const sun = sunRef.current;
    if (sun) {
      const snappedX = Math.round(runtimeState.playerX / SHADOW_TEXEL_SIZE) * SHADOW_TEXEL_SIZE;
      const snappedZ = Math.round(runtimeState.playerZ / SHADOW_TEXEL_SIZE) * SHADOW_TEXEL_SIZE;

      sunTarget.position.set(snappedX, 0, snappedZ);
      sunTarget.updateMatrixWorld();

      sun.position.set(
        snappedX + SUN_DIR.x * 42,
        SUN_DIR.y * 42,
        snappedZ + SUN_DIR.z * 42,
      );
      sun.target = sunTarget;
    }

    if (skyDomeRef.current) {
      skyDomeRef.current.position.set(runtimeState.playerX, 0, runtimeState.playerZ);
    }
  });

  return (
    <>
      {/* Gradient afternoon sky dome with soft sun disc */}
      <mesh ref={skyDomeRef} material={skyMaterial} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[132, 24, 16]} />
      </mesh>

      {/* Cool sky fill + warm terracotta ground bounce */}
      <hemisphereLight args={['#b8d5ec', '#b7896a', 0.92]} />

      {/* Single shadow-casting warm low sun */}
      <directionalLight
        ref={sunRef}
        color="#ffd4a0"
        intensity={2.15}
        position={[SUN_DIR.x * 42, SUN_DIR.y * 42, SUN_DIR.z * 42]}
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={SHADOW_MAP_SIZE}
        shadow-mapSize-height={SHADOW_MAP_SIZE}
        shadow-camera-near={4}
        shadow-camera-far={95}
        shadow-camera-left={-SHADOW_HALF_EXTENT}
        shadow-camera-right={SHADOW_HALF_EXTENT}
        shadow-camera-top={SHADOW_HALF_EXTENT}
        shadow-camera-bottom={-SHADOW_HALF_EXTENT}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
      />
    </>
  );
}
