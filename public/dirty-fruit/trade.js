// Jungle Smuggler trade: the goods, who sells and buys them, and prices that move.
// Pure data and math, no three.js, so it runs in tests too.

export const KINDS = {
  fruit:   { label: 'FRUIT',        col: '#4ade80' },
  fp:      { label: 'FRUITY PUPPY', col: '#f472b6' },
  tt:      { label: 'THORNY TOAD',  col: '#a3e635' },
  product: { label: 'PRODUCT',      col: '#fb923c' },
  junk:    { label: 'JUNGLE JUNK',  col: '#fbbf24' }
};

// Every item gets an index card: icon, name, kind, one line, base price in KDU.
export const ITEMS = [
  { id: 'papaya',     name: 'Papaya',             kind: 'fruit',   icon: '🥭', col: '#ff9a2e', base: 8,   blurb: 'Sunrise papaya. Fruity Puppy eats them by the case.' },
  { id: 'lilikoi',    name: 'Lilikoi',            kind: 'fruit',   icon: '🟡', col: '#f2c230', base: 6,   blurb: 'Passion fruit off the fence line.' },
  { id: 'rambutan',   name: 'Rambutan',           kind: 'fruit',   icon: '🔴', col: '#e0302a', base: 10,  blurb: 'Hairy red sweet ones. Sells fast at the market.' },
  { id: 'avocado',    name: 'Avocado',            kind: 'fruit',   icon: '🥑', col: '#5d7d2a', base: 7,   blurb: 'Big Puna avos, half the neighborhood has a tree.' },
  { id: 'mtnapple',   name: 'Mountain apple',     kind: 'fruit',   icon: '🍎', col: '#c8215c', base: 9,   blurb: 'Ohia ai. Bruises if you look at it wrong.' },
  { id: 'banana',     name: 'Apple banana',       kind: 'fruit',   icon: '🍌', col: '#e8d84a', base: 5,   blurb: 'A whole rack, still green.' },
  { id: 'starfruit',  name: 'Starfruit',          kind: 'fruit',   icon: '⭐', col: '#f5e050', base: 11,  blurb: 'What makes FPX extra. Natural exfoliating.' },
  { id: 'ulu',        name: 'Ulu',                kind: 'fruit',   icon: '🍈', col: '#8bbf3a', base: 12,  blurb: 'Breadfruit. Heavy, filling, always wanted.' },
  { id: 'aloe',       name: 'Aloe leaves',        kind: 'fp',      icon: '🌵', col: '#6fbf73', base: 9,   blurb: 'Fruity Puppy ingredient. Drained an hour first.' },
  { id: 'spearmint',  name: 'Spearmint',          kind: 'fp',      icon: '🌿', col: '#3fbf6a', base: 7,   blurb: 'Fruity Puppy ingredient. Soothes, clears pores.' },
  { id: 'hibiscus',   name: 'Cranberry hibiscus', kind: 'fp',      icon: '🌺', col: '#b0223f', base: 10,  blurb: 'Fruity Puppy ingredient. Flowers and baby leaves.' },
  { id: 'icbean',     name: 'Ice cream bean',     kind: 'fp',      icon: '🫛', col: '#9fd36a', base: 14,  blurb: 'Fruity Puppy ingredient. Rare, creamy and sexy.' },
  { id: 'shea',       name: 'Shea butter',        kind: 'fp',      icon: '🧈', col: '#efe2b8', base: 16,  blurb: 'Fruity Puppy fat matrix butter.' },
  { id: 'cocoa',      name: 'Cocoa butter',       kind: 'fp',      icon: '🍫', col: '#8a5a3a', base: 18,  blurb: 'Fruity Puppy fat matrix butter.' },
  { id: 'mangobutter',name: 'Mango butter',       kind: 'fp',      icon: '🥭', col: '#f2b33a', base: 17,  blurb: 'Fruity Puppy fat matrix butter.' },
  { id: 'coconutoil', name: '92° coconut oil',    kind: 'fp',      icon: '🥥', col: '#f3efe6', base: 13,  blurb: 'Fruity Puppy fat. Melts around 92°F.' },
  { id: 'pricklypear',name: 'Prickly pear',       kind: 'tt',      icon: '🌵', col: '#c2306b', base: 15,  blurb: 'Thorny Toad ingredient. Goes in Desert Squirt.' },
  { id: 'tangerine',  name: 'Texas tangerine',    kind: 'tt',      icon: '🍊', col: '#ff8a1e', base: 14,  blurb: 'Thorny Toad ingredient. Goes in Desert Squirt.' },
  { id: 'fpjar',      name: 'Fruity Puppy jar',   kind: 'product', icon: '🫙', col: '#ff6fa8', base: 42,  blurb: 'Fresh cream. Keep it cold, keep it smooth.' },
  { id: 'facejuice',  name: 'Face Juice',         kind: 'product', icon: '🧴', col: '#8bd450', base: 34,  blurb: "Thorny Toad Face Juice. Erv's product." },
  { id: 'bombbalm',   name: 'Lava Guava Bomb Balm', kind: 'product', icon: '🌋', col: '#e8493a', base: 30, blurb: "Fonk's balm. Lava guava, for the burn and the itch." },
  { id: 'moontea',    name: 'Moon Tea',           kind: 'product', icon: '🌙', col: '#8b7fd6', base: 28,  blurb: 'Thorny Toad botanical face spray. Dinny fronts it.' },
  { id: 'tincture',   name: 'Fruit tincture',     kind: 'product', icon: '🧪', col: '#b0306a', base: 26,  blurb: "Jeff's tinctures. Always needs more fruit." },
  { id: 'spaghetti',  name: 'Spaghetti plate',    kind: 'product', icon: '🍝', col: '#d9822b', base: 16,  blurb: "Nonna's plate. Don't ask what's in the sauce." },
  { id: 'protein',    name: 'Fruit protein shake',kind: 'product', icon: '🥤', col: '#7cc4ff', base: 14,  blurb: "Buff Bro's gym special. Papaya, banana, eggs." },
  { id: 'speakers',   name: 'Junk speakers',      kind: 'junk',    icon: '🔊', col: '#4b4b55', base: 18,  blurb: 'Blown cones, still bump. ShockBot buys them.' },
  { id: 'fish',       name: 'Fresh fish',         kind: 'junk',    icon: '🐟', col: '#7fb2d6', base: 20,  blurb: 'Somebody caught too many. Sell before it turns.' },
  { id: 'eggs',       name: 'Yard eggs',          kind: 'junk',    icon: '🥚', col: '#e8dcc2', base: 6,   blurb: 'A flat of brown eggs, feathers included.' },
  { id: 'generator',  name: 'Generator',          kind: 'junk',    icon: '⚡', col: '#e04a2a', base: 60,  blurb: 'Runs, mostly. Ownership questionable.' },
  { id: 'chainsaw',   name: 'Chainsaw',           kind: 'junk',    icon: '🪚', col: '#f28c28', base: 45,  blurb: 'For the albizia. Chain needs sharpening.' },
  { id: 'pump',       name: 'Catchment pump',     kind: 'junk',    icon: '💧', col: '#3fa9f5', base: 38,  blurb: 'Everybody needs one when theirs dies.' },
  { id: 'tin',        name: 'Roofing tin',        kind: 'junk',    icon: '🛖', col: '#a8acaa', base: 12,  blurb: 'A stack of corrugated, a little rusty.' },
  { id: 'tires',      name: 'ATV tires',          kind: 'junk',    icon: '🛞', col: '#3a3a3a', base: 22,  blurb: 'One good tire. Swaps onto your worst one.' },
  { id: 'catchtank',  name: 'Catchment tank',     kind: 'junk',    icon: '🛢️', col: '#4f6d4c', base: 70,  blurb: 'Five thousand gallon, one small leak. Bring a strap.' },
  { id: 'chickens',   name: 'Chickens',           kind: 'junk',    icon: '🐔', col: '#c9733a', base: 12,  blurb: 'Three hens in a dog crate. They bite.' },
  { id: 'rooster',    name: 'Rooster',            kind: 'junk',    icon: '🐓', col: '#b8322a', base: 9,   blurb: 'Free to good home. Starts crowing at 3 a.m.' },
  { id: 'cooler',     name: 'Cooler of fish',     kind: 'junk',    icon: '🧊', col: '#3b82c4', base: 34,  blurb: 'Full Igloo, iced last night. Do not open in the truck.' },
  { id: 'surfboard',  name: 'Surfboard',          kind: 'junk',    icon: '🏄', col: '#f2c230', base: 40,  blurb: "Seven-two, one ding, wax still on. Somebody's uncle's." },
  { id: 'atvparts',   name: 'ATV parts',          kind: 'junk',    icon: '🔧', col: '#7a7a80', base: 25,  blurb: 'A box of carb, chain and one good handlebar.' },
  { id: 'lavarock',   name: 'Lava rock',          kind: 'junk',    icon: '🪨', col: '#3a3532', base: 6,   blurb: 'A pickup load of cinder for the driveway.' },
  { id: 'ohialogs',   name: 'Ohia logs',          kind: 'junk',    icon: '🪵', col: '#8a5a3a', base: 18,  blurb: 'Cut and stacked, dry enough to burn.' },
  { id: 'boatnomotor',name: 'Boat with no motor', kind: 'junk',    icon: '🚤', col: '#d8d4c8', base: 85,  blurb: 'Sixteen footer on a trailer. Motor sold separately, to someone else.' },
  { id: 'outboard',   name: 'Outboard motor',     kind: 'junk',    icon: '⚙️', col: '#5a5a5c', base: 75,  blurb: 'Runs if you talk nice to it.' },
  { id: 'tarp',       name: 'Blue tarps',         kind: 'junk',    icon: '🟦', col: '#2f6fd1', base: 8,   blurb: 'Puna roofing. A stack of six.' },
  { id: 'solar',      name: 'Solar panel',        kind: 'junk',    icon: '☀️', col: '#22406a', base: 50,  blurb: 'Off a roof somewhere. Works on sunny days, so some days.' },
  { id: 'battery',    name: 'Deep cycle battery', kind: 'junk',    icon: '🔋', col: '#3a3a3a', base: 35,  blurb: 'For the off-grid setup. Holds a charge, probably.' },
  { id: 'fishnet',    name: 'Throw net',          kind: 'junk',    icon: '🕸️', col: '#9aa3a3', base: 22,  blurb: "Uncle's old net, a couple holes patched." },
  { id: 'bike',       name: 'Mountain bike',      kind: 'junk',    icon: '🚲', col: '#e04a2a', base: 28,  blurb: 'Rusty chain, new seat. No questions.' },
  { id: 'cinderblock',name: 'Cinder blocks',      kind: 'junk',    icon: '🧱', col: '#9a948a', base: 10,  blurb: 'A pallet. Everybody needs some for something.' },
  { id: 'pig',        name: 'Piglet',             kind: 'junk',    icon: '🐖', col: '#f1a7a7', base: 30,  blurb: 'Caught one. Now what.' },
  { id: 'kayak',      name: 'Kayak',              kind: 'junk',    icon: '🛶', col: '#f28c28', base: 45,  blurb: 'One paddle included. The other one floated away.' },
  { id: 'chickenwire', name: 'Chicken wire',     kind: 'junk',    icon: '🪤', col: '#b0b0b0', base: 9,   blurb: 'Half a roll, a little bent.' },
  { id: 'gencord',    name: 'Extension cords',    kind: 'junk',    icon: '🔌', col: '#f5a623', base: 7,   blurb: 'A whole tangle of them. Some work.' },
  { id: 'motoparts',  name: 'Motorcycle parts',   kind: 'junk',    icon: '🏍️', col: '#e04a2a', base: 22,  blurb: 'A box of bike parts from 4Waze\'s yard. Nobody rides anymore.' },
  { id: 'cannabis',   name: 'Cannabis',           kind: 'product', icon: '🌿', col: '#3f9d3a', base: 60,  blurb: 'Big Island grown by Dirty Blakk. Sold by the ounce.' },
  { id: 'droneparts', name: 'Drone parts',        kind: 'junk',    icon: '🛸', col: '#7aa7ff', base: 30,  blurb: 'Nobody asks where they came from.' }
];
// Raw goods go by the pound, made goods and junk by the piece.
for (const i of ITEMS) i.unit = (i.kind === 'fruit' || i.kind === 'fp' || i.kind === 'tt') ? 'lb' : 'each';
export const ITEM = Object.fromEntries(ITEMS.map(i => [i.id, i]));
export const per = id => ITEM[id].unit === 'lb' ? 'KDU/lb' : 'KDU';
export const qtyTxt = (id, n) => ITEM[id].unit === 'lb' ? `${n} lb` : `× ${n}`;

// The crew: each has a car, a plot behind their driveway and an operation.
// sells = what their operation puts out, buys = what it needs.
// Each property's purpose ties to the canon. Vehicles live in bosses.js CARS.
const FRUIT = ['papaya', 'lilikoi', 'rambutan', 'avocado', 'mtnapple', 'banana', 'starfruit', 'ulu'];
export const OPS = {
  jessie:     { op: 'FlashTown fruit farm and safe house', sells: ['papaya', 'lilikoi', 'mtnapple', 'starfruit'], buys: [] },
  ryan:       { op: 'Rooster Island, ice cream beans',     sells: ['icbean'], buys: [] },
  ipo:        { op: 'Fruity Puppy kitchen',                sells: ['fpjar'], buys: ['papaya', 'lilikoi', 'aloe', 'spearmint', 'hibiscus', 'icbean', 'starfruit', 'shea', 'cocoa', 'mangobutter', 'coconutoil'] },
  erv:        { op: 'Thorny Toad works',                   sells: ['facejuice'], buys: ['pricklypear', 'tangerine', 'spearmint', 'aloe'], need: ['pricklypear', 'tangerine', 'spearmint', 'aloe'] },
  monkey:     { op: 'Monkey Jockey, his track is Road 17', sells: ['banana'], buys: ['mtnapple', 'starfruit'], link: { label: 'PLAY MONKEY JOCKEY', url: 'https://monkeyjockey.space' } },
  pilot:      { op: 'Drone delivery and trunk spying',     sells: ['droneparts'], buys: ['fpjar', 'tangerine', 'facejuice'], link: { label: 'PLAY FLY HAWAII', url: 'https://flyhawaii.space' } },
  mantis:     { op: 'Spaceship yard',                      sells: ['droneparts', 'tin'], buys: ['fpjar', 'ulu', 'generator'] },
  fonk:       { op: 'Lava Guava Bomb Balm',                sells: ['bombbalm'], buys: ['coconutoil', 'shea', 'lilikoi'] },
  dia:        { op: 'Fortunes and good deals',             sells: ['hibiscus', 'spearmint', 'aloe', 'avocado'], buys: ['eggs', 'facejuice', 'moontea'], fortune: true, discount: 0.8 },
  vidu:       { op: 'Paint shop',                          sells: ['pricklypear', 'tangerine'], buys: ['generator', 'tin'], paint: true },
  jeff:       { op: 'Tinctures',                           sells: ['tincture'], buys: FRUIT, need: FRUIT },
  dave:       { op: 'Fishing',                             sells: ['fish'], buys: ['pump', 'tin', 'eggs'], link: { label: 'PLAY FISH HAWAII', url: 'https://fishhawaii.space' } },
  skippy:     { op: 'Fishing',                             sells: ['fish'], buys: ['banana', 'mtnapple', 'tires'], link: { label: 'PLAY FISH HAWAII', url: 'https://fishhawaii.space' } },
  dinny:      { op: 'General store and power gear, buys anything', sells: ['moontea', 'generator', 'solar', 'battery', 'gencord', 'pump', 'tin', 'chainsaw', 'speakers', 'eggs'], buys: ['fish', 'droneparts', 'tires'], buysAll: true, link: { label: 'DINNY\'S STORE IN FISH HAWAII', url: 'https://fishhawaii.space' } },
  rich:       { op: 'Botanicals and oils',                 sells: ['aloe', 'hibiscus', 'coconutoil', 'shea'], buys: ['lilikoi', 'spearmint', 'starfruit'] },
  nonna:      { op: 'Spaghetti kitchen',                   sells: ['spaghetti'], buys: ['tangerine', 'papaya', 'avocado', 'ulu', 'eggs'] },
  tank:       { op: 'Armored transport, rents goons',      sells: [], buys: ['fish', 'ulu', 'spaghetti', 'protein'] },
  shockbot:   { op: 'Tires on the corner of Road 16, music studio', sells: ['tires', 'generator'], buys: ['speakers', 'droneparts', 'tin', 'tires'], garage: true },
  buffbro:    { op: 'Gym, fruit protein, tires on Road 5',  sells: ['protein', 'tires'], buys: ['banana', 'papaya', 'eggs', 'avocado'], garage: true },
  gavin:      { op: 'Sells fruit',                         sells: ['avocado', 'banana'], buys: [] },
  jay:        { op: 'Fixes cars',                          sells: ['banana', 'ulu', 'tires'], buys: ['tires', 'atvparts'], garage: true },
  '4waze':    { op: 'Fixes motorcycles, yard full of bike parts', sells: ['motoparts', 'rambutan', 'mtnapple'], buys: ['motoparts', 'battery'] },
  dirtyblakk: { op: 'Sells cannabis',                      sells: ['cannabis', 'ulu', 'papaya'], buys: ['lilikoi'] },
  maxwell:    { op: 'Sells fruit',                         sells: ['lilikoi', 'avocado'], buys: [] }
};

// Neighbors behind a few of the gateways. Game characters, not real people.
const NEIGHBOR_NAMES = ['Aunty Lani', 'Uncle Kimo', 'Braddah Kai', 'Tutu Mele', 'Cousin Pono', 'Sista Noe', 'Old Man Akoni',
  'Kahiau', 'Leilani', 'Keoni', 'Haunani', 'Makoa', 'Iwalani', 'Palani', 'Moana', 'Ikaika', 'Malia', 'Nalu', 'Kalei', 'Koa', 'Pua', 'Kawika'];

// Small deterministic hash -> [0,1).
export function h01(...a) {
  let h = 2166136261;
  for (const v of a) { const s = String(v); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return (h >>> 0) / 4294967296;
}

// Build the trading spots from the world: crew safe houses, fruit stands, FlashTown and some neighbor gates.
export function buildSpots(W) {
  const spots = [], crewName = Object.fromEntries(W.CREW.map(c => [c.id, c]));
  for (const l of W.LANDMARKS) {
    if (l.kind === 'home' || l.kind === 'safe') {
      const o = OPS[l.crew]; if (!o) continue;
      spots.push({ id: l.id, kind: 'crew', who: l.crew, name: crewName[l.crew].name, op: o.op, x: l.stop.x, z: l.stop.z, sells: o.sells.slice(), buys: o.buys.slice(), need: o.need || [], garage: !!o.garage, paint: !!o.paint, fortune: !!o.fortune, discount: o.discount || 1, link: o.link || null, core: o.buysAll ? o.buys.slice() : null, stash: l.kind === 'home' });
      if (o.buysAll) { const sp = spots[spots.length - 1]; for (const i of ITEMS) if (!sp.buys.includes(i.id)) sp.buys.push(i.id); }
    } else if (l.kind === 'stand') {
      const it = ITEMS.find(i => i.name.toLowerCase() === l.fruit || i.id === l.fruit || (l.fruit === 'mountain apple' && i.id === 'mtnapple') || (l.fruit === 'apple banana' && i.id === 'banana'));
      if (it) spots.push({ id: l.id, kind: 'stand', who: null, name: l.label, op: 'Roadside stand', x: l.stop.x, z: l.stop.z, sells: [it.id], buys: [] });
    }
  }
  // Neighbors: spread out across the gates, away from landmarks.
  const junk = ITEMS.filter(i => i.kind === 'junk').map(i => i.id), fruit = ITEMS.filter(i => i.kind === 'fruit').map(i => i.id);
  const pool = ITEMS.map(i => i.id), ingr = ITEMS.filter(i => i.kind === 'fp' || i.kind === 'tt').map(i => i.id);
  let n = 0;
  const taken = [];
  for (const g of W.GATES) {
    if (n >= NEIGHBOR_NAMES.length) break;
    if (h01('nb', g.id) > 0.06) continue;
    if (W.LANDMARKS.some(l => Math.hypot(l.x - g.x, l.z - g.z) < 90)) continue;
    if (taken.some(t => Math.hypot(t.x - g.x, t.z - g.z) < 160)) continue;
    const pick = (arr, k) => arr[Math.floor(h01(g.id, k) * arr.length)];
    const sells = [...new Set([pick(junk, 's1'), pick(fruit, 's2'), pick(ingr, 's3')])];
    const buys = [...new Set([pick(pool, 'b1'), pick(pool, 'b2')])].filter(i => !sells.includes(i));
    const s = { id: 'nb-' + g.id, kind: 'neighbor', who: null, gate: g.id, name: NEIGHBOR_NAMES[n] + "'s place", op: 'Neighbor, ' + g.road, x: g.mx, z: g.mz, sells, buys };
    spots.push(s); taken.push(s); n++;
  }
  for (const s of spots) { s.stock = {}; s.press = {}; for (const i of s.sells) s.stock[i] = stockMax(s, i); }
  return spots;
}
export function stockMax(s, id) { const b = ITEM[id].base; return Math.max(2, Math.round((b > 40 ? 3 : b > 15 ? 6 : 12) * (0.6 + h01(s.id, id, 'st')))); }

// Prices move: a slow neighborhood-wide drift per item plus each spot's own swing.
// Buying pushes a spot's price up, selling pushes it down; both settle back over time.
export function marketWave(id, t) {
  const p1 = 600 + 600 * h01(id, 'p1'), p2 = 170 + 160 * h01(id, 'p2');
  return 1 + 0.18 * Math.sin(t * 2 * Math.PI / p1 + 6.28 * h01(id, 'f1')) + 0.08 * Math.sin(t * 2 * Math.PI / p2 + 6.28 * h01(id, 'f2'));
}
export function spotWave(s, id, t) {
  const p = 140 + 200 * h01(s.id, id, 'p');
  return 1 + 0.14 * Math.sin(t * 2 * Math.PI / p + 6.28 * h01(s.id, id, 'f'));
}
// Market news, Drug Wars style: one item booms or crashes all over Eden Roc for a couple of minutes.
export const NEWS = {};   // id -> { ask, bid, until, kind }
function newsMult(id, t, side) { const n = NEWS[id]; return n && n.until > t ? n[side] : 1; }
export function makeNews(t, rnd = Math.random) {
  const pool = ITEMS.filter(i => !NEWS[i.id] || NEWS[i.id].until < t), it = pool[Math.floor(rnd() * pool.length)]; if (!it) return null;
  const boom = rnd() < 0.5;
  NEWS[it.id] = boom ? { kind: 'boom', ask: 1.35, bid: 2.1, until: t + 130 } : { kind: 'crash', ask: 0.4, bid: 0.6, until: t + 130 };
  return { id: it.id, name: it.name, icon: it.icon, kind: NEWS[it.id].kind };
}
// What the player pays this spot for one.
export function askPrice(s, id, t) {
  const f = (0.62 + 0.42 * h01(s.id, id, 'a') - (s.kind === 'stand' ? 0.12 : 0)) * (s.discount || 1), sp = s.special && s.special[id];
  const m = (sp && sp.until > t ? sp.mult : 1) * (s.markup > t && STOLEN.includes(id) ? 1.5 : 1);
  return Math.max(1, Math.round(ITEM[id].base * f * marketWave(id, t) * spotWave(s, id, t) * (1 + (s.press[id] || 0)) * m * newsMult(id, t, 'ask')));
}
// What this spot pays the player for one.
export function bidPrice(s, id, t) {
  const f = (0.95 + 0.6 * h01(s.id, id, 'b')) * (s.need && s.need.includes(id) ? 1.35 : 1) * (s.core && !s.core.includes(id) ? 0.55 : 1), w = s.want && s.want[id];
  const m = w && w.until > t ? w.mult : 1;
  return Math.max(1, Math.round(ITEM[id].base * f * marketWave(id, t) * spotWave(s, id, t + 37) * (1 + (s.press[id] || 0)) * m * newsMult(id, t, 'bid')));
}
// Average price around the neighborhood right now, for the trunk cards.
export function streetPrice(id, t) { return Math.max(1, Math.round(ITEM[id].base * marketWave(id, t) * newsMult(id, t, 'ask'))); }

export function tick(spots, dt, now = 0) {
  for (const s of spots) {
    for (const k in s.press) { s.press[k] *= Math.exp(-dt / 90); if (Math.abs(s.press[k]) < 0.002) delete s.press[k]; }
    if (s.temp) for (const k in s.temp) if (s.temp[k] < now) { delete s.temp[k]; s.sells = s.sells.filter(i => i !== k); }
    s.rs = (s.rs || 0) + dt;
    if (s.rs > 20) { s.rs = 0; for (const i of s.sells) if (!(s.temp && s.temp[i]) && s.stock[i] < stockMax(s, i)) s.stock[i]++; }
  }
}

export const TRUNK_CAP = 30;
export function trunkCount(tr) { let n = 0; for (const k in tr) n += tr[k]; return n; }

// Buy one from a spot. Returns a message string, or null if it worked.
export function buy(st, s, id, t) {
  const p = askPrice(s, id, t);
  if (!(s.stock[id] > 0)) return 'Sold out';
  if (st.kdu < p) return 'Not enough KDU on you';
  if (trunkCount(st.trunk) >= TRUNK_CAP) return 'Trunk full';
  st.kdu -= p; s.stock[id]--; st.trunk[id] = (st.trunk[id] || 0) + 1;
  s.press[id] = Math.min(0.6, (s.press[id] || 0) + 0.04);
  return null;
}
export function sell(st, s, id, t) {
  if (!(st.trunk[id] > 0)) return 'None in your trunk';
  const p = bidPrice(s, id, t);
  st.kdu += p; st.trunk[id]--; if (!st.trunk[id]) delete st.trunk[id];
  s.press[id] = Math.max(-0.5, (s.press[id] || 0) - 0.035);
  return null;
}

// What a spot buys right now: its usual list plus any live WANTED post.
export function buysNow(s, t) { const out = s.buys.slice(); if (s.want) for (const k in s.want) if (s.want[k].until > t && !out.includes(k)) out.push(k); return out; }

// The Eden Roc neighborhood group: a post every minute or two, a SPECIAL (cheap, short time) or a WANTED (pays big).
const OPENERS = { special: ['Selling today only', 'Gotta move this', 'Cheap cheap', 'First come first serve', 'Pau, letting go'],
  want: ['Need asap', 'Paying good', 'Anybody get', 'Looking for', 'Will pay cash KDU'] };
const a = n => (/^[aeiou]/.test(n) ? 'an ' : 'a ') + n;
export function makePost(spots, t, r, opener) {
  const pick = a => a[Math.floor(r() * a.length)];
  const kind = r() < 0.55 ? 'special' : 'want';
  const dur = 120 + Math.floor(r() * 180);
  if (kind === 'special' && r() < 0.6) {
    // Random Puna junk from a neighbor: a one-off for sale, short time, first come first serve.
    const nb = spots.filter(x => x.kind === 'neighbor'), s = pick(nb), id = pick(ITEMS.filter(i => i.kind === 'junk')).id;
    if (!s.sells.includes(id)) { s.sells.push(id); s.temp = s.temp || {}; s.temp[id] = t + dur; }
    s.stock[id] = 1 + Math.floor(r() * 2);
    const mult = 0.5 + r() * 0.25; s.special = s.special || {}; s.special[id] = { mult, until: t + dur };
    const lines = [`I have ${a(ITEM[id].name.toLowerCase())} for sale, ${askPrice(s, id, t)} KDU`, `Selling ${a(ITEM[id].name.toLowerCase())}, ${askPrice(s, id, t)} KDU firm`, `Gotta get rid of ${a(ITEM[id].name.toLowerCase())}. ${askPrice(s, id, t)} KDU`];
    return { kind, spot: s.id, who: s.name, whoId: null, item: id, price: askPrice(s, id, t), at: t, until: t + dur, text: pick(lines) + ` at ${s.name.replace("'s place", "'s")}.` };
  }
  if (kind === 'special') {
    const cand = spots.filter(s => s.sells.length && s.kind !== 'stand'); const s = pick(cand), id = pick(s.sells);
    const mult = 0.45 + r() * 0.2; s.special = s.special || {}; s.special[id] = { mult, until: t + dur };
    s.stock[id] = Math.max(s.stock[id], Math.ceil(stockMax(s, id) * 0.8));
    return { kind, spot: s.id, who: s.name, whoId: s.who, item: id, price: askPrice(s, id, t), at: t, until: t + dur,
      text: `${(opener && opener(s.who, 'special')) || pick(OPENERS.special)}: ${ITEM[id].name.toLowerCase()} ${askPrice(s, id, t)} ${per(id)} at ${s.kind === 'crew' ? s.name + "'s" : s.name.replace("'s place", "'s")}.` };
  }
  const sold = ITEMS.filter(i => spots.filter(x => x.sells.includes(i.id)).length >= 2);
  const id = pick(sold).id, cand = spots.filter(x => x.kind !== 'stand' && !x.sells.includes(id) && !x.core); const s = pick(cand);
  const mult = 1.5 + r() * 0.6; s.want = s.want || {}; s.want[id] = { mult, until: t + dur };
  return { kind, spot: s.id, who: s.name, whoId: s.who, item: id, price: bidPrice(s, id, t), at: t, until: t + dur,
    sources: spots.filter(x => x.sells.includes(id) && x.stock[id] > 0).sort(() => r() - 0.5).slice(0, 3).map(x => x.id),
    text: `${(opener && opener(s.who, 'want')) || pick(OPENERS.want)} ${ITEM[id].name.toLowerCase()}. I pay ${bidPrice(s, id, t)} KDU ${ITEM[id].unit === 'lb' ? 'a lb' : 'each'} at ${s.kind === 'crew' ? s.name + "'s" : s.name.replace("'s place", "'s")}.` };
}

// Dia's fortune: real tips from the live market. Where your trunk sells best, and the cheapest buy of something in demand.
export function fortune(spots, st, t, r) {
  const lines = [], have = Object.keys(st.trunk).filter(k => st.trunk[k] > 0);
  for (const id of have.slice(0, 3)) {
    let best = null, bp = 0; for (const s of spots) if (buysNow(s, t).includes(id)) { const p = bidPrice(s, id, t); if (p > bp) { bp = p; best = s; } }
    if (best) lines.push(`Your ${ITEM[id].name.toLowerCase()} fetch ${bp} KDU at ${best.name.replace("'s place", "'s")}. Nobody else pay like that.`);
  }
  // one cheap buy that someone pays double for
  let deal = null, gain = 0;
  for (const s of spots) for (const id of s.sells) { if (!(s.stock[id] > 0)) continue; const a = askPrice(s, id, t); for (const b of spots) if (b !== s && buysNow(b, t).includes(id)) { const g = bidPrice(b, id, t) - a; if (g > gain) { gain = g; deal = [s, b, id, a, bidPrice(b, id, t)]; } } }
  if (deal) lines.push(`I see ${ITEM[deal[2]].name.toLowerCase()} at ${deal[0].name.replace("'s place", "'s")} for ${deal[3]}. ${deal[1].name.replace("'s place", "'s")} pay ${deal[4]}. Go.`);
  if (!lines.length) lines.push('Da cards stay quiet today. Come back when your trunk get something.');
  return lines;
}

// The story: somebody cleaned out Ipo's kitchen and sold every Fruity Puppy ingredient around Eden Roc.
// These are the stolen goods. You buy them back wherever they turned up and bring them home to Ipo.
export const STOLEN = OPS.ipo.buys.slice();
export const isStolen = id => STOLEN.includes(id);
// these grow their own, so what they sell isn't stolen
export const growsOwn = s => ['jessie', 'ipo', 'ryan'].includes(s.who);
// Before anybody sells you your own fruit back, they want something. One challenge per spot per visit, picked by the spot.
export const CHALLENGES = ['fight', 'roll', 'want'];
export function challengeFor(s, visit) { return CHALLENGES[Math.floor(h01(s.id, 'ch', visit) * CHALLENGES.length)]; }
export function wantFor(s, visit) {
  const pool = (s.buys && s.buys.length ? s.buys : ITEMS.filter(i => i.kind === 'junk').map(i => i.id)).filter(i => !isStolen(i));
  const list = pool.length ? pool : ['eggs', 'tarp', 'gencord'];
  return list[Math.floor(h01(s.id, 'want', visit) * list.length)];
}
