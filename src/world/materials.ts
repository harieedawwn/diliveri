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

  ctx.fillStyle = speckleHex;
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 300; i++) {
    const x = nextRand() * size;
    const y = nextRand() * size;
    const r = 1 + nextRand() * 2.8;
    ctx.globalAlpha = 0.07 + nextRand() * 0.1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 0.28;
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

/** Warm plastered stucco texture (neutral white base tinted by InstancedMesh setColorAt) */
function createPlasterTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fcfaf7';
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical warm afternoon plaster shading + gentle grounding near base
  const vGrad = ctx.createLinearGradient(0, 0, 0, size);
  vGrad.addColorStop(0, 'rgba(255,253,248,0.0)');
  vGrad.addColorStop(0.72, 'rgba(188,168,148,0.05)');
  vGrad.addColorStop(1, 'rgba(135,116,98,0.16)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, size, size);

  // Fine painterly trowel grain (very low contrast so walls read clean and stylized)
  let seed = 4242;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rnd() > 0.48 ? 'rgba(255,255,255,0.032)' : 'rgba(132,115,98,0.024)';
    const x = rnd() * size;
    const y = rnd() * size;
    const w = 6 + rnd() * 20;
    const h = 2 + rnd() * 6;
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Scalloped clay roof-tile texture (neutral light base tinted by building roofColor) */
function createRoofTileTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f2ede8';
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 8;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    // Soft shadow lip under each tile course
    const g = ctx.createLinearGradient(0, y, 0, y + rowH);
    g.addColorStop(0, 'rgba(95,70,55,0.22)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.06)');
    g.addColorStop(1, 'rgba(110,80,62,0.14)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, size, rowH);

    ctx.strokeStyle = 'rgba(85,58,45,0.25)';
    ctx.lineWidth = 2;
    for (let c = 0; c <= cols; c++) {
      const offset = (r % 2) * (colW * 0.5);
      const cx = (c * colW + offset) % (size + colW);
      ctx.beginPath();
      ctx.arc(cx, y + rowH * 0.72, colW * 0.52, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/** Striped café/shop canvas awning texture */
function createAwningStripeTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const stripes = 8;
  const sw = size / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#ede4d5';
    ctx.fillRect(i * sw, 0, sw, size);
    if (i % 2 === 1) {
      ctx.fillStyle = 'rgba(0,0,0,0.09)';
      ctx.fillRect(i * sw, 0, sw, size);
    }
  }
  // Scalloped shadow hem near front edge
  const hem = ctx.createLinearGradient(0, size * 0.82, 0, size);
  hem.addColorStop(0, 'rgba(0,0,0,0)');
  hem.addColorStop(1, 'rgba(50,35,28,0.18)');
  ctx.fillStyle = hem;
  ctx.fillRect(0, size * 0.82, size, size * 0.18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Warm wooden-mullion window texture with afternoon reflection & cozy interior glow */
function createWindowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Glass pane gradient (warm sky top reflection -> cozy amber lower interior)
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#8ba8b8');
  g.addColorStop(0.55, '#6c8594');
  g.addColorStop(1, '#d9b584');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Diagonal soft sun specular reflection
  ctx.fillStyle = 'rgba(255,244,220,0.22)';
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(48, 0);
  ctx.lineTo(0, 56);
  ctx.lineTo(0, 22);
  ctx.closePath();
  ctx.fill();

  // Warm wooden frame + cross mullions
  ctx.strokeStyle = '#6c5342';
  ctx.lineWidth = 10;
  ctx.strokeRect(4, 4, size - 8, size - 8);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(size / 2, 4);
  ctx.lineTo(size / 2, size - 4);
  ctx.moveTo(4, size * 0.56);
  ctx.lineTo(size - 4, size * 0.56);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface WorldMaterialLibrary {
  groundApron: THREE.MeshStandardMaterial;
  distantHill: THREE.MeshStandardMaterial;
  distantTown: THREE.MeshStandardMaterial;
  groundAo: THREE.MeshBasicMaterial;
  road: THREE.MeshStandardMaterial;
  roadMark: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  alley: THREE.MeshStandardMaterial;
  plaza: THREE.MeshStandardMaterial;
  buildingWall: THREE.MeshStandardMaterial;
  buildingPlinth: THREE.MeshStandardMaterial;
  buildingRoof: THREE.MeshStandardMaterial;
  buildingTrim: THREE.MeshStandardMaterial;
  shopAwning: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshStandardMaterial;
  shutterWood: THREE.MeshStandardMaterial;
  doorWood: THREE.MeshStandardMaterial;
  trunk: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  blossom: THREE.MeshStandardMaterial;
  terracottaPot: THREE.MeshStandardMaterial;
  ceramicVase: THREE.MeshStandardMaterial;
  cafeWood: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  blueIron: THREE.MeshStandardMaterial;
  lampGlow: THREE.MeshStandardMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
  wire: THREE.MeshStandardMaterial;
  gardenWall: THREE.MeshStandardMaterial;
  parcelCardboard: THREE.MeshStandardMaterial;
  waterTank: THREE.MeshStandardMaterial;
  acUnit: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createWorldMaterials(maxAnisotropy: number): WorldMaterialLibrary {
  const roadTex = createTiledCanvasTexture('#635d59', '#524c49', '#7d7570', 0, 14);
  const sidewalkTex = createTiledCanvasTexture('#e2d5c2', '#c2b3a3', '#efe4d3', 4, 8);
  const alleyTex = createTiledCanvasTexture('#d0bfa9', '#ab9984', '#e2d3bf', 6, 6);
  const plazaTex = createTiledCanvasTexture('#e7d2b9', '#c7a78a', '#f2e1cc', 4, 4);
  const plasterTex = createPlasterTexture();
  const roofTex = createRoofTileTexture();
  const awningTex = createAwningStripeTexture();
  const windowTex = createWindowTexture();

  // Soft warm-charcoal radial texture for grounded contact AO pads under buildings & props
  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = 64;
  aoCanvas.height = 64;
  const aoCtx = aoCanvas.getContext('2d')!;
  const aoGrad = aoCtx.createRadialGradient(32, 32, 4, 32, 32, 32);
  aoGrad.addColorStop(0, 'rgba(42, 33, 28, 0.36)');
  aoGrad.addColorStop(0.55, 'rgba(42, 33, 28, 0.16)');
  aoGrad.addColorStop(1, 'rgba(42, 33, 28, 0.0)');
  aoCtx.fillStyle = aoGrad;
  aoCtx.fillRect(0, 0, 64, 64);
  const aoTex = new THREE.CanvasTexture(aoCanvas);
  aoTex.colorSpace = THREE.SRGBColorSpace;

  const textures = [
    roadTex,
    sidewalkTex,
    alleyTex,
    plazaTex,
    plasterTex,
    roofTex,
    awningTex,
    windowTex,
    aoTex,
  ];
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
      new THREE.MeshStandardMaterial({ color: '#cbb99f', roughness: 0.94, metalness: 0 }),
    ),
    distantHill: track(
      new THREE.MeshStandardMaterial({
        color: '#c7ae98',
        roughness: 0.96,
        metalness: 0,
        vertexColors: true,
      }),
    ),
    distantTown: track(
      new THREE.MeshStandardMaterial({
        color: '#c3aa96',
        roughness: 0.94,
        metalness: 0,
        vertexColors: true,
      }),
    ),
    groundAo: track(
      new THREE.MeshBasicMaterial({
        map: aoTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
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
        color: '#f2e5ce',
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
    buildingWall: track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: plasterTex,
        roughness: 0.86,
        metalness: 0.02,
        vertexColors: true,
      }),
    ),
    buildingPlinth: track(
      new THREE.MeshStandardMaterial({
        color: '#b7a896',
        roughness: 0.9,
        metalness: 0.02,
        vertexColors: true,
      }),
    ),
    buildingRoof: track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: roofTex,
        roughness: 0.78,
        metalness: 0.04,
        vertexColors: true,
      }),
    ),
    buildingTrim: track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.76,
        metalness: 0.03,
        vertexColors: true,
      }),
    ),
    shopAwning: track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: awningTex,
        roughness: 0.78,
        metalness: 0.02,
        vertexColors: true,
      }),
    ),
    windowGlass: track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: windowTex,
        emissive: '#f0bc79',
        emissiveIntensity: 0.2,
        roughness: 0.28,
        metalness: 0.16,
      }),
    ),
    shutterWood: track(
      new THREE.MeshStandardMaterial({ color: '#6b8782', roughness: 0.76, metalness: 0.03 }),
    ),
    doorWood: track(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.64, metalness: 0.06 }),
    ),
    trunk: track(
      new THREE.MeshStandardMaterial({
        color: '#7c6452',
        roughness: 0.92,
        metalness: 0.0,
        vertexColors: true,
      }),
    ),
    foliage: track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.86,
        metalness: 0.0,
        vertexColors: true,
      }),
    ),
    blossom: track(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.76, metalness: 0.0 }),
    ),
    terracottaPot: track(
      new THREE.MeshStandardMaterial({
        color: '#c46c4f',
        roughness: 0.78,
        metalness: 0.02,
        vertexColors: true,
      }),
    ),
    ceramicVase: track(
      new THREE.MeshStandardMaterial({ color: '#f3ede2', roughness: 0.28, metalness: 0.06 }),
    ),
    cafeWood: track(
      new THREE.MeshStandardMaterial({
        color: '#9c7352',
        roughness: 0.74,
        metalness: 0.04,
        vertexColors: true,
      }),
    ),
    metalDark: track(
      new THREE.MeshStandardMaterial({ color: '#474951', roughness: 0.52, metalness: 0.34 }),
    ),
    blueIron: track(
      new THREE.MeshStandardMaterial({ color: '#3b8297', roughness: 0.5, metalness: 0.3 }),
    ),
    lampGlow: track(
      new THREE.MeshStandardMaterial({
        color: '#fff4d4',
        emissive: '#ffcf82',
        emissiveIntensity: 1.75,
        roughness: 0.25,
      }),
    ),
    lanternGlow: track(
      new THREE.MeshStandardMaterial({
        color: '#ffe5bc',
        emissive: '#ffaa58',
        emissiveIntensity: 1.65,
        roughness: 0.35,
      }),
    ),
    wire: track(
      new THREE.MeshStandardMaterial({ color: '#3e3f44', roughness: 0.68, metalness: 0.18 }),
    ),
    gardenWall: track(
      new THREE.MeshStandardMaterial({
        color: '#e8dac6',
        map: plasterTex,
        roughness: 0.88,
        metalness: 0.01,
        vertexColors: true,
      }),
    ),
    parcelCardboard: track(
      new THREE.MeshStandardMaterial({ color: '#d7a978', roughness: 0.82, metalness: 0.02 }),
    ),
    waterTank: track(
      new THREE.MeshStandardMaterial({ color: '#cfd4d8', roughness: 0.38, metalness: 0.52 }),
    ),
    acUnit: track(
      new THREE.MeshStandardMaterial({ color: '#e6e1d8', roughness: 0.68, metalness: 0.12 }),
    ),
    dispose: () => {
      for (const t of textures) t.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
