import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Helper: builds an outward-facing lofted surface from stacked horizontal rings.
 * Each ring evaluator returns { y, rx, rz, zOffset, deform?(angle) } at normalized t in [0..1] (bottom -> top).
 * UV: u = 0.5 at dead front (+Z), u = 0/1 at back (-Z); v = 0 at bottom, v = 1 at top.
 */
function buildLoftedSurface(
  radialSegs: number,
  heightSegs: number,
  evalRing: (
    t: number,
    angle: number,
  ) => { x: number; y: number; z: number; u?: number; v?: number },
  skinWeights?: (y: number, t: number) => [number, number, number, number], // [i0, i1, w0, w1]
): THREE.BufferGeometry {
  const cols = radialSegs + 1;
  const rows = heightSegs + 1;
  const vertCount = cols * rows;

  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const skinIdx = skinWeights ? new Uint16Array(vertCount * 4) : null;
  const skinW = skinWeights ? new Float32Array(vertCount * 4) : null;

  for (let i = 0; i < rows; i++) {
    const t = i / heightSegs;
    for (let j = 0; j < cols; j++) {
      const uFrac = j / radialSegs;
      // angle = -PI at j=0 (back -Z), 0 at j=radialSegs/2 (front +Z), +PI at j=radialSegs (back -Z)
      const angle = (uFrac - 0.5) * Math.PI * 2;
      const p = evalRing(t, angle);

      const idx = i * cols + j;
      positions[idx * 3 + 0] = p.x;
      positions[idx * 3 + 1] = p.y;
      positions[idx * 3 + 2] = p.z;

      uvs[idx * 2 + 0] = p.u ?? uFrac;
      uvs[idx * 2 + 1] = p.v ?? t;

      if (skinWeights && skinIdx && skinW) {
        const [b0, b1, w0, w1] = skinWeights(p.y, t);
        skinIdx[idx * 4 + 0] = b0;
        skinIdx[idx * 4 + 1] = b1;
        skinIdx[idx * 4 + 2] = 0;
        skinIdx[idx * 4 + 3] = 0;
        skinW[idx * 4 + 0] = w0;
        skinW[idx * 4 + 1] = w1;
        skinW[idx * 4 + 2] = 0;
        skinW[idx * 4 + 3] = 0;
      }
    }
  }

  for (let i = 0; i < heightSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (skinIdx && skinW) {
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIdx, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinW, 4));
  }
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth sculpted stylized egg-shaped head matching both Diliveri 3D model sheets:
 * - Soft rounded cranium, subtle gentle cheek fullness, softly tapered chin
 * - Precision cylindrical-front UVs (u = 0.5 at +Z) so dark eye band & smooth white lower mask
 *   render razor-sharp with ZERO protruding nose geometry!
 */
export function buildSculptedHeadGeo(): THREE.BufferGeometry {
  return buildLoftedSurface(36, 26, (t, angle) => {
    // Polar angle phi from bottom (PI) to top (0)
    const phi = (1 - t) * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    // Subtle organic jaw taper below equator & gentle cranium dome above
    const jawTaper = t < 0.48 ? 0.84 + 0.16 * smoothstep(0.08, 0.48, t) : 1.0;
    const cheekFullness = 1.0 + 0.03 * Math.exp(-Math.pow((t - 0.36) / 0.16, 2)) * Math.max(0, Math.cos(angle));
    const frontFlat = 1.0 - 0.045 * Math.pow(Math.max(0, Math.cos(angle)), 3) * Math.exp(-Math.pow((t - 0.5) / 0.22, 2));

    const rx = 0.194 * sinP * jawTaper * cheekFullness;
    const rz = 0.196 * sinP * jawTaper * frontFlat;
    const y = 0.218 + 0.208 * cosP;

    return {
      x: Math.sin(angle) * rx,
      y,
      z: Math.cos(angle) * rz,
      v: t,
    };
  });
}

/**
 * Sculpted 6-panel minimalist courier visor cap matching BOTH 3D Model Sheets:
 * Returns separate crown + curved crescent visor + top button geometries.
 */
export function buildVisorCapParts(): {
  crown: THREE.BufferGeometry;
  brim: THREE.BufferGeometry;
  button: THREE.BufferGeometry;
} {
  // 6-panel soft domed crown with subtle scalloped panel seam flutes
  const crown = buildLoftedSurface(42, 18, (t, angle) => {
    // t=0: snug headband rim; t=1: top crown apex
    let r: number;
    let y: number;
    if (t < 0.18) {
      const k = t / 0.18;
      r = 0.206 + 0.015 * Math.sin(k * Math.PI * 0.5);
      y = k * 0.032;
    } else {
      const k = (t - 0.18) / 0.82;
      const arch = Math.max(0, Math.cos(k * Math.PI * 0.5));
      r = 0.221 * Math.pow(arch, 0.72);
      y = 0.032 + 0.135 * Math.sin(k * Math.PI * 0.5);
    }

    // 6 soft panel seams indented subtly along dome
    const seamFactor =
      1.0 -
      0.014 *
        Math.pow(Math.max(0, Math.abs(Math.sin(angle * 3))), 0.35) *
        smoothstep(0.16, 0.4, t) *
        (1 - smoothstep(0.85, 1.0, t));
    const rx = r * 0.99 * seamFactor;
    const rz = r * 1.03 * seamFactor;

    return {
      x: Math.sin(angle) * rx,
      y,
      z: Math.cos(angle) * rz,
    };
  });

  // Curved crescent front visor brim extending smoothly forward over brow
  const radialSegs = 28;
  const depthSegs = 8;
  const cols = radialSegs + 1;
  const rows = depthSegs + 1;
  // Build top + bottom thickened visor shell
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const halfSpan = Math.PI * 0.44;
  const thickness = 0.015;

  const pushSurface = (isTop: boolean) => {
    const baseOffset = positions.length / 3;
    for (let i = 0; i < rows; i++) {
      const d = i / depthSegs; // 0 = inner headband root, 1 = front visor lip
      for (let j = 0; j < cols; j++) {
        const s = j / radialSegs; // 0..1 across left-to-right
        const a = (s - 0.5) * 2 * halfSpan;
        const edgeFade = Math.max(0, Math.cos((a / halfSpan) * Math.PI * 0.5));
        const reach = (0.015 + 0.108 * Math.pow(edgeFade, 0.72)) * d;
        const rBase = 0.206;
        const rx = rBase * 0.99 + reach * 0.92;
        const rz = rBase * 1.02 + reach * 1.15;

        const x = Math.sin(a) * rx;
        const z = Math.cos(a) * rz;
        // Graceful slight downward arch at tip + gentle center lift like a real cap brim
        const droop = -0.022 * d * d - 0.012 * (1 - edgeFade) * d;
        const y = droop + (isTop ? thickness * (1 - 0.35 * d) : -thickness * 0.25 * (1 - d));

        positions.push(x, y, z);
        uvs.push(s, d);
      }
    }
    for (let i = 0; i < depthSegs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = baseOffset + i * cols + j;
        const b = a + 1;
        const c = baseOffset + (i + 1) * cols + j;
        const d = c + 1;
        if (isTop) {
          indices.push(a, c, b, b, c, d);
        } else {
          indices.push(a, b, c, b, d, c);
        }
      }
    }
    return baseOffset;
  };

  const topOff = pushSurface(true);
  const botOff = pushSurface(false);

  // Stitch outer lip edge so visor brim has clean rounded thickness
  for (let j = 0; j < radialSegs; j++) {
    const t0 = topOff + depthSegs * cols + j;
    const t1 = t0 + 1;
    const b0 = botOff + depthSegs * cols + j;
    const b1 = b0 + 1;
    indices.push(t0, b0, t1, t1, b0, b1);
  }

  const brim = new THREE.BufferGeometry();
  brim.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  brim.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  brim.setIndex(indices);
  brim.computeVertexNormals();

  const button = new THREE.SphereGeometry(0.021, 14, 10);
  button.scale(1.0, 0.58, 1.0);
  button.translate(0, 0.168, 0);

  return { crown, brim, button };
}

/**
 * True organic curved & tapered 3D hair strand (soft lenticular cross-section curving smoothly along an arc).
 * Replaces stiff cones/capsules with studio-sculpted anime/vinyl hair locks!
 */
export function buildCurvedHairLockGeo(
  length: number,
  width: number,
  thickness: number,
  curveBack = 0.045,
  curveSide = 0.0,
): THREE.BufferGeometry {
  return buildLoftedSurface(14, 12, (t, angle) => {
    // t = 0: crisp sculpted pointed tip (bottom), t = 1: full root tucked under cap (top)
    const tipTaper = Math.pow(Math.max(0, t), 0.78);
    const rootEase = Math.sin(Math.pow(Math.max(0, t), 0.55) * Math.PI * 0.92);
    const profile = tipTaper * (0.28 + 0.72 * Math.max(0, rootEase));
    const rx = width * 0.5 * profile;
    const rz = thickness * 0.5 * profile;

    const inv = 1 - t; // 0 at root, 1 at tip
    const y = -inv * length;
    const zCurve = -curveBack * inv * inv;
    const xCurve = curveSide * inv * inv;

    return {
      x: xCurve + Math.sin(angle) * rx,
      y,
      z: zCurve + Math.cos(angle) * rz,
    };
  });
}

/**
 * Sculpted twisted braided bun + neat twin-loop coral bow for Female Courier (Image 2).
 */
export function buildBraidedBunParts(): {
  hairBun: THREE.BufferGeometry;
  ribbonBow: THREE.BufferGeometry;
} {
  // Sculpted plump twisted braid coil (torus deformed with 6 braided plait lobes around circumference)
  const majorSegs = 28;
  const minorSegs = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const R = 0.052;
  const rBase = 0.036;
  const cols = minorSegs + 1;
  const rows = majorSegs + 1;

  for (let i = 0; i < rows; i++) {
    const u = (i / majorSegs) * Math.PI * 2;
    for (let j = 0; j < cols; j++) {
      const v = (j / minorSegs) * Math.PI * 2;
      // Soft diagonal braided twist bump
      const braid = 1.0 + 0.16 * Math.sin(u * 6 + v * 2);
      const r = rBase * braid;
      const cx = (R + r * Math.cos(v)) * Math.cos(u);
      const cy = (R + r * Math.cos(v)) * Math.sin(u);
      const cz = r * Math.sin(v) * 0.92;
      positions.push(cz * 0.85, cy, cx);
      uvs.push(i / majorSegs, j / minorSegs);
    }
  }
  for (let i = 0; i < majorSegs; i++) {
    for (let j = 0; j < minorSegs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const hairBun = new THREE.BufferGeometry();
  hairBun.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  hairBun.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  hairBun.setIndex(indices);
  hairBun.computeVertexNormals();

  // Neat sculpted coral ribbon band wrapping bun root
  const ribbonBow = new THREE.TorusGeometry(0.056, 0.013, 10, 20);
  ribbonBow.rotateY(Math.PI / 2);

  return { hairBun, ribbonBow };
}

/**
 * Continuous sculpted A-line Coat (Female) or Relaxed Parka (Male) geometry.
 * Elliptical human ribcage/waist proportions + soft flared hem drapery ripples.
 * Local space: origin at chestPivot (y = 0 is waist, y = +0.40 is collar, y = -0.34 is hem).
 */
export function buildSculptedCoatGeo(variant: 'female' | 'male'): THREE.BufferGeometry {
  const isFemale = variant === 'female';
  const yMin = isFemale ? -0.34 : -0.31;
  const yMax = 0.40;

  return buildLoftedSurface(40, 24, (t, angle) => {
    const y = yMin + (yMax - yMin) * t;

    let rx: number;
    let rz: number;
    if (isFemale) {
      // Flared graceful A-line tunic coat (Image 2): wider flared skirt -> cinched belted waist -> fitted chest -> smooth shoulders
      if (t < 0.47) {
        const k = t / 0.47;
        rx = 0.285 - 0.088 * smoothstep(0, 1, k);
        rz = 0.245 - 0.078 * smoothstep(0, 1, k);
      } else if (t < 0.88) {
        const k = (t - 0.47) / 0.41;
        rx = 0.197 + 0.036 * Math.sin(k * Math.PI * 0.65);
        rz = 0.167 + 0.025 * Math.sin(k * Math.PI * 0.65);
      } else {
        const k = (t - 0.88) / 0.12;
        rx = 0.23 * (1 - 0.56 * k);
        rz = 0.188 * (1 - 0.54 * k);
      }
    } else {
      // Relaxed straight-flared cozy parka (Image 4): soft boxy drape, wider shoulders, gentle bottom curve
      if (t < 0.14) {
        const k = t / 0.14;
        rx = 0.258 + 0.012 * Math.sin(k * Math.PI * 0.5);
        rz = 0.215 + 0.01 * Math.sin(k * Math.PI * 0.5);
      } else if (t < 0.86) {
        const k = (t - 0.14) / 0.72;
        rx = 0.27 - 0.022 * Math.sin(k * Math.PI * 0.45);
        rz = 0.225 - 0.024 * Math.sin(k * Math.PI * 0.45);
      } else {
        const k = (t - 0.86) / 0.14;
        rx = 0.248 * (1 - 0.58 * k);
        rz = 0.201 * (1 - 0.56 * k);
      }
    }

    // Subtle organic lower-coat cloth wave ripples
    const drapeAmp = (1 - smoothstep(0.0, 0.5, t)) * (isFemale ? 0.012 : 0.008);
    const ripple = 1.0 + drapeAmp * Math.cos(angle * 6);

    return {
      x: Math.sin(angle) * rx * ripple,
      y,
      z: Math.cos(angle) * rz * ripple,
      v: t,
    };
  });
}

/**
 * Continuous vertex-weighted SkinnedMesh Sleeve from rounded shoulder cap seamlessly
 * through elbow down to a wide sculpted bell cuff (ZERO robot seam!).
 * Local rest space: shoulder joint at y = 0, elbow joint at y = -0.22, wrist at y = -0.44.
 */
export function buildSkinnedSleeveGeo(
  variant: 'female' | 'male',
  upperBoneIdx: number,
  lowerBoneIdx: number,
): THREE.BufferGeometry {
  const isFemale = variant === 'female';
  const yTop = 0.068;
  const yBot = -0.435;

  return buildLoftedSurface(
    24,
    24,
    (t, angle) => {
      // t = 0: wrist cuff rim (bottom), t = 1: shoulder cap crown (top)
      const y = yBot + (yTop - yBot) * t;

      let r: number;
      if (t > 0.84) {
        // Smooth rounded shoulder cap dome blending organically into torso
        const k = (t - 0.84) / 0.16;
        r = (isFemale ? 0.088 : 0.098) * Math.cos(k * Math.PI * 0.48);
      } else if (t < 0.22) {
        // Wide graceful flared bell cuff matching BOTH 3D Model Sheets!
        const k = 1 - t / 0.22; // 0 at upper cuff, 1 at wrist rim
        const baseR = isFemale ? 0.072 : 0.082;
        const flare = isFemale ? 0.036 : 0.032;
        // Tuck the very bottom ring slightly inward so cuff rim looks thick & plush
        const rimRoll = t < 0.04 ? (1 - t / 0.04) * 0.014 : 0;
        r = baseR + flare * Math.pow(k, 0.85) - rimRoll;
      } else {
        // Smooth gentle taper from upper arm to elbow
        const k = (t - 0.22) / 0.62;
        r = (isFemale ? 0.071 : 0.082) + (isFemale ? 0.017 : 0.016) * k;
      }

      return {
        x: Math.sin(angle) * r,
        y,
        z: Math.cos(angle) * r * 0.96,
        v: t,
      };
    },
    (y) => {
      // Smooth continuous blend across elbow at y = -0.22
      const wLower = 1 - smoothstep(-0.29, -0.15, y);
      const wUpper = 1 - wLower;
      return [upperBoneIdx, lowerBoneIdx, wUpper, wLower];
    },
  );
}

/**
 * Smooth sculpted stylized gloved hand (tapered wrist + curved palm + parted thumb + soft curved fingers).
 */
export function buildSculptedHandGeo(side: -1 | 1): {
  palm: THREE.BufferGeometry;
  thumb: THREE.BufferGeometry;
} {
  // Sculpted softly curved mitten/gloved palm tapering into rounded fingertips
  const palm = buildLoftedSurface(18, 14, (t, angle) => {
    const y = -0.115 + t * 0.135; // wrist at y=+0.02, fingertips at y=-0.115
    const tipCurve = t < 0.3 ? Math.sin((t / 0.3) * Math.PI * 0.5) : 1.0;
    const wristTaper = t > 0.78 ? 1 - 0.25 * ((t - 0.78) / 0.22) : 1.0;
    const rx = 0.04 * tipCurve * wristTaper;
    const rz = 0.024 * tipCurve * wristTaper;
    // Slight inward natural finger curl toward body
    const curlX = -side * 0.014 * Math.pow(1 - t, 1.8);
    return {
      x: curlX + Math.sin(angle) * rx,
      y,
      z: Math.cos(angle) * rz,
    };
  });

  const thumb = new THREE.CapsuleGeometry(0.013, 0.032, 6, 10);
  thumb.rotateZ(side * 0.52);
  thumb.rotateX(0.26);
  thumb.translate(-side * 0.034, -0.036, 0.018);

  return { palm, thumb };
}

/**
 * Continuous vertex-weighted SkinnedMesh Trouser Leg from hip seamlessly through knee down to boot top!
 * Local rest space: hip joint at y = 0, knee joint at y = -0.34, boot cuff at y = -0.62.
 * - Female (Image 2): smooth fitted charcoal trouser -> contoured shin-wrap calf (zero bulky torus rings!)
 * - Male (Image 4): relaxed softly-puffed cropped charcoal trousers -> pinched cuff -> slim charcoal ankle!
 */
export function buildSkinnedLegGeo(
  variant: 'female' | 'male',
  hipBoneIdx: number,
  kneeBoneIdx: number,
): THREE.BufferGeometry {
  const isFemale = variant === 'female';
  const yTop = 0.05;
  const yBot = -0.635;

  return buildLoftedSurface(
    24,
    28,
    (t, angle) => {
      const y = yBot + (yTop - yBot) * t;

      let r: number;
      if (isFemale) {
        // Fitted thigh (t=0.5..1) -> slight wrap step at t=0.44 -> slim contoured gaiter calf (t=0..0.44)
        if (t > 0.45) {
          const k = (t - 0.45) / 0.55;
          r = 0.072 + 0.036 * Math.pow(k, 0.78);
        } else {
          const k = t / 0.45;
          // Subtle sculpted fabric wrap undulation (clean, refined — never Michelin-man rings!)
          const wrapWave = 0.0032 * Math.sin(k * Math.PI * 12);
          r = 0.055 + 0.019 * k + wrapWave;
        }
      } else {
        // Male (Image 4): relaxed softly-puffed cropped trousers above t=0.28, cinching cleanly to slim dark ankle!
        if (t > 0.28) {
          const k = (t - 0.28) / 0.72;
          // Soft balloon puff near knee/lower-thigh (t ~ 0.42), tapering into cuffed hem at t = 0.28
          const puff = 0.022 * Math.sin(Math.pow(k, 0.65) * Math.PI);
          const cuffPinch = smoothstep(0.28, 0.36, t);
          r = 0.058 + (0.044 + puff) * cuffPinch;
        } else {
          // Slim exposed matte charcoal ankle entering the Grav-Ready Boot!
          r = 0.051 + 0.005 * (t / 0.28);
        }
      }

      return {
        x: Math.sin(angle) * r,
        y,
        z: Math.cos(angle) * r * 1.03,
        v: t,
      };
    },
    (y) => {
      const wKnee = 1 - smoothstep(-0.42, -0.26, y);
      const wHip = 1 - wKnee;
      return [hipBoneIdx, kneeBoneIdx, wHip, wKnee];
    },
  );
}

/**
 * Sculpted Grav-Ready Boot matching BOTH 3D Model Sheets:
 * Smooth flared ankle cuff, curved sculpted instep/vamp, sleek rounded toe box, and thin cream sole rim!
 * Local space: ankle pivot at y = 0, sole bottom at y = -0.115.
 */
export function buildSculptedBootParts(): {
  upper: THREE.BufferGeometry;
  sole: THREE.BufferGeometry;
} {
  // Continuous sculpted boot upper (flared ankle collar -> curved vamp -> rounded forward toe box)
  const upper = buildLoftedSurface(26, 18, (t, angle) => {
    // t = 0: bottom welt above sole (y = -0.095), t = 1: flared ankle collar top (y = +0.095)
    const y = -0.095 + t * 0.19;
    const isFront = Math.max(0, Math.cos(angle));

    // Toe extends smoothly forward along +Z in the lower half (t < 0.52)
    const toeFactor = Math.pow(1 - smoothstep(0.0, 0.56, t), 1.35);
    const toeExtend = 0.115 * toeFactor * Math.pow(isFront, 1.3);

    // Subtle ankle cuff collar flare near top (t > 0.72)
    const collarFlare = 0.014 * smoothstep(0.7, 0.96, t);
    const baseRx = 0.068 + 0.012 * (1 - t) + collarFlare;
    const baseRz = 0.074 + 0.01 * (1 - t) + collarFlare;

    // Slight top inward lip roll
    const lipTuck = t > 0.94 ? (t - 0.94) / 0.06 * 0.008 : 0;

    return {
      x: Math.sin(angle) * (baseRx - lipTuck),
      y,
      z: Math.cos(angle) * (baseRz - lipTuck) + toeExtend,
      v: t,
    };
  });

  // Thin crisp warm-cream Grav-Ready sole rim wrapping cleanly around the boot footprint
  const sole = buildLoftedSurface(26, 6, (t, angle) => {
    const y = -0.118 + t * 0.028;
    const isFront = Math.max(0, Math.cos(angle));
    const toeExtend = 0.122 * Math.pow(isFront, 1.3);
    const bevel = Math.sin(t * Math.PI) * 0.005;
    const rx = 0.083 + bevel;
    const rz = 0.087 + bevel;
    return {
      x: Math.sin(angle) * rx,
      y,
      z: Math.cos(angle) * rz + toeExtend,
    };
  });

  return { upper, sole };
}

/**
 * Organic folded & softly pleated Scarf Cowl wrapping around the neck/collar
 * (replaces rigid dual donuts with sculpted cozy wrapped cloth drapery!).
 */
export function buildOrganicScarfCowlGeo(): THREE.BufferGeometry {
  const majorSegs = 40;
  const minorSegs = 16;
  const cols = minorSegs + 1;
  const rows = majorSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < rows; i++) {
    // Seam strictly at the back (-Z, u = PI -> 3*PI) with integer harmonics for 100% seamless front cloth folds!
    const u = Math.PI + (i / majorSegs) * Math.PI * 2;
    const frontDrop = -0.032 * Math.cos(u);
    const wrapWave = 0.012 * Math.sin(u * 2 + 0.4) + 0.006 * Math.cos(u * 3 - 0.3);
    const R = 0.168 + 0.014 * Math.cos(u) + 0.008 * Math.sin(u * 2);

    for (let j = 0; j < cols; j++) {
      const v = (j / minorSegs) * Math.PI * 2;
      // Integer harmonics in both u and v guarantee zero seam discontinuity!
      const fold = 1.0 + 0.11 * Math.sin(v * 2 + u * 2) + 0.055 * Math.cos(v * 3 - u);
      const tubeRx = 0.056 * fold;
      const tubeRy = 0.078 * fold;

      const radial = R + tubeRx * Math.cos(v);
      const x = Math.sin(u) * radial * 1.04;
      const z = Math.cos(u) * radial * 0.95;
      const y = frontDrop + wrapWave + tubeRy * Math.sin(v);

      positions.push(x, y, z);
      uvs.push(i / majorSegs, j / minorSegs);
    }
  }

  for (let i = 0; i < majorSegs; i++) {
    for (let j = 0; j < minorSegs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Gently cambered curved Feather Wing surface for Glide Mode (both sheets!).
 * side = -1 (left wing) or +1 (right wing). Root at origin, tips sweeping out & up.
 */
export function buildGlideWingGeo(side: -1 | 1): THREE.BufferGeometry {
  const segX = 12;
  const segY = 6;
  const cols = segX + 1;
  const rows = segY + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const span = 0.96;
  const chord = 0.72;

  for (let i = 0; i < rows; i++) {
    const v = i / segY; // 0 = bottom trailing edge, 1 = top leading edge
    for (let j = 0; j < cols; j++) {
      const u = j / segX; // 0 = root near scarf collar, 1 = glowing wingtip
      const x = side * u * span;
      // Graceful upward & backward aerodynamic sweep like Sky / Diliveri Glide Mode!
      const y = (v - 0.38) * chord + 0.24 * Math.pow(u, 1.45);
      const z = -0.18 * Math.pow(u, 1.35) - 0.06 * Math.sin(v * Math.PI) * u;

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < segY; i++) {
    for (let j = 0; j < segX; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      if (side > 0) {
        indices.push(a, b, c, b, d, c);
      } else {
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Exact sculpted Ivory Magnetic Parcel Pack matching BOTH Back Views (Images 2 & 4).
 */
export function buildMagneticPackParts(): {
  shell: THREE.BufferGeometry;
  straps: THREE.BufferGeometry;
  clasp: THREE.BufferGeometry;
} {
  const shell = new RoundedBoxGeometry(0.36, 0.34, 0.175, 4, 0.036);
  // Two sleek vertical beige harness bands hugging the pack shell
  const straps = new RoundedBoxGeometry(0.044, 0.352, 0.186, 2, 0.008);
  const clasp = new RoundedBoxGeometry(0.066, 0.078, 0.026, 2, 0.007);
  return { shell, straps, clasp };
}
