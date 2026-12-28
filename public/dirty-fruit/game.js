// Jungle Smuggler: top-down over real aerial photos of Eden Roc (USDA NAIP 2021, public domain, art/aerial).
// The roads, potholes, truck physics, trading, crew and jackers are the same game underneath; this file draws it
// straight down like a toy car on a photo rug, GTA 2 style, with the Night Driver dash and pedals at the bottom.
import * as W from './world.js';
import { initTrade } from './tradeui.js';
import { buildGraph, route, makeRunner, stepRunner } from './rivals.js';
import { say } from './data/dialog.js';
import { ROAD_NUMBERS, CARS } from './bosses.js';
import { initFilm } from './film.js';
import { trunkCount, makeNews } from './trade.js';

const $ = id => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const rand = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
const rnd = (a, b) => a + Math.random() * (b - a);
const TRIM = ['#d4232a', '#fbbf24', '#4ade80']; // lehua red, gold, fern green

const world = $('world'), wctx = world.getContext('2d');
const dash = $('dash'), ctx = dash.getContext('2d');
const LMK = Object.fromEntries(W.LANDMARKS.map(l => [l.id, l]));
const CREWK = Object.fromEntries(W.CREW.map(c => [c.id, c]));
const crewImg = {}; W.CREW.forEach(c => { const im = new Image(); im.src = 'art/crew/' + c.id + '.webp'; crewImg[c.id] = im; });
const IMG = {}; const img = src => IMG[src] || (IMG[src] = Object.assign(new Image(), { src }));
const ready = im => !!im && !!(im.naturalWidth || im.width) && im.complete !== false;

// ---------- state ----------
const S = { mode: 'title', time: 0, smooth: 0, kdu: 0, walletPulse: 0, shake: 0, kick: 0, flash: 0, cond: 100, rain: false, sound: true, cargo: null, deliveries: 0, jobStep: 0, stash: 0, trunk: {}, spotStock: null, tyres: [100, 100, 100, 100], tireRate: [1, 1, 1, 1], car: 100, paint: null, fights: 0 };
const P = { steer: 0, targetSteer: 0, wheel: 0, gear: 1, rpm: .18, gas: 0, gasTarget: 0, brake: 0, brakeTarget: 0, rev: 0, revTarget: 0 };
try { const sv = JSON.parse(localStorage.getItem('dirty-fruit') || '{}'); S.kdu = sv.kdu ?? 150; S.deliveries = sv.deliveries || 0; S.stash = sv.stash || 0; S.trunk = sv.trunk || {}; S.spotStock = sv.spotStock || null; S.tyres = sv.tyres || [100, 100, 100, 100]; S.tireRate = sv.tireRate || [0, 1, 2, 3].map(() => 0.65 + Math.random() * 0.8); S.car = sv.car ?? 100; S.paint = sv.paint || null; } catch (e) { S.kdu = 150; }
function save() { try { localStorage.setItem('dirty-fruit', JSON.stringify({ kdu: S.kdu, deliveries: S.deliveries, paint: S.paint, stash: S.stash, trunk: S.trunk, spotStock: S.spotStock, tyres: S.tyres.map(Math.round), tireRate: S.tireRate, car: Math.round(S.car) })); } catch (e) { } }
let floaters = [], cleanT = 0, arrivalBanner = { text: '', sub: '', color: '#4ade80', t: 0 };
let VW = 0, VH = 0, DPR = 1;

// ---------- the aerial photo map ----------
// art/aerial/core: 1 m a pixel over the Eden Roc ladder; art/aerial/over: 5 m a pixel over the whole map.
// Where the 2021 flight has no photo the bake fills in jungle from the same photos and draws the roads;
// the cloud over FlashTown is left as the plane saw it, with the roads showing through.
let AER = null;
fetch('art/aerial/tiles.json').then(r => r.json()).then(j => { AER = j; }).catch(() => { AER = {}; });
const TILE = new Map();
function tile(layer, c, r) {
  const k = layer + c + '_' + r; let t = TILE.get(k);
  if (!t) { t = new Image(); t.decoding = 'async'; t.src = `art/aerial/${layer}/${c}_${r}.webp`; TILE.set(k, t); }
  return t;
}
function drawLayer(layer, x0, z0, x1, z1) {
  const m = AER && AER[layer]; if (!m) return 0;
  const tw = m.tile * m.res, Z = CAM.zoom; let n = 0;
  const c0 = Math.max(0, Math.floor((x0 - m.x0) / tw)), c1 = Math.min(m.cols - 1, Math.floor((x1 - m.x0) / tw));
  const r0 = Math.max(0, Math.floor((z0 - m.z0) / tw)), r1 = Math.min(m.rows - 1, Math.floor((z1 - m.z0) / tw));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const t = tile(layer, c, r); if (!t.complete || !t.naturalWidth) continue;
    const [sx, sy] = toScreen(m.x0 + c * tw, m.z0 + r * tw);
    wctx.drawImage(t, sx, sy, t.naturalWidth * m.res * Z + 0.75, t.naturalHeight * m.res * Z + 0.75); n++;
  }
  return n;
}
function prefetch(x, z, R) {
  for (const layer of ['over', 'core']) {
    const m = AER && AER[layer]; if (!m) continue; const tw = m.tile * m.res;
    for (let r = Math.floor((z - R - m.z0) / tw); r <= Math.floor((z + R - m.z0) / tw); r++)
      for (let c = Math.floor((x - R - m.x0) / tw); c <= Math.floor((x + R - m.x0) / tw); c++)
        if (c >= 0 && r >= 0 && c < m.cols && r < m.rows) tile(layer, c, r);
  }
}

// Where the 2021 photo shows nothing (the no-data strip and the cloud over FlashTown) the game draws its own
// crisp roads on top, so you can always see the road you're on. art/aerial/blank.png says where, 5 m a pixel.
const BLANK = img('art/aerial/blank.png'), BL = { x0: -5700, z0: -5800, res: 5 };
const roadCv = document.createElement('canvas'), rctx = roadCv.getContext('2d');
const RBOX = W.roads.map(r => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of r.pts) { a = Math.min(a, p.x); b = Math.min(b, p.z); c = Math.max(c, p.x); d = Math.max(d, p.z); } return [a, b, c, d]; });
function texPat(base, spread, dots) {
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 96, 96);
  for (let i = 0; i < dots; i++) { const v = (rand() - .5) * spread; g.fillStyle = v > 0 ? `rgba(255,240,220,${v / 255})` : `rgba(0,0,0,${-v / 255})`; g.fillRect(rand() * 96, rand() * 96, 1 + rand() * 2.5, 1 + rand() * 2.5); }
  return c;
}
const PAT = { gravel: texPat('#7c6758', 90, 900), paved: texPat('#5d5f5b', 40, 500), verge: texPat('#6f8a4c', 70, 700) };
function drawBlankRoads(x0, z0, x1, z1) {
  if (!ready(BLANK)) return;
  const Z = CAM.zoom;
  if (roadCv.width !== world.width || roadCv.height !== world.height) { roadCv.width = world.width; roadCv.height = world.height; }
  rctx.setTransform(DPR, 0, 0, DPR, 0, 0); rctx.globalCompositeOperation = 'source-over'; rctx.clearRect(0, 0, VW, VH);
  rctx.lineCap = 'round'; rctx.lineJoin = 'round';
  const [ox, oy] = toScreen(0, 0), m = new DOMMatrix([1, 0, 0, 1, ox, oy]);
  const vis = W.roads.filter((r, i) => { const b = RBOX[i]; return b[2] > x0 - 10 && b[0] < x1 + 10 && b[3] > z0 - 10 && b[1] < z1 + 10; });
  const path = r => { rctx.beginPath(); r.pts.forEach((p, i) => { const [x, y] = toScreen(p.x, p.z); i ? rctx.lineTo(x, y) : rctx.moveTo(x, y); }); };
  for (const [key, extra] of [['verge', 5], ['surf', 0]]) for (const r of vis) {
    const pat = rctx.createPattern(PAT[key === 'verge' ? 'verge' : r.paved || r.type === 'P' || r.type === 'T' ? 'paved' : 'gravel'], 'repeat'); pat.setTransform(m);
    rctx.strokeStyle = pat; rctx.lineWidth = Math.max(2, (r.w * (r.type === 'K' ? 0.7 : 1) + extra) * Z); path(r); rctx.stroke();
  }
  // tire ruts down the gravel
  rctx.strokeStyle = 'rgba(40,28,20,.22)';
  for (const r of vis) if (!r.paved && r.type !== 'P' && r.type !== 'T') { rctx.lineWidth = Math.max(1, r.w * 0.55 * Z); path(r); rctx.stroke(); rctx.strokeStyle = 'rgba(124,103,88,1)'; rctx.lineWidth = Math.max(1, r.w * 0.3 * Z); rctx.stroke(); rctx.strokeStyle = 'rgba(40,28,20,.22)'; }
  // a light trace of the road over the photo, so you can follow it under the trees
  wctx.globalAlpha = 0.3; wctx.drawImage(roadCv, 0, 0, VW, VH); wctx.globalAlpha = 1;
  // and the whole road where the photo is blank
  rctx.globalCompositeOperation = 'destination-in';
  const iw = BLANK.naturalWidth, ih = BLANK.naturalHeight;
  const sx0 = clamp(Math.floor((x0 - BL.x0) / BL.res) - 1, 0, iw), sx1 = clamp(Math.ceil((x1 - BL.x0) / BL.res) + 1, 0, iw), sy0 = clamp(Math.floor((z0 - BL.z0) / BL.res) - 1, 0, ih), sy1 = clamp(Math.ceil((z1 - BL.z0) / BL.res) + 1, 0, ih);
  if (sx1 > sx0 && sy1 > sy0) { const [dx, dy] = toScreen(BL.x0 + sx0 * BL.res, BL.z0 + sy0 * BL.res); rctx.drawImage(BLANK, sx0, sy0, sx1 - sx0, sy1 - sy0, dx, dy, (sx1 - sx0) * BL.res * Z, (sy1 - sy0) * BL.res * Z); }
  else rctx.clearRect(0, 0, VW, VH);
  rctx.globalCompositeOperation = 'source-over';
  wctx.drawImage(roadCv, 0, 0, VW, VH);
}

// ---------- camera: north up, looking ahead of the truck, pulling back with speed ----------
const CAM = { x: W.START.x, z: W.START.z, zoom: 6.6, cy: 0, sx: 0, sy: 0 };
function toScreen(x, z) { return [(x - CAM.x) * CAM.zoom + VW / 2 + CAM.sx, (z - CAM.z) * CAM.zoom + CAM.cy + CAM.sy]; }
function updateCam(dt) {
  const L = layout(); CAM.cy = L.dashTop * 0.56;
  const sp = Math.abs(T.v), fx = Math.sin(T.h), fz = Math.cos(T.h), lead = clamp(T.v * 1.05, -12, 44);
  let tx = T.x + fx * lead, tz = T.z + fz * lead, tzm = clamp(6.6 - sp * 0.09, 3.6, 6.6) * (VW > 700 ? 1.3 : 1);
  if (S.cine) { const c = S.cine, u = clamp(c.t / c.dur, 0, 1), e = u * u * (3 - 2 * u); tx = lerp(T.x, c.x, Math.min(1, e * 2)); tz = lerp(T.z, c.z, Math.min(1, e * 2)); tzm = (c.kind === 'arrive' ? 13 : 11) * (0.85 + 0.15 * e); }
  const k = S.cine ? 6 : 3.2;
  CAM.x = damp(CAM.x, tx, k, dt); CAM.z = damp(CAM.z, tz, k, dt); CAM.zoom = damp(CAM.zoom, tzm, S.cine ? 4 : 1.4, dt);
  const sh = S.shake * 0.6 + S.kick * 6 + Math.min(1.5, (T.vis || 0) * 0.12);
  CAM.sx = (Math.random() - .5) * sh; CAM.sy = (Math.random() - .5) * sh;
}

// ---------- roadside: basalt boulders and abandoned cars, the same on every visit ----------
// They're also what the truck hits (W.Truck reads world.obst / world.og).
const OB = { boulders: [], wrecks: [], obst: [], og: new Map() };
const gkey = (i, j) => (i + 1000) * 4000 + (j + 1000);
function addObst(x, z, r) { const k = gkey(Math.floor(x / 10), Math.floor(z / 10)); let l = OB.og.get(k); if (!l) OB.og.set(k, l = []); l.push(OB.obst.length); OB.obst.push(x, z, r); }
{
  const nearLm = (x, z) => W.LANDMARKS.some(l => Math.abs(l.x - x) < 26 && Math.abs(l.z - z) < 26);
  W.roads.forEach((r, ri) => {
    if (r.type === 'K') return;
    const hw = r.w / 2, SH = W.shoulderW(r), big = r.type === 'P' || r.type === 'T'; let acc = 0, idx = 0;
    for (let k = 0; k < r.pts.length - 1; k++) {
      const a = r.pts[k], b = r.pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z); if (!L) continue;
      const tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
      for (let d = acc; d < L; d += 2.5, idx++) {
        const px = a.x + tx * d, pz = a.z + tz * d;
        for (const sd of [-1, 1]) {
          const h1 = W.hash2(idx * 23 + sd * 7 + 11, ri * 13 + 5), h2 = W.hash2(Math.round(pz * 11) + 3, Math.round(px * 11) + sd * 17);
          if (h1 < 0.026) {
            const n = 1 + Math.floor(h2 * 3);
            for (let q = 0; q < n; q++) {
              const off = hw + SH - 1.4 + 1.6 * W.hash2(idx + q, ri + 3 * q), along = (q - 1) * (1.3 + h2), x = px - tz * sd * off + tx * along, z = pz + tx * sd * off + tz * along;
              const rq = W.roadAt(x, z); if ((rq.seg && rq.edge < 0.8) || nearLm(x, z) || W.drivewayDist(x, z) < 4) continue;
              const sc = 0.55 + 0.75 * W.hash2(q * 5 + idx, ri + 1);
              OB.boulders.push({ x, z, sc, a: W.hash2(idx, q + sd) * 6.28, v: Math.floor(W.hash2(q, idx + ri) * 6) }); addObst(x, z, sc * 0.8);
            }
          }
          const h3 = W.hash2(idx * 17 + sd * 5 + 3, ri * 31 + 3);
          if (h3 < (big ? 0.0035 : 0.009)) {
            const off = hw + SH - 0.6 + 1.2 * h2, x = px - tz * sd * off, z = pz + tx * sd * off;
            const rq = W.roadAt(x, z); if ((rq.seg && rq.edge < 0.5) || nearLm(x, z) || W.drivewayDist(x, z) < 7) continue;
            OB.wrecks.push({ x, z, h: Math.atan2(tx, tz) + (h2 - 0.5) * 0.9 + (h1 < 0.5 ? 0 : Math.PI), tint: ['#7a4a2a', '#5b4a3c', '#6b6f66', '#8a3a24', '#3f4a3a'][Math.floor(h2 * 5)] });
            addObst(x, z, 1.7);
          }
        }
      }
      acc = (acc - L) % 2.5; if (acc < 0) acc += 2.5;
    }
  });
}
// rock pictures: lumpy dark basalt, lit from the top left
const ROCKS = Array.from({ length: 6 }, (_, v) => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), n = 9, pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * 6.283, r = 22 + 8 * Math.sin(i * 2.7 + v * 1.9) + 5 * Math.cos(i * 5.1 + v); pts.push([32 + Math.cos(a) * r, 32 + Math.sin(a) * r * 0.86]); }
  g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
  const gr = g.createRadialGradient(24, 22, 4, 32, 34, 34); gr.addColorStop(0, '#6d6b66'); gr.addColorStop(0.45, '#3b3a37'); gr.addColorStop(1, '#141413');
  g.fillStyle = gr; g.fill(); g.save(); g.clip();
  for (let i = 0; i < 140; i++) { g.fillStyle = i % 3 ? 'rgba(0,0,0,.28)' : 'rgba(170,165,150,.18)'; g.beginPath(); g.arc(rand() * 64, rand() * 64, 0.6 + rand() * 1.6, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(120,150,70,.25)'; for (let i = 0; i < 10; i++) { g.beginPath(); g.arc(10 + rand() * 44, 34 + rand() * 22, 2 + rand() * 4, 0, 7); g.fill(); }
  g.restore(); return c;
});

// ---------- vehicles: overhead pictures, nose up ----------
// art/top/<kind>.webp is a real overhead photo when Muse has made one; until then every kind uses pickup-render.webp.
const KIND_LEN = { pickup: 5.3, jeep: 4.3, van: 5.7, flatbed: 6.0, atv: 3.0, armored: 6.5 };
const KIND_WID = { pickup: 1, jeep: 0.95, van: 1.08, flatbed: 1.02, atv: 0.85, armored: 1.15 }; // width factor on the picture's own shape
const TOP = {}, tintCache = new Map();
for (const k in KIND_LEN) {
  TOP[k] = img('art/top/pickup-render.webp');
  const real = new Image(); real.onload = () => { TOP[k] = real; KIND_WID[k] = 1; tintCache.clear(); }; real.onerror = () => {}; real.src = 'art/top/' + k + '.webp';
}
function tinted(src, color, amt = 0.85) {
  const key = src.src + (color || '') + amt; let c = tintCache.get(key);
  if (c) return c; if (!ready(src)) return null;
  c = document.createElement('canvas'); c.width = src.naturalWidth; c.height = src.naturalHeight; const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  if (color) { g.globalCompositeOperation = 'multiply'; g.globalAlpha = amt; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(src, 0, 0); }
  // its shadow rides along with it
  const sh = document.createElement('canvas'); sh.width = c.width; sh.height = c.height; const sg = sh.getContext('2d');
  sg.drawImage(src, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#000'; sg.fillRect(0, 0, sh.width, sh.height);
  c.shadow = sh; tintCache.set(key, c); return c;
}
// a vehicle at world x,z with heading h (the truck's own convention: forward = sin h, cos h; nose up in the picture)
function drawVehicle(kind, color, x, z, h, o = {}) {
  const base = TOP[kind] || TOP.pickup, pic = tinted(base, color, o.amt ?? 0.85); if (!pic) return;
  const Z = CAM.zoom, Lm = (KIND_LEN[kind] || 5.3) * (o.scale || 1), Wm = Lm * pic.width / pic.height * (KIND_WID[kind] || 1);
  const [sx, sy] = toScreen(x, z), lift = o.lift || 0;
  if (sx < -80 || sy < -80 || sx > VW + 80 || sy > VH + 80) return;
  wctx.save(); wctx.translate(sx + (0.5 + lift * 2) * Z, sy + (0.75 + lift * 2) * Z); wctx.rotate(Math.PI - h);
  wctx.globalAlpha = 0.42 / (1 + lift); wctx.drawImage(pic.shadow, -Wm * Z / 2, -Lm * Z / 2, Wm * Z, Lm * Z); wctx.restore();
  wctx.save(); wctx.translate(sx, sy); wctx.rotate(Math.PI - h + (o.roll || 0)); const s = 1 + lift * 0.12; wctx.scale(s, s);
  if (o.alpha != null) wctx.globalAlpha = o.alpha;
  wctx.drawImage(pic, -Wm * Z / 2, -Lm * Z / 2, Wm * Z, Lm * Z);
  if (o.ring) { wctx.globalAlpha = 1; wctx.strokeStyle = o.ring; wctx.lineWidth = 3; wctx.beginPath(); wctx.ellipse(0, 0, Wm * Z * 0.75, Lm * Z * 0.62, 0, 0, 7); wctx.stroke(); }
  wctx.restore();
}
function nameTag(text, color, x, z, dy, face) {
  const [sx, sy] = toScreen(x, z); if (sx < -60 || sx > VW + 60 || sy < -30 || sy > VH) return;
  wctx.font = '900 11px system-ui'; const w = wctx.measureText(text).width + (face ? 30 : 14), y = sy - dy;
  wctx.fillStyle = 'rgba(10,14,9,.82)'; rr(sx - w / 2, y - 10, w, 20, 10, wctx); wctx.fill();
  wctx.lineWidth = 2; wctx.strokeStyle = color; wctx.stroke();
  if (face && ready(face)) { wctx.save(); wctx.beginPath(); wctx.arc(sx - w / 2 + 11, y, 8, 0, 7); wctx.fillStyle = color; wctx.fill(); wctx.clip(); const s = 22 / face.naturalHeight; wctx.drawImage(face, sx - w / 2 + 11 - face.naturalWidth * s / 2, y - 7, face.naturalWidth * s, face.naturalHeight * s); wctx.restore(); }
  wctx.fillStyle = '#fff'; wctx.textAlign = 'center'; wctx.textBaseline = 'middle'; wctx.fillText(text, sx + (face ? 9 : 0), y + 0.5); wctx.textBaseline = 'alphabetic';
}

function resize() {
  DPR = Math.min(2, devicePixelRatio || 1); VW = innerWidth; VH = innerHeight;
  dash.width = VW * DPR; dash.height = VH * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  world.width = VW * DPR; world.height = VH * DPR; wctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  placeMapBtn(layout());
}
// The big map: a thumb button sitting right on top of the GAS pad. Tap to open and tap again to close, or hold it open and let go.
function placeMapBtn(L) {
  const b = $('mapBtn'); if (!b) return;
  const h = 50; Object.assign(b.style, { left: L.gasX + 'px', width: L.gasW + 'px', top: (L.dashTop - h - 8) + 'px', height: h + 'px' });
  const w = $('mapWrap'); if (w && w.classList.contains('big')) w.style.bottom = (VH - L.dashTop + h + 16) + 'px';
}
addEventListener('resize', resize);

// ---- audio (Night Driver beep plus a truck engine) ----
let AC = null, eng = null, rainGain = null;
function audioStart() {
  if (AC || !S.sound) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    const o1 = AC.createOscillator(), o2 = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain();
    o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(AC.destination); o1.start(); o2.start();
    const nb = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ns = AC.createBufferSource(); ns.buffer = nb; ns.loop = true; const nf = AC.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2400; rainGain = AC.createGain(); rainGain.gain.value = 0;
    ns.connect(nf); nf.connect(rainGain); rainGain.connect(AC.destination); ns.start();
    eng = { o1, o2, f, g, nb };
  } catch (e) { AC = null; }
}
function beep(f, d = .08, type = 'sine', g = .05) {
  if (!AC || !S.sound) return;
  try { const o = AC.createOscillator(), gn = AC.createGain(); o.type = type; o.frequency.value = f; gn.gain.setValueAtTime(g, AC.currentTime); gn.gain.exponentialRampToValueAtTime(.001, AC.currentTime + d); o.connect(gn).connect(AC.destination); o.start(); o.stop(AC.currentTime + d); } catch (e) { }
}
function thunk(v) {
  if (!AC || !S.sound || !eng) return;
  const s = AC.createBufferSource(); s.buffer = eng.nb; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180 + v * 40; const g = AC.createGain();
  g.gain.setValueAtTime(Math.min(0.5, 0.06 * v), AC.currentTime); g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.18);
  s.connect(f); f.connect(g); g.connect(AC.destination); s.start(); s.stop(AC.currentTime + 0.2);
}
function chime(up = true) { (up ? [660, 880, 1320] : [440, 330, 220]).forEach((f, i) => setTimeout(() => beep(f, .3, 'sine', .12), i * 120)); }
$('sound').onclick = e => { e.stopPropagation(); S.sound = !S.sound; $('sound').textContent = S.sound ? 'SOUND ON' : 'SOUND OFF'; if (AC) (S.sound ? AC.resume() : AC.suspend()); else audioStart(); };

// ---- crew line (Night Driver's Ruch slot, filled by Ipo) ----
function ipo(text) { $('ipoText').textContent = 'Ipo: ' + text; }

// ---- HUD ----
function updateHud() {
  $('smooth').textContent = 'SMOOTH ' + S.smooth;
  updateTirePill();
  $('cargo').textContent = (!S.cargo ? 'BED EMPTY' : S.cargo.kind === 'jars' ? 'JARS ' + S.cargo.n : (S.cargo.fruit.toUpperCase() + ' ' + Math.round(S.cond) + '%'));
  $('wallet').textContent = 'ON YOU ' + Math.round(S.kdu) + ' KDU · STASH ' + Math.round(S.stash);
}
const TIRE_NAMES = ['front left', 'front right', 'back left', 'back right'];
const hearts = (h, n, per) => { let o = ''; for (let k = 0; k < n; k++) o += h > k * per ? '❤️' : '🤍'; return o; };
function updateTirePill() {
  const el = $('tirePill'); if (!el) return;
  const t = S.tyres.map(h => { const n = Math.ceil(h / 25); return n <= 1 ? (n ? '1💔' : '0💔') : String(n); });
  el.textContent = 'TIRES ' + t.join(' ') + ' · CAR ' + hearts(S.car, 5, 20);
}
function pushFloater(x, y, text, color, t = 1.25) { floaters.push({ x, y, text, color, t }); }
function addScore(n, x, y, label) { S.smooth += n; if (label) pushFloater(x ?? VW / 2, y ?? VH * .4, label, '#a5f3fc'); updateHud(); }
function showArrival(text, sub, color = '#4ade80', dur = 3, crew = null) { arrivalBanner = { text, sub, color, t: dur, crew }; }

// ---- jobs ----
// Loop: jars from FlashTown, fruit from a stand. Every other run goes to a crew safe house instead of out to town.
const STANDS = W.LANDMARKS.filter(l => l.kind === 'stand'), SAFES = W.LANDMARKS.filter(l => l.kind === 'safe');
let job = null;
function nextJob(announce = true) {
  const step = S.jobStep % 4, lap = Math.floor(S.jobStep / 4), crew = SAFES[lap % SAFES.length], who = crew && CREWK[crew.crew].name;
  if (step === 0) job = { kind: 'load', at: 'flashtown', cargo: 'jars', mode: 'JAR RUN', text: 'Load Fruity Puppy jars at FlashTown' };
  else if (step === 1) job = lap % 2 === 0
    ? { kind: 'drop', at: 'post', cargo: 'jars', mode: 'JAR RUN', text: 'Run the jars to the post office road out of Eden Roc' }
    : { kind: 'drop', at: crew.id, cargo: 'jars', mode: 'CREW DROP', text: `Take the jars to ${who}'s safe house`, crew: crew.crew };
  else if (step === 2) { const s = STANDS[(lap * 5 + 1) % STANDS.length]; job = { kind: 'load', at: s.id, cargo: 'fruit', mode: 'FRUIT RUN', text: `Pick up ${s.fruit} at the ${s.label.toLowerCase()}`, fruit: s }; }
  else job = lap % 2 === 0
    ? { kind: 'drop', at: crew.id, cargo: 'fruit', mode: 'CREW DROP', text: `Bring the ${S.cargo?.fruit || 'fruit'} to ${who}'s safe house`, crew: crew.crew }
    : { kind: 'drop', at: 'market', cargo: 'fruit', mode: 'FRUIT RUN', text: `Run the ${S.cargo?.fruit || 'fruit'} to the Saturday market road` };
  $('mode').textContent = job.mode;
  if (announce) showArrival(job.mode, job.text, job.mode === 'JAR RUN' ? '#fbbf24' : job.crew ? CREWK[job.crew].color : '#4ade80', 3, job.crew);
}

// ---- LOCKED DRIVING CONTROLS (Night Driver geometry) ----
const pointers = new Map(); let wheelPointer = null, gasPointer = null, brakePointer = null, revPointer = null;
const keys = {};
function layout() {
  const dashH = clamp(VH * .235, 148, 196), dashTop = VH - dashH;
  const rx = VW * .555, rw = VW - rx - 10;
  const pedalY = dashTop + 10, pedalH = VH - pedalY - 10, gap = 5;
  const revW = (rw - gap * 2) * .28, brakeW = (rw - gap * 2) * .28, gasW = (rw - gap * 2) * .44;
  return { dashTop, dashH, wheelX: VW * .215, wheelY: VH - dashH * .44, wheelR: clamp(Math.min(VW, VH) * .152, 58, 96),
    shiftX: rx, shiftW: rw, pedalY, pedalH, revX: rx, revW, brakeX: rx + revW + gap, brakeW, gasX: rx + revW + gap + brakeW + gap, gasW };
}
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); keys[k] = true;
  if (S.mode === 'fight') { if (F && F.end && F.end.t > 1.2) endFight(); else if (k === ' ' || k === 'j' || k === 'arrowup') fightPunch(); else if ((k === 'k' || k === 'shift' || k === 'arrowdown') && F) F.block = true; e.preventDefault(); return; }
  if (k === 'm') toggleMap(); if (k === 't') resetToRoad();
  if (['arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys[k] = false; if (F && (k === 'k' || k === 'shift' || k === 'arrowdown')) F.block = false; });
dash.addEventListener('pointerdown', e => {
  audioStart();
  if (S.mode === 'fight') { fightPointer(e, true); return; }
  if (S.mode !== 'drive') return;
  try { dash.setPointerCapture(e.pointerId); } catch (x) { }
  const x = e.clientX, y = e.clientY, L = layout(); pointers.set(e.pointerId, { x, y });
  if (x >= L.shiftX - 6 && y >= L.dashTop - 6) {
    if (x >= L.gasX - 3) { gasPointer = { id: e.pointerId }; P.gasTarget = clamp(.35 + .65 * ((y - L.pedalY) / L.pedalH), .35, 1); beep(180, .05, 'triangle', .03); return; }
    if (x >= L.brakeX - 3) { brakePointer = { id: e.pointerId }; P.brakeTarget = clamp(.45 + .55 * ((y - L.pedalY) / L.pedalH), .45, 1); return; }
    revPointer = { id: e.pointerId }; P.revTarget = clamp(.55 + .45 * ((y - L.pedalY) / L.pedalH), .55, 1); beep(135, .06, 'sawtooth', .03); return;
  }
  if (y > VH * .48 && x < VW * .60) wheelPointer = { id: e.pointerId, startX: x, startSteer: P.targetSteer };
});
dash.addEventListener('pointermove', e => {
  const p = pointers.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY;
  if (wheelPointer && e.pointerId === wheelPointer.id) P.targetSteer = clamp(wheelPointer.startSteer + (e.clientX - wheelPointer.startX) / 110, -1, 1);
  const L = layout();
  if (gasPointer && e.pointerId === gasPointer.id) P.gasTarget = clamp(.35 + .65 * ((e.clientY - L.pedalY) / L.pedalH), .35, 1);
  if (brakePointer && e.pointerId === brakePointer.id) P.brakeTarget = clamp(.45 + .55 * ((e.clientY - L.pedalY) / L.pedalH), .45, 1);
  if (revPointer && e.pointerId === revPointer.id) P.revTarget = clamp(.55 + .45 * ((e.clientY - L.pedalY) / L.pedalH), .55, 1);
});
function endPointer(e) {
  if (S.mode === 'fight') fightPointer(e, false);
  pointers.delete(e.pointerId);
  if (wheelPointer && e.pointerId === wheelPointer.id) { wheelPointer = null; P.targetSteer = 0; }
  if (gasPointer && e.pointerId === gasPointer.id) { gasPointer = null; P.gasTarget = 0; }
  if (brakePointer && e.pointerId === brakePointer.id) { brakePointer = null; P.brakeTarget = 0; }
  if (revPointer && e.pointerId === revPointer.id) { revPointer = null; P.revTarget = 0; }
}
dash.addEventListener('pointerup', endPointer); dash.addEventListener('pointercancel', endPointer);
function releaseAll() { wheelPointer = gasPointer = brakePointer = revPointer = null; P.targetSteer = P.gasTarget = P.brakeTarget = P.revTarget = 0; P.gas = P.brake = P.rev = 0; pointers.clear(); }

function updateControls(dt) {
  const kb = (keys.arrowright || keys.d ? 1 : 0) - (keys.arrowleft || keys.a ? 1 : 0);
  if (kb !== 0 && !wheelPointer) P.targetSteer = kb; else if (!wheelPointer) P.targetSteer = 0;
  P.steer = damp(P.steer, P.targetSteer, 11, dt); P.wheel = damp(P.wheel, P.steer * 1.95, 16, dt);
  P.gas = damp(P.gas, Math.max(P.gasTarget, keys.arrowup || keys.w ? 1 : 0), 16, dt);
  P.brake = damp(P.brake, Math.max(P.brakeTarget, keys.arrowdown || keys.s || keys[' '] ? 1 : 0), 11, dt);
  P.rev = damp(P.rev, Math.max(P.revTarget, keys.r ? 1 : 0), 14, dt);
  P.rpm = clamp(.18 + .72 * Math.min(1, Math.abs(T.v) / 40) + (P.gas + P.rev * .6) * .18 - P.brake * .06, 0, 1.08);
}

// ---- cockpit (Night Driver dashboard, FlashTown trim) ----
function rr(x, y, w, h, r, g = ctx) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
function glow(x, y, r, color, alpha) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalAlpha = alpha; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
function drawCockpit() {
  const L = layout();
  const g = ctx.createLinearGradient(0, L.dashTop, 0, VH);
  g.addColorStop(0, 'rgba(20,28,18,.96)'); g.addColorStop(.18, 'rgba(10,16,10,.98)'); g.addColorStop(1, '#040703');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, VH); ctx.lineTo(0, L.dashTop + 18); ctx.quadraticCurveTo(VW / 2, L.dashTop - 14, VW, L.dashTop + 18); ctx.lineTo(VW, VH); ctx.closePath(); ctx.fill();
  const trimG = ctx.createLinearGradient(0, 0, VW, 0); trimG.addColorStop(0, TRIM[0]); trimG.addColorStop(.5, TRIM[1]); trimG.addColorStop(1, TRIM[2]);
  ctx.strokeStyle = trimG; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(0, L.dashTop + 18); ctx.quadraticCurveTo(VW / 2, L.dashTop - 14, VW, L.dashTop + 18); ctx.stroke();
  // steering wheel
  ctx.save(); ctx.translate(L.wheelX, L.wheelY); ctx.rotate(P.wheel);
  ctx.shadowColor = 'rgba(0,0,0,.85)'; ctx.shadowBlur = 18; ctx.lineWidth = clamp(L.wheelR * .18, 13, 21);
  const wg = ctx.createLinearGradient(-L.wheelR, -L.wheelR, L.wheelR, L.wheelR); wg.addColorStop(0, '#5b5246'); wg.addColorStop(.35, '#1d1712'); wg.addColorStop(.65, '#0b0806'); wg.addColorStop(1, '#7a6a55');
  ctx.strokeStyle = wg; ctx.beginPath(); ctx.arc(0, 0, L.wheelR, 0, 7); ctx.stroke(); ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(232,226,207,.4)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, L.wheelR - clamp(L.wheelR * .09, 6, 10), 0, 7); ctx.stroke();
  ctx.strokeStyle = TRIM[1]; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 0, L.wheelR, -Math.PI / 2 - .22, -Math.PI / 2 + .22); ctx.stroke();
  const spokeG = ctx.createLinearGradient(-L.wheelR, 0, L.wheelR, 0); spokeG.addColorStop(0, '#3a332b'); spokeG.addColorStop(.5, '#e8e2cf'); spokeG.addColorStop(1, '#2a241d');
  ctx.strokeStyle = spokeG; ctx.lineWidth = clamp(L.wheelR * .12, 9, 15);
  [-2.55, -.59, Math.PI / 2].forEach(a => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * L.wheelR * .9, Math.sin(a) * L.wheelR * .9); ctx.stroke(); });
  const hubG = ctx.createRadialGradient(-4, -4, 2, 0, 0, L.wheelR * .32); hubG.addColorStop(0, '#3a332b'); hubG.addColorStop(1, '#070503');
  ctx.fillStyle = hubG; ctx.beginPath(); ctx.arc(0, 0, L.wheelR * .31, 0, 7); ctx.fill(); ctx.strokeStyle = TRIM[1]; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.fillStyle = '#fde68a'; ctx.font = '900 ' + (L.wheelR * .28) + 'px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('F', 0, 1);
  ctx.restore(); ctx.textBaseline = 'alphabetic';
  if (S.time < 7 || wheelPointer) {
    ctx.strokeStyle = wheelPointer ? 'rgba(74,222,128,.95)' : 'rgba(74,222,128,.55)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(L.wheelX, L.wheelY, L.wheelR + 13, -Math.PI / 2 - .75, -Math.PI / 2 + .75); ctx.stroke();
    ctx.fillStyle = '#bbf7d0'; ctx.font = '800 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText('THUMB ON TOP', L.wheelX, L.wheelY - L.wheelR - 22);
  }
  // gauges
  const cx = VW * .458, isRev = T.v < -0.5 || P.rev > .12;
  ctx.textAlign = 'center'; ctx.fillStyle = isRev ? '#fb923c' : (S.flash > 0 ? '#a3e635' : '#fbbf24');
  if (isRev) { ctx.font = '900 ' + clamp(VW * .06, 22, 30) + 'px system-ui'; ctx.fillText('R', cx, L.dashTop + 30); }
  ctx.fillStyle = '#fff'; ctx.font = '900 ' + clamp(VW * .082, 28, 42) + 'px system-ui'; ctx.fillText(Math.round(Math.abs(T.v) * 2.237), cx, L.dashTop + L.dashH * .54);
  ctx.fillStyle = '#86efac'; ctx.font = '800 10px system-ui'; ctx.fillText('MPH', cx, L.dashTop + L.dashH * .54 + 14);
  ctx.fillStyle = S.walletPulse > 0 ? '#fff7cc' : '#fde68a'; ctx.font = '900 12px system-ui'; ctx.fillText(Math.round(S.kdu) + ' KDU', cx, L.dashTop + L.dashH * .54 + 30);
  ctx.fillStyle = S.cargo && S.cond < 40 ? '#fca5a5' : '#a8a28f'; ctx.font = '800 10px system-ui'; ctx.fillText(S.cargo ? 'CARGO ' + Math.round(S.cond) + '%' : 'BED EMPTY', cx, L.dashTop + L.dashH * .54 + 44);
  const bw = clamp(VW * .20, 70, 108), bx = cx - bw / 2, by = L.dashTop + L.dashH * .88;
  ctx.fillStyle = 'rgba(255,255,255,.14)'; rr(bx, by, bw, 7, 4); ctx.fill();
  const rpmG = ctx.createLinearGradient(bx, 0, bx + bw, 0); rpmG.addColorStop(0, '#4ade80'); rpmG.addColorStop(.75, '#f59e0b'); rpmG.addColorStop(1, '#ef4444');
  ctx.fillStyle = rpmG; rr(bx, by, bw * clamp(P.rpm, 0, 1), 7, 4); ctx.fill();
  const pedal = (cxp, w, val, on1, on2, edge, label, fs, lines, fill) => {
    ctx.save(); ctx.translate(cxp, L.pedalY + L.pedalH / 2); ctx.scale(1, 1 - val * .035);
    const pg = ctx.createLinearGradient(0, -L.pedalH / 2, 0, L.pedalH / 2); pg.addColorStop(0, val > .1 ? on1 : '#26301f'); pg.addColorStop(1, val > .1 ? on2 : '#0b1009');
    ctx.fillStyle = pg; rr(-w / 2, -L.pedalH / 2, w, L.pedalH, 12); ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = val > .1 ? 3 : 2; ctx.stroke();
    if (fill) { ctx.fillStyle = 'rgba(74,222,128,' + (.22 + val * .68) + ')'; rr(-w / 2 + 4, L.pedalH / 2 - L.pedalH * val, w - 8, Math.max(0, L.pedalH * val - 4), 10); ctx.fill(); }
    ctx.strokeStyle = 'rgba(232,226,207,.4)'; ctx.lineWidth = 2.5;
    for (let i = 0; i < lines; i++) { ctx.beginPath(); ctx.moveTo(-w * .26, -L.pedalH * .3 + i * L.pedalH * .17); ctx.lineTo(w * .26, -L.pedalH * .3 + i * L.pedalH * .17); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.font = '900 ' + fs + 'px system-ui'; ctx.fillText(label, 0, L.pedalH * .39);
    ctx.restore();
  };
  if (P.rev > .08) glow(L.revX + L.revW / 2, L.pedalY + L.pedalH / 2, L.revW * .9, 'rgba(251,146,60,.85)', .38 * P.rev);
  pedal(L.revX + L.revW / 2, L.revW, P.rev, '#ea580c', '#9a3412', P.rev > .1 ? '#fed7aa' : 'rgba(251,146,60,.75)', 'REV', clamp(VW * .032, 11, 15), 3);
  pedal(L.brakeX + L.brakeW / 2, L.brakeW, P.brake, '#dc2626', '#7f1d1d', P.brake > .1 ? '#fecaca' : 'rgba(248,113,113,.65)', 'BRAKE', clamp(VW * .028, 10, 13), 3);
  if (P.gas > .08) glow(L.gasX + L.gasW / 2, L.pedalY + L.pedalH / 2, L.gasW * .85, 'rgba(74,222,128,.8)', .35 * P.gas);
  pedal(L.gasX + L.gasW / 2, L.gasW, P.gas, '#15803d', '#22c55e', P.gas > .1 ? '#bbf7d0' : 'rgba(74,222,128,.75)', 'GAS', clamp(VW * .048, 17, 26), 4, true);
  if (P.gas < .08 && S.time < 9) { ctx.fillStyle = '#bbf7d0'; ctx.font = '900 10px system-ui'; ctx.fillText('HOLD', L.gasX + L.gasW / 2, L.pedalY + L.pedalH * .14); }
}
// target compass above the dash
function drawCompass() {
  const t = arrowTarget(); if (!t) return;
  const L = layout(), d = Math.hypot(T.x - t.x, T.z - t.z), b = Math.atan2(t.x - T.x, t.z - T.z);
  const x = VW / 2, y = L.dashTop - 40, tt = TRADE.target(), label = tt ? (tt.name || 'DEAL') : LMK[job.at].label;
  ctx.save(); ctx.translate(x - 62, y); ctx.rotate(Math.PI - b);
  ctx.fillStyle = '#fbbf24'; ctx.strokeStyle = '#1a1206'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(10, 11); ctx.lineTo(0, 6); ctx.lineTo(-10, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.textAlign = 'left'; ctx.font = '900 15px system-ui'; ctx.fillStyle = '#fff'; ctx.shadowColor = '#000'; ctx.shadowBlur = 8;
  ctx.fillText((d > 300 ? (d / 1609).toFixed(1) + ' MI' : Math.round(d * 3.28) + ' FT'), x - 44, y - 2);
  ctx.font = '800 11px system-ui'; ctx.fillStyle = '#e8e2cf'; ctx.fillText(String(label).toUpperCase(), x - 44, y + 12); ctx.shadowBlur = 0;
}
function drawArrivalBanner() {
  if (arrivalBanner.t <= 0) return;
  const a = clamp(arrivalBanner.t, 0, 1), y = VH * .2; ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(8,14,8,.86)'; rr(18, y, VW - 36, 66, 16); ctx.fill(); ctx.strokeStyle = arrivalBanner.color; ctx.lineWidth = 2.5; ctx.stroke();
  const im = arrivalBanner.crew && crewImg[arrivalBanner.crew], pic = im && im.complete && im.naturalWidth, cx2 = pic ? VW / 2 + 30 : VW / 2;
  if (pic) { ctx.save(); rr(18, y, VW - 36, 66, 16); ctx.clip(); const h = 92, w = h * im.naturalWidth / im.naturalHeight; ctx.drawImage(im, 24, y - 4, w, h); ctx.restore(); }
  ctx.textAlign = 'center'; ctx.fillStyle = arrivalBanner.color; ctx.font = '900 ' + clamp(VW * .06, 20, 28) + 'px Impact, system-ui'; ctx.fillText(arrivalBanner.text, cx2, y + 30);
  ctx.fillStyle = '#fff'; ctx.font = '800 ' + (pic ? 12 : 13) + 'px system-ui'; ctx.fillText(arrivalBanner.sub, cx2, y + 52, VW - (pic ? 130 : 50)); ctx.globalAlpha = 1;
}
function drawArrive(d) {
  if (!job || d > 16) return;
  const x = VW / 2, y = VH * .38, p = clamp(arrive / 1.2, 0, 1), near = Math.abs(T.v) < 2.5;
  ctx.fillStyle = 'rgba(8,14,8,.8)'; rr(x - 90, y - 22, 180, 44, 22); ctx.fill();
  ctx.fillStyle = TRIM[1]; rr(x - 90, y - 22, 180 * p, 44, 22); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '900 16px system-ui'; ctx.fillText(near ? (job.kind === 'load' ? 'LOADING…' : 'UNLOADING…') : 'STOP HERE', x, y + 6);
}
function drawOverlay(d) {
  ctx.clearRect(0, 0, VW, VH);
  if (S.mode === 'fight') { drawFight(); return; }
  ctx.save(); if (S.shake > 0) ctx.translate(rnd(-S.shake, S.shake), rnd(-S.shake, S.shake));
  if (S.mode === 'drive') { if (!S.cine) { drawCompass(); drawArrive(d); drawArrivalBanner(); } drawCockpit(); }
  floaters.forEach(f => { ctx.globalAlpha = clamp(f.t, 0, 1); ctx.fillStyle = f.color; ctx.font = '900 19px system-ui'; ctx.textAlign = 'center'; ctx.shadowColor = '#000'; ctx.shadowBlur = 8; ctx.fillText(f.text, f.x, f.y); });
  ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.restore();
  drawCine();
}

// ---- rain: streaks across the photo and a wet grey cast ----
const DROPS = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), l: rnd(10, 22), v: rnd(.6, 1.1) }));
$('rain').onclick = e => { e.stopPropagation(); S.rain = !S.rain; $('rain').textContent = S.rain ? 'RAIN ON' : 'RAIN OFF'; };

// ---- map (minimap and full map) ----
const MS = 0.17, B = W.BOUNDS, mapCv = document.createElement('canvas');
mapCv.width = Math.round((B.x1 - B.x0) * MS); mapCv.height = Math.round((B.z1 - B.z0) * MS);
{
  const g = mapCv.getContext('2d'); g.fillStyle = '#1f3523'; g.fillRect(0, 0, mapCv.width, mapCv.height);
  for (let i = 0; i < 2500; i++) { g.fillStyle = i % 2 ? 'rgba(60,90,50,.25)' : 'rgba(20,35,20,.3)'; g.beginPath(); g.arc(rand() * mapCv.width, rand() * mapCv.height, 2 + rand() * 8, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(160,190,130,.35)'; W.HOUSES.forEach(h => g.fillRect((h.x - B.x0) * MS - 1.5, (h.z - B.z0) * MS - 1.5, 3, 3));
  g.lineCap = 'round'; g.lineJoin = 'round'; const order = ['K', 'L', 'U', 'R', 'T', 'P'];
  [...W.roads].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type)).forEach(r => {
    g.strokeStyle = r.type === 'P' ? '#f0c84a' : r.type === 'T' ? '#e8dba8' : r.paved ? '#cfcac0' : '#c08a66';
    g.lineWidth = r.type === 'P' ? 3.4 : r.type === 'T' ? 2.6 : r.type === 'K' ? 1.2 : 1.8;
    g.beginPath(); r.pts.forEach((p, i) => { const x = (p.x - B.x0) * MS, y = (p.z - B.z0) * MS; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
  });
}
const mini = $('mini'), mg = mini.getContext('2d');
function landmarkIcon(g, l, x, y, active, size = 6) {
  g.beginPath(); g.arc(x, y, active ? size + 2 : size, 0, 7);
  g.fillStyle = l.kind === 'home' ? '#ff7a2f' : l.kind === 'post' ? '#4a86e8' : l.kind === 'market' ? '#3fbf5a' : (l.color || '#fff'); g.fill();
  g.lineWidth = active ? 3 : 1.5; g.strokeStyle = active ? '#ffd34d' : '#10170f'; g.stroke();
  if (l.crew) { g.fillStyle = '#10170f'; g.font = `900 ${Math.round(size * 1.25)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(CREWK[l.crew].name[0], x, y + 0.5); }
}
function drawMini() {
  const w = mini.width, R = w / 2, z = R / (320 * MS);
  mg.save(); mg.clearRect(0, 0, w, w); mg.beginPath(); mg.arc(R, R, R - 2, 0, 7); mg.clip();
  mg.translate(R, R); mg.scale(z, z); mg.drawImage(mapCv, -(T.x - B.x0) * MS, -(T.z - B.z0) * MS); mg.restore();
  const mm = (x0, z0) => [(x0 - T.x) * MS * z, (z0 - T.z) * MS * z];
  for (const sp of TRADE.SPOTS) {
    if (sp.kind !== 'neighbor') continue;
    const [x, y] = mm(sp.x, sp.z); if (Math.hypot(x, y) > R - 8) continue;
    mg.beginPath(); mg.arc(R + x, R + y, 4, 0, 7); mg.fillStyle = '#fbbf24'; mg.fill(); mg.lineWidth = 1.5; mg.strokeStyle = '#10170f'; mg.stroke();
  }
  for (const q of TRADE.sources()) {
    let [x, y] = mm(q.s.x, q.s.z); const d = Math.hypot(x, y); if (d > R - 12) { x *= (R - 12) / d; y *= (R - 12) / d; }
    mg.save(); mg.translate(R + x, R + y); mg.rotate(Math.PI / 4); mg.fillStyle = '#22c55e'; mg.fillRect(-6, -6, 12, 12); mg.lineWidth = 2; mg.strokeStyle = '#fff'; mg.strokeRect(-6, -6, 12, 12); mg.restore();
    mg.font = '900 15px system-ui'; mg.textAlign = 'center'; mg.lineWidth = 4; mg.strokeStyle = '#000'; mg.strokeText(q.price, R + x, R + y - 11); mg.fillStyle = '#bbf7d0'; mg.fillText(q.price, R + x, R + y - 11);
  }
  for (const c of TRAFFIC) {
    if (c.hidden) continue; const [x, y] = mm(c.x, c.z); if (Math.hypot(x, y) > R - 8) continue;
    mg.beginPath(); mg.arc(R + x, R + y, 6, 0, 7); mg.fillStyle = CREWK[c.who].color; mg.fill(); mg.lineWidth = c.chase ? 4 : 2; mg.strokeStyle = c.chase ? '#ef4444' : '#10170f'; mg.stroke();
  }
  for (const g of GHOSTS) {
    if (g.x === undefined) continue; let [x, y] = mm(g.x, g.z); const d = Math.hypot(x, y); if (d > R - 10) { x *= (R - 10) / d; y *= (R - 10) / d; }
    mg.font = '15px system-ui'; mg.textAlign = 'center'; mg.textBaseline = 'middle'; mg.beginPath(); mg.arc(R + x, R + y, 8, 0, 7); mg.fillStyle = g.color; mg.fill(); mg.fillText('👻', R + x, R + y + 1);
  }
  for (const r of TRADE.racers()) {
    let [x, y] = mm(r.x, r.z); const d = Math.hypot(x, y); if (d > R - 10) { x *= (R - 10) / d; y *= (R - 10) / d; }
    const cc = CREWK[r.who]; mg.beginPath(); mg.arc(R + x, R + y, 8, 0, 7); mg.fillStyle = cc.color; mg.fill(); mg.lineWidth = 2.5; mg.strokeStyle = '#ef4444'; mg.stroke();
    mg.fillStyle = '#10170f'; mg.font = '900 10px system-ui'; mg.textAlign = 'center'; mg.textBaseline = 'middle'; mg.fillText(cc.name[0], R + x, R + y + 0.5);
  }
  for (const l of W.LANDMARKS) {
    const active = job && job.at === l.id; let [x, y] = mm(l.x, l.z); const d = Math.hypot(x, y);
    if (d > R - 10) { if (!active) continue; x *= (R - 10) / d; y *= (R - 10) / d; }
    landmarkIcon(mg, l, R + x, R + y, active, 7);
  }
  mg.save(); mg.translate(R, R); mg.rotate(Math.PI - T.h);
  mg.fillStyle = '#fff'; mg.strokeStyle = '#000'; mg.lineWidth = 2; mg.beginPath(); mg.moveTo(0, -14); mg.lineTo(10, 11); mg.lineTo(0, 5); mg.lineTo(-10, 11); mg.closePath(); mg.fill(); mg.stroke(); mg.restore();
  mg.beginPath(); mg.arc(R, R, R - 2, 0, 7); mg.lineWidth = 4; mg.strokeStyle = 'rgba(251,191,36,.8)'; mg.stroke();
}
const big = $('bigmap'), bg = big.getContext('2d');
function setBigMap(open) {
  const w = $('mapWrap'); w.classList.toggle('big', open); w.style.bottom = open ? (VH - layout().dashTop + 66) + 'px' : ''; w.hidden = !open;
  $('mapBtn').classList.toggle('on', open); $('mapBtn').textContent = open ? 'CLOSE' : 'MAP'; if (open) drawBig();
}
function toggleMap() {
  const w = $('mapWrap');
  if (w.classList.contains('big')) { setBigMap(false); return; }
  w.hidden = !w.hidden; if (!w.hidden) drawBig();
}
mini.onclick = e => { e.stopPropagation(); toggleMap(); }; $('mapWrap').onclick = toggleMap;
{ let downT = 0, wasOpen = false; const mb = $('mapBtn');
  mb.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); wasOpen = $('mapWrap').classList.contains('big'); downT = e.timeStamp; if (!wasOpen) setBigMap(true); buzz(12, 1); });
  mb.addEventListener('pointerup', e => { e.preventDefault(); e.stopPropagation(); const held = e.timeStamp - downT > 380; if (wasOpen || held) setBigMap(false); });
  mb.addEventListener('click', e => e.stopPropagation()); }
function drawBig() {
  const W2 = big.clientWidth * DPR, H2 = big.clientHeight * DPR; big.width = W2; big.height = H2;
  const sc = Math.min(W2 / mapCv.width, H2 / mapCv.height) * 0.96, ox = (W2 - mapCv.width * sc) / 2, oy = (H2 - mapCv.height * sc) / 2;
  bg.clearRect(0, 0, W2, H2); bg.globalAlpha = 0.55; bg.drawImage(mapCv, ox, oy, mapCv.width * sc, mapCv.height * sc); bg.globalAlpha = 1;
  const Pm = (x, z) => [ox + (x - B.x0) * MS * sc, oy + (z - B.z0) * MS * sc], K = $('mapWrap').classList.contains('big') ? 1.35 : 1;
  // Eden Roc's ladder: every road drawn bold, the numbered roads labeled 1 to 26
  bg.lineCap = 'round'; bg.lineJoin = 'round';
  for (const r of W.roads) {
    if (r.type === 'K') continue;
    bg.strokeStyle = r.type === 'P' ? '#f0c84a' : r.type === 'T' ? '#e8dba8' : r.paved ? '#e4ded2' : '#d39a72';
    bg.lineWidth = (r.type === 'P' ? 4 : r.type === 'T' ? 3.2 : 2.4) * DPR;
    bg.beginPath(); r.pts.forEach((p, i) => { const [x, y] = Pm(p.x, p.z); i ? bg.lineTo(x, y) : bg.moveTo(x, y); }); bg.stroke();
  }
  bg.textAlign = 'center'; bg.textBaseline = 'middle'; bg.font = `900 ${9 * K * DPR}px system-ui`;
  for (const k in ROAD_NUMBERS) {
    const rs = W.roads.filter(r => r.name === ROAD_NUMBERS[k]); if (!rs.length) continue;
    // odd numbers at one end of the rung, even at the other, so the ladder's labels don't stack
    const r = rs.reduce((a, b) => (b.len || 0) > (a.len || 0) ? b : a), e0 = r.pts[0], e1 = r.pts[r.pts.length - 1], hiX = e0.x > e1.x ? e0 : e1, loX = e0.x > e1.x ? e1 : e0;
    const p = +k % 2 ? hiX : loX, [x, y] = Pm(p.x, p.z);
    bg.beginPath(); bg.arc(x, y, 7 * K * DPR, 0, 7); bg.fillStyle = '#14110d'; bg.fill(); bg.lineWidth = 1.5 * DPR; bg.strokeStyle = '#fbbf24'; bg.stroke(); bg.fillStyle = '#fde68a'; bg.fillText(k, x, y + 0.5 * DPR);
  }
  for (const c of TRAFFIC) { if (c.hidden) continue; const [x, y] = Pm(c.x, c.z); bg.beginPath(); bg.arc(x, y, 5 * DPR, 0, 7); bg.fillStyle = CREWK[c.who].color; bg.fill(); bg.lineWidth = (c.chase ? 3.5 : 1.5) * DPR; bg.strokeStyle = c.chase ? '#ef4444' : '#000'; bg.stroke(); }
  for (const g of GHOSTS) { if (g.x === undefined) continue; const [x, y] = Pm(g.x, g.z); bg.beginPath(); bg.arc(x, y, 7 * K * DPR, 0, 7); bg.fillStyle = g.color; bg.fill(); bg.lineWidth = 2 * DPR; bg.strokeStyle = '#000'; bg.stroke(); }
  bg.font = `800 ${13 * DPR}px system-ui`; bg.textBaseline = 'middle';
  for (const q of TRADE.sources()) { const [x, y] = Pm(q.s.x, q.s.z); bg.fillStyle = '#22c55e'; bg.fillRect(x - 7 * DPR, y - 7 * DPR, 14 * DPR, 14 * DPR); bg.fillStyle = '#bbf7d0'; bg.fillText(q.price + ' KDU', x + 10 * DPR, y); }
  for (const r of TRADE.racers()) { const [x, y] = Pm(r.x, r.z); bg.beginPath(); bg.arc(x, y, 8 * DPR, 0, 7); bg.fillStyle = CREWK[r.who].color; bg.fill(); bg.lineWidth = 3 * DPR; bg.strokeStyle = '#ef4444'; bg.stroke(); }
  for (const sp of TRADE.SPOTS) { if (sp.kind !== 'neighbor') continue; const [x, y] = Pm(sp.x, sp.z); bg.beginPath(); bg.arc(x, y, 4.5 * DPR, 0, 7); bg.fillStyle = '#fbbf24'; bg.fill(); bg.lineWidth = 1.5 * DPR; bg.strokeStyle = '#10170f'; bg.stroke(); }
  for (const l of W.LANDMARKS) {
    const [x, y] = Pm(l.x, l.z), active = job && job.at === l.id; landmarkIcon(bg, l, x, y, active, 6 * DPR);
    if (l.kind === 'safe') continue;
    const lab = l.id === 'flashtown' ? 'FlashTown' : l.label; bg.textAlign = 'left';
    bg.fillStyle = l.crew ? l.color : '#fff'; bg.strokeStyle = 'rgba(0,0,0,.7)'; bg.lineWidth = 3; bg.strokeText(lab, x + 10 * DPR, y); bg.fillText(lab, x + 10 * DPR, y);
  }
  const [px, py] = Pm(T.x, T.z), a = Math.PI - T.h, s = 9 * K * DPR;
  bg.save(); bg.translate(px, py); bg.rotate(a); bg.fillStyle = '#fff'; bg.strokeStyle = '#000'; bg.lineWidth = 2; bg.beginPath(); bg.moveTo(0, -s); bg.lineTo(s * .7, s * .8); bg.lineTo(0, s * .35); bg.lineTo(-s * .7, s * .8); bg.closePath(); bg.fill(); bg.stroke(); bg.restore();
  bg.fillStyle = 'rgba(255,255,255,.8)'; bg.font = `600 ${11 * DPR}px system-ui`; bg.textAlign = 'left'; bg.fillText('Eden Roc · roads © OpenStreetMap · tap to close', 12 * DPR, H2 - 12 * DPR);
}

// ---- jobs, cargo, back to road ----
function resetToRoad() {
  let best = null;
  W.roads.forEach(r => { for (let k = 0; k < r.pts.length - 1; k++) { const a = r.pts[k], b = r.pts[k + 1], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1; const t = clamp(((T.x - a.x) * dx + (T.z - a.z) * dz) / L2, 0, 1); const x = a.x + dx * t, z = a.z + dz * t, d = Math.hypot(x - T.x, z - T.z); if (!best || d < best.d) best = { d, x, z, h: Math.atan2(dx, dz) }; } });
  const h = Math.abs(((best.h - T.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < Math.PI / 2 ? best.h : best.h + Math.PI;
  Object.assign(T, new W.Truck(best.x, best.z, h)); ipo('Back on da road. Try wait, no go in da jungle with da jars.');
}
$('road').onclick = e => { e.stopPropagation(); resetToRoad(); };
// Each driveway is a gateway with its own id (W.GATES). Pulling up to one announces it and fires a 'gateway' event,
// so what's behind each gate can be wired up later.
let gateNow = null;
function checkGateway() {
  if (frame % 6) return;
  let best = null, bd = 6;
  for (const g of W.GATES) { if (Math.abs(g.x - T.x) > bd || Math.abs(g.z - T.z) > bd) continue; const d = Math.hypot(g.x - T.x, g.z - T.z); if (d < bd) { bd = d; best = g; } }
  if (best && best !== gateNow) {
    gateNow = best; S.gates = S.gates || {}; S.gates[best.id] = (S.gates[best.id] || 0) + 1;
    if (!TRADE.NB_BY_GATE[best.id]) ipo(`Gateway ${best.id} on ${best.road}. Dis gate stay locked fo now.`);
    window.dispatchEvent(new CustomEvent('gateway', { detail: { id: best.id, road: best.road, house: best.house } }));
  } else if (!best) gateNow = null;
}
let arrive = 0;
function handleArrival(dt) {
  const l = LMK[job.at], d = Math.hypot(T.x - l.stop.x, T.z - l.stop.z);
  arrive = d < 16 && Math.abs(T.v) < 2.5 ? arrive + dt : 0;
  if (arrive > 1.2) {
    arrive = 0;
    if (job.kind === 'drop' && !S.cargo) { S.jobStep = Math.floor(S.jobStep / 4) * 4 + (job.cargo === 'jars' ? 0 : 2); nextJob(); ipo('Ho, da bed stay empty. Go load up first.'); return d; }
    if (job.kind === 'load') {
      if (job.at === 'flashtown') { S.cargo = { kind: 'jars', n: 12, start: 12 }; ipo('12 jars Fruity Puppy loaded. Easy on da potholes, they glass.'); }
      else { S.cargo = { kind: 'fruit', fruit: job.fruit.fruit, color: job.fruit.color }; ipo(`Ono ${job.fruit.fruit} loaded. Keep um fresh, no bounce um.`); }
      S.cond = 100; chime(true);
    } else {
      const pay = S.cargo.kind === 'jars' ? S.cargo.n * 14 : Math.round(90 * S.cond / 100);
      const bonus = Math.round(S.cond * 2);
      S.kdu += pay; S.walletPulse = .45; S.deliveries++; addScore(bonus, VW / 2, VH * .44, 'CLEAN DELIVERY +' + bonus);
      pushFloater(VW / 2, VH * .36, `DELIVERED +${pay} KDU`, '#fde68a', 1.8);
      const who = job.crew && CREWK[job.crew].name;
      ipo(who ? (S.cargo.kind === 'jars' ? `${S.cargo.n} jars at ${who}'s safe house. Mahalo!` : `${S.cargo.fruit[0].toUpperCase() + S.cargo.fruit.slice(1)} at ${who}'s safe house, ${Math.round(S.cond)}% fresh.`)
        : S.cargo.kind === 'jars' ? `${S.cargo.n} jars handed off fo da post office. Mahalo!` : `Fruit handed off fo da market at ${Math.round(S.cond)}% fresh. Not bad, brah.`); chime(true);
      S.cargo = null; save();
    }
    S.jobStep++; nextJob(); updateHud();
  }
  return d;
}
// The road in your hands: the phone buzzes on every pothole, gravel rattle, bump and crash (Android vibrates;
// iPhone browsers ignore it), and the picture kicks by the same amount.
const canBuzz = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
let buzzUntil = 0, buzzLvl = 0, gravelT = 0;
function buzz(ms, lvl, pattern) {
  const t = performance.now();
  if (t < buzzUntil && lvl <= buzzLvl) return;
  buzzUntil = t + ms; buzzLvl = lvl;
  if (canBuzz) try { navigator.vibrate(pattern || Math.round(ms)); } catch (e) {}
}
function feelRoad(dt) {
  const sp = Math.abs(T.v), hit = T.hit || 0, imp = T.impact || 0, jolt = T.jolt || 0, rat = T.rattle || 0;
  if (performance.now() > buzzUntil) buzzLvl = 0;
  if (hit > 3) {                                   // crash: wreck, boulder or a crew ram
    const k = Math.min(1, (hit - 3) / 9);
    buzz(160 + k * 260, 4, [90 + k * 160, 40, 60 + k * 120, 30, 40]); S.kick = Math.max(S.kick, 0.35 + k * 0.45);
  } else if (imp > 2.2 || jolt > 70) {             // landing hard, or a deep pothole
    const k = Math.min(1, Math.max((imp - 2.2) / 4, (jolt - 70) / 90));
    buzz(70 + k * 110, 3); S.kick = Math.max(S.kick, 0.18 + k * 0.25);
  } else if (jolt > 38) {                          // pothole or a heave in the road
    const k = Math.min(1, (jolt - 38) / 32);
    buzz(28 + k * 40, 2); S.kick = Math.max(S.kick, 0.07 + k * 0.1);
  } else if (sp > 2.5) {                           // cinder gravel, dirt or jungle: a ticking that quickens with speed
    const inf = T.info || {}, paved = inf.onRoad && (inf.paved || inf.type === 'P' || inf.type === 'T');
    const rough = paved ? Math.max(0, rat - 2.5) : 0.8 + rat;
    if (rough > 0) {
      gravelT -= dt;
      if (gravelT <= 0) { gravelT = clamp(0.36 - sp * 0.009 - rough * 0.02, 0.08, 0.34); buzz(clamp(7 + rough * 3 + sp * 0.12, 8, 26), 1); S.kick = Math.max(S.kick, Math.min(0.05, rough * 0.012)); }
    }
  }
}
function damage(dt) {
  // Four tires, each wearing at its own rate: potholes and bad roads chew them up. 4 hearts a tire.
  const q = W.roadAt(T.x, T.z), sp = Math.abs(T.v);
  const road = !q.seg ? 0.03 : (q.seg.type === 'P' || q.seg.type === 'T' || q.seg.paved) ? 0.0025 : 0.011;
  const wear = Math.max(0, T.impact - 2.2) * 2.2 + Math.max(0, T.jolt - 40) * 0.04 + road * sp * dt;
  if (wear > 0) for (let k = 0; k < 4; k++) {
    const before = S.tyres[k]; S.tyres[k] = Math.max(0, S.tyres[k] - wear * S.tireRate[k]);
    if (before > 25 && S.tyres[k] <= 25) ipo(`Ho, ${TIRE_NAMES[k]} tire down to one heart. Get one from ShockBot on Road 16, Buff Bro on Road 5 or Jay on Road 22.`);
    if (before > 0 && S.tyres[k] <= 0) ipo(`Flat ${TIRE_NAMES[k]}! Limp um to ShockBot on 16, Buff Bro on 5 or Jay on 22.`);
  }
  // Car damage: hard hits knock hearts off the truck. 5 hearts.
  if (T.hit > 3) { const before = S.car; S.car = Math.max(0, S.car - (T.hit - 3) * 3.5); if (before > 20 && S.car <= 20) ipo('Da truck stay hurting bad. One heart left, get um fixed.'); }
  if (frame % 20 === 0) updateTirePill();
  const worst = Math.min(...S.tyres);
  if (worst <= 0 && T.v > 7) T.v *= Math.pow(0.5, dt);
  else if (worst <= 25 && T.v > 10 + worst * 0.4) T.v *= Math.pow(0.65, dt);
  if (!S.cargo) { T.jolt = 0; T.rattle = 0; T.impact = 0; T.hit = 0; return; }
  const fragile = S.cargo.kind === 'jars' ? 1.5 : 1;
  let dmg = Math.max(0, T.rattle - 4) * 0.9 * dt + Math.max(0, T.jolt - 32) * 0.02 + Math.max(0, T.impact - 2.5) * 6 + Math.max(0, T.hit - 3) * 1.5;
  if (T.impact > 2.5 || T.jolt > 45) { thunk(Math.max(T.impact * 3, T.jolt / 10)); S.shake = Math.min(8, S.shake + 3); cleanT = 0; }
  S.cond = Math.max(0, S.cond - dmg * fragile);
  if (S.cargo.kind === 'jars') {
    const keep = Math.ceil(S.cargo.start * S.cond / 100 - 0.0001);
    if (keep < S.cargo.n) {
      S.cargo.n = keep; pushFloater(VW / 2, VH * .32, keep ? 'CRACK! ' + keep + ' JARS LEFT' : 'ALL JARS BROKE', '#fca5a5', 1.6); chime(false);
      ipo(keep ? 'Auwe! One jar wen broke. Slow down on da cinder.' : 'All da jars broke. Back to FlashTown fo more.');
      if (!keep) { S.cargo = null; S.jobStep = 0; nextJob(); }
    }
  }
  T.jolt = 0; T.rattle = 0; T.impact = 0; T.hit = 0; updateHud();
}

// ---- main loop ----
let T = new W.Truck(W.START.x, W.START.z, W.START.h);
const TRADE = initTrade({ W, S, getT: () => T, ipo, save: () => { save(); updateHud(); }, beep, CREWK, crewImg, setPaint: c => { S.paint = c; save(); }, beforeShow: (s, go) => beforeShow(s, go), onEvent: (k, a) => onTradeEvent(k, a) });

// ---- the crew: every crew member's truck starts parked at their own place and heads out from there ----
const TRAFFIC = [], RACERS = {}; let G_ROADS = null;
const graph = () => G_ROADS || (G_ROADS = buildGraph(W));
const carOf = id => CARS[id] || { base: 'pickup', color: (CREWK[id] && CREWK[id].color) || '#cccccc' };
const HOME = id => LMK['safe-' + id] || (id === 'jessie' ? LMK.flashtown : null);
function roadPointNear(x, z, rMin, rMax) {
  for (let t = 0; t < 80; t++) {
    const r = W.roads[Math.floor(Math.random() * W.roads.length)]; if (r.type === 'K') continue;
    const p = r.pts[Math.floor(Math.random() * r.pts.length)], d = Math.hypot(p.x - x, p.z - z);
    if (d >= rMin && d <= rMax && p.x > W.BOUNDS.x0 + 30 && p.x < W.BOUNDS.x1 - 30 && p.z > W.BOUNDS.z0 + 30 && p.z < W.BOUNDS.z1 - 30) return p;
  }
  return null;
}
// where a crew member drives next: another crew member's place, a fruit stand, or somewhere down the road; then home again
function nextStop(car) {
  if (car.away) { car.away = false; return HOME(car.who).stop; }
  car.away = true; const u = Math.random();
  if (u < 0.45) { const o = SAFES[Math.floor(Math.random() * SAFES.length)]; if (o.crew !== car.who) return o.stop; }
  if (u < 0.65) return STANDS[Math.floor(Math.random() * STANDS.length)].stop;
  return roadPointNear(car.x, car.z, 300, 1400) || HOME(car.who).stop;
}
// their parking spot: in their yard beside where they stand, nose toward the road
function parkSpot(id) {
  const l = HOME(id), dx = l.stop.x - l.x, dz = l.stop.z - l.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, k = Math.min(0.55, 9 / d);
  return { x: l.x + dx * k + uz * 3.2, z: l.z + dz * k - ux * 3.2, h: Math.atan2(dx, dz) };
}
function driveTo(car, to, speed) { car.run = makeRunner(car.who, route(graph(), car.x, car.z, to.x, to.z), speed || car.speed); car.state = 'drive'; }
function initTraffic() {
  if (TRAFFIC.length) return;
  W.CREW.filter(c => c.id !== 'jessie' && HOME(c.id)).forEach((c, i) => {
    const l = HOME(c.id), k = carOf(c.id);
    // parked in their own yard, nose to the road, and each one leaves at their own time
    const p = parkSpot(c.id);
    TRAFFIC.push({ who: c.id, kind: k.base, color: k.color, x: p.x, z: p.z, h: p.h, state: 'park', wait: 4 + i * 2.2 + Math.random() * 10, speed: 11 + Math.random() * 6, bump: 0, away: false, run: null });
  });
}
function stepCar(car, run, dt) {
  const k = Math.min(run.k, run.path.length - 1), t = run.path[k], th = Math.atan2(t.x - run.x, t.z - run.z);
  if (Math.hypot(t.x - run.x, t.z - run.z) > 0.3) { let d = th - (car.h || 0); d = Math.atan2(Math.sin(d), Math.cos(d)); car.h = (car.h || 0) + d * Math.min(1, dt * 6); }
  // keep right, like a real road (facing south your right hand is west)
  const off = 2.0, x = run.x - Math.cos(car.h) * off, z = run.z + Math.sin(car.h) * off;
  return [x, z];
}
// Running into a crew truck: you both get out and fight for your stuff (lose and you lose it all, maybe the truck).
function bumpPlayer(car, x, z) {
  const dx = T.x - x, dz = T.z - z, d = Math.hypot(dx, dz);
  if (d > 6 || car.bump > 0 || S.mode !== 'drive') return;
  // a real touch, not a close pass: inside their truck's length and width, plus a little for yours
  const h = car.h || 0, along = Math.abs(dx * Math.sin(h) + dz * Math.cos(h)), lat = Math.abs(dx * Math.cos(h) - dz * Math.sin(h));
  const turn = Math.abs(Math.sin(T.h - h));
  if (lat > 1.9 + turn * 1.6 || along > 4.9 - turn * 1.2) return;
  car.bump = 8; car.wait = 2;
  const rel = Math.abs(T.v) + (car.run && car.state === 'drive' ? car.run.speed : 0);
  T.x += dx / (d || 1) * (3.3 - d); T.z += dz / (d || 1) * (3.3 - d); T.v *= 0.3; T.hit = Math.max(T.hit || 0, Math.min(14, 4 + rel * 0.35)); S.shake = 10;
  { const k = Math.min(1, (T.hit - 3) / 9); buzz(160 + k * 260, 4, [90 + k * 160, 40, 60 + k * 120, 30, 40]); S.kick = Math.max(S.kick, 0.35 + k * 0.45); }
  beep(90, .18, 'sawtooth', .07);
  startFight({ who: car.who, car });
}
function updateTraffic(dt) {
  if (!TRAFFIC.length) initTraffic();
  const rs = TRADE.racers(), racing = new Set(rs.map(r => r.who));
  for (const car of TRAFFIC) {
    car.bump = Math.max(0, car.bump - dt);
    // racing you to a deal in the group: their truck is the racer you see, so the parked one stays out of sight
    car.hidden = racing.has(car.who) && car.state === 'park';
    if (car.hidden) continue;
    if (car.chase) chaseRoute(car, dt);
    if (car.state === 'park' || car.state === 'wait') {
      car.wait -= dt;
      if (car.wait <= 0) driveTo(car, nextStop(car));
    } else if (car.run) {
      if (car.wait > 0) car.wait -= dt; else stepRunner(car.run, dt);
      const [x, z] = stepCar(car, car.run, dt); car.x = x; car.z = z;
      if (car.run.done && !car.chase) {
        car.state = car.away ? 'wait' : 'park'; car.wait = car.away ? 12 + Math.random() * 30 : 25 + Math.random() * 60;
        if (!car.away) { const p = parkSpot(car.who); car.x = p.x; car.z = p.z; car.h = p.h; }
      }
    }
    bumpPlayer(car, car.x, car.z);
  }
  // crew racing you to a group-post deal drive the road too, starting from their own place
  for (const r of rs) {
    let car = RACERS[r.who]; if (!car || car.r !== r) car = RACERS[r.who] = { who: r.who, r, kind: carOf(r.who).base, color: carOf(r.who).color, bump: 0, h: 0, state: 'drive' };
    car.bump = Math.max(0, car.bump - dt);
    const [x, z] = stepCar(car, r, dt); car.x = x; car.z = z; bumpPlayer(car, x, z);
  }
  for (const k in RACERS) if (!racing.has(k)) delete RACERS[k];
}

// ---- wild dogs: packs loose all over Eden Roc, trotting the shoulders and darting across in front of you ----
const DOG_KINDS = [
  { file: 'art/photo/dog-boxer.webp', len: 1.5, faces: 1 },   // faces right in the photo
  { file: 'art/photo/dog-hound.webp', len: 1.6, faces: -1 },  // faces left
];
for (const k of DOG_KINDS) k.img = img(k.file);
const DOG_COATS = [null, null, '#8a6a52', '#4a3c34', '#2c2624', '#d8c8b0', '#a07050'];
const PACKS = [], PACK_N = 6; let dogTalkT = -99;
function dogSpot(rMin, rMax, front) {
  // every 20 m along every road, the spots in range; up ahead of you first when asked
  const fx = Math.sin(T.h), fz = Math.cos(T.h), all = [], ahead = [];
  for (const r of W.roads) {
    if (r.type === 'K') continue;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const p = r.pts[i], q = r.pts[i + 1], L = Math.hypot(q.x - p.x, q.z - p.z); if (!L) continue;
      const ux = (q.x - p.x) / L, uz = (q.z - p.z) / L;
      for (let t = 0; t < L; t += 20) {
        const x = p.x + ux * t, z = p.z + uz * t, d = Math.hypot(x - T.x, z - T.z);
        if (d < rMin || d > rMax || x < W.BOUNDS.x0 || x > W.BOUNDS.x1 || z < W.BOUNDS.z0 || z > W.BOUNDS.z1) continue;
        const c = { x, z, ux, uz }; all.push(c); if (((x - T.x) * fx + (z - T.z) * fz) / d > 0.8) ahead.push(c);
      }
    }
  }
  const pool = front && ahead.length ? ahead : all;
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}
function makeDog() {
  const kind = DOG_KINDS[Math.random() < 0.5 ? 0 : 1], sc = 0.85 + Math.random() * 0.35;
  return { kind, coat: DOG_COATS[Math.floor(Math.random() * DOG_COATS.length)], sc, x: 0, z: 0, vx: 0, vz: 0, face: 1, ph: Math.random() * 6, dash: 0, delay: 0, near: 0 };
}
function homePack(pk, rMin, rMax) {
  const sp = dogSpot(rMin, rMax, Math.random() < 0.6); if (!sp) return false;
  const side = Math.random() < 0.5 ? 1 : -1, off = 5 + Math.random() * 4;
  pk.ux = sp.ux; pk.uz = sp.uz; pk.side = side;
  pk.hx = sp.x + sp.uz * off * side; pk.hz = sp.z - sp.ux * off * side; pk.road = sp; pk.cool = 2 + Math.random() * 6;
  for (const d of pk.dogs) { d.x = pk.hx + (Math.random() - .5) * 7; d.z = pk.hz + (Math.random() - .5) * 7; d.vx = d.vz = 0; d.dash = 0; }
  return true;
}
function initDogs() {
  for (let i = 0; i < PACK_N; i++) {
    const pk = { dogs: [] }, n = 2 + Math.floor(Math.random() * 4);
    for (let k = 0; k < n; k++) pk.dogs.push(makeDog());
    if (homePack(pk, 50, 300)) PACKS.push(pk);
  }
}
function bark() { if (!S.sound) return; beep(520, .05, 'square', .05); setTimeout(() => beep(430, .07, 'square', .05), 70); }
function updateDogs(dt) {
  if (!PACKS.length) initDogs();
  const fx = Math.sin(T.h), fz = Math.cos(T.h), sp = Math.abs(T.v);
  for (const pk of PACKS) {
    const pdx = pk.hx - T.x, pdz = pk.hz - T.z, pd = Math.hypot(pdx, pdz);
    if (pd > 380) { homePack(pk, 120, 320); continue; }
    // a pack up ahead of you decides to cross: they break for the far side of the road, one after another
    pk.cool -= dt;
    const ahead = (pdx * fx + pdz * fz) / (pd || 1);
    if (pk.cool <= 0 && sp > 6 && pd > 18 && pd < 70 && ahead > 0.75) {
      pk.cool = 9 + Math.random() * 10;
      if (Math.random() < 0.7) {
        pk.side = -pk.side; const off = 5 + Math.random() * 4;
        pk.hx = pk.road.x + pk.road.uz * off * pk.side; pk.hz = pk.road.z - pk.road.ux * off * pk.side;
        pk.dogs.forEach((d, i) => { d.dash = 2.6; d.delay = i * (0.15 + Math.random() * 0.35); });
        if (pd < 45) bark();
      }
    }
    for (const d of pk.dogs) {
      d.ph += dt;
      const tx = pk.hx - d.x, tz = pk.hz - d.z, tl = Math.hypot(tx, tz) || 1;
      let want = 0;
      if (d.delay > 0) d.delay -= dt;
      else if (d.dash > 0) { d.dash -= dt; want = 9 + d.sc * 2; }
      else if (tl > 3) want = 1.6 + Math.min(3, tl * 0.15);
      const wob = Math.sin(d.ph * 0.7 + d.sc * 9) * 0.9;
      let vx = tx / tl * want + (want < 2 ? Math.cos(d.ph * 0.5 + d.sc * 4) * wob : 0), vz = tz / tl * want + (want < 2 ? Math.sin(d.ph * 0.6) * wob : 0);
      // the truck: they scatter out of its way at the last second
      const rx = d.x - T.x, rz = d.z - T.z, rd = Math.hypot(rx, rz);
      if (rd < 10 && sp > 2) {
        const lat = rx * fz - rz * fx, s = lat >= 0 ? 1 : -1, fwd = rx * fx + rz * fz;
        if (fwd > -2) { vx = fz * s * 11; vz = -fx * s * 11; d.dash = Math.max(d.dash, 0.4); }
      }
      d.near = Math.max(0, d.near - dt);
      if (rd < 1.9 && sp > 3 && d.near <= 0 && S.mode === 'drive') {
        d.near = 2.5; T.v *= 0.82; buzz(45, 2); S.kick = Math.max(S.kick, 0.12); bark();
        const lat = rx * fz - rz * fx, s = lat >= 0 ? 1 : -1; d.x += fz * s * 1.6; d.z -= fx * s * 1.6;
        if (S.time - dogTalkT > 14) { dogTalkT = S.time; ipo(['Ho! Watch da dogs, brah!', 'Dem poi dogs own dis road.', 'Almost! Slow down fo da dogs.', 'Auwe, da dogs stay everywhere today.'][Math.floor(Math.random() * 4)]); }
      }
      const k = Math.min(1, dt * 6); d.vx += (vx - d.vx) * k; d.vz += (vz - d.vz) * k;
      d.x += d.vx * dt; d.z += d.vz * dt;
      if (Math.hypot(d.vx, d.vz) > 0.3) d.face = d.vx >= 0 ? 1 : -1;
    }
  }
}
// the dogs stand up off the photo like toys on a rug, real dog photos cut out
function drawDog(d) {
  const im = d.coat ? tinted(d.kind.img, d.coat, 0.75) : d.kind.img; if (!ready(im)) return;
  const [sx, sy] = toScreen(d.x, d.z); if (sx < -40 || sy < -40 || sx > VW + 40 || sy > VH + 40) return;
  const v = Math.hypot(d.vx, d.vz), run = Math.min(1, v / 9), Z = CAM.zoom, w = d.kind.len * d.sc * Z * 1.5, h = w * im.height / im.width;
  const bob = Math.abs(Math.sin(d.ph * (6 + run * 9))) * (1 + run * 3);
  wctx.fillStyle = 'rgba(0,0,0,.32)'; wctx.beginPath(); wctx.ellipse(sx, sy + 1, w * 0.42, w * 0.13, 0, 0, 7); wctx.fill();
  wctx.save(); wctx.translate(sx, sy - bob); wctx.scale(d.face * d.kind.faces, 1); wctx.rotate(Math.sin(d.ph * (6 + run * 9)) * run * 0.07);
  wctx.drawImage(im, -w / 2, -h, w, h); wctx.restore();
}

// ======== the reference games, Eden Roc style ========
// Smuggler's Run: when you're carrying, a crew truck comes after your load. If it catches you, it's a fight for it.
const loaded = () => S.kdu >= 40 || trunkCount(S.trunk || {}) > 0;
let chaseT = 45 + Math.random() * 30;
function chaseRoute(car, dt) {
  const c = car.chase; c.t += dt; c.rr -= dt;
  if (c.rr <= 0) { c.rr = 2; car.run = makeRunner(car.who, route(graph(), car.x, car.z, T.x, T.z), 26 + Math.random() * 3); car.state = 'drive'; car.wait = 0; }
  const d = Math.hypot(car.x - T.x, car.z - T.z);
  c.far = d > 300 ? (c.far || 0) + dt : 0;
  if (c.far > 3 || c.t > 60 || !loaded()) {
    car.chase = null; car.away = true; driveTo(car, nextStop(car));
    if (S.mode === 'drive' && loaded()) {
      S.kdu += 25; S.walletPulse = .45; pushFloater(VW / 2, VH * .36, 'LOST ' + CREWK[car.who].name.toUpperCase() + ' +25 KDU', '#fde68a', 1.8);
      ipo(`You wen lose ${CREWK[car.who].name}. Ho, nice driving.`); punch('lost-them', { title: 'LOST THEM', sub: '+25 KDU' });
    }
  }
}
function updateChase(dt) {
  if (S.mode !== 'drive' || !TRAFFIC.length || TRAFFIC.some(c => c.chase)) return;
  if (!loaded()) return;
  chaseT -= dt; if (chaseT > 0) return;
  chaseT = 70 + Math.random() * 60;
  let best = null, bd = 520;
  for (const c of TRAFFIC) { if (c.hidden || c.bump > 0) continue; const d = Math.hypot(c.x - T.x, c.z - T.z); if (d < bd && d > 60) { bd = d; best = c; } }
  if (!best) return;
  best.chase = { t: 0, rr: 0 }; best.wait = 0; const nm = CREWK[best.who].name;
  ipo(`${nm} stay chasing you fo your load! Lose um or stash um.`); beep(300, .12, 'square', .05); setTimeout(() => beep(240, .16, 'square', .05), 140);
  punch('chase', { x: best.x, z: best.z, title: nm.toUpperCase() + ' IS ON YOU', sub: 'LOSE THEM OR STASH AT FLASHTOWN', color: CREWK[best.who].color });
}

// Pac-Man: four jackers patrol Eden Roc. They take turns scattering and hunting, each with its own way of cutting you off.
const GHOST_DEFS = [
  { name: 'Red Jacker', color: '#ef4444', aim: 'you' }, { name: 'Pink Jacker', color: '#f472b6', aim: 'ahead' },
  { name: 'Blue Jacker', color: '#22d3ee', aim: 'side' }, { name: 'Orange Jacker', color: '#fb923c', aim: 'shy' },
];
const GHOSTS = []; let ghostClock = 0, ghostSeen = false;
const darken = (hex, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
function placeGhost(g, rMin, rMax) {
  const p = roadPointNear(T.x, T.z, rMin, rMax); if (!p) return false;
  g.run = makeRunner('ghost', [{ x: p.x, z: p.z }, { x: p.x + 1, z: p.z }], 14); g.rr = 0; g.x = p.x; g.z = p.z; return true;
}
function initGhosts() {
  for (const def of GHOST_DEFS) { const g = { ...def, who: 'ghost', h: 0, grace: 8, dark: darken(def.color, 0.42) }; if (placeGhost(g, 450, 900)) GHOSTS.push(g); }
}
function ghostTarget(g, hunting) {
  const fx = Math.sin(T.h), fz = Math.cos(T.h);
  if (!hunting) { if (!g.home || Math.hypot(g.home.x - g.run.x, g.home.z - g.run.z) < 30) g.home = roadPointNear(T.x, T.z, 250, 600) || { x: T.x, z: T.z }; return g.home; }
  if (g.aim === 'ahead') return { x: T.x + fx * 90, z: T.z + fz * 90 };
  if (g.aim === 'side') return { x: T.x + fz * 70 + fx * 40, z: T.z - fx * 70 + fz * 40 };
  if (g.aim === 'shy' && Math.hypot(g.run.x - T.x, g.run.z - T.z) < 120) return ghostTarget(g, false);
  return { x: T.x, z: T.z };
}
function updateGhosts(dt) {
  if (S.mode !== 'drive') return;
  if (!GHOSTS.length) initGhosts();
  ghostClock += dt; const cyc = ghostClock % 27, hunting = cyc > 7 && loaded();   // 7 s scatter, 20 s hunt, like the arcade
  for (const g of GHOSTS) {
    g.grace = Math.max(0, g.grace - dt);
    const dme = Math.hypot(g.run.x - T.x, g.run.z - T.z);
    if (dme > 1400) { placeGhost(g, 500, 900); continue; }
    g.rr -= dt;
    if (g.rr <= 0) { g.rr = 3; const t = ghostTarget(g, hunting && g.grace <= 0); g.run = makeRunner('ghost', route(graph(), g.run.x, g.run.z, t.x, t.z), hunting ? 19 : 14); }
    stepRunner(g.run, dt);
    const [x, z] = stepCar(g, g.run, dt); g.x = x; g.z = z;
    if (!ghostSeen && dme < 140 && S.time > 20) { ghostSeen = true; ipo('Jackers on da road! Da dark trucks. If you carrying, stay away.'); punch('ghosts', { x, z, title: 'JACKERS ON THE ROAD', sub: 'DON\'T GET CAUGHT CARRYING', color: g.color }); }
    if (dme < 3.8 && g.grace <= 0 && loaded() && S.mode === 'drive') { g.grace = 30; T.v *= 0.3; T.hit = Math.max(T.hit || 0, 6); startFight({ ghost: g }); }
  }
}

// Drug Wars: market news. Every couple of minutes one thing booms or crashes all over Eden Roc.
let newsT = 75 + Math.random() * 40;
function updateNews(dt) {
  newsT -= dt; if (newsT > 0) return; newsT = 120 + Math.random() * 70;
  const n = makeNews(S.time); if (!n) return;
  const boom = n.kind === 'boom';
  pushFloater(VW / 2, VH * .3, `${boom ? 'BOOM' : 'CRASH'}: ${n.name.toUpperCase()} ${boom ? '▲' : '▼'}`, boom ? '#86efac' : '#fca5a5', 3);
  ipo(boom ? `Word stay out: everybody like ${n.name}. Paying double all over Eden Roc fo couple minutes. Sell um now!` : `${n.name} stay everywhere, price wen crash. Buy um cheap, sell um when come back.`);
  beep(boom ? 880 : 220, .2, 'triangle', .06); punch('market-news', { title: (boom ? 'BOOM: ' : 'CRASH: ') + n.name.toUpperCase() });
}

// Crazy Taxi: a big green arrow by the truck always points at where you're going.
function arrowTarget() { const t = TRADE.target(); if (t) return t; const l = job && LMK[job.at]; return l ? l.stop : null; }
function drawArrow(now) {
  const t = arrowTarget(); if (!t || S.cine || S.mode !== 'drive') return;
  const dx = t.x - T.x, dz = t.z - T.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, lead = Math.min(d, 7.5);
  const [sx, sy] = toScreen(T.x + ux * lead, T.z + uz * lead), a = Math.atan2(uz, ux), s = clamp(CAM.zoom * 1.4, 9, 14) * (1 + 0.06 * Math.sin(now / 200));
  const close = d < 60, col = close && Math.floor(now / 160) % 2 ? '#fde68a' : '#4ade80';
  wctx.save(); wctx.translate(sx, sy); wctx.rotate(a);
  wctx.shadowColor = 'rgba(0,0,0,.6)'; wctx.shadowBlur = 6; wctx.fillStyle = col; wctx.strokeStyle = '#0b2a14'; wctx.lineWidth = 2;
  wctx.beginPath(); wctx.moveTo(s * 1.6, 0); wctx.lineTo(0, -s); wctx.lineTo(0, -s * 0.42); wctx.lineTo(-s * 1.2, -s * 0.42); wctx.lineTo(-s * 1.2, s * 0.42); wctx.lineTo(0, s * 0.42); wctx.lineTo(0, s); wctx.closePath();
  wctx.fill(); wctx.shadowBlur = 0; wctx.stroke(); wctx.restore();
}

// ======== fights: get out and fight for your stuff ========
// PUNCH on the right, hold BLOCK on the left. They wind up before they swing: block it, or hit them while they're winding up.
let F = null;
function startFight(o) {
  if (S.mode !== 'drive' || F) return;
  const g = o.ghost, who = g ? null : o.who, c = who && CREWK[who];
  const tough = who ? 0.85 + W.hash2(who.length * 31, who.charCodeAt(0)) * 0.5 : 1.15;
  F = { who, ghost: g || null, car: o.car || null, name: g ? g.name : c.name, color: g ? g.color : c.color, me: 100, them: Math.round(80 * tough), max: Math.round(80 * tough),
    t: 0, st: 'intro', stT: 1.1, cool: 0, block: false, hitMe: 0, hitThem: 0, msg: 'FIGHT FOR YOUR STUFF', msgT: 1.4, speed: 0.75 + tough * 0.35, end: null };
  if (S.cine) { S.cine = null; }
  S.mode = 'fight'; releaseAll(); document.body.classList.add('fight'); S.fights++;
  if (who) { const l = say(who, 'ram') || say(who, 'rival') || 'Get out da truck. Dis stuff mine now.'; ipo(c.name + ': "' + l + '"'); } else ipo('Jackers! Get out an throw hands, or dey take everyting.');
  if (FILM.has('action/fight')) FILM.play('action/fight', 'FIGHT', F.name.toUpperCase());
}
function fightPunch() {
  if (!F || F.end || F.st === 'intro' || F.cool > 0) return;
  F.cool = 0.26; let dmg = 7 + Math.random() * 4;
  if (F.st === 'wind') { dmg *= 1.6; F.msg = 'COUNTER!'; F.msgT = 0.6; F.st = 'idle'; F.stT = 0.9 + Math.random() * 0.6; }
  else if (F.st === 'guard') { dmg = 1.5; F.msg = 'BLOCKED'; F.msgT = 0.4; }
  F.them = Math.max(0, F.them - dmg); F.hitThem = 0.18; beep(140 + Math.random() * 40, .07, 'square', .07); buzz(30, 2);
}
function fightPointer(e, down) {
  if (!F) return;
  if (F.end) { if (down && F.end.t > 1.2) endFight(); return; }
  if (e.clientX < VW * 0.5) F.block = down; else if (down) fightPunch();
}
function updateFight(dt) {
  if (!F) return;
  F.t += dt; F.cool = Math.max(0, F.cool - dt); F.hitMe = Math.max(0, F.hitMe - dt); F.hitThem = Math.max(0, F.hitThem - dt); F.msgT = Math.max(0, F.msgT - dt);
  if (F.end) { F.end.t += dt; if (F.end.t > 6) endFight(); return; }
  F.stT -= dt * F.speed;
  if (F.stT <= 0) {
    if (F.st === 'intro' || F.st === 'idle') { if (Math.random() < 0.72) { F.st = 'wind'; F.stT = 0.62; } else { F.st = 'guard'; F.stT = 0.7; } }
    else if (F.st === 'guard') { F.st = 'idle'; F.stT = 0.5 + Math.random() * 0.8; }
    else if (F.st === 'wind') {
      // the swing lands
      if (F.block) { F.me = Math.max(0, F.me - 3); F.msg = 'BLOCKED'; F.msgT = 0.5; beep(300, .05, 'triangle', .05); }
      else { F.me = Math.max(0, F.me - (13 + Math.random() * 7)); F.hitMe = 0.25; F.msg = 'OOF'; F.msgT = 0.45; buzz(90, 3, [60, 30, 60]); beep(80, .12, 'sawtooth', .08); }
      F.st = 'idle'; F.stT = 0.7 + Math.random() * 0.9;
    }
  }
  if (F.them <= 0) fightOver(true); else if (F.me <= 0) fightOver(false);
}
function fightOver(won) {
  const nm = F.name;
  if (won) {
    const pay = Math.round(20 + Math.random() * 35); S.kdu += pay; S.walletPulse = .5;
    F.end = { won, t: 0, title: 'YOU WON', sub: `${nm.toUpperCase()} LEFT ${pay} KDU IN THE DIRT` };
    ipo(F.ghost ? `Ho! You ran off da ${nm}. +${pay} KDU.` : `${nm} stay lying in da road. You grabbed ${pay} KDU an got back in.`); chime(true);
  } else {
    // lose and you lose it all: the Kudoken on you, the trunk and the load. Maybe the truck too. Your stash at FlashTown stays safe.
    const lostK = Math.round(S.kdu), items = trunkCount(S.trunk || {}); S.kdu = 0; S.trunk = {}; const hadCargo = !!S.cargo; S.cargo = null;
    const truck = Math.random() < 0.35;
    F.end = { won, t: 0, truck, title: truck ? 'THEY TOOK YOUR TRUCK' : 'YOU LOST IT ALL', sub: `-${lostK} KDU${items ? ' · TRUNK EMPTY' : ''}${hadCargo ? ' · LOAD GONE' : ''}` };
    ipo(truck ? `${nm} wen take everyting an da truck. Somebody wen drop you back at FlashTown. Your stash stay safe.` : `${nm} wen take all your stuff. Stash your Kudoken at FlashTown next time, brah.`);
    chime(false); buzz(420, 4, [200, 60, 200]);
  }
  save(); updateHud();
}
function endFight() {
  if (!F) return;
  const end = F.end || { won: false };
  if (F.car) { F.car.chase = null; F.car.bump = 10; if (F.car.state === 'drive' && F.car.run) F.car.wait = 1.5; }
  if (F.ghost) placeGhost(F.ghost, 600, 1000);
  if (!end.won && end.truck) {
    // dropped back at FlashTown; the truck comes back beat up
    T = new W.Truck(W.START.x, W.START.z, W.START.h); S.car = Math.min(S.car, 40); S.tyres = S.tyres.map(t => Math.min(t, 50)); S.jobStep = 0; nextJob(false);
    CAM.x = T.x; CAM.z = T.z;
  } else if (!end.won && job && job.kind === 'drop') { S.jobStep = Math.floor(S.jobStep / 4) * 4 + (job.cargo === 'jars' ? 0 : 2); nextJob(false); }
  F = null; S.mode = 'drive'; document.body.classList.remove('fight'); updateHud(); save();
  punch(end.won ? 'fight-win' : 'fight-lose', { title: end.won ? 'YOU WON THE FIGHT' : (end.truck ? 'BACK AT FLASHTOWN' : 'JACKED'), color: end.won ? '#86efac' : '#ef4444' });
}
function fighter(g, im, x, y, h, flip, hit, lunge) {
  if (!ready(im)) { g.fillStyle = '#222'; g.beginPath(); g.ellipse(x, y - h * 0.45, h * 0.2, h * 0.45, 0, 0, 7); g.fill(); return; }
  const w = h * (im.naturalWidth || im.width) / (im.naturalHeight || im.height);
  g.save(); g.translate(x + lunge * flip, y + (hit ? (Math.random() - .5) * 8 : 0)); g.scale(flip, 1); if (hit) g.rotate(-0.08);
  g.drawImage(im, -w / 2, -h, w, h); g.restore();
  if (hit) { g.save(); g.globalAlpha = 0.5; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y - h * 0.65, h * 0.18, 0, 7); g.fill(); g.restore(); }
}
const ghostPic = {};
function ghostFighter(color) {
  if (ghostPic[color]) return ghostPic[color];
  const src = crewImg.jessie; if (!ready(src)) return null;
  const c = document.createElement('canvas'); c.width = src.naturalWidth; c.height = src.naturalHeight; const g = c.getContext('2d');
  // a jacker: a dark shape the color of their truck, no face
  g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = darken(color, 0.3); g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-atop'; const gr = g.createLinearGradient(0, 0, 0, c.height); gr.addColorStop(0, color + '66'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  return (ghostPic[color] = c);
}
function drawFight() {
  const f = F; if (!f) return; const g = ctx;
  g.fillStyle = 'rgba(4,8,4,.8)'; g.fillRect(0, 0, VW, VH);
  const gr = g.createRadialGradient(VW / 2, VH * 0.45, 20, VW / 2, VH * 0.45, VW); gr.addColorStop(0, f.color + '55'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
  const top = Math.max(16, VH * 0.06);
  const bar = (x, w, v, max, col, label, right) => {
    g.fillStyle = 'rgba(255,255,255,.15)'; rr(x, top + 8, w, 14, 7); g.fill(); g.fillStyle = col; rr(right ? x + w * (1 - v / max) : x, top + 8, Math.max(0, w * v / max), 14, 7); g.fill();
    g.fillStyle = '#fff'; g.font = '900 13px system-ui'; g.textAlign = right ? 'right' : 'left'; g.fillText(label, right ? x + w : x, top);
  };
  bar(14, VW / 2 - 24, f.me, 100, '#4ade80', 'JESSIE', false); bar(VW / 2 + 10, VW / 2 - 24, f.them, f.max, f.color, f.name.toUpperCase(), true);
  const L = layout(), floor = L.dashTop - 30, h = Math.min(L.dashTop * 0.62, VW * 0.7);
  const themIm = f.ghost ? ghostFighter(f.color) : crewImg[f.who];
  const wind = f.st === 'wind', guard = f.st === 'guard';
  g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(VW / 2, floor + 4, VW * 0.44, 12, 0, 0, 7); g.fill();
  fighter(g, crewImg.jessie, VW * 0.28, floor, h, 1, f.hitMe > 0, f.cool > 0.12 ? 22 : 0);
  fighter(g, themIm, VW * 0.72, floor, h, -1, f.hitThem > 0, wind ? 8 * Math.sin(f.t * 30) : 0);
  if (wind) { g.fillStyle = '#ef4444'; g.font = '900 56px Impact, system-ui'; g.textAlign = 'center'; g.fillText('!', VW * 0.72, floor - h - 4); }
  if (guard) { g.strokeStyle = 'rgba(147,197,253,.85)'; g.lineWidth = 5; g.beginPath(); g.arc(VW * 0.72, floor - h * 0.6, h * 0.3, 0, 7); g.stroke(); }
  if (f.block) { g.strokeStyle = 'rgba(134,239,172,.9)'; g.lineWidth = 5; g.beginPath(); g.arc(VW * 0.28, floor - h * 0.6, h * 0.3, 0, 7); g.stroke(); }
  g.textAlign = 'center';
  if (f.end) {
    const e = f.end, y = L.dashTop * 0.3; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, y, VW, 112);
    g.font = `900 ${clamp(VW * 0.085, 26, 46)}px Impact, system-ui`; g.fillStyle = e.won ? '#86efac' : '#ef4444'; g.fillText(e.title, VW / 2, y + 50);
    g.font = '800 13px system-ui'; g.fillStyle = '#fff'; g.fillText(e.sub, VW / 2, y + 78, VW - 30);
    if (e.t > 1.2) { g.fillStyle = '#fde68a'; g.font = '900 13px system-ui'; g.fillText('TAP TO DRIVE ON', VW / 2, y + 100); }
  } else if (f.msgT > 0 || f.st === 'intro') {
    g.globalAlpha = f.st === 'intro' ? 1 : clamp(f.msgT * 3, 0, 1); g.fillStyle = '#fde68a'; g.font = `900 ${clamp(VW * 0.07, 22, 34)}px Impact, system-ui`; g.fillText(f.msg, VW / 2, top + 64); g.globalAlpha = 1;
  }
  if (f.end) return;
  // the two pads where the wheel and pedals were
  const ph = VH - L.dashTop - 16, py = L.dashTop + 8;
  const pad = (x, w, on, col, label, sub) => { g.fillStyle = on ? col : 'rgba(20,28,18,.92)'; rr(x, py, w, ph, 16); g.fill(); g.strokeStyle = col; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `900 ${clamp(VW * 0.06, 20, 30)}px system-ui`; g.fillText(label, x + w / 2, py + ph / 2 + 4); g.font = '800 10px system-ui'; g.fillStyle = '#e8e2cf'; g.fillText(sub, x + w / 2, py + ph / 2 + 24, w - 10); };
  pad(10, VW / 2 - 15, f.block, '#3b82f6', 'BLOCK', 'HOLD WHEN THEY WIND UP');
  pad(VW / 2 + 5, VW / 2 - 15, f.cool > 0.12, '#ef4444', 'PUNCH', 'TAP FAST, HIT THE WIND UP');
}

// ======== the movie: video punch-ins, and in-game camera punch-ins when there's no video yet ========
const FILM = initFilm({
  onStart() { S.filmPrev = S.mode === 'film' ? 'drive' : S.mode; S.mode = 'film'; if (AC) AC.suspend(); },
  onEnd() { S.mode = S.filmPrev || 'drive'; if (AC && S.sound) AC.resume(); last = performance.now(); },
});
const CINE = { chase: 1, jacked: 1, ghosts: 1, 'race-win': 1, 'big-deal': 1, 'lost-them': 1, arrive: 1 };
let lastShort = -99, lastCine = -99; const seenBase = new Set();
function punch(kind, o = {}) {
  const key = 'action/' + kind;
  if (FILM.has(key) && (o.force || S.time - lastShort > 40)) { lastShort = S.time; endCine(); FILM.play(key, o.title, o.sub); return; }
  if (CINE[kind]) startCine(kind, o);
  else if (o.title) pushFloater(VW / 2, VH * .3, o.title, o.color || '#fde68a', 2);
}
function startCine(kind, o) {
  if (S.cine && !o.force) return; if (!o.force && kind !== 'arrive' && S.time - lastCine < 7) return;
  lastCine = S.time;
  const shot = { chase: [1.9, 0.55], jacked: [2.1, 0.25], ghosts: [1.7, 0.6], 'race-win': [1.6, 0.5], 'big-deal': [1.6, 1], 'lost-them': [1.6, 0.5], arrive: [2.3, 1] }[kind];
  S.cine = { kind, t: 0, dur: shot[0], slow: shot[1], x: o.x ?? T.x, z: o.z ?? T.z, title: o.title || '', sub: o.sub || '', color: o.color || '#fde68a', then: o.then };
}
function endCine() { if (!S.cine) return; const f = S.cine.then; S.cine = null; if (f) f(); }
// letterbox bars and the title card
function drawCine() {
  const c = S.cine; if (!c) return;
  const L = layout(), u = c.t / c.dur, k = Math.min(1, u * 6, (1 - u) * 6), bh = VH * 0.1 * clamp(k, 0, 1);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, bh); ctx.fillRect(0, L.dashTop - bh, VW, bh);
  if (!c.title) return;
  ctx.globalAlpha = clamp(k * 1.4, 0, 1); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `900 ${clamp(VW * 0.075, 22, 40)}px Impact, system-ui`; ctx.lineWidth = 5; ctx.strokeStyle = '#000'; ctx.strokeText(c.title, VW / 2, L.dashTop - bh - 34); ctx.fillStyle = c.color; ctx.fillText(c.title, VW / 2, L.dashTop - bh - 34);
  if (c.sub) { ctx.font = '800 13px system-ui'; ctx.fillStyle = '#e8e2cf'; ctx.fillText(c.sub, VW / 2, L.dashTop - bh / 2); }
  ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
}
// a character's base: their video the first time you pull up each session, or the camera swooping down on their place
function beforeShow(spot, go) {
  if (!spot.who || seenBase.has(spot.who)) return go();
  seenBase.add(spot.who); const c = CREWK[spot.who], key = 'base/' + spot.who;
  if (FILM.has(key)) FILM.play(key, c.name.toUpperCase(), spot.op || c.tag || '', go);
  else { const h = HOME(spot.who) || spot; startCine('arrive', { x: h.x, z: h.z, title: c.name.toUpperCase(), sub: (spot.op || c.tag || '').toUpperCase(), color: c.color, then: go, force: true }); }
}
function onTradeEvent(k, a) {
  const nm = a && a.who && CREWK[a.who] ? CREWK[a.who].name.toUpperCase() : '';
  if (k === 'race-win') punch('race-win', { title: 'BEAT ' + nm + ' TO IT', sub: 'FIRST COME FIRST SERVE', color: '#86efac' });
  else if (k === 'race-lose') punch('race-lose', { title: nm + ' GOT THERE FIRST' });
  else if (k === 'big-deal') punch('big-deal', { title: 'BIG DEAL +' + a.kdu + ' KDU', sub: nm, color: '#fde68a' });
  else if (k === 'stash') punch('stash', { title: 'STASHED', sub: Math.round(a.kdu) + ' KDU SAFE AT FLASHTOWN' });
}

// ======== drawing the world ========
// potholes you can see: the same cells the truck drops into
function drawPotholes() {
  if (CAM.zoom < 3.5) return;
  const Z = CAM.zoom, x0 = CAM.x - VW / 2 / Z, x1 = CAM.x + VW / 2 / Z, z0 = CAM.z - CAM.cy / Z, z1 = CAM.z + (VH - CAM.cy) / Z;
  for (let i = Math.floor(x0 / 5); i <= Math.floor(x1 / 5); i++) for (let j = Math.floor(z0 / 5); j <= Math.floor(z1 / 5); j++) {
    const q = W.roadAt(i * 5 + 2.5, j * 5 + 2.5); if (!q.seg || q.edge > 1) continue;
    const p = W.potholeCell(i, j, W.holeProb(q.seg)); if (!p) continue;
    const q2 = W.roadAt(p.x, p.z); if (!q2.seg || q2.edge > -0.3) continue;
    const [sx, sy] = toScreen(p.x, p.z), r = p.R * Z;
    wctx.fillStyle = 'rgba(28,20,16,' + (0.35 + p.d) + ')'; wctx.beginPath(); wctx.ellipse(sx, sy, r, r * 0.82, i * 1.7 + j, 0, 7); wctx.fill();
    wctx.strokeStyle = 'rgba(190,160,130,.25)'; wctx.lineWidth = 1; wctx.stroke();
  }
}
function drawRoadside() {
  const Z = CAM.zoom, mx = VW / 2 / Z + 4, my = Math.max(CAM.cy, VH - CAM.cy) / Z + 4;
  for (const b of OB.boulders) {
    if (Math.abs(b.x - CAM.x) > mx || Math.abs(b.z - CAM.z) > my) continue;
    const [sx, sy] = toScreen(b.x, b.z), s = b.sc * 1.9 * Z;
    wctx.fillStyle = 'rgba(0,0,0,.35)'; wctx.beginPath(); wctx.ellipse(sx + s * 0.16, sy + s * 0.2, s * 0.5, s * 0.4, 0, 0, 7); wctx.fill();
    wctx.save(); wctx.translate(sx, sy); wctx.rotate(b.a); wctx.drawImage(ROCKS[b.v], -s / 2, -s / 2, s, s); wctx.restore();
  }
  for (const w of OB.wrecks) {
    if (Math.abs(w.x - CAM.x) > mx + 4 || Math.abs(w.z - CAM.z) > my + 4) continue;
    drawVehicle('pickup', w.tint, w.x, w.z, w.h, { amt: 0.92, alpha: 0.92 });
  }
}
function drawPlaces(now) {
  // where you're headed: a pulsing ring on the road
  const tgt = arrowTarget();
  if (tgt && S.mode === 'drive') { const [sx, sy] = toScreen(tgt.x, tgt.z), r = (9 + Math.sin(now / 250)) * CAM.zoom; wctx.strokeStyle = 'rgba(255,211,77,.9)'; wctx.lineWidth = 4; wctx.beginPath(); wctx.arc(sx, sy, r, 0, 7); wctx.stroke(); wctx.fillStyle = 'rgba(255,211,77,.12)'; wctx.fill(); }
  for (const l of W.LANDMARKS) {
    const [sx, sy] = toScreen(l.x, l.z); if (sx < -80 || sy < -80 || sx > VW + 80 || sy > VH + 80) continue;
    if (l.crew) {
      // the crew member standing in their yard, with their name
      const im = crewImg[l.crew], c = CREWK[l.crew];
      wctx.fillStyle = 'rgba(0,0,0,.35)'; wctx.beginPath(); wctx.ellipse(sx, sy + 2, 14, 5, 0, 0, 7); wctx.fill();
      if (ready(im)) { const h = Math.max(64, 4.2 * CAM.zoom), w = h * im.naturalWidth / im.naturalHeight; wctx.drawImage(im, sx - w / 2, sy - h, w, h); }
      else { wctx.fillStyle = c.color; wctx.beginPath(); wctx.arc(sx, sy - 14, 12, 0, 7); wctx.fill(); }
      nameTag(c.name + (l.kind === 'home' ? ' · FLASHTOWN' : ''), c.color, l.x, l.z, -14);
    } else {
      const col = l.kind === 'post' ? '#4a86e8' : l.kind === 'market' ? '#3fbf5a' : (l.color || '#fff');
      wctx.beginPath(); wctx.arc(sx, sy, 10, 0, 7); wctx.fillStyle = col; wctx.fill(); wctx.lineWidth = 3; wctx.strokeStyle = '#10170f'; wctx.stroke();
      nameTag(l.label, col, l.x, l.z, 20);
    }
  }
  // neighbors selling or buying in the group: a gold dot at their gate
  for (const sp of TRADE.SPOTS) {
    if (sp.kind !== 'neighbor') continue; const [sx, sy] = toScreen(sp.x, sp.z); if (sx < -20 || sy < -20 || sx > VW + 20 || sy > VH + 20) continue;
    wctx.beginPath(); wctx.arc(sx, sy, 6, 0, 7); wctx.fillStyle = '#fbbf24'; wctx.fill(); wctx.lineWidth = 2; wctx.strokeStyle = '#10170f'; wctx.stroke();
  }
}
function drawWorld(now) {
  const Z = CAM.zoom, x0 = CAM.x - (VW / 2 + 20) / Z, x1 = CAM.x + (VW / 2 + 20) / Z, z0 = CAM.z - (CAM.cy + 20) / Z, z1 = CAM.z + (VH - CAM.cy + 20) / Z;
  wctx.fillStyle = '#23361f'; wctx.fillRect(0, 0, VW, VH);
  wctx.imageSmoothingEnabled = true; wctx.imageSmoothingQuality = 'high';
  drawLayer('over', x0, z0, x1, z1); drawLayer('core', x0, z0, x1, z1);
  drawBlankRoads(x0, z0, x1, z1);
  drawPotholes();
  drawRoadside();
  drawPlaces(now);
  for (const pk of PACKS) for (const d of pk.dogs) drawDog(d);
  for (const car of TRAFFIC) if (!car.hidden) drawVehicle(car.kind, car.color, car.x, car.z, car.h, { ring: car.chase ? '#ef4444' : null });
  for (const k in RACERS) { const c = RACERS[k]; drawVehicle(c.kind, c.color, c.x, c.z, c.h, { ring: '#ef4444' }); }
  for (const g of GHOSTS) if (g.x !== undefined) drawVehicle('pickup', g.dark, g.x, g.z, g.h, { amt: 1 });
  // you
  const lift = clamp(T.y - W.terrainY(T.x, T.z) - 0.05, 0, 1.2);
  drawVehicle('pickup', S.paint || null, T.x, T.z, T.h, { lift, roll: (T.vis || 0) > 5 ? (Math.random() - .5) * 0.03 : 0, amt: 0.7 });
  drawArrow(now);
  // name tags on top
  if (Z > 4) {
    for (const car of TRAFFIC) if (!car.hidden && car.state !== 'park') nameTag(CREWK[car.who].name, CREWK[car.who].color, car.x, car.z, 26, crewImg[car.who]);
    for (const k in RACERS) { const c = RACERS[k]; nameTag(CREWK[c.who].name + ' · RACING YOU', '#ef4444', c.x, c.z, 26, crewImg[c.who]); }
    for (const g of GHOSTS) if (g.x !== undefined) nameTag('👻 ' + g.name, g.color, g.x, g.z, 26);
  }
  if (S.rain) {
    wctx.fillStyle = 'rgba(60,70,80,.22)'; wctx.fillRect(0, 0, VW, VH); wctx.strokeStyle = 'rgba(210,220,230,.45)'; wctx.lineWidth = 1.2; wctx.beginPath();
    for (const d of DROPS) { const x = ((d.x * VW - now * 0.05 * d.v) % VW + VW) % VW, y = ((d.y * VH + now * 0.9 * d.v) % VH + VH) % VH; wctx.moveTo(x, y); wctx.lineTo(x - d.l * 0.25, y + d.l); }
    wctx.stroke();
  }
  // credit for the photos, just above the dash
  const L = layout(); wctx.fillStyle = 'rgba(255,255,255,.6)'; wctx.font = '600 9px system-ui'; wctx.textAlign = 'right'; wctx.fillText('Aerial photos: USDA NAIP 2021 · roads © OpenStreetMap', VW - 8, L.dashTop - 20);
}

const hot = window.claude?.hot;
function snapshot() { return { kdu: S.kdu, deliveries: S.deliveries, jobStep: S.jobStep, x: T.x, z: T.z, h: T.h, cond: S.cond, cargo: S.cargo }; }
let last = performance.now(), frame = 0, edgeT = -99;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; frame++; S.time += dt;
  let d = 99;
  const dtS = dt * (S.cine ? S.cine.slow : 1);
  if (S.cine) { S.cine.t += dt; if (S.cine.t >= S.cine.dur) endCine(); }
  if (S.mode === 'fight') updateFight(dt);
  if (S.mode === 'drive') {
    updateControls(dt);
    T.step(dtS, { steer: P.steer, gas: P.gas, brake: P.brake, rev: P.rev, auto: true }, OB);
    T.vis = Math.max(T.rattle, T.jolt / 8);
    feelRoad(dtS);
    if ((T.vis || 0) < 4 && T.v > 8) { cleanT += dt; if (cleanT > 2) { cleanT = 0; addScore(10); } }
    damage(dtS);
    d = handleArrival(dtS);
    checkGateway();
    TRADE.update(dtS, frame);
    updateTraffic(dtS);
    updateDogs(dtS);
    updateChase(dtS);
    updateGhosts(dtS);
    updateNews(dt);
    { const Bd = W.BOUNDS, m = Math.min(T.x - Bd.x0, Bd.x1 - T.x, T.z - Bd.z0, Bd.z1 - T.z); if (m < 25 && S.time - edgeT > 8) { edgeT = S.time; ipo('Dat\'s da edge of Eden Roc. Turn around, brah.'); } }
    S.shake = Math.max(0, S.shake - dt * 24); S.kick = Math.max(0, S.kick - dt * 2.2 - S.kick * dt * 4); S.flash = Math.max(0, S.flash - dt); S.walletPulse = Math.max(0, S.walletPulse - dt);
    if (arrivalBanner.t > 0) arrivalBanner.t -= dt;
    floaters.forEach(f => { f.t -= dt; f.y -= 34 * dt; }); floaters = floaters.filter(f => f.t > 0);
    if (frame % 2 === 0) drawMini();
    if (frame % 15 === 0 && !$('mapWrap').hidden) drawBig();
  }
  if (frame % 30 === 0) prefetch(T.x + Math.sin(T.h) * 60, T.z + Math.cos(T.h) * 60, 260);
  if (rainGain) rainGain.gain.value = S.rain && S.sound ? 0.04 : 0;
  if (eng && S.sound) { const rpm = 800 + 3600 * clamp(P.rpm, 0, 1.1); eng.o1.frequency.value = rpm / 30; eng.o2.frequency.value = rpm / 60; eng.f.frequency.value = 300 + rpm / 4; eng.g.gain.value = S.mode === 'drive' ? 0.06 : 0; }
  document.body.classList.toggle('cine', !!S.cine);
  updateCam(dt);
  drawWorld(now);
  drawOverlay(d);
}

// ---- boot ----
function start(data) {
  data = data || {};
  if (data.kdu != null) { Object.assign(S, { kdu: data.kdu, deliveries: data.deliveries || 0, jobStep: data.jobStep || 0, cond: data.cond ?? 100, cargo: data.cargo || null }); const Bd = W.BOUNDS; if (data.x != null && data.x > Bd.x0 && data.x < Bd.x1 && data.z > Bd.z0 && data.z < Bd.z1) T = new W.Truck(data.x, data.z, data.h); }
  nextJob(false); updateHud(); resize(); initTraffic();
  CAM.x = T.x; CAM.z = T.z;
  hot?.snapshot?.(snapshot);
  // ready when the photo tiles around FlashTown have come in (or after a few seconds either way)
  const t0 = performance.now();
  const wait = () => {
    if (AER) prefetch(T.x, T.z, 220);
    const m = AER && AER.core, tw = m ? m.tile * m.res : 1, mine = m ? tile('core', Math.floor((T.x - m.x0) / tw), Math.floor((T.z - m.z0) / tw)) : null;
    const ok = AER && (!m || (mine && mine.complete && mine.naturalWidth));
    if (ok || performance.now() - t0 > 6000) { $('startBtn').disabled = false; $('loading').textContent = ''; return; }
    $('loading').textContent = 'Loading the aerial photos of Eden Roc'; setTimeout(wait, 150);
  };
  wait();
  requestAnimationFrame(t => { last = t; tick(t); });
}
$('startBtn').onclick = () => {
  $('overlay').classList.add('hidden'); $('mapBtn').hidden = false; placeMapBtn(layout()); S.mode = 'drive'; S.time = 0; audioStart();
  CAM.x = T.x; CAM.z = T.z;
  if (FILM.has('action/intro') && !seenBase.has('intro')) { seenBase.add('intro'); FILM.play('action/intro', 'JUNGLE SMUGGLER', 'EDEN ROC'); }
  ipo('Hold dat big GAS pedal fo roll. Thumb on top da wheel, BRAKE an REV next to GAS.');
  showArrival(job.mode, job.text, job.mode === 'JAR RUN' ? '#fbbf24' : job.crew ? CREWK[job.crew].color : '#4ade80', 3, job.crew); beep(440, .12, 'triangle', .06);
  if (isTouch) document.documentElement.requestFullscreen?.().catch(() => { });
};
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
FILM.probe();

// Test hooks
window.__smuggler = { AER: () => AER, TILE, S, P, T: () => T, W, layout, job: () => job, resetToRoad, TRADE, TRAFFIC, RACERS, toggleMap, OB, PACKS, GHOSTS, FILM, punch, startCine, startFight, fight: () => F, fightPunch, endFight, CAM, get cine() { return S.cine; } };
