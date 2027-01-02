// Jungle Smuggler world: real roads and elevation turned into a drivable surface,
// plus the builders for terrain, road ribbons, jungle, houses and the truck physics.
// Nothing in this file touches the DOM, so it also runs in Node for testing.
import * as THREE from 'three';
import { ROADS, ELEV, PLACES } from './data.js';

// ---------- coordinates ----------
export const LAT0 = PLACES.flashtown.lat, LON0 = PLACES.flashtown.lon;
const MX = 111320 * Math.cos(LAT0 * Math.PI / 180), MZ = 110574;
export function toWorld(lon, lat) { return { x: (lon - LON0) * MX, z: -(lat - LAT0) * MZ }; }
export function toLonLat(x, z) { return { lon: LON0 + x / MX, lat: LAT0 - z / MZ }; }
// The playable map is Eden Roc and its edges: Volcano Road on the northwest, the road ends toward Mountain View up north.
export const BOUNDS = { x0: -5700, x1: 3200, z0: -5800, z1: 3950 };

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- noise ----------
const perm = new Uint8Array(512);
{
  let s = 1337; const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
function grad(h, x, y) {
  switch (h & 7) { case 0: return x + y; case 1: return -x + y; case 2: return x - y; case 3: return -x - y;
    case 4: return x; case 5: return -x; case 6: return y; default: return -y; }
}
export function noise(x, y) {
  const X = Math.floor(x), Y = Math.floor(y), xf = x - X, yf = y - Y, xi = X & 255, yi = Y & 255;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const aa = perm[perm[xi] + yi], ab = perm[perm[xi] + yi + 1], ba = perm[perm[xi + 1] + yi], bb = perm[perm[xi + 1] + yi + 1];
  return lerp(lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u), lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u), v) * 0.7;
}
export function hash2(i, j) {
  let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---------- elevation (bicubic over the SRTM grid) ----------
function elevRaw(i, j) { i = clamp(i, 0, ELEV.rows.length - 1); j = clamp(j, 0, ELEV.cols - 1); return ELEV.rows[i][j]; }
function cubic(p0, p1, p2, p3, t) { return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0))); }
let E0 = 0;
export function baseElev(x, z) {
  const lon = LON0 + x / MX, lat = LAT0 - z / MZ;
  const gi = (lat - ELEV.lat0) / ELEV.dLat, gj = (lon - ELEV.lon0) / ELEV.dLon;
  const i = Math.floor(gi), j = Math.floor(gj), ti = gi - i, tj = gj - j;
  const r0 = cubic(elevRaw(i - 1, j - 1), elevRaw(i - 1, j), elevRaw(i - 1, j + 1), elevRaw(i - 1, j + 2), tj);
  const r1 = cubic(elevRaw(i, j - 1), elevRaw(i, j), elevRaw(i, j + 1), elevRaw(i, j + 2), tj);
  const r2 = cubic(elevRaw(i + 1, j - 1), elevRaw(i + 1, j), elevRaw(i + 1, j + 1), elevRaw(i + 1, j + 2), tj);
  const r3 = cubic(elevRaw(i + 2, j - 1), elevRaw(i + 2, j), elevRaw(i + 2, j + 1), elevRaw(i + 2, j + 2), tj);
  return cubic(r0, r1, r2, r3, ti) - E0;
}
E0 = baseElev(0, 0);
export const ELEV_AT_FLASHTOWN = E0; // meters above sea level

// ---------- roads ----------
const WIDTH = { P: 8.5, T: 7, R: 6.4, U: 6.4, L: 6, K: 3.6 }; // lanes fit two trucks, just barely
// Roads are clipped to a box a little bigger than the map, so they run on past the edge.
const CLIP = { x0: BOUNDS.x0 - 150, x1: BOUNDS.x1 + 150, z0: BOUNDS.z0 - 150, z1: BOUNDS.z1 + 150 };
const inClip = p => p.x >= CLIP.x0 && p.x <= CLIP.x1 && p.z >= CLIP.z0 && p.z <= CLIP.z1;
function clipCross(a, b) { // point where a (inside) to b (outside) leaves the box
  let t = 1;
  if (b.x < CLIP.x0) t = Math.min(t, (CLIP.x0 - a.x) / (b.x - a.x)); if (b.x > CLIP.x1) t = Math.min(t, (CLIP.x1 - a.x) / (b.x - a.x));
  if (b.z < CLIP.z0) t = Math.min(t, (CLIP.z0 - a.z) / (b.z - a.z)); if (b.z > CLIP.z1) t = Math.min(t, (CLIP.z1 - a.z) / (b.z - a.z));
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}
export const roads = [];
ROADS.forEach(([name, type, s, arr]) => {
  const all = [];
  for (let k = 0; k < arr.length; k += 2) all.push(toWorld(-155 - arr[k] / 1e5, 19 + arr[k + 1] / 1e5));
  let pts = [];
  const flush = () => {
    if (pts.length > 1) { let len = 0; for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z); roads.push({ name, type, paved: s === 'a', w: WIDTH[type], pts, len }); }
    pts = [];
  };
  for (let k = 0; k < all.length; k++) {
    const p = all[k], ins = inClip(p), prev = all[k - 1];
    if (ins) { if (prev && !inClip(prev)) pts.push(clipCross(p, prev)); pts.push(p); }
    else if (prev && inClip(prev)) { pts.push(clipCross(prev, p)); flush(); }
  }
  flush();
});

const CELL = 40;
const grid = new Map();
const segs = [];
const gkey = (i, j) => (i + 1000) * 4000 + (j + 1000);
roads.forEach((r, ri) => {
  for (let k = 0; k < r.pts.length - 1; k++) {
    const a = r.pts[k], b = r.pts[k + 1], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
    if (L2 < 0.01) continue;
    const s = { ax: a.x, az: a.z, dx, dz, L2, len: Math.sqrt(L2), r: ri, w: r.w, hw: r.w / 2, paved: r.paved, type: r.type };
    const si = segs.push(s) - 1, m = r.w / 2 + 18, reach = m + CELL * 0.7072;
    const i0 = Math.floor((Math.min(a.x, b.x) - m) / CELL), i1 = Math.floor((Math.max(a.x, b.x) + m) / CELL);
    const j0 = Math.floor((Math.min(a.z, b.z) - m) / CELL), j1 = Math.floor((Math.max(a.z, b.z) + m) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const cx = (i + 0.5) * CELL, cz = (j + 0.5) * CELL;
      let t = ((cx - s.ax) * dx + (cz - s.az) * dz) / L2; t = clamp(t, 0, 1);
      if (Math.hypot(s.ax + dx * t - cx, s.az + dz * t - cz) > reach) continue;
      const kk = gkey(i, j); let list = grid.get(kk); if (!list) grid.set(kk, list = []); list.push(si);
    }
  }
});

// Nearest road to a point. Returns a shared object; copy what you need.
const RQ = { seg: null, edge: 99, t: 0 };
export function roadAt(x, z) {
  const list = grid.get(gkey(Math.floor(x / CELL), Math.floor(z / CELL)));
  RQ.seg = null; RQ.edge = 99;
  if (!list) return RQ;
  for (let n = 0; n < list.length; n++) {
    const s = segs[list[n]];
    let t = ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = s.ax + s.dx * t - x, pz = s.az + s.dz * t - z;
    const e = Math.sqrt(px * px + pz * pz) - s.hw;
    if (e < RQ.edge) { RQ.edge = e; RQ.seg = s; RQ.t = t; }
  }
  return RQ;
}

// ---------- surface ----------
// the pothole in grid cell i,j, if there is one: center and radius (same numbers the truck feels)
export function potholeCell(i, j, prob) {
  const C = 5; if (hash2(i, j) > prob) return null;
  return { x: (i + 0.3 + 0.4 * hash2(i + 71, j)) * C, z: (j + 0.3 + 0.4 * hash2(i, j + 53)) * C, R: 0.7 + 0.8 * hash2(i + 3, j + 9), d: 0.14 + 0.24 * hash2(i + 5, j + 2) };
}
function pothole(x, z, prob) {
  const C = 5, i = Math.floor(x / C), j = Math.floor(z / C);
  if (hash2(i, j) > prob) return 0;
  const cx = (i + 0.3 + 0.4 * hash2(i + 71, j)) * C, cz = (j + 0.3 + 0.4 * hash2(i, j + 53)) * C;
  const R = 0.7 + 0.8 * hash2(i + 3, j + 9), dx = x - cx, dz = z - cz, r2 = (dx * dx + dz * dz) / (R * R);
  if (r2 >= 1) return 0;
  const f = 1 - r2; return f * f * (0.14 + 0.24 * hash2(i + 5, j + 2));
}
export function lava(x, z) {
  return 1.9 * noise(x / 110, z / 110) + 0.75 * noise(x / 28 + 31, z / 28 + 17) + 0.22 * noise(x / 7 + 5, z / 7 + 9);
}
// Pothole odds per 5 m cell. Eden Roc has a lot of potholes, paved roads included.
export function holeProb(r) { return (r.type === 'P' || r.type === 'T') ? 0.08 : r.paved ? 0.3 : 0.55; }
function roadBump(x, z, s) {
  if (s.type === 'P' || s.type === 'T') return 0.012 * noise(x / 3, z / 3) - 0.8 * pothole(x, z, holeProb(s));
  if (s.paved) return 0.03 * noise(x / 3, z / 3) + 0.08 * noise(x / 24, z / 24) - pothole(x, z, holeProb(s));
  // Eden Roc cinder and lava gravel: washboard, long heaves and lots of potholes
  return 0.07 * noise(x / 2.2, z / 2.2) + 0.32 * noise(x / 26, z / 26) + 0.04 * Math.sin((x + z) * 1.9) - 1.25 * pothole(x, z, holeProb(s));
}
// info: onRoad, paved, edge (m outside road edge), road index, terrain (mesh height)
export function surface(x, z, info) {
  const b = baseElev(x, z), q = roadAt(x, z), L = lava(x, z);
  if (!q.seg) { if (info) { info.onRoad = false; info.paved = false; info.edge = 99; info.road = -1; info.terrain = b + L; info.type = ''; } return b + L; }
  const e = q.edge, inf = 1 - smoothstep(0, 14, e);
  const h = b + L * (1 - inf) + roadBump(x, z, q.seg) * inf;
  const sink = 0.25 * (1 - smoothstep(0, 6, e));
  if (info) { info.onRoad = e <= 0; info.paved = q.seg.paved; info.edge = e; info.road = q.seg.r; info.terrain = h - sink; info.type = q.seg.type; }
  return e <= 0 ? h : h - sink;
}
const _si = {};
export function groundY(x, z) { return surface(x, z, null); }
export function terrainY(x, z) { surface(x, z, _si); return _si.terrain; }

// ---------- places ----------
function nearestOnRoads(x, z, filter) {
  let best = null;
  roads.forEach((r, ri) => {
    if (filter && !filter(r)) return;
    for (let k = 0; k < r.pts.length - 1; k++) {
      const a = r.pts[k], b = r.pts[k + 1], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / L2, 0, 1), px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(px - x, pz - z);
      if (!best || d < best.d) { const L = Math.sqrt(L2); best = { d, x: px, z: pz, tx: dx / L, tz: dz / L, r, ri }; }
    }
  });
  return best;
}
export function pointOnRoad(name, frac) {
  const r = roads.find(q => q.name === name);
  let target = r.len * frac, acc = 0;
  for (let k = 0; k < r.pts.length - 1; k++) {
    const a = r.pts[k], b = r.pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
    if (acc + L >= target) { const t = (target - acc) / L; return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: (b.x - a.x) / L, tz: (b.z - a.z) / L, r }; }
    acc += L;
  }
  const a = r.pts[r.pts.length - 1]; return { x: a.x, z: a.z, tx: 1, tz: 0, r };
}
// A landmark sits beside its road; the stop zone is on the road in front of it.
function landmark(id, label, kind, p, side, set, extra) {
  const nx = -p.tz * side, nz = p.tx * side, hw = p.r.w / 2;
  return { id, label, kind, stop: { x: p.x, z: p.z }, x: p.x + nx * (hw + set), z: p.z + nz * (hw + set),
    face: Math.atan2(-nx, -nz), ...extra };
}
function fromPlace(pl, filter) {
  const w = toWorld(pl.lon, pl.lat), n = nearestOnRoads(w.x, w.z, filter);
  const side = ((w.x - n.x) * -n.tz + (w.z - n.z) * n.tx) >= 0 ? 1 : -1;
  return { p: { x: n.x, z: n.z, tx: n.tx, tz: n.tz, r: n.r }, side };
}
const ft = fromPlace(PLACES.flashtown, r => r.name === 'Punahele Street');
function nearRoad(name, x, z) { const n = nearestOnRoads(x, z, r => r.name === name); return { x: n.x, z: n.z, tx: n.tx, tz: n.tz, r: n.r }; }
// Jan 1 (his words): "lets stop putting properties in the middle of roads. Let's put them on every pther corner except for the mantis base"
// Every place a numbered road meets a cross road is a junction. Along each cross road, junctions take turns using the corner on one side
// of the numbered road, then the other, so only every other corner gets a property. At a through crossing that's the two diagonal corners.
function alongRoad(r, x, z) { let acc = 0, best = 1e9, bs = 0; for (let k = 0; k < r.pts.length - 1; k++) { const a = r.pts[k], b = r.pts[k + 1], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (L * L), 0, 1), d = Math.hypot(a.x + dx * t - x, a.z + dz * t - z); if (d < best) { best = d; bs = acc + t * L; } acc += L; } return { s: bs, d: best }; }
function pointAt(r, dist) { let acc = 0; for (let k = 0; k < r.pts.length - 1; k++) { const a = r.pts[k], b = r.pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z); if (acc + L >= dist) { const t = (dist - acc) / L; return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: (b.x - a.x) / L, tz: (b.z - a.z) / L, r }; } acc += L; } const a = r.pts[r.pts.length - 2], b = r.pts[r.pts.length - 1], L = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: b.x, z: b.z, tx: (b.x - a.x) / L, tz: (b.z - a.z) / L, r }; }
const CORNERS = (() => {
  const js = []; // { r (numbered road), s (distance along it), a (cross road), sa (distance along cross road) }
  roads.forEach(r => roads.forEach(o => {
    if (o === r) return; const seen = [];
    for (const p of o.pts) { const q = alongRoad(r, p.x, p.z); if (q.d < 4 && !seen.some(v => Math.abs(v - q.s) < 20)) { seen.push(q.s); js.push({ r, s: q.s, a: o, sa: alongRoad(o, p.x, p.z).s, x: p.x, z: p.z }); } }
  }));
  // turn order along each cross road
  const byA = new Map(); js.forEach(j => { if (!byA.has(j.a)) byA.set(j.a, []); byA.get(j.a).push(j); });
  for (const list of byA.values()) list.sort((u, v) => u.sa - v.sa).forEach((j, i) => { j.alt = i % 2 ? 1 : -1; });
  const out = [];
  for (const j of js) {
    const aw = j.a.w / 2, back = aw + 20, aDir = pointAt(j.a, j.sa);
    for (const dir of [1, -1]) {
      const at = j.s + dir * back; if (at < 8 || at > j.r.len - 8) continue;
      const p = pointAt(j.r, at);
      for (const side of [1, -1]) {
        const nx = -p.tz * side, nz = p.tx * side, hx = p.x + nx * (j.r.w / 2 + 16), hz = p.z + nz * (j.r.w / 2 + 16);
        const sgn = Math.sign((hx - j.x) * aDir.tx + (hz - j.z) * aDir.tz) || 1;
        const through = j.s > 20 && j.s < j.r.len - 20; if (sgn !== j.alt * (through ? dir : 1)) continue; // every other corner (diagonal ones at a through crossing)
        const q = roadAt(hx, hz); if (q.seg && q.edge < 6) continue; // never on top of another road
        out.push({ road: j.r.name, rr: j.r, p, side, x: hx, z: hz, jx: j.x, jz: j.z });
      }
    }
  }
  return out;
})();
const chainOf = name => {
  const out = new Set(roads.filter(r => r.name === name));
  for (let pass = 0; pass < 3; pass++) for (const r of [...out]) for (const [e, f] of [[r.pts[0], r.pts[1]], [r.pts[r.pts.length - 1], r.pts[r.pts.length - 2]]]) {
    const dx = e.x - f.x, dz = e.z - f.z, L = Math.hypot(dx, dz) || 1;
    for (const o of roads) { if (out.has(o) || o.name) continue; for (const [a, b] of [[o.pts[0], o.pts[1]], [o.pts[o.pts.length - 1], o.pts[o.pts.length - 2]]]) { if (Math.hypot(a.x - e.x, a.z - e.z) > 4) continue; const ox = b.x - a.x, oz = b.z - a.z, M = Math.hypot(ox, oz) || 1; if ((dx * ox + dz * oz) / (L * M) > 0.9) out.add(o); } }
  }
  return out;
};
let CORNER_MEMO = null;
const cornerOf = () => CORNER_MEMO || (CORNER_MEMO = (() => {
  const taken = [], res = {}, ftW = toWorld(PLACES.flashtown.lon, PLACES.flashtown.lat);
  const free = c => taken.every(t => Math.hypot(t.x - c.x, t.z - c.z) > 45) && Math.hypot(ftW.x - c.x, ftW.z - c.z) > 45;
  for (const c of CREW.filter(c => c.road && c.id !== 'mantis' && c.id !== 'ryan')) {
    const home = pointOnRoad(c.road, c.f), ch = chainOf(c.road), cand = CORNERS.filter(k => ch.has(k.rr) && free(k)).sort((u, v) => Math.hypot(u.p.x - home.x, u.p.z - home.z) - Math.hypot(v.p.x - home.x, v.p.z - home.z));
    if (cand.length) { res[c.id] = cand[0]; taken.push(cand[0]); }
  }
  // Ryan stays across the street from Ipo (his words: Rooster Island is across the street)
  if (res.ipo) { const k = res.ipo, nx = k.p.tz * k.side, nz = -k.p.tx * k.side, w = k.p.r.w / 2 + 16; res.ryan = { road: k.road, p: k.p, side: -k.side, x: k.p.x + nx * w, z: k.p.z + nz * w }; }
  return res;
})());
const crewLandmark = c => { const k = cornerOf()[c.id]; return k ? landmark('safe-' + c.id, c.name + "'s safe house", 'safe', k.p, k.side, 16, { crew: c.id, color: c.color, corner: true }) : landmark('safe-' + c.id, c.name + "'s safe house", 'safe', pointOnRoad(c.road, c.f), c.side, 16, { crew: c.id, color: c.color }); };
// The post office and the Saturday market are in Mountain View, past the north edge of Eden Roc.
// Their drop-offs are hand-off points on South Kopua Road, the road out of Eden Roc toward town in the map data.
// (Volcano Road runs along the northwest edge, but the OSM data has no lane joining it inside the map.)
const poGate = nearRoad('South Kopua Road', -1244, -5668), mkGate = nearRoad('South Kopua Road', -851, -5244);
// The crew. Safe houses are game spots on real Eden Roc streets, not anyone's real address.
export const CREW = [
  { id: 'jessie', name: 'Jessie', tag: 'Ozone', color: '#ff7a2f' },
  { id: 'ryan', name: 'Ryan', tag: 'Rooster Island', color: '#3fa9f5', road: 'Punahele Street', f: 0.595, side: 1 },
  { id: 'erv', name: 'Erv', tag: 'Thorny Toad', color: '#84cc16', road: 'Punahele Street', f: 0.3, side: -1 },
  { id: 'ipo', name: 'Ipo', tag: 'Fruity Puppy', color: '#f472b6', road: 'Punahele Street', f: 0.665, side: -1 },
  { id: 'vidu', name: 'Vidu', tag: '', color: '#22d3ee', road: 'Akala Street', f: 0.5, side: -1 },
  { id: 'dirtyblakk', name: 'Dirty Blakk', tag: 'Kudoken', color: '#a259ff', road: 'Wailele Street', f: 0.5, side: -1 },
  { id: 'jeff', name: 'Jeff', tag: 'Straight Lace', color: '#8bc34a', road: 'Naia Street', f: 0.4, side: 1 },
  { id: 'dia', name: 'Dia', tag: '', color: '#ef4444', road: 'Painui Street', f: 0.5, side: -1 },
  { id: 'maxwell', name: 'Maxwell Edison', tag: '', color: '#f2c230', road: 'Ahi Street', f: 0.7, side: 1 },
  { id: 'shockbot', name: 'ShockBot', tag: 'Tires', color: '#9ca3af', road: 'Alapua Street', f: 0.05, side: -1 },
  { id: 'tank', name: 'Tank', tag: '', color: '#b45309', road: 'Maile Street', f: 0.5, side: -1 },
  { id: 'buffbro', name: 'Buff Bro', tag: '', color: '#60a5fa', road: 'Amakihi Street', f: 0.5, side: 1 },
  { id: 'pilot', name: 'Mystery Drone Pilot', tag: '', color: '#7aa7ff', road: 'Kopaa Street', f: 0.5, side: -1 },
  { id: 'monkey', name: 'Monkey Jockey', tag: 'Punahele Sprint', color: '#facc15', road: 'Ohelo Street', f: 0.5, side: 1 },
  { id: 'fonk', name: 'Fonk', tag: 'Relentless', color: '#c084fc', road: 'Pilo Street', f: 0.5, side: -1 },
  { id: 'gavin', name: 'Gavin', tag: '', color: '#0ea5e9', road: 'Alani Street', f: 0.5, side: 1 },
  { id: 'rich', name: 'Rich', tag: '', color: '#e11d48', road: 'Kaimana Street', f: 0.22, side: -1 },
  { id: 'mantis', name: 'Mantis', tag: 'Spaceships', color: '#a3e635', road: 'Punawai Avenue', f: 0.5, side: 1 },
  { id: '4waze', name: '4Waze', tag: '', color: '#f97316', road: 'Mahina Street', f: 0.5, side: -1 },
  { id: 'jay', name: 'Jay', tag: '', color: '#14b8a6', road: 'Ahiukau Street', f: 0.5, side: 1 },
  { id: 'nonna', name: 'Spaghetti Nonna', tag: '', color: '#a855f7', road: 'Maliekai Street', f: 0.5, side: -1 },
  { id: 'dave', name: 'Dave', tag: '', color: '#65a30d', road: 'Nene Street', f: 0.75, side: 1 },
  { id: 'skippy', name: 'Skippy', tag: '', color: '#38bdf8', road: 'Moano Street', f: 0.5, side: -1 },
  { id: 'dinny', name: 'Dinny', tag: 'Moon Tea', color: '#fb7185', road: 'Kolea Street', f: 0.5, side: 1 }
];
export const LANDMARKS = [
  landmark('flashtown', 'FlashTown', 'home', ft.p, ft.side, 20, { note: PLACES.flashtown.note, crew: 'jessie', color: '#ff7a2f' }),
  landmark('post', 'Post Office run', 'post', poGate, 1, 9, { note: 'South Kopua Road to Mountain View' }),
  landmark('market', 'Saturday market run', 'market', mkGate, -1, 9, { note: 'South Kopua Road to the Hilo Coffee Mill' }),
  // Fruit stands are game spots on real Eden Roc streets, not real businesses.
  landmark('papaya', 'Papaya stand', 'stand', pointOnRoad('Kaimana Street', 0.55), 1, 7, { fruit: 'papaya', color: '#ff9a2e' }),
  landmark('lilikoi', 'Lilikoi patch', 'stand', pointOnRoad('Noio Street', 0.45), -1, 7, { fruit: 'lilikoi', color: '#f2c230' }),
  landmark('rambutan', 'Rambutan farm', 'stand', pointOnRoad('Nene Street', 0.4), 1, 7, { fruit: 'rambutan', color: '#e0302a' }),
  landmark('avocado', 'Avocado orchard', 'stand', pointOnRoad('Lelia Street', 0.62), -1, 7, { fruit: 'avocado', color: '#5d7d2a' }),
  landmark('mtnapple', 'Mountain apple tree', 'stand', pointOnRoad('Ohia Avenue', 0.7), 1, 7, { fruit: 'mountain apple', color: '#c8215c' }),
  landmark('banana', 'Banana grove', 'stand', pointOnRoad('Ala Naualani Road', 0.3), -1, 7, { fruit: 'apple banana', color: '#e8d84a' }),
  ...CREW.filter(c => c.road).map(crewLandmark)
];
export const START = (() => { const l = LANDMARKS[0]; return { x: l.stop.x, z: l.stop.z, h: Math.atan2(ft.p.tx, ft.p.tz) }; })();

// Houses: deterministic along Eden Roc lanes and residential roads (Puna post-and-pier homes with catchment tanks).
export const HOUSES = [];
roads.forEach((r, ri) => {
  if (!(r.type === 'L' || r.type === 'R' || r.type === 'K')) return;
  let acc = 30;
  for (let k = 0; k < r.pts.length - 1; k++) {
    const a = r.pts[k], b = r.pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
    while (acc < L) {
      const h = hash2(Math.round(a.x + tx * acc), Math.round(a.z + tz * acc));
      if (h < 0.42) {
        const side = h < 0.21 ? 1 : -1, set = r.w / 2 + 16 + 12 * hash2(ri, Math.round(acc));
        const x = a.x + tx * acc - tz * side * set, z = a.z + tz * acc + tx * side * set;
        const far = LANDMARKS.every(l => Math.hypot(l.x - x, l.z - z) > 45);
        const q = roadAt(x, z);
        const mo = r.w / 2 + 1.4, rx = a.x + tx * acc - tz * side * mo, rz = a.z + tz * acc + tx * side * mo;
        if (far && (!q.seg || q.edge > 9)) HOUSES.push({ x, z, face: Math.atan2(tz * side, -tx * side), w: 7 + 3 * hash2(k, ri), d: 8 + 4 * hash2(ri, k + 7), roof: Math.floor(h * 100) % 4, tank: hash2(k + 3, ri) < 0.85,
          rx, rz, rh: Math.atan2(tx, tz), side, road: r.name || 'Eden Roc lane', truck: hash2(ri + 5, k + 9) < 0.5, fence: hash2(k + 21, ri + 4) < 0.6 });
      }
      acc += 55 + 30 * hash2(ri + 11, Math.round(acc));
    }
    acc -= L;
  }
});
// Every driveway is a gateway: a chain-link gate a few meters in from the road, with its own id so it can lead somewhere later.
export const GATES = HOUSES.map((h, n) => {
  let nx = h.x - h.rx, nz = h.z - h.rz; const L = Math.hypot(nx, nz) || 1; nx /= L; nz /= L;
  h.nx = nx; h.nz = nz; h.gx = h.rx + nx * 5.2; h.gz = h.rz + nz * 5.2;
  h.gid = 'G-' + String(n + 1).padStart(3, '0'); h.gtype = hash2(n + 61, 7) < 0.5 ? 'green' : 'steel';
  return { id: h.gid, x: h.gx, z: h.gz, mx: h.rx, mz: h.rz, nx, nz, road: h.road, house: n, type: h.gtype };
});
// shoulder: mowed grass with dirt tire ruts before the ginger, uluhe and ohia start (wider on the big roads)
export const shoulderW = s => !s ? 4.2 : (s.type === 'P' || s.type === 'T') ? 6 : s.paved ? 4.8 : 4.2;
const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(ax + dx * t - x, az + dz * t - z); };
export function drivewayDist(x, z) {
  let best = 99; const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const l = HG.get(gkey(i + a, j + b)); if (!l) continue;
    for (const n of l) { const h = HOUSES[n]; const d = segDist(x, z, h.rx - h.nx * 2, h.rz - h.nz * 2, h.gx + h.nx * 3, h.gz + h.nz * 3); if (d < best) best = d; }
  }
  return best;
}
const HG = new Map();
HOUSES.forEach((h, n) => { const k = gkey(Math.floor(h.x / CELL), Math.floor(h.z / CELL)); let l = HG.get(k); if (!l) HG.set(k, l = []); l.push(n); });
export function clearingAt(x, z) { // 0 jungle .. 1 mowed yard
  let c = 0;
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const l = HG.get(gkey(i + a, j + b)); if (!l) continue;
    for (const n of l) { const h = HOUSES[n], d = Math.hypot(h.x - x, h.z - z); c = Math.max(c, 1 - smoothstep(12, 20, d)); }
  }
  for (const l of LANDMARKS) { const d = Math.hypot(l.x - x, l.z - z), R = l.kind === 'stand' ? 9 : 30; c = Math.max(c, 1 - smoothstep(R, R + 10, d)); }
  if (c < 1) c = Math.max(c, 1 - smoothstep(2.6, 4.2, drivewayDist(x, z)));
  return c;
}

// ---------- window builder (terrain, roads, plants) around a point ----------
export const WIN = { size: 1000, step: 5, plantR: 430 };
// Generator: yields between chunks of work so the game stays smooth while it builds.
export function* buildWindow(cx, cz, quality = 1) {
  const half = WIN.size / 2, step = WIN.step, n = Math.round(WIN.size / step) + 1;
  cx = Math.round(cx / step) * step; cz = Math.round(cz / step) * step;
  const out = { cx, cz };
  // terrain
  const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), spl = new Float32Array(n * n), jng = new Float32Array(n * n), info = {};
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = cx - half + c * step, z = cz - half + r * step, k = r * n + c;
      surface(x, z, info);
      pos[k * 3] = x; pos[k * 3 + 1] = info.terrain; pos[k * 3 + 2] = z;
      uv[k * 2] = x / 4.5; uv[k * 2 + 1] = z / 4.5;
      const e = info.edge, lv = 0.22 * noise(x / 7 + 5, z / 7 + 9) + 0.75 * noise(x / 28 + 31, z / 28 + 17) * 0.3;
      const g = 0.5 + 0.5 * noise(x / 60 + 7, z / 60 - 3), clear = clearingAt(x, z);
      // tints over the forest floor photo: mossy under jungle, dark where lava rock humps up, greener in mowed yards
      let R = 0.78 + 0.14 * g, G = 0.92 + 0.12 * g, B = 0.7 + 0.08 * g;
      const rock = smoothstep(0.12, 0.3, lv);
      R = lerp(R, 0.5, rock); G = lerp(G, 0.5, rock); B = lerp(B, 0.5, rock);
      // deep jungle away from the lanes sits in canopy shade, so it reads as forest from above too
      const shade = smoothstep(9, 26, e) * (1 - clear) * (0.55 + 0.45 * noise(x / 18 + 2, z / 18 + 6));
      R *= 1 - 0.66 * shade; G *= 1 - 0.52 * shade; B *= 1 - 0.62 * shade;
      R = lerp(R, 0.86, clear * 0.8); G = lerp(G, 1.12, clear * 0.8); B = lerp(B, 0.7, clear * 0.8);
      // his roads: a mowed grass shoulder with dirt tire ruts, then the jungle
      const SHW = info.type === 'P' || info.type === 'T' ? 6 : info.paved ? 4.8 : 4.2;
      const sh = smoothstep(0.3, 1.1, e) * (1 - smoothstep(SHW - 0.6, SHW + 1.4, e));
      R = lerp(R, 0.9, sh * 0.85); G = lerp(G, 1.14, sh * 0.85); B = lerp(B, 0.66, sh * 0.85);
      const dirt = sh * smoothstep(0.56, 0.72, noise(x / 5 + 11, z / 5 - 4));
      R = lerp(R, 0.55, dirt * 0.8); G = lerp(G, 0.46, dirt * 0.8); B = lerp(B, 0.36, dirt * 0.8);
      spl[k] = (1 - smoothstep(0.2, 1.0, e)) * (info.paved ? 0.55 : 1); // thin gravel lip at the edge
      jng[k] = (1 - clear) * (1 - sh) * (0.75 + 0.25 * smoothstep(2, 12, e)); // mossy lava jungle floor
      col[k * 3] = R; col[k * 3 + 1] = G; col[k * 3 + 2] = B;
    }
    if (r % 20 === 19) yield 0.4 * r / n;
  }
  const idx = new Uint32Array((n - 1) * (n - 1) * 6); let ii = 0;
  for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) {
    const a = r * n + c, b = a + 1, d = a + n, e = d + 1;
    idx[ii++] = a; idx[ii++] = d; idx[ii++] = b; idx[ii++] = b; idx[ii++] = d; idx[ii++] = e;
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  tg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  tg.setAttribute('splat', new THREE.BufferAttribute(spl, 1));
  tg.setAttribute('jungle', new THREE.BufferAttribute(jng, 1));
  tg.setIndex(new THREE.BufferAttribute(idx, 1));
  tg.computeVertexNormals();
  out.terrain = tg;
  yield 0.45;

  // road ribbons
  const hwy = { p: [], u: [], i: [] }, paved = { p: [], u: [], i: [] }, cinder = { p: [], u: [], i: [] };
  const inWin = (x, z) => Math.abs(x - cx) < half - 4 && Math.abs(z - cz) < half - 4;
  roads.forEach((r, ri) => {
    const sp = 2.5, samples = [];
    let carry = 0;
    for (let k = 0; k < r.pts.length - 1; k++) {
      const a = r.pts[k], b = r.pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
      for (let d = carry; d < L; d += sp) samples.push({ x: a.x + (b.x - a.x) * d / L, z: a.z + (b.z - a.z) * d / L });
      carry = (sp - ((L - carry) % sp)) % sp;
    }
    const last = r.pts[r.pts.length - 1]; samples.push({ x: last.x, z: last.z });
    const buf = (r.type === 'P' || r.type === 'T') ? hwy : r.paved ? paved : cinder, hw = r.w / 2, lift = 0.06 + (r.paved ? 0.03 : 0) + (ri % 5) * 0.006;
    const offs = [-hw - 1.1, -hw, -hw * 0.5, 0, hw * 0.5, hw, hw + 1.1], us = [-0.06, 0, 0.25, 0.5, 0.75, 1, 1.06];
    let run = -1, dist = 0;
    for (let s = 0; s < samples.length; s++) {
      const p = samples[s];
      if (s > 0) dist += Math.hypot(p.x - samples[s - 1].x, p.z - samples[s - 1].z);
      if (!inWin(p.x, p.z)) { run = -1; continue; }
      const p0 = samples[Math.max(0, s - 1)], p1 = samples[Math.min(samples.length - 1, s + 1)];
      let tx = p1.x - p0.x, tz = p1.z - p0.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const nx = -tz, nz = tx, base = buf.p.length / 3;
      for (let o = 0; o < 7; o++) {
        const x = p.x + nx * offs[o], z = p.z + nz * offs[o];
        let y = (o === 0 || o === 6) ? terrainY(x, z) + 0.04 + lift * 0.5 : surface(x, z, null) + lift;
        buf.p.push(x, y, z); buf.u.push(us[o], dist / (r.paved ? 7 : 5));
      }
      if (run >= 0) for (let o = 0; o < 6; o++) { const a = run + o, b = base + o; buf.i.push(a, a + 1, b, a + 1, b + 1, b); } // counter-clockwise from above, so the road faces up
      run = base;
    }
  });
  const mk = (bf) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(bf.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(bf.u, 2));
    g.setIndex(bf.i); g.computeVertexNormals(); return g;
  };
  out.hwy = mk(hwy); out.paved = mk(paved); out.cinder = mk(cinder);
  yield 0.65;

  // plants and rocks
  const P = { ohia: [], fern: [], gfern: [], bush: [], albizia: [], banana: [], rock: [], palm: [], grass: [], thicket: [] };
  const obst = [];
  const cellSz = quality > 1 ? 7 : quality < 1 ? 12 : 9, R2 = WIN.plantR * WIN.plantR;
  const i0 = Math.floor((cx - WIN.plantR) / cellSz), i1 = Math.floor((cx + WIN.plantR) / cellSz);
  const j0 = Math.floor((cz - WIN.plantR) / cellSz), j1 = Math.floor((cz + WIN.plantR) / cellSz);
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const x = (i + 0.15 + 0.7 * hash2(i, j + 99)) * cellSz, z = (j + 0.15 + 0.7 * hash2(i + 99, j)) * cellSz;
      if ((x - cx) ** 2 + (z - cz) ** 2 > R2) continue;
      const q = roadAt(x, z), e = q.seg ? q.edge : 99;
      if (e < shoulderW(q.seg) + 0.5) continue;
      const cl = clearingAt(x, z);
      const dens = 0.55 + 0.45 * noise(x / 210 + 3, z / 210 - 8), h = hash2(i * 7 + 1, j * 13 + 5), s = 0.75 + 0.5 * hash2(i + 5, j + 17);
      const y = surface(x, z, null) - (e < 6 ? 0.45 : 0), rot = hash2(i + 3, j + 1) * 6.283;
      if (cl > 0.5) {
        if (h < 0.14) P.banana.push(x, y, z, s, rot);
        else if (h < 0.19) P.palm.push(x, y, z, s, rot);
        else if (h < 0.26) P.bush.push(x, y, z, s * 1.2, rot);
        continue;
      }
      if (e < shoulderW(q.seg) + 2.5) { if (h < 0.4) P.bush.push(x, y, z, s * 0.8, rot); else if (h < 0.85) P.gfern.push(x, y, z, s, rot); continue; }
      // Puna lanes run between walls of ohia: trees crowd the first few meters past the shoulder
      if (e < 10 && h < 0.5) { P.ohia.push(x, y, z, s * (0.85 + 0.3 * dens), rot); obst.push(x, z, 0.45 * s); continue; }
      if (h < 0.34 * dens) { P.ohia.push(x, y, z, s, rot); obst.push(x, z, 0.45 * s); }
      else if (h < 0.34 * dens + 0.01) { P.albizia.push(x, y, z, s, rot); obst.push(x, z, 1.1 * s); }
      else if (h < 0.42) P.fern.push(x, y, z, s, rot);
      else if (h < 0.62) P.bush.push(x, y, z, s, rot);
      else if (h < 0.66) P.rock.push(x, y, z, s, rot);
      else if (h < 0.86) P.gfern.push(x, y, z, s, rot);
    }
    if ((i - i0) % 12 === 11) yield 0.65 + 0.3 * (i - i0) / (i1 - i0 + 1);
  }
  // understory: uluhe fern and ginger thickets fill the ground between trees, so there's no bare lawn
  const TS = quality > 1 ? 4.2 : quality < 1 ? 5.2 : 4.6, TR = 270, TR2 = TR * TR;
  for (let i = Math.floor((cx - TR) / TS); i <= Math.floor((cx + TR) / TS); i++) for (let j = Math.floor((cz - TR) / TS); j <= Math.floor((cz + TR) / TS); j++) {
    const x = (i + 0.5 + 0.8 * (hash2(i + 401, j) - 0.5)) * TS, z = (j + 0.5 + 0.8 * (hash2(i, j + 401) - 0.5)) * TS;
    if ((x - cx) ** 2 + (z - cz) ** 2 > TR2) continue;
    const hh = hash2(i * 3 + 11, j * 5 + 7); if (hh < 0.2) continue;
    const q = roadAt(x, z); if (q.seg && q.edge < 7) continue; // the uluhe bank owns the first meters
    const cl = clearingAt(x, z); if (cl > 0.55) continue;
    P.thicket.push(x, surface(x, z, null) - 0.25, z, 0.8 + 0.6 * hh * (1 - cl), hh * 31);
  }
  // tall roadside grass, both sides of every lane in reach
  const GR = Math.min(WIN.plantR, 300), GR2 = GR * GR, gstep = quality > 1 ? 1.7 : quality < 1 ? 2.6 : 2.1;
  roads.forEach((r, ri) => {
    let acc = 0;
    for (let k = 0; k < r.pts.length - 1; k++) {
      const a = r.pts[k], b = r.pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
      for (let d = acc; d < L; d += gstep) {
        const px = a.x + tx * d, pz = a.z + tz * d;
        if ((px - cx) ** 2 + (pz - cz) ** 2 > GR2) continue;
        for (const sd of [-1, 1]) {
          const hh = hash2(Math.round(px * 3) + sd * 7, Math.round(pz * 3));
          if (hh < 0.18) continue;
          const off = r.w / 2 + shoulderW(r) - 0.5 + 1.4 * hash2(Math.round(pz * 5), Math.round(px * 5) + sd), x = px - tz * sd * off, z = pz + tx * sd * off; // grass where the mowing stops
          const clg = clearingAt(x, z); if ((clg > 0.6 && hh < 0.6) || (clg < 0.3 && hh < 0.7)) continue; // the uluhe bank covers the jungle side
          const q = roadAt(x, z); if (q.seg && q.edge < 0.3) continue;
          if (drivewayDist(x, z) < 3.5) continue;
          P.grass.push(x, surface(x, z, null) - 0.2, z, 0.7 + 0.6 * hh, hh * 40);
        }
      }
      acc = (acc - L) % gstep; if (acc < 0) acc += gstep;
    }
  });
  // Roadside jungle from real Big Island photos (art/photo/CREDITS.md): uluhe cutouts at the shoulder, photo walls of uluhe,
  // hapuu and ginger along Volcano roads behind them, ohia forest behind that, hapuu, ginger and taro cutouts mixed in.
  // Loulu and lava rock are still the Monkey Jockey art.
  const SP = { fern: [], hapuu: [], loulu: [], ginger: [], taro: [], rock: [] }, WALL = { near: [], far: [] }, WRECK = [], POLES = [], BOULDERS = [];
  const SR = quality < 1 ? 210 : 260, SR2 = SR * SR, fstep = quality > 1 ? 1.5 : quality < 1 ? 2.2 : 1.8;
  const freeAt = (x, z, m) => { const q = roadAt(x, z); return !q.seg || q.edge > m; };
  // every driveway mouth stays open: no jungle, wrecks or poles in the turn-in
  const inGap = (x, z, r) => drivewayDist(x, z) < r;
  roads.forEach((r, ri) => {
    let acc = 0, idx = 0;
    const hw = r.w / 2 + 1.0, big = r.type === 'P' || r.type === 'T', SH = shoulderW(r) + 0.8; // Jan 1: the jungle starts a clear step further back from the pavement
    for (let k = 0; k < r.pts.length - 1; k++) {
      const a = r.pts[k], b = r.pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
      for (let d = acc; d < L; d += fstep, idx++) {
        const px = a.x + tx * d, pz = a.z + tz * d;
        if ((px - cx) ** 2 + (pz - cz) ** 2 > SR2) continue;
        for (const sd of [-1, 1]) {
          const h1 = hash2(Math.round(px * 7) + sd * 13 + ri, Math.round(pz * 7) - sd * 5), h2 = hash2(Math.round(pz * 11) + 3, Math.round(px * 11) + sd * 17);
          const put = (arr, off, sc, need = 0.6) => {
            const x = px - tz * sd * off, z = pz + tx * sd * off;
            if (clearingAt(x, z) > 0.5 || !freeAt(x, z, need) || inGap(x, z, 3.5)) return false;
            arr.push(x, surface(x, z, null) - 0.15, z, sc, h2 < 0.5 ? -1 : 1); return true;
          };
          // the jungle starts where the mowed shoulder ends: uluhe and ginger at the line, tree ferns and loulu behind
          put(SP.fern, hw + SH - 0.2 + 1.4 * h1, 2.6 + 1.6 * h2, SH - 0.8);
          if (h2 > 0.45) put(SP.fern, hw + SH + 1.8 + 2.2 * h1, 3.4 + 2 * h1, SH);
          if (idx % 2 === 0 || h1 > 0.7) {
            const off = hw + SH + 2.5 + 5 * h2, t = h1;
            if (t < 0.42) put(SP.hapuu, off, 6 + 4 * h2, SH);
            else if (t < 0.5) put(SP.loulu, off + 2, 10 + 5 * h2, SH);
            else if (t < 0.6) put(SP.hapuu, off + 3, 6 + 3 * h2, SH);
          }
          if (idx % 3 === 1) {
            const t = hash2(idx * 3 + sd, ri * 7 + 1), off = hw + SH - 0.6 + 1.0 * h2;
            if (t < 0.28) put(SP.ginger, off, 1.4 + 0.8 * h1, SH - 1.2);
            else if (t < 0.36) put(SP.taro, off, 1.3 + 0.9 * h1, SH - 1.2);
            else if (t < 0.44) put(SP.rock, off - 0.6, 0.8 + 0.6 * h1, SH - 1.8);
          }
          // his roadside photos, as walls parallel to the lane: ginger and uluhe banks right where the mowing stops, ohia stands behind
          const wall = (arr, off, wd, every, sink, need, yaw) => {
            if (idx % every !== 0) return;
            const x = px - tz * sd * off, z = pz + tx * sd * off, ex = tx * wd * 0.42, ez = tz * wd * 0.42;
            if (clearingAt(x, z) > 0.4 || !freeAt(x, z, need) || !freeAt(x + ex, z + ez, need * 0.6) || !freeAt(x - ex, z - ez, need * 0.6) || inGap(x, z, 6) || inGap(x + ex, z + ez, 4) || inGap(x - ex, z - ez, 4)) return;
            const v = hash2(Math.round(px * 3) + sd * 31 + ri, Math.round(pz * 3) + 77);
            // sawtooth: each panel turns a little toward one direction of travel so it never sits edge-on
            arr.push(x, terrainY(x, z) - sink, z, Math.atan2(-tz, tx) + sd * yaw * ((idx / every) % 2 ? 1 : -1), wd * (0.92 + 0.16 * h1), v, h2 < 0.5 ? -1 : 1);
          };
          wall(WALL.near, hw + SH + 0.5 + 0.8 * h1, 6.5, Math.max(1, Math.round(4.2 / fstep)), 0.3, SH - 0.2, 0.3);
          wall(WALL.far, hw + SH + 5.5 + 2.5 * h2, 13, Math.max(1, Math.round(8.5 / fstep)), 0.9, SH + 3, 0.42);
          // abandoned cars on the shoulder, half swallowed by ginger and uluhe, sitting on flat tires
          const h3 = hash2(idx * 17 + sd * 5 + 3, ri * 31 + 3);
          // basalt boulders on the shoulder, the kind people roll out to keep cars off their land
          const h4 = hash2(idx * 23 + sd * 7 + 11, ri * 13 + 5);
          if (h4 < 0.09) {
            const n = 1 + Math.floor(h1 * 3);
            for (let q = 0; q < n; q++) {
              const off = hw + SH + 0.4 + 1.6 * hash2(idx + q, ri + 3 * q), along = (q - 1) * (1.2 + h2), x = px - tz * sd * off + tx * along, z = pz + tx * sd * off + tz * along;
              if (clearingAt(x, z) > 0.5 || !freeAt(x, z, SH - 2) || inGap(x, z, 4)) continue;
              const sc = 0.45 + 0.75 * hash2(q * 5 + idx, ri + 1);
              BOULDERS.push(x, terrainY(x, z) - sc * 0.25, z, sc, hash2(idx, q + sd) * 6.28);
              obst.push(x, z, sc * 0.8);
            }
          }
          if (h3 < (big ? 0.012 : 0.034)) {
            const off = hw + SH + 0.2 + 1.4 * h1, x = px - tz * sd * off, z = pz + tx * sd * off;
            if (clearingAt(x, z) < 0.5 && freeAt(x, z, SH - 2.2) && !inGap(x, z, 7)) {
              WRECK.push(x, terrainY(x, z) - 0.22, z, 0.92 + 0.16 * h2, h2 < 0.5 ? -1 : 1, Math.floor(hash2(ri + 7, idx) * 7));
              obst.push(x, z, 1.7);
              put(SP.fern, off - 1.5, 1.5 + 0.8 * h1, SH - 2.6); put(SP.ginger, off + 1.2, 1.7 + 0.6 * h2, SH - 2.4); put(SP.fern, off + 0.4, 1.3 + 0.6 * h2, SH - 2.6);
            }
          }
        }
      }
      acc = (acc - L) % fstep; if (acc < 0) acc += fstep;
    }
    // power poles down one side of every road, wires strung pole to pole
    const ps = ri % 2 ? 1 : -1, run = []; let pacc = 20 + 20 * hash2(ri, 3);
    for (let k = 0; k < r.pts.length - 1; k++) {
      const a = r.pts[k], b = r.pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
      for (; pacc < L; pacc += 42) {
        const px = a.x + tx * pacc, pz = a.z + tz * pacc;
        if ((px - cx) ** 2 + (pz - cz) ** 2 > (SR + 120) ** 2) { if (run.length > 4) POLES.push(run.splice(0)); else run.length = 0; continue; }
        let off = hw + SH + 0.4, x = px - tz * ps * off, z = pz + tx * ps * off;
        if (inGap(x, z, 3.2)) { off += 4; x = px - tz * ps * off; z = pz + tx * ps * off; }
        if (!freeAt(x, z, 1.5)) continue;
        run.push(x, terrainY(x, z), z, Math.atan2(tx, tz)); obst.push(x, z, 0.25);
      }
      pacc -= L;
    }
    if (run.length > 4) POLES.push(run);
  });
  // uluhe also fills the gaps between the thickets deeper in
  for (let i = Math.floor((cx - 140) / 7); i <= Math.floor((cx + 140) / 7); i++) for (let j = Math.floor((cz - 140) / 7); j <= Math.floor((cz + 140) / 7); j++) {
    const x = (i + 0.2 + 0.6 * hash2(i + 7, j + 501)) * 7, z = (j + 0.2 + 0.6 * hash2(i + 501, j + 7)) * 7, hh = hash2(i * 5 + 2, j * 3 + 9);
    if (hh < 0.35 || clearingAt(x, z) > 0.45 || !freeAt(x, z, 6)) continue;
    SP.fern.push(x, surface(x, z, null) - 0.2, z, 2.4 + 1.8 * hh, hh < 0.67 ? -1 : 1);
  }
  out.sprites = SP; out.walls = WALL; out.wrecks = WRECK; out.poles = POLES; out.boulders = BOULDERS;
  // potholes you can see: the same cells the truck drops into
  const HOLES = [], seen = new Set();
  roads.forEach(r => {
    const prob = holeProb(r), hw = r.w / 2;
    for (let k = 0; k < r.pts.length - 1; k++) {
      const a = r.pts[k], b = r.pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
      for (let d = 0; d < L; d += 2) for (let o = -hw; o <= hw + 0.01; o += 2) {
        const x = a.x + tx * d - tz * o, z = a.z + tz * d + tx * o;
        if (Math.abs(x - cx) > half - 6 || Math.abs(z - cz) > half - 6) continue;
        const i = Math.floor(x / 5), j = Math.floor(z / 5), key = i * 100003 + j;
        if (seen.has(key)) continue; seen.add(key);
        const c = potholeCell(i, j, prob); if (!c) continue;
        const q = roadAt(c.x, c.z); if (!q.seg || q.edge > -0.3) continue;
        let y = 0; for (const [ox, oz] of [[1.8, 0], [-1.8, 0], [0, 1.8], [0, -1.8]]) y += surface(c.x + ox, c.z + oz, null) / 4;
        HOLES.push(c.x, y + 0.1, c.z, c.R, c.d * (prob > 0.2 ? 1.25 : 1));
      }
    }
  });
  out.holes = HOLES;
  out.plants = P;
  // houses in the window
  out.houses = HOUSES.filter(hs => Math.abs(hs.x - cx) < half - 20 && Math.abs(hs.z - cz) < half - 20)
    .map(hs => {
      const o = hs.w / 2 + 3.6, px = hs.x - Math.cos(hs.face) * o, pz = hs.z + Math.sin(hs.face) * o;
      return { ...hs, y: terrainY(hs.x, hs.z), ry: groundY(hs.rx, hs.rz), px, pz, py: terrainY(px, pz) };
    });
  out.houses.forEach(hs => { obst.push(hs.x, hs.z, Math.max(hs.w, hs.d) * 0.55); if (hs.truck) obst.push(hs.px, hs.pz, 2.2); obst.push(hs.rx, hs.rz, 0.25); });
  LANDMARKS.forEach(l => { if (Math.abs(l.x - cx) < half && Math.abs(l.z - cz) < half) obst.push(l.x, l.z, l.kind === 'stand' ? 1.4 : 7); });
  // collision grid
  const og = new Map();
  for (let k = 0; k < obst.length; k += 3) {
    const key = gkey(Math.floor(obst[k] / 10), Math.floor(obst[k + 1] / 10)); let l = og.get(key); if (!l) og.set(key, l = []); l.push(k);
  }
  out.obst = obst; out.og = og;
  yield 1;
  return out;
}

// ---------- truck ----------
export const TRUCK = { wb: 3.1, track: 1.65, ride: 0, mass: 1 };
// full-gas pull: strong off the line, building to top speed over about ten seconds so the speed is something you feel coming
const ACCEL = 9, ACCEL_K = .3;
// Night Driver gearbox: gear tops in Night Driver speed units, 1 unit = 23.2 m/s (52 mph)
export const GEAR_TOP = [0, .62, .92, 1.18, 1.42, 1.68], SPEED_UNIT = 23.2;
const G = 9.8;
export class Truck {
  constructor(x, z, h) {
    this.x = x; this.z = z; this.h = h; this.v = 0; this.steer = 0;
    this.y = groundY(x, z); this.vy = 0; this.pitch = 0; this.roll = 0; this.pv = 0; this.rv = 0;
    this.air = 0; this.impact = 0; this.hit = 0; this.info = {}; this.wheelY = [0, 0, 0, 0]; this.lastG = this.y; this.spin = 0; this.jolt = 0; this.rattle = 0; this.lastW = [this.y, this.y, this.y, this.y];
  }
  wheel(lx, lz) {
    const c = Math.cos(this.h), s = Math.sin(this.h);
    return [this.x + lx * c + lz * s, this.z - lx * s + lz * c];
  }
  step(dt, inp, world) {
    const n = Math.ceil(dt / (1 / 90));
    for (let k = 0; k < n; k++) this._step(dt / n, inp, world);
  }
  _step(dt, inp, world) {
    const info = this.info; surface(this.x, this.z, info);
    const onRoad = info.onRoad, offRoadness = onRoad ? 0 : smoothstep(0, 3, info.edge);
    const grounded = this.air < 0.05;
    // steering
    // the wheels can only turn as far as the tires can hold (about 1.4 g, arcade grip), so high speed means wide, steady turns instead of snapping round;
    // small thumb moves do small things (a gentle curve near center), and the wheel turns a little slower at speed so the truck doesn't twitch
    const sp = Math.abs(this.v), maxSteer = Math.min(0.62, Math.atan(TRUCK.wb * 14 / Math.max(1, sp * sp)));
    const sIn = Math.sign(inp.steer) * Math.abs(inp.steer) ** 1.15;
    this.steer += (sIn * maxSteer - this.steer) * Math.min(1, dt * (7 - Math.min(3, sp / 14)));
    // engine, brakes, drag
    const vmax = info.type === 'P' || info.type === 'T' ? 40 : onRoad ? (info.paved ? 33 : 27) : 14;
    let a = 0;
    if (grounded) {
      if (inp.auto) {
        const vtop = info.type === 'P' || info.type === 'T' ? 70 : onRoad ? (info.paved ? 62 : 55) : 18;
        if (inp.gas > .03) a = this.v < -0.3 ? inp.gas * 12 : inp.gas * ACCEL * Math.max(0, 1 - this.v / vtop) ** ACCEL_K;
        else if (inp.rev > .03) a = this.v > 0.3 ? -inp.rev * 12 : -inp.rev * 5 * Math.max(0, 1 + this.v / 10);
        if (inp.brake > .03) a += -Math.sign(this.v) * inp.brake * (9 + Math.abs(this.v) * 0.3);
      } else if (inp.gear) {
        const top = Math.min(GEAR_TOP[inp.gear] * SPEED_UNIT * 1.04, vmax);
        if (inp.gas > .03) a = this.v < -0.3 ? inp.gas * 10 : inp.gas * (1.25 + .85 / inp.gear) * 4.2 * Math.max(0, 1 - this.v / top);
        else if (inp.rev > .03) a = this.v > 0.3 ? -inp.rev * 10 : -inp.rev * 4 * Math.max(0, 1 + this.v / 9);
        if (inp.brake > .03) a += -Math.sign(this.v) * inp.brake * (7 + Math.abs(this.v) * 0.25);
      } else {
        if (inp.throttle > 0) a = this.v < -0.3 ? 10 : 6.8 * inp.throttle * Math.max(0, 1 - this.v / vmax);
        else if (inp.throttle < 0) a = this.v > 0.3 ? -11 : -3.5 * Math.max(0, 1 + this.v / 8);
        if (inp.brake) a += this.v > 0 ? -12 : this.v < 0 ? 12 : 0;
      }
      const roll = (onRoad ? (info.paved ? 0.12 : 0.35) : 0.35 + 2.2 * offRoadness);
      const drag = Math.sign(this.v) * (roll + ((inp.auto ? 0.0014 : 0.0028) + 0.03 * offRoadness) * this.v * this.v);
      a -= Math.abs(drag) > Math.abs(this.v) / dt ? this.v / dt : drag;
      a -= G * Math.sin(this.pitch) * 0.9; // hills
      this.h -= (this.v / TRUCK.wb) * Math.tan(this.steer) * dt;
    }
    this.v += a * dt;
    if (inp.brake > .03 && !(inp.gas > .03) && !(inp.rev > .03) && Math.abs(this.v) < 0.3) this.v = 0;
    const fx = Math.sin(this.h), fz = Math.cos(this.h);
    let nx = this.x + fx * this.v * dt, nz = this.z + fz * this.v * dt;
    // collisions with trunks, houses and stands
    if (world && world.og) {
      for (const [lx, lz] of [[0, 1.45], [0, -1.35]]) {
        const px = nx + Math.sin(this.h) * lz, pz = nz + Math.cos(this.h) * lz, r = 1.05;
        const gi = Math.floor(px / 10), gj = Math.floor(pz / 10);
        for (let a2 = -1; a2 <= 1; a2++) for (let b2 = -1; b2 <= 1; b2++) {
          const l = world.og.get(gkey(gi + a2, gj + b2)); if (!l) continue;
          for (const o of l) {
            const ox = world.obst[o], oz = world.obst[o + 1], orr = world.obst[o + 2] + r;
            const dx = px - ox, dz = pz - oz, d = Math.hypot(dx, dz);
            if (d < orr && d > 0.001) {
              nx += dx / d * (orr - d); nz += dz / d * (orr - d);
              // glancing off something on the shoulder just scrubs a little speed; only a head-on hit stops you
              const headOn = -(dx / d * Math.sin(this.h) + dz / d * Math.cos(this.h)) * Math.sign(this.v || 1);
              if (headOn > 0.6) { if (Math.abs(this.v) > 2) this.hit = Math.max(this.hit, Math.abs(this.v)); this.v *= -0.25; }
              else this.v *= 0.97;
            }
          }
        }
      }
    }
    nx = clamp(nx, BOUNDS.x0, BOUNDS.x1); nz = clamp(nz, BOUNDS.z0, BOUNDS.z1);
    this.x = nx; this.z = nz;
    this.spin += this.v * dt / 0.42;
    // suspension: sample the ground under each wheel
    const hw = TRUCK.track / 2, fl = this.wheel(hw, 1.55), fr = this.wheel(-hw, 1.55), rl = this.wheel(hw, -1.55), rr = this.wheel(-hw, -1.55);
    const gFL = groundY(fl[0], fl[1]), gFR = groundY(fr[0], fr[1]), gRL = groundY(rl[0], rl[1]), gRR = groundY(rr[0], rr[1]);
    const gAvg = (gFL + gFR + gRL + gRR) / 4, gv = (gAvg - this.lastG) / dt; this.lastG = gAvg;
    const lw = this.lastW, wr = Math.max(Math.abs(gFL - lw[0]), Math.abs(gFR - lw[1]), Math.abs(gRL - lw[2]), Math.abs(gRR - lw[3])) / dt;
    lw[0] = gFL; lw[1] = gFR; lw[2] = gRL; lw[3] = gRR;
    if (this.air === 0 && wr < 40) this.rattle = Math.max(this.rattle, wr);
    const tPitch = Math.atan2((gFL + gFR) - (gRL + gRR), 2 * 3.1), tRoll = Math.atan2((gFL + gRL) - (gFR + gRR), 2 * TRUCK.track);
    if (this.y > gAvg + 0.06) {
      this.vy -= G * dt; this.air += dt;
    } else {
      if (this.air > 0.12) this.impact = Math.max(this.impact, gv - this.vy);
      this.air = 0;
      const acc = 95 * (gAvg - this.y) - 13 * (this.vy - gv);
      this.vy += acc * dt;
      this.jolt = Math.max(this.jolt, Math.abs(acc));
    }
    this.y += this.vy * dt;
    if (this.y < gAvg - 0.22) { this.impact = Math.max(this.impact, gv - this.vy); this.y = gAvg - 0.22; this.vy = Math.max(this.vy, gv); }
    const kP = this.air > 0 ? 4 : 75, cP = this.air > 0 ? 1 : 11;
    this.pv += (kP * (tPitch - this.pitch) - cP * this.pv) * dt; this.pitch += this.pv * dt;
    this.rv += (kP * (tRoll - this.roll) - cP * this.rv) * dt; this.roll += this.rv * dt;
    // each wheel follows its own patch of ground (drops into potholes)
    const plane = (lx, lz) => this.y + Math.sin(this.pitch) * lz + Math.sin(this.roll) * lx;
    this.wheelY[0] = clamp(gFL - plane(hw, 1.55), -0.3, 0.25); this.wheelY[1] = clamp(gFR - plane(-hw, 1.55), -0.3, 0.25);
    this.wheelY[2] = clamp(gRL - plane(hw, -1.55), -0.3, 0.25); this.wheelY[3] = clamp(gRR - plane(-hw, -1.55), -0.3, 0.25);
  }
}
