import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeDestinations, jobPackage, isFruityPuppy, FRUITY_PUPPY_PACKAGES, FRUITY_PUPPY_SHARE } from '../src/destinations.js';
import { makeOffers } from '../src/job-offers.js';

const shipped = normalizeDestinations(JSON.parse(readFileSync(new URL('../public/destinations/destinations.json', import.meta.url))));

function seeded(s = 7) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

test('every Fruity Puppy package reads as Fruity Puppy', () => {
  for (const p of FRUITY_PUPPY_PACKAGES) assert.ok(isFruityPuppy(p), p);
  assert.equal(isFruityPuppy('a crate of mac nuts'), false);
});

test('jobPackage carries Fruity Puppy below the share and local goods above it', () => {
  const market = { kind: 'market', packages: ['a crate of mac nuts'] };
  assert.ok(isFruityPuppy(jobPackage(market, () => 0)));
  assert.equal(jobPackage(market, () => 0.99), 'a crate of mac nuts');
  assert.equal(jobPackage({ ...market, fruityPuppy: false }, () => 0), 'a crate of mac nuts');
});

test('about half of board offers are Fruity Puppy, the rest stay local', () => {
  const rand = seeded(11); let fp = 0, n = 0;
  for (let i = 0; i < 400; i++) {
    for (const o of makeOffers(shipped, { lat: 19.48148, lon: -155.098468 }, rand)) { n++; if (isFruityPuppy(o.pkg)) fp++; }
  }
  const share = fp / n;
  assert.ok(Math.abs(share - FRUITY_PUPPY_SHARE) < 0.08, `share ${share.toFixed(2)}`);
});

test('the Brobots Space Factory sits on the FlashTown property', () => {
  const hq = shipped.find((d) => d.id === 'flashtown-hq'), f = shipped.find((d) => d.id === 'brobots-space-factory');
  assert.ok(hq && f);
  assert.equal(f.name, 'Brobots Space Factory');
  assert.equal(f.lat, hq.lat); assert.equal(f.lon, hq.lon);
});
