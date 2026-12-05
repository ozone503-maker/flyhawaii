import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  normalizeDestinations, jobPackage, isFruityPuppy, isCustomProduct, customProductId,
  isRareFruit, CUSTOM_PRODUCT_IDS, customProductPackage, allowsCustomProduct, FRUITY_PUPPY_PACKAGES,
} from '../src/destinations.js';
import { makeOffers, finalizeJobOffers, ensureCustomProductOffer } from '../src/job-offers.js';

const shipped = normalizeDestinations(JSON.parse(readFileSync(new URL('../public/destinations/destinations.json', import.meta.url))));
function seeded(s = 7) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

test('each custom product id is recognized, and FPX is not counted as original Fruity Puppy', () => {
  assert.equal(customProductId('a jar of Fruity Puppy skin cream'), 'fruity-puppy');
  assert.ok(isFruityPuppy('a case of Fruity Puppy jars'));
  assert.equal(customProductId('a bottle of Thorny Toad Face Juice'), 'face-juice');
  assert.equal(customProductId('a jar of Lava Guava Bomb Balm'), 'lava-guava');
  assert.equal(customProductId('a bottle of Thorny Toad Moon Tea'), 'moon-tea');
  assert.equal(customProductId('a jar of FPX'), 'fpx');
  assert.equal(customProductId('a jar of FPX (Fruity Puppy Extreme)'), 'fpx');
  assert.equal(isFruityPuppy('a jar of FPX'), false);
  assert.equal(isCustomProduct('a crate of rambutan'), false);
  for (const id of CUSTOM_PRODUCT_IDS) assert.ok(isCustomProduct(customProductPackage(id, () => 0)), id);
});

test('jobPackage no longer floods the board with Fruity Puppy', () => {
  const market = { kind: 'market', packages: ['a crate of mac nuts'] };
  assert.equal(jobPackage(market, () => 0), 'a crate of mac nuts');
  assert.equal(jobPackage({ ...market, fruityPuppy: false }, () => 0), 'a crate of mac nuts');
});

test('every 4-choice board has exactly one custom product and at least one rare fruit', () => {
  const rand = seeded(23);
  const here = { lat: 19.48148, lon: -155.098468 };
  const seen = new Set();
  for (let i = 0; i < 400; i++) {
    const offers = makeOffers(shipped, here, rand);
    assert.equal(offers.length, 4);
    const custom = offers.filter((o) => isCustomProduct(o.pkg));
    const fruit = offers.filter((o) => isRareFruit(o.pkg));
    assert.equal(custom.length, 1, `board ${i} custom ${custom.map((o) => o.pkg).join(' | ')} :: ${offers.map((o) => o.pkg).join(' | ')}`);
    assert.ok(fruit.length >= 1, `board ${i} had no rare fruit: ${offers.map((o) => o.pkg).join(' | ')}`);
    assert.ok(allowsCustomProduct(custom[0].from), custom[0].from.id);
    seen.add(customProductId(custom[0].pkg));
  }
  for (const id of CUSTOM_PRODUCT_IDS) assert.ok(seen.has(id), `never saw ${id} in 400 boards: ${[...seen]}`);
});

test('rerolls and Ohana specials still have exactly one custom product and a fruit order', () => {
  const here = { lat: 19.48148, lon: -155.098468 };
  const regulars = { v: 1, counts: { 'flashtown-hq': 16, 'kona-farmers-market': 16 } };
  let prev = new Set();
  for (let i = 0; i < 80; i++) {
    const offers = makeOffers(shipped, here, seeded(300 + i), { avoid: prev, regulars, specialChance: 1 });
    assert.equal(offers.filter((o) => isCustomProduct(o.pkg)).length, 1, offers.map((o) => o.pkg).join(' | '));
    assert.ok(offers.some((o) => isRareFruit(o.pkg)), offers.map((o) => o.pkg).join(' | '));
    prev = new Set(offers.map((o) => o.key));
  }
});

test('fruityPuppy: false blocks every custom product on that pickup', () => {
  const offers = [
    { key: 'a>b', slot: 1, from: { id: 'a', kind: 'shop', fruityPuppy: false }, to: { id: 'b' }, pkg: 'a small parcel' },
    { key: 'c>d', slot: 2, from: { id: 'c', kind: 'market' }, to: { id: 'd' }, pkg: 'a crate of rambutan' },
    { key: 'e>f', slot: 3, from: { id: 'e', kind: 'shop', fruityPuppy: false }, to: { id: 'f' }, pkg: 'a gift box' },
    { key: 'g>h', slot: 4, from: { id: 'g', kind: 'hotel' }, to: { id: 'h' }, pkg: 'a guest delivery' },
  ];
  ensureCustomProductOffer(offers, shipped, null, () => 0);
  assert.equal(offers.filter((o) => isCustomProduct(o.pkg)).length, 1);
  assert.notEqual(offers[0].from.fruityPuppy, undefined);
  const custom = offers.find((o) => isCustomProduct(o.pkg));
  assert.equal(allowsCustomProduct(custom.from), true);
  assert.ok(isRareFruit(offers[1].pkg));
});
