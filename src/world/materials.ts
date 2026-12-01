import * as THREE from 'three';

function createTiledCanvasTexture(
  baseHex: string,
  lineHex: string,
  speckleHex: string,
  gridDivisions: number,
  repeat: number,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle organic speckles for tactile stylized finish (no noisy photorealism)
  ctx.fillStyle = speckleHex;
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 240; i++) {
    const x = nextRand() * size;
    const y = nextRand() * size;
    const r = 1 + nextRand() * 2.5;
    ctx.globalAlpha = 0.08 + nextRand() * 0.1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 0.24;
  ctx.strokeStyle = lineHex;
  ctx.lineWidth = 2;

  if (gridDivisions > 0) {
    const step = size / gridDivisions;
    for (let i = 0; i <= gridDivisions; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

export interface WorldMaterialLibrary {
  groundApron: THREE.MeshStandardMaterial;
  road: THREE.MeshStandardMaterial;
  roadMark: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  alley: THREE.MeshStandardMaterial;
  plaza: THREE.MeshStandardMaterial;
  buildingWall: THREE.MeshStandardMaterial;
  buildingRoof: THREE.MeshStandardMaterial;
  buildingTrim: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshStandardMaterial;
  doorWood: THREE.MeshStandardMaterial;
  trunk: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  lampGlow: THREE.MeshStandardMaterial;
  wire: THREE.MeshStandardMaterial;
  gardenWall: THREE.MeshStandardMaterial;
  parcelCardboard: THREE.MeshStandardMaterial;
  waterTank: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createWorldMaterials(maxAnisotropy: number): WorldMaterialLibrary {
  const roadTex = createTiledCanvasTexture('#635e5c', '#524d4b', '#7b7571', 0, 14);
  const sidewalkTex = createTiledCanvasTexture('#d9ccb8', '#b9aa95', '#e7dccb', 4, 8);
  const alleyTex = createTiledCanvasTexture('#c7b6a1', '#a5947f', '#d7c8b4', 6, 6);
  const plazaTex = createTiledCanvasTexture('#dfc9b0', '#bf9f83', '#ecdac5', 4, 4);

  const textures = [roadTex, sidewalkTex, alleyTex, plazaTex];
  for (const t of textures) {
    t.anisotropy = Math.min(8, maxAnisotropy);
  }

  const materials: THREE.Material[] = [];
  const track = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  return {
    groundApron: track(
      new THREE.MeshStandardMaterial({ color: '#c8b89f', roughness: 0.94, metalness: 0 }),
    ),
    road: track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: roadTex,
        roughness: 0.9,
        metalness: 0.02,
      }),
    ),
    roadMark: track(
      new THREE.MeshStandardMaterial({
        color: '#efe2c9',
        roughness: 0.85,
        metalness: 0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    ),
    sidewalk: track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: sidewalkTex,
        roughness: 0.88,
        metalness: 0.01,
      }),
    ),
    alley: track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: alleyTex,
        roughness: 0.9,
        metalness: 0.01,
      }),
    ),
    plaza: track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: plazaTex,
        roughness: 0.86,
        metalness: 0.02,
      }),
    ),
    // White base colors for InstancedMesh tinted via setColorAt
    buildingWall: track(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, metalness: 0.02 }),
    ),
    buildingRoof: track(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, metalness: 0.04 }),
    ),
    buildingTrim: track(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72, metalness: 0.05 }),
    ),
    windowGlass: track(
      new THREE.MeshStandardMaterial({
        color: '#738b99',
        emissive: '#f4c78a',
        emissiveIntensity: 0.22,
        roughness: 0.24,
        metalness: 0.18,
      }),
    ),
    doorWood: track(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.62, metalness: 0.08 }),
    ),
    trunk: track(
      new THREE.MeshStandardMaterial({ color: '#7a6353', roughness: 0.92, metalness: 0.0 }),
    ),
    foliage: track(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, metalness: 0.0 }),
    ),
    metalDark: track(
      new THREE.MeshStandardMaterial({ color: '#464950', roughness: 0.52, metalness: 0.35 }),
    ),
    lampGlow: track(
      new THREE.MeshStandardMaterial({
        color: '#fff4d4',
        emissive: '#ffcf82',
        emissiveIntensity: 1.4,
        roughness: 0.25,
      }),
    ),
    wire: track(
      new THREE.MeshStandardMaterial({ color: '#3b3c41', roughness: 0.65, metalness: 0.2 }),
    ),
    gardenWall: track(
      new THREE.MeshStandardMaterial({ color: '#e6d8c3', roughness: 0.88, metalness: 0.01 }),
    ),
    parcelCardboard: track(
      new THREE.MeshStandardMaterial({ color: '#d7a978', roughness: 0.82, metalness: 0.02 }),
    ),
    waterTank: track(
      new THREE.MeshStandardMaterial({ color: '#cfd3d6', roughness: 0.38, metalness: 0.55 }),
    ),
    dispose: () => {
      for (const t of textures) t.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
