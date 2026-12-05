import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeDestinations, jobPackage, isFruityPuppy, FRUITY_PUPPY_PACKAGES } from '../src/destinations.js';

const shipped = normalizeDestinations(JSON.parse(readFileSync(new URL('../public/destinations/destinations.json', import.meta.url))));

test('every Fruity Puppy package reads as Fruity Puppy', () => {
  for (const p of FRUITY_PUPPY_PACKAGES) assert.ok(isFruityPuppy(p), p);
  assert.equal(isFruityPuppy('a crate of mac nuts'), false);
  assert.equal(isFruityPuppy('a jar of FPX'), false);
});

test('jobPackage uses the pickup\'s own goods, not a forced Fruity Puppy roll', () => {
  const market = { kind: 'market', packages: ['a crate of mac nuts'] };
  assert.equal(jobPackage(market, () => 0), 'a crate of mac nuts');
  assert.equal(jobPackage({ ...market, fruityPuppy: false }, () => 0), 'a crate of mac nuts');
});

test('the Brobots Space Factory sits on the FlashTown property', () => {
  const hq = shipped.find((d) => d.id === 'flashtown-hq'), f = shipped.find((d) => d.id === 'brobots-space-factory');
  assert.ok(hq && f);
  assert.equal(f.name, 'Brobots Space Factory');
  assert.equal(f.lat, hq.lat); assert.equal(f.lon, hq.lon);
});
