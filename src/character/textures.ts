import * as THREE from 'three';

export interface TextureBundle {
  albedo: THREE.CanvasTexture;
  bump?: THREE.CanvasTexture;
  emissive?: THREE.CanvasTexture;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy = 4,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
): void {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.quadraticCurveTo(cx, cy, cx + rx, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy + ry);
  ctx.quadraticCurveTo(cx, cy, cx - rx, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy - ry);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Seamless stylized Head + Contoured White Lower Mask texture (1024x512).
 * UV mapping: u = 0.5 is dead front (+Z), u = 0 & 1 are dead back (-Z).
 * v = 1 (canvas y = 0) is crown, v = 0 (canvas y = h) is chin/neck.
 * Produces the exact smooth dark matte upper face & seamless contoured V-mask
 * from both 3D model sheets — ZERO protruding nose ball!
 */
export function createHeadTextures(): TextureBundle {
  const w = 1024;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  const [bc, bCtx] = makeCanvas(w, h);

  // Dark matte charcoal head base (subtle warm-charcoal clay shading)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#3a3941');
  bg.addColorStop(0.5, '#33323a');
  bg.addColorStop(1, '#29282f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, w, h);

  // Sculpted white lower mask: sits cleanly over the lower front face (u in [0.27..0.73]),
  // curving gracefully upward in a soft arch over the nose bridge and wrapping neatly under the chin.
  const drawMaskPath = (target: CanvasRenderingContext2D, yOffset = 0) => {
    const cx = w * 0.5;
    const halfSpan = w * 0.225;
    const cheekY = h * 0.565 + yOffset;
    const bridgeY = h * 0.505 + yOffset;
    const jawY = h * 0.66 + yOffset;

    target.beginPath();
    target.moveTo(cx - halfSpan, cheekY);
    // Smooth curve across left cheek up to gentle nose-bridge arch
    target.bezierCurveTo(
      cx - halfSpan * 0.52,
      cheekY - 12,
      cx - halfSpan * 0.18,
      bridgeY,
      cx,
      bridgeY,
    );
    // Symmetrical curve across right cheek
    target.bezierCurveTo(
      cx + halfSpan * 0.18,
      bridgeY,
      cx + halfSpan * 0.52,
      cheekY - 12,
      cx + halfSpan,
      cheekY,
    );
    // Taper gently behind cheeks down toward chin/neck
    target.bezierCurveTo(
      cx + halfSpan * 0.96,
      jawY,
      cx + halfSpan * 0.72,
      h * 0.92,
      cx + halfSpan * 0.55,
      h,
    );
    target.lineTo(cx - halfSpan * 0.55, h);
    target.bezierCurveTo(
      cx - halfSpan * 0.72,
      h * 0.92,
      cx - halfSpan * 0.96,
      jawY,
      cx - halfSpan,
      cheekY,
    );
    target.closePath();
  };

  // Subtle AO shadow rim directly above mask upper edge
  ctx.save();
  ctx.strokeStyle = 'rgba(12, 11, 16, 0.55)';
  ctx.lineWidth = 10;
  drawMaskPath(ctx, -2);
  ctx.stroke();
  ctx.restore();

  // Warm ivory-white matte vinyl/fabric fill with soft 3D facial volume shading
  ctx.save();
  drawMaskPath(ctx, 0);
  const maskGrad = ctx.createRadialGradient(w * 0.5, h * 0.6, 18, w * 0.5, h * 0.68, w * 0.28);
  maskGrad.addColorStop(0, '#fbf8f2');
  maskGrad.addColorStop(0.55, '#f2ece2');
  maskGrad.addColorStop(1, '#d8d0c4');
  ctx.fillStyle = maskGrad;
  ctx.fill();

  // Delicate center vertical mask seam & gentle under-chin shadow
  ctx.clip();
  const chinShade = ctx.createLinearGradient(0, h * 0.72, 0, h);
  chinShade.addColorStop(0, 'rgba(150, 140, 130, 0)');
  chinShade.addColorStop(1, 'rgba(95, 86, 80, 0.34)');
  ctx.fillStyle = chinShade;
  ctx.fillRect(0, h * 0.72, w, h * 0.28);

  // Ultra-subtle stitched hem rim along top curve of mask
  ctx.strokeStyle = 'rgba(182, 173, 162, 0.55)';
  ctx.lineWidth = 3;
  drawMaskPath(ctx, 5);
  ctx.stroke();
  ctx.restore();

  // Raised fabric step in bump map so mask catches real grazing light cleanly!
  bCtx.save();
  drawMaskPath(bCtx, 0);
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fill();
  bCtx.strokeStyle = '#ffffff';
  bCtx.lineWidth = 5;
  bCtx.stroke();
  bCtx.restore();

  return {
    albedo: finalizeTexture(c, true),
    bump: finalizeTexture(bc, false),
  };
}

/**
 * Female Courier Sculpted Tunic Coat texture (1024x1024) faithful to Image 2 (Female 3D Model Sheet):
 * - Sage-teal coat body (#78a1a2)
 * - Crisp warm-ivory vertical lapel panels framing the front opening
 * - Warm sand-beige (#dac6aa) hem trim, vertical trim piping, and angled welt pockets
 * - Slim warm dark-brown waist belt with brushed steel rectangular buckle
 * - Soft baked cloth folds & ambient occlusion under scarf cowl & belt
 * UV: u = 0.5 is dead front (+Z), u = 0 & 1 are dead back (-Z).
 */
export function createFemaleCoatTextures(): TextureBundle {
  const w = 1024;
  const h = 1024;
  const [c, ctx] = makeCanvas(w, h);
  const [bc, bCtx] = makeCanvas(w, h);

  // Base sage-teal matte fabric
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0, '#80a9aa');
  baseGrad.addColorStop(0.5, '#769ea0');
  baseGrad.addColorStop(1, '#688f91');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Subtle vertical pleated drapery shading around the flared skirt
  for (let i = 0; i < 16; i++) {
    const px = (i / 16) * w;
    const pleat = ctx.createLinearGradient(px, 0, px + w / 16, 0);
    pleat.addColorStop(0, 'rgba(30, 52, 54, 0.0)');
    pleat.addColorStop(0.5, 'rgba(30, 52, 54, 0.08)');
    pleat.addColorStop(1, 'rgba(255, 255, 255, 0.04)');
    ctx.fillStyle = pleat;
    ctx.fillRect(px, h * 0.48, w / 16, h * 0.52);
  }

  // Front crisp vertical ivory panel framing the center coat opening (u = 0.435 .. 0.565)
  const cx = w * 0.5;
  const panelHalfW = w * 0.064;
  const trimW = 14;

  // Warm sand outer trim framing the ivory panel
  ctx.fillStyle = '#dac6aa';
  ctx.fillRect(cx - panelHalfW - trimW, 0, (panelHalfW + trimW) * 2, h * 0.94);

  // Warm ivory vertical front panels
  const ivoryGrad = ctx.createLinearGradient(0, 0, 0, h);
  ivoryGrad.addColorStop(0, '#f8f2e7');
  ivoryGrad.addColorStop(0.6, '#f1e9dc');
  ivoryGrad.addColorStop(1, '#e5dccb');
  ctx.fillStyle = ivoryGrad;
  ctx.fillRect(cx - panelHalfW, 0, panelHalfW * 2, h * 0.93);

  // Crisp center coat overlap slit (dark hairline shadow)
  ctx.fillStyle = '#47464e';
  ctx.fillRect(cx - 5, h * 0.04, 10, h * 0.92);
  ctx.fillStyle = '#dac6aa';
  ctx.fillRect(cx - 11, h * 0.04, 6, h * 0.9);
  ctx.fillRect(cx + 5, h * 0.04, 6, h * 0.9);

  // Bump ridge for center placket & piping
  bCtx.fillStyle = '#b4b4b4';
  bCtx.fillRect(cx - panelHalfW - trimW, 0, trimW, h * 0.94);
  bCtx.fillRect(cx + panelHalfW, 0, trimW, h * 0.94);
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(cx - 5, 0, 10, h);

  // Upper V-collar beige trim lines fanning cleanly toward shoulders
  ctx.strokeStyle = '#dac6aa';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(cx - panelHalfW - trimW * 0.5, h * 0.2);
  ctx.lineTo(cx - w * 0.16, h * 0.04);
  ctx.moveTo(cx + panelHalfW + trimW * 0.5, h * 0.2);
  ctx.lineTo(cx + w * 0.16, h * 0.04);
  ctx.stroke();

  // Angled sand-trimmed welt pockets on lower front skirt
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(cx + side * w * 0.125, h * 0.72);
    ctx.rotate(side * -0.26);
    ctx.fillStyle = 'rgba(35, 50, 52, 0.35)';
    ctx.fillRect(-46, 5, 92, 20);
    ctx.fillStyle = '#e3d3bc';
    ctx.fillRect(-46, -6, 92, 20);
    ctx.strokeStyle = '#bfa98d';
    ctx.lineWidth = 3;
    ctx.strokeRect(-46, -6, 92, 20);

    bCtx.save();
    bCtx.translate(cx + side * w * 0.125, h * 0.72);
    bCtx.rotate(side * -0.26);
    bCtx.fillStyle = '#d4d4d4';
    bCtx.fillRect(-46, -6, 92, 20);
    bCtx.restore();
    ctx.restore();
  }

  // Bottom warm sand-beige hem piping all around coat skirt
  ctx.fillStyle = '#dfd0b8';
  ctx.fillRect(0, h * 0.915, w, h * 0.085);
  ctx.fillStyle = 'rgba(72, 62, 52, 0.24)';
  ctx.fillRect(0, h * 0.91, w, 6);
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, h * 0.915, w, h * 0.085);

  // Slim warm dark-brown waist belt (baked AO shadow + crisp belt strap + buckle at front center)
  const beltY = h * 0.485;
  const beltH = 54;
  ctx.fillStyle = 'rgba(28, 22, 18, 0.28)';
  ctx.fillRect(0, beltY + beltH - 4, w, 16);
  ctx.fillStyle = 'rgba(28, 22, 18, 0.18)';
  ctx.fillRect(0, beltY - 10, w, 12);

  const beltGrad = ctx.createLinearGradient(0, beltY, 0, beltY + beltH);
  beltGrad.addColorStop(0, '#725847');
  beltGrad.addColorStop(0.5, '#5d4739');
  beltGrad.addColorStop(1, '#4a382d');
  ctx.fillStyle = beltGrad;
  ctx.fillRect(0, beltY, w, beltH);

  // Fine belt stitch lines
  ctx.strokeStyle = 'rgba(225, 205, 180, 0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(0, beltY + 9);
  ctx.lineTo(w, beltY + 9);
  ctx.moveTo(0, beltY + beltH - 9);
  ctx.lineTo(w, beltY + beltH - 9);
  ctx.stroke();
  ctx.setLineDash([]);

  // Brushed metallic rectangular waist buckle at front center
  ctx.fillStyle = '#8b8783';
  ctx.fillRect(cx - 34, beltY - 6, 68, beltH + 12);
  ctx.fillStyle = '#c9c4be';
  ctx.fillRect(cx - 28, beltY, 56, beltH);
  ctx.fillStyle = '#5a4437';
  ctx.fillRect(cx - 17, beltY + 10, 34, beltH - 20);
  ctx.fillStyle = '#c9c4be';
  ctx.fillRect(cx - 4, beltY + 6, 8, beltH - 12);

  bCtx.fillStyle = '#d8d8d8';
  bCtx.fillRect(0, beltY, w, beltH);
  bCtx.fillStyle = '#ffffff';
  bCtx.fillRect(cx - 34, beltY - 6, 68, beltH + 12);

  // Soft AO under scarf cowl near top of coat
  const topAo = ctx.createLinearGradient(0, 0, 0, h * 0.16);
  topAo.addColorStop(0, 'rgba(34, 30, 28, 0.34)');
  topAo.addColorStop(1, 'rgba(34, 30, 28, 0)');
  ctx.fillStyle = topAo;
  ctx.fillRect(0, 0, w, h * 0.16);

  return {
    albedo: finalizeTexture(c, true),
    bump: finalizeTexture(bc, false),
  };
}

/**
 * Male Courier Sculpted Ivory & Terracotta Parka texture (1024x1024) faithful to Image 4 (Male 3D Model Sheet):
 * - Warm ivory-cream matte parka (#f2ece0)
 * - Soft dusty-terracotta/coral shoulder yoke & front V-chevron (#cb937d)
 * - Center dark charcoal inner placket (#44454d) with GLOWING golden 4-point diamond chest star!
 * - Angled terracotta-trimmed welt pockets & terracotta bottom hem piping
 * - Subtle stitched beige backpack harness straps over the shoulders
 */
export function createMaleCoatTextures(): TextureBundle {
  const w = 1024;
  const h = 1024;
  const [c, ctx] = makeCanvas(w, h);
  const [bc, bCtx] = makeCanvas(w, h);
  const [ec, eCtx] = makeCanvas(w, h);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Warm ivory-cream parka body
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0, '#f5efe4');
  baseGrad.addColorStop(0.55, '#ede6d8');
  baseGrad.addColorStop(1, '#e0d6c6');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Soft vertical cloth shading
  for (let i = 0; i < 14; i++) {
    const px = (i / 14) * w;
    const g = ctx.createLinearGradient(px, 0, px + w / 14, 0);
    g.addColorStop(0, 'rgba(110, 92, 76, 0.0)');
    g.addColorStop(0.5, 'rgba(110, 92, 76, 0.055)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0.03)');
    ctx.fillStyle = g;
    ctx.fillRect(px, h * 0.25, w / 14, h * 0.7);
  }

  const cx = w * 0.5;

  // Dusty-terracotta shoulder yoke wrapping smoothly around upper back & dipping into front V-chevron!
  const yokeGrad = ctx.createLinearGradient(0, 0, 0, h * 0.36);
  yokeGrad.addColorStop(0, '#d09680');
  yokeGrad.addColorStop(1, '#c38872');
  ctx.fillStyle = yokeGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, h * 0.16);
  ctx.bezierCurveTo(w * 0.78, h * 0.16, cx + w * 0.12, h * 0.22, cx, h * 0.35);
  ctx.bezierCurveTo(cx - w * 0.12, h * 0.22, w * 0.22, h * 0.16, 0, h * 0.16);
  ctx.closePath();
  ctx.fill();

  // Crisp stitched seam line beneath the terracotta yoke
  ctx.strokeStyle = 'rgba(130, 82, 66, 0.42)';
  ctx.lineWidth = 4;
  ctx.stroke();

  bCtx.fillStyle = '#a8a8a8';
  bCtx.beginPath();
  bCtx.moveTo(0, 0);
  bCtx.lineTo(w, 0);
  bCtx.lineTo(w, h * 0.16);
  bCtx.bezierCurveTo(w * 0.78, h * 0.16, cx + w * 0.12, h * 0.22, cx, h * 0.35);
  bCtx.bezierCurveTo(cx - w * 0.12, h * 0.22, w * 0.22, h * 0.16, 0, h * 0.16);
  bCtx.closePath();
  bCtx.fill();

  // Center terracotta vertical trim panel running down the front opening
  const stripHalfW = 30;
  ctx.fillStyle = '#c88d77';
  ctx.fillRect(cx - stripHalfW, h * 0.22, stripHalfW * 2, h * 0.74);

  // Subtle inner vertical seam & zipper line
  ctx.fillStyle = 'rgba(92, 64, 54, 0.45)';
  ctx.fillRect(cx - 2, h * 0.32, 4, h * 0.64);
  bCtx.fillStyle = '#505050';
  bCtx.fillRect(cx - 3, h * 0.32, 6, h * 0.64);

  // Glowing golden 4-point diamond star emblem on the upper chest (signature detail from Image 4!)
  drawFourPointStar(ctx, cx, h * 0.215, 22, 34, '#fff8d9');
  drawFourPointStar(eCtx, cx, h * 0.215, 26, 38, '#ffd478');

  // Beige backpack harness straps sitting flush over front shoulders (u = 0.37 & 0.63)
  for (const sx of [cx - w * 0.125, cx + w * 0.125]) {
    ctx.fillStyle = 'rgba(65, 50, 42, 0.22)';
    ctx.fillRect(sx - 23, 0, 46, h * 0.42);
    ctx.fillStyle = '#ccbca5';
    ctx.fillRect(sx - 19, 0, 38, h * 0.4);
    ctx.strokeStyle = 'rgba(130, 112, 92, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(sx - 19, 0, 38, h * 0.4);

    bCtx.fillStyle = '#cfcfcf';
    bCtx.fillRect(sx - 19, 0, 38, h * 0.4);
  }

  // Angled terracotta-trimmed side welt pockets
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(cx + side * w * 0.115, h * 0.7);
    ctx.rotate(side * -0.58);
    ctx.fillStyle = 'rgba(85, 55, 45, 0.25)';
    ctx.fillRect(-52, 6, 104, 22);
    ctx.fillStyle = '#c88d77';
    ctx.fillRect(-52, -8, 104, 22);
    ctx.restore();

    bCtx.save();
    bCtx.translate(cx + side * w * 0.115, h * 0.7);
    bCtx.rotate(side * -0.58);
    bCtx.fillStyle = '#d4d4d4';
    bCtx.fillRect(-52, -8, 104, 22);
    bCtx.restore();
  }

  // Bottom dusty-terracotta hem piping all around parka
  ctx.fillStyle = '#c68c76';
  ctx.fillRect(0, h * 0.905, w, h * 0.095);
  ctx.fillStyle = 'rgba(105, 68, 56, 0.28)';
  ctx.fillRect(0, h * 0.9, w, 6);
  bCtx.fillStyle = '#c4c4c4';
  bCtx.fillRect(0, h * 0.905, w, h * 0.095);

  // Soft AO under scarf cowl
  const topAo = ctx.createLinearGradient(0, 0, 0, h * 0.14);
  topAo.addColorStop(0, 'rgba(55, 38, 30, 0.3)');
  topAo.addColorStop(1, 'rgba(55, 38, 30, 0)');
  ctx.fillStyle = topAo;
  ctx.fillRect(0, 0, w, h * 0.14);

  return {
    albedo: finalizeTexture(c, true),
    bump: finalizeTexture(bc, false),
    emissive: finalizeTexture(ec, true),
  };
}

/**
 * Continuous seamless Sleeve texture (512x512) for SkinnedMesh sleeves:
 * v = 1 (canvas y = 0) is shoulder cap, v = 0 (canvas y = h) is flared wrist cuff.
 */
export function createSleeveTextures(variant: 'female' | 'male'): TextureBundle {
  const w = 512;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  const [bc, bCtx] = makeCanvas(w, h);

  // Warm ivory sleeve fabric
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#f5efe4');
  g.addColorStop(0.65, '#eee7da');
  g.addColorStop(1, '#e4dac9');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  if (variant === 'female') {
    // Sage-teal shoulder cap + sand border piping (matching Image 2)
    ctx.fillStyle = '#7ba2a3';
    ctx.fillRect(0, 0, w, h * 0.21);
    ctx.fillStyle = '#dac6aa';
    ctx.fillRect(0, h * 0.2, w, 16);

    // Subtle beige upper-arm patch accent on outer side
    ctx.fillStyle = '#ddd0bc';
    ctx.fillRect(w * 0.36, h * 0.26, w * 0.28, h * 0.11);

    // Wide flared sage-teal cuff + cream/sand trim rim at wrist
    ctx.fillStyle = '#dac6aa';
    ctx.fillRect(0, h * 0.77, w, 14);
    ctx.fillStyle = '#769ea0';
    ctx.fillRect(0, h * 0.79, w, h * 0.16);
    ctx.fillStyle = '#eee5d5';
    ctx.fillRect(0, h * 0.94, w, h * 0.06);

    bCtx.fillStyle = '#c0c0c0';
    bCtx.fillRect(0, h * 0.78, w, h * 0.22);
  } else {
    // Male: Dusty-terracotta shoulder cap + soft beige outer arm patch + wide terracotta cuff (Image 4)
    ctx.fillStyle = '#c88d77';
    ctx.fillRect(0, 0, w, h * 0.16);
    ctx.fillStyle = '#dfd3be';
    ctx.fillRect(w * 0.36, h * 0.23, w * 0.28, h * 0.11);

    // Wide flared dusty-terracotta cuff
    ctx.fillStyle = '#c98e78';
    ctx.fillRect(0, h * 0.74, w, h * 0.26);
    ctx.fillStyle = 'rgba(105, 66, 54, 0.28)';
    ctx.fillRect(0, h * 0.735, w, 8);

    bCtx.fillStyle = '#c2c2c2';
    bCtx.fillRect(0, h * 0.74, w, h * 0.26);
  }

  // Soft subtle elbow crease shading
  const crease = ctx.createLinearGradient(0, h * 0.45, 0, h * 0.56);
  crease.addColorStop(0, 'rgba(95, 82, 70, 0)');
  crease.addColorStop(0.5, 'rgba(95, 82, 70, 0.12)');
  crease.addColorStop(1, 'rgba(95, 82, 70, 0)');
  ctx.fillStyle = crease;
  ctx.fillRect(0, h * 0.45, w, h * 0.11);

  return {
    albedo: finalizeTexture(c, true),
    bump: finalizeTexture(bc, false),
  };
}

/**
 * Continuous seamless Trouser + Shin-Wrap / Cropped Ankle texture (512x512).
 * Female (Image 2): charcoal trousers + crisp overlapping diagonal cloth shin wraps!
 * Male (Image 4): relaxed charcoal cropped trousers cinching above sleek matte charcoal ankle!
 */
export function createLegTextures(variant: 'female' | 'male'): TextureBundle {
  const w = 512;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  const [bc, bCtx] = makeCanvas(w, h);

  // Soft matte charcoal trousers
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#4c4e58');
  g.addColorStop(0.5, '#42444d');
  g.addColorStop(1, '#373840');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  if (variant === 'female') {
    // Crisp overlapping sculpted shin-gaiter wraps from knee down to boot cuff (y = 0.56..0.95)
    const wrapStart = h * 0.56;
    const wrapEnd = h * 0.96;
    ctx.fillStyle = '#5c585f';
    ctx.fillRect(0, wrapStart, w, wrapEnd - wrapStart);

    const bands = 6;
    const bandH = (wrapEnd - wrapStart) / bands;
    for (let i = 0; i < bands; i++) {
      const y = wrapStart + i * bandH;
      const bg = ctx.createLinearGradient(0, y, 0, y + bandH);
      bg.addColorStop(0, '#6a656d');
      bg.addColorStop(0.65, '#59555c');
      bg.addColorStop(0.92, '#3a373d');
      bg.addColorStop(1, '#2b282d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, y, w, bandH);

      // Subtle diagonal wrap overlap line
      ctx.strokeStyle = 'rgba(30, 27, 32, 0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, y + bandH * 0.78);
      ctx.lineTo(w, y + bandH * 0.32);
      ctx.stroke();

      // Matching bump ridge so wraps look genuinely wrapped in 3D without bulky rings!
      const bbg = bCtx.createLinearGradient(0, y, 0, y + bandH);
      bbg.addColorStop(0, '#d8d8d8');
      bbg.addColorStop(0.75, '#a0a0a0');
      bbg.addColorStop(1, '#404040');
      bCtx.fillStyle = bbg;
      bCtx.fillRect(0, y, w, bandH);
    }
  } else {
    // Male: soft gathered cuff crease around y = 0.74, exposing sleek dark-charcoal lower ankle below!
    ctx.fillStyle = 'rgba(20, 20, 26, 0.35)';
    ctx.fillRect(0, h * 0.71, w, 18);
    ctx.fillStyle = '#33323a';
    ctx.fillRect(0, h * 0.74, w, h * 0.26);

    bCtx.fillStyle = '#484848';
    bCtx.fillRect(0, h * 0.73, w, h * 0.27);
  }

  // Subtle AO at top under coat hem
  const topAo = ctx.createLinearGradient(0, 0, 0, h * 0.22);
  topAo.addColorStop(0, 'rgba(18, 18, 22, 0.45)');
  topAo.addColorStop(1, 'rgba(18, 18, 22, 0)');
  ctx.fillStyle = topAo;
  ctx.fillRect(0, 0, w, h * 0.22);

  return {
    albedo: finalizeTexture(c, true),
    bump: finalizeTexture(bc, false),
  };
}

/**
 * Ivory Magnetic Parcel Pack texture (512x512) matching BOTH Back Views (Images 2 & 4).
 */
export function createParcelPackTextures(): TextureBundle {
  const w = 512;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  const [bc, bCtx] = makeCanvas(w, h);

  // Matte warm ivory hard-shell polymer
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#f3ece0');
  g.addColorStop(0.6, '#e7dfd0');
  g.addColorStop(1, '#d8cebd');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, w, h);

  // Subtle recessed lid panel line & chamfer highlight
  ctx.strokeStyle = 'rgba(135, 122, 108, 0.42)';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.beginPath();
  ctx.moveTo(20, h * 0.36);
  ctx.lineTo(w - 20, h * 0.36);
  ctx.stroke();

  bCtx.strokeStyle = '#484848';
  bCtx.lineWidth = 8;
  bCtx.strokeRect(24, 24, w - 48, h - 48);
  bCtx.beginPath();
  bCtx.moveTo(20, h * 0.36);
  bCtx.lineTo(w - 20, h * 0.36);
  bCtx.stroke();

  return {
    albedo: finalizeTexture(c, true),
    bump: finalizeTexture(bc, false),
  };
}

/**
 * Feathered Glowing Starlight Scarf-Wing texture (512x512) for Glide Mode wings
 * matching the exact luminous coral -> peach -> golden-cream layered feathers on BOTH sheets!
 */
export function createGlideWingTextures(): TextureBundle {
  const w = 512;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  const [ec, eCtx] = makeCanvas(w, h);

  ctx.clearRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Draw 6 gracefully fanned sculpted feathers from root (x=0, y=0.65*h) outward to tip (x=w, y=0.1*h)
  const feathers: Array<{ tipX: number; tipY: number; width: number }> = [
    { tipX: w * 0.96, tipY: h * 0.08, width: 64 },
    { tipX: w * 0.92, tipY: h * 0.28, width: 62 },
    { tipX: w * 0.84, tipY: h * 0.48, width: 58 },
    { tipX: w * 0.72, tipY: h * 0.65, width: 54 },
    { tipX: w * 0.56, tipY: h * 0.78, width: 48 },
    { tipX: w * 0.38, tipY: h * 0.86, width: 42 },
  ];

  const rootX = 16;
  const rootY = h * 0.62;

  for (const f of feathers) {
    const grad = ctx.createLinearGradient(rootX, rootY, f.tipX, f.tipY);
    grad.addColorStop(0.0, '#df6348');
    grad.addColorStop(0.42, '#ed8558');
    grad.addColorStop(0.75, '#f9be78');
    grad.addColorStop(0.92, '#ffe8a8');
    grad.addColorStop(1.0, '#fff9df');

    const eGrad = eCtx.createLinearGradient(rootX, rootY, f.tipX, f.tipY);
    eGrad.addColorStop(0.0, '#3a140a');
    eGrad.addColorStop(0.5, '#9e4e22');
    eGrad.addColorStop(0.85, '#ffbe68');
    eGrad.addColorStop(1.0, '#fff4cf');

    const dx = f.tipX - rootX;
    const dy = f.tipY - rootY;
    const len = Math.hypot(dx, dy);
    const nx = -dy / len;
    const ny = dx / len;

    const drawFeatherPath = (t: CanvasRenderingContext2D) => {
      t.beginPath();
      t.moveTo(rootX, rootY);
      t.bezierCurveTo(
        rootX + dx * 0.35 + nx * f.width,
        rootY + dy * 0.35 + ny * f.width,
        rootX + dx * 0.78 + nx * f.width * 0.7,
        rootY + dy * 0.78 + ny * f.width * 0.7,
        f.tipX,
        f.tipY,
      );
      t.bezierCurveTo(
        rootX + dx * 0.78 - nx * f.width * 0.55,
        rootY + dy * 0.78 - ny * f.width * 0.55,
        rootX + dx * 0.32 - nx * f.width * 0.65,
        rootY + dy * 0.32 - ny * f.width * 0.65,
        rootX,
        rootY,
      );
      t.closePath();
    };

    drawFeatherPath(ctx);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 198, 0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();

    drawFeatherPath(eCtx);
    eCtx.fillStyle = eGrad;
    eCtx.fill();
  }

  // Sparkling starlight dots along wing sweep
  const stars: Array<[number, number, number]> = [
    [w * 0.28, h * 0.56, 14],
    [w * 0.46, h * 0.44, 17],
    [w * 0.64, h * 0.34, 15],
    [w * 0.52, h * 0.6, 11],
    [w * 0.74, h * 0.24, 13],
  ];
  for (const [sx, sy, r] of stars) {
    drawFourPointStar(ctx, sx, sy, r * 0.65, r, '#fffdf0');
    drawFourPointStar(eCtx, sx, sy, r * 0.8, r * 1.15, '#fff8d4');
  }

  return {
    albedo: finalizeTexture(c, true),
    emissive: finalizeTexture(ec, true),
  };
}
