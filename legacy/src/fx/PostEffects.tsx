import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { TUNING } from '../config/tuning';

/**
 * Light late-afternoon color grade:
 * - Warm sunlit highlights (gentle golden lift)
 * - Cool slate shadows (slight teal-slate shadow pull)
 * - Subtle screen-space dither to keep sky and soft gradients banding-free
 */
const WarmCoolGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));

      // Cool slate tint in shadows, warm golden-apricot kiss in highlights
      float shadowMask = 1.0 - smoothstep(0.05, 0.45, luma);
      float highlightMask = smoothstep(0.55, 1.0, luma);

      col += vec3(-0.012, -0.002, 0.018) * shadowMask;
      col += vec3(0.022, 0.011, -0.012) * highlightMask;

      // Subtle triangular dither before output
      float d = (hash12(gl_FragCoord.xy) + hash12(gl_FragCoord.xy + 19.3) - 1.0) * (0.9 / 255.0);
      col = clamp(col + vec3(d), 0.0, 1.0);

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

/**
 * Quality-gated HDR post-processing pipeline (mounted ONLY on 'high' tier on real GPUs):
 * RenderPass -> Thresholded Emissive-Only Bloom (>1.18) -> OutputPass (ACESFilmic + sRGB) ->
 * Warm/Cool Color Grade -> FXAA.
 * Automatically restores R3F native auto-render when unmounted on Low/Medium tiers.
 */
export function PostEffects() {
  const { gl, scene, camera, size } = useThree();

  const pipeline = useMemo(() => {
    const pixelRatio = gl.getPixelRatio();
    const width = Math.max(1, Math.floor(size.width * pixelRatio));
    const height = Math.max(1, Math.floor(size.height * pixelRatio));

    // Half-float HDR render target so emissive values > 1.0 survive into the bloom threshold
    const renderTarget = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: 0,
    });

    const composer = new EffectComposer(gl, renderTarget);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(size.width, size.height);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    // Half-resolution thresholded bloom affecting ONLY bright emissive elements (eyes, scarf, lamps)
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, size.width * 0.5), Math.max(1, size.height * 0.5)),
      TUNING.bloomStrength,
      TUNING.bloomRadius,
      TUNING.bloomThreshold,
    );
    composer.addPass(bloomPass);

    // ACESFilmic tone mapping + sRGB conversion
    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    // Gentle warm-highlights / cool-shadows indie grade
    const gradePass = new ShaderPass(WarmCoolGradeShader);
    composer.addPass(gradePass);

    // Clean FXAA anti-aliasing pass
    const fxaaPass = new ShaderPass(FXAAShader);
    fxaaPass.material.uniforms.resolution.value.set(
      1 / Math.max(1, size.width * pixelRatio),
      1 / Math.max(1, size.height * pixelRatio),
    );
    composer.addPass(fxaaPass);

    return { composer, renderTarget, bloomPass, fxaaPass };
  }, [gl, scene, camera]);

  // Keep composer & pass resolutions synced on viewport resize or DPR change
  useEffect(() => {
    const pr = gl.getPixelRatio();
    pipeline.composer.setPixelRatio(pr);
    pipeline.composer.setSize(size.width, size.height);
    pipeline.bloomPass.resolution.set(
      Math.max(1, size.width * 0.5),
      Math.max(1, size.height * 0.5),
    );
    pipeline.fxaaPass.material.uniforms.resolution.value.set(
      1 / Math.max(1, size.width * pr),
      1 / Math.max(1, size.height * pr),
    );
  }, [gl, pipeline, size.width, size.height]);

  useEffect(() => {
    return () => {
      pipeline.composer.dispose();
      pipeline.renderTarget.dispose();
    };
  }, [pipeline]);

  // Priority 2 ensures this runs AFTER SimulationController (0) & CameraRig (1)
  useFrame(() => {
    pipeline.bloomPass.strength = TUNING.bloomStrength;
    pipeline.bloomPass.radius = TUNING.bloomRadius;
    pipeline.bloomPass.threshold = TUNING.bloomThreshold;
    pipeline.composer.render();
  }, 2);

  return null;
}
