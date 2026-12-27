import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EYEFILE,
  zoneAt,
  ringFor,
  lerpGazeVector,
  computeGazeCrossFade,
  interpolateRingGaze,
  computeRealisticGazeTarget,
  calculateMarqueeOffset,
  calculateRow1TranslateX,
  calculateRow2TranslateX,
  calculateCardTargetScale,
  calculateCharScrollRange,
} from './portfolioLogic';

test('zoneAt accurately classifies facial zones across UV space', () => {
  assert.equal(zoneAt(0.5, 0.15), 'hair');
  assert.equal(zoneAt(0.5, 0.34), 'brow');
  assert.equal(zoneAt(0.415, 0.444), 'eyeL');
  assert.equal(zoneAt(0.586, 0.438), 'eyeR');
  assert.equal(zoneAt(0.5, 0.54), 'nose');
  assert.equal(zoneAt(0.505, 0.645), 'mouth');
  assert.equal(zoneAt(0.5, 0.75), 'chin');
  assert.equal(zoneAt(0.36, 0.57), 'cheek');
});

test('lerpGazeVector and computeGazeCrossFade smoothly interpolate gaze vectors and shader cross-fade', () => {
  const [vx, vy] = lerpGazeVector([0, 0], [-0.8, -0.4], 0.25);
  assert.equal(vx, -0.2);
  assert.equal(vy, -0.1);

  assert.equal(computeGazeCrossFade(0.2, 0.25), 0);
  assert.equal(computeGazeCrossFade(0.5, 0.25), 0.5);
  assert.equal(computeGazeCrossFade(0.8, 0.25), 1);
});

test('ringFor maps cursor deltas to 16 gaze directions and applies angular hysteresis', () => {
  assert.equal(ringFor(1, 0), 'e');
  assert.equal(ringFor(0, -1), 'n');
  assert.equal(ringFor(-1, 0), 'w');
  assert.equal(ringFor(0, 1), 's');
  assert.equal(ringFor(-1, -1), 'nw');
  assert.equal(EYEFILE.nw, 'upleft');

  // Boundary hysteresis: slightly past the 11.25 deg (0.55 sector) midpoint between 'e' and 'ene'
  const boundaryAngle = (Math.PI / 8) * 0.58;
  const bx = Math.cos(boundaryAngle);
  const by = -Math.sin(boundaryAngle);
  assert.equal(ringFor(bx, by), 'ene');
  assert.equal(ringFor(bx, by, 'e'), 'e');
});

test('interpolateRingGaze computes vector-proximity soft-interpolation between adjacent gaze states', () => {
  // Midpoint between 'e' (right) and 'ene'
  const midAngle = (Math.PI / 8) * 0.5;
  const resMid = interpolateRingGaze(
    Math.cos(midAngle) * 0.5,
    -Math.sin(midAngle) * 0.5
  );
  assert.equal(resMid.primaryRing, 'e');
  assert.equal(resMid.secondaryRing, 'ene');
  assert.equal(resMid.primaryFile, 'right');
  assert.equal(resMid.secondaryFile, 'ene');
  assert.equal(resMid.sectorBlend, 0.5);
  assert.equal(resMid.crossFade, 0.5);
  assert.equal(resMid.restBlend, 0);

  // Transition between 'nw' (upleft, sector 6) and 'wnw' (sector 7) toward 'w' (left, sector 8)
  const nwToWnwAngle = (Math.PI / 8) * 6.35;
  const resNw = interpolateRingGaze(
    Math.cos(nwToWnwAngle) * 0.4,
    -Math.sin(nwToWnwAngle) * 0.4
  );
  assert.equal(resNw.primaryFile, 'upleft');
  assert.equal(resNw.secondaryFile, 'wnw');
  assert.ok(resNw.sectorBlend > 0.2 && resNw.sectorBlend < 0.45);
  assert.ok(resNw.crossFade > 0.1 && resNw.crossFade < 0.45);

  // Near-center cursor smoothly increases restBlend toward 1.0
  const resCenter = interpolateRingGaze(0.01, 0.01);
  assert.equal(resCenter.restBlend, 1);
});

test('computeRealisticGazeTarget produces smooth continuous gaze and scroll look-down', () => {
  const [gxCenter, gyCenter] = computeRealisticGazeTarget(0.501, 0.441, 0);
  assert.equal(gxCenter, 0);
  assert.equal(gyCenter, 0);

  const [gxRight, gyRight] = computeRealisticGazeTarget(0.95, 0.441, 0);
  assert.ok(gxRight > 0.7 && gxRight <= 1);
  assert.equal(gyRight, 0);

  const [, gyScroll] = computeRealisticGazeTarget(0.501, 0.441, 1);
  assert.ok(gyScroll > 0.8);
});

test('calculateMarqueeOffset and row translations match specification', () => {
  const offset = calculateMarqueeOffset(500, 800, 1000);
  assert.equal(offset, 210);
  assert.equal(calculateRow1TranslateX(offset), 10);
  assert.equal(calculateRow2TranslateX(offset), -10);
});

test('calculateCardTargetScale computes sticky card scale reduction', () => {
  assert.equal(calculateCardTargetScale(0, 3), 0.94);
  assert.equal(calculateCardTargetScale(1, 3), 0.97);
  assert.equal(calculateCardTargetScale(2, 3), 1);
});

test('calculateCharScrollRange partitions [0, 1] across characters', () => {
  const [s0, e0] = calculateCharScrollRange(0, 10);
  assert.equal(s0, 0);
  assert.equal(e0, 0.1);
  const [s9, e9] = calculateCharScrollRange(9, 10);
  assert.equal(s9, 0.9);
  assert.equal(e9, 1.0);
});
