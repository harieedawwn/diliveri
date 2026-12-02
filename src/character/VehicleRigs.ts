import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { VehicleKind } from '../game/types';
import { createSoftRadialTexture } from '../world/geometryHelpers';

export interface VehicleVisualState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  lean: number;
  steerAngle: number;
  wheelSpin: number;
  pedalPhase: number;
  boxSway: number;
  cargoShake: number;
  cargoLiftY: number;
  braking: boolean;
  parcelCount: number;
  mounted: boolean;
}

/**
 * Shared interface for stylized procedural 3D vehicles (Bicycle & Delivery Motorbike).
 * Bottom-center pivoted at (0, 0, 0) so tires sit flush on groundHeightAt(x, z).
 */
export interface VehicleRig {
  readonly kind: VehicleKind;
  readonly group: THREE.Group;
  update(dt: number, state: VehicleVisualState): void;
  dispose(): void;
}

const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vScale = new THREE.Vector3(1, 1, 1);
const _euler = new THREE.Euler();

/**
 * Strips non-essential attributes and converts to non-indexed so Torus, Cylinder,
 * and RoundedBoxGeometry merge cleanly into a single draw call per material.
 */
function normalizeForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal') {
      g.deleteAttribute(name);
    }
  }
  raw.dispose();
  return g;
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map(normalizeForMerge);
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) {
    throw new Error('Failed to merge vehicle geometries');
  }
  return merged;
}

function makeTubeGeo(
  from: [number, number, number],
  to: [number, number, number],
  radius: number,
  radialSegments = 8,
): THREE.BufferGeometry {
  _vA.set(from[0], from[1], from[2]);
  _vB.set(to[0], to[1], to[2]);
  _vDir.subVectors(_vB, _vA);
  const len = _vDir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, radialSegments);
  _vMid.addVectors(_vA, _vB).multiplyScalar(0.5);
  _quat.setFromUnitVectors(_up, _vDir.normalize());
  _mat4.compose(_vMid, _quat, _vScale);
  geo.applyMatrix4(_mat4);
  return geo;
}

function makeRoundedBoxGeo(
  w: number,
  h: number,
  d: number,
  segments: number,
  radius: number,
  pos: [number, number, number],
  rot?: [number, number, number],
): THREE.BufferGeometry {
  const geo = new RoundedBoxGeometry(w, h, d, segments, radius);
  _vMid.set(pos[0], pos[1], pos[2]);
  if (rot) {
    _euler.set(rot[0], rot[1], rot[2]);
    _quat.setFromEuler(_euler);
  } else {
    _quat.identity();
  }
  _mat4.compose(_vMid, _quat, _vScale);
  geo.applyMatrix4(_mat4);
  return geo;
}

function addMergedMesh(
  parent: THREE.Object3D,
  parts: THREE.BufferGeometry[],
  mat: THREE.Material,
  geometries: THREE.BufferGeometry[],
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const merged = mergeParts(parts);
  geometries.push(merged);
  const mesh = new THREE.Mesh(merged, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

/**
 * Builds a stylized spoked wheel in only 2 draw calls (1 tire + 1 merged rim/hub/spokes).
 */
function buildSpokedWheel(
  radius: number,
  tubeRadius: number,
  matTire: THREE.Material,
  matRim: THREE.Material,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const wheel = new THREE.Group();

  const tireGeo = new THREE.TorusGeometry(radius - tubeRadius * 0.45, tubeRadius, 10, 20);
  tireGeo.rotateY(Math.PI * 0.5);
  geometries.push(tireGeo);
  const tire = new THREE.Mesh(tireGeo, matTire);
  tire.castShadow = true;
  wheel.add(tire);

  const metalParts: THREE.BufferGeometry[] = [];
  const rimGeo = new THREE.TorusGeometry(radius - tubeRadius * 1.15, tubeRadius * 0.36, 8, 18);
  rimGeo.rotateY(Math.PI * 0.5);
  metalParts.push(rimGeo);

  const hubGeo = new THREE.CylinderGeometry(0.045, 0.045, tubeRadius * 2.1, 10);
  hubGeo.rotateZ(Math.PI * 0.5);
  metalParts.push(hubGeo);

  const spokeLen = (radius - tubeRadius) * 1.9;
  for (let i = 0; i < 4; i++) {
    const spokeGeo = new THREE.CylinderGeometry(0.008, 0.008, spokeLen, 5);
    spokeGeo.rotateX((i / 4) * Math.PI);
    metalParts.push(spokeGeo);
  }

  addMergedMesh(wheel, metalParts, matRim, geometries, false, false);
  return wheel;
}

function buildParcelStack(
  matCardboard: THREE.Material,
  matTape: THREE.Material,
  geometries: THREE.BufferGeometry[],
): { root: THREE.Group; boxes: THREE.Mesh[] } {
  const root = new THREE.Group();
  const specs: Array<[number, number, number, number, number, number, number]> = [
    [0, 0.14, 0, 0.34, 0.24, 0.34, 0.03],
    [0.01, 0.36, -0.02, 0.28, 0.2, 0.28, -0.08],
    [-0.01, 0.54, 0.01, 0.23, 0.17, 0.23, 0.11],
  ];
  const boxes: THREE.Mesh[] = [];
  for (const [x, y, z, w, h, d, ry] of specs) {
    const g = new RoundedBoxGeometry(w, h, d, 2, 0.028);
    geometries.push(g);
    const box = new THREE.Mesh(g, matCardboard);
    box.position.set(x, y, z);
    box.rotation.y = ry;
    box.castShadow = true;
    box.receiveShadow = true;

    const tapeGeo = new THREE.BoxGeometry(w + 0.01, 0.035, 0.06);
    geometries.push(tapeGeo);
    const tape = new THREE.Mesh(tapeGeo, matTape);
    tape.position.y = h * 0.5 - 0.01;
    box.add(tape);

    root.add(box);
    boxes.push(box);
  }
  root.visible = false;
  return { root, boxes };
}

/**
 * tier_1_bike — Stylized steel-frame courier bicycle (Xe đạp khung thép).
 * Merged by material per articulated pivot (~14 draw calls total).
 */
export class BicycleRig implements VehicleRig {
  readonly kind: VehicleKind = 'bike';
  readonly group = new THREE.Group();

  private readonly tiltPivot = new THREE.Group();
  private readonly forkPivot = new THREE.Group();
  private readonly frontWheel: THREE.Group;
  private readonly rearWheel: THREE.Group;
  private readonly crankPivot = new THREE.Group();
  private readonly rackCargoPivot = new THREE.Group();
  private readonly parcelStackRoot: THREE.Group;
  private readonly parcelBoxes: THREE.Mesh[];
  private readonly contactShadow: THREE.Mesh;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private time = 0;

  constructor() {
    this.group.name = 'Vehicle_Bicycle';
    this.group.add(this.tiltPivot);

    const matFrame = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#4f737d', roughness: 0.45, metalness: 0.22 }),
    );
    const matChrome = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#d9d3ca', roughness: 0.32, metalness: 0.25 }),
    );
    const matTire = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#333136', roughness: 0.88, metalness: 0.04 }),
    );
    const matLeather = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#7a5239', roughness: 0.78, metalness: 0.02 }),
    );
    const matCoral = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#df6b4e', roughness: 0.68, metalness: 0.02 }),
    );
    const matCardboard = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#d7b58a', roughness: 0.86, metalness: 0.0 }),
    );
    const matTape = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#df6b4e', roughness: 0.75, metalness: 0.0 }),
    );

    // Wheels (radius 0.34m, flush on y = 0)
    this.rearWheel = buildSpokedWheel(0.34, 0.042, matTire, matChrome, this.geometries);
    this.rearWheel.position.set(0, 0.34, -0.56);
    this.tiltPivot.add(this.rearWheel);

    // Front steering fork + wheel + swept handlebars + leather grips
    this.forkPivot.position.set(0, 0.84, 0.46);
    this.tiltPivot.add(this.forkPivot);

    this.frontWheel = buildSpokedWheel(0.34, 0.042, matTire, matChrome, this.geometries);
    this.frontWheel.position.set(0, -0.50, 0.14);
    this.forkPivot.add(this.frontWheel);

    addMergedMesh(
      this.forkPivot,
      [
        makeTubeGeo([-0.045, -0.5, 0.14], [-0.03, -0.02, 0.0], 0.018),
        makeTubeGeo([0.045, -0.5, 0.14], [0.03, -0.02, 0.0], 0.018),
      ],
      matFrame,
      this.geometries,
    );
    addMergedMesh(
      this.forkPivot,
      [
        makeTubeGeo([0, -0.02, 0], [0, 0.18, -0.04], 0.02),
        makeTubeGeo([-0.28, 0.18, -0.10], [0, 0.18, -0.04], 0.016),
        makeTubeGeo([0.28, 0.18, -0.10], [0, 0.18, -0.04], 0.016),
      ],
      matChrome,
      this.geometries,
    );
    addMergedMesh(
      this.forkPivot,
      [
        makeTubeGeo([-0.30, 0.18, -0.11], [-0.21, 0.18, -0.085], 0.024),
        makeTubeGeo([0.30, 0.18, -0.11], [0.21, 0.18, -0.085], 0.024),
      ],
      matLeather,
      this.geometries,
    );

    // Steel diamond frame (8 tubes -> 1 draw call)
    const bb: [number, number, number] = [0, 0.31, -0.04];
    const seatTop: [number, number, number] = [0, 0.78, -0.22];
    const headTop: [number, number, number] = [0, 0.84, 0.45];
    const headBot: [number, number, number] = [0, 0.66, 0.49];
    const rearHubL: [number, number, number] = [-0.05, 0.34, -0.56];
    const rearHubR: [number, number, number] = [0.05, 0.34, -0.56];

    addMergedMesh(
      this.tiltPivot,
      [
        makeTubeGeo(bb, seatTop, 0.024),
        makeTubeGeo(bb, headBot, 0.026),
        makeTubeGeo(seatTop, headTop, 0.022),
        makeTubeGeo(headBot, headTop, 0.026),
        makeTubeGeo(bb, rearHubL, 0.016),
        makeTubeGeo(bb, rearHubR, 0.016),
        makeTubeGeo(seatTop, rearHubL, 0.015),
        makeTubeGeo(seatTop, rearHubR, 0.015),
      ],
      matFrame,
      this.geometries,
    );

    // Seatpost + rear luggage rack + stays (1 draw call)
    addMergedMesh(
      this.tiltPivot,
      [
        makeTubeGeo(seatTop, [0, 0.89, -0.24], 0.016),
        makeRoundedBoxGeo(0.32, 0.036, 0.44, 2, 0.012, [0, 0.72, -0.58]),
        makeTubeGeo([-0.14, 0.72, -0.74], rearHubL, 0.012),
        makeTubeGeo([0.14, 0.72, -0.74], rearHubR, 0.012),
      ],
      matChrome,
      this.geometries,
    );

    // Cushioned brown leather saddle & coral bungee strap
    const saddleGeo = this.trackGeo(new RoundedBoxGeometry(0.18, 0.065, 0.28, 2, 0.028));
    const saddle = new THREE.Mesh(saddleGeo, matLeather);
    saddle.position.set(0, 0.91, -0.22);
    saddle.castShadow = true;
    this.tiltPivot.add(saddle);

    const strapGeo = this.trackGeo(new RoundedBoxGeometry(0.34, 0.02, 0.04, 1, 0.006));
    const strap = new THREE.Mesh(strapGeo, matCoral);
    strap.position.set(0, 0.745, -0.58);
    this.tiltPivot.add(strap);

    // Rotating crankset & pedals (2 draw calls)
    this.crankPivot.position.set(0, 0.31, -0.04);
    this.tiltPivot.add(this.crankPivot);
    const ringGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.022, 12);
    ringGeo.rotateZ(Math.PI * 0.5);
    ringGeo.translate(0.05, 0, 0);
    addMergedMesh(
      this.crankPivot,
      [
        ringGeo,
        makeTubeGeo([-0.07, 0, 0], [-0.07, -0.15, 0], 0.014),
        makeTubeGeo([0.07, 0, 0], [0.07, 0.15, 0], 0.014),
      ],
      matChrome,
      this.geometries,
      false,
      false,
    );
    addMergedMesh(
      this.crankPivot,
      [
        makeRoundedBoxGeo(0.11, 0.025, 0.08, 1, 0.008, [-0.12, -0.15, 0]),
        makeRoundedBoxGeo(0.11, 0.025, 0.08, 1, 0.008, [0.12, 0.15, 0]),
      ],
      matTire,
      this.geometries,
      false,
      false,
    );

    // Parcel stack mounted on the rear rack when carrying orders on the bicycle
    this.rackCargoPivot.position.set(0, 0.74, -0.58);
    this.tiltPivot.add(this.rackCargoPivot);
    const stack = buildParcelStack(matCardboard, matTape, this.geometries);
    this.rackCargoPivot.add(stack.root);
    this.parcelStackRoot = stack.root;
    this.parcelBoxes = stack.boxes;

    // Ground contact shadow
    const shadowTex = createSoftRadialTexture(
      'rgba(44, 34, 28, 0.38)',
      'rgba(44, 34, 28, 0.16)',
      'rgba(44, 34, 28, 0.0)',
      32,
    );
    this.textures.push(shadowTex);
    const shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    const shadowGeo = this.trackGeo(new THREE.PlaneGeometry(0.95, 1.85));
    shadowGeo.rotateX(-Math.PI / 2);
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.y = 0.018;
    this.group.add(this.contactShadow);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  update(dt: number, state: VehicleVisualState): void {
    this.time += dt;
    this.group.position.set(state.x, state.y, state.z);
    _quat.setFromAxisAngle(_up, state.yaw);
    this.group.quaternion.copy(_quat);

    const parkedLean = state.mounted ? state.lean : 0.12;
    this.tiltPivot.rotation.set(-state.pitch, 0, parkedLean);
    this.forkPivot.rotation.y = state.steerAngle;

    this.frontWheel.rotation.x = state.wheelSpin;
    this.rearWheel.rotation.x = state.wheelSpin;
    this.crankPivot.rotation.x = state.pedalPhase;

    const showCount = state.mounted ? state.parcelCount : 0;
    this.parcelStackRoot.visible = showCount > 0;
    if (showCount > 0) {
      this.parcelBoxes[0].visible = showCount >= 1;
      this.parcelBoxes[1].visible = showCount >= 2;
      this.parcelBoxes[2].visible = showCount >= 3;
      const shake = state.cargoShake;
      const sx = shake > 0.01 ? Math.sin(this.time * 44) * 0.025 * shake : 0;
      const sy = state.cargoLiftY * 0.8 + (shake > 0.01 ? Math.cos(this.time * 52) * 0.015 * shake : 0);
      this.rackCargoPivot.position.set(sx, 0.74 + sy, -0.58);
      this.rackCargoPivot.rotation.z = THREE.MathUtils.clamp(state.boxSway, -0.4, 0.4);
    }
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}

/**
 * tier_2_moto — Stylized Vietnamese delivery motorbike (Xe máy giao hàng).
 * Merged by material per articulated pivot (~19 draw calls total).
 */
export class MotorbikeRig implements VehicleRig {
  readonly kind: VehicleKind = 'moto';
  readonly group = new THREE.Group();

  private readonly tiltPivot = new THREE.Group();
  private readonly steerPivot = new THREE.Group();
  private readonly frontWheel: THREE.Group;
  private readonly rearWheel: THREE.Group;
  private readonly deliveryBoxPivot = new THREE.Group();
  private readonly parcelStackRoot: THREE.Group;
  private readonly parcelBoxes: THREE.Mesh[];
  private readonly tailLightMat: THREE.MeshStandardMaterial;
  private readonly contactShadow: THREE.Mesh;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private time = 0;

  constructor() {
    this.group.name = 'Vehicle_Motorbike';
    this.group.add(this.tiltPivot);

    const matIvory = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#f2e8d7', roughness: 0.42, metalness: 0.08 }),
    );
    const matCoral = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#df6b4e', roughness: 0.48, metalness: 0.06 }),
    );
    const matDarkMetal = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#39373d', roughness: 0.62, metalness: 0.22 }),
    );
    const matChrome = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#d7d1c7', roughness: 0.28, metalness: 0.25 }),
    );
    const matTire = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#2b292e', roughness: 0.9, metalness: 0.04 }),
    );
    const matSeat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#5b4336', roughness: 0.8, metalness: 0.02 }),
    );
    const matHeadlight = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fff5dd',
        emissive: '#ffcf80',
        emissiveIntensity: 0.85,
        roughness: 0.25,
      }),
    );
    this.tailLightMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#c94335',
        emissive: '#df4a36',
        emissiveIntensity: 0.35,
        roughness: 0.35,
      }),
    );
    const matCardboard = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#d7b58a', roughness: 0.86, metalness: 0.0 }),
    );

    // Chunky motorbike wheels (radius 0.30m)
    this.rearWheel = buildSpokedWheel(0.30, 0.075, matTire, matChrome, this.geometries);
    this.rearWheel.position.set(0, 0.30, -0.64);
    this.tiltPivot.add(this.rearWheel);

    // Steering assembly
    this.steerPivot.position.set(0, 0.86, 0.56);
    this.tiltPivot.add(this.steerPivot);

    this.frontWheel = buildSpokedWheel(0.30, 0.072, matTire, matChrome, this.geometries);
    this.frontWheel.position.set(0, -0.56, 0.14);
    this.steerPivot.add(this.frontWheel);

    // Merged chrome fork tubes + mirror stems
    addMergedMesh(
      this.steerPivot,
      [
        makeTubeGeo([-0.09, -0.56, 0.14], [-0.07, -0.06, 0.02], 0.024),
        makeTubeGeo([0.09, -0.56, 0.14], [0.07, -0.06, 0.02], 0.024),
        makeTubeGeo([-0.22, 0.15, -0.03], [-0.26, 0.30, -0.02], 0.009),
        makeTubeGeo([0.22, 0.15, -0.03], [0.26, 0.30, -0.02], 0.009),
      ],
      matChrome,
      this.geometries,
    );

    // Merged dark metal handlebar + twin round mirrors
    const mirrorL = new THREE.CylinderGeometry(0.05, 0.05, 0.018, 10);
    mirrorL.rotateX(Math.PI * 0.5);
    mirrorL.translate(-0.26, 0.31, -0.02);
    const mirrorR = new THREE.CylinderGeometry(0.05, 0.05, 0.018, 10);
    mirrorR.rotateX(Math.PI * 0.5);
    mirrorR.translate(0.26, 0.31, -0.02);
    addMergedMesh(
      this.steerPivot,
      [
        makeTubeGeo([-0.34, 0.14, -0.04], [0.34, 0.14, -0.04], 0.018),
        mirrorL,
        mirrorR,
      ],
      matDarkMetal,
      this.geometries,
    );

    // Merged rubber handlebar grips
    addMergedMesh(
      this.steerPivot,
      [
        makeTubeGeo([-0.36, 0.14, -0.045], [-0.24, 0.14, -0.04], 0.026),
        makeTubeGeo([0.36, 0.14, -0.045], [0.24, 0.14, -0.04], 0.026),
      ],
      matTire,
      this.geometries,
      false,
      false,
    );

    // Front mudguard, headlight nacelle & glowing round lamp
    const fenderGeo = this.trackGeo(new RoundedBoxGeometry(0.18, 0.08, 0.34, 2, 0.032));
    const fender = new THREE.Mesh(fenderGeo, matCoral);
    fender.position.set(0, -0.25, 0.14);
    fender.rotation.x = 0.25;
    fender.castShadow = true;
    this.steerPivot.add(fender);

    const headHousingGeo = this.trackGeo(new RoundedBoxGeometry(0.26, 0.18, 0.22, 2, 0.055));
    const headHousing = new THREE.Mesh(headHousingGeo, matIvory);
    headHousing.position.set(0, 0.14, 0.02);
    headHousing.castShadow = true;
    this.steerPivot.add(headHousing);

    const lampGeo = this.trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.05, 12));
    lampGeo.rotateX(Math.PI * 0.5);
    const lamp = new THREE.Mesh(lampGeo, matHeadlight);
    lamp.position.set(0, 0.14, 0.13);
    this.steerPivot.add(lamp);

    // Main chassis merged by material: Ivory (front shield + tail fairing)
    addMergedMesh(
      this.tiltPivot,
      [
        makeRoundedBoxGeo(0.46, 0.58, 0.18, 2, 0.06, [0, 0.54, 0.44], [-0.22, 0, 0]),
        makeRoundedBoxGeo(0.28, 0.16, 0.38, 2, 0.04, [0, 0.64, -0.64]),
      ],
      matIvory,
      this.geometries,
    );

    // Coral (front accent stripe + lower step-through chassis)
    addMergedMesh(
      this.tiltPivot,
      [
        makeRoundedBoxGeo(0.18, 0.46, 0.20, 2, 0.04, [0, 0.54, 0.45], [-0.22, 0, 0]),
        makeRoundedBoxGeo(0.32, 0.32, 1.02, 2, 0.07, [0, 0.46, -0.08]),
      ],
      matCoral,
      this.geometries,
    );

    // Dark metal (engine block + footpeg bar)
    addMergedMesh(
      this.tiltPivot,
      [
        makeRoundedBoxGeo(0.36, 0.24, 0.44, 2, 0.04, [0, 0.32, -0.05]),
        makeTubeGeo([-0.28, 0.26, 0.02], [0.28, 0.26, 0.02], 0.018),
      ],
      matDarkMetal,
      this.geometries,
    );

    // Chrome exhaust pipe
    addMergedMesh(
      this.tiltPivot,
      [makeTubeGeo([0.20, 0.24, -0.06], [0.22, 0.34, -0.78], 0.046)],
      matChrome,
      this.geometries,
    );

    // Cushioned bench seat & brake tail-light
    const seatGeo = this.trackGeo(new RoundedBoxGeometry(0.34, 0.13, 0.64, 2, 0.05));
    const seat = new THREE.Mesh(seatGeo, matSeat);
    seat.position.set(0, 0.74, -0.08);
    seat.castShadow = true;
    this.tiltPivot.add(seat);

    const brakeGeo = this.trackGeo(new RoundedBoxGeometry(0.14, 0.08, 0.05, 1, 0.02));
    const brakeLamp = new THREE.Mesh(brakeGeo, this.tailLightMat);
    brakeLamp.position.set(0, 0.64, -0.84);
    this.tiltPivot.add(brakeLamp);

    // Signature Rear Diliveri Delivery Box — physically sways on hard corners
    this.deliveryBoxPivot.position.set(0, 0.72, -0.66);
    this.tiltPivot.add(this.deliveryBoxPivot);

    const boxBodyGeo = this.trackGeo(new RoundedBoxGeometry(0.56, 0.48, 0.52, 2, 0.055));
    const boxBody = new THREE.Mesh(boxBodyGeo, matIvory);
    boxBody.position.set(0, 0.26, 0);
    boxBody.castShadow = true;
    boxBody.receiveShadow = true;
    this.deliveryBoxPivot.add(boxBody);

    const boxLidGeo = this.trackGeo(new RoundedBoxGeometry(0.59, 0.10, 0.55, 2, 0.035));
    const boxLid = new THREE.Mesh(boxLidGeo, matCoral);
    boxLid.position.set(0, 0.50, 0);
    boxLid.castShadow = true;
    this.deliveryBoxPivot.add(boxLid);

    // Parcel stack strapped atop delivery box when carrying orders
    const stack = buildParcelStack(matCardboard, matCoral, this.geometries);
    stack.root.position.set(0, 0.54, 0);
    stack.root.scale.setScalar(0.78);
    this.deliveryBoxPivot.add(stack.root);
    this.parcelStackRoot = stack.root;
    this.parcelBoxes = stack.boxes;

    // Ground contact shadow
    const shadowTex = createSoftRadialTexture(
      'rgba(44, 34, 28, 0.44)',
      'rgba(44, 34, 28, 0.18)',
      'rgba(44, 34, 28, 0.0)',
      32,
    );
    this.textures.push(shadowTex);
    const shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    const shadowGeo = this.trackGeo(new THREE.PlaneGeometry(1.15, 2.05));
    shadowGeo.rotateX(-Math.PI / 2);
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.y = 0.018;
    this.group.add(this.contactShadow);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  update(dt: number, state: VehicleVisualState): void {
    this.time += dt;
    this.group.position.set(state.x, state.y, state.z);
    _quat.setFromAxisAngle(_up, state.yaw);
    this.group.quaternion.copy(_quat);

    const parkedLean = state.mounted ? state.lean : 0.11;
    this.tiltPivot.rotation.set(-state.pitch, 0, parkedLean);
    this.steerPivot.rotation.y = state.steerAngle;

    this.frontWheel.rotation.x = state.wheelSpin;
    this.rearWheel.rotation.x = state.wheelSpin;

    this.tailLightMat.emissiveIntensity = state.mounted && state.braking ? 2.2 : 0.35;

    const shake = state.mounted ? state.cargoShake : 0;
    const sx = shake > 0.01 ? Math.sin(this.time * 48) * 0.032 * shake : 0;
    const sy = state.mounted
      ? state.cargoLiftY * 0.7 + (shake > 0.01 ? Math.cos(this.time * 54) * 0.018 * shake : 0)
      : 0;
    this.deliveryBoxPivot.position.set(sx, 0.72 + sy, -0.66);
    this.deliveryBoxPivot.rotation.z = state.mounted
      ? THREE.MathUtils.clamp(state.boxSway, -0.52, 0.52)
      : 0;

    const showCount = state.mounted ? state.parcelCount : 0;
    this.parcelStackRoot.visible = showCount > 0;
    if (showCount > 0) {
      this.parcelBoxes[0].visible = showCount >= 1;
      this.parcelBoxes[1].visible = showCount >= 2;
      this.parcelBoxes[2].visible = showCount >= 3;
    }
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}
