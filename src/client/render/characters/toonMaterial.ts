import * as THREE from 'three';
import type { CharacterSpec } from '@shared/characters';

const STRING_TEX_SIZE = 128;
const JERSEY_TEX_W = 512;
const JERSEY_TEX_H = 256;
const HEAD_TEX_W = 512;
const HEAD_TEX_H = 256;
const SKIRT_TEX_W = 512;
const SKIRT_TEX_H = 128;

/**
 * Create a 2-tone toon gradient `DataTexture` (`NearestFilter`, no mipmaps) for `MeshToonMaterial` (D-058).
 */
export function createTwoToneGradientMap(): THREE.DataTexture {
  const data = new Uint8Array([
    176, 176, 176, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 2, 1, THREE.RGBAFormat);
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
  return buildCanvasTexture(STRING_TEX_SIZE, STRING_TEX_SIZE, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.lineWidth = 3;
    const step = w / 8;
    ctx.beginPath();
    for (let i = 1; i < 8; i += 1) {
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
  return buildCanvasTexture(JERSEY_TEX_W, JERSEY_TEX_H, (ctx, w, h) => {
    ctx.fillStyle = jerseyHex;
    ctx.fillRect(0, 0, w, h);

    // Subtle sporty side accent stripes along u = 0/1 (+Z) and u = 0.5 (-Z)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    const stripeW = 8;
    ctx.fillRect(0, h * 0.2, stripeW * 0.5, h * 0.65);
    ctx.fillRect(w - stripeW * 0.5, h * 0.2, stripeW * 0.5, h * 0.65);
    ctx.fillRect(w * 0.5 - stripeW * 0.5, h * 0.2, stripeW, h * 0.65);

    // Front V-neck collar at u = 0.25 (+X)
    const frontX = w * 0.25;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(frontX - 30, 8);
    ctx.lineTo(frontX, 50);
    ctx.lineTo(frontX + 30, 8);
    ctx.stroke();

    // Back collar trim at u = 0.75 (-X)
    const backX = w * 0.75;
    ctx.beginPath();
    ctx.arc(backX, 6, 28, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    // Front jersey number ("07" or "12")
    const numColor = spec.id === 'minh' && jerseyHex.toUpperCase() === '#FACC15' ? '#14202E' : '#FFFFFF';
    ctx.fillStyle = numColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 72px system-ui, -apple-system, sans-serif';
    ctx.fillText(spec.jerseyNumber, frontX, h * 0.56);

    // Back name ("MINH" / "LAN") above back number
    ctx.font = '800 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(spec.backLabel, backX, h * 0.28);
    ctx.font = '900 68px system-ui, -apple-system, sans-serif';
    ctx.fillText(spec.jerseyNumber, backX, h * 0.61);
  });
}

/**
 * Draw plush head texture for SphereGeometry UVs (`u = 0.50` front `+X`, `u = 0/1` back `-X`).
 * Includes center plush stitch seam, glossy eyes, rosy cheeks, and character-specific details.
 */
export function createPlushHeadTexture(spec: Readonly<CharacterSpec>): THREE.CanvasTexture | null {
  return buildCanvasTexture(HEAD_TEX_W, HEAD_TEX_H, (ctx, w, h) => {
    ctx.fillStyle = spec.colors.fur;
    ctx.fillRect(0, 0, w, h);

    // Plush center stitch seam down the back (-X at u=0 and u=1) and crown
    ctx.strokeStyle = spec.id === 'minh' ? 'rgba(92, 56, 30, 0.55)' : 'rgba(180, 165, 148, 0.65)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(2, h);
    ctx.moveTo(w - 2, 0);
    ctx.lineTo(w - 2, h);
    ctx.stroke();
    ctx.setLineDash([]);

    const frontX = w * 0.5;
    const eyeOffsetX = spec.id === 'minh' ? 38 : 34;
    const eyeY = h * 0.48;

    // Rosy blush cheeks
    ctx.fillStyle = spec.id === 'minh' ? 'rgba(235, 132, 118, 0.72)' : 'rgba(246, 152, 174, 0.78)';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(frontX + dir * (eyeOffsetX + 20), h * 0.59, 18, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glossy oval eyes + specular highlight
    for (const dir of [-1, 1]) {
      const ex = frontX + dir * eyeOffsetX;
      ctx.fillStyle = '#1B2A41';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 10, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 3, eyeY - 4, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (spec.id === 'lan') {
      // Cute pink nose, Y-mouth, and delicate whiskers on Lan's flat cream face
      ctx.fillStyle = '#E87A90';
      ctx.beginPath();
      ctx.ellipse(frontX, h * 0.56, 8, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#9D5C6B';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(frontX, h * 0.585);
      ctx.lineTo(frontX, h * 0.625);
      ctx.moveTo(frontX, h * 0.625);
      ctx.quadraticCurveTo(frontX - 8, h * 0.65, frontX - 14, h * 0.62);
      ctx.moveTo(frontX, h * 0.625);
      ctx.quadraticCurveTo(frontX + 8, h * 0.65, frontX + 14, h * 0.62);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(130, 115, 105, 0.55)';
      ctx.lineWidth = 2;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(frontX + dir * 48, h * 0.55);
        ctx.lineTo(frontX + dir * 78, h * 0.52);
        ctx.moveTo(frontX + dir * 48, h * 0.6);
        ctx.lineTo(frontX + dir * 78, h * 0.62);
        ctx.stroke();
      }
    }
  });
}

/**
 * Draw pleated white skirt texture with vertical pleat shading and matching jersey-colored bottom hem trim.
 */
export function createSkirtTexture(skirtHex: string, trimHex: string): THREE.CanvasTexture | null {
  return buildCanvasTexture(SKIRT_TEX_W, SKIRT_TEX_H, (ctx, w, h) => {
    ctx.fillStyle = skirtHex;
    ctx.fillRect(0, 0, w, h);

    // Vertical pleat lines
    const pleats = 16;
    const step = w / pleats;
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.72)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < pleats; i += 1) {
      const x = i * step;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h * 0.84);
      ctx.stroke();
    }

    // Bottom colored trim band matching jersey color (PDF page 3)
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, h * 0.82, w, h * 0.14);
  });
}
