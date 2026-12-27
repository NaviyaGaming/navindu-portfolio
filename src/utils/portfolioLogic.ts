export const RING = [
  'e', 'ene', 'ne', 'nne', 'n', 'nnw', 'nw', 'wnw',
  'w', 'wsw', 'sw', 'ssw', 's', 'sse', 'se', 'ese',
] as const;

export type RingDirection = (typeof RING)[number];

export const EYEFILE: Record<string, string> = {
  e: 'right',
  ene: 'ene',
  ne: 'upright',
  nne: 'nne',
  n: 'up',
  nnw: 'nnw',
  nw: 'upleft',
  wnw: 'wnw',
  w: 'left',
  wsw: 'wsw',
  sw: 'downleft',
  ssw: 'ssw',
  s: 'down',
  sse: 'sse',
  se: 'downright',
  ese: 'ese',
  half: 'half',
  closed: 'closed',
};

const C22 = Math.cos(Math.PI / 8);
const S22 = Math.sin(Math.PI / 8);
const C45 = Math.SQRT1_2;

// Exact unit-circle ideal gaze vectors for all 16 compass ring sectors and named directions
export const GAZE_ANGLES: Record<string, [number, number]> = {
  rest: [0, 0],
  e: [1, 0],
  right: [1, 0],
  ene: [C22, -S22],
  ne: [C45, -C45],
  upright: [C45, -C45],
  nne: [S22, -C22],
  n: [0, -1],
  up: [0, -1],
  nnw: [-S22, -C22],
  nw: [-C45, -C45],
  upleft: [-C45, -C45],
  wnw: [-C22, -S22],
  w: [-1, 0],
  left: [-1, 0],
  wsw: [-C22, S22],
  sw: [-C45, C45],
  downleft: [-C45, C45],
  ssw: [-S22, C22],
  s: [0, 1],
  down: [0, 1],
  sse: [S22, C22],
  se: [C45, C45],
  downright: [C45, C45],
  ese: [C22, S22],
};

export const HAIRS = ['pink', 'blue', 'blonde'] as const;

export type FaceZone =
  | 'hair'
  | 'brow'
  | 'eyeL'
  | 'eyeR'
  | 'nose'
  | 'mouth'
  | 'chin'
  | 'cheek';

export function zoneAt(u: number, v: number): FaceZone {
  const a = (u - 0.505) / 0.225;
  const b = (v - 0.485) / 0.33;
  if (a * a + b * b > 1 || v < 0.23) return 'hair';
  if (v < 0.385) return 'brow';
  if (Math.abs(v - 0.444) < 0.05 && u > 0.33 && u < 0.46) return 'eyeL';
  if (Math.abs(v - 0.438) < 0.05 && u > 0.53 && u < 0.66) return 'eyeR';
  if (Math.abs(u - 0.5) < 0.055 && v < 0.6) return 'nose';
  if (v > 0.6 && v < 0.71 && Math.abs(u - 0.5) < 0.1) return 'mouth';
  return v > 0.71 ? 'chin' : 'cheek';
}

export function lerp(a: number, b: number, t: number): number {
  const clampedT = Math.max(0, Math.min(1, t));
  return a + (b - a) * clampedT;
}

export function lerpGazeVector(
  current: [number, number],
  target: [number, number],
  alpha: number
): [number, number] {
  return [
    lerp(current[0], target[0], alpha),
    lerp(current[1], target[1], alpha),
  ];
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes a small cross-fade blend factor in [0, 1] for blending between
 * adjacent gaze images around sector transitions (`0.5 +/- crossFadeWidth`).
 */
export function computeGazeCrossFade(
  rawProximity: number,
  crossFadeWidth = 0.25
): number {
  const halfW = Math.max(0.05, Math.min(0.5, crossFadeWidth));
  return smoothstep(0.5 - halfW, 0.5 + halfW, rawProximity);
}

/**
 * Maps a 2D cursor delta (dx, dy) to one of the 16 compass ring directions,
 * with optional angular hysteresis when `prevRing` is supplied to prevent
 * sector-boundary chatter during slow diagonal cursor movements.
 */
export function ringFor(
  dx: number,
  dy: number,
  prevRing?: string
): RingDirection {
  const sectorStep = Math.PI / 8;
  const angle =
    ((Math.atan2(-dy, dx) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const exactSector = angle / sectorStep;
  const nearestIdx = Math.round(exactSector) % 16;

  if (prevRing) {
    const prevIdx = RING.indexOf(prevRing as RingDirection);
    if (prevIdx >= 0 && prevIdx !== nearestIdx) {
      let diff = exactSector - prevIdx;
      if (diff > 8) diff -= 16;
      if (diff < -8) diff += 16;
      if (Math.abs(diff) < 0.66) {
        return RING[prevIdx];
      }
    }
  }

  return RING[nearestIdx];
}

export interface RingInterpolationResult {
  ring: RingDirection | 'rest';
  primaryRing: RingDirection;
  secondaryRing: RingDirection;
  primaryFile: string;
  secondaryFile: string;
  primaryVector: [number, number];
  secondaryVector: [number, number];
  sectorBlend: number;
  crossFade: number;
  restBlend: number;
  radialMagnitude: number;
  gazeX: number;
  gazeY: number;
}

/**
 * Soft-interpolation layer between gaze direction states:
 * Computes the two bracketing ideal gaze states (`primaryRing`, `secondaryRing`),
 * their texture file keys (`primaryFile`, `secondaryFile`), and both a continuous
 * proximity blend (`sectorBlend`) and a localized shader cross-fade factor
 * (`crossFade` in [0, 1]) for blending between adjacent gaze images, plus a radial
 * `restBlend` factor when the cursor is near the center of the face.
 */
export function interpolateRingGaze(
  dx: number,
  dy: number,
  prevRing?: string,
  crossFadeWidth = 0.25
): RingInterpolationResult {
  const dist = Math.hypot(dx, dy);
  const sectorStep = Math.PI / 8;
  const angle =
    ((Math.atan2(-dy, dx) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const exactSector = angle / sectorStep;

  const idx0 = Math.floor(exactSector) % 16;
  const idx1 = (idx0 + 1) % 16;
  const frac = exactSector - Math.floor(exactSector);

  const primaryRing = RING[idx0];
  const secondaryRing = RING[idx1];
  const primaryFile = EYEFILE[primaryRing] || 'rest';
  const secondaryFile = EYEFILE[secondaryRing] || 'rest';

  const v0 = GAZE_ANGLES[primaryRing];
  const v1 = GAZE_ANGLES[secondaryRing];

  // Vector-proximity blend calculation:
  // Measure cosine similarity (dot product) of the normalized cursor vector to V0 and V1
  let rawProximity = frac;
  if (dist > 1e-5) {
    const ux = dx / dist;
    const uy = dy / dist;
    const minCos = Math.cos(sectorStep);
    const w0 = Math.max(0, ux * v0[0] + uy * v0[1] - minCos);
    const w1 = Math.max(0, ux * v1[0] + uy * v1[1] - minCos);
    if (w0 + w1 > 1e-6) {
      rawProximity = w1 / (w0 + w1);
    }
  }
  const sectorBlend = smoothstep(0, 1, rawProximity);
  const crossFade = computeGazeCrossFade(rawProximity, crossFadeWidth);

  // Smooth C2 radial response curve and radial rest cross-fade factor
  const deadzone = 0.022;
  const effectiveDist = Math.max(0, dist - deadzone);
  const radialMagnitude = Math.tanh(effectiveDist * 2.35);
  const restBlend = 1 - smoothstep(0.02, 0.19, dist);

  const stabilizedRing = ringFor(dx, dy, prevRing);
  const restCutoff = prevRing === 'rest' ? 0.095 : 0.065;
  const ring: RingDirection | 'rest' =
    dist < restCutoff ? 'rest' : stabilizedRing;

  // Interpolate the two adjacent ideal gaze vectors by `sectorBlend`
  const ix = v0[0] + (v1[0] - v0[0]) * sectorBlend;
  const iy = v0[1] + (v1[1] - v0[1]) * sectorBlend;
  const iLen = Math.hypot(ix, iy) || 1;

  const gazeX = (ix / iLen) * radialMagnitude;
  const gazeY = (iy / iLen) * radialMagnitude;

  return {
    ring,
    primaryRing,
    secondaryRing,
    primaryFile,
    secondaryFile,
    primaryVector: v0,
    secondaryVector: v1,
    sectorBlend: Number(sectorBlend.toFixed(4)),
    crossFade: Number(crossFade.toFixed(4)),
    restBlend: Number(restBlend.toFixed(4)),
    radialMagnitude: Number(radialMagnitude.toFixed(4)),
    gazeX: Number(gazeX.toFixed(4)),
    gazeY: Number(gazeY.toFixed(4)),
  };
}

/**
 * Computes a continuous, soft-saturated 2D gaze target (gx, gy) in [-1, 1]
 * from pointer UV coordinates (pu, pv) and smooth scroll momentum using
 * `interpolateRingGaze`.
 */
export function computeRealisticGazeTarget(
  pu: number,
  pv: number,
  scrollLook: number,
  prevRing?: string
): [number, number] {
  const eyeCenterU = 0.501;
  const eyeCenterV = 0.441;
  const dx = (pu - eyeCenterU) * 0.95;
  const dy = (pv - eyeCenterV) * 1.08;

  const interp = interpolateRingGaze(dx, dy, prevRing);

  const clampedScroll = Math.max(-0.6, Math.min(1, scrollLook));
  const blend = Math.min(1, Math.abs(clampedScroll));
  const gx = interp.gazeX * (1 - blend * 0.45);
  const gy = interp.gazeY * (1 - blend) + clampedScroll * 0.88;

  return [
    Number(Math.max(-1, Math.min(1, gx)).toFixed(4)),
    Number(Math.max(-1, Math.min(1, gy)).toFixed(4)),
  ];
}

export function calculateMarqueeOffset(
  scrollY: number,
  sectionTop: number,
  innerHeight: number
): number {
  return (scrollY - sectionTop + innerHeight) * 0.3;
}

export function calculateRow1TranslateX(offset: number): number {
  return offset - 200;
}

export function calculateRow2TranslateX(offset: number): number {
  return -(offset - 200);
}

export function calculateCardTargetScale(
  index: number,
  totalCards: number
): number {
  return Number((1 - (totalCards - 1 - index) * 0.03).toFixed(4));
}

export function calculateCharScrollRange(
  charIndex: number,
  totalChars: number
): [number, number] {
  const safeTotal = Math.max(1, totalChars);
  const start = charIndex / safeTotal;
  const end = start + 1 / safeTotal;
  return [start, end];
}
