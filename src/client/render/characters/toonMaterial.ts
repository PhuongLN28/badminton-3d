import * as THREE from 'three';
import type { CharacterSpec } from '@shared/characters';
import { CHARACTER_TEXTURE_DIM } from './modelDimensions';

/**
 * Create a 2-tone toon gradient `DataTexture` (`NearestFilter`, no mipmaps) for `MeshToonMaterial` (D-058).
 */
export function createTwoToneGradientMap(): THREE.DataTexture {
  const { widthPx, heightPx, shadeTone, litTone, alpha } = CHARACTER_TEXTURE_DIM.gradient;
  const data = new Uint8Array([
    shadeTone, shadeTone, shadeTone, alpha,
    litTone, litTone, litTone, alpha,
  ]);
  const tex = new THREE.DataTexture(data, widthPx, heightPx, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Create a 2-tone `MeshToonMaterial` configured for flat-shaded chibi plush parts. */
export function createToonMaterial(options: {
  readonly color?: string | number | undefined;
  readonly gradientMap: THREE.DataTexture;
  readonly map?: THREE.Texture | null | undefined;
  readonly vertexColors?: boolean | undefined;
  readonly side?: THREE.Side | undefined;
}): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color: options.color ?? 0xffffff,
    gradientMap: options.gradientMap,
    map: options.map ?? null,
    vertexColors: options.vertexColors ?? false,
    side: options.side ?? THREE.FrontSide,
  });
}

function buildCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Create translucent badminton racket string-bed texture (reused across stick & plush rigs). */
export function createStringCanvasTexture(): THREE.CanvasTexture | null {
  const dim = CHARACTER_TEXTURE_DIM.strings;
  return buildCanvasTexture(dim.sizePx, dim.sizePx, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.lineWidth = dim.lineWidthPx;
    const step = w / dim.gridDivisions;
    ctx.beginPath();
    for (let i = 1; i < dim.gridDivisions; i += 1) {
      const p = i * step;
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
    }
    ctx.stroke();
  });
}

/**
 * Draw jersey texture for CylinderGeometry UVs (`u = 0.25` front `+X`, `u = 0.75` back `-X`).
 * Includes crisp white V-collar, side seam lines, front/back jersey numbers (`07`/`12`), and back name (`MINH`/`LAN`).
 */
export function createJerseyTexture(
  spec: Readonly<CharacterSpec>,
  jerseyHex: string,
): THREE.CanvasTexture | null {
  const dim = CHARACTER_TEXTURE_DIM.jersey;
  return buildCanvasTexture(dim.widthPx, dim.heightPx, (ctx, w, h) => {
    ctx.fillStyle = jerseyHex;
    ctx.fillRect(0, 0, w, h);

    // Subtle sporty side accent stripes along u = 0/1 (+Z) and u = 0.5 (-Z)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    const stripeW = dim.sideStripeWidthPx;
    const stripeTop = h * dim.sideStripeTopRatio;
    const stripeH = h * dim.sideStripeHeightRatio;
    ctx.fillRect(0, stripeTop, stripeW * 0.5, stripeH);
    ctx.fillRect(w - stripeW * 0.5, stripeTop, stripeW * 0.5, stripeH);
    ctx.fillRect(w * 0.5 - stripeW * 0.5, stripeTop, stripeW, stripeH);

    // Front V-neck collar at u = 0.25 (+X)
    const frontX = w * dim.frontURatio;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = dim.collarLineWidthPx;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(frontX - dim.vCollarHalfWidthPx, dim.vCollarTopYPx);
    ctx.lineTo(frontX, dim.vCollarBottomYPx);
    ctx.lineTo(frontX + dim.vCollarHalfWidthPx, dim.vCollarTopYPx);
    ctx.stroke();

    // Back collar trim at u = 0.75 (-X)
    const backX = w * dim.backURatio;
    ctx.beginPath();
    ctx.arc(backX, dim.backCollarYPx, dim.backCollarRadiusPx, dim.backCollarStartRad, dim.backCollarEndRad);
    ctx.stroke();

    // Front jersey number ("07" or "12")
    const numColor = spec.id === 'minh' && jerseyHex.toUpperCase() === '#FACC15' ? '#14202E' : '#FFFFFF';
    ctx.fillStyle = numColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${dim.frontNumSizePx}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(spec.jerseyNumber, frontX, h * dim.frontNumYRatio);

    // Back name ("MINH" / "LAN") above back number
    ctx.font = `800 ${dim.backNameSizePx}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(spec.backLabel, backX, h * dim.backNameYRatio);
    ctx.font = `900 ${dim.backNumSizePx}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(spec.jerseyNumber, backX, h * dim.backNumYRatio);
  });
}

/**
 * Draw plush head texture for SphereGeometry UVs (`u = 0.50` front `+X`, `u = 0/1` back `-X`).
 * Includes center plush stitch seam, glossy eyes, rosy cheeks, and character-specific details.
 */
export function createPlushHeadTexture(spec: Readonly<CharacterSpec>): THREE.CanvasTexture | null {
  const dim = CHARACTER_TEXTURE_DIM.head;
  return buildCanvasTexture(dim.widthPx, dim.heightPx, (ctx, w, h) => {
    ctx.fillStyle = spec.colors.fur;
    ctx.fillRect(0, 0, w, h);

    // Plush center stitch seam down the back (-X at u=0 and u=1) and crown
    ctx.strokeStyle = spec.id === 'minh' ? 'rgba(92, 56, 30, 0.55)' : 'rgba(180, 165, 148, 0.65)';
    ctx.lineWidth = dim.seamLineWidthPx;
    ctx.setLineDash([dim.seamDashPx, dim.seamDashPx]);
    ctx.beginPath();
    ctx.moveTo(dim.seamInsetPx, 0);
    ctx.lineTo(dim.seamInsetPx, h);
    ctx.moveTo(w - dim.seamInsetPx, 0);
    ctx.lineTo(w - dim.seamInsetPx, h);
    ctx.stroke();
    ctx.setLineDash([]);

    const frontX = w * dim.frontURatio;
    const eyeOffsetX = spec.id === 'minh' ? dim.minhEyeOffsetXPx : dim.lanEyeOffsetXPx;
    const eyeY = h * dim.eyeYRatio;

    // Rosy blush cheeks
    ctx.fillStyle = spec.id === 'minh' ? 'rgba(235, 132, 118, 0.72)' : 'rgba(246, 152, 174, 0.78)';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(
        frontX + dir * (eyeOffsetX + dim.cheekExtraOffsetXPx),
        h * dim.cheekYRatio,
        dim.cheekRadiusXPx,
        dim.cheekRadiusYPx,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    // Glossy oval eyes + specular highlight
    for (const dir of [-1, 1]) {
      const ex = frontX + dir * eyeOffsetX;
      ctx.fillStyle = '#1B2A41';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, dim.eyeRadiusXPx, dim.eyeRadiusYPx, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - dim.glintOffsetXPx, eyeY - dim.glintOffsetYPx, dim.glintRadiusPx, 0, Math.PI * 2);
      ctx.fill();
    }

    if (spec.id === 'lan') {
      // Cute pink nose, Y-mouth, and delicate whiskers on Lan's flat cream face
      ctx.fillStyle = '#E87A90';
      ctx.beginPath();
      ctx.ellipse(frontX, h * dim.lanNoseYRatio, dim.lanNoseRadiusXPx, dim.lanNoseRadiusYPx, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#9D5C6B';
      ctx.lineWidth = dim.lanMouthLineWidthPx;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(frontX, h * dim.lanMouthTopYRatio);
      ctx.lineTo(frontX, h * dim.lanMouthSplitYRatio);
      ctx.moveTo(frontX, h * dim.lanMouthSplitYRatio);
      ctx.quadraticCurveTo(
        frontX - dim.lanMouthCurveCtrlXPx,
        h * dim.lanMouthCurveCtrlYRatio,
        frontX - dim.lanMouthEndXPx,
        h * dim.lanMouthEndYRatio,
      );
      ctx.moveTo(frontX, h * dim.lanMouthSplitYRatio);
      ctx.quadraticCurveTo(
        frontX + dim.lanMouthCurveCtrlXPx,
        h * dim.lanMouthCurveCtrlYRatio,
        frontX + dim.lanMouthEndXPx,
        h * dim.lanMouthEndYRatio,
      );
      ctx.stroke();

      ctx.strokeStyle = 'rgba(130, 115, 105, 0.55)';
      ctx.lineWidth = dim.lanWhiskerLineWidthPx;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(frontX + dir * dim.lanWhiskerStartXPx, h * dim.lanWhiskerTopStartYRatio);
        ctx.lineTo(frontX + dir * dim.lanWhiskerEndXPx, h * dim.lanWhiskerTopEndYRatio);
        ctx.moveTo(frontX + dir * dim.lanWhiskerStartXPx, h * dim.lanWhiskerBotStartYRatio);
        ctx.lineTo(frontX + dir * dim.lanWhiskerEndXPx, h * dim.lanWhiskerBotEndYRatio);
        ctx.stroke();
      }
    }
  });
}

/**
 * Draw pleated white skirt texture with vertical pleat shading and matching jersey-colored bottom hem trim.
 */
export function createSkirtTexture(skirtHex: string, trimHex: string): THREE.CanvasTexture | null {
  const dim = CHARACTER_TEXTURE_DIM.skirt;
  return buildCanvasTexture(dim.widthPx, dim.heightPx, (ctx, w, h) => {
    ctx.fillStyle = skirtHex;
    ctx.fillRect(0, 0, w, h);

    // Vertical pleat lines
    const pleats = dim.pleatCount;
    const step = w / pleats;
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.72)';
    ctx.lineWidth = dim.pleatLineWidthPx;
    for (let i = 0; i < pleats; i += 1) {
      const x = i * step;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h * dim.pleatHeightRatio);
      ctx.stroke();
    }

    // Bottom colored trim band matching jersey color (PDF page 3)
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, h * dim.trimTopRatio, w, h * dim.trimHeightRatio);
  });
}
