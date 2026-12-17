// Uploads every street variant to the GPU once at boot (shared geometries), so the first sight of a piece
// mid-run costs no hitch. Renders one frame with all variants in front of the camera, then removes them.
import * as THREE from 'three';
import { ART } from '../art/registry';

const STREET = ['road', 'frontage', 'junction', 'closedEnd', 'deadEndWall'] as const;

export function warmStreet(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
  const g = new THREE.Group();
  for (const k of STREET) for (let v = 0; v < ART[k].variants; v++) {
    const o = ART[k].make(v);
    o.traverse((c) => { c.frustumCulled = false; });
    g.add(o);
  }
  g.position.copy(camera.position);
  scene.add(g);
  gl.render(scene, camera);
  scene.remove(g);
}
