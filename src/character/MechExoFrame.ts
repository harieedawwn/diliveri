import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dampScalar } from '../runner/core/math';

const _jetCool = new THREE.Color('#ff8c38');
const _jetHot = new THREE.Color('#ff3d14');
const _jetBurst = new THREE.Color('#ffe08c');
const _tmpColor = new THREE.Color();
const _tmpQuat = new THREE.Quaternion();

export interface MechBoneAnchors {
  chestPivot: THREE.Group;
  pelvisPivot: THREE.Group;
  leftShoulderBone: THREE.Bone;
  leftElbowBone: THREE.Bone;
  rightShoulderBone: THREE.Bone;
  rightElbowBone: THREE.Bone;
  leftHipBone: THREE.Bone;
  leftKneeBone: THREE.Bone;
  leftAnklePivot: THREE.Group;
  rightHipBone: THREE.Bone;
  rightKneeBone: THREE.Bone;
  rightAnklePivot: THREE.Group;
}

/**
 * Jointed mechanical exo-frame & twin heat-jet wings for tier_5_mech.
 * - Stylized Diliveri palette: warm ivory armor plates, charcoal-slate hydraulics,
 *   coral-terracotta industrial accents, and glowing heat-core nozzles.
 * - Strictly mechanical (beveled rigid airfoils, turbine pods, hydraulic pistons) —
 *   unmistakably opposite to tier_6_bio's soft feathered wings.
 * - Merges static sub-parts per limb pivot so the entire exo-frame costs ~8 draw calls
 *   when equipped and 0 draw calls when hidden.
 */
export class MechExoFrame {
  private attachedGroups: THREE.Group[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  private torsoGroup = new THREE.Group();
  private leftWingPivot = new THREE.Group();
  private rightWingPivot = new THREE.Group();
  private leftRadiatorFlap = new THREE.Group();
  private rightRadiatorFlap = new THREE.Group();
  private leftNozzleNode = new THREE.Object3D();
  private rightNozzleNode = new THREE.Object3D();

  private matJetGlow: THREE.MeshStandardMaterial;
  private matHeatVents: THREE.MeshStandardMaterial;

  private wingSpreadSmoothed = 0.14;
  private flapVentSmoothed = 0;
  private pulseClock = 0;

  constructor(anchors: MechBoneAnchors) {
    const matArmorIvory = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#ece3d3', roughness: 0.56, metalness: 0.18 }),
    );
    const matFrameSteel = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#434950', roughness: 0.44, metalness: 0.58 }),
    );
    const matPistonSteel = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#9c9c99', roughness: 0.3, metalness: 0.72 }),
    );
    const matAccentCoral = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#df6b4e', roughness: 0.52, metalness: 0.2 }),
    );
    this.matJetGlow = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffcf88',
        emissive: '#ff8c38',
        emissiveIntensity: 0.85,
        roughness: 0.22,
        metalness: 0.1,
        toneMapped: false,
      }),
    );
    this.matHeatVents = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#5a3d34',
        emissive: '#ff5218',
        emissiveIntensity: 0.1,
        roughness: 0.35,
        metalness: 0.4,
        toneMapped: false,
      }),
    );

    // 1. Torso Harness, Shoulder Pauldrons & Heavy Dorsal Jet Spine (on chestPivot)
    this.torsoGroup.name = 'MechTorsoExo';
    this.addBox(this.torsoGroup, 0, 0.18, -0.22, 0.36, 0.42, 0.22, 0.04, matFrameSteel);
    this.addBox(this.torsoGroup, 0, 0.22, -0.29, 0.28, 0.3, 0.14, 0.035, matArmorIvory);
    this.addBox(this.torsoGroup, 0, 0.34, -0.32, 0.24, 0.08, 0.1, 0.02, matAccentCoral);
    // Chest harness collar struts wrapping forward over shoulders
    for (const side of [-1, 1]) {
      this.addBox(this.torsoGroup, side * 0.21, 0.33, -0.05, 0.1, 0.09, 0.36, 0.025, matFrameSteel);
      this.addBox(this.torsoGroup, side * 0.27, 0.31, -0.02, 0.15, 0.12, 0.22, 0.03, matArmorIvory, 0, 0, side * -0.22);
      this.addBox(this.torsoGroup, side * 0.29, 0.34, -0.02, 0.06, 0.04, 0.19, 0.015, matAccentCoral, 0, 0, side * -0.22);
      // Heavy piston bars linking back harness down to waist
      this.addCyl(this.torsoGroup, side * 0.15, 0.04, -0.24, 0.024, 0.028, 0.24, matPistonSteel);
      // Central glowing dorsal heat core slit
      this.addBox(this.torsoGroup, side * 0.075, 0.21, -0.365, 0.036, 0.18, 0.024, 0.008, this.matHeatVents);
    }
    this.bakeGroup(this.torsoGroup);
    anchors.chestPivot.add(this.torsoGroup);
    this.attachedGroups.push(this.torsoGroup);

    // Articulated cooling radiator louver flaps on the dorsal core (flare open as heat rises!)
    const buildRadiatorFlap = (side: -1 | 1, pivot: THREE.Group) => {
      pivot.position.set(side * 0.14, 0.24, -0.34);
      this.addBox(pivot, side * 0.05, 0, -0.02, 0.12, 0.24, 0.03, 0.01, matFrameSteel);
      this.addBox(pivot, side * 0.055, 0, -0.038, 0.09, 0.19, 0.018, 0.006, this.matHeatVents);
      this.bakeGroup(pivot);
      this.torsoGroup.add(pivot);
    };
    buildRadiatorFlap(-1, this.leftRadiatorFlap);
    buildRadiatorFlap(1, this.rightRadiatorFlap);

    // 2. Twin Mechanical Heat-Jet Wings (strictly mechanical rigid airfoils + thruster pods)
    const buildMechWing = (side: -1 | 1, pivot: THREE.Group, nozzleNode: THREE.Object3D) => {
      pivot.position.set(side * 0.17, 0.27, -0.26);

      // Heavy hinge knuckle
      this.addCyl(pivot, side * 0.04, 0, 0, 0.06, 0.06, 0.12, matFrameSteel, Math.PI * 0.5, 0);
      // Main inner mechanical airfoil spar
      this.addBox(pivot, side * 0.34, 0.04, -0.04, 0.56, 0.08, 0.26, 0.02, matArmorIvory, 0, side * -0.14, side * 0.1);
      // Outer swept steel winglet blade
      this.addBox(pivot, side * 0.78, 0.11, -0.14, 0.5, 0.06, 0.2, 0.015, matFrameSteel, 0, side * -0.28, side * 0.16);
      // Coral leading-edge warning stripe
      this.addBox(pivot, side * 0.54, 0.08, 0.04, 0.62, 0.045, 0.055, 0.012, matAccentCoral, 0, side * -0.2, side * 0.12);
      // Hydraulic actuator rod bracing the airfoil
      this.addCyl(pivot, side * 0.26, -0.05, -0.05, 0.02, 0.02, 0.38, matPistonSteel, 0, side * 1.25);

      // Underslung cylindrical Heat-Jet Thruster Pod + glowing nozzle interior!
      this.addCyl(pivot, side * 0.38, -0.1, -0.08, 0.105, 0.125, 0.44, matFrameSteel, Math.PI * 0.5, 0);
      this.addCyl(pivot, side * 0.38, -0.1, 0.06, 0.115, 0.115, 0.12, matAccentCoral, Math.PI * 0.5, 0);
      // Glowing inner turbine throat & exhaust ring (drives diegetic heat/thrust readability!)
      this.addCyl(pivot, side * 0.38, -0.1, -0.305, 0.088, 0.095, 0.06, this.matJetGlow, Math.PI * 0.5, 0);
      // Secondary outer micro-thruster pod on wingtip
      this.addCyl(pivot, side * 0.78, 0.03, -0.18, 0.058, 0.068, 0.28, matFrameSteel, Math.PI * 0.5, 0);
      this.addCyl(pivot, side * 0.78, 0.03, -0.325, 0.048, 0.052, 0.05, this.matJetGlow, Math.PI * 0.5, 0);

      this.bakeGroup(pivot);

      // Exact nozzle exhaust anchor point for MechJetFX plumes
      nozzleNode.position.set(side * 0.38, -0.1, -0.36);
      pivot.add(nozzleNode);

      anchors.chestPivot.add(pivot);
      this.attachedGroups.push(pivot);
    };
    buildMechWing(-1, this.leftWingPivot, this.leftNozzleNode);
    buildMechWing(1, this.rightWingPivot, this.rightNozzleNode);

    // 3. Pelvis Stabilizer Belt (on pelvisPivot)
    const pelvisExo = new THREE.Group();
    this.addBox(pelvisExo, 0, 0.02, -0.01, 0.4, 0.11, 0.31, 0.03, matFrameSteel);
    for (const side of [-1, 1]) {
      this.addCyl(pelvisExo, side * 0.22, 0.0, 0, 0.055, 0.055, 0.08, matAccentCoral, 0, Math.PI * 0.5);
    }
    this.bakeGroup(pelvisExo);
    anchors.pelvisPivot.add(pelvisExo);
    this.attachedGroups.push(pelvisExo);

    // 4. Jointed Arm Exo-Struts (on shoulder & elbow bones)
    const buildArmStruts = (side: -1 | 1, shBone: THREE.Bone, elBone: THREE.Bone) => {
      const upper = new THREE.Group();
      this.addBox(upper, side * 0.07, -0.14, 0, 0.05, 0.24, 0.08, 0.015, matFrameSteel);
      this.addCyl(upper, side * 0.095, -0.14, -0.02, 0.016, 0.016, 0.22, matPistonSteel);
      this.bakeGroup(upper);
      shBone.add(upper);
      this.attachedGroups.push(upper);

      const fore = new THREE.Group();
      this.addBox(fore, side * 0.06, -0.12, 0, 0.075, 0.2, 0.1, 0.02, matArmorIvory);
      this.addBox(fore, side * 0.07, -0.18, 0, 0.082, 0.055, 0.105, 0.012, matAccentCoral);
      this.bakeGroup(fore);
      elBone.add(fore);
      this.attachedGroups.push(fore);
    };
    buildArmStruts(-1, anchors.leftShoulderBone, anchors.leftElbowBone);
    buildArmStruts(1, anchors.rightShoulderBone, anchors.rightElbowBone);

    // 5. Heavy Jointed Leg Exo-Struts & Hydraulic Stomp Boots (on hip, knee & ankle)
    const buildLegStruts = (
      side: -1 | 1,
      hipBone: THREE.Bone,
      kneeBone: THREE.Bone,
      anklePivot: THREE.Group,
    ) => {
      const thigh = new THREE.Group();
      this.addBox(thigh, side * 0.09, -0.16, 0.01, 0.065, 0.28, 0.12, 0.02, matFrameSteel);
      this.addCyl(thigh, side * 0.115, -0.16, -0.03, 0.02, 0.02, 0.26, matPistonSteel);
      this.bakeGroup(thigh);
      hipBone.add(thigh);
      this.attachedGroups.push(thigh);

      const shin = new THREE.Group();
      // Knee armor guard & hydraulic shin piston
      this.addBox(shin, 0, -0.02, 0.095, 0.13, 0.11, 0.08, 0.025, matArmorIvory);
      this.addCyl(shin, side * 0.095, -0.02, 0, 0.048, 0.048, 0.06, matAccentCoral, 0, Math.PI * 0.5);
      this.addBox(shin, side * 0.085, -0.18, -0.01, 0.06, 0.28, 0.12, 0.02, matFrameSteel);
      this.addCyl(shin, side * 0.09, -0.18, -0.07, 0.02, 0.02, 0.26, matPistonSteel);
      this.bakeGroup(shin);
      kneeBone.add(shin);
      this.attachedGroups.push(shin);

      // Broad armored stabilizer clamp around the boot sole
      const foot = new THREE.Group();
      this.addBox(foot, 0, -0.05, 0.055, 0.175, 0.085, 0.28, 0.025, matFrameSteel);
      this.addBox(foot, 0, -0.02, 0.12, 0.16, 0.055, 0.11, 0.018, matArmorIvory);
      this.addBox(foot, 0, -0.06, -0.075, 0.14, 0.065, 0.07, 0.015, matAccentCoral);
      this.bakeGroup(foot);
      anklePivot.add(foot);
      this.attachedGroups.push(foot);
    };
    buildLegStruts(-1, anchors.leftHipBone, anchors.leftKneeBone, anchors.leftAnklePivot);
    buildLegStruts(1, anchors.rightHipBone, anchors.rightKneeBone, anchors.rightAnklePivot);

    this.setVisible(false);
  }

  setVisible(visible: boolean): void {
    for (let i = 0; i < this.attachedGroups.length; i++) {
      this.attachedGroups[i].visible = visible;
    }
  }

  getNozzleWorldPositions(
    outLeft: THREE.Vector3,
    outRight: THREE.Vector3,
    outBackDir: THREE.Vector3,
  ): void {
    this.leftNozzleNode.getWorldPosition(outLeft);
    this.rightNozzleNode.getWorldPosition(outRight);
    this.torsoGroup.getWorldQuaternion(_tmpQuat);
    outBackDir.set(0, -0.15, -1).applyQuaternion(_tmpQuat).normalize();
  }

  update(
    dt: number,
    active: boolean,
    wingSpread: number,
    thrustLevel: number,
    heat: number,
    overheated: boolean,
    turnLag: number,
    burstPulse: number,
  ): void {
    this.setVisible(active);
    if (!active) return;

    this.pulseClock += dt;
    this.wingSpreadSmoothed = dampScalar(this.wingSpreadSmoothed, wingSpread, 8, dt);
    const targetFlap = overheated ? 1.0 : Math.min(1, heat * 1.15);
    this.flapVentSmoothed = dampScalar(this.flapVentSmoothed, targetFlap, 7, dt);

    // Fold wings tightly back on ground (sweep = 1.05 rad), spread wide in flight (sweep = 0.08 rad)
    const sp = Math.max(0, Math.min(1, this.wingSpreadSmoothed));
    const sweepBack = 1.08 * (1 - sp) + 0.08 * sp + thrustLevel * 0.16;
    const dihedral = 0.06 + sp * 0.14 - (overheated ? 0.16 : 0);
    // Jet pods pitch slightly downward during heavy climb bursts for visual vectoring
    const pitchTilt = -0.12 - thrustLevel * 0.24 + burstPulse * 0.12;
    const turnBias = Math.max(-0.22, Math.min(0.22, turnLag * 0.24));

    this.leftWingPivot.rotation.set(pitchTilt, sweepBack, -dihedral + turnBias);
    this.rightWingPivot.rotation.set(pitchTilt, -sweepBack, dihedral + turnBias);

    // Open dorsal radiator louvers as thruster core heats up
    const ventAngle = 0.06 + this.flapVentSmoothed * 0.72;
    this.leftRadiatorFlap.rotation.y = ventAngle;
    this.rightRadiatorFlap.rotation.y = -ventAngle;

    // Diegetic jet glow & radiator heat color (readable without any HUD gauge!)
    const h = Math.max(0, Math.min(1, heat));
    const overheatPulse = overheated ? 0.5 + 0.5 * Math.sin(this.pulseClock * 15) : 0;

    if (overheated) {
      this.matJetGlow.emissive.copy(_jetHot);
      this.matJetGlow.emissiveIntensity = 1.6 + overheatPulse * 1.9;
    } else if (thrustLevel > 0.1) {
      _tmpColor.copy(_jetCool).lerp(_jetBurst, Math.min(1, thrustLevel * 0.7 + burstPulse * 0.4));
      if (h > 0.55) _tmpColor.lerp(_jetHot, (h - 0.55) / 0.45);
      this.matJetGlow.emissive.copy(_tmpColor);
      this.matJetGlow.emissiveIntensity = 1.4 + thrustLevel * 1.9 + burstPulse * 1.2;
    } else {
      _tmpColor.copy(_jetCool).lerp(_jetHot, h);
      this.matJetGlow.emissive.copy(_tmpColor);
      this.matJetGlow.emissiveIntensity = 0.45 + h * 1.75;
    }

    this.matHeatVents.emissive.copy(_jetCool).lerp(_jetHot, Math.min(1, h * 1.2));
    this.matHeatVents.emissiveIntensity =
      0.08 + h * 1.85 + (overheated ? overheatPulse * 1.4 : 0);
  }

  private addBox(
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    radius: number,
    mat: THREE.Material,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    const r = Math.min(radius, w * 0.25, h * 0.25, d * 0.25);
    const g = new RoundedBoxGeometry(w, h, d, 2, r);
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }

  private addCyl(
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    rTop: number,
    rBot: number,
    h: number,
    mat: THREE.Material,
    rx = 0,
    rz = 0,
  ): void {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, 8);
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, 0, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }

  private bakeGroup(group: THREE.Group): void {
    const byMat = new Map<THREE.Material, THREE.Mesh[]>();
    for (const child of group.children) {
      if (child instanceof THREE.Mesh && !Array.isArray(child.material)) {
        const list = byMat.get(child.material) ?? [];
        list.push(child);
        byMat.set(child.material, list);
      }
    }

    for (const [mat, meshes] of byMat.entries()) {
      const parts: THREE.BufferGeometry[] = [];
      for (const m of meshes) {
        m.updateMatrix();
        const cloned = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        cloned.applyMatrix4(m.matrix);
        for (const key of Object.keys(cloned.attributes)) {
          if (key !== 'position' && key !== 'normal') {
            cloned.deleteAttribute(key);
          }
        }
        if (!cloned.getAttribute('normal')) cloned.computeVertexNormals();
        parts.push(cloned);
        m.geometry.dispose();
        group.remove(m);
      }
      const merged = mergeGeometries(parts, false);
      for (const p of parts) p.dispose();
      if (merged) {
        this.geometries.push(merged);
        const m = new THREE.Mesh(merged, mat);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
      }
    }
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
