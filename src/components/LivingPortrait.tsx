import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  PORTRAIT_SRC,
  extractNavinduHead,
  buildNavinduExpression,
} from '../utils/navinduFaceSynthesizer';
import {
  EYEFILE,
  GAZE_ANGLES,
  HAIRS,
  zoneAt,
  ringFor,
  lerpGazeVector,
  interpolateRingGaze,
  computeRealisticGazeTarget,
} from '../utils/portfolioLogic';

declare global {
  interface Window {
    __faceEngine?: boolean;
    __gazeEngineConfig?: {
      lerpRate: number;
      crossFadeWidth: number;
      lerp: (a: number, b: number, t: number) => number;
      lerpGazeVector: (
        currentVec: [number, number],
        targetVec: [number, number],
        alpha: number
      ) => [number, number];
      computeCrossFade: (proximity: number, width?: number) => number;
    };
    __faceState?: {
      eyeNow: string;
      primaryFile: string;
      secondaryFile: string;
      sectorBlend: number;
      crossFade: number;
      restBlend: number;
      lerpGazeVec: [number, number];
      gazeLX: number;
      gazeLY: number;
      gazeRX: number;
      gazeRY: number;
      blinkL: number;
      blinkR: number;
      scrollLook: number;
    };
  }
}

const ALL_EXPRESSION_NAMES = [
  'rest', 'closed', 'half',
  'left', 'right', 'up', 'down',
  'upleft', 'upright', 'downleft', 'downright',
  'ene', 'nne', 'nnw', 'wnw', 'wsw', 'ssw', 'sse', 'ese',
  'shock', 'tongue', 'cross', 'angry', 'scrunch',
  'winkr', 'winkl', 'raised', 'puff', 'laugh',
  'yawn', 'yawn1', 'yawn2', 'yawn4',
  'grin', 'kiss', 'cry', 'smug', 'scared', 'fish',
  'blue', 'blonde', 'pink',
  'dizzy', 'wind', 'ouch', 'deadpan',
  'whistle1', 'whistle2', 'sneeze1', 'sneeze2',
  'gum1', 'gum2', 'gum3', 'gumpop',
  'hearts', 'stars', 'snore', 'shy', 'sick',
];

// Stylized comic overlays that replace the eye area
const STYLIZED_EYE_FACES = new Set([
  'hearts',
  'stars',
  'ouch',
  'dizzy',
  'sick',
  'snore',
]);

export default function LivingPortrait() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fallbackRef = useRef<HTMLImageElement>(null);
  const flyRef = useRef<SVGSVGElement>(null);
  const handRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const fallback = fallbackRef.current;
    const fly = flyRef.current;
    const hand = handRef.current;
    if (!wrap || !canvas || !fallback || !fly || !hand) return;

    const contextGL = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
    });
    if (!contextGL) return;
    const gl = contextGL;

    window.__faceEngine = true;
    let destroyed = false;
    let rafId = 0;

    const SHEETW = window.innerWidth < 760 ? 512 : 768;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const OVER = 1.7;
    const N = 72;
    const M = N + 1;
    const SPAN = OVER / N;
    const ORIGIN = 0.5 - OVER / 2;
    const WOBBLE = 2.3 * 2 * Math.PI;
    const REACH = 0.085 / SPAN;
    const C = REACH * WOBBLE;
    const GAMMA = 2 * 0.14 * WOBBLE;
    const NU = 0.2 * C;

    // Vertex Shader with 3D pseudo-depth facial parallax when tracking cursor/scroll
    const VS = `
      attribute vec2 a, d;
      attribute float s;
      varying vec2 vUv;
      varying float vS;
      uniform vec2 lean;
      uniform vec2 headTurn;
      uniform float overS;
      void main() {
        vUv = a;
        vS = s;
        // Central facial features (nose bridge, eyes, cheekbones, chin) sit forward in 3D Z-space
        float dx = (a.x - 0.50) / 0.19;
        float dy = (a.y - 0.49) / 0.24;
        float faceDepth = exp(-(dx * dx + dy * dy));
        vec2 p = a + d + lean + headTurn * faceDepth;
        gl_Position = vec4(vec2(p.x - 0.5, 0.5 - p.y) * 2.0 / overS, 0.0, 1.0);
      }
    `;

    // Fragment Shader with Vector-Proximity Soft-Interpolation Layer:
    // Cross-fades continuously between adjacent gaze state textures (faceA, faceB)
    // and resting neutral state (faceRest) based on cursor proximity to ideal gaze vectors,
    // while soft-blending dual-state oculomotor iris/sclera samples inside the palpebral fissure.
    const FS = `
      precision highp float;
      varying vec2 vUv;
      varying float vS;
      uniform sampler2D faceA, faceB, faceRest;
      uniform float fade;
      uniform float uCrossFade;
      uniform float uRestBlend;
      uniform vec2 uPrimaryVec;
      uniform vec2 uSecondaryVec;
      uniform vec2 uGazeL;
      uniform vec2 uGazeR;
      uniform vec2 uBlink;
      uniform float uEyeScale;
      uniform float uShaderEyes;

      const float COS_A = 0.9987;
      const float SIN_A = -0.0508;

      vec2 rotEye(vec2 v) {
        return vec2(v.x * COS_A - v.y * SIN_A, v.x * SIN_A + v.y * COS_A);
      }

      vec2 unrotEye(vec2 v) {
        return vec2(v.x * COS_A + v.y * SIN_A, -v.x * SIN_A + v.y * COS_A);
      }

      // Computes localized cross-fade factor in the shader for blending adjacent gaze images
      float getCrossFade() {
        float hw = clamp(uCrossFade, 0.05, 0.5);
        return smoothstep(0.5 - hw, 0.5 + hw, fade);
      }

      // Soft-interpolation across primary gaze state (faceA), adjacent gaze state (faceB),
      // and radial resting state (faceRest)
      vec4 sampleFace(vec2 uv) {
        float cf = getCrossFade();
        vec4 dirCol = mix(texture2D(faceA, uv), texture2D(faceB, uv), cf);
        return mix(dirCol, texture2D(faceRest, uv), uRestBlend);
      }

      // Piecewise-smooth horizontal eyeball remapping inside [-1, 1]:
      // - The iris [-r0 + s, r0 + s] translates rigidly (slope 1.0) to [-r0, r0]
      // - The left sclera [-1, -r0 + s] maps smoothly to the real photographic left sclera [-1, -r0]
      // - The right sclera [r0 + s, 1] maps smoothly to the real photographic right sclera [r0, 1]
      float remapEyeX(float xn, float s) {
        float r0 = 0.44;
        float leftEdge = -r0 + s;
        float rightEdge = r0 + s;

        float srcLeft = -1.0 + (xn + 1.0) * (1.0 - r0) / max(0.12, leftEdge + 1.0);
        float srcIris = xn - s;
        float srcRight = r0 + (xn - rightEdge) * (1.0 - r0) / max(0.12, 1.0 - rightEdge);

        float wLeft = smoothstep(leftEdge - 0.08, leftEdge + 0.08, xn);
        float wRight = smoothstep(rightEdge - 0.08, rightEdge + 0.08, xn);

        float res = mix(srcLeft, srcIris, wLeft);
        res = mix(res, srcRight, wRight);
        return clamp(res, -1.0, 1.0);
      }

      vec4 sampleOculomotorState(
        vec2 d,
        vec2 center,
        float xn,
        float rx,
        float arch,
        float yTop,
        float yBot,
        float yTopRest,
        float yBotRest,
        vec2 stateGaze
      ) {
        float sX = clamp(stateGaze.x * 0.32, -0.35, 0.35);
        float srcXn = remapEyeX(xn, sX);
        float srcX = srcXn * rx;

        float fissureT = clamp((d.y - yTop) / max(0.003, yBot - yTop), 0.0, 1.0);
        float baseRestY = mix(yTopRest, yBotRest, fissureT);

        float irisHorizWeight = exp(-(srcXn * srcXn) / (0.52 * 0.52));
        float vertIrisShift = stateGaze.y * 0.0046 * arch * irisHorizWeight;
        float rawSrcY = baseRestY - vertIrisShift;
        float srcY = clamp(rawSrcY, yTopRest * 0.88, yBotRest * 0.88);

        vec4 eyeSample = sampleFace(center + unrotEye(vec2(srcX, srcY)));

        vec2 irisCenterNow = vec2(sX * rx, stateGaze.y * 0.0052);
        float rFromIris = length((d - irisCenterNow) * vec2(1.0, 1.06));
        float rIris = 0.0145;
        float verticalScleraReveal = smoothstep(rIris * 0.86, rIris * 1.06, rFromIris) *
                                     irisHorizWeight *
                                     smoothstep(0.12, 0.65, abs(stateGaze.y));

        if (verticalScleraReveal > 0.001) {
          vec4 realScleraL = sampleFace(center + unrotEye(vec2(-rx * 0.62, 0.0)));
          vec4 realScleraR = sampleFace(center + unrotEye(vec2(rx * 0.68, 0.0)));
          vec4 realSclera = mix(realScleraL, realScleraR, 0.6);
          float vertShade = stateGaze.y < 0.0 ? 0.92 : 0.78;
          eyeSample.rgb = mix(eyeSample.rgb, realSclera.rgb * vertShade, verticalScleraReveal * 0.72);
        }

        return eyeSample;
      }

      vec4 evalEye(vec2 uv, vec4 baseCol, vec2 center, vec2 springGaze, float blink) {
        vec2 d = rotEye(uv - center);

        // Exact sub-pixel measured palpebral fissure dimensions of Navindu's eye
        float rx = 0.0320;
        float ryTop = 0.0098 * uEyeScale;
        float ryBot = 0.0092 * mix(1.0, 1.12, clamp(uEyeScale - 1.0, 0.0, 0.4));

        if (abs(d.x) > rx * 1.35 || abs(d.y) > 0.028) {
          return baseCol;
        }

        // Blend the ideal primary/secondary gaze vectors with the lerp-interpolated gaze vector
        float cf = getCrossFade();
        float activeMag = clamp(length(springGaze), 0.0, 1.0) * (1.0 - uRestBlend * 0.85);
        vec2 idealA = mix(springGaze, uPrimaryVec * activeMag, 0.28);
        vec2 idealB = mix(springGaze, uSecondaryVec * activeMag, 0.28);
        vec2 gaze = mix(idealA, idealB, cf);

        float xn = clamp(d.x / rx, -1.0, 1.0);
        float arch = max(0.0, 1.0 - xn * xn);

        float yTopRest = -ryTop * arch;
        float yBotRest = ryBot * arch;

        // Physiological eyelid coupling:
        // Upper and lower eyelids naturally follow vertical eyeball rotation
        float lidFollowTop = (gaze.y > 0.0 ? gaze.y * 0.0048 : gaze.y * 0.0030) * arch;
        float lidFollowBot = gaze.y * 0.0024 * arch;

        float closedY = yBotRest * 0.72;
        float yTop = mix(yTopRest + lidFollowTop, closedY, blink);
        float yBot = mix(yBotRest + lidFollowBot, closedY, blink * 0.22);

        float xMask = 1.0 - smoothstep(rx * 0.78, rx * 1.05, abs(d.x));

        // 1. Upper & Lower Eyelid Skin Remapping (outside the moving palpebral fissure)
        float lidTopAnchor = -0.022;
        float lidBotAnchor = 0.020;

        if (d.y < yTop + 0.0018 && d.y > lidTopAnchor && xMask > 0.001) {
          float t = (d.y - lidTopAnchor) / max(0.003, yTop - lidTopAnchor);
          float srcY = mix(lidTopAnchor, yTopRest, t);
          float srcX = d.x - gaze.x * 0.0016 * arch * (1.0 - blink);
          vec4 lidCol = sampleFace(center + unrotEye(vec2(srcX, srcY)));

          float creaseDist = abs(d.y - yTop);
          float crease = exp(-(creaseDist * creaseDist) / (0.0016 * 0.0016)) * arch * blink;
          lidCol.rgb *= (1.0 - 0.35 * crease);

          float lidMask = smoothstep(yTop + 0.0018, yTop - 0.0012, d.y) *
                          smoothstep(lidTopAnchor, lidTopAnchor + 0.005, d.y) *
                          xMask;
          baseCol = mix(baseCol, lidCol, lidMask);
        }

        if (d.y > yBot - 0.0015 && d.y < lidBotAnchor && xMask > 0.001) {
          float t = (d.y - yBot) / max(0.003, lidBotAnchor - yBot);
          float srcY = mix(yBotRest, lidBotAnchor, clamp(t, 0.0, 1.0));
          float srcX = d.x - gaze.x * 0.0012 * arch;
          vec4 botLidCol = sampleFace(center + unrotEye(vec2(srcX, srcY)));
          float botMask = smoothstep(yBot - 0.0015, yBot + 0.0012, d.y) *
                          smoothstep(lidBotAnchor, lidBotAnchor - 0.005, d.y) *
                          xMask;
          baseCol = mix(baseCol, botLidCol, botMask);
        }

        // 2. Inside the Palpebral Fissure: Soft-Interpolated Dual Gaze State Sampling
        float openMask = smoothstep(yTop - 0.0012, yTop + 0.0014, d.y) *
                         smoothstep(yBot + 0.0014, yBot - 0.0012, d.y) *
                         xMask *
                         (1.0 - smoothstep(0.84, 0.96, blink));

        if (openMask > 0.001) {
          vec4 samplePrimary = sampleOculomotorState(
            d, center, xn, rx, arch, yTop, yBot, yTopRest, yBotRest, idealA
          );
          vec4 sampleSecondary = sampleOculomotorState(
            d, center, xn, rx, arch, yTop, yBot, yTopRest, yBotRest, idealB
          );
          // Cross-fade between primary and secondary gaze states using shader cross-fade factor
          vec4 eyeSample = mix(samplePrimary, sampleSecondary, cf);

          // Subtle upper-eyelid ambient occlusion shadow during downward scroll/gaze
          float topDist = max(0.0, d.y - yTop);
          float topShadow = 1.0 - 0.20 * exp(-(topDist * topDist) / (0.0022 * 0.0022)) * max(0.0, gaze.y);
          eyeSample.rgb *= topShadow;

          // Subtle wet corneal specular micro-glint parallax as the eye rotates
          vec2 irisCenterNow = vec2(clamp(gaze.x * 0.32, -0.35, 0.35) * rx, gaze.y * 0.0052);
          vec2 glintPos = irisCenterNow * 0.62 + vec2(-0.0028, -0.0020);
          float glintDist = length((d - glintPos) * vec2(1.0, 1.2));
          float glint = exp(-(glintDist * glintDist) / (0.0019 * 0.0019)) * 0.18 * length(gaze);
          eyeSample.rgb += glint * eyeSample.a;

          baseCol = mix(baseCol, eyeSample, openMask);
        }

        return baseCol;
      }

      void main() {
        if (vUv.x < 0.0 || vUv.y < 0.0 || vUv.x > 1.0 || vUv.y > 1.0) {
          gl_FragColor = vec4(0.0);
          return;
        }
        vec4 c = sampleFace(vUv);
        if (c.a < 0.004) {
          gl_FragColor = vec4(0.0);
          return;
        }
        if (uShaderEyes > 0.001) {
          vec4 eyeCol = c;
          eyeCol = evalEye(vUv, eyeCol, vec2(0.4155, 0.4437), uGazeL, uBlink.x);
          eyeCol = evalEye(vUv, eyeCol, vec2(0.5865, 0.4375), uGazeR, uBlink.y);
          c = mix(c, eyeCol, uShaderEyes);
        }
        gl_FragColor = vec4(c.rgb * vS, c.a);
      }
    `;

    const sh = (t: number, s: string) => {
      const o = gl.createShader(t)!;
      gl.shaderSource(o, s);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(o));
      }
      return o;
    };

    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    gl.useProgram(pr);

    const U: Record<string, WebGLUniformLocation | null> = {
      over_: gl.getUniformLocation(pr, 'overS'),
      lean: gl.getUniformLocation(pr, 'lean'),
      headTurn: gl.getUniformLocation(pr, 'headTurn'),
      faceA: gl.getUniformLocation(pr, 'faceA'),
      faceB: gl.getUniformLocation(pr, 'faceB'),
      faceRest: gl.getUniformLocation(pr, 'faceRest'),
      fade: gl.getUniformLocation(pr, 'fade'),
      uCrossFade: gl.getUniformLocation(pr, 'uCrossFade'),
      uRestBlend: gl.getUniformLocation(pr, 'uRestBlend'),
      uPrimaryVec: gl.getUniformLocation(pr, 'uPrimaryVec'),
      uSecondaryVec: gl.getUniformLocation(pr, 'uSecondaryVec'),
      uGazeL: gl.getUniformLocation(pr, 'uGazeL'),
      uGazeR: gl.getUniformLocation(pr, 'uGazeR'),
      uBlink: gl.getUniformLocation(pr, 'uBlink'),
      uEyeScale: gl.getUniformLocation(pr, 'uEyeScale'),
      uShaderEyes: gl.getUniformLocation(pr, 'uShaderEyes'),
    };
    gl.uniform1f(U.over_, OVER);
    gl.uniform1i(U.faceA, 0);
    gl.uniform1i(U.faceB, 1);
    gl.uniform1i(U.faceRest, 2);
    gl.uniform1f(U.uCrossFade, 0.25);
    gl.uniform1f(U.uRestBlend, 1.0);
    gl.uniform2f(U.uPrimaryVec, 0.0, 0.0);
    gl.uniform2f(U.uSecondaryVec, 0.0, 0.0);
    gl.uniform1f(U.uEyeScale, 1.0);
    gl.uniform1f(U.uShaderEyes, 1.0);

    // ---- Soft stretchy sheet physics (damped wave equation) ----
    const count = M * M;
    const ux = new Float32Array(count);
    const uy = new Float32Array(count);
    const vx = new Float32Array(count);
    const vy = new Float32Array(count);
    const rest = new Float32Array(count * 2);
    const dyn = new Float32Array(count * 3);
    const sx = new Float32Array(count);
    const sy = new Float32Array(count);

    for (let j = 0, k = 0; j < M; j++) {
      for (let i = 0; i < M; i++) {
        rest[k++] = ORIGIN + i * SPAN;
        rest[k++] = ORIGIN + j * SPAN;
      }
    }

    const idx = new Uint16Array(N * N * 6);
    for (let j = 0, k = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const a = j * M + i;
        const b = a + 1;
        const c = a + M;
        const d = c + 1;
        idx[k++] = a;
        idx[k++] = c;
        idx[k++] = b;
        idx[k++] = b;
        idx[k++] = c;
        idx[k++] = d;
      }
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, rest, gl.STATIC_DRAW);
    const aa = gl.getAttribLocation(pr, 'a');
    gl.enableVertexAttribArray(aa);
    gl.vertexAttribPointer(aa, 2, gl.FLOAT, false, 0, 0);

    const dynBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
    gl.bufferData(gl.ARRAY_BUFFER, dyn, gl.DYNAMIC_DRAW);
    const ad = gl.getAttribLocation(pr, 'd');
    const as = gl.getAttribLocation(pr, 's');
    gl.enableVertexAttribArray(ad);
    gl.vertexAttribPointer(ad, 2, gl.FLOAT, false, 12, 0);
    gl.enableVertexAttribArray(as);
    gl.vertexAttribPointer(as, 1, gl.FLOAT, false, 12, 8);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    let brush: {
      u: number;
      v: number;
      list: [number, number, number, number][];
      px: number;
      py: number;
    } | null = null;

    function takeHold(u: number, v: number, radius = 0.22) {
      const list: [number, number, number, number][] = [];
      for (let k = 0; k < count; k++) {
        const dx = rest[k * 2] + ux[k] - u;
        const dy = rest[k * 2 + 1] + uy[k] - v;
        const w = Math.exp(-(dx * dx + dy * dy) / (radius * radius));
        if (w > 0.02) list.push([k, w, ux[k], uy[k]]);
      }
      brush = { u, v, list, px: 0, py: 0 };
    }

    // Untangle step: prevents triangles from folding over themselves
    const GAP = SPAN * 0.34;
    const lineA = new Float32Array(M);
    const lineB = new Float32Array(M);
    const lineP = new Float32Array(M);

    function order(
      start: number,
      stride: number,
      field: Float32Array,
      base: Float32Array
    ) {
      for (let i = 0; i < M; i++) {
        const k = start + i * stride;
        lineP[i] = base[k] + field[k];
      }
      lineA[0] = lineP[0];
      for (let i = 1; i < M; i++) {
        lineA[i] = Math.max(lineP[i], lineA[i - 1] + GAP);
      }
      lineB[N] = lineP[N];
      for (let i = N - 1; i >= 0; i--) {
        lineB[i] = Math.min(lineP[i], lineB[i + 1] - GAP);
      }
      for (let i = 0; i < M; i++) {
        const k = start + i * stride;
        field[k] = (lineA[i] + lineB[i]) / 2 - base[k];
      }
    }

    const restX = new Float32Array(count);
    const restY = new Float32Array(count);
    for (let k = 0; k < count; k++) {
      restX[k] = rest[k * 2];
      restY[k] = rest[k * 2 + 1];
    }

    function untangle() {
      for (let pass = 0; pass < 2; pass++) {
        for (let j = 0; j < M; j++) order(j * M, 1, sx, restX);
        for (let i = 0; i < M; i++) order(i, M, sy, restY);
      }
    }

    const H = 1 / 240;
    let simLeft = 0;

    function step(dt: number) {
      const c2 = C * C;
      const wo2 = WOBBLE * WOBBLE;
      for (let j = 1; j < N; j++) {
        for (let i = 1; i < N; i++) {
          const k = j * M + i;
          const l = k - 1;
          const r = k + 1;
          const t = k - M;
          const b = k + M;
          const lx = ux[l] + ux[r] + ux[t] + ux[b] - 4 * ux[k];
          const ly = uy[l] + uy[r] + uy[t] + uy[b] - 4 * uy[k];
          const lvx = vx[l] + vx[r] + vx[t] + vx[b] - 4 * vx[k];
          const lvy = vy[l] + vy[r] + vy[t] + vy[b] - 4 * vy[k];
          vx[k] += (c2 * lx - wo2 * ux[k] - GAMMA * vx[k] + NU * lvx) * dt;
          vy[k] += (c2 * ly - wo2 * uy[k] - GAMMA * vy[k] + NU * lvy) * dt;
        }
      }
      if (brush) {
        for (const [k, w, u0, v0] of brush.list) {
          const K = 3000 * w;
          const D = 90 * w;
          vx[k] += ((u0 + brush.px * w - ux[k]) * K - vx[k] * D) * dt;
          vy[k] += ((v0 + brush.py * w - uy[k]) * K - vy[k] * D) * dt;
        }
      }
      for (let k = 0; k < count; k++) {
        ux[k] += vx[k] * dt;
        uy[k] += vy[k] * dt;
      }
    }

    function poke(u: number, v: number, dx: number, dy: number, radius = 0.09) {
      for (let k = 0; k < count; k++) {
        const ax = rest[k * 2] - u;
        const ay = rest[k * 2 + 1] - v;
        const w = Math.exp(-(ax * ax + ay * ay) / (radius * radius));
        vx[k] += dx * w;
        vy[k] += dy * w;
      }
    }

    // ---- WebGL textures ----
    const tex: Record<string, WebGLTexture> = {};
    let baseCanvas: HTMLCanvasElement | null = null;
    let baseImageData: ImageData | null = null;

    const param = () => {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    };
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

    function upload(name: string, img: TexImageSource) {
      if (destroyed) return;
      const t = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      param();
      tex[name] = t;
    }

    function ensureTex(name: string): WebGLTexture | undefined {
      if (tex[name]) return tex[name];
      if (!baseCanvas || !baseImageData) return undefined;
      const exprCanvas = buildNavinduExpression(
        name,
        baseCanvas,
        baseImageData,
        SHEETW
      );
      upload(name, exprCanvas);
      return tex[name];
    }

    let alphaMap: Uint8ClampedArray | null = null;
    function hitMap(img: CanvasImageSource) {
      const a = document.createElement('canvas');
      a.width = a.height = 128;
      const ac = a.getContext('2d', { willReadFrequently: true })!;
      ac.drawImage(img, 0, 0, 128, 128);
      alphaMap = ac.getImageData(0, 0, 128, 128).data;
    }

    // ---- Idle Acts & Zones ----
    const SPOT = {
      nose: [0.5, 0.525] as [number, number],
      brow: [0.5, 0.36] as [number, number],
      cheekR: [0.65, 0.56] as [number, number],
      cheekL: [0.35, 0.56] as [number, number],
      mouth: [0.503, 0.642] as [number, number],
    };

    type ActStep = [
      string,
      number,
      number,
      {
        jolt?: [number, number, number, number, number];
        lean?: [number, number];
        wake?: number;
        call?: (now: number) => void;
      }?
    ];

    const ACTS: Record<string, ActStep[] | 'fly' | 'tug' | 'hair'> = {
      yawn: [
        ['yawn1', 140, 240],
        ['yawn2', 140, 200],
        ['yawn', 170, 900],
        ['yawn2', 150, 130],
        ['yawn4', 180, 700],
      ],
      whistle: [
        ['whistle1', 150, 700],
        ['whistle2', 100, 700],
        ['whistle1', 100, 620],
        ['whistle2', 100, 620],
      ],
      shifty: [
        ['eye:w', 60, 520],
        ['eye:e', 60, 600],
        ['eye:w', 60, 400],
        ['eye:rest', 60, 260],
      ],
      roll: [
        ['eye:w', 70, 200],
        ['eye:wnw', 50, 55],
        ['eye:nw', 50, 55],
        ['eye:nnw', 50, 60],
        ['eye:n', 50, 140],
        ['eye:nne', 50, 60],
        ['eye:ne', 50, 55],
        ['eye:ene', 50, 55],
        ['eye:e', 50, 240],
        ['eye:rest', 90, 200],
        ['deadpan', 120, 700],
      ],
      sneeze: [
        ['sneeze1', 130, 380],
        ['half', 90, 120],
        ['sneeze1', 90, 560],
        ['sneeze2', 50, 300, { jolt: [0.5, 0.6, 0, 1.5, 0.34], lean: [0, 0.03] }],
        ['dizzy', 110, 620],
        ['shy', 140, 650],
      ],
      gum: [
        ['gum1', 130, 800],
        ['gum2', 180, 460],
        ['gum3', 200, 760],
        ['gumpop', 40, 1300, { jolt: [0.5, 0.63, 0, -1.1, 0.3] }],
        ['deadpan', 200, 700],
        ['laugh', 130, 700],
      ],
      doze: [
        ['half', 450, 700, { lean: [0.006, 0.006] }],
        ['closed', 320, 500, { lean: [0.012, 0.012] }],
        ['half', 200, 340],
        ['closed', 400, 1100, { lean: [0.02, 0.02] }],
        ['snore', 260, 3400, { lean: [0.03, 0.03], wake: 1 }],
        ['shock', 50, 650, { jolt: [0.5, 0.5, 0, -0.9, 0.3] }],
      ],
      flirt: [
        ['smug', 130, 520],
        ['winkr', 80, 420],
        ['kiss', 120, 560],
        ['hearts', 120, 900],
        ['shy', 160, 620],
      ],
      cheeky: [
        ['winkl', 90, 340],
        ['tongue', 110, 900],
        ['grin', 120, 620],
      ],
      cross: [
        ['cross', 140, 800],
        ['fish', 130, 800],
        ['puff', 120, 700, { jolt: [0.5, 0.6, 0, -0.25, 0.3] }],
        ['laugh', 90, 800],
      ],
      sad: [
        ['raised', 140, 500],
        ['cry', 240, 1500],
        ['shy', 200, 520],
      ],
      wow: [
        ['stars', 130, 1000],
        ['grin', 140, 640],
      ],
      fly: 'fly',
      tug: 'tug',
      hair: 'hair',
    };

    const ROTATION = [
      'yawn', 'shifty', 'gum', 'fly', 'flirt', 'roll', 'sneeze',
      'hair', 'tug', 'cross', 'whistle', 'doze', 'cheeky', 'wow', 'sad',
    ];

    const ZONES: {
      hover: Record<string, string>;
      tap: Record<string, string>;
    } = {
      hover: { mouth: 'kiss' },
      tap: {
        brow: 'angry',
        eyeL: 'winkl',
        eyeR: 'winkr',
        nose: 'act:sneeze',
        mouth: 'tongue',
        cheek: 'puff',
        chin: 'laugh',
      },
    };

    // ---- State ----
    let ready = false;
    let tStart = 0;
    let last = performance.now();
    let mx = 0;
    let my = 0;
    let pu = 0.501;
    let pv = 0.441;
    let smoothPu = 0.501;
    let smoothPv = 0.441;
    let onHead = false;
    let zone: string | null = null;
    let zoneSince = 0;
    let lastInput = -1e9;
    let awake = false;
    let pressed = false;
    let downAt = 0;
    let downU = 0;
    let downV = 0;
    let lastX = 0;
    let lastY = 0;
    let speed = 0;
    let shake = 0;
    let moodFace: string | null = null;
    let moodUntil = 0;
    let pulls: number[] = [];
    let lookAt: (() => [number, number]) | null = null;
    let act: ActStep[] | null = null;
    let actI = 0;
    let actT = 0;
    let rotation: string[] = [];
    let nextIdle = 30000;
    let faceA = 'rest';
    let faceB = 'rest';
    let fadeT = 0;
    let fadeMs = 90;
    let logical = 'rest';
    let logicalMs = 90;
    let eyeNow = 'rest';
    let eyeNowMs = 85;
    let nextBlink = 0;
    let blinkStart = -1;
    let blinkDuration = 165;
    let leanX = 0;
    let leanY = 0;
    let lvX = 0;
    let lvY = 0;
    let wantLean: [number, number] = [0, 0];
    let hairI = -1;
    const pullNow = [0, 0];

    // Continuous 60fps Oculomotor State (lerp-interpolated gaze vector + damped spring + scroll momentum)
    let lerpGazeVecX = 0;
    let lerpGazeVecY = 0;
    let gazeLX = 0;
    let gazeLY = 0;
    let gazeLVX = 0;
    let gazeLVY = 0;
    let gazeRX = 0;
    let gazeRY = 0;
    let gazeRVX = 0;
    let gazeRVY = 0;
    let blinkL = 1;
    let blinkR = 1;
    let eyeScale = 1;
    let shaderEyesMix = 1;
    let headTurnX = 0;
    let headTurnY = 0;
    let scrollLook = 0;
    let softRestBlend = 1;

    const fileOf = (cell: string) =>
      cell === 'rest' ? 'rest' : EYEFILE[cell] || 'rest';
    const setFace = (n: string, ms: number) => {
      logical = n;
      logicalMs = ms;
    };
    const setEye = (cell: string, ms: number) => {
      const f = fileOf(cell);
      if (ensureTex(f)) {
        eyeNow = cell;
        eyeNowMs = ms;
      }
    };

    function show(n: string, ms: number, now: number) {
      if (!ensureTex(n) || n === faceB) return;
      const progress = Math.min(1, (now - fadeT) / Math.max(1, fadeMs));
      faceA = progress > 0.45 ? faceB : faceA;
      faceB = n;
      fadeT = now;
      fadeMs = Math.min(160, Math.max(25, ms));
    }

    let wantEyes: string | null = null;
    let handHeld = false;
    let handFrom: [number, number] = [1.4, 0.9];
    let handTo: [number, number] = [1.4, 0.9];
    let flyFrom: [number, number] = [1.4, 0];
    let flyTo: [number, number] = [1.4, 0];
    let moveT = 0;
    let moveMs = 1;
    let handGrip: boolean | 'on' | 'pull' | 'off' = false;
    let flyPos: [number, number] = [1.4, 0];

    const place = (el: SVGSVGElement, u: number, v: number) => {
      el.style.left = (u - 0.5) * 100 + 50 + '%';
      el.style.top = (v - 0.5) * 100 + 50 + '%';
    };

    const moveHand = (u: number, v: number, ms: number) => (now: number) => {
      handFrom = handTo;
      handTo = [u, v];
      moveT = now;
      moveMs = ms;
    };
    const moveFly = (u: number, v: number, ms: number) => (now: number) => {
      flyFrom = flyTo;
      flyTo = [u, v];
      moveT = now;
      moveMs = ms;
    };

    function flyAct(): ActStep[] {
      flyTo = [1.35, 0.02];
      fly!.style.opacity = '1';
      lookAt = () => flyPos;
      const hop = (u: number, v: number, ms: number): ActStep => [
        'rest',
        40,
        ms,
        { call: moveFly(u, v, ms * 0.9) },
      ];
      return [
        hop(0.92, 0.2, 620),
        hop(0.1, 0.32, 680),
        hop(0.9, 0.66, 640),
        hop(0.16, 0.62, 600),
        hop(...SPOT.nose, 520),
        ['cross', 110, 950, { jolt: [0.5, 0.54, 0, 0.28, 0.05] }],
        ['whistle1', 90, 340, { call: moveFly(0.5, 0.3, 280) }],
        ['deadpan', 110, 480, { call: moveFly(...SPOT.nose, 320) }],
        ['cross', 90, 560, { jolt: [0.5, 0.54, 0, 0.28, 0.05] }],
        ['whistle2', 90, 620, { call: moveFly(1.5, -0.35, 600) }],
        ['smug', 120, 600],
      ];
    }

    function tugAct(): ActStep[] {
      handTo = [1.3, 0.86];
      hand!.style.opacity = '1';
      hand!.classList.remove('shut');
      const g = (
        u: number,
        v: number,
        ms: number,
        face: string,
        grip: boolean | 'on' | 'pull' | 'off'
      ): ActStep => [
        face,
        90,
        ms,
        {
          call: (now: number) => {
            moveHand(u, v, ms * 0.8)(now);
            handGrip = grip;
          },
        },
      ];
      return [
        g(...SPOT.cheekR, 760, 'eye:se', false),
        g(...SPOT.cheekR, 240, 'shock', 'on'),
        g(0.95, 0.5, 620, 'ouch', 'pull'),
        g(0.86, 0.56, 240, 'ouch', 'pull'),
        g(0.98, 0.48, 240, 'ouch', 'pull'),
        g(0.9, 0.52, 260, 'ouch', 'pull'),
        g(1.4, 0.22, 1000, 'dizzy', 'off'),
        ['angry', 120, 620],
      ];
    }

    function hairAct(): ActStep[] {
      return [
        ['pink', 70, 950],
        ['blue', 70, 850],
        ['blonde', 70, 950],
        ['rest', 70, 200],
      ];
    }

    function startAct(name: string, now: number) {
      endAct();
      const a = ACTS[name];
      if (a === 'fly') act = flyAct();
      else if (a === 'tug') act = tugAct();
      else if (a === 'hair') act = hairAct();
      else act = a;
      actI = -1;
      actT = now;
      advance(now);
    }

    function endAct() {
      act = null;
      fly!.style.opacity = '0';
      hand!.style.opacity = '0';
      lookAt = null;
      if (handHeld) {
        handHeld = false;
        brush = null;
        pullNow[0] = pullNow[1] = 0;
      }
    }

    function advance(now: number) {
      actI++;
      if (!act || actI >= act.length) {
        endAct();
        return;
      }
      const [showName, fade, , x] = act[actI];
      actT = now;
      if (showName.startsWith('eye:')) {
        setFace('rest', fade);
        setEye(showName.slice(4), fade);
        wantEyes = showName.slice(4);
      } else if (showName === 'half' || showName === 'closed') {
        setFace('rest', fade);
        setEye(showName, fade);
        wantEyes = showName;
      } else {
        wantEyes = null;
        setFace(showName, fade);
      }
      if (x) {
        if (x.jolt) poke(...x.jolt);
        wantLean = x.lean || [0, 0];
        if (x.call) x.call(now);
      } else {
        wantLean = [0, 0];
      }
    }

    // ---- Input Handlers ----
    const toUv = (x: number, y: number): [number, number] => {
      const r = canvas.getBoundingClientRect();
      return [
        ((x - r.left) / r.width - 0.5) * OVER + 0.5,
        ((y - r.top) / r.height - 0.5) * OVER + 0.5,
      ];
    };

    const solid = (u: number, v: number) =>
      Boolean(
        alphaMap &&
          u >= 0 &&
          v >= 0 &&
          u < 1 &&
          v < 1 &&
          alphaMap[((v * 128) | 0) * 128 * 4 + ((u * 128) | 0) * 4 + 3] > 40
      );

    function wake(now: number) {
      lastInput = now;
      if (!awake) {
        awake = true;
        nextBlink = now + 1800;
        setEye('rest', 100);
      }
      nextIdle = 30000 + Math.random() * 15000;
    }

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      mx = e.clientX;
      my = e.clientY;
      [pu, pv] = toUv(mx, my);
      // Moving the cursor smoothly releases scroll look-down so eyes immediately track the cursor
      scrollLook *= 0.65;
      speed += Math.hypot(dx, dy) * 0.004;
      wake(now);
      if (act && !pressed && act !== ACTS.doze) endAct();
      else if (act === ACTS.doze) {
        actI = act.length - 2;
        advance(now);
      }
      onHead = solid(pu, pv);
      const z = onHead ? zoneAt(pu, pv) : null;
      if (z !== zone) {
        zone = z;
        zoneSince = now;
      }
      wrap.style.cursor = pressed ? 'grabbing' : onHead ? 'grab' : '';
      if (onHead && !pressed) poke(pu, pv, dx * 0.00035, dy * 0.00035, 0.07);
      if (pressed && brush) {
        let px = pu - brush.u;
        let py = pv - brush.v;
        const L = Math.hypot(px, py);
        const lim = 0.24;
        if (L > 0) {
          const k = (lim * (1 - Math.exp(-L / lim))) / L;
          px *= k;
          py *= k;
        }
        brush.px = px;
        brush.py = py;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const now = performance.now();
      const [u, v] = toUv(e.clientX, e.clientY);
      if (!solid(u, v)) return;
      wake(now);
      endAct();
      pressed = true;
      downAt = now;
      downU = u;
      downV = v;
      takeHold(u, v);
      moodFace = null;
      try {
        wrap.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic pointer events
      }
      e.preventDefault();
    };

    const release = () => {
      if (!pressed || !brush) return;
      const now = performance.now();
      const L = Math.hypot(brush.px, brush.py);
      const z = zoneAt(downU, downV);
      const held = now - downAt;
      pressed = false;
      brush = null;
      wrap.style.cursor = onHead ? 'grab' : '';
      pulls = pulls.filter((t) => now - t < 14000);
      if (L < 0.03 && held < 380) {
        if (z === 'hair') {
          hairI = hairI + 1 >= HAIRS.length ? -1 : hairI + 1;
        } else {
          const r = ZONES.tap[z];
          if (r) {
            if (r.startsWith('act:')) startAct(r.slice(4), now);
            else {
              moodFace = r;
              moodUntil = now + 1100;
            }
          }
          poke(downU, downV, 0, 0.5, 0.06);
        }
        return;
      }
      pulls.push(now);
      const n = pulls.length;
      moodFace =
        n >= 8
          ? 'cry'
          : n >= 5
          ? 'angry'
          : L > 0.22
          ? 'dizzy'
          : L > 0.1
          ? 'scrunch'
          : 'deadpan';
      moodUntil = now + (n >= 5 ? 2600 : 700 + L * 2800);
    };

    const onPointerLeave = () => {
      zone = null;
    };

    let lastScroll = window.scrollY;
    const onScroll = () => {
      const n = performance.now();
      const dy = window.scrollY - lastScroll;
      lastScroll = window.scrollY;
      if (Math.abs(dy) > 0.5) {
        const impulse = Math.max(-0.55, Math.min(0.95, dy * 0.018));
        scrollLook = Math.max(-0.6, Math.min(1.0, scrollLook * 0.65 + impulse));
        poke(0.5, 0.46, 0, Math.max(-0.18, Math.min(0.18, dy * 0.0022)), 0.28);
      }
      wake(n);
    };

    const onContactEnter = () => {
      moodFace = 'hearts';
      moodUntil = performance.now() + 1e7;
    };
    const onContactLeave = () => {
      moodFace = 'grin';
      moodUntil = performance.now() + 700;
    };

    window.addEventListener('pointermove', onPointerMove);
    wrap.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('scroll', onScroll, { passive: true });

    const contactBtns = document.querySelectorAll('.contact-btn');
    contactBtns.forEach((b) => {
      b.addEventListener('pointerenter', onContactEnter);
      b.addEventListener('pointerleave', onContactLeave);
    });

    let visible = true;
    const io = new IntersectionObserver(
      (es) => {
        visible = es[0].isIntersecting;
      },
      { threshold: 0 }
    );
    io.observe(canvas);

    const ro = new ResizeObserver(() => {
      const r = Math.min(window.devicePixelRatio || 1, 2);
      const b = canvas.getBoundingClientRect();
      if (b.width > 0 && b.height > 0) {
        canvas.width = b.width * r;
        canvas.height = b.height * r;
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
    });
    ro.observe(canvas);

    // ---- Render Loop ----
    function frame(now: number) {
      if (destroyed) return;
      rafId = requestAnimationFrame(frame);
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      if (!ready || !visible) return;
      const f = (r: number) => 1 - Math.exp(-dt * r);

      speed *= Math.exp(-dt * 6);
      shake += ((speed > 1.5 ? 1 : 0) - shake) * f(speed > 1.5 ? 1.2 : 0.9);

      // Continuous low-pass cursor interpolation so raw pointer steps never cause gaze jumps
      smoothPu += (pu - smoothPu) * f(26);
      smoothPv += (pv - smoothPv) * f(26);

      // Smoothly decay scroll-driven downward gaze back to cursor when scrolling stops
      const scrollProgress = Math.min(
        1,
        Math.max(0, window.scrollY / Math.max(1, window.innerHeight * 0.75))
      );
      const restScrollGaze = scrollProgress * 0.55;
      scrollLook += (restScrollGaze - scrollLook) * f(3.6);

      if (act) {
        if (now - actT > act[actI][2]) advance(now);
      } else if (
        !reduced &&
        !pressed &&
        tStart &&
        now - Math.max(lastInput, tStart) > nextIdle
      ) {
        if (!rotation.length) rotation = [...ROTATION];
        startAct(rotation.shift()!, now);
        lastInput = now;
        nextIdle = 30000 + Math.random() * 15000;
        if (!awake) wake(now);
      }

      const mk = Math.min(1, (now - moveT) / moveMs);
      const me = mk * mk * (3 - 2 * mk);
      flyPos = [
        flyFrom[0] +
          (flyTo[0] - flyFrom[0]) * me +
          Math.sin(now * 0.02) * 0.012 * (1 - (mk >= 1 ? 0.85 : 0)),
        flyFrom[1] +
          (flyTo[1] - flyFrom[1]) * me +
          Math.cos(now * 0.027) * 0.012 * (1 - (mk >= 1 ? 0.85 : 0)),
      ];
      place(fly!, flyPos[0], flyPos[1]);

      const hp: [number, number] = [
        handFrom[0] + (handTo[0] - handFrom[0]) * me,
        handFrom[1] + (handTo[1] - handFrom[1]) * me,
      ];
      place(hand!, hp[0], hp[1]);
      if (handGrip === 'on' && !handHeld) {
        takeHold(hp[0], hp[1], 0.22);
        handHeld = true;
        hand!.classList.add('shut');
        handGrip = 'pull';
      }
      if (handHeld && brush) {
        brush.px = hp[0] - brush.u;
        brush.py = hp[1] - brush.v;
      }
      if (handGrip === 'off' && handHeld) {
        handHeld = false;
        brush = null;
        hand!.classList.remove('shut');
        handGrip = false;
      }

      let want: string | null = 'rest';
      const pull = brush ? Math.hypot(brush.px, brush.py) : 0;
      if (act) want = null;
      else if (pressed)
        want =
          pull > 0.24
            ? 'scared'
            : pull > 0.1
            ? 'ouch'
            : pull > 0.02 || zoneAt(downU, downV) !== 'hair'
            ? 'shock'
            : 'rest';
      else if (moodFace && now < moodUntil) want = moodFace;
      else if (shake > 0.55) want = shake > 0.92 ? 'sick' : 'wind';
      else if (zone && now - zoneSince > 450 && ZONES.hover[zone])
        want = ZONES.hover[zone];
      if (want) setFace(want, want === 'rest' ? 110 : 90);

      // ---- Lerp-Based Gaze Vector Interpolation & Soft-Interpolation Layer ----
      let targetLX = 0;
      let targetLY = 0;
      let targetRX = 0;
      let targetRY = 0;
      let targetBlinkL = !awake ? 1.0 : 0.0;
      let targetBlinkR = !awake ? 1.0 : 0.0;
      let targetEyeScale = 1.0;

      const focusU = lookAt ? lookAt()[0] : smoothPu;
      const focusV = lookAt ? lookAt()[1] : smoothPv;
      const rawRingDx = (focusU - 0.501) * 0.95;
      const rawRingDy = (focusV - 0.441) * 1.08 + (lookAt ? 0 : scrollLook * 0.35);

      const engineCfg = window.__gazeEngineConfig;
      const lerpRate = engineCfg?.lerpRate ?? 16.0;
      const crossFadeWidth = engineCfg?.crossFadeWidth ?? 0.25;
      const lerpVecFn = engineCfg?.lerpGazeVector ?? lerpGazeVector;

      // Lerp-interpolate the 2D gaze vector each frame instead of snapping to discrete directions
      [lerpGazeVecX, lerpGazeVecY] = lerpVecFn(
        [lerpGazeVecX, lerpGazeVecY],
        [rawRingDx, rawRingDy],
        f(lerpRate)
      );

      const ringInterp = interpolateRingGaze(
        lerpGazeVecX,
        lerpGazeVecY,
        eyeNow,
        crossFadeWidth
      );

      const neutral = logical === 'rest';
      if (neutral) {
        if (wantEyes) {
          setEye(wantEyes, 75);
        } else if (!awake) {
          setEye('closed', 200);
        } else {
          const nextCell =
            ringInterp.radialMagnitude < 0.12
              ? 'rest'
              : ringFor(lerpGazeVecX, lerpGazeVecY, eyeNow);
          setEye(nextCell, 85);
        }
      }

      if (wantEyes && GAZE_ANGLES[wantEyes]) {
        const [gx, gy] = GAZE_ANGLES[wantEyes];
        targetLX = gx;
        targetLY = gy;
        targetRX = gx;
        targetRY = gy;
      } else {
        const [sharedGx, sharedGy] = computeRealisticGazeTarget(
          focusU,
          focusV,
          lookAt ? 0 : scrollLook,
          eyeNow
        );

        // Subtle anatomical binocular convergence (vergence) when cursor/fly is very close to the nose bridge
        const nearDist = Math.hypot(focusU - 0.5, focusV - 0.44);
        const vergence = Math.max(0, 1 - nearDist / 0.22) * 0.16;
        const leftIndividualGx = Math.tanh((focusU - 0.4155) * 2.1);
        const rightIndividualGx = Math.tanh((focusU - 0.5865) * 2.1);

        targetLX = sharedGx * (1 - vergence) + leftIndividualGx * vergence;
        targetRX = sharedGx * (1 - vergence) + rightIndividualGx * vergence;
        targetLY = sharedGy;
        targetRY = sharedGy;
      }

      // Apply expression-specific oculomotor overrides (winks, cross-eyed, squints, wide eyes)
      if (logical === 'cross') {
        targetLX = 0.78;
        targetLY = 0.14;
        targetRX = -0.78;
        targetRY = 0.14;
      } else if (logical === 'winkl') {
        targetBlinkL = 0.98;
      } else if (logical === 'winkr') {
        targetBlinkR = 0.98;
      } else if (
        logical === 'closed' ||
        logical === 'yawn' ||
        logical === 'sneeze2' ||
        logical === 'kiss'
      ) {
        targetBlinkL = 0.98;
        targetBlinkR = 0.98;
      } else if (
        logical === 'half' ||
        logical === 'yawn1' ||
        logical === 'yawn2' ||
        logical === 'sneeze1' ||
        wantEyes === 'half'
      ) {
        targetBlinkL = 0.56;
        targetBlinkR = 0.56;
      } else if (wantEyes === 'closed') {
        targetBlinkL = 0.98;
        targetBlinkR = 0.98;
      } else if (
        logical === 'angry' ||
        logical === 'scrunch' ||
        logical === 'smug' ||
        logical === 'wind'
      ) {
        targetBlinkL = 0.34;
        targetBlinkR = 0.34;
      } else if (
        logical === 'shock' ||
        logical === 'scared' ||
        logical === 'gumpop'
      ) {
        targetEyeScale = 1.22;
      }

      // Natural involuntary human blink envelope (fast 55ms closing, smooth 110ms opening)
      if (awake && targetBlinkL < 0.5 && targetBlinkR < 0.5) {
        if (blinkStart < 0 && now > nextBlink) {
          blinkStart = now;
          blinkDuration = 155 + Math.random() * 35;
          nextBlink =
            Math.random() < 0.18
              ? now + 260
              : now + 2600 + Math.random() * 3200;
        }
        if (blinkStart >= 0) {
          const tBlink = (now - blinkStart) / blinkDuration;
          if (tBlink >= 1) {
            blinkStart = -1;
          } else {
            const env =
              tBlink < 0.35
                ? Math.sin((tBlink / 0.35) * (Math.PI / 2))
                : Math.cos(((tBlink - 0.35) / 0.65) * (Math.PI / 2));
            targetBlinkL = Math.max(targetBlinkL, env * 0.98);
            targetBlinkR = Math.max(targetBlinkR, env * 0.98);
          }
        }
      }

      // Critically damped spring integration for lifelike eye saccades + smooth pursuit
      const springK = 240;
      const springD = 29;
      gazeLVX += ((targetLX - gazeLX) * springK - gazeLVX * springD) * dt;
      gazeLVY += ((targetLY - gazeLY) * springK - gazeLVY * springD) * dt;
      gazeLX += gazeLVX * dt;
      gazeLY += gazeLVY * dt;

      gazeRVX += ((targetRX - gazeRX) * springK - gazeRVX * springD) * dt;
      gazeRVY += ((targetRY - gazeRY) * springK - gazeRVY * springD) * dt;
      gazeRX += gazeRVX * dt;
      gazeRY += gazeRVY * dt;

      blinkL += (targetBlinkL - blinkL) * f(26);
      blinkR += (targetBlinkR - blinkR) * f(26);
      eyeScale += (targetEyeScale - eyeScale) * f(16);

      const wantShaderEyes = STYLIZED_EYE_FACES.has(logical) ? 0.0 : 1.0;
      shaderEyesMix += (wantShaderEyes - shaderEyesMix) * f(18);

      // Determine active textures & continuous blend factor for the WebGL shader:
      // - In gaze-tracking mode (logical === 'rest' && hairI < 0), bind the two adjacent
      //   ideal gaze state textures (primaryFile, secondaryFile) and cross-fade them
      //   directly by `ringInterp.sectorBlend`, with `softRestBlend` blending into `tex.rest`
      //   near the center of the face.
      // - In expression/hair mode, use time-based cubic Hermite crossfading (`show()`).
      let activeTexA: WebGLTexture = tex.rest;
      let activeTexB: WebGLTexture = tex.rest;
      let activeFade = 0;
      let activeCrossFadeWidth = crossFadeWidth;
      let targetRestBlend = 0;

      if (logical !== 'rest') {
        show(logical, logicalMs, now);
        activeTexA = tex[faceA] || tex.rest;
        activeTexB = tex[faceB] || tex.rest;
        const rawFade = Math.min(1, Math.max(0, (now - fadeT) / Math.max(1, fadeMs)));
        activeFade = rawFade * rawFade * (3 - 2 * rawFade);
        activeCrossFadeWidth = 0.5;
        targetRestBlend = 0;
      } else if (hairI >= 0) {
        show(HAIRS[hairI], 90, now);
        activeTexA = tex[faceA] || tex.rest;
        activeTexB = tex[faceB] || tex.rest;
        const rawFade = Math.min(1, Math.max(0, (now - fadeT) / Math.max(1, fadeMs)));
        activeFade = rawFade * rawFade * (3 - 2 * rawFade);
        activeCrossFadeWidth = 0.5;
        targetRestBlend = 0;
      } else if (wantEyes) {
        const wFile = fileOf(wantEyes);
        activeTexA = ensureTex(wFile) || tex.rest;
        activeTexB = activeTexA;
        activeFade = 0;
        activeCrossFadeWidth = crossFadeWidth;
        targetRestBlend = wantEyes === 'rest' ? 1 : 0;
      } else {
        activeTexA = ensureTex(ringInterp.primaryFile) || tex.rest;
        activeTexB = ensureTex(ringInterp.secondaryFile) || tex.rest;
        activeFade = ringInterp.sectorBlend;
        activeCrossFadeWidth = crossFadeWidth;
        targetRestBlend = Math.max(
          0,
          ringInterp.restBlend * (1 - Math.abs(scrollLook))
        );
      }

      softRestBlend += (targetRestBlend - softRestBlend) * f(18);

      const avgGx = (gazeLX + gazeRX) * 0.5;
      const avgGy = (gazeLY + gazeRY) * 0.5;

      // 3D perspective head-turn displacement for central facial features
      const targetHeadTurnX = awake ? avgGx * 0.011 : 0;
      const targetHeadTurnY = awake ? avgGy * 0.0085 : 0;
      headTurnX += (targetHeadTurnX - headTurnX) * f(10);
      headTurnY += (targetHeadTurnY - headTurnY) * f(10);

      const tx =
        (pressed || handHeld
          ? brush
            ? brush.px * 0.16
            : 0
          : awake
          ? avgGx * 0.014
          : 0) +
        wantLean[0] +
        Math.sin(now * 0.0009) * 0.0015;
      const ty =
        (pressed || handHeld
          ? brush
            ? brush.py * 0.16
            : 0
          : awake
          ? avgGy * 0.011
          : 0) +
        wantLean[1] +
        Math.sin(now * 0.0013) * 0.0022;
      lvX += ((tx - leanX) * 70 - lvX * 8) * dt;
      lvY += ((ty - leanY) * 70 - lvY * 8) * dt;
      leanX += lvX * dt;
      leanY += lvY * dt;

      simLeft += dt;
      let steps = 0;
      while (simLeft >= H && steps < 9) {
        step(H);
        simLeft -= H;
        steps++;
      }
      if (steps === 9) simLeft = 0;

      for (let j = 0; j < M; j++) {
        for (let i = 0; i < M; i++) {
          const k = j * M + i;
          const edge = i === 0 || j === 0 || i === N || j === N;
          sx[k] = edge
            ? ux[k]
            : (ux[k] * 4 + ux[k - 1] + ux[k + 1] + ux[k - M] + ux[k + M]) / 8;
          sy[k] = edge
            ? uy[k]
            : (uy[k] * 4 + uy[k - 1] + uy[k + 1] + uy[k - M] + uy[k + M]) / 8;
        }
      }
      untangle();

      for (let k = 0, o = 0; k < count; k++) {
        dyn[o++] = sx[k];
        dyn[o++] = sy[k];
        const r = k % M;
        const c = (k / M) | 0;
        let shVal = 1;
        if (r > 0 && r < N && c > 0 && c < N) {
          shVal = Math.max(
            0.86,
            Math.min(
              1.16,
              1 - ((sx[k + 1] - sx[k - 1]) + (sy[k + M] - sy[k - M])) * 1.8
            )
          );
        }
        dyn[o++] = shVal;
      }

      window.__faceState = {
        eyeNow,
        primaryFile: ringInterp.primaryFile,
        secondaryFile: ringInterp.secondaryFile,
        sectorBlend: Number(activeFade.toFixed(4)),
        crossFade: ringInterp.crossFade,
        restBlend: Number(softRestBlend.toFixed(4)),
        lerpGazeVec: [
          Number(lerpGazeVecX.toFixed(4)),
          Number(lerpGazeVecY.toFixed(4)),
        ],
        gazeLX,
        gazeLY,
        gazeRX,
        gazeRY,
        blinkL,
        blinkR,
        scrollLook,
      };

      gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, dyn);

      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, activeTexA);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, activeTexB);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, tex.rest);

      gl.uniform1f(U.fade, activeFade);
      gl.uniform1f(U.uCrossFade, activeCrossFadeWidth);
      gl.uniform1f(U.uRestBlend, softRestBlend);
      gl.uniform2f(
        U.uPrimaryVec,
        ringInterp.primaryVector[0],
        ringInterp.primaryVector[1]
      );
      gl.uniform2f(
        U.uSecondaryVec,
        ringInterp.secondaryVector[0],
        ringInterp.secondaryVector[1]
      );
      gl.uniform2f(U.lean, leanX, leanY);
      gl.uniform2f(U.headTurn, headTurnX, headTurnY);
      gl.uniform2f(U.uGazeL, gazeLX, gazeLY);
      gl.uniform2f(U.uGazeR, gazeRX, gazeRY);
      gl.uniform2f(U.uBlink, blinkL, blinkR);
      gl.uniform1f(U.uEyeScale, eyeScale);
      gl.uniform1f(U.uShaderEyes, shaderEyesMix);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    }

    // Load Navindu's portrait photo, isolate his head/face, and synthesize expressions
    const rawImg = new Image();
    rawImg.crossOrigin = 'anonymous';
    rawImg.onload = () => {
      if (destroyed) return;
      const isolated = extractNavinduHead(rawImg, SHEETW);
      baseCanvas = isolated.canvas;
      baseImageData = isolated.imageData;

      // Update fallback image to the clean isolated head cutout as well
      fallback.src = isolated.dataUrl;
      fallback.style.opacity = '1';

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const b = canvas.getBoundingClientRect();
      if (b.width > 0 && b.height > 0) {
        canvas.width = b.width * dpr;
        canvas.height = b.height * dpr;
        gl.viewport(0, 0, canvas.width, canvas.height);
      }

      upload('rest', isolated.canvas);
      hitMap(isolated.canvas);

      fallback.style.visibility = 'hidden';
      ready = true;
      tStart = performance.now();
      rafId = requestAnimationFrame(frame);

      // Wake smoothly from closed -> open eyes shortly after load
      setTimeout(() => {
        if (!destroyed && !awake) {
          wake(performance.now());
        }
      }, 280);

      // Pre-warm remaining expressions in non-blocking idle slices
      let idxName = 0;
      const prewarmNext = () => {
        if (destroyed || idxName >= ALL_EXPRESSION_NAMES.length) return;
        const name = ALL_EXPRESSION_NAMES[idxName++];
        ensureTex(name);
        setTimeout(prewarmNext, 20);
      };
      setTimeout(prewarmNext, 100);
    };
    rawImg.src = PORTRAIT_SRC;

    return () => {
      destroyed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      wrap.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('scroll', onScroll);
      contactBtns.forEach((b) => {
        b.removeEventListener('pointerenter', onContactEnter);
        b.removeEventListener('pointerleave', onContactLeave);
      });
      io.disconnect();
      ro.disconnect();
    };
  }, []);

  return (
    <div className="hero-portrait-wrap" id="magnetWrap" ref={wrapRef}>
      <motion.div
        className="hero-portrait-inner fade-in"
        id="magnetInner"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: 0.7,
          delay: 0.6,
          ease: [0.25, 0.1, 0.25, 1],
        }}
      >
        <img
          id="faceFallback"
          ref={fallbackRef}
          src={PORTRAIT_SRC}
          alt="Navindu Portrait"
          style={{ opacity: 0 }}
        />
        <canvas
          id="faceGl"
          ref={canvasRef}
          aria-hidden="true"
          data-testid="living-portrait-canvas"
        />
        <div id="faceProps" aria-hidden="true">
          <svg id="faceFly" ref={flyRef} viewBox="0 0 32 32">
            <path
              className="wing"
              d="M15 15C12 9.500 4.500 8.500 2 13c2.500 4.500 10 4.500 13 2z"
            />
            <path
              className="wing r"
              d="M17 15c3-5.500 10.500-6.500 13-2-2.500 4.500-10 4.500-13 2z"
            />
            <ellipse cx="16" cy="19.500" rx="4" ry="6.500" />
            <circle cx="16" cy="11.500" r="3.300" />
          </svg>
          <svg id="faceHand" ref={handRef} viewBox="0 0 32 32">
            <path
              className="open"
              d="M10.500 16.500V8.200a1.800 1.800 0 0 1 3.600 0V14v-8a1.800 1.800 0 0 1 3.600 0V14 7a1.800 1.800 0 0 1 3.600 0v8-5a1.800 1.800 0 0 1 3.600 0v10.500c0 5-3.400 8.500-8.400 8.500-3.600 0-5.700-1.600-7.600-4.600l-3.500-5.600c-.6-1 .1-2.200 1.200-2.400 1-.2 1.900.2 2.600 1z"
            />
            <path
              className="grab"
              d="M10.500 17v-3.300a1.800 1.800 0 0 1 3.600 0V14v-1.800a1.800 1.800 0 0 1 3.600 0V14v-1.300a1.800 1.800 0 0 1 3.600 0V14v-.3a1.800 1.800 0 0 1 3.600 0v6.800c0 5-3.400 8.500-8.400 8.500-3.600 0-5.700-1.600-7.600-4.600l-2.300-3.700c-.6-1 .1-2.200 1.200-2.400 1-.2 1.900.2 2.700 1z"
            />
          </svg>
        </div>
      </motion.div>
    </div>
  );
}

