// Synthesizes Navindu's isolated head cutout and all 58 pixel-aligned expression textures
// directly from /assets/aistudio/Potrait_a8ae533f.jpg for the WebGL Living Portrait engine.

export const PORTRAIT_SRC = '/assets/aistudio/Potrait_a8ae533f.jpg';

// Crop window in the 1696x2528 portrait that aligns Navindu's facial landmarks
const CROP_X = 418;
const CROP_Y = 683;
const CROP_SIZE = 900;

// Sub-pixel measured landmark centers in normalized [0, 1] UV coordinates
export const EYE_L = { u: 0.4155, v: 0.4437 };
export const EYE_R = { u: 0.5865, v: 0.4375 };
export const BROW_L = { u: 0.406, v: 0.388 };
export const BROW_R = { u: 0.588, v: 0.379 };
export const NOSE = { u: 0.501, v: 0.532 };
export const MOUTH = { u: 0.502, v: 0.634 };
export const CHEEK_L = { u: 0.358, v: 0.552 };
export const CHEEK_R = { u: 0.646, v: 0.546 };
export const CHIN = { u: 0.503, v: 0.742 };

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Continuous C2 anatomical head + hair + ear + jaw silhouette so there are zero horizontal seams.
 * Removes the grey wall background and masks out the shirt/neck below the chin.
 */
function headSilhouetteAlpha(
  u: number,
  v: number,
  r: number,
  g: number,
  b: number
): number {
  if (v < 0.03 || v > 0.785 || u < 0.18 || u > 0.82) return 0;

  const uc = 0.504;
  const du = u - uc;
  const absDu = Math.abs(du);

  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const sat = maxC - minC;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;

  const isWarmSkin = r - b > 20 && r > 72 && sat > 18;
  const isDarkHair = lum < 64 && b < 72;
  const isWallGrey = sat < 18 && lum > 66;

  const chinBottom = 0.774;
  if (v > chinBottom + 0.01) return 0;

  let topCrownFactor = 1;
  if (v < 0.26) {
    const tv = Math.max(0, (0.26 - v) / (0.26 - 0.045));
    topCrownFactor = Math.sqrt(Math.max(0, 1 - tv * tv));
  }

  const hairVolumeBulge =
    0.036 *
    smoothstep(0.06, 0.2, v) *
    (1 - smoothstep(0.32, 0.44, v));

  const earNorm = (v - 0.48) / 0.078;
  const earBulge =
    Math.abs(earNorm) < 1
      ? 0.044 * Math.pow(1 - earNorm * earNorm, 0.75)
      : 0;

  let jawFactor = 1;
  if (v > 0.55) {
    const tj = Math.min(1, (v - 0.55) / (chinBottom - 0.55));
    jawFactor = Math.pow(Math.max(0, 1 - Math.pow(tj, 1.82)), 0.56);
  }

  const baseTempleHalfW = 0.203 - Math.max(0, v - 0.42) * 0.02;
  const maxHalfW =
    (baseTempleHalfW + hairVolumeBulge) * topCrownFactor * jawFactor + earBulge;
  const solidCoreHalfW = maxHalfW - (v < 0.44 ? 0.038 : 0.018);

  if (absDu > maxHalfW + 0.01) return 0;
  if (absDu < solidCoreHalfW && v > 0.11 && v < 0.75) return 1;

  const geoAlpha = 1 - smoothstep(maxHalfW - 0.02, maxHalfW + 0.008, absDu);

  if (v < 0.56 && absDu > solidCoreHalfW) {
    if (isWallGrey && !isDarkHair && !isWarmSkin) {
      const coreBlend =
        1 - smoothstep(solidCoreHalfW - 0.01, solidCoreHalfW + 0.018, absDu);
      return geoAlpha * coreBlend;
    }
  }

  return geoAlpha;
}

export interface CleanPortraitResult {
  canvas: HTMLCanvasElement;
  imageData: ImageData;
  dataUrl: string;
}

export function extractNavinduHead(
  img: HTMLImageElement,
  size: number
): CleanPortraitResult {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  ctx.drawImage(
    img,
    CROP_X,
    CROP_Y,
    CROP_SIZE,
    CROP_SIZE,
    0,
    0,
    size,
    size
  );

  const imageData = ctx.getImageData(0, 0, size, size);
  const d = imageData.data;

  const alphaBuf = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      alphaBuf[y * size + x] = headSilhouetteAlpha(
        u,
        v,
        d[idx],
        d[idx + 1],
        d[idx + 2]
      );
    }
  }

  const blurredAlpha = new Float32Array(size * size);
  const radius = Math.max(2, Math.round(size * 0.005));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      let count = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const ny = Math.min(size - 1, Math.max(0, y + dy));
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = Math.min(size - 1, Math.max(0, x + dx));
          sum += alphaBuf[ny * size + nx];
          count++;
        }
      }
      blurredAlpha[y * size + x] = sum / count;
    }
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const idx = i * 4;
      const a = blurredAlpha[i];
      if (a <= 0.005) {
        d[idx] = 0;
        d[idx + 1] = 0;
        d[idx + 2] = 0;
        d[idx + 3] = 0;
        continue;
      }
      const edgeShade = 0.74 + 0.26 * smoothstep(0.0, 0.65, a);
      const chinShade = v > 0.72 ? 1 - smoothstep(0.72, 0.78, v) * 0.25 : 1;
      const shade = edgeShade * chinShade;

      d[idx] = Math.min(255, Math.round(d[idx] * shade * 1.03));
      d[idx + 1] = Math.min(255, Math.round(d[idx + 1] * shade * 1.01));
      d[idx + 2] = Math.min(255, Math.round(d[idx + 2] * shade));
      d[idx + 3] = Math.round(a * 255);
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return {
    canvas,
    imageData,
    dataUrl: canvas.toDataURL('image/png'),
  };
}

interface WarpSpot {
  u: number;
  v: number;
  rx: number;
  ry: number;
  du?: number;
  dv?: number;
  scaleX?: number;
  scaleY?: number;
}

function createWarpedCanvas(
  baseCanvas: HTMLCanvasElement,
  baseData: ImageData,
  size: number,
  warps: WarpSpot[],
  options?: {
    hairTint?: [number, number, number];
    skinTint?: [number, number, number, number];
  }
): HTMLCanvasElement {
  const outCanvas = document.createElement('canvas');
  outCanvas.width = size;
  outCanvas.height = size;
  const ctx = outCanvas.getContext('2d')!;
  ctx.drawImage(baseCanvas, 0, 0);

  if (warps.length === 0 && !options?.hairTint && !options?.skinTint) {
    return outCanvas;
  }

  let minX = size;
  let maxX = 0;
  let minY = size;
  let maxY = 0;

  if (options?.hairTint) {
    minX = 0;
    maxX = size - 1;
    minY = 0;
    maxY = Math.min(size - 1, Math.ceil(size * 0.44));
  }
  if (options?.skinTint) {
    minX = Math.min(minX, Math.floor(size * 0.22));
    maxX = Math.max(maxX, Math.ceil(size * 0.78));
    minY = Math.min(minY, Math.floor(size * 0.24));
    maxY = Math.max(maxY, Math.ceil(size * 0.77));
  }
  for (const wp of warps) {
    const x0 = Math.floor((wp.u - wp.rx * 2.0) * size);
    const x1 = Math.ceil((wp.u + wp.rx * 2.0) * size);
    const y0 = Math.floor((wp.v - wp.ry * 2.0) * size);
    const y1 = Math.ceil((wp.v + wp.ry * 2.0) * size);
    if (x0 < minX) minX = x0;
    if (x1 > maxX) maxX = x1;
    if (y0 < minY) minY = y0;
    if (y1 > maxY) maxY = y1;
  }

  minX = Math.max(0, minX);
  maxX = Math.min(size - 1, maxX);
  minY = Math.max(0, minY);
  maxY = Math.min(size - 1, maxY);
  if (minX >= maxX || minY >= maxY) return outCanvas;

  const outImg = ctx.getImageData(0, 0, size, size);
  const src = baseData.data;
  const dst = outImg.data;
  const hasWarps = warps.length > 0;

  for (let y = minY; y <= maxY; y++) {
    const v = y / size;
    for (let x = minX; x <= maxX; x++) {
      const u = x / size;
      let su = u;
      let sv = v;

      if (hasWarps) {
        for (let w = 0; w < warps.length; w++) {
          const wp = warps[w];
          const dx = (u - wp.u) / wp.rx;
          const dy = (v - wp.v) / wp.ry;
          const r2 = dx * dx + dy * dy;
          if (r2 < 3.6) {
            const weight = Math.exp(-r2);
            if (wp.du) su -= wp.du * weight;
            if (wp.dv) sv -= wp.dv * weight;
            if (wp.scaleX !== undefined) {
              su -= (u - wp.u) * (wp.scaleX - 1) * weight;
            }
            if (wp.scaleY !== undefined) {
              sv -= (v - wp.v) * (wp.scaleY - 1) * weight;
            }
          }
        }
      }

      const sx = Math.max(0, Math.min(size - 1.001, su * size));
      const sy = Math.max(0, Math.min(size - 1.001, sv * size));
      const x0 = sx | 0;
      const y0 = sy | 0;
      const fx = sx - x0;
      const fy = sy - y0;

      const i00 = (y0 * size + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + size * 4;
      const i11 = i01 + 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      let r = src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11;
      let g =
        src[i00 + 1] * w00 +
        src[i10 + 1] * w10 +
        src[i01 + 1] * w01 +
        src[i11 + 1] * w11;
      let b =
        src[i00 + 2] * w00 +
        src[i10 + 2] * w10 +
        src[i01 + 2] * w01 +
        src[i11 + 2] * w11;
      const a =
        src[i00 + 3] * w00 +
        src[i10 + 3] * w10 +
        src[i01 + 3] * w01 +
        src[i11 + 3] * w11;

      if (a > 5) {
        if (options?.hairTint && v < 0.43) {
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const isSkin = r - b > 24 && r > 85;
          if (!isSkin && lum < 85) {
            const vMask = 1 - smoothstep(0.34, 0.43, v);
            const hStrength = smoothstep(85, 35, lum) * vMask;
            const [tr, tg, tb] = options.hairTint;
            const highlight = 0.55 + (lum / 85) * 0.65;
            r = r * (1 - hStrength) + Math.min(255, tr * highlight) * hStrength;
            g = g * (1 - hStrength) + Math.min(255, tg * highlight) * hStrength;
            b = b * (1 - hStrength) + Math.min(255, tb * highlight) * hStrength;
          }
        }

        if (options?.skinTint && v > 0.24 && v < 0.76) {
          const [tr, tg, tb, strength] = options.skinTint;
          const isSkin = r - b > 18 && r > 70;
          if (isSkin) {
            r = r * (1 - strength) + tr * strength;
            g = g * (1 - strength) + tg * strength;
            b = b * (1 - strength) + tb * strength;
          }
        }
      }

      const outIdx = (y * size + x) * 4;
      dst[outIdx] = r;
      dst[outIdx + 1] = g;
      dst[outIdx + 2] = b;
      dst[outIdx + 3] = a;
    }
  }

  ctx.putImageData(outImg, 0, 0);
  return outCanvas;
}

function buildEyeWarps(mode: {
  closeL?: number;
  closeR?: number;
  wide?: number;
}): WarpSpot[] {
  const spots: WarpSpot[] = [];
  const eyes = [
    { c: EYE_L, close: mode.closeL || 0 },
    { c: EYE_R, close: mode.closeR || 0 },
  ];

  for (const eye of eyes) {
    if (mode.wide && mode.wide > 1.05) {
      spots.push({
        u: eye.c.u,
        v: eye.c.v,
        rx: 0.04,
        ry: 0.022,
        scaleY: mode.wide,
      });
    }
    if (eye.close > 0.02) {
      spots.push({
        u: eye.c.u,
        v: eye.c.v - 0.011,
        rx: 0.038,
        ry: 0.018,
        dv: eye.close * 0.016,
      });
      spots.push({
        u: eye.c.u,
        v: eye.c.v + 0.011,
        rx: 0.036,
        ry: 0.013,
        dv: -eye.close * 0.005,
      });
    }
  }
  return spots;
}

function paintEyeOverlays(
  ctx: CanvasRenderingContext2D,
  size: number,
  mode: {
    closeL?: number;
    closeR?: number;
    wince?: boolean;
    dizzy?: boolean;
    hearts?: boolean;
    stars?: boolean;
    tears?: boolean;
  }
) {
  const eyes = [
    { c: EYE_L, close: mode.closeL || 0, dir: -1 },
    { c: EYE_R, close: mode.closeR || 0, dir: 1 },
  ];

  for (const eye of eyes) {
    const cx = eye.c.u * size;
    const cy = eye.c.v * size;
    const rx = 0.033 * size;
    const ry = 0.013 * size;

    if (mode.hearts) {
      ctx.save();
      ctx.translate(cx, cy);
      const hs = rx * 1.35;
      const grad = ctx.createRadialGradient(0, -hs * 0.2, hs * 0.1, 0, 0, hs * 1.2);
      grad.addColorStop(0, '#FF5E9E');
      grad.addColorStop(0.6, '#E11D48');
      grad.addColorStop(1, '#881337');
      ctx.fillStyle = grad;
      ctx.shadowColor = 'rgba(244, 63, 94, 0.65)';
      ctx.shadowBlur = size * 0.018;
      ctx.beginPath();
      ctx.moveTo(0, hs * 0.65);
      ctx.bezierCurveTo(-hs * 1.2, -hs * 0.1, -hs * 0.65, -hs * 0.95, 0, -hs * 0.3);
      ctx.bezierCurveTo(hs * 0.65, -hs * 0.95, hs * 1.2, -hs * 0.1, 0, hs * 0.65);
      ctx.fill();
      ctx.restore();
      continue;
    }

    if (mode.stars) {
      ctx.save();
      ctx.translate(cx, cy);
      const ss = rx * 1.35;
      const grad = ctx.createRadialGradient(0, 0, ss * 0.1, 0, 0, ss);
      grad.addColorStop(0, '#FEF08A');
      grad.addColorStop(0.55, '#FACC15');
      grad.addColorStop(1, '#CA8A04');
      ctx.fillStyle = grad;
      ctx.shadowColor = 'rgba(250, 204, 21, 0.7)';
      ctx.shadowBlur = size * 0.02;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? ss : ss * 0.42;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      continue;
    }

    if (mode.wince) {
      ctx.save();
      ctx.strokeStyle = 'rgba(28, 14, 9, 0.85)';
      ctx.lineWidth = Math.max(2, size * 0.004);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (eye.dir < 0) {
        ctx.moveTo(cx - rx * 0.7, cy - ry * 0.6);
        ctx.lineTo(cx + rx * 0.5, cy);
        ctx.lineTo(cx - rx * 0.7, cy + ry * 0.6);
      } else {
        ctx.moveTo(cx + rx * 0.7, cy - ry * 0.6);
        ctx.lineTo(cx - rx * 0.5, cy);
        ctx.lineTo(cx + rx * 0.7, cy + ry * 0.6);
      }
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (mode.dizzy) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = Math.max(1.8, size * 0.003);
      ctx.beginPath();
      for (let t = 0; t < Math.PI * 3.4; t += 0.2) {
        const sr = (t / (Math.PI * 3.4)) * ry * 0.95;
        const px = cx + Math.cos(t * -eye.dir) * sr * 1.15;
        const py = cy + Math.sin(t * -eye.dir) * sr;
        if (t === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (eye.close > 0.7) {
      ctx.save();
      ctx.strokeStyle = 'rgba(24, 12, 8, 0.65)';
      ctx.lineWidth = Math.max(1.5, size * 0.0026);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.88, cy + ry * 0.1);
      ctx.quadraticCurveTo(cx, cy + ry * 0.65, cx + rx * 0.88, cy + ry * 0.1);
      ctx.stroke();
      ctx.restore();
    }

    if (mode.tears) {
      ctx.save();
      const tearGrad = ctx.createLinearGradient(cx, cy + ry, cx, cy + ry * 7);
      tearGrad.addColorStop(0, 'rgba(125, 211, 252, 0.82)');
      tearGrad.addColorStop(0.6, 'rgba(56, 189, 248, 0.6)');
      tearGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = tearGrad;
      ctx.beginPath();
      ctx.ellipse(
        cx + eye.dir * rx * 0.15,
        cy + ry * 3.6,
        rx * 0.2,
        ry * 3.0,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();
    }
  }
}

export function buildNavinduExpression(
  name: string,
  baseCanvas: HTMLCanvasElement,
  baseData: ImageData,
  size: number
): HTMLCanvasElement {
  if (name === 'rest') {
    return createWarpedCanvas(baseCanvas, baseData, size, []);
  }

  if (name === 'pink' || name === 'blue' || name === 'blonde') {
    const tints: Record<string, [number, number, number]> = {
      pink: [244, 114, 182],
      blue: [56, 189, 248],
      blonde: [250, 204, 21],
    };
    return createWarpedCanvas(baseCanvas, baseData, size, [], {
      hairTint: tints[name],
    });
  }

  if (name === 'winkl' || name === 'winkr') {
    const isL = name === 'winkl';
    return createWarpedCanvas(baseCanvas, baseData, size, [
      {
        u: isL ? CHEEK_L.u : CHEEK_R.u,
        v: CHEEK_L.v,
        rx: 0.08,
        ry: 0.07,
        dv: -0.014,
      },
      {
        u: isL ? 0.415 : 0.595,
        v: MOUTH.v,
        rx: 0.06,
        ry: 0.05,
        dv: -0.012,
      },
    ]);
  }

  switch (name) {
    case 'shock': {
      return createWarpedCanvas(baseCanvas, baseData, size, [
        { u: BROW_L.u, v: BROW_L.v, rx: 0.08, ry: 0.045, dv: -0.022 },
        { u: BROW_R.u, v: BROW_R.v, rx: 0.08, ry: 0.045, dv: -0.022 },
        { u: MOUTH.u, v: MOUTH.v, rx: 0.08, ry: 0.065, scaleX: 0.72, scaleY: 1.55 },
        { u: CHIN.u, v: CHIN.v, rx: 0.1, ry: 0.06, dv: 0.02 },
      ]);
    }

    case 'ouch': {
      const c = createWarpedCanvas(baseCanvas, baseData, size, [
        ...buildEyeWarps({ closeL: 1, closeR: 1 }),
        { u: BROW_L.u, v: BROW_L.v, rx: 0.08, ry: 0.04, du: 0.014, dv: 0.016 },
        { u: BROW_R.u, v: BROW_R.v, rx: 0.08, ry: 0.04, du: -0.014, dv: 0.016 },
        { u: CHEEK_L.u, v: CHEEK_L.v, rx: 0.09, ry: 0.07, dv: -0.015 },
        { u: CHEEK_R.u, v: CHEEK_R.v, rx: 0.09, ry: 0.07, dv: -0.015 },
        { u: MOUTH.u, v: MOUTH.v, rx: 0.09, ry: 0.05, scaleX: 1.15, scaleY: 0.75 },
      ]);
      paintEyeOverlays(c.getContext('2d')!, size, { wince: true });
      return c;
    }

    case 'scared': {
      return createWarpedCanvas(baseCanvas, baseData, size, [
        { u: BROW_L.u, v: BROW_L.v, rx: 0.08, ry: 0.045, du: 0.01, dv: -0.02 },
        { u: BROW_R.u, v: BROW_R.v, rx: 0.08, ry: 0.045, du: -0.01, dv: -0.02 },
        { u: 0.415, v: MOUTH.v, rx: 0.05, ry: 0.04, dv: 0.018 },
        { u: 0.595, v: MOUTH.v, rx: 0.05, ry: 0.04, dv: 0.018 },
        { u: CHIN.u, v: CHIN.v, rx: 0.1, ry: 0.06, dv: 0.018 },
      ]);
    }

    case 'angry': {
      return createWarpedCanvas(
        baseCanvas,
        baseData,
        size,
        [
          { u: 0.44, v: BROW_L.v, rx: 0.07, ry: 0.045, du: 0.015, dv: 0.024 },
          { u: 0.56, v: BROW_R.v, rx: 0.07, ry: 0.045, du: -0.015, dv: 0.024 },
          { u: 0.415, v: MOUTH.v, rx: 0.06, ry: 0.045, dv: 0.02 },
          { u: 0.595, v: MOUTH.v, rx: 0.06, ry: 0.045, dv: 0.02 },
          { u: MOUTH.u, v: MOUTH.v, rx: 0.07, ry: 0.04, scaleY: 0.65 },
        ],
        { skinTint: [220, 75, 65, 0.16] }
      );
    }

    case 'cry': {
      const c = createWarpedCanvas(baseCanvas, baseData, size, [
        { u: 0.44, v: BROW_L.v, rx: 0.07, ry: 0.045, dv: -0.018 },
        { u: 0.56, v: BROW_R.v, rx: 0.07, ry: 0.045, dv: -0.018 },
        { u: 0.415, v: MOUTH.v, rx: 0.06, ry: 0.05, dv: 0.024 },
        { u: 0.595, v: MOUTH.v, rx: 0.06, ry: 0.05, dv: 0.024 },
      ]);
      paintEyeOverlays(c.getContext('2d')!, size, { tears: true });
      return c;
    }

    case 'laugh':
    case 'grin': {
      const amp = name === 'laugh' ? 1.35 : 1.0;
      return createWarpedCanvas(baseCanvas, baseData, size, [
        { u: 0.415, v: MOUTH.v, rx: 0.07, ry: 0.055, du: -0.014 * amp, dv: -0.02 * amp },
        { u: 0.595, v: MOUTH.v, rx: 0.07, ry: 0.055, du: 0.014 * amp, dv: -0.02 * amp },
        { u: CHEEK_L.u, v: CHEEK_L.v, rx: 0.09, ry: 0.07, dv: -0.014 * amp },
        { u: CHEEK_R.u, v: CHEEK_R.v, rx: 0.09, ry: 0.07, dv: -0.014 * amp },
        { u: MOUTH.u, v: MOUTH.v + 0.02, rx: 0.08, ry: 0.05, scaleY: name === 'laugh' ? 1.35 : 1.12 },
      ]);
    }

    case 'kiss':
    case 'whistle1':
    case 'whistle2': {
      const shiftX = name === 'whistle1' ? -0.012 : name === 'whistle2' ? 0.012 : 0;
      return createWarpedCanvas(baseCanvas, baseData, size, [
        { u: MOUTH.u, v: MOUTH.v, rx: 0.095, ry: 0.055, scaleX: 0.48, scaleY: 1.15, du: shiftX },
        { u: CHEEK_L.u, v: CHEEK_L.v + 0.03, rx: 0.08, ry: 0.06, du: 0.014 },
        { u: CHEEK_R.u, v: CHEEK_R.v + 0.03, rx: 0.08, ry: 0.06, du: -0.014 },
      ]);
    }

    case 'puff': {
      return createWarpedCanvas(baseCanvas, baseData, size, [
        { u: CHEEK_L.u, v: CHEEK_L.v + 0.02, rx: 0.105, ry: 0.085, scaleX: 1.36, scaleY: 1.25, du: -0.018 },
        { u: CHEEK_R.u, v: CHEEK_R.v + 0.02, rx: 0.105, ry: 0.085, scaleX: 1.36, scaleY: 1.25, du: 0.018 },
        { u: MOUTH.u, v: MOUTH.v, rx: 0.085, ry: 0.045, scaleX: 0.65, scaleY: 0.55 },
      ]);
    }

    case 'tongue': {
      const c = createWarpedCanvas(baseCanvas, baseData, size, [
        { u: MOUTH.u, v: MOUTH.v, rx: 0.08, ry: 0.05, scaleY: 1.25 },
        { u: BROW_L.u, v: BROW_L.v, rx: 0.07, ry: 0.04, dv: -0.012 },
        { u: BROW_R.u, v: BROW_R.v, rx: 0.07, ry: 0.04, dv: -0.012 },
      ]);
      const ctx = c.getContext('2d')!;
      ctx.save();
      const tx = MOUTH.u * size;
      const ty = (MOUTH.v + 0.018) * size;
      const tw = size * 0.034;
      const th = size * 0.042;
      const tGrad = ctx.createLinearGradient(tx, ty - th * 0.3, tx, ty + th);
      tGrad.addColorStop(0, '#9F1239');
      tGrad.addColorStop(0.35, '#F43F5E');
      tGrad.addColorStop(1, '#FB7185');
      ctx.fillStyle = tGrad;
      ctx.beginPath();
      ctx.moveTo(tx - tw, ty - th * 0.2);
      ctx.quadraticCurveTo(tx - tw * 1.05, ty + th, tx, ty + th);
      ctx.quadraticCurveTo(tx + tw * 1.05, ty + th, tx + tw, ty - th * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return c;
    }

    case 'cross': {
      return createWarpedCanvas(baseCanvas, baseData, size, [
        { u: BROW_L.u, v: BROW_L.v, rx: 0.07, ry: 0.04, du: 0.01, dv: 0.01 },
        { u: BROW_R.u, v: BROW_R.v, rx: 0.07, ry: 0.04, du: -0.01, dv: 0.01 },
      ]);
    }

    case 'fish': {
      return createWarpedCanvas(baseCanvas, baseData, size, [
        { u: CHEEK_L.u, v: CHEEK_L.v + 0.03, rx: 0.095, ry: 0.075, du: 0.032, scaleX: 0.75 },
        { u: CHEEK_R.u, v: CHEEK_R.v + 0.03, rx: 0.095, ry: 0.075, du: -0.032, scaleX: 0.75 },
        { u: MOUTH.u, v: MOUTH.v, rx: 0.09, ry: 0.055, scaleX: 0.45, scaleY: 1.3 },
      ]);
    }

    case 'dizzy': {
      const c = createWarpedCanvas(baseCanvas, baseData, size, [
        { u: BROW_L.u, v: BROW_L.v, rx: 0.07, ry: 0.04, dv: -0.016 },
        { u: BROW_R.u, v: BROW_R.v, rx: 0.07, ry: 0.04, dv: 0.014 },
        { u: MOUTH.u, v: MOUTH.v, rx: 0.08, ry: 0.05, du: 0.016, dv: 0.01 },
      ]);
      paintEyeOverlays(c.getContext('2d')!, size, { dizzy: true });
      return c;
    }

    case 'scrunch': {
      return createWarpedCanvas(baseCanvas, baseData, size, [
        { u: NOSE.u, v: NOSE.v - 0.02, rx: 0.18, ry: 0.16, scaleX: 0.78, scaleY: 0.76 },
        { u: MOUTH.u, v: MOUTH.v, rx: 0.09, ry: 0.05, dv: -0.022, scaleX: 0.8 },
      ]);
    }

    case 'raised': {
      return createWarpedCanvas(baseCanvas, baseData, size, [
        { u: BROW_L.u, v: BROW_L.v, rx: 0.075, ry: 0.045, dv: 0.015 },
        { u: BROW_R.u, v: BROW_R.v, rx: 0.075, ry: 0.045, dv: -0.026 },
        { u: 0.595, v: MOUTH.v, rx: 0.06, ry: 0.045, dv: -0.015 },
      ]);
    }

    case 'smug': {
      return createWarpedCanvas(baseCanvas, baseData, size, [
        { u: BROW_R.u, v: BROW_R.v, rx: 0.075, ry: 0.045, dv: -0.016 },
        { u: 0.595, v: MOUTH.v, rx: 0.065, ry: 0.05, du: 0.012, dv: -0.022 },
        { u: 0.415, v: MOUTH.v, rx: 0.065, ry: 0.05, dv: 0.008 },
      ]);
    }

    case 'deadpan': {
      return createWarpedCanvas(baseCanvas, baseData, size, [
        { u: 0.415, v: MOUTH.v, rx: 0.065, ry: 0.045, dv: 0.014 },
        { u: 0.595, v: MOUTH.v, rx: 0.065, ry: 0.045, dv: 0.014 },
        { u: MOUTH.u, v: MOUTH.v, rx: 0.08, ry: 0.04, scaleY: 0.6 },
      ]);
    }

    case 'yawn1':
    case 'yawn2':
    case 'yawn':
    case 'yawn4': {
      const openScale =
        name === 'yawn1' ? 1.25 : name === 'yawn2' ? 1.48 : name === 'yawn' ? 1.75 : 1.1;
      return createWarpedCanvas(baseCanvas, baseData, size, [
        { u: BROW_L.u, v: BROW_L.v, rx: 0.08, ry: 0.04, dv: -0.016 },
        { u: BROW_R.u, v: BROW_R.v, rx: 0.08, ry: 0.04, dv: -0.016 },
        { u: MOUTH.u, v: MOUTH.v, rx: 0.085, ry: 0.065, scaleX: 0.78, scaleY: openScale },
        { u: CHIN.u, v: CHIN.v, rx: 0.1, ry: 0.06, dv: (openScale - 1) * 0.025 },
      ]);
    }

    case 'sneeze1':
    case 'sneeze2': {
      const is2 = name === 'sneeze2';
      const c = createWarpedCanvas(baseCanvas, baseData, size, [
        ...(is2 ? buildEyeWarps({ closeL: 1, closeR: 1 }) : []),
        {
          u: NOSE.u,
          v: NOSE.v,
          rx: 0.15,
          ry: 0.14,
          dv: is2 ? 0.025 : -0.022,
          scaleY: is2 ? 0.78 : 1.15,
        },
        {
          u: MOUTH.u,
          v: MOUTH.v,
          rx: 0.09,
          ry: 0.055,
          scaleY: is2 ? 0.7 : 1.35,
        },
      ]);
      if (is2) paintEyeOverlays(c.getContext('2d')!, size, { wince: true });
      return c;
    }

    case 'gum1':
    case 'gum2':
    case 'gum3':
    case 'gumpop': {
      const c = createWarpedCanvas(baseCanvas, baseData, size, [
        { u: MOUTH.u, v: MOUTH.v, rx: 0.08, ry: 0.05, scaleX: 0.58 },
        { u: CHEEK_L.u, v: CHEEK_L.v, rx: 0.09, ry: 0.07, scaleX: 1.18 },
        { u: CHEEK_R.u, v: CHEEK_R.v, rx: 0.09, ry: 0.07, scaleX: 1.18 },
      ]);
      const ctx = c.getContext('2d')!;
      const bx = MOUTH.u * size;
      const by = (MOUTH.v + 0.005) * size;

      if (name === 'gumpop') {
        ctx.save();
        ctx.fillStyle = 'rgba(244, 114, 182, 0.88)';
        ctx.beginPath();
        ctx.ellipse(bx, by - size * 0.02, size * 0.085, size * 0.065, 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        const rad =
          size * (name === 'gum1' ? 0.038 : name === 'gum2' ? 0.072 : 0.115);
        ctx.save();
        const gGrad = ctx.createRadialGradient(
          bx - rad * 0.3,
          by - rad * 0.3,
          rad * 0.1,
          bx,
          by,
          rad
        );
        gGrad.addColorStop(0, '#FCE7F3');
        gGrad.addColorStop(0.45, '#F472B6');
        gGrad.addColorStop(0.88, '#DB2777');
        gGrad.addColorStop(1, 'rgba(157, 23, 77, 0.92)');
        ctx.fillStyle = gGrad;
        ctx.beginPath();
        ctx.arc(bx, by, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      return c;
    }

    case 'hearts': {
      const c = createWarpedCanvas(baseCanvas, baseData, size, [
        { u: 0.415, v: MOUTH.v, rx: 0.065, ry: 0.05, dv: -0.016 },
        { u: 0.595, v: MOUTH.v, rx: 0.065, ry: 0.05, dv: -0.016 },
      ]);
      paintEyeOverlays(c.getContext('2d')!, size, { hearts: true });
      return c;
    }

    case 'stars': {
      const c = createWarpedCanvas(baseCanvas, baseData, size, [
        { u: BROW_L.u, v: BROW_L.v, rx: 0.075, ry: 0.04, dv: -0.016 },
        { u: BROW_R.u, v: BROW_R.v, rx: 0.075, ry: 0.04, dv: -0.016 },
        { u: 0.415, v: MOUTH.v, rx: 0.065, ry: 0.05, dv: -0.015 },
        { u: 0.595, v: MOUTH.v, rx: 0.065, ry: 0.05, dv: -0.015 },
      ]);
      paintEyeOverlays(c.getContext('2d')!, size, { stars: true });
      return c;
    }

    case 'snore': {
      return createWarpedCanvas(baseCanvas, baseData, size, [
        { u: MOUTH.u, v: MOUTH.v, rx: 0.075, ry: 0.05, scaleX: 0.65, scaleY: 1.25 },
      ]);
    }

    case 'shy': {
      const c = createWarpedCanvas(baseCanvas, baseData, size, [
        { u: 0.415, v: MOUTH.v, rx: 0.06, ry: 0.045, dv: -0.012 },
        { u: 0.595, v: MOUTH.v, rx: 0.06, ry: 0.045, dv: -0.012 },
      ]);
      const ctx = c.getContext('2d')!;
      for (const ch of [CHEEK_L, CHEEK_R]) {
        const bx = ch.u * size;
        const by = (ch.v - 0.02) * size;
        const br = size * 0.055;
        const bGrad = ctx.createRadialGradient(bx, by, 0, bx, by, br);
        bGrad.addColorStop(0, 'rgba(244, 63, 94, 0.32)');
        bGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
      return c;
    }

    case 'sick': {
      const c = createWarpedCanvas(
        baseCanvas,
        baseData,
        size,
        [
          { u: CHEEK_L.u, v: CHEEK_L.v + 0.02, rx: 0.085, ry: 0.065, scaleX: 1.18 },
          { u: CHEEK_R.u, v: CHEEK_R.v + 0.02, rx: 0.085, ry: 0.065, scaleX: 1.18 },
          { u: MOUTH.u, v: MOUTH.v, rx: 0.08, ry: 0.045, dv: -0.01, scaleX: 0.7 },
        ],
        { skinTint: [110, 195, 115, 0.24] }
      );
      paintEyeOverlays(c.getContext('2d')!, size, { dizzy: true });
      return c;
    }

    case 'wind': {
      return createWarpedCanvas(baseCanvas, baseData, size, [
        { u: 0.5, v: 0.2, rx: 0.28, ry: 0.18, du: 0.026 },
        { u: CHEEK_L.u, v: CHEEK_L.v, rx: 0.1, ry: 0.08, du: 0.018 },
        { u: CHEEK_R.u, v: CHEEK_R.v, rx: 0.1, ry: 0.08, du: 0.018 },
      ]);
    }

    default: {
      // Subtle periorbital brow & temple micro-compliance for the 16 gaze directions
      const dirVectors: Record<string, [number, number]> = {
        right: [1, 0],
        ene: [0.92, -0.38],
        upright: [0.71, -0.71],
        nne: [0.38, -0.92],
        up: [0, -1],
        nnw: [-0.38, -0.92],
        upleft: [-0.71, -0.71],
        wnw: [-0.92, -0.38],
        left: [-1, 0],
        wsw: [-0.92, 0.38],
        downleft: [-0.71, 0.71],
        ssw: [-0.38, 0.92],
        down: [0, 1],
        sse: [0.38, 0.92],
        downright: [0.71, 0.71],
        ese: [0.92, 0.38],
      };
      const vec = dirVectors[name];
      if (vec) {
        const [gx, gy] = vec;
        return createWarpedCanvas(baseCanvas, baseData, size, [
          {
            u: BROW_L.u,
            v: BROW_L.v,
            rx: 0.08,
            ry: 0.042,
            du: gx * 0.0045,
            dv: gy * 0.0065,
          },
          {
            u: BROW_R.u,
            v: BROW_R.v,
            rx: 0.08,
            ry: 0.042,
            du: gx * 0.0045,
            dv: gy * 0.0065,
          },
        ]);
      }
      return createWarpedCanvas(baseCanvas, baseData, size, []);
    }
  }
}
