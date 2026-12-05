// Plug-in destinations: real businesses that jobs pick up from and deliver to.
// Data lives in public/destinations/destinations.json so anyone can edit it
// without touching code. These helpers are pure so they can be unit tested.

export const DEST_KINDS = ['hq', 'own', 'market', 'restaurant', 'mall', 'shop', 'hotel'];

// Island of Hawaiʻi with a small margin. Anything outside is a typo.
export const BIG_ISLAND_BBOX = { latMin: 18.85, latMax: 20.30, lonMin: -156.10, lonMax: -154.75 };

// Jobs shorter than this feel like a hop across the parking lot.
export const MIN_JOB_KM = 1;

// Used when the FlashTown HQ pin is missing from the destinations list.
export const FALLBACK_START = { lat: 19.72, lon: -155.05 };

export function hqDestination(list) {
  if (!Array.isArray(list)) return null;
  return list.find((d) => d.id === 'flashtown-hq') || list.find((d) => d.kind === 'hq') || null;
}

/** Takeoff pad for a new shift: FlashTown HQ, or the Hilo fallback. */
export function startCoords(list, fallback = FALLBACK_START) {
  const hq = hqDestination(list);
  if (hq && Number.isFinite(hq.lat) && Number.isFinite(hq.lon)) {
    return { lat: hq.lat, lon: hq.lon, id: hq.id, fromHq: true };
  }
  const fb = fallback && Number.isFinite(fallback.lat) && Number.isFinite(fallback.lon) ? fallback : FALLBACK_START;
  return { lat: fb.lat, lon: fb.lon, id: null, fromHq: false };
}

const PACKAGES_BY_KIND = {
  hq: ['a crate of KDU tokens', 'a box of FlashTown fruit'],
  own: ['a box of merch', 'a sealed order'],
  market: ['a crate of fresh produce', 'a box of apple bananas', 'a jar of local honey', 'a flat of Kona coffee'],
  restaurant: ['a hot takeout order', 'a catering tray', 'a dessert box (keep it level)'],
  mall: ['shopping bags', 'a gift-wrapped box', 'a returns parcel'],
  shop: ['a small parcel', 'a gift box', 'a special order'],
  hotel: ['a stack of fresh towels', 'a box of leis', 'a guest delivery'],
};

// Jessie's custom products. Each 4-choice board carries exactly one of these
// (see ensureCustomProductOffer). A destination can opt out of all of them
// with "fruityPuppy": false. Fruity Puppy skin cream is $59.99 a jar at
// fruitypuppy.com; Ipo the pink robot dog is the mascot. No other claims.
export const FRUITY_PUPPY_PACKAGES = [
  'a case of Fruity Puppy jars',
  'a jar of Fruity Puppy skin cream',
  'a sample box of Fruity Puppy',
  'a restock of Fruity Puppy jars',
  'a gift bag with a Fruity Puppy jar',
];

export const CUSTOM_PRODUCTS = {
  'fruity-puppy': {
    id: 'fruity-puppy', names: FRUITY_PUPPY_PACKAGES, vessel: 'jar',
    icon: '/art/products/fruity-puppy-128.webp',
    colors: { body: 0xfff4fa, lid: 0xff5fae, accent: 0xff8cc6 },
  },
  'face-juice': {
    id: 'face-juice', names: ['a bottle of Thorny Toad Face Juice'], vessel: 'bottle',
    icon: '/art/products/face-juice-128.webp',
    colors: { body: 0xff8a3d, lid: 0x1ec8c8, accent: 0xffb347 },
  },
  'lava-guava': {
    id: 'lava-guava', names: ['a jar of Lava Guava Bomb Balm'], vessel: 'jar',
    icon: '/art/products/lava-guava-128.webp',
    colors: { body: 0xff4d6d, lid: 0x8b1a2b, accent: 0xff7aa0 },
  },
  'moon-tea': {
    id: 'moon-tea', names: ['a bottle of Thorny Toad Moon Tea'], vessel: 'bottle',
    icon: '/art/products/moon-tea-128.webp',
    colors: { body: 0xff7ac0, lid: 0x3ecf70, accent: 0x7dffb0 },
  },
  fpx: {
    id: 'fpx', names: ['a jar of FPX'], vessel: 'jar',
    icon: '/art/products/fpx-128.webp',
    colors: { body: 0xff2d8a, lid: 0x141414, accent: 0xff5fb0 },
  },
};
export const CUSTOM_PRODUCT_IDS = Object.keys(CUSTOM_PRODUCTS);

export function customProductId(pkg) {
  const s = String(pkg || '');
  if (/\bfpx\b/i.test(s) || /fruity puppy extreme/i.test(s)) return 'fpx';
  if (/lava guava/i.test(s)) return 'lava-guava';
  if (/moon tea/i.test(s)) return 'moon-tea';
  if (/face juice/i.test(s)) return 'face-juice';
  if (/fruity puppy/i.test(s)) return 'fruity-puppy';
  return null;
}
export function isCustomProduct(pkg) { return !!customProductId(pkg); }
export function isFruityPuppy(pkg) { return customProductId(pkg) === 'fruity-puppy'; }
export function allowsCustomProduct(from) { return from?.fruityPuppy !== false; }
export function pickCustomProductId(rand = Math.random) {
  return CUSTOM_PRODUCT_IDS[Math.floor(rand() * CUSTOM_PRODUCT_IDS.length) % CUSTOM_PRODUCT_IDS.length];
}
export function customProductPackage(id, rand = Math.random) {
  const p = CUSTOM_PRODUCTS[id] || CUSTOM_PRODUCTS['fruity-puppy'];
  return p.names[Math.floor(rand() * p.names.length) % p.names.length];
}

// Rare or specialty fruit actually grown in Hawaiʻi. Every 4-choice job board
// carries at least one of these (see ensureRareFruitOffer in job-offers.js).
// Pickups prefer farms and markets, including FlashTown HQ.
export const RARE_FRUIT_PACKAGES = [
  'a crate of papaya',
  'a crate of mountain apples',
  'a crate of ʻōhiʻa ʻai',
  'a crate of rambutan',
  'a box of mangosteen',
  'a crate of white pineapple',
  'a basket of jaboticaba',
  'a crate of abiu',
  'a box of rollinia',
  'a crate of yellow lilikoʻi',
  'a crate of purple lilikoʻi',
  'a bundle of spearmint',
  'a basket of poha berries',
  'a crate of soursop',
  'a box of aloe leaves',
  'a sack of cacao pods',
  'a bundle of cranberry hibiscus',
  'a crate of ice cream bean pods',
];

// Places that already grow or sell fruit, used to flavor the pick when we can.
const RARE_FRUIT_AT = {
  'flashtown-hq': ['a crate of yellow lilikoʻi', 'a crate of purple lilikoʻi', 'a crate of rambutan', 'a crate of abiu', 'a box of rollinia', 'a crate of soursop', 'a sack of cacao pods'],
  'volcano-farmers-market': ['a crate of papaya', 'a basket of poha berries', 'a crate of yellow lilikoʻi', 'a crate of mountain apples'],
  'hilo-farmers-market': ['a crate of rambutan', 'a bundle of spearmint', 'a box of mangosteen', 'a basket of jaboticaba', 'a crate of soursop', 'a bundle of cranberry hibiscus'],
  'makuu-farmers-market': ['a crate of rambutan', 'a sack of cacao pods', 'a crate of abiu', 'a box of rollinia', 'a crate of soursop', 'a crate of purple lilikoʻi', 'a crate of ice cream bean pods'],
  'kona-farmers-market': ['a crate of white pineapple', 'a sack of cacao pods', 'a box of aloe leaves', 'a crate of ice cream bean pods', 'a crate of yellow lilikoʻi'],
  'uncle-roberts-awa-club': ['a crate of rambutan', 'a sack of cacao pods', 'a crate of soursop', 'a basket of jaboticaba', 'a crate of purple lilikoʻi'],
};

function foldFruit(s) {
  return String(s || '').toLowerCase().normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u02bb\u02bc']/g, '');
}

const RARE_FRUIT_RE = /papaya|spearmint|\baloe\b|cranberry hibiscus|ice cream bean|mountain apple|ohia ai|rambutan|mangosteen|white pineapple|jaboticaba|abiu|rollinia|lilikoi|passion fruit|poha|\bsoursop\b|cacao/;

export function isRareFruit(pkg) { return RARE_FRUIT_RE.test(foldFruit(pkg)); }

export function fruitSources(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((d) => d && (d.kind === 'hq' || d.kind === 'market' || d.id === 'flashtown-hq'));
}

export function isFruitSource(d) { return !!(d && (d.kind === 'hq' || d.kind === 'market' || d.id === 'flashtown-hq')); }

/** A rare-fruit package, preferring fruit that already moves through this pickup when we know it. */
export function rareFruitPackage(from, rand = Math.random) {
  const pref = RARE_FRUIT_AT[from?.id];
  const list = pref?.length ? pref : RARE_FRUIT_PACKAGES;
  return list[Math.floor(rand() * list.length) % list.length];
}


/**
 * What a job carries by default: the pickup's own goods. Custom products and
 * rare fruit are stamped onto the 4-choice board later, one custom and at
 * least one fruit per board.
 */
export function jobPackage(from, rand = Math.random) {
  return localPackage(from, rand);
}

/** The pickup's own goods, never a custom product (used when filling the other three slots). */
export function localPackage(from, rand = Math.random) {
  if (from?.packages?.length) {
    const local = from.packages.filter((p) => !isCustomProduct(p));
    if (local.length) return local[Math.floor(rand() * local.length) % local.length];
  }
  if (from?.packageHint && !isCustomProduct(from.packageHint)) return from.packageHint;
  const list = PACKAGES_BY_KIND[from?.kind] || PACKAGES_BY_KIND.shop;
  return list[Math.floor(rand() * list.length) % list.length];
}

export function slugify(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u02bb\u02bc']/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export function inBigIsland(lat, lon, box = BIG_ISLAND_BBOX) {
  return Number.isFinite(lat) && Number.isFinite(lon)
    && lat >= box.latMin && lat <= box.latMax && lon >= box.lonMin && lon <= box.lonMax;
}

/**
 * Accepts { destinations: [...] } or a bare array. Returns only valid entries,
 * normalized. Problems are reported through warn() and the entry is skipped
 * (bad coords, missing name, duplicate id, enabled: false).
 */
export function normalizeDestinations(data, warn = () => {}) {
  const list = Array.isArray(data) ? data : Array.isArray(data?.destinations) ? data.destinations : [];
  const seen = new Set(), out = [];
  list.forEach((d, i) => {
    const where = `destinations[${i}]`;
    if (!d || typeof d !== 'object') return warn(`${where}: not an object, skipped`);
    const name = typeof d.name === 'string' ? d.name.trim() : '';
    if (!name) return warn(`${where}: missing name, skipped`);
    if (d.enabled === false) return;
    const lat = Number(d.lat), lon = Number(d.lon);
    if (d.lat === undefined || d.lon === undefined || d.lat === null || d.lon === null || !inBigIsland(lat, lon)) {
      return warn(`${where} "${name}": lat/lon ${d.lat}, ${d.lon} is not on the Big Island, skipped`);
    }
    const id = slugify(d.id || name);
    if (!id) return warn(`${where} "${name}": no usable id, skipped`);
    if (seen.has(id)) return warn(`${where} "${name}": duplicate id "${id}", skipped`);
    let kind = String(d.kind || '').trim().toLowerCase();
    if (!DEST_KINDS.includes(kind)) { warn(`${where} "${name}": unknown kind "${d.kind}", using "shop"`); kind = 'shop'; }
    seen.add(id);
    const e = { id, name, town: String(d.town || '').trim(), kind, lat, lon, sponsor: d.sponsor === true, approx: d.approx === true };
    if (d.fruityPuppy === false) e.fruityPuppy = false;
    for (const k of ['address', 'website', 'hours', 'packageHint', 'photo', 'source', 'note']) {
      if (typeof d[k] === 'string' && d[k].trim()) e[k] = d[k].trim();
    }
    const clean = (v) => (Array.isArray(v) ? v.map((x) => String(x || '').trim()).filter(Boolean) : []);
    if (clean(d.packages).length) e.packages = clean(d.packages);
    // The local who greets the pilot here: name, a portrait in public/locals/, and their lines
    if (d.local && typeof d.local === 'object' && String(d.local.name || '').trim()) {
      e.local = { name: String(d.local.name).trim(), portrait: String(d.local.portrait || '').trim(), lines: clean(d.local.lines) };
      if (d.local.tierLines && typeof d.local.tierLines === 'object') {
        const tl = {};
        for (const k of ['stranger', 'familiar', 'regular', 'ohana']) {
          const lines = clean(d.local.tierLines[k]);
          if (lines.length) tl[k] = lines;
        }
        if (Object.keys(tl).length) e.local.tierLines = tl;
      }
    }
    out.push(e);
  });
  return out;
}

export function distanceKm(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(h));
}

/** What the player carries: one of the pickup's packages, its packageHint, or a pick by kind. */
export function packageFor(from, rand = Math.random) {
  if (from?.packages?.length) return from.packages[Math.floor(rand() * from.packages.length) % from.packages.length];
  if (from?.packageHint) return from.packageHint;
  const list = PACKAGES_BY_KIND[from?.kind] || PACKAGES_BY_KIND.shop;
  return list[Math.floor(rand() * list.length) % list.length];
}

/**
 * Picks a pickup and a dropoff. They are always different places and, when
 * possible, at least MIN_JOB_KM apart. Avoids repeating the last pair.
 * Returns null when there are fewer than two destinations.
 */
export function pickJob(list, rand = Math.random, { minKm = MIN_JOB_KM, last = null } = {}) {
  if (!Array.isArray(list) || list.length < 2) return null;
  const pairs = [];
  for (const a of list) for (const b of list) if (a.id !== b.id) pairs.push([a, b]);
  const lastKey = last ? `${last.from?.id}>${last.to?.id}` : '';
  const far = pairs.filter(([a, b]) => distanceKm(a, b) >= minKm);
  let pool = far.length ? far : pairs;
  const fresh = pool.filter(([a, b]) => `${a.id}>${b.id}` !== lastKey);
  if (fresh.length) pool = fresh;
  const [from, to] = pool[Math.floor(rand() * pool.length) % pool.length];
  return { from, to, km: distanceKm(from, to), pkg: jobPackage(from, rand) };
}
