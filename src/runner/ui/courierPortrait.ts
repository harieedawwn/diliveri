// Couriers tab icon (owner decision, docs/spec/ui-kit.md): a small round head-and-shoulders portrait of the SELECTED
// courier, rendered once from its 3D model in a throwaway offscreen renderer and cached as an image URL.
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CourierModelId, getCourierModelUrl } from '../../character/models';

const PX = 160; // square render size (shown at ~40 CSS px, so ~4x)
const cache = new Map<CourierModelId, Promise<string | null>>();

async function render(id: CourierModelId): Promise<string | null> {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(getCourierModelUrl(id));
  const root = gltf.scene;
  const idle = gltf.animations.find((a) => a.name.toLowerCase().includes('idle'));
  if (idle) { const mx = new THREE.AnimationMixer(root); mx.clipAction(idle).play(); mx.update(0.6); }
  root.updateMatrixWorld(true);
  let head: THREE.Object3D | undefined;
  root.traverse((o) => { if (!head && /head/i.test(o.name) && !/top|end/i.test(o.name)) head = o; });
  const box = new THREE.Box3().setFromObject(root);
  const h = box.max.y - box.min.y;
  const at = head ? head.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, box.min.y + h * 0.88, 0);
  at.y -= h * 0.04; // centre between chin and shoulders a bit below the head bone
  const cam = new THREE.PerspectiveCamera(26, 1, 0.05, 50);
  cam.position.set(at.x + h * 0.05, at.y + h * 0.02, at.z + h * 0.62);
  cam.lookAt(at);
  const scene = new THREE.Scene();
  scene.add(root, new THREE.HemisphereLight(0xfff3e0, 0x6b5a48, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-1.5, 2.5, 3); scene.add(key);
  const canvas = document.createElement('canvas');
  const gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  try {
    gl.setPixelRatio(1); gl.setSize(PX, PX, false); gl.setClearColor(0x000000, 0);
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.render(scene, cam);
    return canvas.toDataURL('image/png');
  } finally {
    root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    gl.dispose(); gl.forceContextLoss();
  }
}

export function courierPortrait(id: CourierModelId): Promise<string | null> {
  let p = cache.get(id);
  if (!p) { p = render(id).catch(() => null); cache.set(id, p); }
  return p;
}

/** Portrait URL of `id`, or null while it renders (the tab shows its frame empty meanwhile). Re-renders on change. */
export function useCourierPortrait(id: CourierModelId): string | null {
  const [src, setSrc] = useState<{ id: CourierModelId; url: string | null } | null>(null);
  useEffect(() => {
    let alive = true;
    const go = () => { void courierPortrait(id).then((url) => { if (alive) setSrc({ id, url }); }); };
    const idle = (window as unknown as { requestIdleCallback?: (f: () => void) => number }).requestIdleCallback;
    if (idle) idle(go); else window.setTimeout(go, 300);
    return () => { alive = false; };
  }, [id]);
  return src && src.id === id ? src.url : null;
}
