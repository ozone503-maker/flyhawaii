import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DOME_BASE_VFOV, DOME_MAX_HFOV, PIP_COUNT, domeLayout, stripWidth, horizontalFov,
  domeVerticalFov, threatLevel, hurtGlow, lightPips,
} from '../src/dome-view.js';

test('dome layout is only for wide non-touch windows', () => {
  assert.equal(domeLayout(1440, 900, false), true);
  assert.equal(domeLayout(1920, 1080, false), true);
  assert.equal(domeLayout(1440, 900, true), false);   // touch stays phone style
  assert.equal(domeLayout(412, 915, false), false);   // phone portrait
  assert.equal(domeLayout(800, 600, false), false);   // too small
  assert.equal(domeLayout(1000, 900, false), false);  // nearly square
  assert.equal(domeLayout(0, 0, false), false);
});

test('center strip is phone shaped and never wider than the window', () => {
  assert.equal(stripWidth(1440, 900), Math.round(900 * 9 / 19.5));
  assert.equal(stripWidth(300, 900), 300);
});

test('dome keeps the phone vertical fov on normal wide screens', () => {
  assert.equal(domeVerticalFov(16 / 9), DOME_BASE_VFOV);
  assert.equal(domeVerticalFov(1440 / 900), DOME_BASE_VFOV);
});

test('very wide windows shrink the vertical fov so the sides stay under the cap', () => {
  const ultra = domeVerticalFov(21 / 9);
  assert.ok(ultra < DOME_BASE_VFOV);
  assert.ok(Math.abs(horizontalFov(ultra, 21 / 9) - DOME_MAX_HFOV) < 1e-6);
  assert.equal(domeVerticalFov(0), DOME_BASE_VFOV);
});

test('threat rises as a mantis gets close', () => {
  assert.equal(threatLevel(100), 0);
  assert.equal(threatLevel(Infinity), 0);
  assert.equal(threatLevel(0), 1);
  assert.ok(threatLevel(5) > threatLevel(15));
});

test('hurt glow fades out', () => {
  assert.equal(hurtGlow(0), 1);
  assert.ok(hurtGlow(0.45) > 0 && hurtGlow(0.45) < 1);
  assert.equal(hurtGlow(0.9), 0);
  assert.equal(hurtGlow(-1), 0);
  assert.equal(hurtGlow(NaN), 0);
});

test('console lights: idle, near and hurt', () => {
  const idle = lightPips(0, 0);
  assert.equal(idle.tone, 'idle');
  assert.equal(idle.levels.length, PIP_COUNT);
  assert.ok(idle.levels.every((v) => v === 0));

  const near = lightPips(0.3, 0);
  assert.equal(near.tone, 'near');
  const lit = near.levels.filter((v) => v > 0).length;
  assert.ok(lit >= 1 && lit < PIP_COUNT);
  assert.equal(near.levels[Math.floor(PIP_COUNT / 2)], 1); // lights from the middle outward

  const full = lightPips(1, 0);
  assert.ok(full.levels.every((v) => v === 1));

  const hurt = lightPips(1, 0.5);
  assert.equal(hurt.tone, 'hurt');
  assert.ok(hurt.levels.every((v) => v === 0.5));

  const steady = lightPips(0, 0.2, PIP_COUNT, true);
  assert.ok(steady.levels.every((v) => v === 0.6));
});
