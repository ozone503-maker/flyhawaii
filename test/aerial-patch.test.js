import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { patchRect, insidePatch, FLASHTOWN_AERIAL } from '../src/aerial-patch.js';

const info = JSON.parse(readFileSync(new URL('../public/art/flashtown-aerial.json', import.meta.url)));
// simple equirectangular stand-in for the game's toWorld (1 unit = 100 m)
const toWorld = (lat, lon) => ({ x: (lon + 155.1) * 1049.5, y: (19.5 - lat) * 1113.2 });

test('the aerial bbox matches its source record and centers on the FlashTown pin', () => {
  for (const k of ['west', 'south', 'east', 'north']) assert.ok(Math.abs(FLASHTOWN_AERIAL.bbox[k] - info.bbox[k]) < 1e-6, k);
  const b = info.bbox;
  assert.ok(Math.abs((b.west + b.east) / 2 - info.center.lon) < 1e-5);
  assert.ok(Math.abs((b.south + b.north) / 2 - info.center.lat) < 1e-5);
  assert.match(info.license, /public domain/i);
});

test('the patch is about 600 m square in world units and the pin is inside it', () => {
  const r = patchRect(FLASHTOWN_AERIAL.bbox, toWorld);
  assert.ok(Math.abs((r.x1 - r.x0) - 6) < 0.1, `w ${r.x1 - r.x0}`);
  assert.ok(Math.abs((r.z1 - r.z0) - 6) < 0.1, `h ${r.z1 - r.z0}`);
  const p = toWorld(info.center.lat, info.center.lon);
  assert.ok(insidePatch(r, p.x, p.y, 0.1));
  assert.equal(insidePatch(r, r.x0 - 0.01, p.y), false);
  assert.equal(insidePatch(r, r.x0 + 0.2, p.y, 0.78), false);
});
