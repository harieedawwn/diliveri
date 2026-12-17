// Gradient sky dome (peach horizon -> pale blue) that follows the camera; no texture, one draw call.
import * as THREE from 'three';
import { LOOK } from '../../config/tuning';

export function makeSkyDome(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: new THREE.Color(LOOK.skyTop) }, uHorizon: { value: new THREE.Color(LOOK.skyHorizon) } },
    vertexShader: 'varying float vH; void main(){ vH = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uTop; uniform vec3 uHorizon; varying float vH;
      void main() {
        gl_FragColor = vec4(mix(uHorizon, uTop, smoothstep(0.0, 0.55, vH)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(LOOK.skyRadius, 16, 10), mat);
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}
