import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeDestinations, isRareFruit, isFruityPuppy, isFruitSource, rareFruitPackage, RARE_FRUIT_PACKAGES, FRUITY_PUPPY_SHARE } from '../src/destinations.js';
import { makeOffers, ensureRareFruitOffer } from '../src/job-offers.js';

const shipped = normalizeDestinations(JSON.parse(readFileSync(new URL('../public/destinations/destinations.json', import.meta.url))));

function seeded(s = 7) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

test('every rare-fruit package reads as rare fruit, and other cargo does not', () => {
  for (const p of RARE_FRUIT_PACKAGES) assert.ok(isRareFruit(p), p);
  assert.ok(isRareFruit('a box of rambutan'));
  assert.ok(isRareFruit('a crate of fresh lilikoʻi'));
  assert.ok(isRareFruit('a flat of lilikoʻi'));
  assert.ok(isRareFruit('a crate of passion fruit'));
  assert.equal(isRareFruit('a crate of mac nuts'), false);
  assert.equal(isRareFruit('a case of Fruity Puppy jars'), false);
  assert.equal(isRareFruit('a crate of pineapples for the luau'), false);
  assert.equal(isRareFruit('a box of FlashTown berries'), false);
  assert.equal(isRareFruit('fresh fruit for the guests'), false);
});

test('rareFruitPackage stays on the known list', () => {
  const hq = shipped.find((d) => d.id === 'flashtown-hq');
  for (let i = 0; i < 80; i++) assert.ok(isRareFruit(rareFruitPackage(hq, seeded(i + 3))));
  assert.ok(isRareFruit(rareFruitPackage({ id: 'unknown-shop' }, () => 0)));
});

test('every 4-choice board has at least one rare Hawaiian fruit order', () => {
  const rand = seeded(19);
  const here = { lat: 19.48148, lon: -155.098468 };
  for (let i = 0; i < 400; i++) {
    const offers = makeOffers(shipped, here, rand);
    assert.equal(offers.length, 4);
    const fruit = offers.filter((o) => isRareFruit(o.pkg));
    assert.ok(fruit.length >= 1, `board ${i} had no rare fruit: ${offers.map((o) => o.pkg).join(' | ')}`);
    // Injected packages (our list) should start at a farm or market. A place's own
    // fruit, like Bamboo's passion fruit, may keep its usual pickup.
    for (const o of fruit) {
      if (RARE_FRUIT_PACKAGES.includes(o.pkg)) assert.ok(isFruitSource(o.from), `${o.pkg} from ${o.from.id}`);
    }
  }
});

test('rerolls and Ohana specials still keep a rare fruit order', () => {
  const here = { lat: 19.48148, lon: -155.098468 };
  const regulars = { v: 1, counts: { 'flashtown-hq': 16, 'kona-farmers-market': 16 } };
  let prev = new Set();
  for (let i = 0; i < 80; i++) {
    const offers = makeOffers(shipped, here, seeded(200 + i), { avoid: prev, regulars, specialChance: 1 });
    assert.ok(offers.some((o) => isRareFruit(o.pkg)), offers.map((o) => o.pkg).join(' | '));
    prev = new Set(offers.map((o) => o.key));
  }
});

test('Fruity Puppy stays about half of board offers after the fruit guarantee', () => {
  const rand = seeded(11); let fp = 0, n = 0;
  for (let i = 0; i < 400; i++) {
    for (const o of makeOffers(shipped, { lat: 19.48148, lon: -155.098468 }, rand)) { n++; if (isFruityPuppy(o.pkg)) fp++; }
  }
  const share = fp / n;
  assert.ok(Math.abs(share - FRUITY_PUPPY_SHARE) < 0.08, `share ${share.toFixed(2)}`);
});

test('ensureRareFruitOffer is a no-op when a fruit order is already on the board', () => {
  const offers = [
    { key: 'a>b', slot: 1, from: { id: 'a', kind: 'hotel' }, to: { id: 'b' }, pkg: 'a crate of rambutan' },
    { key: 'c>d', slot: 2, from: { id: 'c', kind: 'shop' }, to: { id: 'd' }, pkg: 'a small parcel' },
  ];
  const out = ensureRareFruitOffer(offers, shipped, null, () => 0);
  assert.equal(out[0].pkg, 'a crate of rambutan');
  assert.equal(out[1].pkg, 'a small parcel');
});
