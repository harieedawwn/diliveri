// ONE shared onBeforeCompile patch for street, obstacle, pickup and courier materials (P13):
// curved-world bend (view-space, downward only), warm height-aware fog, optional sunset Fresnel rim.
import * as THREE from 'three';
import { LOOK } from '../../config/tuning';

const KEY = 'diliveri-look-v2';
const PATCHED = new WeakSet<THREE.Material>();

/** GLSL bend, shared with the glow-card shader so cards bend with the world. */
export const BEND_GLSL = `mvPosition.y -= ${LOOK.bend.toFixed(6)} * mvPosition.z * mvPosition.z;`;

const rimColor = new THREE.Color(LOOK.rimColor);
/** v4 road look: ground-level near-white paint (lane dashes, crosswalks, stop bars baked in kit_street.glb) becomes thinner-looking, worn off-white. */
const SOFT_MARKS = `
        if (vWorldY < ${LOOK.markMaxY.toFixed(3)}) {
          float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          float mk = smoothstep(${LOOK.markLumLo.toFixed(2)}, ${LOOK.markLumHi.toFixed(2)}, lum);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.6, 0.55, 0.46), mk * ${LOOK.markWear.toFixed(2)});
        }`;

export function applyLook(mat: THREE.Material, rim = true): void {
  if (PATCHED.has(mat)) return;
  PATCHED.add(mat);
  const prev = mat.onBeforeCompile;
  const marks = mat.name === 'MI_Kit'; // the street kit's baked road paint: worn down in the shader (P20)
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.uniforms.uRim = { value: rimColor };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vWorldY;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        ${BEND_GLSL}
        gl_Position = projectionMatrix * mvPosition;
        vWorldY = (modelMatrix * vec4(transformed, 1.0)).y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWorldY;\nuniform vec3 uRim;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${marks ? SOFT_MARKS : ''}`)
      .replace('#include <fog_fragment>', `
        ${rim ? `{
          vec3 vd = normalize(vViewPosition);
          vec3 vn = normalize(vNormal);
          float rimF = pow(1.0 - clamp(dot(vn, vd), 0.0, 1.0), ${LOOK.rimPower.toFixed(2)});
          rimF *= 1.0 - smoothstep(0.6, 0.95, abs(vn.y)); // no rim on the road: grazing angle would tint it orange
          gl_FragColor.rgb += uRim * rimF * ${LOOK.rimStrength.toFixed(3)};
        }` : ''}
        #ifdef USE_FOG
          float fogT = smoothstep(fogNear, fogFar, vFogDepth);
          fogT *= mix(1.0, ${LOOK.fogHeightFade.toFixed(3)}, clamp(vWorldY / ${LOOK.fogHeight.toFixed(1)}, 0.0, 1.0));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogT);
        #endif`);
  };
  mat.customProgramCacheKey = () => `${KEY}${rim ? 'r' : ''}${marks ? 'm' : ''}`;
  mat.needsUpdate = true;
}

/** Patch every material under an object (courier rig, pooled art). */
export function applyLookTree(root: THREE.Object3D, rim = true): void {
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    for (const x of Array.isArray(m) ? m : [m]) if ((x as THREE.MeshStandardMaterial).isMeshStandardMaterial || (x as THREE.MeshLambertMaterial).isMeshLambertMaterial) applyLook(x, rim);
  });
}
