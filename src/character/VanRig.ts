import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RoadsideIncidentType } from '../game/types';

function bakeGeo(
  raw: THREE.BufferGeometry,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  raw.dispose();
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  if (x !== 0 || y !== 0 || z !== 0) g.translate(x, y, z);
  g.deleteAttribute('uv');
  return g;
}

function mergeGroup(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (!merged) throw new Error('VanRig mergeGeometries failed');
  return merged;
}

export interface VanRigPose {
  wheelSpin: number;
  steerAngle: number;
  suspY: number;
  bodyRoll: number;
  bodyPitch: number;
  flipRoll: number;
  rearLift: number;
  wheelFL: number;
  wheelFR: number;
  wheelRL: number;
  wheelRR: number;
  /** 0 = doors closed, 1 = twin rear doors swung wide open (~110 deg) */
  doorsOpenAmount: number;
  /** True when the exterior steel locking bolt latch is slid into locked position */
  latchLocked: boolean;
  /** Active incident visuals inside rear cargo bay (readable purely visually) */
  incidentType: RoadsideIncidentType | null;
  crateShake: number;
  steamIntensity: number;
  crateHoverY: number;
  strapTension: number;
  /** Brief pat/vent/tug feedback pulse (0..1) */
  actionPulse: number;
  time: number;
  hasCargo: boolean;
}

export interface VanRigHandle {
  root: THREE.Group;
  update(pose: VanRigPose): void;
  dispose(): void;
}

/**
 * Stylized 3D enclosed delivery van (tier_3_van — Xe tải thùng kín).
 * Static same-material parts are merged so the entire van costs ~13 draw calls on phones.
 */
export function createVanRig(): VanRigHandle {
  const root = new THREE.Group();
  root.name = 'VanRig';

  const disposables: Array<{ dispose(): void }> = [];
  const track = <T extends { dispose(): void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // Shared stylized high-roughness PBR materials
  const ivoryMat = track(
    new THREE.MeshStandardMaterial({ color: '#f3eadb', roughness: 0.72, metalness: 0.04 }),
  );
  const boxMat = track(
    new THREE.MeshStandardMaterial({ color: '#ebe1d0', roughness: 0.76, metalness: 0.04 }),
  );
  const bayInteriorMat = track(
    new THREE.MeshStandardMaterial({ color: '#45484f', roughness: 0.9, metalness: 0.08 }),
  );
  const coralMat = track(
    new THREE.MeshStandardMaterial({ color: '#df6b4e', roughness: 0.65, metalness: 0.06 }),
  );
  const slateMat = track(
    new THREE.MeshStandardMaterial({ color: '#393d45', roughness: 0.84, metalness: 0.16 }),
  );
  const steelMat = track(
    new THREE.MeshStandardMaterial({ color: '#8f98a3', roughness: 0.52, metalness: 0.45 }),
  );
  const glassMat = track(
    new THREE.MeshStandardMaterial({ color: '#4b5a69', roughness: 0.25, metalness: 0.18 }),
  );
  const tireMat = track(
    new THREE.MeshStandardMaterial({ color: '#2b2d32', roughness: 0.92, metalness: 0.04 }),
  );
  const rimMat = track(
    new THREE.MeshStandardMaterial({ color: '#d5cbb9', roughness: 0.58, metalness: 0.25 }),
  );
  const headlightMat = track(
    new THREE.MeshStandardMaterial({
      color: '#fff6df',
      emissive: '#ffd592',
      emissiveIntensity: 1.25,
      roughness: 0.3,
    }),
  );
  const tailMat = track(
    new THREE.MeshStandardMaterial({
      color: '#d95340',
      emissive: '#df5a42',
      emissiveIntensity: 0.75,
      roughness: 0.4,
    }),
  );
  const woodCrateMat = track(
    new THREE.MeshStandardMaterial({ color: '#ba8958', roughness: 0.88, metalness: 0.02 }),
  );
  const crateEyeMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ffdfae',
      emissive: '#ff7a4a',
      emissiveIntensity: 1.8,
      roughness: 0.25,
    }),
  );
  const tankMat = track(
    new THREE.MeshStandardMaterial({
      color: '#638091',
      emissive: '#df5638',
      emissiveIntensity: 0.0,
      roughness: 0.55,
      metalness: 0.28,
    }),
  );
  const steamMat = track(
    new THREE.MeshBasicMaterial({
      color: '#fffaf2',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  const floatGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: '#d7edf5',
      emissive: '#89d0ea',
      emissiveIntensity: 1.45,
      roughness: 0.35,
    }),
  );
  const strapMat = track(
    new THREE.MeshStandardMaterial({ color: '#d67e42', roughness: 0.82, metalness: 0.06 }),
  );

  // Outer rollover pivot so the entire van (including wheels) flips & self-rights cleanly around its center
  const flipPivot = new THREE.Group();
  flipPivot.position.set(0, 0.95, 0);
  root.add(flipPivot);

  const groundPivot = new THREE.Group();
  groundPivot.position.set(0, -0.95, 0);
  flipPivot.add(groundPivot);

  // Soft grounding contact shadow under van chassis
  const shadowGeo = track(new THREE.CircleGeometry(2.55, 22));
  shadowGeo.scale(0.62, 1.18, 1);
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      color: '#251e18',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.03, -0.1);
  groundPivot.add(contactShadow);

  // --- Articulated 4-wheel assemblies (2 meshes/wheel instead of 3) ---
  const tireGeo = track(
    mergeGroup([
      bakeGeo(new THREE.CylinderGeometry(0.37, 0.37, 0.28, 16), 0, 0, 0, 0, 0, Math.PI / 2),
      bakeGeo(new THREE.BoxGeometry(0.31, 0.07, 0.26)),
    ]),
  );
  const hubGeo = track(new THREE.CylinderGeometry(0.19, 0.19, 0.3, 12));
  hubGeo.rotateZ(Math.PI / 2);

  interface WheelNode {
    steerPivot: THREE.Group;
    spinPivot: THREE.Group;
    baseY: number;
  }

  const makeWheel = (x: number, z: number): WheelNode => {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(x, 0.37, z);
    groundPivot.add(steerPivot);

    const spinPivot = new THREE.Group();
    steerPivot.add(spinPivot);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    spinPivot.add(tire);
    spinPivot.add(new THREE.Mesh(hubGeo, rimMat));

    return { steerPivot, spinPivot, baseY: 0.37 };
  };

  const wheelFL = makeWheel(-0.92, 1.54);
  const wheelFR = makeWheel(0.92, 1.54);
  const wheelRL = makeWheel(-0.92, -1.48);
  const wheelRR = makeWheel(0.92, -1.48);

  // --- Sprung Body Group (bounces, rolls in corners, pitches on throttle/brake) ---
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.56, 0);
  groundPivot.add(bodyGroup);

  // 1. Merged ivory cab + box roof (1 draw call)
  const ivoryBodyGeo = track(
    mergeGroup([
      bakeGeo(new RoundedBoxGeometry(1.94, 0.96, 1.58, 3, 0.14), 0, 0.56, 1.62),
      bakeGeo(new RoundedBoxGeometry(1.84, 0.88, 1.38, 3, 0.14), 0, 1.32, 1.52),
      bakeGeo(new RoundedBoxGeometry(2.08, 0.18, 3.2, 3, 0.07), 0, 2.04, -0.78),
    ]),
  );
  const ivoryBodyMesh = new THREE.Mesh(ivoryBodyGeo, ivoryMat);
  ivoryBodyMesh.castShadow = true;
  ivoryBodyMesh.receiveShadow = true;
  bodyGroup.add(ivoryBodyMesh);

  // 2. Merged box-ivory side walls (1 draw call)
  const boxWallsGeo = track(
    mergeGroup([
      bakeGeo(new RoundedBoxGeometry(0.14, 1.84, 3.16, 2, 0.04), -0.97, 1.12, -0.78),
      bakeGeo(new RoundedBoxGeometry(0.14, 1.84, 3.16, 2, 0.04), 0.97, 1.12, -0.78),
    ]),
  );
  const boxWallsMesh = new THREE.Mesh(boxWallsGeo, boxMat);
  boxWallsMesh.castShadow = true;
  boxWallsMesh.receiveShadow = true;
  bodyGroup.add(boxWallsMesh);

  // 3. Merged slate chassis, grille, mirrors & box subfloor (1 draw call)
  const slateBodyGeo = track(
    mergeGroup([
      bakeGeo(new RoundedBoxGeometry(1.88, 0.26, 4.72, 2, 0.06), 0, 0.04, 0.02),
      bakeGeo(new RoundedBoxGeometry(1.06, 0.28, 0.08, 2, 0.03), 0, 0.36, 2.41),
      bakeGeo(new RoundedBoxGeometry(0.12, 0.24, 0.16, 2, 0.03), -1.08, 1.24, 1.98),
      bakeGeo(new RoundedBoxGeometry(0.12, 0.24, 0.16, 2, 0.03), 1.08, 1.24, 1.98),
      bakeGeo(new RoundedBoxGeometry(2.04, 0.16, 3.16, 2, 0.04), 0, 0.18, -0.78),
    ]),
  );
  const slateBodyMesh = new THREE.Mesh(slateBodyGeo, slateMat);
  slateBodyMesh.castShadow = true;
  slateBodyMesh.receiveShadow = true;
  bodyGroup.add(slateBodyMesh);

  // 4. Merged coral Diliveri belt stripe (cab + cargo box, 1 draw call)
  const coralStripeGeo = track(
    mergeGroup([
      bakeGeo(new RoundedBoxGeometry(1.98, 0.16, 1.56, 2, 0.04), 0, 0.58, 1.64),
      bakeGeo(new THREE.BoxGeometry(2.1, 0.16, 2.98), 0, 0.62, -0.78),
    ]),
  );
  bodyGroup.add(new THREE.Mesh(coralStripeGeo, coralMat));

  // 5. Merged windshield & side windows (1 draw call)
  const glassGeo = track(
    mergeGroup([
      bakeGeo(new RoundedBoxGeometry(1.66, 0.58, 0.12, 2, 0.04), 0, 1.34, 2.18, -0.14),
      bakeGeo(new RoundedBoxGeometry(1.88, 0.48, 0.82, 2, 0.04), 0, 1.34, 1.52),
    ]),
  );
  bodyGroup.add(new THREE.Mesh(glassGeo, glassMat));

  // 6. Merged interior bulkhead & recessed bay floor (1 draw call)
  const bayInteriorGeo = track(
    mergeGroup([
      bakeGeo(new THREE.BoxGeometry(1.92, 1.84, 0.14), 0, 1.12, 0.74),
      bakeGeo(new THREE.BoxGeometry(1.82, 0.05, 3.04), 0, 0.27, -0.78),
    ]),
  );
  bodyGroup.add(new THREE.Mesh(bayInteriorGeo, bayInteriorMat));

  // 7. Merged warm headlights & interior ceiling dome lamp (1 draw call)
  const lightsGeo = track(
    mergeGroup([
      bakeGeo(new RoundedBoxGeometry(0.28, 0.2, 0.09, 2, 0.04), -0.68, 0.4, 2.41),
      bakeGeo(new RoundedBoxGeometry(0.28, 0.2, 0.09, 2, 0.04), 0.68, 0.4, 2.41),
      bakeGeo(new THREE.BoxGeometry(0.42, 0.07, 0.24), 0, 1.92, -1.45),
    ]),
  );
  bodyGroup.add(new THREE.Mesh(lightsGeo, headlightMat));

  // 8. Merged rear taillights (1 draw call)
  const tailGeo = track(
    mergeGroup([
      bakeGeo(new RoundedBoxGeometry(0.14, 0.24, 0.12, 2, 0.03), -0.94, 0.34, -2.35),
      bakeGeo(new RoundedBoxGeometry(0.14, 0.24, 0.12, 2, 0.03), 0.94, 0.34, -2.35),
    ]),
  );
  bodyGroup.add(new THREE.Mesh(tailGeo, tailMat));

  // --- Twin Hinged Rear Doors + Exterior Steel Locking Bolt Latch ---
  const doorGeo = track(new RoundedBoxGeometry(0.95, 1.72, 0.1, 2, 0.03));

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(-0.96, 1.12, -2.34);
  bodyGroup.add(leftDoorPivot);
  const leftDoorMesh = new THREE.Mesh(doorGeo, boxMat);
  leftDoorMesh.position.set(0.475, 0, 0);
  leftDoorMesh.castShadow = true;
  leftDoorPivot.add(leftDoorMesh);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(0.96, 1.12, -2.34);
  bodyGroup.add(rightDoorPivot);
  const rightDoorMesh = new THREE.Mesh(doorGeo, boxMat);
  rightDoorMesh.position.set(-0.475, 0, 0);
  rightDoorMesh.castShadow = true;
  rightDoorPivot.add(rightDoorMesh);

  // Heavy steel vertical latch rods + sliding horizontal bolt handle on right rear door
  const rodGeo = track(new THREE.CylinderGeometry(0.025, 0.025, 1.56, 8));
  const leftRod = new THREE.Mesh(rodGeo, steelMat);
  leftRod.position.set(0.84, 0, -0.07);
  leftDoorPivot.add(leftRod);

  const rightRod = new THREE.Mesh(rodGeo, steelMat);
  rightRod.position.set(-0.84, 0, -0.07);
  rightDoorPivot.add(rightRod);

  const latchBoltPivot = new THREE.Group();
  latchBoltPivot.position.set(-0.88, -0.06, -0.09);
  rightDoorPivot.add(latchBoltPivot);
  const latchBarGeo = track(new RoundedBoxGeometry(0.32, 0.08, 0.05, 2, 0.02));
  const latchBar = new THREE.Mesh(latchBarGeo, coralMat);
  latchBar.position.set(-0.08, 0, 0);
  latchBoltPivot.add(latchBar);

  // --- Interior Cargo Bay Props (mounted permanently, toggled via visible — zero popping!) ---
  const cargoBayGroup = new THREE.Group();
  cargoBayGroup.position.set(0, 0.3, -1.42);
  bodyGroup.add(cargoBayGroup);

  // Everyday stacked parcels toward front of bay (1 merged draw call when carrying orders)
  const backStackGroup = new THREE.Group();
  backStackGroup.position.set(0, 0, 0.92);
  cargoBayGroup.add(backStackGroup);
  const stackGeo = track(
    mergeGroup([
      bakeGeo(new RoundedBoxGeometry(0.54, 0.44, 0.54, 2, 0.05), -0.48, 0.22, 0.25),
      bakeGeo(new RoundedBoxGeometry(0.54, 0.44, 0.54, 2, 0.05), 0.46, 0.22, 0.18),
      bakeGeo(new RoundedBoxGeometry(0.44, 0.34, 0.44, 2, 0.04), -0.36, 0.62, 0.22),
    ]),
  );
  backStackGroup.add(new THREE.Mesh(stackGeo, woodCrateMat));

  // Incident Prop 1: Creature Crate ("Kiện gỗ mã 04" — rocks wildly + glowing eyes peering through slats!)
  const creatureGroup = new THREE.Group();
  creatureGroup.position.set(0, 0.44, -0.12);
  creatureGroup.visible = false;
  cargoBayGroup.add(creatureGroup);

  const bigCrateGeo = track(new RoundedBoxGeometry(0.96, 0.86, 0.9, 2, 0.06));
  creatureGroup.add(new THREE.Mesh(bigCrateGeo, woodCrateMat));
  // Dark viewing slit & two glowing eyes looking out toward the rear doors (-Z)
  const slitGeo = track(new THREE.BoxGeometry(0.68, 0.15, 0.06));
  const slit = new THREE.Mesh(slitGeo, tireMat);
  slit.position.set(0, 0.14, -0.44);
  creatureGroup.add(slit);
  const eyeGeo = track(new THREE.SphereGeometry(0.052, 8, 8));
  const eyeL = new THREE.Mesh(eyeGeo, crateEyeMat);
  eyeL.position.set(-0.14, 0.14, -0.46);
  const eyeR = new THREE.Mesh(eyeGeo, crateEyeMat);
  eyeR.position.set(0.14, 0.14, -0.46);
  creatureGroup.add(eyeL, eyeR);

  // Incident Prop 2: Hissing Pressure Canister ("Bình giữ lạnh công nghiệp" — red heat glow + spinning valve + steam!)
  const pressureGroup = new THREE.Group();
  pressureGroup.position.set(0, 0.48, -0.14);
  pressureGroup.visible = false;
  cargoBayGroup.add(pressureGroup);

  const tankBodyGeo = track(new THREE.CylinderGeometry(0.36, 0.38, 0.94, 14));
  const tankMesh = new THREE.Mesh(tankBodyGeo, tankMat);
  pressureGroup.add(tankMesh);
  const valveWheelGeo = track(new THREE.TorusGeometry(0.15, 0.032, 8, 16));
  const valveWheel = new THREE.Mesh(valveWheelGeo, coralMat);
  valveWheel.position.set(0, 0.18, -0.39);
  pressureGroup.add(valveWheel);

  // 6 pooled steam puff spheres (zero per-frame allocations!)
  const steamGeo = track(new THREE.SphereGeometry(0.14, 8, 8));
  const steamPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const puff = new THREE.Mesh(steamGeo, steamMat);
    puff.visible = false;
    pressureGroup.add(puff);
    steamPuffs.push(puff);
  }

  // Incident Prop 3: Floating Crate with Elastic Straps ("Rò lực nổi" — hovers toward roof until pulled down!)
  const floatGroup = new THREE.Group();
  floatGroup.position.set(0, 0, -0.14);
  floatGroup.visible = false;
  cargoBayGroup.add(floatGroup);

  const floatCratePivot = new THREE.Group();
  floatGroup.add(floatCratePivot);
  const floatBoxGeo = track(new RoundedBoxGeometry(0.84, 0.68, 0.78, 2, 0.07));
  floatCratePivot.add(new THREE.Mesh(floatBoxGeo, ivoryMat));
  const floatPadGeo = track(new THREE.BoxGeometry(0.76, 0.1, 0.7));
  const floatPad = new THREE.Mesh(floatPadGeo, floatGlowMat);
  floatPad.position.set(0, -0.34, 0);
  floatCratePivot.add(floatPad);

  // Twin anchor straps anchored to the bay floor stretching up to the hovering crate
  const strapGeo = track(new THREE.CylinderGeometry(0.026, 0.026, 1.0, 6));
  const strapL = new THREE.Mesh(strapGeo, strapMat);
  const strapR = new THREE.Mesh(strapGeo, strapMat);
  floatGroup.add(strapL, strapR);

  // External steam wisps visible leaking from closed rear door seam during pressure_pull while driving
  const seamSteamGroup = new THREE.Group();
  seamSteamGroup.position.set(0, 1.15, -2.44);
  seamSteamGroup.visible = false;
  bodyGroup.add(seamSteamGroup);
  const seamPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Mesh(steamGeo, steamMat);
    seamSteamGroup.add(sp);
    seamPuffs.push(sp);
  }

  return {
    root,
    update(pose: VanRigPose) {
      // Overall flip / auto-right roll
      flipPivot.rotation.z = pose.flipRoll;

      // Hide grounding shadow if van is upside down
      contactShadow.visible = Math.abs(pose.flipRoll) < 1.1;

      // Articulated 4-wheel spin, steering, and per-wheel bounce
      wheelFL.steerPivot.rotation.y = pose.steerAngle;
      wheelFR.steerPivot.rotation.y = pose.steerAngle;

      wheelFL.steerPivot.position.y = wheelFL.baseY + pose.wheelFL;
      wheelFR.steerPivot.position.y = wheelFR.baseY + pose.wheelFR;
      wheelRL.steerPivot.position.y = wheelRL.baseY + pose.wheelRL;
      wheelRR.steerPivot.position.y = wheelRR.baseY + pose.wheelRR;

      wheelFL.spinPivot.rotation.x = pose.wheelSpin;
      wheelFR.spinPivot.rotation.x = pose.wheelSpin;
      wheelRL.spinPivot.rotation.x = pose.wheelSpin;
      wheelRR.spinPivot.rotation.x = pose.wheelSpin;

      // Sprung chassis bounce, cornering body roll, acceleration/brake pitch, and float rear lift
      bodyGroup.position.y = 0.56 + pose.suspY + pose.rearLift * 0.25;
      bodyGroup.rotation.z = pose.bodyRoll;
      bodyGroup.rotation.x = -pose.bodyPitch;

      // Twin rear doors swing outward symmetrically (0 -> 112 deg)
      const doorAngle = pose.doorsOpenAmount * 1.95;
      leftDoorPivot.rotation.y = -doorAngle;
      rightDoorPivot.rotation.y = doorAngle;

      // Steel locking bolt latch rotates upright when unlocked, horizontal across seam when locked
      latchBoltPivot.rotation.z = pose.latchLocked && pose.doorsOpenAmount < 0.05 ? 0 : -1.15;

      // Interior cargo visibility
      backStackGroup.visible = pose.hasCargo;

      // 1. Creature crate animation
      const showCreature = pose.incidentType === 'creature_stall';
      creatureGroup.visible = showCreature;
      if (showCreature) {
        const shake = pose.crateShake;
        const patSquash = 1 - pose.actionPulse * 0.14;
        creatureGroup.position.x = Math.sin(pose.time * 24) * 0.085 * shake;
        creatureGroup.position.y = 0.44 + Math.abs(Math.sin(pose.time * 16)) * 0.11 * shake;
        creatureGroup.rotation.z = Math.sin(pose.time * 19) * 0.16 * shake;
        creatureGroup.rotation.x = Math.cos(pose.time * 14) * 0.07 * shake;
        creatureGroup.scale.set(1 + pose.actionPulse * 0.08, patSquash, 1 + pose.actionPulse * 0.08);
        crateEyeMat.emissiveIntensity = 0.35 + shake * 1.85;
      }

      // 2. Pressure canister & steam animation
      const showPressure = pose.incidentType === 'pressure_pull';
      pressureGroup.visible = showPressure;
      seamSteamGroup.visible = showPressure && pose.doorsOpenAmount < 0.35 && pose.steamIntensity > 0.08;
      if (showPressure) {
        const si = pose.steamIntensity;
        tankMat.emissiveIntensity = si * 1.35;
        valveWheel.rotation.z = pose.time * (2.5 + pose.actionPulse * 14.0);
        pressureGroup.position.x = Math.sin(pose.time * 32) * 0.025 * si;

        for (let i = 0; i < steamPuffs.length; i++) {
          const puff = steamPuffs[i];
          const activeSteam = si > 0.05 || pose.actionPulse > 0.05;
          puff.visible = activeSteam;
          if (!activeSteam) continue;
          const phase = (pose.time * 1.65 + i / steamPuffs.length) % 1;
          const boost = 1 + pose.actionPulse * 0.9;
          puff.position.set(
            Math.sin(i * 2.1 + pose.time * 4) * 0.22 * phase,
            0.22 + phase * 1.05,
            -0.44 - phase * 0.72 * boost,
          );
          const sc = (0.45 + phase * 1.35) * (0.45 + si * 0.75);
          puff.scale.setScalar(sc);
        }

        if (seamSteamGroup.visible) {
          for (let i = 0; i < seamPuffs.length; i++) {
            const sp = seamPuffs[i];
            const phase = (pose.time * 1.8 + i / seamPuffs.length) % 1;
            sp.position.set(
              Math.sin(i * 1.7 + pose.time * 5) * 0.16,
              phase * 0.85,
              -phase * 0.95,
            );
            sp.scale.setScalar((0.5 + phase * 1.1) * si);
          }
        }
      }

      // 3. Floating crate & stretching straps animation
      const showFloat = pose.incidentType === 'float_rollback';
      floatGroup.visible = showFloat;
      if (showFloat) {
        const hover = 0.36 + pose.crateHoverY + Math.sin(pose.time * 3.8) * 0.08 * (1 - pose.strapTension * 0.7);
        floatCratePivot.position.y = hover;
        floatCratePivot.rotation.z = Math.sin(pose.time * 2.6) * 0.12 * (1 - pose.strapTension * 0.8);
        floatCratePivot.rotation.x = Math.cos(pose.time * 2.1) * 0.08 * (1 - pose.strapTension * 0.8);
        floatGlowMat.emissiveIntensity = 0.35 + (1 - pose.strapTension) * 1.5;

        const strapLen = Math.max(0.18, hover - 0.18);
        strapL.position.set(-0.34, strapLen * 0.5, 0);
        strapL.scale.set(1, strapLen, 1);
        strapR.position.set(0.34, strapLen * 0.5, 0);
        strapR.scale.set(1, strapLen, 1);
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
