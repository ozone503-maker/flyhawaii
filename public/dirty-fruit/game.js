// Jungle Smuggler: drive real Eden Roc and Mountain View roads, deal with the crew a few at a time.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import * as W from './world.js?v=0102b';
import { initTrade } from './tradeui.js';
import { dropIn } from './models.js';
import * as FX from './fight3d.js';
import { buildGraph, route, makeRunner, stepRunner } from './rivals.js';
import { say } from './data/dialog.js';
import { ROAD_NUMBERS, seatsFor, CARS as RIDES } from './bosses.js';
import { initFilm } from './film.js';
import { CAR, BANTER, DM, THEFT_TALK } from './data/car.js';
import { MORE_BANTER, MORE_IDLE, FIGHT_TALK } from './data/banter2.js';
import { NARRATOR } from './data/narrator.js';
import { VO, VO_PAT } from './data/vo.js';
for (const id in MORE_IDLE) { CAR[id] = CAR[id] || {}; CAR[id].idle = [...(CAR[id].idle || []), ...MORE_IDLE[id]]; }
const ALL_BANTER = [...BANTER, ...MORE_BANTER];
import { SCENES, RUMORS } from './data/story.js';
import { trunkCount, makeNews, ITEM, isStolen, growsOwn, STOLEN } from './trade.js';

const $ = id => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const QUALITY = isTouch ? 0.8 : 1.2;
const rand = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

// ---------- renderer, scene ----------
const canvas = $('world');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let PIXEL_RATIO = Math.min(devicePixelRatio, isTouch ? 1.35 : 2);
renderer.setPixelRatio(PIXEL_RATIO);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = isTouch ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
const SHADOW_PLANTS = !isTouch;
const scene = new THREE.Scene();
const HORIZON = new THREE.Color('#a9c2d8'), RAIN_FOG = new THREE.Color('#9aa3a3');
scene.fog = new THREE.FogExp2(HORIZON.getHex(), 0.0019);
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 4500);

const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x55663a, 0.9);
const sun = new THREE.DirectionalLight(0xfff2dc, 3.1);
const SUN_DIR = new THREE.Vector3(-0.45, 0.8, 0.35).normalize();
sun.castShadow = true;
sun.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
{ const c = sun.shadow.camera, R = isTouch ? 45 : 70; c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 1; c.far = 400; }
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
scene.add(hemi, sun, sun.target);

// sky: shader sky until the real HDR sky arrives (and for rain)
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { t: { value: 0 }, rain: { value: 0 } },
  vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `varying vec3 vD; uniform float t; uniform float rain;
    float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=.5; } return s; }
    void main(){ vec3 d = normalize(vD); float y = d.y;
      vec3 zen = mix(vec3(.12,.36,.78), vec3(.45,.49,.52), rain), hor = mix(vec3(.62,.78,.92), vec3(.62,.65,.65), rain);
      vec3 c = mix(hor, zen, smoothstep(-.02,.55,y));
      vec2 uv = d.xz/(y+.18)*1.4 + vec2(t*.004, t*.0015);
      float f = fbm(uv), cl = smoothstep(.5 - rain*.3, .72, f);
      vec3 cloud = mix(vec3(1.0,1.0,.98), vec3(.70,.74,.80), smoothstep(.72,.95,fbm(uv*1.9+3.)) * .8);
      c = mix(c, mix(cloud, vec3(.56,.58,.58), rain*.8), cl*smoothstep(-.02,.2,y));
      gl_FragColor = vec4(c,1.); }`
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 24, 12), skyMat);
scene.add(sky);
let hdrSky = null;
// Image lighting from a sunny Poly Haven CC0 HDRI (rooitou_park), shipped in art/. The painted sky stays the background.
new RGBELoader().load('art/sky_park_1k.hdr', tex => {
  try {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(tex).texture; pm.dispose(); tex.dispose();
    hemi.intensity = 0.45;
  } catch (e) { }
}, undefined, () => { });

// ---------- textures ----------
const ANISO = Math.min(isTouch ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = ANISO; return t;
}
// Foliage cards: drawn on a canvas, then copied into a texture with the leaf colour carried into the
// see-through pixels, so the cards don't get dark fringes in the distance. Row 0 of the canvas is the top (v = 1).
function alphaTex(w, h, draw, fill) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  let id = null; try { id = g.getImageData(0, 0, w, h); } catch (e) { }
  if (!id || !id.data) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  const src = id.data, out = new Uint8Array(w * h * 4), fc = new THREE.Color(fill);
  const fr = Math.round(Math.pow(fc.r, 1 / 2.2) * 255), fg = Math.round(Math.pow(fc.g, 1 / 2.2) * 255), fb = Math.round(Math.pow(fc.b, 1 / 2.2) * 255);
  for (let y = 0; y < h; y++) {
    const sy = (h - 1 - y) * w * 4, dy = y * w * 4;
    for (let x = 0; x < w * 4; x += 4) {
      const a = src[sy + x + 3];
      if (a < 24) { out[dy + x] = fr; out[dy + x + 1] = fg; out[dy + x + 2] = fb; out[dy + x + 3] = a; }
      else { out[dy + x] = src[sy + x]; out[dy + x + 1] = src[sy + x + 1]; out[dy + x + 2] = src[sy + x + 2]; out[dy + x + 3] = a; }
    }
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = ANISO; t.needsUpdate = true;
  return t;
}
const pick = a => a[Math.floor(rand() * a.length)];
function leaf(g, x, y, len, wid, ang, col, rib = 'rgba(30,40,20,.35)') {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.fillStyle = col; g.beginPath(); g.moveTo(-len / 2, 0); g.quadraticCurveTo(-len * 0.1, -wid / 2 * 1.3, len / 2, 0); g.quadraticCurveTo(-len * 0.1, wid / 2 * 1.3, -len / 2, 0); g.fill();
  g.fillStyle = 'rgba(255,255,230,.13)'; g.beginPath(); g.moveTo(-len / 2, 0); g.quadraticCurveTo(-len * 0.1, -wid / 2 * 1.3, len / 2, 0); g.closePath(); g.fill();
  g.strokeStyle = rib; g.lineWidth = Math.max(0.6, wid * 0.08); g.beginPath(); g.moveTo(-len / 2, 0); g.lineTo(len / 2.2, 0); g.stroke();
  g.restore();
}
function lehua(g, x, y, r) { // ohia blossom: a puff of red stamens with yellow tips
  for (let i = 0; i < 46; i++) {
    const a = rand() * 6.283, L = r * (0.55 + 0.45 * rand()), ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L * 0.85;
    g.strokeStyle = i % 4 ? '#d3192a' : '#f0453a'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
    g.fillStyle = '#f6d34a'; g.fillRect(ex - 0.8, ey - 0.8, 1.6, 1.6);
  }
}
const OHIA_LEAF = ['#6b8456', '#58734a', '#7d9466', '#4c6640', '#869d6c', '#62794f', '#8f5a3c'];
const texOhiaCard = alphaTex(512, 512, (g, w, h) => {
  for (let s = 0; s < 70; s++) {
    let x = 30 + rand() * (w - 60), y = 30 + rand() * (h - 60), a = rand() * 6.283; const n = 7 + Math.floor(rand() * 8);
    for (let i = 0; i < n; i++) {
      const nx = x + Math.cos(a) * 10, ny = y + Math.sin(a) * 10;
      g.strokeStyle = '#4b3b2b'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      x = nx; y = ny; a += (rand() - .5) * 0.6;
      for (const sd of [-1, 1]) { const la = a + sd * (0.8 + rand() * 0.5), L = 11 + rand() * 7; leaf(g, x + Math.cos(la) * L * 0.5, y + Math.sin(la) * L * 0.5, L, L * 0.62, la, i > n - 2 && rand() < 0.4 ? '#9a6a44' : pick(OHIA_LEAF)); }
    }
    if (rand() < 0.3) lehua(g, x, y, 9 + rand() * 6);
  }
}, '#5f7a4e');
const texAlbiziaCard = alphaTex(512, 512, (g, w, h) => {
  for (let s = 0; s < 120; s++) {
    let x = 20 + rand() * (w - 40), y = 20 + rand() * (h - 40), a = rand() * 6.283;
    for (let i = 0; i < 12; i++) {
      x += Math.cos(a) * 6; y += Math.sin(a) * 6; a += (rand() - .5) * 0.25;
      for (const sd of [-1, 1]) leaf(g, x + Math.cos(a + sd * 1.4) * 3.5, y + Math.sin(a + sd * 1.4) * 3.5, 7, 3, a + sd * 1.4, pick(['#7fae4f', '#93bd5e', '#6a9a40', '#86b455']), 'rgba(0,0,0,0)');
    }
  }
}, '#7da84c');
const texFrondCard = alphaTex(256, 1024, (g, w, h) => { // hapuu frond, base at the top of the canvas
  for (let y = 18; y < h - 6; y += 11) {
    const t = y / h, L = (w / 2 - 10) * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08 + 0.02)), 0.6);
    const col = new THREE.Color('#2f5e22').lerp(new THREE.Color('#86b84e'), t * 0.85);
    for (const sd of [-1, 1]) {
      const a = sd * (1.2 - 0.35 * t) + Math.PI / 2 - Math.PI / 2;
      for (let k = 0; k < L; k += 4) {
        const px = w / 2 + sd * k, py = y + k * 0.35, ww = 3.4 * (1 - k / L * 0.6);
        g.fillStyle = '#' + col.clone().offsetHSL((rand() - .5) * 0.03, 0, (rand() - .5) * 0.08).getHexString();
        g.beginPath(); g.ellipse(px, py + 2.5, 2.2, ww + 1.5, sd * 0.4 + a * 0, 0, 7); g.fill();
      }
      g.strokeStyle = 'rgba(70,80,30,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(w / 2, y); g.lineTo(w / 2 + sd * L, y + L * 0.35); g.stroke();
    }
  }
  const rg = g.createLinearGradient(0, 0, 0, h); rg.addColorStop(0, '#4a3a26'); rg.addColorStop(1, '#6f7a3a');
  g.fillStyle = rg; g.beginPath(); g.moveTo(w / 2 - 5, 0); g.lineTo(w / 2 + 5, 0); g.lineTo(w / 2 + 1, h); g.lineTo(w / 2 - 1, h); g.fill();
}, '#4f7d33');
const texGrassCard = alphaTex(256, 256, (g, w, h) => { // guinea grass and California grass along the lanes, base at the bottom
  for (let i = 0; i < 170; i++) {
    const x = 8 + rand() * (w - 16), top = h * (0.05 + rand() * 0.45), bend = (rand() - .5) * 70, wd = 1.6 + rand() * 2.4;
    const c = new THREE.Color(pick(['#6f8f3a', '#8aa64a', '#5d7d30', '#a7b660', '#c3c27a', '#7f9a40']));
    const gr = g.createLinearGradient(0, h, 0, top); gr.addColorStop(0, '#' + c.clone().multiplyScalar(0.45).getHexString()); gr.addColorStop(1, '#' + c.getHexString());
    g.fillStyle = gr; g.beginPath(); g.moveTo(x - wd, h); g.quadraticCurveTo(x + bend * 0.3, (h + top) / 2, x + bend, top); g.quadraticCurveTo(x + bend * 0.3 + wd * 0.4, (h + top) / 2, x + wd, h); g.fill();
  }
}, '#6f8a3a');
const texThicketCard = alphaTex(512, 512, (g, w, h) => { // uluhe fern tangle with ginger and ti leaves, base at the bottom
  for (let i = 0; i < 14; i++) { // broad ginger / ti leaves
    const x = rand() * w, y = h * (0.35 + rand() * 0.6), a = -Math.PI / 2 + (rand() - .5) * 1.6, L = 70 + rand() * 90;
    leaf(g, x + Math.cos(a) * L / 2, y + Math.sin(a) * L / 2, L, L * 0.28, a, pick(['#3f6e2f', '#4d7d36', '#36602a', '#7a2f3c']), 'rgba(200,220,160,.35)');
  }
  const frond = (x, y, a, L, depth) => { // forking uluhe
    let px = x, py = y;
    for (let k = 0; k < L; k += 5) {
      const nx = px + Math.cos(a) * 5, ny = py + Math.sin(a) * 5;
      g.strokeStyle = '#6a5a30'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
      px = nx; py = ny; a += (rand() - .5) * 0.12;
      for (const sd of [-1, 1]) leaf(g, px + Math.cos(a + sd * 1.45) * 5, py + Math.sin(a + sd * 1.45) * 5, 10, 3.2, a + sd * 1.45, pick(['#6e9a3a', '#5d8a33', '#82aa48', '#4f7a2c', '#97b75a']), 'rgba(0,0,0,0)');
    }
    if (depth < 2) { frond(px, py, a - 0.55, L * 0.7, depth + 1); frond(px, py, a + 0.55, L * 0.7, depth + 1); }
  };
  for (let i = 0; i < 9; i++) frond(rand() * w, h - 4 - rand() * 40, -Math.PI / 2 + (rand() - .5) * 1.3, 90 + rand() * 80, 0);
}, '#5b8433');
const texBananaCard = alphaTex(128, 256, (g, w, h) => {
  g.fillStyle = '#6fa63c';
  g.beginPath(); g.moveTo(w / 2, 2); g.quadraticCurveTo(w - 4, h * 0.3, w / 2 + 3, h - 2); g.lineTo(w / 2 - 3, h - 2); g.quadraticCurveTo(4, h * 0.3, w / 2, 2); g.fill();
  g.strokeStyle = 'rgba(40,70,20,.45)'; for (let y = 10; y < h; y += 5) { g.beginPath(); g.moveTo(w / 2, y); g.lineTo(6, y + 10); g.moveTo(w / 2, y); g.lineTo(w - 6, y + 10); g.stroke(); }
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 9; i++) { const y = rand() * h, sd = rand() < .5; g.fillRect(sd ? 0 : w / 2 + 4, y, w / 2 - 4, 1.5); }
  g.globalCompositeOperation = 'source-over'; g.fillStyle = '#c9d68a'; g.fillRect(w / 2 - 2, 0, 4, h);
}, '#6fa63c');
const speck = (g, w, h, n, cols, rmin, rmax) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; const r = rmin + rand() * (rmax - rmin); g.beginPath(); g.ellipse(rand() * w, rand() * h, r, r * (0.5 + rand() * 0.6), rand() * 3, 0, 7); g.fill(); } };
// stand-ins until the photo textures load
const texGround = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#7a7650'; g.fillRect(0, 0, w, h); speck(g, w, h, 1400, ['#6a6a40', '#8a7a52', '#5a6236', '#9a8458', '#4e5a30'], 1, 5); });
const texAsphalt = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#4a4946'; g.fillRect(0, 0, w, h); speck(g, w, h, 2600, ['#3b3a37', '#5a5853', '#444340', '#615e58'], 0.6, 1.8); });
const texCinder = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#5a3a30'; g.fillRect(0, 0, w, h); speck(g, w, h, 3200, ['#7a4a3a', '#3a2622', '#8a5a45', '#2a1e1a', '#5a5450'], 0.7, 2.6); });
const texBark = canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#5a4a3c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { g.fillStyle = pick(['#3d3128', '#6e5c4a', '#4a3d31', '#7a6a58']); g.fillRect(rand() * w, rand() * h, 2 + rand() * 4, 20 + rand() * 60); } g.fillStyle = 'rgba(110,140,70,.3)'; for (let i = 0; i < 40; i++) g.fillRect(rand() * w, h * 0.5 + rand() * h * 0.5, 6, 8); });
const texFur = canvasTex(64, 256, (g, w, h) => { g.fillStyle = '#3e2a1a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.strokeStyle = pick(['#6b4a2c', '#8a6038', '#4a3220', '#5a3e24']); const x = rand() * w, y = rand() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rand() - .5) * 5, y + 5 + rand() * 4); g.stroke(); } });
const texBoards = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#d8d2c4'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, 0, 5, h); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 5, 0, 2, h); for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(60,70,50,.10)'; g.fillRect(x + 7 + rand() * 20, h * 0.7 + rand() * h * 0.3, 3, 30); } } });
const texRoofing = canvasTex(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 16, 0); gr.addColorStop(0, '#9a9a9a'); gr.addColorStop(0.5, '#f0f0f0'); gr.addColorStop(1, '#9a9a9a'); g.fillStyle = gr; for (let x = 0; x < w; x += 16) { g.save(); g.translate(x, 0); g.fillRect(0, 0, 16, h); g.restore(); } for (let i = 0; i < 18; i++) { g.fillStyle = 'rgba(120,60,30,.18)'; g.fillRect(rand() * w, rand() * h * 0.4, 3 + rand() * 6, 40 + rand() * 120); } });

function textTex(lines, { w = 512, h = 128, bg = '#1e5b3a', fg = '#fff', font = 'Rubik', border = '#fff', size = 64 } = {}) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    if (border) { g.strokeStyle = border; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((ln, i) => { const s = i === 0 ? size : size * 0.5; g.font = `700 ${s}px ${font}, sans-serif`; let fs = s; while (g.measureText(ln).width > w - 40 && fs > 10) { fs -= 2; g.font = `700 ${fs}px ${font}, sans-serif`; } g.fillText(ln, w / 2, h / 2 + (i - (lines.length - 1) / 2) * s * 0.95); });
  }, false);
}

// Photo textures: Poly Haven CC0 (asphalt_02, brick_gravel regraded to basalt, leafy_grass, bark_brown_02), shipped in art/tex.
// The stand-ins above stay if a file can't load.
const TL = new THREE.TextureLoader();
function loadTex(url, srgb, ok) {
  TL.load(url, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; if (srgb) t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, () => { });
}
function photo(name, mats, normal = true) {
  loadTex('art/tex/' + name + '_diff.jpg', true, t => mats.forEach(m => { m.map = t; m.needsUpdate = true; }));
  if (normal) loadTex('art/tex/' + name + '_nor.jpg', false, t => mats.forEach(m => { m.normalMap = t; m.needsUpdate = true; }));
}

// ---------- materials ----------
const STD = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });
const foliage = (map, o = {}) => { const m = STD({ map, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.75, ...o }); m.userData.card = true; return m; };
const M = {
  terrain: STD({ vertexColors: true, map: texGround, roughness: 1 }),
  far: STD({ vertexColors: true, roughness: 1 }),
  hwy: STD({ map: texAsphalt, roughness: 0.85, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  paved: STD({ map: texAsphalt, roughness: 0.88, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  cinder: STD({ map: texCinder, color: 0xb4b2ae, roughness: 0.95, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  bark: STD({ map: texBark, color: 0xb0a090 }),
  pale: STD({ map: texBark, color: 0xd8d0c0 }),
  ohia: foliage(texOhiaCard, { color: 0xa6c48a }),
  albizia: foliage(texAlbiziaCard),
  frond: foliage(texFrondCard),
  grass: foliage(texGrassCard, { roughness: 0.85, color: 0xb4c79c }),
  thicket: foliage(texThicketCard, { color: 0x9db886 }),
  fur: STD({ map: texFur }),
  banana: foliage(texBananaCard),
  stem: STD({ color: 0x7a9a4a }),
  palmTrunk: STD({ color: 0x8a7a66, map: texBark }),
  rock: STD({ color: 0x2e2b29, roughness: 0.95 }),
  white: STD({ color: 0xffffff, roughness: 0.6 }),
  wood: STD({ color: 0x7a5636, roughness: 0.8, map: texBark }),
  post: STD({ color: 0x5b5249 }),
};
photo('grass', [M.terrain]);
photo('asphalt', [M.hwy, M.paved]);
photo('gravel', [M.cinder]);
photo('bark', [M.bark, M.pale, M.wood], false);
// terrain: blend in the cinder gravel along the shoulders (splat weight comes from world.js)
const cinderPhoto = { value: texCinder }, floorPhoto = { value: texGround };
loadTex('art/tex/gravel_diff.jpg', true, t => { cinderPhoto.value = t; });
loadTex('art/jungle/jungle-floor.webp', true, t => { floorPhoto.value = t; });
M.terrain.onBeforeCompile = sh => {
  sh.uniforms.uCinder = cinderPhoto; sh.uniforms.uFloor = floorPhoto;
  sh.vertexShader = 'attribute float splat;\nattribute float jungle;\nvarying float vSplat;\nvarying float vJungle;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvSplat = splat; vJungle = jungle;');
  sh.fragmentShader = 'uniform sampler2D uCinder;\nuniform sampler2D uFloor;\nvarying float vSplat;\nvarying float vJungle;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    #ifdef USE_MAP
    vec3 m2 = texture2D(map, vMapUv * 0.21 + vec2(0.37, 0.11)).rgb;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * m2 * 2.4, 0.4);
    vec3 flo = texture2D(uFloor, vMapUv * 0.8).rgb * vColor.rgb * 1.35;
    diffuseColor.rgb = mix(diffuseColor.rgb, flo, clamp(vJungle, 0.0, 1.0) * 0.85);
    vec3 cin = texture2D(uCinder, vMapUv * 1.6).rgb * vec3(0.78, 0.77, 0.78);
    diffuseColor.rgb = mix(diffuseColor.rgb, cin, clamp(vSplat, 0.0, 1.0));
    #endif`);
};
// roads: soft broken edges, highway lines, two-track tire ruts with a grassy crown on the cinder lanes
function roadShader(mat, kind) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec2 vRoad;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvRoad = uv;');
    sh.fragmentShader = 'varying vec2 vRoad;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float u = vRoad.x, al = vRoad.y;
      float hn = fract(sin(dot(floor(vec2(u * 30.0, al * 4.0)), vec2(12.9898, 78.233))) * 43758.5453);
      float edge = smoothstep(-0.06, 0.02 + 0.05 * hn, u) * smoothstep(1.06, 0.98 - 0.05 * hn, u);
      ${kind === 0 ? `
      float dy = step(abs(abs(u - 0.5) - 0.014), 0.006);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.45, 0.06), dy * 0.9);
      float el = step(abs(u - 0.06), 0.006) + step(abs(u - 0.94), 0.006);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75), clamp(el, 0.0, 1.0) * 0.8);` : kind === 2 ? `
      float crown = 1.0 - smoothstep(0.05, 0.14, abs(u - 0.5));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.95, 0.42) + vec3(0.0, 0.03, 0.0), crown * (0.55 + 0.3 * hn));
      float rut = 1.0 - smoothstep(0.03, 0.09, min(abs(u - 0.27), abs(u - 0.73)));
      diffuseColor.rgb *= 1.0 - rut * 0.25;` : `
      float patchy = step(0.82, fract(sin(dot(floor(vec2(u * 3.0, al * 0.7)), vec2(41.3, 17.7))) * 9137.31));
      diffuseColor.rgb *= 1.0 - patchy * 0.28;`}
      diffuseColor.a *= edge;`);
  };
}
roadShader(M.hwy, 0); roadShader(M.paved, 1); roadShader(M.cinder, 2);
function setWet(w) { M.hwy.roughness = w ? 0.38 : 0.85; M.paved.roughness = w ? 0.4 : 0.88; M.cinder.roughness = w ? 0.6 : 0.95; M.terrain.roughness = w ? 0.75 : 1; }
// alpha-tested cards need their own depth material to throw leaf-shaped shadows
function cardDepth(mat) { return new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mat.map, alphaTest: mat.alphaTest, side: THREE.DoubleSide }); }

// ---------- plant geometries ----------
function jitter(geo, amt, seed) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = W.noise(x * 1.7 + seed, z * 1.7 + y * 1.3) * amt;
    p.setXYZ(i, x * (1 + n), y * (1 + n * 0.7), z * (1 + n));
  }
  geo.computeVertexNormals(); return geo;
}
function trunkGeo(r0, r1, h, bend, seed) {
  const g = new THREE.CylinderGeometry(r1, r0, h, 8, 8, true); g.translate(0, h / 2, 0);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 0.55 + seed) * bend); p.setZ(i, p.getZ(i) + Math.cos(y * 0.4 + seed) * bend * 0.6); uv.setY(i, uv.getY(i) * h / 2.5); }
  g.computeVertexNormals(); return g;
}
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _n = new THREE.Vector3();
// A crown of leaf cards inside a few spheres, normals bent outward so the crown shades like a soft ball.
function crown(spheres, count, size, flat = 1) {
  const pos = [], nor = [], uvs = [], idx = [];
  const tot = spheres.reduce((a, s) => a + s[3] ** 2, 0);
  for (let k = 0; k < count; k++) {
    let r = rand() * tot, s = spheres[0]; for (const q of spheres) { r -= q[3] ** 2; if (r <= 0) { s = q; break; } }
    const [sx, sy, sz, sr] = s, sf = s[4] ?? 0.75;
    _v1.set(rand() * 2 - 1, (rand() * 2 - 1) * sf, rand() * 2 - 1); if (_v1.lengthSq() > 1) _v1.normalize();
    const cx = sx + _v1.x * sr * 0.85, cy = sy + _v1.y * sr * 0.85, cz = sz + _v1.z * sr * 0.85;
    _n.set(rand() * 2 - 1, rand() * 1.2 * flat + (1 - flat) * 2, rand() * 2 - 1).normalize();
    _v2.set(0, 1, 0).cross(_n); if (_v2.lengthSq() < 0.01) _v2.set(1, 0, 0); _v2.normalize(); _v3.copy(_n).cross(_v2).normalize();
    const hs = size * (0.75 + 0.5 * rand()) / 2, b = pos.length / 3, ang = rand() * 6.283, ca = Math.cos(ang), sa = Math.sin(ang);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const a = (u - 0.5) * 2 * hs, c = (v - 0.5) * 2 * hs, du = a * ca - c * sa, dv = a * sa + c * ca;
      const x = cx + _v2.x * du + _v3.x * dv, y = cy + _v2.y * du + _v3.y * dv, z = cz + _v2.z * du + _v3.z * dv;
      pos.push(x, y, z); uvs.push(u, v);
      const nn = new THREE.Vector3(x - sx, (y - sy) * 0.6 + sr * 0.6, z - sz).normalize(); nor.push(nn.x, nn.y, nn.z);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); return g;
}
// Standing cards around a point (grass tufts, fern thickets). v = 0 at the ground.
function tuft(n, w, h, spread, lean, seed) {
  const pos = [], nor = [], uvs = [], idx = [];
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI + rand() * 0.6, ox = (rand() - .5) * spread, oz = (rand() - .5) * spread, c = Math.cos(a), s = Math.sin(a), ww = w * (0.8 + 0.4 * rand()), hh = h * (0.8 + 0.4 * rand());
    const lx = (rand() - .5) * lean, lz = (rand() - .5) * lean, b = pos.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const d = (u - 0.5) * ww; pos.push(ox + c * d + lx * v * hh, v * hh, oz + s * d + lz * v * hh); uvs.push(u, v);
      const nn = new THREE.Vector3(ox * 0.3, 1.2, oz * 0.3).normalize(); nor.push(nn.x, nn.y, nn.z);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); return g;
}
function fronds(n, len, width, droop, y0, seed) {
  const pos = [], uv = [], idx = [], nor = [];
  for (let f = 0; f < n; f++) {
    const a = f / n * Math.PI * 2 + W.noise(f, seed) * 0.6, th0 = 0.95 + 0.25 * W.noise(seed, f), L = len * (0.8 + 0.25 * Math.abs(W.noise(f * 2.1, seed)));
    const sx = -Math.sin(a), sz = Math.cos(a), base = pos.length / 3, S = isTouch ? 7 : 10, twist = (rand() - .5) * 0.6;
    for (let s = 0; s <= S; s++) {
      const t = s / S, th = th0 - droop * t ** 1.4, r = L * t, ww = width;
      const hx = Math.cos(a) * r * Math.cos(th * 0.6), hy = y0 + L * 0.55 * Math.sin(th) * t - (L * 0.25 * t * t * droop), hz = Math.sin(a) * r * Math.cos(th * 0.6);
      const tw = twist * t, ux = sx * Math.cos(tw), uy = Math.sin(tw), uz = sz * Math.cos(tw);
      pos.push(hx - ux * ww / 2, hy - uy * ww / 2, hz - uz * ww / 2, hx + ux * ww / 2, hy + uy * ww / 2, hz + uz * ww / 2);
      uv.push(0, 1 - t, 1, 1 - t);
      const nn = new THREE.Vector3(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4).normalize(); nor.push(nn.x, nn.y, nn.z, nn.x, nn.y, nn.z);
      if (s < S) { const q = base + s * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
const branch = (r0, r1, h, rz, ry, x, y, z, seed) => { const b = trunkGeo(r0, r1, h, 0.15, seed); b.rotateZ(rz); b.rotateY(ry); b.translate(x, y, z); return b; };
const PLANT_PARTS = {
  ohia: [
    [mergeGeometries([trunkGeo(0.3, 0.14, 7.2, 0.35, 1), branch(0.14, 0.05, 3.6, 0.75, 0, 0.2, 4.4, 0, 4), branch(0.13, 0.05, 3.3, -0.8, 1.9, -0.1, 5.1, 0.1, 7), branch(0.11, 0.04, 3.0, 0.6, 3.6, 0, 5.8, 0, 9), branch(0.1, 0.04, 2.6, -0.5, 5.0, 0, 6.4, 0, 2)]), M.bark, true],
    [crown([[0, 8.0, 0, 2.3, 0.65], [2.1, 7.3, 0.6, 1.8], [-1.9, 7.7, -0.4, 1.9], [0.5, 6.9, -2.0, 1.7], [-0.6, 9.2, 1.2, 1.5], [1.2, 8.8, -1.0, 1.4]], isTouch ? 80 : 105, 2.3), M.ohia, true]
  ],
  albizia: [
    [mergeGeometries([trunkGeo(0.75, 0.45, 13, 0.4, 2), ...[0, 2.1, 4.2].map((a, i) => branch(0.42, 0.18, 8, 0.75, a, 0, 12, 0, i))]), M.pale, true],
    [crown([[0, 19, 0, 6, 0.3], [6, 17.5, 2, 5, 0.3], [-5.5, 18, -2, 5, 0.3], [2, 17, -6, 4.5, 0.3], [-2, 17.5, 6, 4.8, 0.3], [7, 16.5, -4, 3.8, 0.3]], isTouch ? 90 : 130, 4.2, 0.35), M.albizia, true]
  ],
  fern: [
    [(() => { const g = new THREE.CylinderGeometry(0.17, 0.24, 2.4, 9, 4, true); g.translate(0, 1.2, 0); return g; })(), M.fur, true],
    [fronds(isTouch ? 12 : 14, 3.0, 0.95, 1.45, 2.35, 3), M.frond, true]
  ],
  gfern: [[fronds(10, 1.6, 0.6, 1.25, 0.05, 5), M.frond, false]],
  bush: [[tuft(6, 2.0, 1.4, 1.2, 0.5, 5), M.thicket, false]],
  thicket: [[tuft(isTouch ? 6 : 8, 2.6, 2.0, 2.6, 0.6, 9), M.thicket, false]],
  grass: [[tuft(3, 1.5, 1.15, 0.5, 0.3, 3), M.grass, false]],
  banana: [
    [(() => { const g = new THREE.CylinderGeometry(0.13, 0.18, 2.6, 9, 1, true); g.translate(0, 1.3, 0); return g; })(), M.stem, true],
    [fronds(8, 2.4, 0.7, 1.1, 2.5, 8), M.banana, true]
  ],
  palm: [
    [trunkGeo(0.24, 0.17, 9, 0.6, 3), M.palmTrunk, true],
    [fronds(12, 3.6, 0.55, 1.9, 9, 11), M.frond, true]
  ],
  rock: [[(() => { const g = new THREE.IcosahedronGeometry(0.8, 2); g.scale(1.3, 0.6, 1); jitter(g, 0.35, 2); g.translate(0, 0.15, 0); return g; })(), M.rock, true]]
};
const CAP = { ohia: 3500, albizia: 250, fern: 5000, gfern: 7000, bush: 5000, thicket: 14000, grass: 16000, banana: 400, palm: 300, rock: 1500 };
const plantMeshes = {};
for (const k in PLANT_PARTS) {
  plantMeshes[k] = PLANT_PARTS[k].map(([g, m, cast]) => {
    const im = new THREE.InstancedMesh(g, m, CAP[k]); im.count = 0; im.frustumCulled = false;
    im.castShadow = SHADOW_PLANTS && cast; im.receiveShadow = !m.userData.card || !isTouch;
    if (im.castShadow && m.userData.card) im.customDepthMaterial = cardDepth(m);
    scene.add(im); return im;
  });
}

// ---------- houses (Puna post-and-pier homes with catchment tanks) ----------
const roofGeo = (() => { const s = new THREE.Shape(); s.moveTo(-0.6, 0); s.lineTo(0, 0.42); s.lineTo(0.6, 0); s.lineTo(-0.6, 0); const g = new THREE.ExtrudeGeometry(s, { depth: 1.1, bevelEnabled: false }); g.translate(0, 0, -0.55); return g; })();
const HP = {
  body: new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), STD({ map: texBoards, roughness: 0.8 }), 400),
  roof: new THREE.InstancedMesh(roofGeo, STD({ map: texRoofing, roughness: 0.45, metalness: 0.45 }), 400),
  posts: new THREE.InstancedMesh(mergeGeometries([[-.45, -.45], [.45, -.45], [-.45, .45], [.45, .45], [0, 0]].map(([x, z]) => new THREE.BoxGeometry(0.03, 1, 0.03).translate(x, 0.5, z))), M.post, 400),
  tank: new THREE.InstancedMesh(new THREE.CylinderGeometry(1.7, 1.7, 2.5, 20).translate(0, 1.25, 0), STD({ roughness: 0.6, metalness: 0.2 }), 400),
};
// yard props: mailbox at the lane, fence either side of the driveway, an old pickup parked by the house
const mailboxGeo = mergeGeometries([
  new THREE.BoxGeometry(0.09, 1.15, 0.09).translate(0, 0.575, 0),
  new THREE.CylinderGeometry(0.2, 0.2, 0.52, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(0, 1.2, 0),
  new THREE.BoxGeometry(0.4, 0.2, 0.52).translate(0, 1.1, 0),
  new THREE.BoxGeometry(0.03, 0.18, 0.06).translate(0.21, 1.3, 0.12),
]);
const fenceGeo = (() => {
  const parts = [];
  for (let i = 0; i <= 4; i++) parts.push(new THREE.BoxGeometry(0.12, 1.3, 0.12).translate(-4.5 + i * 2.25, 0.45, 0));
  parts.push(new THREE.BoxGeometry(9.1, 0.12, 0.05).translate(0, 0.95, 0.06), new THREE.BoxGeometry(9.1, 0.12, 0.05).translate(0, 0.45, 0.06));
  return mergeGeometries(parts);
})();
const oldTruckGeo = (() => {
  const parts = [
    new THREE.BoxGeometry(1.9, 0.55, 5.0).translate(0, 0.85, 0),         // body sill
    new THREE.BoxGeometry(1.85, 0.6, 1.7).translate(0, 1.4, 1.65),       // hood
    new THREE.BoxGeometry(1.85, 0.95, 1.5).translate(0, 1.6, 0.25),      // cab
    new THREE.BoxGeometry(1.9, 0.5, 2.0).translate(0, 1.35, -1.5),       // bed walls
  ];
  return mergeGeometries(parts);
})();
const pTireGeo = mergeGeometries([[0.86, 1.6], [-0.86, 1.6], [0.86, -1.55], [-0.86, -1.55]].map(([x, z]) => new THREE.CylinderGeometry(0.42, 0.42, 0.3, 14).rotateZ(Math.PI / 2).translate(x, 0.42, z)));
const glassGeo = mergeGeometries([new THREE.BoxGeometry(1.7, 0.5, 0.05).translate(0, 1.82, 1.0), new THREE.BoxGeometry(1.9, 0.42, 1.0).translate(0, 1.82, 0.25)]);
Object.assign(HP, {
  mail: new THREE.InstancedMesh(mailboxGeo, STD({ roughness: 0.5, metalness: 0.3 }), 400),
  fence: new THREE.InstancedMesh(fenceGeo, STD({ map: texBark, color: 0x9a8670, roughness: 0.95 }), 800),
  ptruck: new THREE.InstancedMesh(oldTruckGeo, STD({ roughness: 0.55, metalness: 0.25 }), 400),
  ptire: new THREE.InstancedMesh(pTireGeo, STD({ color: 0x1c1c1c, roughness: 0.9 }), 400),
  pglass: new THREE.InstancedMesh(glassGeo, STD({ color: 0x1a2328, roughness: 0.15, metalness: 0.6 }), 400),
});
for (const k in HP) { HP[k].count = 0; HP[k].frustumCulled = false; HP[k].castShadow = true; HP[k].receiveShadow = true; scene.add(HP[k]); }
HP.mail.visible = false; // no mailboxes in the jungle
const MAIL_COLS = ['#2d2d2d', '#c9c9c4', '#2a4a7a', '#7a2a24'].map(c => new THREE.Color(c));
// ---------- roadside jungle: real photo uluhe cutouts and photo walls (art/photo), Monkey Jockey hapuu, loulu and low plants, potholes ----------
const SPRITE_FILES = { fern: 'art/photo/uluhe-a.webp', hapuu: 'art/photo/hapuu-photo.webp', loulu: 'loulu', ginger: 'art/photo/ginger-photo.webp', taro: 'art/photo/taro-photo.webp', rock: 'lava-rock' };
const SPRITE_ASPECT = { fern: 1.1, hapuu: 393 / 512, loulu: 1.5, ginger: 188 / 512, taro: 350 / 512, rock: 1 };
const SPRITE_CAP = { fern: 9000, hapuu: 1200, loulu: 300, ginger: 700, taro: 500, rock: 400 };
const uTop = { value: 0 }, uTruck = { value: new THREE.Vector3(0, -999, 0) }, uTime = { value: 0 };
// up close a flat cutout falls apart into big pixels, so plants dissolve with a fine dither in the last couple of meters before the camera
const NEAR_FADE = `if (vDist < 5.0) { float nf = smoothstep(1.2, 5.0, vDist); vec2 bp = mod(floor(gl_FragCoord.xy), 4.0), b1 = mod(bp, 2.0), b2 = mod(floor(bp / 2.0), 2.0); float bayer = (4.0 * mod(2.0 * b1.x + 3.0 * b1.y, 4.0) + mod(2.0 * b2.x + 3.0 * b2.y, 4.0) + 0.5) / 16.0; if (bayer > nf * 1.05) discard; }`;
function nearFade(m) { m.onBeforeCompile = sh => { sh.vertexShader = 'varying float vDist;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vDist = -mvPosition.z;'); sh.fragmentShader = 'varying float vDist;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n ' + NEAR_FADE); }; m.customProgramCacheKey = () => 'nearfade'; return m; }
function spriteMat(file, aspect) {
  const m = new THREE.MeshBasicMaterial({ color: 0xe8ecdf, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide });
  TL.load(file.includes('/') ? file : 'art/jungle/' + file + '.webp', t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; m.map = t; m.needsUpdate = true; });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTop = uTop; sh.uniforms.uTruck = uTruck; sh.uniforms.uTime = uTime;
    sh.vertexShader = 'uniform float uTop;\nuniform vec3 uTruck;\nuniform float uTime;\nvarying float vH;\nvarying float vDist;\n' + sh.vertexShader.replace('#include <project_vertex>', `
      vec4 c0 = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float sx = instanceMatrix[0].x, sy = instanceMatrix[1].y;
      vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
      vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      vec3 rr = normalize(vec3(camR.x, camR.y * uTop, camR.z) + 1e-4);
      vec3 uu = normalize(mix(vec3(0.0, 1.0, 0.0), camU, uTop * 0.85));
      vec3 wp = c0.xyz + rr * transformed.x * sx + uu * transformed.y * sy;
      vH = transformed.y;
      // a breeze moves the tops, and the truck shoves plants aside as it pushes through
      float tip = transformed.y * transformed.y;
      wp.x += sin(uTime * 1.6 + c0.x * 0.37 + c0.z * 0.23) * 0.05 * sy * tip;
      wp.z += cos(uTime * 1.3 + c0.z * 0.31) * 0.04 * sy * tip;
      vec2 away = c0.xz - uTruck.xz; float dd = length(away);
      float push = (1.0 - smoothstep(0.6, 3.4, dd)) * step(abs(c0.y - uTruck.y), 4.0);
      vec2 dir = away / max(dd, 0.001);
      wp.xz += dir * push * tip * sy * 0.85; wp.y -= push * tip * sy * 0.35;
      vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
      vDist = -mvPosition.z;
      gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = 'varying float vH;\nvarying float vDist;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= 0.62 + 0.38 * smoothstep(0.0, 0.35, vH);\n ' + NEAR_FADE);
  };
  m.customProgramCacheKey = () => 'sprite';
  return m;
}
const SPR = {};
for (const k in SPRITE_FILES) {
  const g = new THREE.PlaneGeometry(SPRITE_ASPECT[k] === 1 ? 1 : 1 / SPRITE_ASPECT[k], 1).translate(0, 0.5, 0);
  const im = new THREE.InstancedMesh(g, spriteMat(SPRITE_FILES[k]), SPRITE_CAP[k]);
  im.count = 0; im.frustumCulled = false; scene.add(im); SPR[k] = im;
}
// hapuu-b mixes in with hapuu-a so the tree ferns don't all match
SPR.hapuu2 = new THREE.InstancedMesh(new THREE.PlaneGeometry(512 / 393 * 1.15, 1.15).translate(0, 0.575, 0), spriteMat('art/photo/hapuu-photo.webp'), 1200); SPR.hapuu2.count = 0; SPR.hapuu2.frustumCulled = false; scene.add(SPR.hapuu2);
// second uluhe photo mixes in with the first so the banks don't repeat
SPR.fern2 = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.17, 1).translate(0, 0.5, 0), spriteMat('art/photo/uluhe-b.webp'), 9000); SPR.fern2.count = 0; SPR.fern2.frustumCulled = false; scene.add(SPR.fern2);
const ALT = { hapuu: SPR.hapuu2, fern: SPR.fern2 };
// parked yard trucks: real photo cutouts of old pickups (art/photo/CREDITS.md), plates and badges blurred; [file, width/height, height in m]
const CAR_FILES = [['car-ranger-side', 512 / 154, 1.75], ['car-ranger-front', 512 / 281, 1.95], ['car-chevy-flames', 512 / 202, 1.9], ['car-chevy-blue', 512 / 323, 2.0], ['car-bedford', 512 / 369, 2.05],
  ['car-jeep', 293 / 181, 1.85], ['car-wreck', 512 / 371, 1.9]];
// his yard photo: the boat on its trailer and the old ATV
const YARD_FILES = [['yard-boat', 512 / 334, 2.6], ['yard-atv', 227 / 149, 1.25]];
const YARD = YARD_FILES.map(([f, asp]) => { const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(asp, 1).translate(0, 0.5, 0), spriteMat('art/photo/' + f + '.webp'), 200); im.count = 0; im.frustumCulled = false; scene.add(im); return im; });
// driveway gates: two posts, a pipe frame and chain-link (green like his gated driveways, or bare steel)
const texChain = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.strokeStyle = '#fff'; x.lineWidth = 2.2; x.beginPath();
  for (let i = -64; i <= 64; i += 16) { x.moveTo(i, 0); x.lineTo(i + 64, 64); x.moveTo(i + 64, 0); x.lineTo(i, 64); }
  x.stroke(); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 3); t.anisotropy = ANISO; return t;
})();
const gateFrameGeo = mergeGeometries([
  ...[-2.7, 2.7].map(x => new THREE.CylinderGeometry(0.07, 0.08, 2.3, 8).translate(x, 1.0, 0)),
  ...[0.12, 1.62].map(y => new THREE.CylinderGeometry(0.03, 0.03, 5.3, 6).rotateZ(Math.PI / 2).translate(0, y, 0)),
  new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6).translate(0, 0.87, 0),
]);
const GATE = {
  frame: new THREE.InstancedMesh(gateFrameGeo, STD({ roughness: 0.5, metalness: 0.6 }), 400),
  mesh: new THREE.InstancedMesh(new THREE.PlaneGeometry(5.3, 1.5).translate(0, 0.87, 0), new THREE.MeshStandardMaterial({ alphaMap: texChain, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.5 }), 400),
};
for (const k in GATE) { GATE[k].count = 0; GATE[k].frustumCulled = false; GATE[k].castShadow = true; scene.add(GATE[k]); }
const GATE_COLS = { green: new THREE.Color('#3d5a3a'), steel: new THREE.Color('#a8acaa') };
// dirt tire ruts from his photos, laid along the shoulders and up every driveway
const rutMats = ['ground-ruts-a', 'ground-ruts-b'].map(f => { const m = STD({ transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); TL.load('art/photo/' + f + '.webp', t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; m.map = t; m.needsUpdate = true; }); return m; });
const RUTS = rutMats.map(m => { const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m, 1500); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.renderOrder = 1; scene.add(im); return im; });
// power poles and wires along every road
const POLE = new THREE.InstancedMesh(mergeGeometries([new THREE.CylinderGeometry(0.11, 0.15, 9.2, 8).translate(0, 4.6, 0), new THREE.BoxGeometry(1.7, 0.1, 0.1).translate(0, 8.6, 0)]), STD({ map: texBark, color: 0x6e6256, roughness: 0.95 }), 1200);
POLE.count = 0; POLE.frustumCulled = false; POLE.castShadow = true; scene.add(POLE);
// basalt boulders along the shoulders: lumpy rock with the real basalt photo on it
const boulderGeo = (() => {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + 0.2 * Math.sin(x * 3.1 + z * 2.3) + 0.14 * Math.sin(y * 4.7 + x * 1.9) + 0.08 * Math.sin(z * 9 + y * 7); p.setXYZ(i, x * n * 1.15, Math.max(-0.35, y) * n * 0.7, z * n); }
  g.computeVertexNormals(); return g;
})();
const boulderMat = STD({ color: 0x77736e, roughness: 0.97 });
TL.load('art/tex/gravel_diff.jpg', t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); t.anisotropy = ANISO; boulderMat.map = t; boulderMat.needsUpdate = true; });
const BOULDER = new THREE.InstancedMesh(boulderGeo, boulderMat, 3000);
BOULDER.count = 0; BOULDER.frustumCulled = false; BOULDER.castShadow = true; BOULDER.receiveShadow = true; scene.add(BOULDER);
const wireMat = new THREE.LineBasicMaterial({ color: 0x1c1c1c });
let WIRES = null;
const CARS = CAR_FILES.map(([f, asp]) => { const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(asp, 1).translate(0, 0.5, 0), spriteMat('art/photo/' + f + '.webp'), 300); im.count = 0; im.frustumCulled = false; scene.add(im); return im; });
// photo walls stand parallel to the lane: near = uluhe banks off the Kilauea Iki trail, far = ohia forest on Crater Rim Drive and Volcano
// his own Eden Roc roadside photos (art/photo, yours): [file, height/width, size, weight]
const WALL_FILES = {
  near: [['wall-eden-ginger-low', 313 / 768, 1.15, 3], ['wall-eden-ginger-b', 357 / 355, 1, 2], ['wall-eden-ginger', 513 / 768, 1.4, 2], ['wall-eden-uluhe', 362 / 355, 1, 2], ['wall-eden-ohia-grass', 305 / 358, 1.25, 1]],
  far: [['wall-eden-ohia', 395 / 358, 1, 2], ['wall-eden-tallgrass', 380 / 355, 1, 1], ['wall-eden-ohia-c', 327 / 149, 0.5, 1], ['wall-eden-ginger', 513 / 768, 1.6, 1]],
};
const WALLS = { near: [], far: [] }, WALL_CAP = { near: 1600, far: 900 };
const WALL_PICK = {};
for (const k in WALL_FILES) { WALL_PICK[k] = []; WALL_FILES[k].forEach(([, , , wt], j) => { for (let n = 0; n < wt; n++) WALL_PICK[k].push(j); }); }
for (const k in WALL_FILES) for (const [f, asp, mul] of WALL_FILES[k]) {
  const m = nearFade(new THREE.MeshBasicMaterial({ color: k === 'near' ? 0xdfe6d6 : 0xc4d0bb, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide }));
  TL.load('art/photo/' + f + '.webp', t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; m.map = t; m.needsUpdate = true; });
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(mul, mul * asp).translate(0, mul * asp / 2, 0), m, WALL_CAP[k]);
  im.count = 0; im.frustumCulled = false; scene.add(im); WALLS[k].push(im);
}
// pothole: dark wet basalt mud with a broken rim
const texHole = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  gr.addColorStop(0, 'rgba(14,13,12,0.98)'); gr.addColorStop(0.55, 'rgba(22,20,18,0.96)'); gr.addColorStop(0.82, 'rgba(48,45,41,0.8)'); gr.addColorStop(1, 'rgba(60,57,52,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 70; i++) { const a = rand() * 6.283, r = 38 + rand() * 20; g.fillStyle = `rgba(${40 + rand() * 50},${38 + rand() * 46},${36 + rand() * 40},${0.5 + rand() * 0.5})`; g.beginPath(); g.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 1.5 + rand() * 3.5, 0, 6.283); g.fill(); }
  g.fillStyle = 'rgba(70,80,84,0.16)'; g.beginPath(); g.ellipse(58, 56, 14, 7, -0.4, 0, 6.283); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const HOLES = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), STD({ map: texHole, transparent: true, depthWrite: false, roughness: 0.55, envMapIntensity: 0.35, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 6000);
HOLES.count = 0; HOLES.frustumCulled = false; HOLES.receiveShadow = true; HOLES.renderOrder = 2; scene.add(HOLES);
const _c = new THREE.Color();
function applySprites(w) {
  const sp = w.sprites || {};
  for (const k in SPRITE_FILES) {
    const arr = sp[k] || [], im = SPR[k], alt = ALT[k]; let n = 0, n2 = 0;
    for (let i = 0; i < arr.length; i += 5) {
      const s = arr[i + 3], f = arr[i + 4], tgt = (alt && (i / 5) % 2 === 1) ? alt : im, ix = tgt === im ? n : n2;
      if (ix >= tgt.instanceMatrix.count) continue;
      _p.set(arr[i], arr[i + 1], arr[i + 2]); _s.set(s * f, s, s); tgt.setMatrixAt(ix, _m.compose(_p, _q.identity(), _s));
      const v = ((arr[i] * 0.37 + arr[i + 2] * 0.61) % 1 + 1) % 1; _c.setRGB(0.84 + 0.2 * v, 0.88 + 0.16 * ((v * 7.3) % 1), 0.8 + 0.14 * v); tgt.setColorAt(ix, _c);
      if (tgt === im) n++; else n2++;
    }
    im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    if (alt) { alt.count = n2; alt.instanceMatrix.needsUpdate = true; if (alt.instanceColor) alt.instanceColor.needsUpdate = true; }
  }
  const wl = w.walls || {};
  for (const k in WALLS) {
    const arr = wl[k] || [], ms = WALLS[k], cnt = ms.map(() => 0);
    for (let i = 0; i < arr.length; i += 7) {
      const pk = WALL_PICK[k], vi = pk[Math.min(pk.length - 1, Math.floor(arr[i + 5] * pk.length))], im = ms[vi];
      if (cnt[vi] >= WALL_CAP[k]) continue;
      const wd = arr[i + 4]; _q.setFromAxisAngle(Y, arr[i + 3]); _p.set(arr[i], arr[i + 1], arr[i + 2]); _s.set(wd * arr[i + 6], wd, wd);
      im.setMatrixAt(cnt[vi]++, _m.compose(_p, _q, _s));
    }
    ms.forEach((im, j) => { im.count = cnt[j]; im.instanceMatrix.needsUpdate = true; });
  }
  const h = w.holes || []; let nh = 0;
  for (let i = 0; i < h.length && nh < 6000; i += 5) { _q.setFromAxisAngle(Y, i * 0.37); _p.set(h[i], h[i + 1], h[i + 2]); const r = h[i + 3] * 0.95; _s.set(r, 1, r * (0.8 + 0.3 * ((i * 0.618) % 1))); HOLES.setMatrixAt(nh++, _m.compose(_p, _q, _s)); }
  HOLES.count = nh; HOLES.instanceMatrix.needsUpdate = true;
}
const PTRUCK_COLS = ['#8a1f1a', '#d8d4c8', '#2c4a6a', '#3b5a3a', '#b88a3a', '#5a5a5c', '#6f2f2a'].map(c => new THREE.Color(c));
const BODY_COLS = ['#e8e2d2', '#b9cdb0', '#d8c7a0', '#a9c4cf', '#cfb7a2', '#efe9dc'].map(c => new THREE.Color(c));
const ROOF_COLS = ['#5f8a63', '#a14b3a', '#9aa0a2', '#6d6a66'].map(c => new THREE.Color(c));
const TANK_COLS = ['#4f6d4c', '#b9ae92', '#3d5a6b'].map(c => new THREE.Color(c));

// ---------- window (near terrain, roads, plants) ----------
let win = null, winMeshes = [], building = null, buildCenter = null;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler(), Y = new THREE.Vector3(0, 1, 0);
function applyWindow(w) {
  winMeshes.forEach(m => { scene.remove(m); m.geometry.dispose(); });
  const tm = new THREE.Mesh(w.terrain, M.terrain), hm = new THREE.Mesh(w.hwy, M.hwy), pm = new THREE.Mesh(w.paved, M.paved), cm = new THREE.Mesh(w.cinder, M.cinder);
  winMeshes = [tm, hm, pm, cm]; [tm, hm, pm, cm].forEach(m => { m.receiveShadow = true; }); scene.add(tm, hm, pm, cm);
  for (const k in plantMeshes) {
    const arr = w.plants[k] || [], n = Math.min(arr.length / 5, CAP[k]);
    plantMeshes[k].forEach(im => {
      for (let i = 0; i < n; i++) {
        const o = i * 5, s = arr[o + 3]; _q.setFromAxisAngle(Y, arr[o + 4]); _p.set(arr[o], arr[o + 1] - 0.15, arr[o + 2]); _s.set(s, s * (0.85 + 0.3 * ((i * 0.618) % 1)), s);
        im.setMatrixAt(i, _m.compose(_p, _q, _s));
      }
      im.count = n; im.instanceMatrix.needsUpdate = true;
    });
  }
  const hs = w.houses.slice(0, 400), c = new THREE.Color();
  hs.forEach((h, i) => {
    const lift = 1.1;
    _q.setFromAxisAngle(Y, h.face);
    _p.set(h.x, h.y + lift, h.z); _s.set(h.w, 2.7, h.d); HP.body.setMatrixAt(i, _m.compose(_p, _q, _s)); HP.body.setColorAt(i, BODY_COLS[i % BODY_COLS.length]);
    _p.set(h.x, h.y + lift + 2.7, h.z); _s.set(h.w * 1.25, h.w * 0.9, h.d * 1.1); HP.roof.setMatrixAt(i, _m.compose(_p, _q, _s)); HP.roof.setColorAt(i, ROOF_COLS[h.roof]);
    _p.set(h.x, h.y - 0.6, h.z); _s.set(h.w, lift + 0.7, h.d); HP.posts.setMatrixAt(i, _m.compose(_p, _q, _s));
    const tx = h.x + Math.cos(h.face) * (h.w / 2 + 3), tz = h.z - Math.sin(h.face) * (h.w / 2 + 3);
    _p.set(tx, h.y - 0.1, tz); _s.set(h.tank ? 1 : 0.001, h.tank ? 1 : 0.001, h.tank ? 1 : 0.001); HP.tank.setMatrixAt(i, _m.compose(_p, _q.identity(), _s)); HP.tank.setColorAt(i, TANK_COLS[i % 3]);
  });
  let nf = 0, nt = 0, ng = 0; const nc = CARS.map(() => 0), ny = YARD.map(() => 0), nr = RUTS.map(() => 0);
  const rut = (j, x, z, yaw, len, wid) => { if (nr[j] >= 1500) return; _q.setFromAxisAngle(Y, yaw); _p.set(x, W.groundY(x, z) + 0.02, z); _s.set(wid, 1, len); RUTS[j].setMatrixAt(nr[j]++, _m.compose(_p, _q, _s)); };
  hs.forEach((h, i) => {
    // the gateway: chain-link gate across the driveway, dirt ruts from the road up to it
    if (ng < 400 && h.gx !== undefined) {
      _q.setFromAxisAngle(Y, Math.atan2(h.nx, h.nz)); _p.set(h.gx, W.groundY(h.gx, h.gz) - 0.05, h.gz); _s.set(1, 1, 1); _m.compose(_p, _q, _s);
      GATE.frame.setMatrixAt(ng, _m); GATE.mesh.setMatrixAt(ng, _m); GATE.frame.setColorAt(ng, GATE_COLS[h.gtype]); GATE.mesh.setColorAt(ng, GATE_COLS[h.gtype]); ng++;
      const mx = (h.rx + h.gx) / 2 - h.nx * 1.2, mz = (h.rz + h.gz) / 2 - h.nz * 1.2;
      rut(i % 2, mx, mz, Math.atan2(h.nx, h.nz) + Math.PI / 2, 4.2, 8.5);
    }
    _q.setFromAxisAngle(Y, h.rh + (h.side > 0 ? -Math.PI / 2 : Math.PI / 2));
    _p.set(h.rx, h.ry - 0.05, h.rz); _s.set(1, 1, 1); HP.mail.setMatrixAt(i, _m.compose(_p, _q, _s)); HP.mail.setColorAt(i, MAIL_COLS[(i * 7) % 4]);
    if (h.fence) for (const sg of [-1, 1]) {
      const d = 7.5 * sg, fx = h.rx + Math.sin(h.rh) * d + Math.sin(h.rh + h.side * Math.PI / 2) * -0.6, fz = h.rz + Math.cos(h.rh) * d + Math.cos(h.rh + h.side * Math.PI / 2) * -0.6;
      _q.setFromAxisAngle(Y, h.rh + Math.PI / 2); _p.set(fx, W.groundY(fx, fz) - 0.1, fz); _s.set(1, 0.85 + 0.3 * ((i * 0.37) % 1), 1);
      HP.fence.setMatrixAt(nf++, _m.compose(_p, _q, _s));
    }
    if (h.truck) {
      _q.setFromAxisAngle(Y, h.face + Math.PI / 2 + ((i * 0.61) % 1 - 0.5) * 0.5); _p.set(h.px, h.py - 0.05, h.pz); _s.set(1, 1, 1); _m.compose(_p, _q, _s);
      HP.ptruck.setMatrixAt(nt, _m); HP.ptire.setMatrixAt(nt, _m); HP.pglass.setMatrixAt(nt, _m); HP.ptruck.setColorAt(nt, PTRUCK_COLS[(i * 5) % PTRUCK_COLS.length]); nt++;
      const ci = (i * 3 + (i >> 2)) % CARS.length, ch = CAR_FILES[ci][2], cf = (i * 0.37) % 1 < 0.5 ? -1 : 1;
      if (nc[ci] < 300) { _p.set(h.px, h.py - 0.12, h.pz); _s.set(ch * cf, ch, ch); CARS[ci].setMatrixAt(nc[ci]++, _m.compose(_p, _q.identity(), _s)); }
    }
    // the boat on its trailer or the old ATV in some yards
    const yr = (i * 0.731 + 0.17) % 1;
    if (yr < 0.32) {
      const yi = yr < 0.18 ? 0 : 1, [, , yh] = YARD_FILES[yi], o = h.w / 2 + (yi ? 4.5 : 6.5);
      const yx = h.x + Math.cos(h.face) * o, yz = h.z - Math.sin(h.face) * o;
      if (ny[yi] < 200) { _p.set(yx, W.groundY(yx, yz) - 0.1, yz); _s.set(yh * (yr < 0.09 || yr > 0.25 ? -1 : 1), yh, yh); YARD[yi].setMatrixAt(ny[yi]++, _m.compose(_p, _q.identity(), _s)); }
    }
  });
  // abandoned cars along the shoulders
  const wr = w.wrecks || [];
  for (let i = 0; i < wr.length; i += 6) { const ci = wr[i + 5] % CARS.length, ch = CAR_FILES[ci][2] * wr[i + 3]; if (nc[ci] >= 300) continue; _p.set(wr[i], wr[i + 1], wr[i + 2]); _s.set(ch * wr[i + 4], ch, ch); CARS[ci].setMatrixAt(nc[ci]++, _m.compose(_p, _q.identity(), _s)); }
  CARS.forEach((im, j) => { im.count = nc[j]; im.instanceMatrix.needsUpdate = true; });
  const bo = w.boulders || []; let nbo = 0;
  for (let i = 0; i < bo.length && nbo < 3000; i += 5) { _q.setFromAxisAngle(Y, bo[i + 4]); _p.set(bo[i], bo[i + 1], bo[i + 2]); const sc = bo[i + 3]; _s.set(sc * 1.2, sc, sc * 0.95); BOULDER.setMatrixAt(nbo++, _m.compose(_p, _q, _s)); }
  BOULDER.count = nbo; BOULDER.instanceMatrix.needsUpdate = true;
  YARD.forEach((im, j) => { im.count = ny[j]; im.instanceMatrix.needsUpdate = true; });
  for (const k in GATE) { GATE[k].count = ng; GATE[k].instanceMatrix.needsUpdate = true; if (GATE[k].instanceColor) GATE[k].instanceColor.needsUpdate = true; }
  // poles, wires, and ruts along the shoulder between poles
  let np = 0; const wv = [];
  for (const run of (w.poles || [])) {
    for (let i = 0; i < run.length; i += 4) {
      if (np < 1200) { _q.setFromAxisAngle(Y, run[i + 3] + Math.PI / 2); _p.set(run[i], run[i + 1] - 0.2, run[i + 2]); _s.set(1, 1, 1); POLE.setMatrixAt(np++, _m.compose(_p, _q, _s)); }
      if (i + 4 < run.length) {
        const ax = run[i], ay = run[i + 1] + 8.6, az = run[i + 2], bx = run[i + 4], by = run[i + 5] + 8.6, bz = run[i + 6];
        const L = Math.hypot(bx - ax, bz - az) || 1, ox = (bz - az) / L * 0.72, oz = -(bx - ax) / L * 0.72;
        for (const s of [-1, 1]) for (let t = 0; t < 8; t++) {
          const t0 = t / 8, t1 = (t + 1) / 8, sag = u => 1.1 * 4 * u * (1 - u);
          wv.push(ax + (bx - ax) * t0 + ox * s, ay + (by - ay) * t0 - sag(t0), az + (bz - az) * t0 + oz * s, ax + (bx - ax) * t1 + ox * s, ay + (by - ay) * t1 - sag(t1), az + (bz - az) * t1 + oz * s);
        }
        // tire ruts in the mowed shoulder below the line
        const mx = (ax + bx) / 2, mz = (az + bz) / 2, rx = mx - ox * 2.6, rz = mz - oz * 2.6;
        if (((i * 0.37 + run[0]) % 1 + 1) % 1 < 0.7 && W.drivewayDist(rx, rz) > 5) rut((i / 4) % 2, rx, rz, Math.atan2(bx - ax, bz - az), 20 + 8 * ((i * 0.61) % 1), 2.4);
      }
    }
  }
  POLE.count = np; POLE.instanceMatrix.needsUpdate = true;
  if (WIRES) { scene.remove(WIRES); WIRES.geometry.dispose(); }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wv, 3));
  WIRES = new THREE.LineSegments(wg, wireMat); WIRES.frustumCulled = false; scene.add(WIRES);
  RUTS.forEach((im, j) => { im.count = nr[j]; im.instanceMatrix.needsUpdate = true; });
  for (const k in HP) { HP[k].count = k === 'fence' ? nf : (k === 'ptruck' || k === 'ptire' || k === 'pglass') ? nt : hs.length; HP[k].instanceMatrix.needsUpdate = true; if (HP[k].instanceColor) HP[k].instanceColor.needsUpdate = true; }
  applySprites(w);
  win = w;
}

// far terrain for the whole map, under the near window
function buildFar() {
  const step = 60, B0 = W.BOUNDS, B = { x0: B0.x0 - 1800, x1: B0.x1 + 1800, z0: B0.z0 - 1800, z1: B0.z1 + 1800 }, nx = Math.round((B.x1 - B.x0) / step) + 1, nz = Math.round((B.z1 - B.z0) / step) + 1;
  const g = new THREE.PlaneGeometry(B.x1 - B.x0, B.z1 - B.z0, nx - 1, nz - 1); g.rotateX(-Math.PI / 2); g.translate((B.x0 + B.x1) / 2, 0, (B.z0 + B.z1) / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i); p.setY(i, W.baseElev(x, z) + 1.6 * W.noise(x / 110, z / 110) - 3.0);
    const t = 0.5 + 0.5 * W.noise(x / 300, z / 300); col.set([0.13 + 0.05 * t, 0.25 + 0.08 * t, 0.11], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, M.far));
}

// ---------- landmarks ----------
const beacon = new THREE.Group();
{
  const col = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 160, 24, 1, true).translate(0, 80, 0), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(9, 0.35, 8, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.85 }));
  ring.position.y = 0.4; beacon.add(col, ring); beacon.userData.ring = ring; scene.add(beacon);
}
// Mantis spaceships: green bug saucers on landing legs. Stand-in shape until there's real Mantis ship art.
const SHIP_MATS = { hull: STD({ color: 0x6f8f3a, metalness: 0.6, roughness: 0.35 }), dark: STD({ color: 0x2c3a1e, metalness: 0.5, roughness: 0.5 }),
  glow: new THREE.MeshBasicMaterial({ color: 0xb8ff5a }), dome: STD({ color: 0x9fe0ff, transparent: true, opacity: 0.55, metalness: 0.2, roughness: 0.1 }) };
function mantisShip() {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.SphereGeometry(3.2, 28, 12), SHIP_MATS.hull); disc.scale.set(1, 0.24, 1); disc.position.y = 2.1;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.18, 8, 36).rotateX(Math.PI / 2), SHIP_MATS.dark); rim.position.y = 2.1;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), SHIP_MATS.dome); dome.position.y = 2.5;
  g.add(disc, rim, dome);
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; const l = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), SHIP_MATS.glow); l.position.set(Math.cos(a) * 2.9, 2.05, Math.sin(a) * 2.9); g.add(l); }
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 + 0.5; const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 2.3, 6), SHIP_MATS.dark); leg.position.set(Math.cos(a) * 1.9, 1.05, Math.sin(a) * 1.9); leg.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); g.add(leg); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  dropIn('models/props/mantis-ship.glb', 6.5, o => { g.clear(); g.add(o); }, true);
  return g;
}
function signBoard(lines, opts, w, h) {
  const g = new THREE.Group(), tex = textTex(lines, opts), mat = STD({ map: tex });
  const board = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), [M.wood, M.wood, M.wood, M.wood, mat, mat]);
  board.position.y = 1.4 + h / 2; g.add(board);
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.4 + h, 0.14), M.wood); p.position.set(sx * (w / 2 - 0.2), (1.4 + h) / 2, -0.1); g.add(p); }
  return g;
}
function fruitPile(color, n, r = 0.11) {
  const g = new THREE.Group(), m = STD({ color }), geo = new THREE.SphereGeometry(r, 8, 6);
  for (let i = 0; i < n; i++) { const s = new THREE.Mesh(geo, m); s.position.set((rand() - .5) * 0.9, r + Math.floor(i / 9) * r * 1.4, (rand() - .5) * 0.45); g.add(s); }
  return g;
}
function cat(color) {
  const g = new THREE.Group(), m = STD({ color });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8).scale(1, 0.85, 1.5), m); body.position.y = 0.16;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), m); head.position.set(0, 0.32, 0.18);
  const e1 = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.08, 4), m); e1.position.set(0.06, 0.43, 0.18);
  const e2 = e1.clone(); e2.position.x = -0.06;
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.35, 5), m); tail.rotation.x = 1.2; tail.position.set(0, 0.16, -0.3);
  g.add(body, head, e1, e2, tail); return g;
}
const LM = {}, LMK = Object.fromEntries(W.LANDMARKS.map(l => [l.id, l]));
const CREWK = Object.fromEntries(W.CREW.map(c => [c.id, c]));
// outfits from the characters repo (art/outfits/list.json, filled by scripts/pull-outfits.py); the old crew art when a character has none
const OUTFITS = await fetch('art/outfits/list.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
const crewSrc = id => OUTFITS && typeof OUTFITS[id] === 'string' ? 'art/outfits/' + OUTFITS[id] : 'art/crew/' + id + '.webp';
const crewImg = {}; W.CREW.forEach(c => { const im = new Image(); im.onerror = () => { if (!im.src.includes('art/crew/')) im.src = 'art/crew/' + c.id + '.webp'; }; im.src = crewSrc(c.id); crewImg[c.id] = im; im.addEventListener('load', () => { if (c.id === 'jessie' || S.riders.includes(c.id)) drawCrewWin(); }); });
function crewFigure(id, hgt = 1.9) { // the fighter art standing in the yard, always facing you
  const mat = new THREE.SpriteMaterial({ map: TL.load(crewSrc(id), t => { t.colorSpace = THREE.SRGBColorSpace; const im = t.image; if (im && im.height) spr.scale.set(hgt * im.width / im.height, hgt, 1); }), transparent: true, alphaTest: 0.08 });
  const spr = new THREE.Sprite(mat); spr.center.set(0.5, 0); spr.scale.set(hgt * 0.58, hgt, 1);
  const g = new THREE.Group(); g.add(spr);
  dropIn('models/crew/' + id + '.glb', 1.85, o => { g.remove(spr); g.add(o); });
  return g;
}
// a floating name tag with the crew member's face, so you know whose truck or gate it is
const tagCache = {};
function nameTag(id, w = 2.6, fixed = false) {
  let tex = tagCache[id];
  if (!tex) {
    const c = CREWK[id], cv = document.createElement('canvas'); cv.width = 320; cv.height = 80; const g = cv.getContext('2d');
    tex = tagCache[id] = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const draw = () => {
      g.clearRect(0, 0, 320, 80); g.fillStyle = 'rgba(10,14,9,.82)'; g.beginPath(); g.roundRect(2, 6, 316, 68, 34); g.fill(); g.lineWidth = 5; g.strokeStyle = c.color; g.stroke();
      const im = crewImg[id]; g.save(); g.beginPath(); g.arc(40, 40, 30, 0, 7); g.fillStyle = c.color; g.fill(); g.clip();
      if (im && im.complete && im.naturalWidth) { const s = 64 / Math.max(im.naturalWidth * 0.62, im.naturalHeight * 0.42); g.drawImage(im, 40 - im.naturalWidth * s / 2, 12, im.naturalWidth * s, im.naturalHeight * s); }
      g.restore(); g.fillStyle = '#fff'; g.font = '900 34px system-ui'; g.textBaseline = 'middle'; g.fillText(c.name, 82, 42); tex.needsUpdate = true;
    };
    draw(); const im = crewImg[id]; if (im && !im.complete) im.addEventListener('load', draw);
  }
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, sizeAttenuation: !fixed })); spr.scale.set(w, w / 4, 1); spr.center.set(0.5, 0);
  return spr;
}
function buildLandmarks() {
  for (const l of W.LANDMARKS) {
    const g = new THREE.Group(), y = W.terrainY(l.x, l.z);
    g.position.set(l.x, y, l.z); g.rotation.y = l.face;
    if (l.kind === 'home') {
      const house = new THREE.Mesh(new THREE.BoxGeometry(9, 3, 7).translate(0, 2.6, -2), STD({ color: 0x8a6a48 }));
      const roof = new THREE.Mesh(roofGeo, STD({ color: 0x2f6a4a })); roof.scale.set(11.5, 8, 8); roof.position.set(0, 4.1, -2);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(4, 2.6, 4).translate(9, 1.9, -6), STD({ color: 0xa07850 }));
      const croof = new THREE.Mesh(roofGeo, STD({ color: 0x8a3b2e })); croof.scale.set(5.4, 4, 4.6); croof.position.set(9, 3.2, -6);
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 3, 20).translate(-8, 1.5, -4), STD({ color: 0x4f6d4c }));
      const sign = signBoard(['FlashTown', 'Fruity Puppy · Mountain View'], { bg: '#ff7a2f', border: '#2b1a10', fg: '#2b1a10' }, 4.4, 1.3); sign.position.set(-2, 0, 9);
      const crates = new THREE.Group();
      for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.45, 0.55), M.wood); c.position.set(3 + (i % 2) * 0.9, 0.23 + Math.floor(i / 2) * 0.46, 6); crates.add(c); }
      const jessie = crewFigure('jessie'); jessie.position.set(2, 0, 7.5);
      g.add(house, roof, cabin, croof, tank, sign, crates, jessie);
      ['#e0893a', '#8a8a8a', '#2b2b2b', '#d8c8a8', '#a86a3a'].forEach((c, i) => { const k = cat(c); k.position.set(-4 + i * 1.6, 0, 5 + (i % 2)); k.rotation.y = i; g.add(k); });
    } else if (l.kind === 'post' || l.kind === 'market') {
      const post = l.kind === 'post';
      const bb = signBoard(post ? ['POST OFFICE RUN', 'Mountain View, this way up Kopua Rd'] : ['SATURDAY MARKET RUN', 'Hilo Coffee Mill, this way up Kopua'],
        post ? { bg: '#1d3f7a', border: '#ffffff', size: 52 } : { bg: '#2f6b3a', border: '#ffffff', size: 52 }, 6.4, 1.8);
      bb.scale.setScalar(1.4); g.add(bb);
      const van = new THREE.Group(); van.position.set(0, 0, -7); van.rotation.y = Math.PI / 2;
      const vb = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.1, 2).translate(0, 1.45, 0), STD({ color: post ? 0xf3efe4 : 0x3a6b3f }));
      const vc = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 1.9).translate(2.8, 1.1, 0), STD({ color: post ? 0x1d3f7a : 0x2a4a2c }));
      van.add(vb, vc);
      for (const [a, b2] of [[-1.5, 1], [1.5, 1], [-1.5, -1], [1.5, -1], [2.8, 1], [2.8, -1]].slice(0, 4)) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 12).rotateX(Math.PI / 2), M.post); w.position.set(a, 0.4, b2); van.add(w); }
      g.add(van);
      for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 8).translate(0, 0.3, 0), STD({ color: 0xff6a1a })); c.position.set(-3 + i * 2, 0, 3); g.add(c); }
    } else if (l.kind === 'safe') {
      const c = CREWK[l.crew], col = new THREE.Color(c.color);
      const house = new THREE.Mesh(new THREE.BoxGeometry(8, 3, 6.5).translate(0, 2.4, -2), STD({ color: col.clone().lerp(new THREE.Color(0x3a3228), 0.72) }));
      const roof = new THREE.Mesh(roofGeo, STD({ color: col })); roof.scale.set(10.5, 7, 7.6); roof.position.set(0, 3.9, -2);
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.1, 0.08).translate(0, 1.95, 1.27), STD({ color: 0x1a1410 }));
      const lanai = new THREE.Mesh(new THREE.BoxGeometry(8, 0.2, 2.4).translate(0, 0.9, 2.4), M.wood);
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 2.6, 18).translate(6.4, 1.3, -3), STD({ color: 0x4f6d4c }));
      const sign = signBoard([c.name.toUpperCase(), 'safe house'], { bg: '#14110d', fg: c.color, border: c.color, size: 56 }, 3.6, 1.1); sign.position.set(-3.2, 0, 7.5);
      const fig = crewFigure(c.id, 2.2); fig.position.set(2.4, 0, 9.2);
      const tag = nameTag(c.id, 3.2); tag.position.set(2.4, 2.75, 9.2); fig.userData.tag = tag; g.add(tag);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: col })); lamp.position.set(0.9, 3, 1.4);
      g.add(house, roof, door, lanai, tank, sign, fig, lamp); g.userData.crewBits = [fig, tag, sign, lamp];
      if (l.crew === 'mantis') for (const [x, z, sc, ry] of [[9, 2.5, 1, 0.3], [-9.5, 0.5, 0.8, 1.1], [4, -16, 1.3, 2], [-8, -24, 1.1, 0.7], [11, -31, 1.4, 1.6], [-2, -38, 1.2, 2.6]]) {
        const ship = mantisShip(); ship.position.set(x, 0, z); ship.scale.setScalar(sc); ship.rotation.y = ry; g.add(ship);
      }
    } else {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 1.8).translate(0, 2.2, 0), STD({ color: 0x6e5a40 }));
      const table = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 1).translate(0, 0.9, 0), M.wood);
      for (const [a, b2] of [[-1.1, -0.7], [1.1, -0.7], [-1.1, 0.7], [1.1, 0.7]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 0.08).translate(0, 1.1, 0), M.wood); leg.position.set(a, 0, b2); g.add(leg); }
      const fp = fruitPile(l.color, 18, l.fruit === 'avocado' ? 0.13 : 0.1); fp.position.set(0, 0.94, 0);
      const sign = signBoard([l.label], { bg: '#f4ead2', fg: '#3a2a1a', border: l.color, size: 56 }, 2.4, 0.6); sign.position.set(1.8, 0, 1.2); sign.rotation.y = -0.3;
      g.add(roof, table, fp, sign);
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(g); LM[l.id] = { ...l, group: g };
  }
}
// green street-name signs at real road ends
const signTexCache = new Map();
function buildStreetSigns() {
  const pole = new THREE.CylinderGeometry(0.05, 0.05, 2.8, 6).translate(0, 1.4, 0), plate = new THREE.BoxGeometry(1.9, 0.38, 0.04);
  const seen = new Set();
  W.roads.forEach(r => {
    if (!r.name || r.type === 'P') return;
    for (const end of [r.pts[0], r.pts[r.pts.length - 1]]) {
      const key = r.name + Math.round(end.x / 30) + ',' + Math.round(end.z / 30); if (seen.has(key)) continue; seen.add(key);
      if (end.x < W.BOUNDS.x0 || end.x > W.BOUNDS.x1 || end.z < W.BOUNDS.z0 || end.z > W.BOUNDS.z1) continue;
      let tex = signTexCache.get(r.name); if (!tex) signTexCache.set(r.name, tex = textTex([r.name.replace(' Street', ' St').replace(' Avenue', ' Ave').replace(' Road', ' Rd')], { w: 512, h: 104, bg: '#1d6b3c', border: '#ffffff', size: 60 }));
      const other = end === r.pts[0] ? r.pts[1] : r.pts[r.pts.length - 2], dx = other.x - end.x, dz = other.z - end.z, L = Math.hypot(dx, dz) || 1;
      const sx = end.x + dx / L * 6 + (-dz / L) * (r.w / 2 + 1.6), sz = end.z + dz / L * 6 + (dx / L) * (r.w / 2 + 1.6);
      const g = new THREE.Group(), mat = STD({ map: tex });
      g.add(new THREE.Mesh(pole, M.post)); const p = new THREE.Mesh(plate, [M.post, M.post, M.post, M.post, mat, mat]); p.position.y = 2.65; g.add(p);
      g.position.set(sx, W.terrainY(sx, sz), sz); g.rotation.y = Math.atan2(dx, dz) + Math.PI / 2; scene.add(g);
    }
  });
}

// ---------- the truck ----------
const truck = new THREE.Group(); truck.rotation.order = 'YXZ';
const body = new THREE.Group(); truck.add(body);
// paint from a real photo: rusty white panel off an old Puna-style pickup (art/photo/truck-paint.webp), tailgate from another
const paint = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.15, clearcoat: 0.2, clearcoatRoughness: 0.5, envMapIntensity: 0.6 });
TL.load('art/photo/truck-paint.webp', t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.repeat.set(1 / 2.6, 1 / 0.8); t.offset.set(0.5, -0.6); t.anisotropy = ANISO; paint.map = t; paint.needsUpdate = true; });
const tailPaint = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.1 });
TL.load('art/photo/truck-tailgate.webp', t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; tailPaint.map = t; tailPaint.needsUpdate = true; });
const rust = new THREE.MeshStandardMaterial({ color: 0x7a4a2a, roughness: 0.9 });
const black = new THREE.MeshStandardMaterial({ color: 0x1b1c1d, roughness: 0.8 });
const chrome = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.25, metalness: 0.9 });
const glass = new THREE.MeshPhysicalMaterial({ color: 0x1b262c, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.82, clearcoat: 1 });
const add = (geo, mat, x, y, z, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
const trim = new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.55, metalness: 0.2 });
const roofPaint = new THREE.MeshPhysicalMaterial({ color: 0xece8dc, roughness: 0.4, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.15 });
// side profile of a Puna farm pickup, extruded across the width with rounded edges (x forward, y up)
function sideShape(pts, arcs) {
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) { const p = pts[i]; if (p === 'arc') { const a = arcs.shift(); s.absarc(a[0], a[1], a[2], Math.PI, 0, true); } else s.lineTo(p[0], p[1]); }
  return s;
}
function extrudeSide(shape, width, bevel) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 14 });
  g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-Math.PI / 2); g.computeVertexNormals(); return g;
}
// cab and hood, with the front wheel arch cut out
add(extrudeSide(sideShape([[-0.62, 0.52], [1.02, 0.52], 'arc', [2.5, 0.52], [2.6, 0.86], [2.52, 1.16], [1.25, 1.3], [-0.62, 1.32]], [[1.55, 0.5, 0.53]]), 1.9, 0.07), paint, 0, 0, 0);
// greenhouse: pillars and roof in white, glass set just inside
add(extrudeSide(sideShape([[-0.6, 1.3], [1.22, 1.3], [0.52, 1.96], [-0.44, 1.98], [-0.6, 1.3]], []), 1.78, 0.05), roofPaint, 0, 0, 0);
add(extrudeSide(sideShape([[-0.5, 1.37], [1.08, 1.37], [0.5, 1.9], [-0.38, 1.92], [-0.5, 1.37]], []), 1.84, 0.01), glass, 0, 0, 0);
add(extrudeSide(sideShape([[-0.67, 1.37], [1.27, 1.34], [0.56, 1.94], [-0.51, 1.94], [-0.67, 1.37]], []), 1.6, 0.01), glass, 0, 0, 0);
// bed: two side panels with the rear arch, floor, front wall, tailgate
const bedSide = extrudeSide(sideShape([[-2.6, 0.55], [-2.06, 0.55], 'arc', [-0.62, 0.55], [-0.62, 1.26], [-2.6, 1.26]], [[-1.55, 0.53, 0.53]]), 0.1, 0.03);
add(bedSide, paint, 0.9, 0, 0); add(bedSide, paint, -0.9, 0, 0);
add(new THREE.BoxGeometry(1.74, 0.08, 1.96), trim, 0, 0.74, -1.6);                       // bed liner
add(new RoundedBoxGeometry(1.9, 0.62, 0.08, 2, 0.03), tailPaint, 0, 0.95, -2.57);        // tailgate (photo)
add(new THREE.BoxGeometry(1.76, 0.05, 0.05), chrome, 0, 1.27, -2.57);
for (const x of [0.9, -0.9]) add(new THREE.BoxGeometry(0.12, 0.04, 1.98), trim, x, 1.28, -1.6); // rail caps
// bumpers, grille, lights
add(new RoundedBoxGeometry(2.02, 0.22, 0.26, 3, 0.08), chrome, 0, 0.62, 2.58);
add(new RoundedBoxGeometry(1.98, 0.18, 0.22, 3, 0.06), trim, 0, 0.62, -2.68);
add(new RoundedBoxGeometry(1.36, 0.34, 0.06, 2, 0.02), trim, 0, 0.98, 2.6);
for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(1.24, 0.025, 0.03), chrome, 0, 0.88 + i * 0.065, 2.635);
const headMat = new THREE.MeshStandardMaterial({ color: 0xfff8e0, emissive: 0xfff0c0, emissiveIntensity: 0.9, roughness: 0.1 });
for (const x of [0.76, -0.76]) { add(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 20).rotateX(Math.PI / 2), chrome, x, 0.99, 2.6); add(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 20).rotateX(Math.PI / 2), headMat, x, 0.99, 2.62); }
const tailMat = new THREE.MeshStandardMaterial({ color: 0xb01212, emissive: 0x700000, roughness: 0.25 });
for (const x of [0.88, -0.88]) add(new RoundedBoxGeometry(0.1, 0.34, 0.06, 2, 0.02), tailMat, x, 1.02, -2.62);
// mirrors, door seams, handles, steps
for (const sd of [1, -1]) {
  const arm = add(new THREE.BoxGeometry(0.22, 0.04, 0.04), trim, sd * 1.02, 1.4, 1.08); arm.rotation.y = sd * 0.2;
  add(new RoundedBoxGeometry(0.06, 0.2, 0.28, 2, 0.02), trim, sd * 1.12, 1.46, 1.05);
  add(new THREE.BoxGeometry(0.012, 0.74, 0.012), trim, sd * 0.955, 0.92, -0.5);
  add(new THREE.BoxGeometry(0.012, 0.74, 0.012), trim, sd * 0.955, 0.92, 0.98);
  add(new THREE.BoxGeometry(0.02, 0.04, 0.16), chrome, sd * 0.965, 1.16, -0.32);
  add(new THREE.BoxGeometry(0.16, 0.05, 1.3), trim, sd * 0.98, 0.46, 0.25);
  add(new THREE.BoxGeometry(0.03, 0.34, 0.3), trim, sd * 0.86, 0.38, -2.25); // mud flaps
}
// red cinder dust along the lower body
const dust = new THREE.MeshStandardMaterial({ color: 0x7a4a34, roughness: 1, transparent: true, opacity: 0.45, depthWrite: false });
for (const sd of [1, -1]) add(new THREE.PlaneGeometry(5.1, 0.22).rotateY(sd * Math.PI / 2), dust, sd * 0.962, 0.64, 0);
const roll = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.045, 8, 24, Math.PI), chrome); roll.position.set(0, 1.27, -0.82); body.add(roll);
// interior meshes (hidden in hood cam, where the 2D cockpit takes over)
const interior = [];
interior.push(add(new THREE.BoxGeometry(1.7, 0.3, 0.35), new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 0.9 }), 0, 1.3, 0.85));
const wheelMesh = add(new THREE.TorusGeometry(0.19, 0.025, 6, 20), black, 0.42, 1.42, 0.55); wheelMesh.rotation.x = -0.45; interior.push(wheelMesh);
interior.push(add(new THREE.BoxGeometry(0.55, 0.5, 0.12), new THREE.MeshStandardMaterial({ color: 0x5a4632 }), 0.42, 1.25, -0.35));
interior.push(add(new THREE.BoxGeometry(0.55, 0.5, 0.12), new THREE.MeshStandardMaterial({ color: 0x5a4632 }), -0.42, 1.25, -0.35));
const eye = new THREE.Object3D(); eye.position.set(0, 1.86, 1.3); eye.rotation.set(0.05, Math.PI, 0); body.add(eye);
// wheels: mud terrain tires with a tread texture, six-spoke steel rims
const texTread = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#2c2c2c'; for (let x = 0; x < w; x += 16) { g.fillRect(x, 4, 9, h / 2 - 8); g.fillRect(x + 8, h / 2 + 4, 9, h / 2 - 8); } });
const tireMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: texTread, roughness: 0.95 });
const wheels = [];
const tireGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.34, 28, 1, true).rotateZ(Math.PI / 2), sideGeo = new THREE.TorusGeometry(0.36, 0.09, 10, 28).rotateY(Math.PI / 2);
const rimGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.3, 24).rotateZ(Math.PI / 2), hubGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.34, 12).rotateZ(Math.PI / 2);
const rimMat = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.35, metalness: 0.7 });
for (const [x, z] of [[0.86, 1.55], [-0.86, 1.55], [0.86, -1.55], [-0.86, -1.55]]) {
  const pivot = new THREE.Group(); pivot.position.set(x, 0.45, z); truck.add(pivot);
  const spin = new THREE.Group(); pivot.add(spin);
  spin.add(new THREE.Mesh(tireGeo, tireMat));
  for (const sx of [0.15, -0.15]) { const sw = new THREE.Mesh(sideGeo, black); sw.position.x = sx; spin.add(sw); }
  spin.add(new THREE.Mesh(rimGeo, rimMat)); spin.add(new THREE.Mesh(hubGeo, chrome));
  for (let k = 0; k < 6; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.06), trim); sp.position.x = Math.sign(x) * 0.16; sp.rotation.x = k / 6 * Math.PI; spin.add(sp); }
  wheels.push({ pivot, spin, x, z });
}
const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTex(64, 128, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.save(); g.scale(1, 2); g.fillRect(0, 0, w, h / 2); g.restore(); }, false), transparent: true, depthWrite: false }));
scene.add(blob); scene.add(truck);
// Drop models/cars/jessie.glb in to replace the jungle truck (about 5.3 m long, nose toward +z).
let glbTruck = false;
let glbWheels = [];
dropIn('models/cars/jessie.glb', 5.3, o => { glbTruck = true; body.visible = false; wheels.forEach(w => w.pivot.visible = false); truck.add(o);
  glbWheels = ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'].map(n => o.getObjectByName(n)).filter(Boolean); glbWheels.forEach(w => { w.rotation.order = 'YXZ'; }); }, true);
// in the chase view you always see the truck from behind, so it's a real photo: a 1983 Jeep J-10 tailgate (art/photo/CREDITS.md)
const rearMat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, color: 0xe6e2da });
TL.load('art/photo/truck-rear.webp', t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; rearMat.map = t; rearMat.needsUpdate = true; });
const REAR_W = 2.45, REAR_H = REAR_W * 422 / 768 * 1.35;
const rearPhoto = new THREE.Mesh(new THREE.PlaneGeometry(REAR_W, REAR_H), rearMat);
const REAR_Y = 0.28 + REAR_H / 2; rearPhoto.position.set(0, REAR_Y, -2.7); rearPhoto.rotation.set(-0.28, Math.PI, 0); rearPhoto.visible = false; truck.add(rearPhoto);
truck.traverse(o => { if (o.isMesh && o.material !== glass) { o.castShadow = true; o.receiveShadow = true; } });
// cargo in the bed
const cargoGroup = new THREE.Group(); body.add(cargoGroup);
const jarMat = new THREE.MeshStandardMaterial({ color: 0xffb347, roughness: 0.2, transparent: true, opacity: 0.85 }), lidMat = new THREE.MeshStandardMaterial({ color: 0xff5f8a, roughness: 0.5 });
const jarGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.22, 12), lidGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.05, 12);
function setCargo(kind, n, color) {
  cargoGroup.clear(); cargoGroup.userData.items = [];
  if (!kind) return;
  if (kind === 'jars') {
    const crate = add(new THREE.BoxGeometry(1.1, 0.3, 0.85), M.wood, 0, 0.93, -1.5, cargoGroup);
    for (let i = 0; i < n; i++) {
      const j = new THREE.Group(), x = -0.42 + (i % 4) * 0.28, z = -1.75 + Math.floor(i / 4) * 0.26;
      j.add(new THREE.Mesh(jarGeo, jarMat)); const l = new THREE.Mesh(lidGeo, lidMat); l.position.y = 0.13; j.add(l);
      j.position.set(x, 1.2, z); cargoGroup.add(j); cargoGroup.userData.items.push(j);
    }
  } else {
    for (let c = 0; c < 3; c++) {
      const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.32, 0.45), M.wood));
      const fp = fruitPile(color, 10, 0.08); fp.scale.set(0.6, 1, 0.8); fp.position.y = 0.1; g.add(fp);
      g.position.set(-0.55 + c * 0.55, 0.95, -1.5 + (c % 2) * 0.3); cargoGroup.add(g); cargoGroup.userData.items.push(g);
    }
  }
}


// ================= NIGHT DRIVER SKELETON: HUD, cockpit, controls, gearbox =================
const dash = $('dash'), ctx = dash.getContext('2d');
let VW = 0, VH = 0, DPR = 1;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
const rnd = (a, b) => a + Math.random() * (b - a);
const GEAR_TOP = W.GEAR_TOP, MPH_PER_UNIT = 52;
const _cw = document.createElement('style'); _cw.textContent = `#crewWin{position:absolute;left:10px;top:calc(max(8px,env(safe-area-inset-top)) + 112px);z-index:3;background:rgba(8,12,8,.78);border:1px solid rgba(251,191,36,.55);border-radius:12px;padding:5px 7px;display:flex;flex-direction:column;gap:3px;pointer-events:auto;cursor:pointer;max-width:118px}#crewWin b{font:900 9px system-ui;letter-spacing:.12em;color:#fde68a}#crewWin span{display:flex;align-items:center;gap:6px;border-left:3px solid;padding-left:4px;border-radius:4px;transition:background .2s}#crewWin span.talk{background:rgba(253,230,138,.25)}#crewWin i{width:24px;height:24px;border-radius:50%;background:center 15%/cover no-repeat;flex:none;font:900 13px system-ui;color:#10170f;display:flex;align-items:center;justify-content:center;font-style:normal}#crewWin em{font:800 11px system-ui;color:#fff;font-style:normal}#crewWin small{font:800 8px system-ui;color:#a8a28f}#crewWin b.back{margin-top:3px;color:#f9a8d4;line-height:1.3}#crewWin u{display:block;height:4px;border-radius:2px;background:#f472b6;text-decoration:none;min-width:2px}body.cine #crewWin,body.fight #crewWin{opacity:0}`; document.head.appendChild(_cw);
// ---- the screen, stripped down: chapter on top, map, crew window, and big buttons for what you use ----
const _lean = document.createElement('style'); _lean.textContent = `#smooth,#cargo,#wallet,#view,#rain{display:none!important}#road{display:none}#road.show{display:block}#hud{justify-content:center}
#ipo{transition:opacity .5s}#ipo.quiet{opacity:0}
.bigctl{position:absolute;z-index:21;border:2px solid;border-radius:16px;font:900 15px system-ui;letter-spacing:.05em;padding:0;box-shadow:0 4px 14px rgba(0,0,0,.6);touch-action:none;user-select:none;-webkit-user-select:none}
#camBtn{border-color:#7dd3fc;background:linear-gradient(180deg,rgba(8,30,44,.92),rgba(4,8,12,.95));color:#bae6fd}
#fightBtn{border-color:#f87171;background:linear-gradient(180deg,rgba(60,10,10,.92),rgba(14,4,4,.95));color:#fecaca}#fightBtn.ready{background:linear-gradient(180deg,#dc2626,#7f1d1d);color:#fff;border-color:#fecaca}
body.fight .bigctl,body.cine .bigctl{display:none}
#crewWin span{padding-left:3px}#crewWin em{font-size:10px;display:none}#crewWin span.talk em{display:inline}#crewWin{max-width:96px!important}#crewWin i{width:22px!important;height:22px!important}`; document.head.appendChild(_lean);
const camBtn = document.createElement('button'), fightBtn = document.createElement('button');
camBtn.id = 'camBtn'; camBtn.className = 'bigctl'; fightBtn.id = 'fightBtn'; fightBtn.className = 'bigctl'; fightBtn.textContent = 'FIGHT';
document.body.append(camBtn, fightBtn); camBtn.hidden = fightBtn.hidden = true;
for (const b of [camBtn, fightBtn]) b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); });
camBtn.addEventListener('click', e => { e.stopPropagation(); cycleCam(); });
fightBtn.addEventListener('click', e => { e.stopPropagation(); fightNearest(); });
function placeCtl(L) {
  const h = 50, y = L.dashTop - h - 8;
  Object.assign(camBtn.style, { left: '10px', width: Math.round(VW * 0.27) + 'px', top: y + 'px', height: h + 'px' });
  Object.assign(fightBtn.style, { left: L.revX + 'px', width: (L.revW + L.brakeW + 5) + 'px', top: y + 'px', height: h + 'px' });
}
// FIGHT: pick a fight with whoever is closest, a crew truck or the dark truck
let fightTarget = null;
function nearestFoe() {
  let best = null, bd = 70;
  for (const c of TRAFFIC) { if (!c.run || S.riders.includes(c.who)) continue; const d = Math.hypot(c.run.x - T.x, c.run.z - T.z); if (d < bd) { bd = d; best = { car: c, who: c.who }; } }
  for (const g of GHOSTS) { if (g.x === undefined) continue; const d = Math.hypot(g.x - T.x, g.z - T.z); if (d < Math.min(bd, 50)) { bd = d; best = { ghost: g }; } }
  return best;
}
function fightNearest() {
  if (S.mode !== 'drive') return;
  const t = nearestFoe(); if (!t) { dm('Nobody close enough to fight. Pull up on a crew truck or a dark truck.'); return; }
  if (t.ghost) { t.ghost.grace = 30; startFight({ ghost: t.ghost }); return; }
  const c = CREWK[t.who]; startCine('ram', { x: t.car.run.x, z: t.car.run.z, title: 'FIGHT', sub: c.name.toUpperCase(), color: c.color, force: true, then: () => startFight({ who: t.who, car: t.car }) });
}
function updateCtl(dt) {
  const on = S.mode === 'drive'; camBtn.hidden = fightBtn.hidden = !on;
  camBtn.textContent = '🎥 ' + (CAM_NAMES[S.cam] || 'VIEW').replace('VIEW: ', '');
  if (!on) return;
  updateCtl.t = (updateCtl.t || 0) - dt; if (updateCtl.t > 0) return; updateCtl.t = 0.4;
  fightTarget = nearestFoe(); fightBtn.classList.toggle('ready', !!fightTarget);
  fightBtn.textContent = fightTarget ? 'FIGHT ' + (fightTarget.ghost ? 'JACKERS' : CREWK[fightTarget.who].name.split(' ')[0].toUpperCase()) : 'FIGHT';
  // BACK TO ROAD only when you're off it
  $('road').classList.toggle('show', !T.info?.onRoad);
  // the talk box steps back after a few seconds
  const tx = $('ipoText').textContent; if (tx !== updateCtl.last) { updateCtl.last = tx; updateCtl.shown = S.time; }
  $('ipo').classList.toggle('quiet', S.time - (updateCtl.shown || 0) > 7);
}
const TRIM = ['#d4232a', '#fbbf24', '#4ade80']; // lehua red, gold, fern green

const S = { mode: 'title', time: 0, smooth: 0, kdu: 0, walletPulse: 0, shake: 0, kick: 0, flash: 0, cond: 100, cam: 'chase', topH: 150, rain: false, sound: true, cargo: null, deliveries: 0, jobStep: 0, stash: 0, trunk: {}, spotStock: null, tyres: [100, 100, 100, 100], tireRate: [1, 1, 1, 1], car: 100 };
const P = { steer: 0, targetSteer: 0, wheel: 0, gear: 1, rpm: .18, gas: 0, gasTarget: 0, brake: 0, brakeTarget: 0, rev: 0, revTarget: 0 };
try { const sv = JSON.parse(localStorage.getItem('dirty-fruit') || '{}'); S.kdu = sv.kdu ?? 150; S.deliveries = sv.deliveries || 0; S.stash = sv.stash || 0; S.trunk = sv.trunk || {}; S.spotStock = sv.spotStock || null; S.tyres = sv.tyres || [100, 100, 100, 100]; S.tireRate = sv.tireRate || [0, 1, 2, 3].map(() => 0.65 + Math.random() * 0.8); S.car = sv.car ?? 100; S.paint = sv.paint || null; S.riders = (sv.riders || []).slice(0, 2); S.chapter = sv.chapter || 0; S.met = sv.met || []; S.deals = sv.deals || 0; S.dealsAt = sv.dealsAt || 0; S.recovered = sv.recovered || 0; S.recAt = sv.recAt || 0; S.backBought = sv.backBought || 0; S.clues = sv.clues || []; S.path = sv.path || {}; S.mood = sv.mood || {}; S.free = sv.free || null; S.seen = sv.seen || []; } catch (e) { S.kdu = 150; }
S.recovered = S.recovered || 0; S.recAt = S.recAt || 0; S.mstep = S.mstep || 0; S.gig = null; S.backBought = S.backBought || 0; S.clues = S.clues || []; S.path = S.path || {}; S.mood = S.mood || {}; S.seen = S.seen || [];
S.chapter = S.chapter || 0; S.met = S.met || []; S.riders = S.riders || []; S.deals = S.deals || 0; S.dealsAt = S.dealsAt || 0;
function save() { try { localStorage.setItem('dirty-fruit', JSON.stringify({ kdu: S.kdu, deliveries: S.deliveries, paint: S.paint, stash: S.stash, trunk: S.trunk, spotStock: S.spotStock, tyres: S.tyres.map(Math.round), tireRate: S.tireRate, car: Math.round(S.car), riders: S.riders, chapter: S.chapter, met: S.met, deals: S.deals, dealsAt: S.dealsAt, recovered: S.recovered, recAt: S.recAt, backBought: S.backBought, mstep: S.mstep || 0, clues: S.clues, path: S.path, mood: S.mood, free: S.free, seen: S.seen })); } catch (e) { } }
let floaters = [], cleanT = 0, shiftPromptT = 0, shiftCooldown = 0, arrivalBanner = { text: '', sub: '', color: '#4ade80', t: 0 };
const GFX = { drops: Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(2, 6), v: rnd(.02, .08) })) };

function resize() {
  DPR = Math.min(2, devicePixelRatio || 1); VW = innerWidth; VH = innerHeight;
  dash.width = VW * DPR; dash.height = VH * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  renderer.setSize(VW, VH, false); camera.aspect = VW / VH;
  const L = layout(); camera.setViewOffset(VW, VH + L.dashH, 0, L.dashH, VW, VH); camera.updateProjectionMatrix();
  placeMapBtn(L);
}
// The big map: a thumb button sitting right on top of the GAS pad. Tap to open and tap again to close, or hold it open and let go.
function placeMapBtn(L) {
  placeCtl(L);
  const b = document.getElementById('mapBtn'); if (!b) return;
  const h = 50; Object.assign(b.style, { left: L.gasX + 'px', width: L.gasW + 'px', top: (L.dashTop - h - 8) + 'px', height: h + 'px' });
  const w = document.getElementById('mapWrap'); if (w && w.classList.contains('big')) w.style.bottom = (VH - L.dashTop + h + 16) + 'px';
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
  try { const o = AC.createOscillator(), gn = AC.createGain(); o.type = type; o.frequency.value = f; gn.gain.setValueAtTime(g * 0.45, AC.currentTime); gn.gain.exponentialRampToValueAtTime(.001, AC.currentTime + d); o.connect(gn).connect(AC.destination); o.start(); o.stop(AC.currentTime + d); } catch (e) { }
}
function thunk(v) {
  if (!AC || !S.sound) return;
  const s = AC.createBufferSource(); s.buffer = eng.nb; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180 + v * 40; const g = AC.createGain();
  g.gain.setValueAtTime(Math.min(0.22, 0.025 * v), AC.currentTime); g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.18);
  s.connect(f); f.connect(g); g.connect(AC.destination); s.start(); s.stop(AC.currentTime + 0.2);
}
function chime(up = true) { (up ? [660, 880, 1320] : [440, 330, 220]).forEach((f, i) => setTimeout(() => beep(f, .3, 'sine', .12), i * 120)); }
$('sound').onclick = e => { e.stopPropagation(); S.sound = !S.sound; $('sound').textContent = S.sound ? 'SOUND ON' : 'SOUND OFF'; if (AC) (S.sound ? AC.resume() : AC.suspend()); else audioStart(); };

// ---- crew line (Night Driver's Ruch slot, filled by Ipo) ----
// one talk box for everybody: while the storyteller has it, other lines wait and the newest one shows after
let heldLine = null;
let sayHide = 0;
function sayLine(t) { t = String(t).replace(/^🎲 DM: /, '').split(/(?<=[.!?])\s/)[0]; $('ipoText').textContent = t; $('ipo').classList.remove('quiet'); clearTimeout(sayHide); sayHide = setTimeout(() => $('ipo').classList.add('quiet'), 3500); return true; }
// Jan 1: everyone talks out loud now. Ipo and Erv in their own cloned voices, the crew in Speko voices (data/vo.js, art/vo)
let voAudio = null;
function voice(id, text) {
  const n = VO[id] && VO[id][text]; if (n == null || !S.sound || performance.now() < narrUntil) return;
  if (voAudio) voAudio.pause(); const a = new Audio('art/vo/' + id + '/' + n + '.mp3'); a.volume = .95; a.play().catch(() => {}); voAudio = a;
}
const IPO_PAT = [[/stay chasing you fo your load/, 'chase'], [/wen jack \d+ KDU off you/, 'jacked'], [/^Jackers wen get you/, 'jackers'], [/^You wen lose /, 'lost'], [/stay sleeping\. Next!|^Down goes |is done\.$/, 'ko'], [/ran off da|stay lying in da road/, 'won'], [/wen take everyting|wen take all your stuff/, 'robbed'], [/^Word stay out/, 'boom'], [/price wen crash/, 'crash'], [/ almost to /, 'near'], [/wen pull up\. Grab um/, 'pulled'], [/hop out\. Shoots\./, 'hop']];
function ipo(text) { sayLine('Ipo: ' + text); if (VO.ipo && VO.ipo[text] != null) voice('ipo', text); else { const m = IPO_PAT.find(([r]) => r.test(text)); if (m) voice('ipo', VO_PAT[m[1]]); } }
// ---- who's in the truck: a little window with their faces, and the talk in the cab ----
// Jan 1 rule (his words): "lets make a rule about no repeating". Every pick goes through the whole pool, shuffled, before anything
// comes back, never the same one twice in a row, and the order is kept between plays (docs/DESIGN.md, No repeating).
const BAGS = (() => { try { return JSON.parse(localStorage.getItem('jr-bags') || '{}'); } catch (e) { return {}; } })();
let bagSaveT = 0;
const bagKeyOf = x => x && typeof x === 'object' ? (x.id ?? (Array.isArray(x) ? x.map(bagKeyOf).join('+') : JSON.stringify(x))) : String(x);
const bagHash = str => { let h = 5381; for (let i = 0; i < str.length; i++) h = (h * 33 + str.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
function pickL(a, tag = '') {
  if (!a || !a.length) return undefined; if (a.length === 1) return a[0];
  const keys = a.map(bagKeyOf), k = bagHash(tag + '|' + keys.join('\u0001'));
  let b = BAGS[k]; if (!b || !b.q || b.n !== a.length) b = BAGS[k] = { n: a.length, q: [], last: -1 };
  if (!b.q.length) { const q = keys.map((_, i) => i); for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } if (q[0] === b.last) q.push(q.shift()); b.q = q; }
  const i = b.q.shift(); b.last = i;
  clearTimeout(bagSaveT); bagSaveT = setTimeout(() => { try { const ks = Object.keys(BAGS); if (ks.length > 900) ks.slice(0, ks.length - 900).forEach(x => delete BAGS[x]); localStorage.setItem('jr-bags', JSON.stringify(BAGS)); } catch (e) { } }, 1500);
  return a[i];
}
let talkingId = null, talkingT = 0, carTalkT = 12, banterQ = [];
// the storyteller fills the quiet stretches of road now and then
let driveNarrT = 45;
// ---- the storyteller: a porch voice narrating the whole run, with a voiced clip for every line (art/narrator) ----
const narrEl = (() => { const d = document.createElement('div'); d.id = 'narr'; document.body.appendChild(d); const st = document.createElement('style');
  st.textContent = '#ipoText .nb{font:900 10px system-ui;letter-spacing:.06em;color:#fde68a;margin-right:4px}#ipoText .nt{font:italic 600 1em Georgia,serif}#narr{position:fixed;left:50%;top:calc(max(10px,env(safe-area-inset-top)) + 58px);transform:translateX(-50%);width:min(92vw,520px);z-index:12;pointer-events:none;padding:7px 12px 8px;border-radius:12px;background:rgba(0,0,0,.6);color:#f5efe0;font:italic 600 13px/1.35 Georgia,serif;opacity:0;transition:opacity .5s}#narr.on{opacity:1}#narr b{font:900 9px system-ui;letter-spacing:.08em;color:#fde68a;display:block;font-style:normal;margin-bottom:2px}body.fight #narr{display:none}';
  document.head.appendChild(st); return d; })();
let narrAudio = null, narrUntil = 0, narrLast = -99, narrQ = null, narrHide = 0; const narrPicked = {};
function narrate(key, o = {}) {
  const set = NARRATOR[key]; if (!set) return null;
  if (!o.waited && voAudio && !voAudio.paused && !voAudio.ended) { setTimeout(() => narrate(key, { ...o, waited: true }), 2600); return null; } // let the crew finish their line
  if (!o.force && (Math.random() > (o.chance ?? 1) || S.time - narrLast < 25)) return null;
  const busy = performance.now() < narrUntil;
  if (busy && !o.force) return null;
  if (busy && o.force && !o.now) { narrQ = [key, o]; return null; }
  const i = set.indexOf(pickL(set, 'narr:' + key)); narrPicked[key] = i;
  const text = set[i]; narrLast = S.time;
  if (narrAudio) { narrAudio.pause(); narrAudio = null; }
  let dur = 2 + text.length * 0.065;
  if (S.sound) { const a = new Audio('art/narrator/' + key + '-' + i + '.mp3'); a.volume = 1; a.play().catch(() => {}); narrAudio = a; a.onloadedmetadata = () => { if (a.duration) { narrUntil = performance.now() + a.duration * 1000 + 600; clearTimeout(narrHide); narrHide = setTimeout(narrDone, a.duration * 1000 + 1400); } }; }
  narrUntil = performance.now() + dur * 1000;
  // Jan 1: too much writing. The storyteller is voice only now
  clearTimeout(narrHide); narrHide = setTimeout(narrDone, dur * 1000 + 800);
  return text;
}
function narrDone() { narrUntil = 0; if (heldLine) { const t = heldLine; heldLine = null; $('ipoText').textContent = t; } if (narrQ) { const [k, o] = narrQ; narrQ = null; setTimeout(() => narrate(k, { ...o, now: true }), 500); } }
const heardAt = {};
// no repeating: a crew line that played in the last ten minutes stays quiet instead of playing again (some moments only have one line)
function talk(id, line) { if (!line || !CREWK[id]) return; const hk = id + '|' + line; if (heardAt[hk] != null && S.time - heardAt[hk] < 600) return; heardAt[hk] = S.time; voice(id, line); talkingId = id; talkingT = 3.2; drawCrewWin(); }
function dm(text) { sayLine('🎲 DM: ' + text); voice('erv', VO.erv && VO.erv[text] != null ? text : (Object.keys(VO.erv || {}).find(k => text.startsWith(k)) || text)); talkingId = null; drawCrewWin(); }
// somebody in the truck reacts to what just happened (riders first, Jessie when riding alone)
function react(moment, chance = 1) {
  if (Math.random() > chance) return false;
  const pool = S.riders.filter(id => CAR[id] && CAR[id][moment]);
  const id = pool.length ? pickL(pool) : (CAR.jessie[moment] && !S.riders.length && Math.random() < 0.5 ? 'jessie' : null);
  if (!id) return false; talk(id, pickL(CAR[id][moment])); return true;
}
function crewWin() {
  let el = $('crewWin'); if (el) return el;
  el = document.createElement('div'); el.id = 'crewWin'; $('wrap').appendChild(el);
  el.addEventListener('pointerdown', e => { e.stopPropagation(); }); el.addEventListener('click', e => { e.stopPropagation(); openDir(); }); return el;
}
function drawCrewWin() {
  const el = crewWin(), ids = ['jessie', ...S.riders];
  el.innerHTML = `<b>CREW ${ids.length}/3 ▸</b>` + ids.map(id => { const c = CREWK[id], im = crewImg[id], ok = im && im.complete && im.naturalWidth;
    return `<span class="${id === talkingId ? 'talk' : ''}" style="border-color:${c.color}">${ok ? `<i style="background-image:url(${im.src});background-color:${c.color}"></i>` : `<i style="background-color:${c.color}">${c.name[0]}</i>`}<em>${c.name}</em></span>`; }).join('')
    + `<b class="back">STOCK BACK ${S.recovered}/${STOLEN_LB}${S.backBought ? ' +' + S.backBought : ''}</b><u style="width:${Math.min(100, Math.round(100 * S.recovered / STOLEN_LB))}%"></u>`;
}
function updateCarTalk(dt) {
  if (talkingT > 0) { talkingT -= dt; if (talkingT <= 0) { talkingId = null; drawCrewWin(); } }
  if (banterQ.length) { banterQ[0].t -= dt; if (banterQ[0].t <= 0) { const b = banterQ.shift(); const [nm, ...rest] = b.line.split(': '); const id = W.CREW.find(c => c.name === nm)?.id; if (id) talk(id, rest.join(': ')); } return; }
  driveNarrT -= dt; if (driveNarrT <= 0) { driveNarrT = 50 + Math.random() * 40; if (Math.abs(T.v) > 3) narrate('drive', { chance: 0.7 }); }
  carTalkT -= dt; if (carTalkT > 0) return;
  carTalkT = S.riders.length ? 9 + Math.random() * 8 : 22 + Math.random() * 12;
  const inTruck = new Set(['jessie', ...S.riders]);
  const pairs = ALL_BANTER.filter(([a, b]) => inTruck.has(a) && inTruck.has(b) && (a !== 'jessie' || b !== 'jessie'));
  if (pairs.length && Math.random() < 0.6) { const [pa, pb, lines] = pickL(pairs);  banterQ = lines.map((line, i) => ({ line, t: i ? 2.8 : 0 })); return; }
  if (Math.random() < 0.4) { const ids = ['jessie', ...S.riders].filter(id => THEFT_TALK[id]), id = S.riders.length ? pickL(ids.filter(i => i !== 'jessie')) : 'jessie'; if (id && THEFT_TALK[id]) { talk(id, pickL(THEFT_TALK[id])); return; } }
  react('idle');
}

// ---- HUD ----
function updateHud() {
  $('smooth').textContent = 'SMOOTH ' + S.smooth;
  updateTirePill();
  $('cargo').textContent = (() => { const n = trunkCount(S.trunk || {}); return (n ? 'TRUNK ' + n : 'TRUNK EMPTY'); })();
  $('wallet').textContent = 'ON YOU ' + Math.round(S.kdu) + ' KDU · STASH ' + Math.round(S.stash);
}
const TIRE_NAMES = ['front left', 'front right', 'back left', 'back right'];
const hearts = (h, n, per) => { let o = ''; for (let k = 0; k < n; k++) o += h > k * per ? '❤️' : '🤍'; return o; };
function updateTirePill() {
  const el = $('tirePill'); if (!el) return;
  const t = S.tyres.map(h => { const n = Math.ceil(h / 25); return n <= 1 ? (n ? '1💔' : '0💔') : String(n); });
  el.textContent = 'TIRES ' + t.join(' ') + ' · CAR ' + hearts(S.car, 5, 20);
  el.style.display = Math.min(...S.tyres) <= 30 || S.car <= 40 ? '' : 'none'; // only shows when something needs fixing
}
function pushFloater(x, y, text, color, t = 1.25) { floaters.push({ x, y, text, color, t }); }
function addScore(n, x, y, label) { S.smooth += n; if (label) pushFloater(x ?? VW / 2, y ?? VH * .4, label, '#a5f3fc'); updateHud(); }
function showArrival(text, sub, color = '#4ade80', dur = 3, crew = null) { arrivalBanner = { text, sub, color, t: dur, crew }; }

// ---- jobs ----
const STANDS = W.LANDMARKS.filter(l => l.kind === 'stand'), SAFES = W.LANDMARKS.filter(l => l.kind === 'safe');
let job = null;
// ---- the story: a loose run through Eden Roc, meeting the crew a few at a time ----
// Each chapter brings in a few crew. Pull up and deal with each new one, then make a few deals anywhere and the next ones show up.
// The story: somebody cleaned out Ipo's kitchen overnight and sold every Fruity Puppy ingredient all over Eden Roc.
// Nobody will say who. They will sell you your own fruit back, with a challenge first, while the jackers try to take it again.
// Each chapter: meet its crew, then buy back `back` lb of stolen stock and bring it home to Ipo. The thief stays a mystery.
const STORY = [
  { title: 'THE BREAK-IN', crew: ['ipo', 'ryan', 'erv'], back: 6,
    intro: 'Somebody cleaned out Ipo\'s kitchen last night. Every Fruity Puppy ingredient, gone, and already sold all over Eden Roc. Start on your street with Ipo, Ryan and Erv.',
    clue: 'Ipo found the kitchen door unlocked, not broken. Whoever it was had a key, or knew where she hides it.' },
  { title: 'BUYING IT BACK', crew: ['monkey', 'jeff', 'shockbot', 'vidu'], back: 10,
    intro: 'Your fruit is turning up up the ladder. Monkey Jockey, Jeff, ShockBot and Vidu all heard something, and none of them will say who sold it to them.',
    clue: 'Everybody up the ladder got their stock the same morning, before sunrise, out of the back of one truck with no lights on.' },
  { title: 'NOBODY TALKS', crew: ['dia', 'dirtyblakk', 'buffbro', 'tank', 'maxwell'], back: 14,
    intro: 'Somebody is paying people to keep quiet. Dia might know who is against you. Dirty Blakk, Buff Bro, Tank and Maxwell are out there with your stock.',
    clue: 'Dia keeps turning up the same card for you, and she won\'t say which one.' },
  { title: 'FOLLOW THE FRUIT', crew: ['mantis', 'pilot', 'fonk', 'jay', '4waze', 'nonna'], back: 18,
    intro: 'The trail runs out to the far roads. Mantis, the Mystery Drone Pilot, Fonk, Jay, 4Waze and Spaghetti Nonna all ended up with a piece of it.',
    clue: 'The Drone Pilot has footage from the night of the break-in. It shows the truck, not the driver.' },
  { title: 'WHO TOOK IT', crew: ['dinny', 'dave', 'skippy', 'gavin', 'rich'], back: 22,
    intro: 'Down the hill, the last of it. Dinny, Dave, Skippy, Gavin and Rich. Somebody down here knows who started all this.',
    clue: 'You got most of it back. Whoever took it is still out there, and now they know you\'re looking.' },
];
let STOLEN_LB = 0; // set once the place missions are defined
const CH = () => STORY[Math.min(S.chapter, STORY.length - 1)];
// the crew from the first three chapters are around from the start, so you can hire a real crew right away. The story still has you meet them.
const STARTERS = ['ipo', 'ryan', 'erv', 'monkey', 'jeff', 'shockbot', 'vidu', 'dia', 'dirtyblakk', 'buffbro', 'tank'];
function known(id) {
  if (!id || id === 'jessie' || STARTERS.includes(id)) return true;
  for (let c = 0; c <= Math.min(S.chapter, STORY.length - 1); c++) if (STORY[c].crew.includes(id)) return true;
  return !STORY.some(ch => ch.crew.includes(id)) && S.chapter >= STORY.length - 1;
}
function crewSpot(id) { return TRADE.SPOTS.find(s => s.who === id) || LMK['safe-' + id]; }
function refreshKnown() {
  for (const id in LM) { const l = LM[id], bits = l.group && l.group.userData.crewBits; if (bits && l.crew) for (const b of bits) b.visible = known(l.crew); }
  for (const id of W.CREW.map(c => c.id)) if (id !== 'jessie' && known(id) && !TRAFFIC.some(c => c.who === id) && TRAFFIC.length && TRAFFIC.length < 12) addTraffic(id);
}
// ---- the mission card: one goal at a time, in plain words, with which way to go and how far ----
const ROAD_NUM = Object.fromEntries(Object.entries(ROAD_NUMBERS).map(([k, v]) => [v, k]));
const roadLabel = r => r ? r.replace(' Street', ' St').replace(' Avenue', ' Ave').replace(' Road', ' Rd') + (ROAD_NUM[r] ? ' (Road ' + ROAD_NUM[r] + ')' : '') : '';
function stolenSpot() {
  let best = null, bd = 1e9; for (const s of TRADE.SPOTS) { if (growsOwn(s) || (s.who && !known(s.who))) continue; if (!s.sells.some(i => isStolen(i) && s.stock[i] > 0)) continue; const d = Math.hypot(s.x - T.x, s.z - T.z); if (d < bd) { bd = d; best = s; } }
  return best;
}
// Jan 1: "It's just drive into bushes and then fight." Missions are now places. Each step: drive to a named place, pull in and stop,
// and something happens right there (stock back, jars shipped, KDU paid). No menus, no challenges, no reading.
function chapterSteps(c) {
  const ch = STORY[Math.min(c, STORY.length - 1)], crew = ch.crew.filter(id => id !== 'ipo').slice(0, c === 0 ? 2 : 3), per = Math.max(2, Math.round(ch.back / crew.length));
  const st = [];
  if (c === 0) st.push({ k: 'start', who: 'ipo' });
  crew.forEach(id => st.push({ k: 'get', who: id, lb: per }));
  st.push({ k: 'home', who: 'ipo' });
  st.push({ k: c % 2 ? 'market' : 'post', jars: 4 + c * 2 });
  return st;
}
const PLACE_NAME = { ipo: "Ipo's", ryan: 'Rooster Island', erv: "Erv's", jessie: 'FlashTown' };
function stepPlace(st) {
  if (st.k === 'post' || st.k === 'market') { const l = LMK[st.k], q = l.stop || l; return { x: q.x, z: q.z, name: st.k === 'post' ? 'the post office' : 'the farmers market', at: st.k, color: st.k === 'post' ? '#3b82f6' : '#16a34a' }; }
  const sp = crewSpot(st.who); return { x: sp.x, z: sp.z, name: PLACE_NAME[st.who] || CREWK[st.who].name + "'s", at: 'safe-' + st.who, who: st.who, color: CREWK[st.who].color };
}
STOLEN_LB = STORY.reduce((n, c, i) => n + chapterSteps(i).reduce((m, st) => m + (st.lb || 0), 0), 0);
function curStep() { if (S.chapter >= STORY.length) return null; const st = chapterSteps(S.chapter); return st[Math.min(S.mstep || 0, st.length - 1)]; }
function mission() {
  if (S.gig && S.gig.on) {
    const g = S.gig, sp = g.stage === 'pick' ? g.a : g.b, left = Math.max(0, Math.round(g.until - S.time));
    return { head: 'EDEN ROC GROUP DEAL', step: '', goal: (g.stage === 'pick' ? 'Pick up at ' : 'Drop off at ') + spotName(sp), how: `${g.qty} ${g.item} · ${g.pay} KDU · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, color: '#1877f2', x: sp.x, z: sp.z, to: spotName(sp), chip: '' };
  }
  const st = curStep(); if (!st) return { head: 'EDEN ROC', step: '', goal: 'Work the deals', how: 'Watch for Eden Roc group deals', color: '#fbbf24', x: null, z: null, to: '', chip: '' };
  const pl = stepPlace(st), ch = CH(), head = 'CHAPTER ' + (S.chapter + 1) + ' · ' + ch.title, chip = S.backBought ? S.backBought + ' LB IN THE TRUCK' : '';
  const goal = st.k === 'home' ? "Bring it to Ipo's" : 'Go to ' + pl.name;
  const how = st.k === 'start' ? 'Find out what got taken' : st.k === 'get' ? `Get ${st.lb} lb of Ipo's stock back` : st.k === 'home' ? `${S.backBought} lb of her stock in the truck` : st.k === 'post' ? `Ship ${st.jars} jars of Fruity Puppy` : `Sell ${st.jars} jars of Fruity Puppy`;
  return { head, step: '', goal, how, color: pl.color, x: pl.x, z: pl.z, to: pl.name, chip };
}
const spotName = sp => sp.kind === 'crew' ? (PLACE_NAME[sp.who] || sp.name + "'s") : sp.name.replace("'s place", "'s");
const misEl = (() => { const d = document.createElement('div'); d.id = 'mission'; d.innerHTML = '<div class="h"></div><div class="g"></div><div class="w"></div><div class="d"><i></i><b></b><span></span></div><div class="bar"><u></u><em></em></div>'; return d; })();
{ const st = document.createElement('style'); st.textContent = `#mission{position:absolute;left:10px;right:122px;top:calc(max(6px,env(safe-area-inset-top)) + 2px);z-index:5;pointer-events:none;background:linear-gradient(180deg,rgba(10,14,8,.9),rgba(4,6,4,.9));border:2px solid #fbbf24;border-radius:14px;padding:7px 10px 8px;box-shadow:0 6px 18px rgba(0,0,0,.55);color:#fff}
#mission .h{font:900 9px system-ui;letter-spacing:.12em;color:#fde68a;opacity:.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#mission .g{font:900 17px/1.15 system-ui;margin:2px 0 2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#mission .w{font:700 11px/1.3 system-ui;color:#e8e2cf;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#mission .bar{display:none!important}
#mission .d{display:flex;align-items:center;gap:7px;margin-top:5px}#mission .d i{width:0;height:0;border-left:8px solid transparent;border-right:8px solid transparent;border-bottom:16px solid #4ade80;transition:transform .2s linear}
#mission .d b{font:900 15px system-ui;color:#4ade80}#mission .d span{font:800 10px system-ui;letter-spacing:.06em;color:#bbf7d0;opacity:.85}
#mission .bar{position:relative;height:14px;margin-top:6px;background:rgba(255,255,255,.12);border-radius:7px;overflow:hidden}#mission .bar u{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#f472b6,#fbbf24);text-decoration:none}#mission .bar em{position:absolute;inset:0;font:800 9px/14px system-ui;text-align:center;font-style:normal;letter-spacing:.05em;text-shadow:0 1px 3px #000}
#mission.pulse{animation:misP 1.2s ease-out 2}@keyframes misP{0%{box-shadow:0 0 0 0 rgba(251,191,36,.9)}100%{box-shadow:0 0 0 18px rgba(251,191,36,0)}}
#mission[hidden],body.fight #mission,body.cine #mission{display:none}
#hud{display:none!important}
#ipo{top:var(--capTop,120px)!important;left:10px!important;right:122px!important;padding:0!important;justify-content:flex-start!important}#ipo span{white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;max-width:100%!important}
#tradeSheet .icard .bl,#tradeSheet .said{display:none!important}#ipo{transition:opacity .4s}#ipo.quiet{opacity:0}#cyoa p{font-size:15px!important}#ipo span{font-size:11px!important;text-align:left!important;max-width:none!important;padding:4px 8px!important;border-left-width:3px!important}
#crewWin{left:auto!important;right:10px!important;top:var(--crewTop,260px)!important}
#narr{display:none!important}`; document.head.appendChild(st); }
misEl.hidden = true; $('wrap').appendChild(misEl);
let misKey = '';
function drawMission(force) {
  const m = mission(); misEl.hidden = !m || S.mode === 'title'; if (!m) return;
  const key = m.head + m.goal + m.how + m.chip;
  if (key !== misKey || force) {
    misKey = key; misEl.style.borderColor = m.color;
    misEl.querySelector('.h').textContent = (m.step ? 'MISSION ' + m.step + ' · ' : '') + m.head;
    misEl.querySelector('.g').textContent = m.goal; misEl.querySelector('.w').textContent = m.how;
    const b = misEl.querySelector('.bar'); b.style.display = m.bar ? '' : 'none';
    if (m.bar) { b.querySelector('u').style.width = Math.round(100 * m.bar.now / Math.max(1, m.bar.of)) + '%'; b.querySelector('em').textContent = `${m.bar.now} OF ${m.bar.of} ${m.bar.label.toUpperCase()}`; }
  }
  const d = misEl.querySelector('.d');
  if (m.x == null) d.style.display = 'none';
  else {
    d.style.display = ''; const dist = Math.hypot(m.x - T.x, m.z - T.z), br = Math.atan2(m.x - T.x, m.z - T.z), rel = TOPV() ? Math.PI - br : T.h - br;
    d.querySelector('i').style.transform = `rotate(${rel}rad)`;
    d.querySelector('b').textContent = dist < 25 ? 'YOU\'RE HERE' : dist > 300 ? (dist / 1609).toFixed(1) + ' MI' : Math.round(dist * 3.28) + ' FT';
    d.querySelector('span').textContent = dist < 25 ? 'PULL IN AND STOP' : m.chip;
  }
  // the storyteller and the crew talk sit right under the card; the crew window moves under the map on the right
  const r = misEl.getBoundingClientRect(), side = document.querySelector('.side');
  document.documentElement.style.setProperty('--capTop', Math.round(r.bottom + 6) + 'px');
  if (side) document.documentElement.style.setProperty('--crewTop', Math.round(side.getBoundingClientRect().bottom + 8) + 'px');
}
// the moment a step is done: a big check, a chime and a buzz, then the card flips to the next goal
let doneStamp = null;
function missionDone(title, sub, big) {
  doneStamp = { title, sub, t: big ? 3.4 : 2.6, big }; chime(true); buzz(big ? 160 : 80, 2, [60, 40, 110]);
  misEl.classList.remove('pulse'); void misEl.offsetWidth; misEl.classList.add('pulse'); misKey = '';
}
function drawDoneStamp() {
  if (!doneStamp || doneStamp.t <= 0) return;
  const k = doneStamp.t, a = Math.min(1, k * 2), s = Math.min(1, ((doneStamp.big ? 3.4 : 2.6) - k) * 5), sc = .6 + .4 * s + (s < 1 ? .15 * Math.sin(s * Math.PI) : 0);
  const cy = VH * .42; ctx.save(); ctx.globalAlpha = a; ctx.translate(VW / 2, cy); ctx.scale(sc, sc);
  const w = Math.min(VW - 30, 340); ctx.fillStyle = 'rgba(6,20,8,.9)'; rr(-w / 2, -38, w, 76, 18); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#4ade80'; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#4ade80'; ctx.font = '900 ' + (doneStamp.big ? 26 : 22) + 'px Impact, system-ui'; ctx.fillText('✓ ' + doneStamp.title, 0, -10, w - 20);
  ctx.fillStyle = '#fff'; ctx.font = '800 12px system-ui'; ctx.fillText(doneStamp.sub || '', 0, 17, w - 24); ctx.restore();
}
function nextJob(announce = true) {
  { let n = 0; for (const k in S.trunk || {}) if (isStolen(k)) n += S.trunk[k]; S.backBought = Math.min(S.backBought || 0, n); }
  const st = curStep();
  // lost the stock to jackers on the way home: go get it again
  if (st && st.k === 'home' && !S.backBought) { const all = chapterSteps(S.chapter), i = all.findIndex(x => x.k === 'get'); if (i >= 0) S.mstep = i; }
  const s2 = curStep(), ch = CH();
  if (S.gig && S.gig.on) { const sp = S.gig.stage === 'pick' ? S.gig.a : S.gig.b; job = { kind: 'gig', at: null, crew: sp.who || null, x: sp.x, z: sp.z, mode: 'DEAL' }; }
  else if (s2) { const pl = stepPlace(s2); job = { kind: 'step', k: s2.k, at: pl.at, crew: pl.who || null, x: pl.x, z: pl.z, mode: ch.title }; }
  else job = { kind: 'free', at: null, mode: 'EDEN ROC' };
  $('mode').textContent = job.mode;
  if (announce) { misEl.classList.remove('pulse'); void misEl.offsetWidth; misEl.classList.add('pulse'); }
  misKey = ''; drawMission();
  updateHud();
}
// pulling in: stop in the driveway and the place comes to you
let arrBusy = false, arrCool = 0;
const arrEl = (() => { const d = document.createElement('div'); d.id = 'arrCard'; d.hidden = true; d.innerHTML = '<i></i><div><b></b><p></p><div class="c"></div></div>'; return d; })();
{ const st = document.createElement('style'); st.textContent = `#arrCard{position:absolute;left:50%;transform:translateX(-50%);bottom:var(--arrBot,260px);z-index:9;width:min(92vw,360px);display:flex;gap:10px;align-items:center;background:linear-gradient(180deg,rgba(14,20,10,.95),rgba(4,6,4,.95));border:2px solid #fbbf24;border-radius:16px;padding:9px 11px;box-shadow:0 10px 26px rgba(0,0,0,.6);pointer-events:none;animation:arrIn .35s ease-out}
#arrCard[hidden]{display:none}#arrCard i{width:58px;height:58px;border-radius:50%;flex:none;background:#222 center 15%/cover no-repeat;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font:900 26px system-ui;font-style:normal}
#arrCard b{display:block;font:900 17px system-ui;color:#fde68a}#arrCard p{margin:1px 0 5px;font:italic 600 13px/1.25 Georgia,serif;color:#f5efe0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#arrCard .c{display:flex;gap:5px;flex-wrap:wrap}#arrCard .c span{font:900 12px system-ui;border-radius:999px;padding:3px 9px;background:#14532d;color:#bbf7d0}#arrCard .c span.m{background:#7f1d1d;color:#fecaca}
@keyframes arrIn{from{transform:translateX(-50%) scale(.7);opacity:0}to{transform:translateX(-50%) scale(1);opacity:1}}body.fight #arrCard{display:none}`; document.head.appendChild(st); }
$('wrap').appendChild(arrEl);
let arrHide = 0;
function arriveCard(who, title, line, chips, color) {
  const im = who && crewImg[who], ok = im && im.complete && im.naturalWidth, f = arrEl.querySelector('i');
  f.style.backgroundColor = who && CREWK[who] ? CREWK[who].color : color || '#fbbf24'; f.style.backgroundImage = ok ? `url(${im.src})` : 'none'; f.textContent = ok ? '' : who && CREWK[who] ? CREWK[who].name[0] : (title.includes('POST') ? '✉️' : title.includes('MARKET') ? '🧺' : '📦');
  arrEl.style.borderColor = color || '#fbbf24'; arrEl.querySelector('b').textContent = title; arrEl.querySelector('p').textContent = line || '';
  if (who && line) voice(who, line);
  arrEl.querySelector('.c').innerHTML = chips.map(([t, minus]) => `<span class="${minus ? 'm' : ''}">${t}</span>`).join('');
  document.documentElement.style.setProperty('--arrBot', Math.round(VH - layout().dashTop + 70) + 'px');
  arrEl.hidden = false; arrEl.style.animation = 'none'; void arrEl.offsetWidth; arrEl.style.animation = '';
  clearTimeout(arrHide); arrHide = setTimeout(() => { arrEl.hidden = true; }, 3600);
  chime(true); buzz(70, 2, [50, 40, 90]); S.walletPulse = .5;
}
const GET_LINES = ["Found it in the back. It's yours.", "Don't ask me where it came from.", 'Take it before somebody sees.', 'Some guy sold me this at 5am.', 'Tell Ipo I had nothing to do with it.'];
function checkArrive(dt) {
  arrCool = Math.max(0, arrCool - dt);
  if (arrBusy && !S.cine) arrBusy = false;
  if (S.mode !== 'drive' || S.cine || arrBusy || arrCool > 0 || !job || job.x == null) return;
  if (S.gig && S.gig.on && S.time > S.gig.until) { pushFloater(VW / 2, VH * .42, 'TOO LATE, THE DEAL IS GONE', '#fca5a5', 2.2); S.gig = null; gigT = 70 + Math.random() * 40; nextJob(false); return; }
  if (Math.hypot(job.x - T.x, job.z - T.z) > 17 || Math.abs(T.v) > 3.5) return;
  arrBusy = true; const title = (mission() || {}).to || '';
  startCine('arrive', { x: job.x, z: job.z, title: title.toUpperCase(), sub: '', color: (mission() || {}).color, force: true, then: () => { arrBusy = false; arrCool = 4; doArrive(); } });
}
function doArrive() {
  if (S.gig && S.gig.on) {
    const g = S.gig;
    if (g.stage === 'pick') { g.stage = 'drop'; arriveCard(g.a.who, spotName(g.a).toUpperCase(), 'Loaded. Now get it over there.', [[`+${g.qty} ${g.item.toUpperCase()}`]], '#1877f2'); }
    else { S.kdu += g.pay; arriveCard(g.b.who, spotName(g.b).toUpperCase(), 'Right on time. Here you go.', [[`+${g.pay} KDU`]], '#1877f2'); S.gig = null; gigT = 60 + Math.random() * 40; }
    save(); updateHud(); nextJob(true); return;
  }
  const st = curStep(); if (!st) return;
  if (st.who && !S.met.includes(st.who)) S.met.push(st.who);
  if (st.k === 'start') { arriveCard('ipo', "IPO'S", 'They took everything. Get it back.', [['150 KDU TO BUY IT BACK']], CREWK.ipo.color); narrate('meet', { force: true, noCaption: true }); }
  else if (st.k === 'get') { const cost = Math.min(Math.round(S.kdu), st.lb * 8); S.kdu -= cost; S.backBought += st.lb; { const sp = TRADE.SPOTS.find(x => x.who === st.who), id = (sp && sp.sells.find(isStolen)) || STOLEN[S.chapter % STOLEN.length]; S.trunk[id] = (S.trunk[id] || 0) + st.lb; } moodAdd(st.who, 1); arriveCard(st.who, stepPlace(st).name.toUpperCase(), pickL(GET_LINES), [[`+${st.lb} LB STOCK`], ...(cost ? [[`-${cost} KDU`, true]] : [])], CREWK[st.who].color); narrate('deal', { chance: .5, noCaption: true }); }
  else if (st.k === 'home') { const n = S.backBought, pay = n * 10; S.recovered += n; S.backBought = 0; { let left = n; for (const k in S.trunk) if (isStolen(k) && left > 0) { const t = Math.min(left, S.trunk[k]); S.trunk[k] -= t; left -= t; if (!S.trunk[k]) delete S.trunk[k]; } } S.kdu += pay; arriveCard('ipo', "IPO'S", pickL(["That's ours. I can make a batch.", 'Every pound counts. Thank you.', 'Put it in the cooler, quick.']), [[`+${n} LB BACK`], [`+${pay} KDU`]], CREWK.ipo.color); }
  else { const pay = st.jars * 12; S.kdu += pay; arriveCard(null, st.k === 'post' ? 'POST OFFICE' : 'FARMERS MARKET', st.k === 'post' ? 'Boxed up and shipped.' : 'Sold out by noon.', [[`${st.jars} JARS ${st.k === 'post' ? 'SHIPPED' : 'SOLD'}`], [`+${pay} KDU`]], st.k === 'post' ? '#3b82f6' : '#16a34a'); }
  S.mstep = (S.mstep || 0) + 1;
  if (S.mstep >= chapterSteps(S.chapter).length) { S.mstep = 0; setTimeout(finishChapter, 3800); }
  save(); updateHud(); drawCrewWin(); nextJob(true);
}
function finishChapter() {
  const done = CH(); S.clues.push(S.chapter); S.chapter++; S.free = null; S.recAt = S.recovered; S.dealsAt = S.deals; save();
  missionDone('CHAPTER DONE', done.title, true);
  if (S.chapter < STORY.length) { const ch = CH(); setTimeout(() => storyScene('ch-' + (S.chapter + 1)), 3000); punch('chapter-' + (S.chapter + 1), { title: ch.title, sub: 'NEW CREW ON THE MAP', color: '#fde68a', force: true }); refreshKnown(); nextJob(false); }
  else { refreshKnown(); nextJob(true); setTimeout(() => storyScene('end'), 3000); }
}
// Eden Roc group deals: a post pops up with a place, a price and a timer. Take it and it becomes the goal until it's done or gone.
let gigT = 45, gigOffer = null; const gigUsedA = [], gigUsedB = [];
const gigEl = (() => { const d = document.createElement('div'); d.id = 'gigToast'; d.hidden = true; d.innerHTML = '<div class="t">EDEN ROC GROUP</div><div class="g"></div><div class="w"></div><div class="b"><button data-g="take">TAKE IT</button><button data-g="no">NAH</button></div>'; return d; })();
{ const st = document.createElement('style'); st.textContent = `#gigToast{position:absolute;left:10px;right:122px;top:var(--capTop,120px);z-index:8;background:#f0f4ff;color:#111827;border-left:6px solid #1877f2;border-radius:12px;padding:7px 10px;box-shadow:0 8px 24px rgba(0,0,0,.55)}
#gigToast[hidden],body.fight #gigToast,body.cine #gigToast{display:none}#gigToast .t{font:900 9px system-ui;letter-spacing:.14em;color:#1877f2}#gigToast .g{font:900 15px system-ui;margin:1px 0}#gigToast .w{font:700 11px system-ui;color:#475569}
#gigToast .b{display:flex;gap:6px;margin-top:6px}#gigToast button{flex:1;border:0;border-radius:8px;padding:9px 6px;font:900 13px system-ui;background:#1877f2;color:#fff}#gigToast button[data-g=no]{flex:.5;background:#cbd5e1;color:#1f2937}
#feedBtn,#feedToast{display:none!important}`; document.head.appendChild(st); }
$('wrap').appendChild(gigEl);
['pointerdown', 'touchstart'].forEach(e => gigEl.addEventListener(e, ev => ev.stopPropagation(), { passive: true }));
gigEl.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
  if (b.dataset.g === 'take' && gigOffer) { S.gig = { ...gigOffer, on: true, stage: 'pick', until: S.time + gigOffer.time }; beep(880, .08, 'triangle', .05); nextJob(true); }
  gigOffer = null; gigEl.hidden = true; if (!S.gig) gigT = 50 + Math.random() * 40; });
function updateGigs(dt) {
  if (S.mode !== 'drive') return;
  if (gigOffer) { gigOffer.left -= dt; const w = gigEl.querySelector('.w'); w.textContent = `${gigOffer.qty} ${gigOffer.item} · ${spotName(gigOffer.a)} to ${spotName(gigOffer.b)} · ${Math.ceil(gigOffer.left)}s to decide`; if (gigOffer.left <= 0) { gigOffer = null; gigEl.hidden = true; gigT = 50 + Math.random() * 40; } return; }
  if (S.gig || S.time < 30) return;
  gigT -= dt; if (gigT > 0) return; gigT = 30;
  const pool = TRADE.SPOTS.filter(s => s.sells.length && (!s.who || (s.who !== 'jessie' && known(s.who))));
  const dd = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), named = s => s.kind !== 'neighbor';
  let nearA = pool.filter(s => { const d = dd(s, T); return d > 60 && d < 700; }); if (!nearA.length) return;
  if (nearA.some(named) && Math.random() < .6) nearA = nearA.filter(named);
  const a = pickL(nearA.filter(x => !gigUsedA.includes(x.id)).length ? nearA.filter(x => !gigUsedA.includes(x.id)) : (gigUsedA.length = 0, nearA)); gigUsedA.push(a.id); let farB = pool.filter(s => s !== a && dd(s, a) > 150 && dd(s, a) < 1400); if (!farB.length) return;
  if (farB.some(named)) farB = farB.filter(named);
  { const f = farB.filter(x => !gigUsedB.includes(x.id)); if (f.length) farB = f; else gigUsedB.length = 0; }
  const b = pickL(farB); gigUsedB.push(b.id); const it = ITEM[pickL(a.sells, 'gigitem')], qty = 2 + Math.floor(Math.random() * 4), dAB = Math.hypot(b.x - a.x, b.z - a.z), dYA = Math.hypot(a.x - T.x, a.z - T.z);
  const pay = Math.round((35 + dAB * .05 + qty * 6) / 5) * 5, time = Math.round((dYA + dAB) * 1.5 / 14 + 45);
  gigOffer = { a, b, item: (it ? it.name : 'boxes').toLowerCase(), qty, pay, time, left: 20 };
  gigEl.querySelector('.g').textContent = `${spotName(b)} pays ${pay} KDU`; gigEl.hidden = false; beep(990, .07, 'sine', .05); setTimeout(() => beep(1320, .09, 'sine', .05), 90);
}
function storyEvent(k, a) {
  if (k === 'meet' && a && a.who && known(a.who) && !S.met.includes(a.who)) { S.met.push(a.who); narrate('meet', { chance: 0.6 }); if (CH().crew.every(id => S.met.includes(id))) { S.dealsAt = S.deals; S.recAt = Math.min(S.recAt, S.recovered); } save(); nextJob(false); }
  if (k === 'deal') {
    S.deals++; react('deal', 0.5); narrate('deal', { chance: 0.4 }); if (a && a.who) moodAdd(a.who, 1); nextJob(false);
  }
  if (k === 'buyback') { S.backBought++; save(); nextJob(false); }
  if (k === 'home') {
    // stock only counts when you bought it back out there, not fruit off your own farm
    const n = Math.min(a.n || 1, S.backBought); if (!n) return;
    S.backBought -= n; S.recovered += n; S.walletPulse = .4; save();
    nextJob(false);
  }
}
// what happens when the jackers take the trunk: the stolen stock you bought back goes with it
function lostTrunk() { S.backBought = 0; nextJob(false); }

// ---- standing: who likes you, who's mad at you, and what they charge to ride ----
const RATE = { tank: 40, shockbot: 32, buffbro: 30, mantis: 30, dinny: 28, monkey: 24, jay: 24, dirtyblakk: 22, fonk: 22, nonna: 20, erv: 20, ryan: 18, dia: 18, vidu: 18, '4waze': 18, pilot: 18, maxwell: 16, dave: 16, skippy: 16, jeff: 15, gavin: 15, rich: 15, ipo: 15 };
function standing(id) { const m = (S.mood || {})[id] || 0; return m <= -3 ? 'mad' : m >= 3 ? 'friend' : 'ok'; }
function moodAdd(id, n) { if (!id || id === 'jessie' || !CREWK[id]) return; const was = standing(id); S.mood[id] = Math.max(-8, Math.min(8, (S.mood[id] || 0) + n)); const now = standing(id);
  if (was !== now) { if (now === 'mad') dm(`${CREWK[id].name} is mad at you now. Watch for their truck.`); else if (now === 'friend' && was === 'ok') dm(`${CREWK[id].name} likes you. They'll ride cheaper and won't come after you.`); else if (was === 'mad') dm(`${CREWK[id].name} cooled off.`); }
  save(); if (dirOpen) drawDir(); }
function price(id) { const base = RATE[id] || 20, f = standing(id) === 'friend' ? 0.75 : 1; return { fee: Math.round(base * f), wage: Math.max(2, Math.round(base * f / 4)) }; }

// ---- the crew directory: everybody you've met, who'll ride and for how much, and who wants to jack you ----
let dirOpen = false;
const dirEl = (() => { const d = document.createElement('div'); d.id = 'crewDir'; d.hidden = true; document.body.appendChild(d); return d; })();
const _cd = document.createElement('style'); _cd.textContent = `#crewDir{position:fixed;inset:0;z-index:30;background:rgba(6,10,6,.94);color:#fff;overflow:auto;padding:max(14px,env(safe-area-inset-top)) 12px 24px;font:600 14px system-ui}#crewDir h2{font:900 18px system-ui;letter-spacing:.08em;color:#fde68a;margin:4px 0 2px;display:flex;justify-content:space-between;align-items:center}#crewDir h2 button{font:900 13px system-ui;background:#222;color:#fff;border:1px solid #666;border-radius:10px;padding:8px 12px}#crewDir .sub{color:#a8a28f;font-size:12px;margin-bottom:10px}#crewDir h3{font:900 11px system-ui;letter-spacing:.14em;margin:14px 0 6px}#crewDir .row{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.06);border-left:4px solid;border-radius:10px;padding:7px 9px;margin:5px 0}#crewDir .row i{width:42px;height:42px;border-radius:50%;background:center 15%/cover no-repeat;flex:none}#crewDir .row div{flex:1;min-width:0}#crewDir .row b{display:block;font:900 14px system-ui}#crewDir .row span{display:block;font-size:11.5px;color:#cfc9b6;line-height:1.3}#crewDir .row button{font:900 12px system-ui;border-radius:10px;padding:9px 10px;border:0;background:#fbbf24;color:#111;flex:none}#crewDir .row button[disabled]{opacity:.35}#crewDir .mad{color:#fca5a5}#crewDir .friend{color:#86efac}#crewDir .msg{color:#fca5a5;min-height:16px;font-size:12px}`; document.head.appendChild(_cd);
let dirMsg = '';
function openDir() { if (S.mode !== 'drive') return; dirOpen = true; dirMsg = ''; dirEl.hidden = false; S.mode = 'dir'; releaseAll(); drawDir(); }
function closeDir() { dirOpen = false; dirEl.hidden = true; if (S.mode === 'dir') S.mode = 'drive'; last = performance.now(); }
function drawDir() {
  const met = [...new Set([...S.met, ...STARTERS])].filter(id => CREWK[id]), seats = 2;
  const face = id => { const im = crewImg[id], c = CREWK[id]; return `<i style="background-color:${c.color};${im && im.naturalWidth ? `background-image:url(${im.src})` : ''}"></i>`; };
  const row = (id, extra, btn) => `<div class="row" style="border-color:${CREWK[id].color}">${face(id)}<div><b>${CREWK[id].name}</b><span>${extra}</span></div>${btn || ''}</div>`;
  const riding = S.riders.filter(id => CREWK[id]), mad = met.filter(id => standing(id) === 'mad' && !riding.includes(id)), avail = met.filter(id => standing(id) !== 'mad' && !riding.includes(id));
  dirEl.innerHTML = `<h2>CREW LIST <button data-d="close">BACK TO THE ROAD</button></h2><div class="sub">${met.length} met so far. ${seats - riding.length} seat${seats - riding.length === 1 ? '' : 's'} open in your truck. ${Math.round(S.kdu)} KDU on you.</div><div class="msg">${dirMsg}</div>
    <h3>RIDING WITH YOU</h3>${riding.length ? riding.map(id => row(id, id === S.free ? 'Riding free this chapter' : `${price(id).wage} KDU a minute`, `<button data-d="drop" data-id="${id}">DROP OFF</button>`)).join('') : '<div class="sub">Nobody yet. Riders back you up in fights and scare off jackers.</div>'}
    <h3 class="friend">AVAILABLE TO JOIN</h3>${avail.length ? avail.map(id => { const p = price(id); return row(id, `${standing(id) === 'friend' ? '<em class="friend">Likes you.</em> ' : ''}${p.fee} KDU to join, then ${p.wage} a minute`, `<button data-d="hire" data-id="${id}" ${riding.length >= seats ? 'disabled' : ''}>HIRE</button>`); }).join('') : '<div class="sub">Meet more of the crew at their driveways.</div>'}
    <h3 class="mad">MAD AT YOU, OUT TO JACK YOU</h3>${mad.length ? mad.map(id => row(id, '<em class="mad">Will run you down if you\'re carrying.</em> Deals with them cool things off.')).join('') : '<div class="sub">Nobody right now. Beat someone in a fight and they won\'t forget it.</div>'}
    <h3>NOT MET YET</h3><div class="sub">${W.CREW.filter(c => c.id !== 'jessie' && !met.includes(c.id)).length} more in Eden Roc. They show up as the story goes on.</div>`;
}
dirEl.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); const id = b.dataset.id; dirMsg = '';
  if (b.dataset.d === 'close') return closeDir();
  if (b.dataset.d === 'drop') { S.riders = S.riders.filter(r => r !== id); if (S.free === id) S.free = null; talk(id, 'Shoots. Call me.'); }
  if (b.dataset.d === 'hire') { const p = price(id); if (S.riders.length >= 2) dirMsg = 'Truck stay full'; else if (S.kdu < p.fee) dirMsg = 'Not enough KDU on you'; else { S.kdu -= p.fee; S.riders.push(id); moodAdd(id, 1); onTradeEvent('ride', { who: id }); } }
  S.walletPulse = .3; save(); updateHud(); drawCrewWin(); drawDir();
});

// ---- choose your own adventure: the DM narrates a beat and you pick what happens ----
const cyEl = (() => { const d = document.createElement('div'); d.id = 'cyoa'; d.hidden = true; document.body.appendChild(d); return d; })();
const _cy = document.createElement('style'); _cy.textContent = `#cyoa[hidden],#crewDir[hidden]{display:none!important}#cyoa{position:fixed;inset:0;z-index:28;display:flex;align-items:flex-end;justify-content:center;background:linear-gradient(180deg,rgba(0,0,0,.15),rgba(0,0,0,.82) 55%);padding:20px 14px max(26px,env(safe-area-inset-bottom))}#cyoa .pg{max-width:520px;width:100%;background:#f4ead2;color:#2a2016;border-radius:14px;padding:16px 16px 12px;box-shadow:0 10px 40px rgba(0,0,0,.6);font:500 16px/1.45 Georgia,serif}#cyoa .dm{font:900 11px system-ui;letter-spacing:.16em;color:#8a5a2a;margin-bottom:6px}#cyoa .t{font:900 20px system-ui;letter-spacing:.04em;margin-bottom:6px;color:#3a2a14}#cyoa p{margin:0 0 12px}#cyoa button{display:block;width:100%;text-align:left;margin:7px 0;padding:12px 14px;border-radius:10px;border:2px solid #3a2a14;background:#fffaf0;color:#2a2016;font:800 15px system-ui}#cyoa button b{color:#8a5a2a;margin-right:8px}`; document.head.appendChild(_cy);
let cyDone = null;
function storyScene(id, a = {}, then = null) {
  const sc = SCENES[id]; if (!sc) { then && then(); return; }
  if (S.mode !== 'drive' && S.mode !== 'film') { setTimeout(() => storyScene(id, a, then), 1500); return; } // wait out a fight or a cutaway
  if (S.mode === 'film') { setTimeout(() => storyScene(id, a, then), 1500); return; }
  if (id.startsWith('ch-') || id === 'end') { if (S.seen.includes(id)) { then && then(); return; } S.seen.push(id); save(); narrate(id, { force: true }); } else narrate('choice', { chance: 0.5 });
  const txt = (typeof sc.text === 'function' ? sc.text(S.path, a) : sc.text).split(/(?<=[.!?])\s/)[0];
  cyDone = { id, a, then, sc }; S.mode = 'choice'; T.v = 0; releaseAll();
  cyEl.innerHTML = `<div class="pg"><div class="dm">🎲 THE DM</div>${sc.title ? `<div class="t">${sc.title}</div>` : ''}<p>${txt}</p>${sc.choices.map((c, k) => `<button data-k="${k}"><b>${'ABC'[k]}</b>${c.label}</button>`).join('')}</div>`;
  cyEl.hidden = false; beep(520, .08, 'triangle', .04);
}
cyEl.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !cyDone) return; e.stopPropagation();
  const { id, a, then, sc } = cyDone, c = sc.choices[+b.dataset.k]; cyDone = null; cyEl.hidden = true; S.mode = 'drive'; last = performance.now();
  (S.path.picks = S.path.picks || []).push(id + ':' + b.dataset.k);
  if (c.set) Object.assign(S.path, c.set);
  if (c.kdu) { S.kdu = Math.max(0, S.kdu + c.kdu); S.walletPulse = .4; }
  if (c.rider) { if (S.riders.length >= 2) S.riders.shift(); if (!S.riders.includes(c.rider)) S.riders.push(c.rider); S.free = c.rider; if (!S.met.includes(c.rider)) S.met.push(c.rider); drawCrewWin(); setTimeout(() => talk(c.rider, pickL(CAR[c.rider]?.ride || ['Shoots.'])), 3500); }
  if (c.set && c.set.trust === 'tank') moodAdd('tank', 3);
  if (c.set && c.set.trust === 'dia') moodAdd('dia', 3);
  const say = c.dm ? (typeof c.dm === 'function' ? c.dm(S.path) : c.dm) : '';
  if (c.act === 'ask') { const pool = (RUMORS[S.path.lead] || []).concat(RUMORS.any); talk(a.who, pickL(pool)); moodAdd(a.who, 1); }
  else if (c.act === 'hire') { if (S.riders.length >= 2) dm('Your truck is full. Drop somebody off first.'); else { S.riders.push(a.who); moodAdd(a.who, 2); onTradeEvent('ride', { who: a.who }); } }
  else if (c.act === 'fight') { startFight({ ghost: a.ghost }); }
  else if (c.act === 'pay' && S.kdu < 1) { dm('You\'ve got nothing on you to toss. They want the trunk. Everybody out.'); setTimeout(() => startFight({ ghost: a.ghost }), 1800); }
  else if (c.act === 'pay') { const k = Math.round(S.kdu); S.kdu = 0; S.walletPulse = .5; dm(`You toss ${k} KDU out the window. They grab it and leave the trunk alone.`); }
  else if (c.act === 'run') { const r = 1 + Math.floor(Math.random() * 20), bonus = S.riders.length + (S.path.trust === 'tank' ? 3 : 0) + (S.path.trust === 'none' ? 1 : 0), ok = r + bonus >= 12;
    dm(`You roll ${r}${bonus ? ' +' + bonus : ''}. ${ok ? 'You punch it through the ginger and lose them.' : 'They box you in. Everybody out.'}`);
    if (ok) { if (a.ghost) a.ghost.grace = 25; T.v = 10; } else setTimeout(() => startFight({ ghost: a.ghost }), 1800); }
  if (say) dm(say);
  save(); updateHud(); drawCrewWin();
  then && then();
});

// ---- LOCKED DRIVING CONTROLS (Night Driver geometry) ----
const pointers = new Map(); let wheelPointer = null, shiftStart = null, gasPointer = null, brakePointer = null, revPointer = null;
const keys = {};
function layout() {
  const dashH = clamp(VH * .235, 148, 196), dashTop = VH - dashH;
  const rx = VW * .555, rw = VW - rx - 10;
  const shiftY = dashTop + 8, shiftH = 0;
  const pedalY = dashTop + 10, pedalH = VH - pedalY - 10, gap = 5;
  const revW = (rw - gap * 2) * .28, brakeW = (rw - gap * 2) * .28, gasW = (rw - gap * 2) * .44;
  return { dashTop, dashH, wheelX: VW * .215, wheelY: VH - dashH * .44, wheelR: clamp(Math.min(VW, VH) * .152, 58, 96),
    shiftX: rx, shiftW: rw, shiftY, shiftH, pedalY, pedalH, revX: rx, revW, brakeX: rx + revW + gap, brakeW, gasX: rx + revW + gap + brakeW + gap, gasW };
}
function shift(dir, auto) {
  if (S.mode !== 'drive' || shiftCooldown > 0) return;
  const old = P.gear; P.gear = clamp(P.gear + dir, 1, 5); if (P.gear === old) return;
  shiftCooldown = .28; S.flash = .25; beep(dir > 0 ? 520 : 340, .07, 'triangle', .06);
  if (auto) pushFloater(VW * .68, VH * .52, 'AUTO SHIFT ' + P.gear, '#a5f3fc', .75);
  else if (dir > 0 && P.rpm > .45 && P.rpm < 1.05) { addScore(50, VW * .68, VH * .52, 'CLEAN SHIFT +50'); ipo('Chee, smooth shift. Da jars no even feel um.'); }
  else if (dir < 0) { addScore(15, VW * .68, VH * .52, 'DOWNSHIFT +15'); ipo('Good. Let da motor do da braking on da hill.'); }
}
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); keys[k] = true;
  if (S.mode === 'fight') { fightKey(k, true); e.preventDefault(); return; }
  if (k === 'c') cycleCam(); if (k === 'm') toggleMap(); if (k === 't') resetToRoad();
  if (['arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys[k] = false; if (S.mode === 'fight') fightKey(k, false); });
dash.addEventListener('pointerdown', e => {
  audioStart();
  if (S.mode === 'fight') return;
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
  if (shiftStart && e.pointerId === shiftStart.id) { const dy = e.clientY - shiftStart.y; if (dy < -42) { shift(1); shiftStart.y = e.clientY; } else if (dy > 42) { shift(-1); shiftStart.y = e.clientY; } }
  const L = layout();
  if (gasPointer && e.pointerId === gasPointer.id) P.gasTarget = clamp(.35 + .65 * ((e.clientY - L.pedalY) / L.pedalH), .35, 1);
  if (brakePointer && e.pointerId === brakePointer.id) P.brakeTarget = clamp(.45 + .55 * ((e.clientY - L.pedalY) / L.pedalH), .45, 1);
  if (revPointer && e.pointerId === revPointer.id) P.revTarget = clamp(.55 + .45 * ((e.clientY - L.pedalY) / L.pedalH), .55, 1);
});
function endPointer(e) {
  pointers.delete(e.pointerId);
  if (wheelPointer && e.pointerId === wheelPointer.id) { wheelPointer = null; P.targetSteer = 0; }
  if (shiftStart && e.pointerId === shiftStart.id) shiftStart = null;
  if (gasPointer && e.pointerId === gasPointer.id) { gasPointer = null; P.gasTarget = 0; }
  if (brakePointer && e.pointerId === brakePointer.id) { brakePointer = null; P.brakeTarget = 0; }
  if (revPointer && e.pointerId === revPointer.id) { revPointer = null; P.revTarget = 0; }
}
dash.addEventListener('pointerup', endPointer); dash.addEventListener('pointercancel', endPointer);

function updateControls(dt) {
  shiftCooldown = Math.max(0, shiftCooldown - dt);
  const kb = (keys.arrowright || keys.d ? 1 : 0) - (keys.arrowleft || keys.a ? 1 : 0);
  if (kb !== 0 && !wheelPointer) P.targetSteer = kb; else if (!wheelPointer) P.targetSteer = 0;
  P.steer = damp(P.steer, P.targetSteer, 11, dt); P.wheel = damp(P.wheel, P.steer * 1.95, 16, dt);
  P.gas = damp(P.gas, Math.max(P.gasTarget, keys.arrowup || keys.w ? 1 : 0), 16, dt);
  P.brake = damp(P.brake, Math.max(P.brakeTarget, keys.arrowdown || keys.s || keys[' '] ? 1 : 0), 11, dt);
  P.rev = damp(P.rev, Math.max(P.revTarget, keys.r ? 1 : 0), 14, dt);
  // no gears: just gas and steering
  P.rpm = clamp(.18 + .72 * Math.min(1, Math.abs(T.v) / 40) + (P.gas + P.rev * .6) * .18 - P.brake * .06, 0, 1.08);
}

// ---- cockpit (Night Driver dashboard, FlashTown trim) ----
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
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
  ctx.fillStyle = '#a8a28f'; ctx.font = '800 10px system-ui'; ctx.fillText(trunkCount(S.trunk || {}) ? 'TRUNK ' + trunkCount(S.trunk || {}) : 'TRUNK EMPTY', cx, L.dashTop + L.dashH * .54 + 44);
  const bw = clamp(VW * .20, 70, 108), bx = cx - bw / 2, by = L.dashTop + L.dashH * .88;
  ctx.fillStyle = 'rgba(255,255,255,.14)'; rr(bx, by, bw, 7, 4); ctx.fill();
  const rpmG = ctx.createLinearGradient(bx, 0, bx + bw, 0); rpmG.addColorStop(0, '#4ade80'); rpmG.addColorStop(.75, '#f59e0b'); rpmG.addColorStop(1, '#ef4444');
  ctx.fillStyle = rpmG; rr(bx, by, bw * clamp(P.rpm, 0, 1), 7, 4); ctx.fill();
  const prompt = false;
  [].forEach(([x, label, hot]) => {
    const w = L.shiftW / 2 - 4, sg = ctx.createLinearGradient(0, L.shiftY, 0, L.shiftY + L.shiftH);
    sg.addColorStop(0, hot ? '#f59e0b' : '#26301f'); sg.addColorStop(1, hot ? '#b45309' : '#121a10');
    ctx.fillStyle = sg; rr(x, L.shiftY, w, L.shiftH, 12); ctx.fill();
    ctx.strokeStyle = hot ? '#fde68a' : 'rgba(168,162,143,.38)'; ctx.lineWidth = hot ? 2.5 : 1.5; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '900 ' + clamp(VW * .036, 13, 18) + 'px system-ui'; ctx.fillText(label, x + w / 2, L.shiftY + L.shiftH / 2 + 5);
  });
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
  if (prompt) { ctx.fillStyle = '#fde68a'; ctx.font = '900 16px system-ui'; ctx.fillText('SHIFT!', cx, L.dashTop - 16); }
}
// target compass above the dash
function drawCompass() {
  const t = arrowTarget(); if (!t) return;
  const tt = TRADE.target(), label = tt ? (tt.name || 'DEAL') : job && job.crew ? CREWK[job.crew].name : '';
  const L = layout(), l = { label: String(label) }, d = Math.hypot(T.x - t.x, T.z - t.z), b = Math.atan2(t.x - T.x, t.z - T.z);
  const rel = TOPV() ? Math.PI - b : T.h - b, x = VW / 2, y = L.dashTop - (S.flash > 0 || P.rpm > .82 ? 62 : 40);
  ctx.save(); ctx.translate(x - 62, y); ctx.rotate(rel);
  ctx.fillStyle = '#fbbf24'; ctx.strokeStyle = '#1a1206'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(10, 11); ctx.lineTo(0, 6); ctx.lineTo(-10, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.textAlign = 'left'; ctx.font = '900 15px system-ui'; ctx.fillStyle = '#fff'; ctx.shadowColor = '#000'; ctx.shadowBlur = 8;
  ctx.fillText((d > 300 ? (d / 1609).toFixed(1) + ' MI' : Math.round(d * 3.28) + ' FT'), x - 44, y - 2);
  ctx.font = '800 11px system-ui'; ctx.fillStyle = '#e8e2cf'; ctx.fillText(l.label.toUpperCase(), x - 44, y + 12); ctx.shadowBlur = 0;
}
function drawArrivalBanner() {
  if (arrivalBanner.t <= 0) return;
  const a = clamp(arrivalBanner.t, 0, 1), y = layout().dashTop - 250; ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(8,14,8,.86)'; rr(18, y, VW - 36, 66, 16); ctx.fill(); ctx.strokeStyle = arrivalBanner.color; ctx.lineWidth = 2.5; ctx.stroke();
  const im = arrivalBanner.crew && crewImg[arrivalBanner.crew], pic = im && im.complete && im.naturalWidth, cx2 = pic ? VW / 2 + 30 : VW / 2;
  if (pic) { ctx.save(); rr(18, y, VW - 36, 66, 16); ctx.clip(); const h = 92, w = h * im.naturalWidth / im.naturalHeight; ctx.drawImage(im, 24, y - 4, w, h); ctx.restore(); }
  ctx.textAlign = 'center'; ctx.fillStyle = arrivalBanner.color; ctx.font = '900 ' + clamp(VW * .06, 20, 28) + 'px Impact, system-ui'; ctx.fillText(arrivalBanner.text, cx2, y + 30);
  ctx.fillStyle = '#fff'; ctx.font = '800 ' + (pic ? 12 : 13) + 'px system-ui'; ctx.fillText(arrivalBanner.sub, cx2, y + 52, VW - (pic ? 130 : 50)); ctx.globalAlpha = 1;
}
function drawArrive(d) {
  if (!job || d > 16) return;
  const L = layout(), x = VW / 2, y = VH * .38, p = clamp(arrive / 1.2, 0, 1), near = Math.abs(T.v) < 2.5;
  ctx.fillStyle = 'rgba(8,14,8,.8)'; rr(x - 90, y - 22, 180, 44, 22); ctx.fill();
  ctx.fillStyle = TRIM[1]; rr(x - 90, y - 22, 180 * p, 44, 22); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '900 16px system-ui'; ctx.fillText(near ? (job.kind === 'load' ? 'LOADING…' : 'UNLOADING…') : 'STOP HERE', x, y + 6);
}
function drawLens() {
  if (!S.rain) return;
  for (let i = 0; i < GFX.drops.length; i++) {
    const d = GFX.drops[i], yy = ((d.y + S.time * d.v) % 1) * VH, xx = d.x * VW + Math.sin(S.time + i) * 2;
    const g = ctx.createRadialGradient(xx - d.r * .35, yy - d.r * .35, 0, xx, yy, d.r * 2);
    g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(.35, 'rgba(200,230,210,.14)'); g.addColorStop(1, 'transparent');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(xx, yy, d.r * 1.8, 0, 7); ctx.fill();
  }
}
function drawVignette() { const v = ctx.createRadialGradient(VW / 2, VH * .46, Math.min(VW, VH) * .38, VW / 2, VH * .52, Math.max(VW, VH) * .82); v.addColorStop(0, 'transparent'); v.addColorStop(1, 'rgba(0,0,0,.34)'); ctx.fillStyle = v; ctx.fillRect(0, 0, VW, VH); }
function drawOverlay(d) {
  ctx.clearRect(0, 0, VW, VH);
  ctx.save(); if (S.shake > 0) ctx.translate(rnd(-S.shake, S.shake), rnd(-S.shake, S.shake));
  drawVignette(); drawLens();
  if (S.mode === 'fight') { ctx.restore(); drawFight(); return; }
  if (S.mode === 'drive') { if (!S.cine) { drawCompass(); drawArrivalBanner(); drawDoneStamp(); } drawCockpit(); }
  floaters.forEach(f => { ctx.globalAlpha = clamp(f.t, 0, 1); ctx.fillStyle = f.color; ctx.font = '900 19px system-ui'; ctx.textAlign = 'center'; ctx.shadowColor = '#000'; ctx.shadowBlur = 8; ctx.fillText(f.text, f.x, f.y); });
  ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.restore();
  drawCine();
}

// ---- cameras: HOOD (Night Driver), CHASE, TOP ----
// the camera button cycles these. The overhead and toy-car views stay out: he never wants the overhead look again.
const CAMS = ['chase', 'hood', 'left', 'right', 'rear'], CAM_NAMES = { hood: 'VIEW: HOOD', chase: 'VIEW: CHASE', left: 'VIEW: LEFT', right: 'VIEW: RIGHT', rear: 'VIEW: REAR', top: 'VIEW: TOP', gta: 'VIEW: TOY CARS' };
function TOPV() { return S.cam === 'top' || S.cam === 'gta'; }
let camInit = true; const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function cycleCam() { S.cam = CAMS[(Math.max(0, CAMS.indexOf(S.cam)) + 1) % CAMS.length]; $('view').textContent = CAM_NAMES[S.cam]; camInit = true; }
$('view').onclick = e => { e.stopPropagation(); cycleCam(); };
addEventListener('wheel', e => { if (S.cam === 'top') S.topH = clamp(S.topH * (e.deltaY > 0 ? 1.12 : 0.89), 35, 420); }, { passive: true });
// leaves: pushing through the jungle throws torn leaves and bits of fern past the truck
const LEAF_N = 140, leafPos = new Float32Array(LEAF_N * 3), leafCol = new Float32Array(LEAF_N * 3), leafVel = new Float32Array(LEAF_N * 3), leafLife = new Float32Array(LEAF_N);
const leafTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.translate(32, 32); x.rotate(0.6);
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -28); x.quadraticCurveTo(17, -6, 0, 28); x.quadraticCurveTo(-17, -6, 0, -28); x.fill();
  x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -24); x.lineTo(0, 24); x.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const leafGeo = new THREE.BufferGeometry(); leafGeo.setAttribute('position', new THREE.BufferAttribute(leafPos, 3)); leafGeo.setAttribute('color', new THREE.BufferAttribute(leafCol, 3));
const LEAVES = new THREE.Points(leafGeo, new THREE.PointsMaterial({ size: 0.45, map: leafTex, vertexColors: true, alphaTest: 0.4, transparent: true, depthWrite: false }));
LEAVES.frustumCulled = false; scene.add(LEAVES); leafPos.fill(-9999); let leafNext = 0, leafAcc = 0;
const LEAF_COLS = [[0.29, 0.45, 0.17], [0.42, 0.55, 0.2], [0.22, 0.36, 0.14], [0.55, 0.5, 0.25], [0.35, 0.5, 0.3]];
function updateLeaves(dt) {
  const sp = Math.abs(T.v), inf = T.info || {}, inBrush = !inf.onRoad && sp > 2.5 && S.mode === 'drive';
  if (inBrush) {
    leafAcc += dt * Math.min(90, 14 + sp * 2.2);
    const fx = Math.sin(T.h), fz = Math.cos(T.h), rx = Math.cos(T.h), rz = -Math.sin(T.h), dir = Math.sign(T.v) || 1;
    while (leafAcc >= 1) { leafAcc -= 1; const i = leafNext; leafNext = (leafNext + 1) % LEAF_N;
      const side = (Math.random() - 0.5) * 2.6, ahead = 2.4 * dir + Math.random() * 1.2 * dir;
      leafPos[i * 3] = T.x + fx * ahead + rx * side; leafPos[i * 3 + 1] = T.y + 0.4 + Math.random() * 1.8; leafPos[i * 3 + 2] = T.z + fz * ahead + rz * side;
      const out = side >= 0 ? 1 : -1, k = 0.25 + Math.random() * 0.35;
      leafVel[i * 3] = T.v * fx * k + rx * out * (1.5 + Math.random() * 3); leafVel[i * 3 + 1] = 1.2 + Math.random() * 2.8; leafVel[i * 3 + 2] = T.v * fz * k + rz * out * (1.5 + Math.random() * 3);
      leafLife[i] = 0.9 + Math.random() * 0.8; const c = LEAF_COLS[Math.floor(Math.random() * LEAF_COLS.length)]; leafCol.set(c, i * 3);
    }
    if (Math.random() < dt * 3) buzz(22, 1);
  }
  for (let i = 0; i < LEAF_N; i++) {
    if (leafLife[i] <= 0) { if (leafPos[i * 3 + 1] > -9000) leafPos[i * 3 + 1] = -9999; continue; }
    leafLife[i] -= dt; leafVel[i * 3 + 1] -= 4.5 * dt; leafVel[i * 3] *= 1 - dt * 1.5; leafVel[i * 3 + 2] *= 1 - dt * 1.5;
    leafPos[i * 3] += leafVel[i * 3] * dt + Math.sin(leafLife[i] * 9 + i) * 0.02; leafPos[i * 3 + 1] += leafVel[i * 3 + 1] * dt; leafPos[i * 3 + 2] += leafVel[i * 3 + 2] * dt;
  }
  leafGeo.attributes.position.needsUpdate = true; leafGeo.attributes.color.needsUpdate = true;
}
function updateCamera(dt) {
  const fx = Math.sin(T.h), fz = Math.cos(T.h), shake = Math.min(0.25, (T.vis || 0) * 0.01) + S.kick;
  interior.forEach(m => { m.visible = S.cam !== 'hood'; });
  uTop.value = TOPV() ? 1 : 0; uTruck.value.set(T.x, T.y, T.z); uTime.value = S.time; updateLeaves(dt);
  for (const k in WALLS) for (const im of WALLS[k]) im.visible = !TOPV();
  // parked trucks: the photo cutouts on the ground cams, the boxed model from above
  for (const im of CARS) im.visible = !TOPV();
  for (const im of YARD) im.visible = !TOPV();
  HP.ptruck.visible = HP.ptire.visible = HP.pglass.visible = TOPV();
  const photoTruck = S.cam === 'chase' && !glbTruck; rearPhoto.visible = photoTruck; if (!glbTruck) { body.visible = !photoTruck; wheels.forEach(w => { w.pivot.visible = !photoTruck; }); }
  if (S.cine) { cineCam(); camInit = false; return; }
  if (S.cam === 'hood') {
    camera.fov = 70; truck.updateMatrixWorld(true); eye.getWorldPosition(camera.position); eye.getWorldQuaternion(camera.quaternion);
    camera.position.y += camWob(shake) * 0.5;
  } else if (S.cam === 'chase') {
    const tall = camera.aspect < 1; camera.fov = (tall ? 72 : 60) + clamp(Math.abs(T.v) * 0.32, 0, 13);
    const back = tall ? 13.5 : 11, up = tall ? 5.6 : 4.4;
    const target = new THREE.Vector3(T.x - fx * back, 0, T.z - fz * back); target.y = Math.max(T.y + up, W.groundY(target.x, target.z) + 2.2);
    const look = new THREE.Vector3(T.x + fx * 14, T.y + 1.2, T.z + fz * 14), k = camInit ? 1 : 1 - Math.exp(-dt * 5);
    camPos.lerp(target, k); camLook.lerp(look, camInit ? 1 : 1 - Math.exp(-dt * 8));
    camera.position.copy(camPos); camera.position.y += camWob(shake); camera.up.set(0, 1, 0); camera.lookAt(camLook);
  } else if (S.cam === 'left' || S.cam === 'right' || S.cam === 'rear') {
    // the rear view sits ahead of the truck looking back down the road at whoever is chasing you
    const tall = camera.aspect < 1, sd = S.cam === 'left' ? -1 : 1, rx = -fz * sd, rz = fx * sd;
    camera.fov = tall ? 70 : 58;
    const target = S.cam === 'rear'
      ? new THREE.Vector3(T.x + fx * 9, 0, T.z + fz * 9)
      : new THREE.Vector3(T.x - rx * 1.2 - fx * 0.5, 0, T.z - rz * 1.2 - fz * 0.5);
    target.y = Math.max(T.y + (S.cam === 'rear' ? 4.6 : 5.2), W.groundY(target.x, target.z) + 2.2);
    // side views stand on the far side of the truck and look across it at that side of the road, driveways and gates
    const look = S.cam === 'rear' ? new THREE.Vector3(T.x - fx * 22, T.y + 0.8, T.z - fz * 22) : new THREE.Vector3(T.x + rx * 16 + fx * 7, T.y + 1.2, T.z + rz * 16 + fz * 7);
    const k = camInit ? 1 : 1 - Math.exp(-dt * 5);
    camPos.lerp(target, k); camLook.lerp(look, camInit ? 1 : 1 - Math.exp(-dt * 8));
    camera.position.copy(camPos); camera.position.y += camWob(shake); camera.up.set(0, 1, 0); camera.lookAt(camLook);
  } else if (S.cam === 'gta') {
    // GTA 1 and 2: straight down, north up, pulling higher the faster you go
    camera.fov = 50; const hgt = 55 + clamp(Math.abs(T.v) * 1.4, 0, 60);
    const target = new THREE.Vector3(T.x + fx * hgt * 0.2, T.y + hgt, T.z + fz * hgt * 0.2), k = camInit ? 1 : 1 - Math.exp(-dt * 3);
    camPos.lerp(target, k); camera.position.copy(camPos); if (S.kick) camera.position.x += (Math.random() - .5) * S.kick; camera.up.set(0, 0, -1); camera.lookAt(camPos.x, T.y, camPos.z);
  } else {
    camera.fov = 50;
    const target = new THREE.Vector3(T.x + fx * S.topH * 0.12, T.y + S.topH, T.z + fz * S.topH * 0.12 + S.topH * 0.18), k = camInit ? 1 : 1 - Math.exp(-dt * 4);
    camPos.lerp(target, k); camera.position.copy(camPos); camera.up.set(0, 0, -1); camera.lookAt(camPos.x, T.y, camPos.z - S.topH * 0.18);
  }
  camInit = false; camera.updateProjectionMatrix();
}

// ---- rain ----
const rainN = isTouch ? 1400 : 3000, rainGeo = new THREE.BufferGeometry(), rainPos = new Float32Array(rainN * 6);
for (let i = 0; i < rainN; i++) { const x = (rand() - .5) * 70, y = rand() * 40, z = (rand() - .5) * 70; rainPos.set([x, y, z, x, y - 0.6, z], i * 6); }
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainMesh = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xc8d2d8, transparent: true, opacity: 0.4 }));
rainMesh.frustumCulled = false; scene.add(rainMesh);
$('rain').onclick = e => { e.stopPropagation(); S.rain = !S.rain; $('rain').textContent = S.rain ? 'RAIN ON' : 'RAIN OFF'; rainMesh.visible = S.rain; setWet(S.rain); if (S.rain) react('rain'); };
rainMesh.visible = S.rain;
// keep it smooth: drop the render resolution step by step if the phone can't hold about 40 fps
let frameAcc = 0, frameN = 0;
function adaptRes(dt) {
  if (S.mode !== 'drive') return;
  frameAcc += dt; frameN++;
  if (frameAcc > 3) { const avg = frameAcc / frameN; frameAcc = 0; frameN = 0;
    if (avg > 0.026 && PIXEL_RATIO > 0.7) { PIXEL_RATIO = Math.max(0.7, PIXEL_RATIO - 0.15); renderer.setPixelRatio(PIXEL_RATIO); resize(); }
    else if (avg < 0.013 && PIXEL_RATIO < Math.min(devicePixelRatio, isTouch ? 1.35 : 2) - 0.1) { PIXEL_RATIO += 0.1; renderer.setPixelRatio(PIXEL_RATIO); resize(); } }
}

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
  const w = mini.width, R = w / 2, z = R / (320 * MS), a = Math.atan2(Math.cos(T.h), Math.sin(T.h)), phi = TOPV() ? 0 : -Math.PI / 2 - a;
  mg.save(); mg.clearRect(0, 0, w, w); mg.beginPath(); mg.arc(R, R, R - 2, 0, 7); mg.clip();
  mg.translate(R, R); mg.rotate(phi); mg.scale(z, z); mg.drawImage(mapCv, -(T.x - B.x0) * MS, -(T.z - B.z0) * MS); mg.restore();
  const c = Math.cos(phi), s = Math.sin(phi);
  for (const sp of TRADE.SPOTS) {
    if (sp.kind !== 'neighbor') continue;
    const dx = (sp.x - T.x) * MS * z, dy = (sp.z - T.z) * MS * z, x = dx * c - dy * s, y = dx * s + dy * c;
    if (Math.hypot(x, y) > R - 8) continue;
    mg.beginPath(); mg.arc(R + x, R + y, 4, 0, 7); mg.fillStyle = '#fbbf24'; mg.fill(); mg.lineWidth = 1.5; mg.strokeStyle = '#10170f'; mg.stroke();
  }
  const mm = (x0, z0) => { const dx = (x0 - T.x) * MS * z, dy = (z0 - T.z) * MS * z; return [dx * c - dy * s, dx * s + dy * c]; };
  for (const q of TRADE.sources()) {
    let [x, y] = mm(q.s.x, q.s.z); const d = Math.hypot(x, y); if (d > R - 12) { x *= (R - 12) / d; y *= (R - 12) / d; }
    mg.save(); mg.translate(R + x, R + y); mg.rotate(Math.PI / 4); mg.fillStyle = '#22c55e'; mg.fillRect(-6, -6, 12, 12); mg.lineWidth = 2; mg.strokeStyle = '#fff'; mg.strokeRect(-6, -6, 12, 12); mg.restore();
    mg.font = '900 15px system-ui'; mg.textAlign = 'center'; mg.lineWidth = 4; mg.strokeStyle = '#000'; mg.strokeText(q.price, R + x, R + y - 11); mg.fillStyle = '#bbf7d0'; mg.fillText(q.price, R + x, R + y - 11);
  }
  for (const c of TRAFFIC) {
    if (c.x === undefined) continue; const [x, y] = mm(c.x, c.z); if (Math.hypot(x, y) > R - 8) continue;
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
    if (l.crew && !known(l.crew)) continue;
    const active = job && job.at === l.id, dx = (l.x - T.x) * MS * z, dy = (l.z - T.z) * MS * z; let x = dx * c - dy * s, y = dx * s + dy * c; const d = Math.hypot(x, y);
    if (d > R - 10) { if (!active) continue; x *= (R - 10) / d; y *= (R - 10) / d; }
    landmarkIcon(mg, l, R + x, R + y, active, 7);
  }
  mg.save(); mg.translate(R, R); mg.rotate(TOPV() ? a + Math.PI / 2 : 0);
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
// Jan 1: the big map, rebuilt around the mission. It frames you and where you're going, draws the way there along the roads,
// and marks only what matters: the crew's homes with their faces, FlashTown, the post office, the market, stolen stock and trouble.
let bigRoute = null;
function drawBig() {
  const W2 = big.clientWidth * DPR, H2 = big.clientHeight * DPR; if (!W2 || !H2) return; big.width = W2; big.height = H2;
  const m = mission(), tgt = m && m.x != null ? { x: m.x, z: m.z } : null, u = DPR;
  // the way there, along real roads (worked out again when you or the goal move)
  if (tgt) {
    const k = Math.round(tgt.x) + ',' + Math.round(tgt.z);
    if (!bigRoute || bigRoute.k !== k || Math.hypot(bigRoute.x - T.x, bigRoute.z - T.z) > 25) { G_ROADS = G_ROADS || buildGraph(W); const path = route(G_ROADS, T.x, T.z, tgt.x, tgt.z); let len = 0; for (let i = 1; i < path.length; i++) len += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
      // right next door the road graph can send you round the block: just point straight at it
      const direct = Math.hypot(tgt.x - T.x, tgt.z - T.z); if (direct < 250 && len > direct * 2.2) { path.length = 0; path.push({ x: T.x, z: T.z }, { x: tgt.x, z: tgt.z }); len = direct; }
      bigRoute = { k, x: T.x, z: T.z, path, len }; }
  } else bigRoute = null;
  // frame: you, the goal and the way between, never tighter than about half a mile; with no goal, all of Eden Roc
  let x0, x1, z0, z1;
  if (bigRoute) { x0 = x1 = T.x; z0 = z1 = T.z; for (const q of bigRoute.path) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); } }
  else { x0 = B.x0; x1 = B.x1; z0 = B.z0; z1 = B.z1; }
  const cx0 = (x0 + x1) / 2, cz0 = (z0 + z1) / 2, top = 96 * u, bot = 30 * u, side = 18 * u;
  const span = Math.max(x1 - x0, (z1 - z0) * (W2 - side * 2) / (H2 - top - bot), 800) * 1.18, sc = (W2 - side * 2) / span;
  const Pm = (x, z) => [W2 / 2 + (x - cx0) * sc, top + (H2 - top - bot) / 2 + (z - cz0) * sc];
  const inView = (x, y, pad = 0) => x > -pad && x < W2 + pad && y > top - pad && y < H2 + pad;
  bg.fillStyle = '#0f1a10'; bg.fillRect(0, 0, W2, H2);
  // the jungle photo map, faint, then the roads on top
  { const [ax, ay] = Pm(B.x0, B.z0), [bx, by] = Pm(B.x1, B.z1); bg.globalAlpha = .35; bg.drawImage(mapCv, ax, ay, bx - ax, by - ay); bg.globalAlpha = 1; }
  bg.lineCap = 'round'; bg.lineJoin = 'round';
  for (const r of W.roads) {
    if (r.type === 'K') continue;
    bg.strokeStyle = r.type === 'P' ? '#c9a443' : r.paved || r.type === 'T' ? '#a9a295' : '#7d6a58';
    bg.lineWidth = (r.type === 'P' ? 5 : r.paved || r.type === 'T' ? 3.2 : 2.4) * u * Math.min(1.6, Math.max(.8, sc * 5 / u));
    bg.beginPath(); r.pts.forEach((p, i) => { const [x, y] = Pm(p.x, p.z); i ? bg.lineTo(x, y) : bg.moveTo(x, y); }); bg.stroke();
  }
  // road numbers, small, only where they help
  bg.textAlign = 'center'; bg.textBaseline = 'middle'; bg.font = `900 ${10 * u}px system-ui`;
  for (const k in ROAD_NUMBERS) {
    const rs = W.roads.filter(r => r.name === ROAD_NUMBERS[k]); if (!rs.length) continue;
    const r = rs.reduce((a, b) => (b.len || 0) > (a.len || 0) ? b : a), pm = r.pts[Math.floor(r.pts.length / 2)], [x, y] = Pm(pm.x, pm.z); if (!inView(x, y)) continue;
    bg.beginPath(); bg.arc(x, y, 8 * u, 0, 7); bg.fillStyle = 'rgba(20,17,13,.85)'; bg.fill(); bg.lineWidth = 1.2 * u; bg.strokeStyle = '#a16207'; bg.stroke(); bg.fillStyle = '#fde68a'; bg.fillText(k, x, y + .5 * u);
  }
  // the way there
  if (bigRoute) {
    const line = () => { bg.beginPath(); bigRoute.path.forEach((q, i) => { const [x, y] = Pm(q.x, q.z); i ? bg.lineTo(x, y) : bg.moveTo(x, y); }); };
    line(); bg.strokeStyle = 'rgba(0,0,0,.6)'; bg.lineWidth = 11 * u; bg.stroke();
    line(); bg.strokeStyle = '#4ade80'; bg.lineWidth = 6 * u; bg.setLineDash([14 * u, 9 * u]); bg.lineDashOffset = -performance.now() / 40 * u; bg.stroke(); bg.setLineDash([]);
  }
  const label = (t, x, y, col, size = 11, align = 'center') => { bg.font = `900 ${size * u}px system-ui`; bg.textAlign = align; bg.textBaseline = 'top'; bg.lineWidth = 3.5 * u; bg.strokeStyle = 'rgba(0,0,0,.85)'; bg.strokeText(t, x, y); bg.fillStyle = col; bg.fillText(t, x, y); };
  const face = (id, x, y, r, ring, lw) => {
    const c = CREWK[id], im = crewImg[id]; bg.beginPath(); bg.arc(x, y, r, 0, 7); bg.fillStyle = c.color; bg.fill();
    if (im && im.complete && im.naturalWidth) { bg.save(); bg.beginPath(); bg.arc(x, y, r - 1.5 * u, 0, 7); bg.clip(); const k = Math.max(2 * r / im.naturalWidth, 2 * r / im.naturalHeight) * 1.05; bg.drawImage(im, x - im.naturalWidth * k / 2, y - r, im.naturalWidth * k, im.naturalHeight * k); bg.restore(); }
    else { bg.fillStyle = '#10170f'; bg.font = `900 ${r}px system-ui`; bg.textAlign = 'center'; bg.textBaseline = 'middle'; bg.fillText(c.name[0], x, y); }
    bg.beginPath(); bg.arc(x, y, r, 0, 7); bg.lineWidth = lw; bg.strokeStyle = ring; bg.stroke();
  };
  // the places that matter
  const pin = (x, y, col, glyph) => { bg.beginPath(); bg.arc(x, y, 11 * u, 0, 7); bg.fillStyle = col; bg.fill(); bg.lineWidth = 2 * u; bg.strokeStyle = '#fff'; bg.stroke(); bg.font = `${12 * u}px system-ui`; bg.textAlign = 'center'; bg.textBaseline = 'middle'; bg.fillText(glyph, x, y + u); };
  for (const l of W.LANDMARKS) {
    const [x, y] = Pm(l.x, l.z); if (!inView(x, y, 20 * u)) continue;
    if (l.kind === 'home') { pin(x, y, '#ff7a2f', '🏠'); label('FLASHTOWN', x, y + 13 * u, '#fdba74', 10); }
    else if (l.kind === 'post') { pin(x, y, '#3b82f6', '✉️'); label('POST OFFICE', x, y + 13 * u, '#bfdbfe', 10); }
    else if (l.kind === 'market') { pin(x, y, '#16a34a', '🧺'); label('FARMERS MARKET', x, y + 13 * u, '#bbf7d0', 10); }
    else if (l.kind === 'stand') { bg.beginPath(); bg.arc(x, y, 4 * u, 0, 7); bg.fillStyle = l.color || '#fbbf24'; bg.fill(); }
  }
  // stolen stock: who is sitting on Ipo's fruit
  for (const sp of TRADE.SPOTS) {
    if (growsOwn(sp) || (sp.who && !known(sp.who))) continue; const n = sp.sells.reduce((a, i) => a + (isStolen(i) ? sp.stock[i] || 0 : 0), 0); if (!n) continue;
    const [x, y] = Pm(sp.x, sp.z); if (!inView(x, y)) continue;
    bg.fillStyle = '#be123c'; bg.beginPath(); bg.roundRect ? bg.roundRect(x + 10 * u, y - 24 * u, 62 * u, 15 * u, 5 * u) : bg.rect(x + 10 * u, y - 24 * u, 62 * u, 15 * u); bg.fill();
    bg.fillStyle = '#fff'; bg.font = `900 ${9 * u}px system-ui`; bg.textAlign = 'left'; bg.textBaseline = 'middle'; bg.fillText(`STOLEN ${n} LB`, x + 14 * u, y - 16.5 * u);
  }
  // the crew at home, with their faces; the one you're after is bigger
  for (const l of W.LANDMARKS) {
    if (l.kind !== 'safe' || !l.crew || !known(l.crew)) continue;
    const [x, y] = Pm(l.x, l.z); if (!inView(x, y, 20 * u)) continue;
    const goal = job && job.crew === l.crew, met = S.met.includes(l.crew) || STARTERS.includes(l.crew), mad = standing(l.crew) === 'mad';
    face(l.crew, x, y, (goal ? 15 : 10) * u, goal ? '#fde68a' : mad ? '#ef4444' : '#10170f', (goal ? 3.5 : 2) * u);
    label(CREWK[l.crew].name.toUpperCase() + (mad ? ' (MAD)' : ''), x, y + (goal ? 17 : 12) * u, mad ? '#fca5a5' : met ? '#fff' : '#fde68a', goal ? 11 : 9);
  }
  // trouble on the road
  for (const c of TRAFFIC) { if (c.x === undefined || !c.chase) continue; const [x, y] = Pm(c.x, c.z); if (!inView(x, y)) continue; face(c.who, x, y, 9 * u, '#ef4444', 3.5 * u); label('CHASING YOU', x, y + 11 * u, '#fca5a5', 9); }
  for (const g of GHOSTS) { if (g.x === undefined) continue; const [x, y] = Pm(g.x, g.z); if (!inView(x, y)) continue; bg.beginPath(); bg.arc(x, y, 9 * u, 0, 7); bg.fillStyle = g.color; bg.fill(); bg.font = `${12 * u}px system-ui`; bg.textAlign = 'center'; bg.textBaseline = 'middle'; bg.fillText('👻', x, y + u); }
  // the goal
  if (tgt) {
    const [x, y] = Pm(tgt.x, tgt.z), pulse = 1 + .18 * Math.sin(performance.now() / 180);
    bg.beginPath(); bg.arc(x, y, 24 * u * pulse, 0, 7); bg.lineWidth = 3 * u; bg.strokeStyle = 'rgba(253,230,138,.85)'; bg.stroke();
    if (!job || !job.crew) { bg.beginPath(); bg.moveTo(x, y); bg.arc(x, y - 22 * u, 11 * u, Math.PI * .75, Math.PI * .25); bg.closePath(); bg.fillStyle = '#fbbf24'; bg.fill(); bg.lineWidth = 2 * u; bg.strokeStyle = '#000'; bg.stroke(); }
  }
  // you
  { const [px, py] = Pm(T.x, T.z), a = Math.atan2(Math.cos(T.h), Math.sin(T.h)) + Math.PI / 2, s = 13 * u;
    bg.save(); bg.translate(px, py); bg.rotate(a); bg.fillStyle = '#fff'; bg.strokeStyle = '#000'; bg.lineWidth = 3 * u; bg.beginPath(); bg.moveTo(0, -s); bg.lineTo(s * .75, s * .8); bg.lineTo(0, s * .35); bg.lineTo(-s * .75, s * .8); bg.closePath(); bg.fill(); bg.stroke(); bg.restore();
    label('YOU', px, py + 15 * u, '#fff', 10); }
  // the goal, in words, across the top
  bg.fillStyle = 'rgba(4,6,4,.92)'; bg.fillRect(0, 0, W2, top - 8 * u); bg.fillStyle = m ? m.color : '#fbbf24'; bg.fillRect(0, top - 11 * u, W2, 3 * u);
  if (m) {
    label((m.step ? 'MISSION ' + m.step + ' · ' : '') + m.head, 14 * u, 10 * u, '#fde68a', 10, 'left');
    label(m.goal, 14 * u, 26 * u, '#fff', 17, 'left');
    label(bigRoute ? `${bigRoute.len > 480 ? (bigRoute.len / 1609).toFixed(1) + ' MI' : Math.round(bigRoute.len * 3.28) + ' FT'} BY ROAD · FOLLOW THE GREEN LINE` : m.how.slice(0, 70), 14 * u, 52 * u, '#4ade80', 11, 'left');
  }
  bg.fillStyle = 'rgba(0,0,0,.6)'; bg.fillRect(0, H2 - bot, W2, bot);
  label('🏠 FlashTown   ✉️ Post office   🧺 Market   STOLEN = Ipo\'s stock   · tap to close', 12 * u, H2 - bot + 9 * u, 'rgba(255,255,255,.85)', 9, 'left');
}

// ---- jobs, cargo, back to road ----
function resetToRoad() {
  let best = null;
  W.roads.forEach(r => { for (let k = 0; k < r.pts.length - 1; k++) { const a = r.pts[k], b = r.pts[k + 1], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1; const t = clamp(((T.x - a.x) * dx + (T.z - a.z) * dz) / L2, 0, 1); const x = a.x + dx * t, z = a.z + dz * t, d = Math.hypot(x - T.x, z - T.z); if (!best || d < best.d) best = { d, x, z, h: Math.atan2(dx, dz) }; } });
  const h = Math.abs(((best.h - T.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < Math.PI / 2 ? best.h : best.h + Math.PI;
  Object.assign(T, new W.Truck(best.x, best.z, h)); P.gear = 1; camInit = true; ipo('Back on da road.');
}
$('road').onclick = e => { e.stopPropagation(); resetToRoad(); };
function setCargoFromState() { if (!S.cargo) setCargo(null); else if (S.cargo.kind === 'jars') setCargo('jars', S.cargo.n); else setCargo('fruit', 3, S.cargo.color); }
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
function handleArrival(dt) { const t = arrowTarget(); return t ? Math.hypot(T.x - t.x, T.z - t.z) : 99; }
// The road in your hands: the phone buzzes on every pothole, gravel rattle, bump and crash (Android vibrates;
// iPhone browsers ignore it), and the camera and truck kick by the same amount.
const canBuzz = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
let holeTalkT = -99, holeCutT = -99, buzzUntil = 0, buzzLvl = 0, gravelT = 0;
// the truck hops: a spring on the body that every bump kicks up
const HOP = { y: 0, v: 0, p: 0, pv: 0 };
const BODY = { lean: 0, dive: 0, h: 0, v: 0 };
// road shake on the camera: a quick smooth wobble instead of a new random jump every frame
const camWob = s => (Math.sin(performance.now() * .041) * .6 + Math.sin(performance.now() * .0273 + 1.3) * .4) * s * .5;
function hopKick(k) { HOP.v = Math.max(HOP.v, 0) + k; HOP.pv += (Math.random() - 0.4) * k * 0.9; }
function updateHop(dt) { HOP.v -= 24 * dt; HOP.y += HOP.v * dt; if (HOP.y < 0) { HOP.y = 0; HOP.v = HOP.v < -0.6 ? -HOP.v * 0.3 : 0; } HOP.pv += (-HOP.p * 90 - HOP.pv * 9) * dt; HOP.p += HOP.pv * dt; }
function buzz(ms, lvl, pattern) {
  const t = performance.now();
  if (t < buzzUntil && lvl <= buzzLvl) return;
  buzzUntil = t + ms; buzzLvl = lvl;
  if (canBuzz) try { navigator.vibrate(pattern || Math.round(ms)); } catch (e) {}
}
function feelRoad(dt) {
  const sp = Math.abs(T.v), hit = T.hit || 0, imp = T.impact || 0, jolt = T.jolt || 0, rat = T.rattle || 0;
  if (performance.now() > buzzUntil) buzzLvl = 0;
  if (hit > 3) {                                   // crash: truck, wreck, boulder or a crew ram
    const k = Math.min(1, (hit - 3) / 9);
    buzz(160 + k * 260, 4, [90 + k * 160, 40, 60 + k * 120, 30, 40]); S.kick = Math.max(S.kick, 0.35 + k * 0.45); if (k > 0.3) narrate('wreck', { chance: 0.35 });
  } else if (imp > 2.2 || jolt > 70) {             // landing hard, or a deep pothole
    if (S.time - holeTalkT > 9) { holeTalkT = S.time; if (!narrate('pothole', { chance: 0.25 })) react('pothole', 0.7); }
    const k = Math.min(1, Math.max((imp - 2.2) / 4, (jolt - 70) / 90));
    buzz(90 + k * 130, 3); S.kick = Math.max(S.kick, 0.18 + k * 0.25); hopKick(2.4 + k * 2.4);
  } else if (jolt > 26) {                          // pothole or a heave in the road
    const k = Math.min(1, (jolt - 26) / 44);
    buzz(45 + k * 55, 2); S.kick = Math.max(S.kick, 0.07 + k * 0.1); hopKick(1.2 + k * 1.6);
  } else if (sp > 2.5) {                           // cinder gravel, dirt or jungle: a ticking that quickens with speed
    const inf = T.info || {}, paved = inf.onRoad && (inf.paved || inf.type === 'P' || inf.type === 'T');
    const rough = paved ? Math.max(0, rat - 2.5) : 0.8 + rat;
    if (rough > 0) {
      gravelT -= dt;
      if (gravelT <= 0) { gravelT = clamp(0.36 - sp * 0.009 - rough * 0.02, 0.1, 0.34); buzz(clamp(18 + rough * 4 + sp * 0.15, 20, 40), 1); if (Math.random() < 0.35) hopKick(0.5 + Math.min(0.6, sp * 0.015)); S.kick = Math.max(S.kick, Math.min(0.05, rough * 0.012)); }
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
  if (worst <= 0 && T.v > 20) T.v *= Math.pow(0.6, dt);
  else if (worst <= 25 && T.v > 26 + worst * 0.6) T.v *= Math.pow(0.75, dt);
  if (T.impact > 2.5 || T.jolt > 45) { thunk(Math.max(T.impact * 3, T.jolt / 10)); S.shake = Math.min(8, S.shake + 3); cleanT = 0; }
  T.jolt = 0; T.rattle = 0; T.impact = 0; T.hit = 0; updateHud();
}

// ---- main loop ----
let T = new W.Truck(W.START.x, W.START.z, W.START.h);
const TRADE = initTrade({ W, S, getT: () => T, ipo, save: () => { save(); updateHud(); }, beep, CREWK, crewImg, setPaint: c => paint.color.set(c), beforeShow: (s, go) => beforeShow(s, go), onEvent: (k, a) => onTradeEvent(k, a), known: id => known(id), riders: true, seats: () => 2, dm: t => dm(t), price: id => price(id), standing: id => standing(id), moodAdd: (id, n) => moodAdd(id, n), challengeFight: (s, after) => startFight({ who: s.who, spot: s, after }), fightOK: () => fightsAllowed(), noPosts: true });
// ---- the crew out driving Eden Roc: their trucks on the real roads, as real photos turned to the side you see them from ----
const CAR_VIEWS = {
  rear: { file: 'art/photo/truck-rear.webp', w: 2.3, h: 2.3 * 422 / 768 * 1.35 },
  front: { file: 'art/photo/car-ranger-front.webp', w: 3.4, h: 3.4 * 281 / 512 * 1.05 },
  side: { file: 'art/photo/car-ranger-side.webp', w: 5.4, h: 5.4 * 154 / 512 * 1.05 },
};
for (const k in CAR_VIEWS) CAR_VIEWS[k].tex = TL.load(CAR_VIEWS[k].file, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; });
const TRAFFIC = [], TRAFFIC_N = 9; let G_ROADS = null;
const _camR = new THREE.Vector3();
function makeCarSprite(id) {
  const mat = new THREE.SpriteMaterial({ map: CAR_VIEWS.rear.tex, alphaTest: 0.35, color: new THREE.Color('#ffffff').lerp(new THREE.Color(CREWK[id].color), 0.32) });
  const spr = new THREE.Sprite(mat); spr.center.set(0.5, 0.02); scene.add(spr);
  const tag = nameTag(id, 0.085, true); tag.renderOrder = 5; scene.add(tag);
  const out = { spr, tag, view: '' }, ride = RIDES[id] || { base: 'pickup', color: CREWK[id].color };
  vehicleFor(out, ride.base, ride.color);
  return out;
}
// 3D rides: models/vehicles/<base>.glb (white paint, nose toward +Z), painted in each character's color (bosses.js CARS).
// Until a file is there, the truck stays the photo stand-in.
const VEH_LEN = { pickup: 5.3, jeep: 4.3, van: 5.6, flatbed: 6.2, atv: 2.2, armored: 6.6 };
function paintModel(o, hex, dark) {
  const col = new THREE.Color(hex); if (dark) col.multiplyScalar(dark);
  o.traverse(m => {
    if (!m.isMesh) return; const list = Array.isArray(m.material) ? m.material : [m.material];
    // the body paint is the material named paint; glass, chrome, lights and trim keep their own colors
    const out = list.map(mt => { const c = mt.clone(); if (c.color) { if (/paint/i.test(c.name || '')) c.color.copy(col); else if (dark && !/light/i.test(c.name || '')) c.color.multiplyScalar(0.6); } return c; });
    m.material = Array.isArray(m.material) ? out : out[0];
  });
}
function vehicleFor(car, base, hex, dark) {
  dropIn('models/vehicles/' + base + '.glb', VEH_LEN[base] || 5, o => { if (car.gone) return; paintModel(o, hex, dark); o.visible = false; scene.add(o);
    car.wheelNodes = ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'].map(n => o.getObjectByName(n)).filter(Boolean); car.meshH = new THREE.Box3().setFromObject(o).max.y; car.mesh = o; }, true);
}
function roadPointNear(x, z, rMin, rMax) {
  for (let t = 0; t < 60; t++) {
    const r = W.roads[Math.floor(Math.random() * W.roads.length)]; if (r.type === 'K') continue;
    // any spot along the road, not only its corners: Eden Roc's lanes run straight for a long way between corners
    const i = Math.floor(Math.random() * Math.max(1, r.pts.length - 1)), p0 = r.pts[i], p1 = r.pts[Math.min(i + 1, r.pts.length - 1)], u = Math.random();
    const p = { x: p0.x + (p1.x - p0.x) * u, z: p0.z + (p1.z - p0.z) * u }, d = Math.hypot(p.x - x, p.z - z);
    if (d >= rMin && d <= rMax && p.x > W.BOUNDS.x0 && p.x < W.BOUNDS.x1 && p.z > W.BOUNDS.z0 && p.z < W.BOUNDS.z1) return p;
  }
  return null;
}
function sendCar(car, near) {
  G_ROADS = G_ROADS || buildGraph(W);
  const a = near ? roadPointNear(T.x, T.z, 90, 320) : { x: car.run ? car.run.x : T.x, z: car.run ? car.run.z : T.z };
  const b = roadPointNear(a ? a.x : T.x, a ? a.z : T.z, 250, 900);
  if (!a || !b) return;
  const path = route(G_ROADS, a.x, a.z, b.x, b.z);
  car.run = makeRunner(car.who, path, 16 + Math.random() * 8); car.h = 0; car.wait = 0;
}
function addTraffic(id) { const car = Object.assign(makeCarSprite(id), { who: id, bump: 0 }); sendCar(car, true); TRAFFIC.push(car); }
function initTraffic() {
  const ids = W.CREW.map(c => c.id).filter(id => id !== 'jessie' && known(id)).sort(() => Math.random() - 0.5).slice(0, TRAFFIC_N);
  for (const id of ids) addTraffic(id);
}
const RACER_CARS = {};
function placeCar(car, x, z, h) {
  const y = W.groundY(x, z), dx = x - camera.position.x, dz = z - camera.position.z, L = Math.hypot(dx, dz) || 1, fx = Math.sin(h), fz = Math.cos(h);
  const along = (fx * dx + fz * dz) / L;
  _camR.setFromMatrixColumn(camera.matrixWorld, 0);
  const view = along > 0.62 ? 'rear' : along < -0.62 ? 'front' : 'side', V = CAR_VIEWS[view];
  if (car.view !== view) { car.view = view; car.spr.material.map = V.tex; car.spr.material.needsUpdate = true; }
  const flip = view === 'side' ? (fx * _camR.x + fz * _camR.z > 0 ? 1 : -1) : view === 'front' ? (fx * _camR.x + fz * _camR.z > 0 ? -1 : 1) : 1;
  if (car.mesh) {
    const moved = car.lastX === undefined ? 0 : Math.hypot(x - car.lastX, z - car.lastZ); car.lastX = x; car.lastZ = z; car.spin = ((car.spin || 0) + moved / 0.42) % 6.2832;
    if (car.wheelNodes) for (const w of car.wheelNodes) w.rotation.x = car.spin;
    const now = performance.now(), cdt = Math.min(0.1, (now - (car.hopT || now)) / 1000); car.hopT = now; car.hy = car.hy || 0; car.hv = car.hv || 0;
    if (moved > 0.05 && Math.random() < cdt * 1.6) car.hv += 0.9 + Math.random() * 1.6;
    car.hv -= 24 * cdt; car.hy = Math.max(0, car.hy + car.hv * cdt); if (car.hy === 0 && car.hv < 0) car.hv = 0;
    car.mesh.position.set(x, y + car.hy, z); car.mesh.rotation.y = h; car.mesh.visible = true; car.spr.visible = false; if (car.tag) { car.tag.position.set(x, y + (car.meshH || 2.2) + 0.45, z); car.tag.visible = L < 170; } return;
  }
  car.spr.scale.set(V.w * flip, V.h, 1); car.spr.position.set(x, y, z); if (car.tag) car.tag.position.set(x, y + V.h + 0.4, z);
  car.spr.visible = true; if (car.tag) car.tag.visible = L < 170;
}
function stepCar(car, run, dt) {
  const k = Math.min(run.k, run.path.length - 1), t = run.path[k], th = Math.atan2(t.x - run.x, t.z - run.z);
  if (Math.hypot(t.x - run.x, t.z - run.z) > 0.3) { let d = th - (car.h || 0); d = Math.atan2(Math.sin(d), Math.cos(d)); car.h = (car.h || 0) + d * Math.min(1, dt * 6); }
  // keep right in their own lane (facing south your right hand is west)
  const off = 1.5, x = run.x - Math.cos(car.h) * off, z = run.z + Math.sin(car.h) * off;
  return [x, z];
}
function bumpPlayer(car, x, z) {
  const dx = T.x - x, dz = T.z - z, d = Math.hypot(dx, dz);
  if (d > 2.8 || car.bump > 0 || S.mode !== 'drive') return;
  car.bump = 3; car.wait = 1.6;
  const rel = Math.abs(T.v) + (car.run ? car.run.speed : 10);
  T.x += dx / (d || 1) * (2.9 - d); T.z += dz / (d || 1) * (2.9 - d); T.v *= 0.45; T.hit = Math.max(T.hit || 0, Math.min(14, 5 + rel * 0.35)); S.shake = 10;
  { const k = Math.min(1, (T.hit - 3) / 9); buzz(160 + k * 260, 4, [90 + k * 160, 40, 60 + k * 120, 30, 40]); S.kick = Math.max(S.kick, 0.35 + k * 0.45); }
  ipo(CREWK[car.who].name + ': "' + say(car.who, 'ram') + '"'); beep(90, .18, 'sawtooth', .07);
  // a bump on a narrow road is just a bump. Only a truck that's chasing you pulls you out for a fight
  if (!car.chase || !fightsAllowed()) return;
  { const w = car.who; startCine('ram', { x, z, title: 'RAMMED', sub: CREWK[w].name.toUpperCase(), color: CREWK[w].color, force: true, then: () => startFight({ who: w, car }) }); }
}
function updateTraffic(dt) {
  if (!TRAFFIC.length) initTraffic();
  for (const car of TRAFFIC) {
    car.bump = Math.max(0, car.bump - dt);
    if (!car.run) { sendCar(car, true); car.spr.visible = car.tag.visible = false; if (car.mesh) car.mesh.visible = false; continue; }
    if (car.chase) chaseRoute(car, dt);
    if (car.wait > 0) car.wait -= dt; else stepRunner(car.run, dt);
    if (!car.chase && (car.run.done || Math.hypot(car.run.x - T.x, car.run.z - T.z) > 700)) { sendCar(car, car.run.done ? false : true); if (!car.run || car.run.done) sendCar(car, true); continue; }
    const [x, z] = stepCar(car, car.run, dt); placeCar(car, x, z, car.h); car.x = x; car.z = z; bumpPlayer(car, x, z);
  }
  // crew racing you to a group-post deal drive the road too
  const live = new Set();
  for (const r of TRADE.racers()) {
    const key = r.who + ':' + (r.path && r.path.length); live.add(key);
    let car = RACER_CARS[key]; if (!car) car = RACER_CARS[key] = Object.assign(makeCarSprite(r.who), { who: r.who, bump: 0, h: 0 });
    car.bump = Math.max(0, car.bump - dt);
    const [x, z] = stepCar(car, r, dt); placeCar(car, x, z, car.h); bumpPlayer(car, x, z);
  }
  for (const k in RACER_CARS) if (!live.has(k)) { const c = RACER_CARS[k]; scene.remove(c.spr, c.tag); if (c.mesh) scene.remove(c.mesh); c.gone = true; delete RACER_CARS[k]; }
}
// ---- wild dogs: packs loose all over Eden Roc, trotting the shoulders and darting across in front of you ----
const DOG_KINDS = [
  { file: 'art/photo/dog-boxer.webp', w: 1.12, h: 1.12 * 358 / 512, faces: 1 },   // faces right in the photo
  { file: 'art/photo/dog-hound.webp', w: 1.2, h: 1.2 * 339 / 512, faces: -1 },    // faces left
];
for (const k of DOG_KINDS) k.tex = TL.load(k.file, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; });
const DOG_COATS = ['#ffffff', '#ffffff', '#8a6a52', '#4a3c34', '#2c2624', '#d8c8b0', '#a07050'];
const PACKS = [], PACK_N = 3; let dogTalkT = -99;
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
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: kind.tex, alphaTest: 0.4, color: new THREE.Color(DOG_COATS[Math.floor(Math.random() * DOG_COATS.length)]) }));
  spr.center.set(0.5, 0.03); spr.visible = false; scene.add(spr);
  return { spr, kind, sc, x: 0, z: 0, vx: 0, vz: 0, face: 1, ph: Math.random() * 6, dash: 0, delay: 0, near: 0 };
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
    if (homePack(pk, 50, 300)) PACKS.push(pk); else pk.dogs.forEach(d => scene.remove(d.spr));
  }
}
function bark() { if (!S.sound) return; beep(520, .05, 'square', .05); setTimeout(() => beep(430, .07, 'square', .05), 70); }
function updateDogs(dt) {
  if (!PACKS.length) initDogs();
  const fx = Math.sin(T.h), fz = Math.cos(T.h), sp = Math.abs(T.v), top = TOPV();
  _camR.setFromMatrixColumn(camera.matrixWorld, 0);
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
      let tx = pk.hx - d.x, tz = pk.hz - d.z; const tl = Math.hypot(tx, tz) || 1;
      let want = 0;
      if (d.delay > 0) d.delay -= dt;
      else if (d.dash > 0) { d.dash -= dt; want = 9 + d.sc * 2; }
      else if (tl > 3) want = 1.6 + Math.min(3, tl * 0.15);
      // wandering about their spot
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
        d.near = 2.5; T.v *= 0.97; buzz(45, 2); S.kick = Math.max(S.kick, 0.12); bark();
        const lat = rx * fz - rz * fx, s = lat >= 0 ? 1 : -1; d.x += fz * s * 1.6; d.z -= fx * s * 1.6;
        if (S.time - dogTalkT > 14) { dogTalkT = S.time; if (!react('dogs')) ipo(pickL(['Ho! Watch da dogs, brah!', 'Dem poi dogs own dis road.', 'Almost! Slow down fo da dogs.', 'Auwe, da dogs stay everywhere today.'])); }
      }
      const k = Math.min(1, dt * 6); d.vx += (vx - d.vx) * k; d.vz += (vz - d.vz) * k;
      d.x += d.vx * dt; d.z += d.vz * dt;
      const v = Math.hypot(d.vx, d.vz);
      if (v > 0.3) d.face = (d.vx * _camR.x + d.vz * _camR.z) >= 0 ? 1 : -1;
      const L = Math.hypot(d.x - camera.position.x, d.z - camera.position.z), run = Math.min(1, v / 9);
      d.spr.visible = !top && L < 220;
      if (!d.spr.visible) continue;
      const bob = Math.abs(Math.sin(d.ph * (6 + run * 9))) * (0.02 + run * 0.12);
      d.spr.position.set(d.x, W.groundY(d.x, d.z) + bob, d.z);
      d.spr.scale.set(d.kind.w * d.sc * d.face * d.kind.faces, d.kind.h * d.sc, 1);
      d.spr.material.rotation = Math.sin(d.ph * (6 + run * 9)) * run * 0.07 * d.face;
    }
  }
}
// ======== the reference games, Eden Roc style ========
// Smuggler's Run: when you're carrying, a crew truck comes after your load. Ram you and they take a cut.
const loaded = () => S.kdu >= 40 || trunkCount(S.trunk || {}) > 0;
let chaseT = 120 + Math.random() * 60;
// Jan 1 phone test: a fight came every ten seconds. Now nothing can force a fight until this clock runs out, and it resets after every fight
let fightQuietUntil = 150;
const fightsAllowed = () => S.time >= fightQuietUntil;
function chaseRoute(car, dt) {
  const c = car.chase; c.t += dt; c.rr -= dt;
  if (c.rr <= 0) { c.rr = 2; G_ROADS = G_ROADS || buildGraph(W); car.run = makeRunner(car.who, route(G_ROADS, car.run.x, car.run.z, T.x, T.z), 26 + Math.random() * 3); car.wait = 0; }
  const d = Math.hypot(car.run.x - T.x, car.run.z - T.z);
  c.far = d > 300 ? (c.far || 0) + dt : 0;
  if (c.far > 3 || c.t > 60 || !loaded()) {
    car.chase = null; sendCar(car, false);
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
  const madOut = TRAFFIC.some(c => standing(c.who) === 'mad');
  chaseT = madOut ? 100 + Math.random() * 60 : 170 + Math.random() * 100;
  if (S.time < fightQuietUntil - 20) { chaseT = fightQuietUntil - 20 - S.time + 5; return; }
  let best = null, bd = 1e9;
  // whoever is mad at you comes looking from farther away; friends and your own riders never chase you
  for (const c of TRAFFIC) { if (!c.run || c.bump > 0 || S.riders.includes(c.who) || standing(c.who) === 'friend') continue; const d = Math.hypot(c.run.x - T.x, c.run.z - T.z), lim = standing(c.who) === 'mad' ? 1100 : 520, sc = d - (standing(c.who) === 'mad' ? 600 : 0); if (d < lim && d > 60 && sc < bd) { bd = sc; best = c; } }
  if (!best) return;
  best.chase = { t: 0, rr: 0 }; const nm = CREWK[best.who].name;
  ipo(`${nm} stay chasing you fo your load! Lose um or stash um.`); setTimeout(() => react('chase'), 2500); narrate('chase', { chance: 0.7 }); beep(300, .12, 'square', .05); setTimeout(() => beep(240, .16, 'square', .05), 140);
  punch('chase', { x: best.run.x, z: best.run.z, title: nm.toUpperCase() + ' IS ON YOU', sub: 'LOSE THEM OR STASH AT FLASHTOWN', color: CREWK[best.who].color });
}
// What a ram or a jack takes off you: a cut of the Kudoken on you and some of the trunk.
function takeFrom(cutKdu, cutTrunk, maxItems) {
  const k = Math.round(S.kdu * cutKdu); S.kdu -= k; let items = 0; const tr = S.trunk || {};
  const keys = Object.keys(tr).filter(id => tr[id] > 0).sort(() => Math.random() - 0.5);
  for (const id of keys) { if (items >= maxItems) break; const n = Math.max(1, Math.floor(tr[id] * cutTrunk)); tr[id] -= n; items += n; if (tr[id] <= 0) delete tr[id]; }
  save(); nextJob(false); return { k, items };
}
function jack(src, how) {
  if (how === 'chase') {
    const nm = CREWK[src.who].name, r = takeFrom(0.3, 0.5, 2); src.chase = null; sendCar(src, false);
    pushFloater(VW / 2, VH * .34, `${nm.toUpperCase()} TOOK ${r.k} KDU${r.items ? ' + ' + r.items + ' ITEMS' : ''}`, '#fca5a5', 2);
    ipo(`${nm} wen jack ${r.k} KDU off you. Stash your Kudoken at FlashTown, brah.`);
    punch('jacked', { title: 'JACKED BY ' + nm.toUpperCase(), sub: '-' + r.k + ' KDU', color: '#ef4444', force: true });
  } else {
    const r = takeFrom(0.6, 0.5, 99);
    pushFloater(VW / 2, VH * .34, `JACKED! -${r.k} KDU${r.items ? ' -' + r.items + ' ITEMS' : ''}`, '#fca5a5', 2.2);
    ipo(`Jackers wen get you. ${r.k} KDU gone. Watch da dark trucks.`);
    punch('jacked', { title: 'JACKED', sub: '-' + r.k + ' KDU', color: src.color, force: true });
  }
  buzz(420, 4, [200, 60, 200]); S.kick = Math.max(S.kick, 0.6);
}

// Your hired crew get paid: 5 KDU a minute each while you drive. If you can't pay one, they hop out.
let wageT = 0;
function payCrew(dt) {
  if (!S.riders.length) { wageT = 0; return; }
  wageT += dt; if (wageT < 60) return; wageT = 0;
  for (const id of [...S.riders]) {
    const w = id === S.free ? 0 : price(id).wage;
    if (S.kdu >= w) S.kdu -= w;
    else { S.riders.splice(S.riders.indexOf(id), 1); talk(id, 'No pay, no ride. Shoots.'); setTimeout(() => dm(pickL(DM.quit)), 2600); }
  }
  if (S.riders.length && Math.random() < 0.3) react('pay');
  drawCrewWin();
  S.walletPulse = .3; save(); updateHud();
}
// ======== crew fights: Jungle Runnahs' own yard brawl, run as a road gauntlet ========
// Built from scratch for this game (Dec 31). A phone held sideways: the whole screen is the arena and the controls sit on top.
// If the phone stays upright the arena turns on its side so it still fills the screen.
// Both crews stand in the yard. One from each side fights at a time with whatever yard tool they brought:
// machete, stick, shovel, rake, o'o bar or a big rock.
// The rule is his gauntlet: win and you keep whatever health you have left and go straight at their next guy.
// Go down and your next guy steps in at full health against whatever their guy has left. Last crew with somebody standing wins.
let F = null;
const WEAPON_OF = { jessie: 'machete', '4waze': 'machete', dirtyblakk: 'machete', mantis: 'machete', dinny: 'machete', ryan: 'shovel', jeff: 'shovel', nonna: 'shovel', dave: 'shovel',
  ipo: 'stick', vidu: 'stick', dia: 'stick', pilot: 'stick', erv: 'rake', gavin: 'rake', monkey: 'rake', skippy: 'rake', tank: 'oobar', buffbro: 'oobar', shockbot: 'oobar', rich: 'oobar',
  jay: 'rock', maxwell: 'rock', fonk: 'rock' };
const GOON_TOOLS = ['machete', 'stick', 'shovel', 'rake', 'oobar', 'rock'];
let goonSeed = 0;
function fighterOf(id, extra = {}) { const c = CREWK[id]; return { id, name: c.name, color: c.color, img: crewImg[id], weapon: WEAPON_OF[id] || 'stick', hp: 100, max: 100, meter: 0, ...extra }; }
// the rest of a crew: real Eden Roc characters (3D model or jungle cut-out), never one already in the yard
// (Jan 1 phone test: the old stand-ins were 3D bodies painted dark in the crew color and read as shadows)
const FIGHT_LOOKS = ['gavin', 'jay', '4waze', 'rich', 'vidu', 'maxwell', 'buffbro', 'dia', 'dirtyblakk', 'erv', 'jeff', 'mantis', 'monkey', 'nonna', 'pilot', 'ryan', 'shockbot', 'tank', 'ipo'];
function goon(used) {
  const pool = FIGHT_LOOKS.filter(id => CREWK[id] && !used.has(id)), id = pool.length ? pool[Math.floor(Math.random() * pool.length)] : FIGHT_LOOKS[goonSeed++ % FIGHT_LOOKS.length];
  used.add(id); return fighterOf(id);
}

// ---- the fight view: a 3D yard behind, the scoreboard and controls in front, turned sideways on an upright phone ----
let FV = null;
const FL = { W: 960, H: 540, s: 1, rot: false, key: '' };
function fvEnsure() {
  if (FV) return FV;
  const wrap = document.createElement('div'); wrap.id = 'fightView';
  wrap.style.cssText = 'position:fixed;left:0;top:0;z-index:60;display:none;overflow:hidden;background:#000;touch-action:none;transform-origin:0 0';
  const gl = document.createElement('canvas'), hud = document.createElement('canvas');
  gl.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%'; hud.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;touch-action:none';
  wrap.append(gl, hud); document.body.appendChild(wrap);
  const R = new FX.THREE.WebGLRenderer({ canvas: gl, antialias: true, powerPreference: 'high-performance' });
  R.shadowMap.enabled = true; R.shadowMap.type = FX.THREE.PCFSoftShadowMap; R.outputColorSpace = FX.THREE.SRGBColorSpace;
  FV = { wrap, gl, hud, hg: hud.getContext('2d'), R, A: FX.makeArena(R) };
  hud.addEventListener('pointerdown', fcDown); hud.addEventListener('pointermove', fcMove);
  hud.addEventListener('pointerup', fcUp); hud.addEventListener('pointercancel', fcUp); hud.addEventListener('contextmenu', e => e.preventDefault());
  return FV;
}
function fvLayout() {
  const r = $('wrap').getBoundingClientRect(), w = Math.round(r.width) || innerWidth, h = Math.round(r.height) || innerHeight, key = w + 'x' + h; if (FL.key === key) return; FL.key = key;
  const rot = h > w, cw = rot ? h : w, ch = rot ? w : h, dpr = Math.min(isTouch ? 1.6 : 2, devicePixelRatio || 1);
  Object.assign(FL, { rot, cw, ch, H: 540, W: Math.round(540 * cw / ch), s: ch / 540, dpr });
  const st = FV.wrap.style; st.width = cw + 'px'; st.height = ch + 'px'; st.transform = rot ? `translateX(${w}px) rotate(90deg)` : 'none';
  FV.R.setPixelRatio(Math.min(dpr, 1.5)); FV.R.setSize(cw, ch, false);
  FV.hud.width = Math.round(cw * dpr); FV.hud.height = Math.round(ch * dpr);
  FV.A.camera.aspect = cw / ch; FV.A.camera.updateProjectionMatrix();
}
// a touch on the screen, in arena units (540 tall)
function toL(e) { let u = e.clientX, v = e.clientY; if (FL.rot) { u = e.clientY; v = FL.ch - e.clientX; } return [u / FL.s, v / FL.s]; }
const STAGES = { ryan: 'roosterisland', erv: 'flashtown', ipo: 'flashtown', jessie: 'flashtown', dinny: 'makuu', skippy: 'makuu', dave: 'makuu', jeff: 'makuu', fonk: 'makuu', dia: 'rainbowfalls', mantis: 'rainbowfalls' };
function stageFor(o) { return o.ghost ? 'kilauea' : !o.who ? 'edennova' : STAGES[o.who] || pickL(['edennova', 'flashtown', 'rainbowfalls']); }
setTimeout(() => { FX.loadModel('jessie'); FX.loadDolls(); }, 6000);

// ---- the moves. Times stretch or shrink with the tool: an o'o bar is slow and heavy, a stick is quick ----
// Dec 31 phone test: the first version was far too quick, so swings wind up and recover slower, people walk slower and each hit takes less
// Jan 1 phone test: still too fast, so another third slower all round
const MOVES = {
  light: { su: .38, ac: .26, rc: .6, kb: 1.15, stop: .095, stun: .62, shake: 7, buzz: 25, chip: .5, wind: 'windL', hit: 'swingL' },
  heavy: { su: .87, ac: .33, rc: 1.06, kb: 2, stop: .15, stun: .9, shake: 12, buzz: 45, chip: 1, wind: 'windH', hit: 'smashH', heavy: true },
  air: { su: .22, ac: .5, rc: .27, kb: 1.8, stop: .13, stun: .75, shake: 10, buzz: 38, chip: 1, wind: 'windH', hit: 'smashH' },
  power: { su: .74, ac: .32, rc: .94, kb: 3.4, stop: .24, stun: 1.1, shake: 22, buzz: 90, chip: 2, wind: 'windH', hit: 'smashH', down: true, power: true },
  // whatever you grabbed off the ground: slow, huge, knocks them flat
  item: { su: .85, ac: .34, rc: 1.1, kb: 3, stop: .22, stun: 1, shake: 20, buzz: 80, chip: 1.5, wind: 'windH', hit: 'smashH', heavy: true, down: true },
};
const DMG_SCALE = .28;
// things lying around the yard to pick up and smash people with. dmg before DMG_SCALE; uses = hits before it breaks
const ITEMS = {
  coconut: { name: 'COCONUT', dmg: 30, reach: 1.05, uses: 1, gy: .05 },
  block: { name: 'CINDER BLOCK', dmg: 44, reach: .95, uses: 1, gy: .03 },
  bamboo: { name: 'BAMBOO POLE', dmg: 24, reach: 1.75, uses: 2, gy: .035 },
  crate: { name: 'FRUIT CRATE', dmg: 34, reach: 1.05, uses: 1, gy: 0 },
};
function makeItem(kind) {
  const T = FX.THREE, g = new T.Group(), M = (c, r = .9) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: 0 });
  const add = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  if (kind === 'coconut') { const c = add(new T.SphereGeometry(.13, 14, 10), M('#6b4423', 1), 0, .1, 0); c.scale.set(1, 1.12, 1); }
  else if (kind === 'block') { const m = M('#8d8b86', 1); add(new T.BoxGeometry(.19, .39, .19), m, 0, .17, 0); add(new T.BoxGeometry(.2, .12, .12), M('#3f3e3b'), 0, .08, 0); add(new T.BoxGeometry(.2, .12, .12), M('#3f3e3b'), 0, .26, 0); }
  else if (kind === 'bamboo') { add(new T.CylinderGeometry(.03, .034, 1.55, 8), M('#a3b84c', .7), 0, .5, 0); for (let i = 0; i < 5; i++) add(new T.CylinderGeometry(.037, .037, .025, 8), M('#6b7a2a'), 0, -.2 + i * .34, 0); }
  else { const w = M('#b07a45'); for (let i = 0; i < 3; i++) add(new T.BoxGeometry(.3, .07, .26), w, 0, .04 + i * .1, 0); add(new T.BoxGeometry(.04, .28, .27), M('#7c5230'), .14, .14, 0); add(new T.BoxGeometry(.04, .28, .27), M('#7c5230'), -.14, .14, 0);
    for (let i = 0; i < 3; i++) add(new T.SphereGeometry(.05, 8, 6), M(['#f59e0b', '#facc15', '#f472b6'][i], .6), -.08 + i * .08, .3, 0); }
  return g;
}

// ---- specials: every fighter's POWER move is their own show. The yard freezes, the camera moves in, then all hell for two seconds ----
// Jan 1: "each fighters special move should be something insane and a real spectacle"
const SPECIALS = {
  jessie: { name: 'CLIFF JUMPAH DROP', fx: 'meteor', col: '#38bdf8', col2: '#e0f2fe', obj: 'water' },
  ipo: { name: 'FRUITY PUPPY JAR STORM', fx: 'rain', obj: 'jar', col: '#f472b6', col2: '#fde68a' },
  erv: { name: 'THORNY TOAD STAMPEDE', fx: 'swarm', obj: 'toad', col: '#84cc16', col2: '#fde047' },
  ryan: { name: 'ROOSTER ISLAND RAID', fx: 'swarm', obj: 'rooster', col: '#3fa9f5', col2: '#ef4444' },
  vidu: { name: 'FULL PAINT JOB', fx: 'volley', obj: 'paint', col: '#22d3ee', col2: '#f0abfc' },
  dirtyblakk: { name: 'PURPLE FOG BANK', fx: 'tornado', obj: 'smoke', col: '#a259ff', col2: '#e9d5ff' },
  jeff: { name: 'TINCTURE BOMB', fx: 'volley', obj: 'bottle', col: '#8bc34a', col2: '#d9f99d' },
  dia: { name: 'CARD OF DOOM', fx: 'tornado', obj: 'card', col: '#ef4444', col2: '#fde68a' },
  maxwell: { name: 'BOLT FROM THE BLUE', fx: 'beam', sky: true, col: '#f2c230', col2: '#ffffff' },
  shockbot: { name: 'TIRE AVALANCHE', fx: 'swarm', obj: 'tire', col: '#60a5fa', col2: '#e5e7eb' },
  tank: { name: 'FREIGHT TRAIN', fx: 'charge', obj: 'dust', col: '#b45309', col2: '#fcd34d' },
  buffbro: { name: 'FLEX QUAKE', fx: 'quake', obj: 'rockchunk', col: '#60a5fa', col2: '#fef3c7' },
  pilot: { name: 'DRONE SWARM STRIKE', fx: 'rain', obj: 'drone', col: '#7aa7ff', col2: '#f97316' },
  monkey: { name: 'BANANA BARRAGE', fx: 'rain', obj: 'banana', col: '#facc15', col2: '#fef9c3' },
  fonk: { name: 'LAVA GUAVA BOMB', fx: 'quake', obj: 'lava', col: '#f97316', col2: '#fde047' },
  gavin: { name: 'HAIL MARY', fx: 'volley', obj: 'football', col: '#0ea5e9', col2: '#e2e8f0', big: true },
  rich: { name: 'ROSE PETAL HURRICANE', fx: 'tornado', obj: 'petal', col: '#e11d48', col2: '#fde68a' },
  mantis: { name: 'MOTHERSHIP BEAM', fx: 'beam', sky: true, ufo: true, col: '#a3e635', col2: '#ecfccb' },
  '4waze': { name: 'FLAMING WHEELIE', fx: 'charge', obj: 'fire', bike: true, col: '#f97316', col2: '#fde047' },
  jay: { name: 'ENGINE DROP', fx: 'rain', obj: 'engine', col: '#14b8a6', col2: '#f59e0b', few: true },
  nonna: { name: 'MEATBALL METEOR SHOWER', fx: 'rain', obj: 'meatball', col: '#a855f7', col2: '#f87171' },
  dave: { name: 'FISH TSUNAMI', fx: 'swarm', obj: 'fish', col: '#65a30d', col2: '#7dd3fc' },
  skippy: { name: 'CAST NET CYCLONE', fx: 'tornado', obj: 'fish', col: '#38bdf8', col2: '#e0f2fe' },
  dinny: { name: 'POWER SURGE', fx: 'beam', col: '#fb7185', col2: '#fde68a' },
  _: { name: 'VOLCANO UPPERCUT', fx: 'quake', obj: 'lava', col: '#ef4444', col2: '#fb923c' },
};
const specOf = m => SPECIALS[m.id] || SPECIALS._;
const SPEC_DMG = 24;
function specObj(kind, def) {
  const T3 = FX.THREE, g = new T3.Group(), M = (c, o = {}) => new T3.MeshStandardMaterial({ color: c, roughness: .6, metalness: 0, ...o }), B = (c, o = {}) => new T3.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, ...o });
  const add = (geo, m, x = 0, y = 0, z = 0) => { const o = new T3.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  switch (kind) {
    case 'jar': add(new T3.CylinderGeometry(.13, .13, .24, 12), M('#f9a8d4', { emissive: '#f472b6', emissiveIntensity: .25 })); add(new T3.CylinderGeometry(.135, .135, .06, 12), M('#ffffff'), 0, .15); break;
    case 'toad': { const b = add(new T3.SphereGeometry(.32, 12, 8), M('#65a30d')); b.scale.set(1.2, .7, 1); add(new T3.SphereGeometry(.08, 8, 6), M('#fde047'), .12, .2, .18); add(new T3.SphereGeometry(.08, 8, 6), M('#fde047'), .12, .2, -.18); break; }
    case 'rooster': { const b = add(new T3.SphereGeometry(.26, 10, 8), M('#f5f5f4')); b.scale.set(1.2, 1, .9); add(new T3.SphereGeometry(.14, 8, 6), M('#f5f5f4'), .24, .22); add(new T3.BoxGeometry(.06, .12, .04), M('#dc2626'), .26, .38); add(new T3.ConeGeometry(.05, .12, 6), M('#f59e0b'), .4, .22).rotation.z = -Math.PI / 2; add(new T3.ConeGeometry(.16, .3, 6), M('#1e3a8a'), -.3, .18).rotation.z = 1; break; }
    case 'paint': { const cs = ['#22d3ee', '#f0abfc', '#fde047', '#4ade80', '#fb7185']; add(new T3.SphereGeometry(.16, 10, 8), M(cs[Math.floor(Math.random() * cs.length)], { emissiveIntensity: .3 })); break; }
    case 'smoke': add(new T3.SphereGeometry(.45, 10, 8), B(def.col, { opacity: .55 })); break;
    case 'bottle': add(new T3.CylinderGeometry(.09, .11, .26, 10), M('#4d7c0f', { transparent: true, opacity: .85, emissive: '#84cc16', emissiveIntensity: .4 })); add(new T3.CylinderGeometry(.03, .03, .1, 6), M('#78350f'), 0, .17); break;
    case 'card': { const c = add(new T3.PlaneGeometry(.34, .5), new T3.MeshBasicMaterial({ color: '#fff7ed', side: T3.DoubleSide })); add(new T3.PlaneGeometry(.24, .38), new T3.MeshBasicMaterial({ color: def.col, side: T3.DoubleSide }), 0, 0, .002); c.renderOrder = 2; break; }
    case 'tire': add(new T3.TorusGeometry(.34, .14, 8, 16), M('#18181b', { roughness: .9 })); add(new T3.CylinderGeometry(.2, .2, .16, 10), M('#9ca3af', { metalness: .6 })).rotation.x = Math.PI / 2; break;
    case 'rockchunk': case 'lava': { const r = add(new T3.DodecahedronGeometry(.22, 0), M(kind === 'lava' ? '#1c1917' : '#57534e', { flatShading: true, emissive: kind === 'lava' ? '#f97316' : '#000', emissiveIntensity: kind === 'lava' ? .8 : 0 })); r.scale.set(1, .8, 1.1); break; }
    case 'drone': add(new T3.BoxGeometry(.3, .08, .3), M('#1f2937', { metalness: .5 })); for (const [x, z] of [[.2, .2], [-.2, .2], [.2, -.2], [-.2, -.2]]) add(new T3.CylinderGeometry(.11, .11, .01, 10), B('#cbd5e1', { opacity: .6 }), x, .06, z); add(new T3.SphereGeometry(.05, 6, 4), B('#f97316'), 0, -.06); break;
    case 'banana': { const b = add(new T3.CapsuleGeometry(.06, .3, 4, 8), M('#facc15')); b.rotation.z = .6; break; }
    case 'football': { const b = add(new T3.SphereGeometry(.2, 12, 8), M('#7c2d12')); b.scale.set(1, 1, 1.75); add(new T3.BoxGeometry(.02, .02, .3), M('#fff'), 0, .2); break; }
    case 'petal': add(new T3.CircleGeometry(.09, 6), new T3.MeshBasicMaterial({ color: Math.random() < .2 ? def.col2 : def.col, side: T3.DoubleSide })).scale.set(1, 1.6, 1); break;
    case 'engine': add(new T3.BoxGeometry(.7, .5, .5), M('#52525b', { metalness: .7, roughness: .35 })); for (let i = 0; i < 4; i++) add(new T3.CylinderGeometry(.07, .07, .2, 8), M('#a1a1aa', { metalness: .8 }), -.24 + i * .16, .32); add(new T3.BoxGeometry(.75, .1, .55), M('#0f766e'), 0, -.2); break;
    case 'meatball': add(new T3.DodecahedronGeometry(.24, 1), M('#7c2d12', { roughness: 1, flatShading: true })); break;
    case 'fish': { const b = add(new T3.SphereGeometry(.2, 10, 8), M(Math.random() < .5 ? '#7dd3fc' : '#94a3b8', { metalness: .5, roughness: .3 })); b.scale.set(1.8, .8, .5); add(new T3.ConeGeometry(.14, .2, 4), M('#38bdf8'), -.4, 0).rotation.z = Math.PI / 2; break; }
    default: add(new T3.SphereGeometry(.14, 8, 6), B(Math.random() < .5 ? def.col : def.col2, { blending: T3.AdditiveBlending, opacity: .95 }));
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
// a flying thing in the yard: moves, spins, falls, bounces, fades
function part(kind, def, x, y, z, vx, vy, vz, o = {}) {
  const m = specObj(kind, def); m.position.set(x, y, z); FV.A.scene.add(m);
  const q = { m, vx, vy, vz, g: o.g ?? 14, rs: o.rs ?? (Math.random() - .5) * 12, life: o.life ?? 2.6, t: 0, delay: o.delay || 0, bounce: o.bounce ?? .35, grow: o.grow || 0, scale: o.scale || 1, fade: o.fade, orbit: o.orbit };
  m.scale.setScalar(q.scale); m.visible = !q.delay; F.parts.push(q); return q;
}
function stepParts(dt) {
  F.parts = F.parts.filter(q => {
    if (q.delay > 0) { q.delay -= dt; if (q.delay <= 0) q.m.visible = true; return true; }
    q.t += dt; const m = q.m;
    if (q.orbit) { const o = q.orbit; o.a += o.w * dt; o.y += o.vy * dt; o.r += o.dr * dt; m.position.set(o.cx + Math.cos(o.a) * o.r, o.y, Math.sin(o.a) * o.r * .6); }
    else { q.vy -= q.g * dt; m.position.x += q.vx * dt; m.position.y += q.vy * dt; m.position.z += q.vz * dt; if (m.position.y < .15 && q.vy < 0) { m.position.y = .15; q.vy = -q.vy * q.bounce; q.vx *= .6; q.vz *= .6; } }
    m.rotation.x += q.rs * dt; m.rotation.y += q.rs * .7 * dt;
    if (q.grow) m.scale.setScalar(q.scale * (1 + q.grow * q.t));
    if (q.fade) m.traverse(o => { if (o.material) { o.material.transparent = true; o.material.opacity = Math.max(0, 1 - q.t / q.life); } });
    if (q.t > q.life) { FV.A.scene.remove(m); return false; }
    return true;
  });
  for (const r of F.rings) { r.t += dt; const k = r.t / r.life; r.m.scale.setScalar(.2 + k * r.size); r.m.material.opacity = Math.max(0, .9 * (1 - k)); }
  F.rings = F.rings.filter(r => { if (r.t > r.life) { FV.A.scene.remove(r.m); return false; } return true; });
}
function ring(x, y, col, size = 6, life = .7, flat = true) {
  const T3 = FX.THREE, m = new T3.Mesh(new T3.TorusGeometry(1, .07, 6, 40), new T3.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, blending: T3.AdditiveBlending }));
  m.position.set(x, y, 0); if (flat) m.rotation.x = Math.PI / 2; FV.A.scene.add(m); F.rings.push({ m, t: 0, life, size });
}
function burst(def, x, y, n = 36, sp = 7) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, b = Math.random() * 3.14 - 1.57; part('orb', def, x, y, 0, Math.cos(a) * Math.cos(b) * sp, Math.sin(b) * sp + 2, Math.sin(a) * Math.cos(b) * sp * .5, { g: 6, life: .9 + Math.random() * .5, fade: true, scale: .6 + Math.random() }); } }
function startSpecial(p) {
  const o = F.p[1 - p.side], def = specOf(p.m);
  p.st = 'special'; p.t = 0; p.vx = 0; p.chain = 0; p.m.meter = 0;
  F.spc = { p, o, def, t: 0, hit: false, x0: p.x, fired: false };
  F.shake = Math.max(F.shake, 6); buzz(60, 1); beep(180, .5, 'sawtooth', .06); setTimeout(() => beep(360, .4, 'sawtooth', .05), 160); setTimeout(() => beep(720, .35, 'square', .04), 330);
  // aura: orbs swirl up around them while they power up
  for (let i = 0; i < 26; i++) part('orb', def, p.x, .2, 0, 0, 0, 0, { orbit: { cx: p.x, a: i * .9, w: 7 + Math.random() * 3, y: .1 + Math.random() * .4, vy: 1.4 + Math.random(), r: .7 + Math.random() * .3, dr: -.2 }, life: .95, fade: true, scale: .7 });
  ring(p.x, .06, def.col, 3, .9);
}
function fireSpecial(S2) {
  const { p, o, def } = S2, dir = Math.sign(o.x - p.x) || p.face, ox = o.x, f = dir;
  switch (def.fx) {
    case 'rain': { const n = def.few ? 5 : 26; for (let i = 0; i < n; i++) part(def.obj, def, ox + (Math.random() - .5) * (def.few ? 1.2 : 3.2), 7 + Math.random() * 5, (Math.random() - .5) * 1.4, (Math.random() - .5) * 1.5, -2, 0, { delay: i / n * .55, life: 2.4, scale: def.few ? 1.3 : 1.15, bounce: .3 }); break; }
    case 'volley': { const n = def.big ? 1 : 12; for (let i = 0; i < n; i++) { const tt = .8, dx = ox - p.x; part(def.obj, def, p.x + f * .4, 1.5, 0, dx / tt, 5.5 + Math.random(), (Math.random() - .5) * .8, { g: 13, delay: i * .06, life: 1.6, scale: def.big ? 3.2 : 1.3, rs: def.big ? 0 : undefined }); } break; }
    case 'swarm': for (let i = 0; i < 18; i++) part(def.obj, def, p.x - f * (3 + Math.random() * 5), .35 + Math.random() * .4, (Math.random() - .5) * 1.6, f * (9 + Math.random() * 3), def.obj === 'fish' ? 3 + Math.random() * 3 : 1.5 + Math.random(), 0, { g: def.obj === 'fish' ? 6 : 10, bounce: .7, life: 2.2, delay: Math.random() * .5, scale: 1.2, rs: def.obj === 'tire' ? 0 : undefined }); break;
    case 'tornado': for (let i = 0; i < 40; i++) part(def.obj, def, p.x, .3, 0, 0, 0, 0, { orbit: { cx: p.x, a: i * .5, w: 9, y: .2 + i * .05, vy: 1.2, r: .8, dr: .5 }, life: .8, scale: 1.1 }); break;
    case 'beam': break; // drawn live in stepSpecial
    case 'quake': p.vy = 0; break;
    default: break;
  }
  ring(p.x, .06, def.col2, 5, .8);
}
// moves that carry on over time: the beam, the quake running along the ground, the charge, the meteor
function stepSpecialFx(S2, dt) {
  const { p, o, def } = S2, t = S2.t, dir = Math.sign(o.x - p.x) || p.face;
  if (def.fx === 'tornado' && t > 1.55 && !S2.thrown) { S2.thrown = true; for (const q of F.parts) if (q.orbit) { const mp = q.m.position; q.orbit = null; q.vx = (o.x - mp.x) * 2.4 + (Math.random() - .5); q.vy = (1.3 - mp.y) * 2.2 + 2; q.vz = -mp.z * 2; q.g = 5; q.life = q.t + .9; } }
  if (def.fx === 'quake' && t > .95 && t < 1.9) {
    const k = (t - .95) / .9, lead = p.x + dir * k * Math.abs(o.x - p.x);
    if (Math.random() < .7) part(def.obj, def, lead + (Math.random() - .5) * .4, .2, (Math.random() - .5) * .8, (Math.random() - .5) * 2, 6 + Math.random() * 5, 0, { g: 16, life: 1.4, scale: 1 + Math.random() * .8 });
    if (Math.random() < .35) ring(lead, .06, def.col, 2.2, .5);
  }
  if (def.fx === 'quake' && t > .9 && t < 1.05) { p.y = Math.sin((t - .9) / .15 * Math.PI) * .6; }
  if (def.fx === 'charge' && t > .95 && t < 2.0) {
    const k = Math.min(1, (t - .95) / .95), tx = o.x - dir * .7; p.x = S2.x0 + (tx - S2.x0) * k * k; p.face = dir;
    part(def.obj === 'fire' ? 'orb' : 'orb', def, p.x - dir * .3, .3 + Math.random() * 1.2, (Math.random() - .5) * .5, -dir * 2, 1 + Math.random() * 2, 0, { g: 2, life: .6, fade: true, scale: .9 + Math.random() });
  }
  if (def.fx === 'meteor') {
    if (t > .9 && t < 1.5) { p.y = ((t - .9) / .6) ** 1.6 * 9; }
    else if (t >= 1.5 && t < 2.0) { const k = (t - 1.5) / .5; p.x = o.x - dir * .6; p.y = 9 * (1 - k * k); part('orb', def, p.x, p.y + 1, 0, (Math.random() - .5) * 2, 4, 0, { g: 0, life: .4, fade: true, scale: 1.4 }); }
    else if (t >= 2.0) p.y = 0;
  }
  // the beam: a fat glowing column, from their hands or out of the sky, with lightning crawling down it
  const beamOn = def.fx === 'beam' && t > .95 && t < 2.3;
  if (beamOn) {
    const T3 = FX.THREE;
    if (!S2.beam) { S2.beam = new T3.Group(); const m = new T3.Mesh(new T3.CylinderGeometry(1, 1, 1, 16, 1, true), new T3.MeshBasicMaterial({ color: def.col, transparent: true, opacity: .75, depthWrite: false, blending: T3.AdditiveBlending, side: T3.DoubleSide })), core = new T3.Mesh(new T3.CylinderGeometry(.4, .4, 1, 10, 1, true), new T3.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .9, depthWrite: false, blending: T3.AdditiveBlending }));
      S2.beam.add(m, core); FV.A.scene.add(S2.beam);
      if (def.ufo) { const u = new T3.Group(), d = new T3.Mesh(new T3.SphereGeometry(1.6, 20, 10), new T3.MeshStandardMaterial({ color: '#9ca3af', metalness: .8, roughness: .25 })); d.scale.set(1, .22, 1); const top = new T3.Mesh(new T3.SphereGeometry(.6, 14, 8, 0, 6.3, 0, 1.6), new T3.MeshStandardMaterial({ color: '#a3e635', emissive: '#65a30d', emissiveIntensity: .8, transparent: true, opacity: .85 })); top.position.y = .2; u.add(d, top); for (let i = 0; i < 8; i++) { const l = new T3.Mesh(new T3.SphereGeometry(.09, 6, 4), new T3.MeshBasicMaterial({ color: '#fde047' })); l.position.set(Math.cos(i * .785) * 1.4, -.05, Math.sin(i * .785) * 1.4); u.add(l); } S2.ufo = u; FV.A.scene.add(u); }
    }
    const k = Math.min(1, (t - .95) / .2) * Math.min(1, (2.3 - t) / .25), w = (.35 + .12 * Math.sin(t * 60)) * k;
    let a, b; if (def.sky) { a = new T3.Vector3(o.x, 14, 0); b = new T3.Vector3(o.x, 0, 0); } else { a = new T3.Vector3(p.x + dir * .5, 1.35, 0); b = new T3.Vector3(o.x, 1.25, 0); }
    const mid = a.clone().add(b).multiplyScalar(.5), len = a.distanceTo(b);
    S2.beam.position.copy(mid); S2.beam.quaternion.setFromUnitVectors(new T3.Vector3(0, 1, 0), b.clone().sub(a).normalize()); S2.beam.scale.set(w, len, w);
    if (S2.ufo) { S2.ufo.position.set(o.x, 7.5 + Math.sin(t * 3) * .2, 0); S2.ufo.rotation.y += dt * 3; }
    if (Math.random() < .8) { const f = Math.random(); part('orb', def, a.x + (b.x - a.x) * f + (Math.random() - .5) * .6, a.y + (b.y - a.y) * f + (Math.random() - .5) * .6, 0, (Math.random() - .5) * 3, (Math.random() - .5) * 3, 0, { g: 0, life: .35, fade: true, scale: .8 }); }
    if (Math.random() < .25) ring(b.x, def.sky ? .06 : 1.25, def.col2, 2, .35, def.sky);
  } else if (S2.beam && t >= 2.3) { FV.A.scene.remove(S2.beam); S2.beam = null; }
  if (S2.ufo && t >= 2.6) { S2.ufo.position.y += dt * 12; if (t > 3.0) { FV.A.scene.remove(S2.ufo); S2.ufo = null; } }
}
function landSpecial(S2) {
  const { p, o, def } = S2, dir = Math.sign(o.x - p.x) || p.face, pow = p.side ? .8 + F.lvl * .32 : 1, dmg = SPEC_DMG * pow;
  burst(def, o.x, 1.2, 46, 8); ring(o.x, .06, def.col, 7, .8); ring(o.x, 1.2, def.col2, 4, .6, false);
  F.shake = 34; F.koFlash = .12; F.flashCol = def.col; thud(1); buzz(320, 4, [120, 50, 200]); F.cheer[p.side] = 1.2;
  F.fx.push({ k: 'spark', x: o.x, y: 1.3, t: 0, col: def.col2, big: true });
  o.m.hp = Math.max(0, o.m.hp - dmg); o.flash = .2; p.combo = 1; p.comboT = 0;
  if (o.m.hp <= 0) { koHit(p, o, o.x, 1.3, dir); return; }
  dropHeld(o); o.st = 'down'; o.t = 0; o.landed = false; o.vy = 6.5; o.vx = dir * 4.5;
}
function stepSpecial(dt) {
  const S2 = F.spc, rate = S2.t > 1.78 && S2.t < 2.28 ? .3 : 1, h = dt * rate; S2.t += h; const { p, o } = S2;
  p.t = S2.t;
  if (!S2.fired && S2.t >= .9) { S2.fired = true; fireSpecial(S2); }
  stepSpecialFx(S2, h);
  stepParts(h);
  if (!S2.hit && S2.t >= 2.0) { S2.hit = true; landSpecial(S2); }
  // the one who got hit flies while the yard is still slow
  if (S2.hit) { o.vy -= GRAV * h; o.y = Math.max(0, o.y + o.vy * h); o.x = clamp(o.x + o.vx * h, -WALL, WALL); if (o.y === 0) { o.vx *= Math.pow(.02, h); if (o.vy < 0) o.vy = 0; } o.t += h; }
  if (S2.t >= 3.0) {
    if (S2.beam) FV.A.scene.remove(S2.beam); if (S2.ufo) FV.A.scene.remove(S2.ufo);
    p.y = 0; p.x = clamp(p.x, -WALL, WALL); if (p.st === 'special') { p.st = 'idle'; p.t = 0; }
    F.spc = null;
  }
}

const ITEM_KINDS = Object.keys(ITEMS);
function dropItemOnGround(it, x) {
  it.held = null; it.x = clamp(x, -WALL + .3, WALL - .3); FV.A.scene.add(it.mesh);
  it.mesh.quaternion.identity(); it.mesh.rotation.set(0, it.kind === 'bamboo' ? 0 : Math.random() * 6.28, it.kind === 'bamboo' ? Math.PI / 2 : 0); it.mesh.position.set(it.x, ITEMS[it.kind].gy, it.z);
}
function spawnItem() {
  const taken = F.items.filter(i => !i.held).map(i => i.x); let x = 0;
  for (let k = 0; k < 12; k++) { x = rnd(-3.6, 3.6); if (taken.every(t => Math.abs(t - x) > 1.1) && F.p.every(p => Math.abs(p.x - x) > .8)) break; }
  const kind = pickL(ITEM_KINDS, 'item'), it = { kind, x, z: .32, held: null, uses: ITEMS[kind].uses, mesh: makeItem(kind) };
  F.items.push(it); dropItemOnGround(it, x); return it;
}
const itemNear = p => F.items.find(i => !i.held && Math.abs(i.x - p.x) < .85);
function dropHeld(p) { if (p.item) { const it = p.item; p.item = null; dropItemOnGround(it, p.x - p.face * .4); } }
function breakItem(p) {
  const it = p.item; p.item = null; F.items = F.items.filter(i => i !== it); it.mesh.parent && it.mesh.parent.remove(it.mesh);
  F.fx.push({ k: 'dust', x: p.x + p.face * .9, y: .9, t: 0 }); beep(180, .12, 'sawtooth', .07); beep(95, .2, 'square', .06);
}
const GRAV = 15, WALL = 4.4;
function moveDmg(p, name) { if (name === 'item') return DMG_SCALE * ITEMS[p.atk.kind].dmg; const w = FX.WEAPONS[p.m.weapon]; return DMG_SCALE * (name === 'light' ? w.light : name === 'power' ? w.heavy * 1.6 : w.heavy * (name === 'air' ? .85 : 1)); }
function moveReach(p, name) { if (name === 'item') return ITEMS[(p.atk && p.atk.kind) || (p.item && p.item.kind) || 'coconut'].reach; const w = FX.WEAPONS[p.m.weapon]; return w.reach + (name === 'heavy' ? .12 : name === 'power' ? .35 : 0); }

// ---- everyone in the yard ----
function makeView(m, side) {
  const v = { m, side, root: new FX.THREE.Group(), body: null, wpn: FX.makeWeapon(m.weapon), x: side ? 6 : -6, y: 0, z: -1.8, face: side ? -1 : 1, tilt: 0,
    st: 'side', t: 0, vx: 0, vy: 0, stun: 0, flash: 0, combo: 0, comboT: 0, chain: 0, wpnT: 0, gx: null, gz: null };
  FV.A.scene.add(v.root);
  v.ready = (async () => {
    let b = null;
    const mid = m.id ? (FX.MODELS.includes(m.id) ? m.id : null) : m.model;
    if (mid) { const g = await FX.loadModel(mid); if (g) b = new FX.Rig(g, { shade: m.id ? null : m.shade, height: 1.78 * (m.size || 1) }); }
    if (!b && m.id) { const D = await FX.loadDolls(); if (D[m.id]) b = new FX.Doll(m.id, D[m.id]); }
    if (!b) b = new FX.Card(m.id && crewImg[m.id] && crewImg[m.id].src ? crewImg[m.id].src : 'art/crew/jessie.webp');
    if (!m.id && b.kind !== 'rig') b.root.traverse(o => { if (o.material) o.material.color = new FX.THREE.Color(m.shade).multiplyScalar(.35); });
    v.body = b; v.root.add(b.root); b.tiltG.add(v.wpn);
  })();
  return v;
}
// where each crew waits: lined up at their end of the yard; the ones who went down lie there too
function sideSpots() {
  [0, 1].forEach(side => {
    const team = side ? F.theirs : F.mine, act = side ? F.b : F.a; let i = 0;
    team.forEach((m, j) => { if (j === act) return; const v = F.view.get(m);
      v.gx = (side ? 1 : -1) * (2.9 + i * .78); v.gz = -1.5 - (i % 2) * .7; i++; });
  });
}
function startX(side) { return side ? 1.5 : -1.5; }
function enterBout() {
  const a = F.view.get(F.mine[F.a]), b = F.view.get(F.theirs[F.b]);
  F.p = [a, b];
  for (const v of F.p) { if (v.st === 'side' || v.st === 'out' || v.st === 'win') { v.st = 'idle'; v.t = 0; } v.gx = startX(v.side); v.gz = 0; v.combo = 0; v.chain = 0; }
  F.winner = null;
  sideSpots();
}

function startFight(o) {
  if (S.mode !== 'drive' || F) return;
  goonSeed = Math.floor(Math.random() * 40);
  const mine = ['jessie', ...S.riders.filter(id => CREWK[id])].map(id => fighterOf(id));
  const used = new Set(mine.map(m => m.id));
  let theirs, name, color;
  if (o.ghost) {
    name = o.ghost.name; color = o.ghost.color;
    theirs = [1, 2, 3].map(() => goon(used));
  } else if (!o.who || !CREWK[o.who]) {
    // a neighbor sitting on your stock: whoever they have around the yard
    name = o.spot ? o.spot.name.replace("'s place", '') : 'Somebody'; color = '#a8a29e';
    theirs = Array.from({ length: 1 + Math.floor(Math.random() * 3) }, () => goon(used));
  } else {
    const c = CREWK[o.who]; name = c.name; color = c.color;
    // they bring whoever's riding with them: up to their truck's seats, three at most
    const seats = Math.min(3, (() => { try { return seatsFor(o.who); } catch (e) { return 2; } })()), n = Math.floor(Math.random() * (seats + 1));
    used.add(o.who); theirs = [fighterOf(o.who), ...Array.from({ length: n }, () => goon(used))];
  }
  // the DM rolls initiative: whoever wins the roll starts with some power built up
  const rMe = 1 + Math.floor(Math.random() * 20), rThem = 1 + Math.floor(Math.random() * 20), meFirst = rMe + mine.length >= rThem + theirs.length;
  dm(pickL(DM.encounter) + ` You roll ${rMe}${mine.length > 1 ? ' +' + (mine.length - 1) : ''}, they roll ${rThem}${theirs.length > 1 ? ' +' + (theirs.length - 1) : ''}. ` + pickL(meFirst ? DM.first : DM.second));
  (meFirst ? mine : theirs)[0].meter = 40;
  fvEnsure();
  F = { meFirst, mine, theirs, a: 0, b: 0, round: 1, name, color, who: o.who || null, ghost: o.ghost || null, car: o.car || null, after: o.after || null,
    t: 0, st: 'intro', stT: 2.4, end: null, ready: false, view: new Map(), p: [], balls: [], rocks: [], items: [], fx: [], parts: [], rings: [], spc: null, ban: null, cap: null, winner: null,
    keys: {}, stick: { id: null, x: 0 }, btn: new Map(), buf: null, jumpAt: -9, stop: 0, slow: 0, shake: 0, acc: 0, cheer: [0, 0], koFlash: 0, camX: 0,
    lvl: o.ghost ? .48 : !o.who ? .36 : .55 };
  // the narrator explains it once in full, then keeps it short
  const first = !S.seen.includes('gauntlet'); if (first) { S.seen.push('gauntlet'); save(); F.stT = 5.4; }
  narrate('fight', { force: true, now: true, noCaption: true });
  setCap(`${mine.length} on ${theirs.length}. One at a time.`);
  // everybody comes out into the yard: both crews line up at their end, the first two walk out
  [...mine.map(m => [m, 0]), ...theirs.map(m => [m, 1])].forEach(([m, side]) => F.view.set(m, makeView(m, side)));
  Promise.all([...F.view.values()].map(v => v.ready)).then(() => { if (F) F.ready = true; }).catch(() => { if (F) F.ready = true; });
  sideSpots(); for (const v of F.view.values()) { v.x = v.gx; v.z = v.gz; }
  enterBout(); for (const v of F.p) { v.x = v.side ? 3.2 : -3.2; v.z = -.8; }
  for (let i = 0; i < 3; i++) spawnItem();
  F.say = sayPair();
  FV.A.setStage('art/fight/stages/' + stageFor(o) + '.webp');
  if (S.cine) S.cine = null;
  T.v = 0; S.mode = 'fight'; releaseAll(); document.body.classList.add('fight');
  FL.key = ''; fvLayout(); FV.wrap.style.display = 'block';
  beep(196, .18, 'square', .09); setTimeout(() => beep(147, .22, 'square', .09), 130);
  if (FILM.has('action/fight')) FILM.play('action/fight', 'FIGHT', name.toUpperCase());
}
function releaseAll() { wheelPointer = gasPointer = brakePointer = revPointer = null; P.targetSteer = P.gasTarget = P.brakeTarget = P.revTarget = 0; P.gas = P.brake = P.rev = 0; pointers.clear(); }
const alive = team => team.filter(f => f.hp > 0);
const teamHp = team => team.reduce((s, f) => s + Math.max(0, f.hp), 0), teamMax = team => team.reduce((s, f) => s + f.max, 0);
function setCap(text) { if (F && text) F.cap = { text, t: 0 }; }
function banner(text, sub, dur = 1, color) { F.ban = { text, sub, t: 0, dur, color }; }
function sfx(name) { try { const a = new Audio('art/fight/sfx/' + name + '.mp3'); a.volume = .8; a.play().catch(() => {}); } catch (e) {} }
function thud(power) { beep(70 + Math.random() * 20, .1 + power * .06, 'square', .08 + power * .05); beep(150 + Math.random() * 60, .05, 'sawtooth', .05); }

// a fighter goes down: the next one on that side steps in fresh and the winner stays as they are
function knockOut(side) {
  const team = side ? F.theirs : F.mine, f = team[side ? F.b : F.a];
  f.hp = 0; F.st = 'ko'; F.stT = 2.9;
  const other = (side ? F.mine[F.a] : F.theirs[F.b]), nextT = alive(team)[0], left = Math.round(other.hp / other.max * 100);
  // the storyteller only calls for the next one when there is a next one
  const told = nextT ? narrate(side ? 'kowin' : 'kolose', { force: true, now: true, noCaption: true }) : null;
  setCap(nextT ? `${nextT.name} steps in.` : '');
  if (side) ipo(pickL([`${f.name} stay sleeping. Next!`, `Down goes ${f.name}!`, `${f.name} is done.`]));
}
function sayPair() {
  const pick = f => pickL(FIGHT_TALK[f.id] || FIGHT_TALK.goon), a = F.mine[F.a], b = F.theirs[F.b], r = [pick(a), pick(b)];
  const vid = f => FIGHT_TALK[f.id] ? f.id : 'goon'; setTimeout(() => voice(vid(a), r[0]), 400); setTimeout(() => voice(vid(b), r[1]), 2000);
  return r;
}
function nextBout() {
  if (!alive(F.theirs).length) return fightOver(true);
  if (!alive(F.mine).length) return fightOver(false);
  const a = F.mine[F.a], b = F.theirs[F.b];
  if (a.hp <= 0) { F.view.get(a).st = 'out'; F.a = F.mine.indexOf(alive(F.mine)[0]); }
  if (b.hp <= 0) { F.view.get(b).st = 'out'; F.b = F.theirs.indexOf(alive(F.theirs)[0]); }
  F.round++; F.st = 'intro'; F.stT = 2;
  F.balls = []; enterBout();
  for (const v of F.view.values()) if (v !== F.p[0] && v !== F.p[1]) dropHeld(v);
  if (F.items.filter(i => !i.held).length < 2) spawnItem();
  F.say = sayPair();
}

// ---- input: a thumb stick anywhere on the left half, three buttons on the right ----
const BTNS = [{ id: 'light', label: 'SWING', dx: 250, y: 455, r: 56 }, { id: 'heavy', label: 'SMASH', dx: 112, y: 418, r: 62 }, { id: 'power', label: 'POWER', dx: 160, y: 285, r: 47 }, { id: 'item', label: 'PICK UP', dx: 305, y: 322, r: 46 }];
function press(id) { if (!F) return; F.buf = { atk: id, at: F.t }; F.btn.set(id, .16); }
function fcDown(e) {
  e.preventDefault(); audioStart();
  if (!F) return; const [x, y] = toL(e);
  if (F.end) { if (F.end.t > 1.2) endFight(); return; }
  try { FV.hud.setPointerCapture(e.pointerId); } catch (er) { }
  if (x > FL.W * .5) {
    let best = null, bd = 1e9; for (const b of BTNS) { const d = Math.hypot(x - (FL.W - b.dx), y - b.y); if (d < bd) { bd = d; best = b; } }
    if (best && bd < best.r * 1.6) press(best.id); return;
  }
  F.stick = { id: e.pointerId, cx: x, cy: y, x: 0, kx: 0, ky: 0, up: false };
}
function fcMove(e) {
  if (!F || F.stick.id !== e.pointerId) return; const [x, y] = toL(e), s = F.stick, dx = x - s.cx, dy = y - s.cy;
  s.x = dx < -22 ? -1 : dx > 22 ? 1 : 0;
  if (dy < -52 && !s.up) { s.up = true; F.jumpAt = F.t; } if (dy > -28) s.up = false;
  const L = Math.hypot(dx, dy), k = L > 70 ? 70 / L : 1; s.kx = dx * k; s.ky = dy * k;
}
function fcUp(e) { if (F && F.stick.id === e.pointerId) F.stick = { id: null, x: 0 }; }
function fightKey(k, down) {
  if (!F) return;
  const map = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' }; if (map[k]) F.keys[map[k]] = down;
  if (!down) return;
  if (F.end) { if (F.end.t > 1.2) endFight(); return; }
  if (k === 'arrowup' || k === 'w' || k === ' ') F.jumpAt = F.t;
  if (k === 'e' || k === 'v') press('item');
  if (k === 'j' || k === 'z') press('light'); if (k === 'k' || k === 'x') press('heavy'); if (k === 'l' || k === 'c') press('power');
}
function playerInput(p) {
  const kx = (F.keys.right ? 1 : 0) - (F.keys.left ? 1 : 0);
  return { x: kx || F.stick.x, jump: F.t - F.jumpAt < .16, atk: F.buf && F.t - F.buf.at < .22 ? F.buf.atk : null };
}
// their fighter: closes in, swings when in range, holds back when it sees one coming. Ghost jackers and crew bosses are sharper than yard cousins.
function aiInput(p, o, h) {
  const A = p.ai || (p.ai = { t: 0, x: 0, saw: false }), d = Math.abs(o.x - p.x), lvl = F.lvl;
  A.t -= h; const inp = { x: A.x, jump: false, atk: null };
  const threat = (o.st === 'atk' && d < moveReach(o, o.atk.name) + .5) || F.balls.some(b => b.side !== p.side && Math.abs(b.x - p.x) < 2.2);
  if (threat && !A.saw) { A.saw = true; if (Math.random() < lvl * .75) { A.x = -p.face; A.t = .9; } }
  if (!threat) A.saw = false;
  if (A.t <= 0) {
    A.t = rnd(1.35, 2.4) / (.55 + lvl); const r = Math.random(), reach = moveReach(p, 'light');
    if (d > reach + .9) { A.x = p.face; if (p.m.meter >= 100 && r < .25 + lvl * .3) inp.atk = 'power'; else if (r < .05) inp.jump = true; }
    else if (d > reach - .05) { if (r < .5) A.x = p.face; else if (r < .5 + lvl * .3) { A.x = 0; inp.atk = 'heavy'; } else if (r < .9) A.x = 0; else { inp.jump = true; A.x = p.face; } }
    else { A.x = 0; if (r < .3 + lvl * .2) inp.atk = 'light'; else if (r < .48 + lvl * .12) inp.atk = 'heavy'; else if (r < .74) A.x = -p.face; else if (p.m.meter >= 100 && r > .9) inp.atk = 'power'; }
  }
  if (A.t > 0 && !p.item && ['idle', 'walk'].includes(p.st) && itemNear(p) && Math.random() < lvl * .012) inp.atk = 'item';
  if (p.st === 'atk' && p.atk.hit && p.atk.fu === undefined) p.atk.fu = Math.random() < lvl * .45;
  if (p.st === 'atk' && p.atk.fu) inp.atk = p.atk.name === 'light' && p.chain < 2 ? 'light' : 'heavy';
  if (p.st === 'jump' && d < 1.8 && Math.random() < lvl * .12) inp.atk = 'heavy';
  return inp;
}

// ---- the simulation, 60 steps a second ----
function canAtk(p, n) { return n !== 'power' || p.m.meter >= 100; }
function chainOK(prev, next, p) { return (prev === 'light' && (next === 'heavy' || (next === 'light' && p.chain < 2))) || ((prev === 'light' || prev === 'heavy') && next === 'power' && p.m.meter >= 100); }
function startAtk(p, n) {
  p.st = 'atk'; p.t = 0; p.atk = { name: n, hit: false, fired: false, kind: n === 'item' && p.item ? p.item.kind : null };
  p.chain = n === 'light' ? p.chain + 1 : 0;
  if (n === 'power') { startSpecial(p); return; }
  else beep(n === 'light' ? 420 : n === 'item' ? 220 : 300, .04, 'triangle', .025);
}
const wspeed = (p, n) => n === 'item' ? 1 : FX.WEAPONS[p.m.weapon].speed;
function tryHit(p, o, mv, n) {
  if (['ko', 'down', 'rise', 'side', 'out'].includes(o.st)) return;
  const dx = (o.x - p.x) * p.face, reach = moveReach(p, n); if (dx < -.15 || dx > reach) return;
  if (n === 'air' ? p.y - o.y > 1.6 : o.y > .9) return;
  p.atk.hit = true; landHit(p, o, mv, n, o.x - p.face * .3, 1.25 + Math.max(o.y, p.y * .5), p.face);
}
function landHit(p, o, mv, n, hx, hy, dir) {
  const blocked = o.y <= 0 && o.back && ['idle', 'walk', 'block'].includes(o.st);
  if (n === 'item' && p.item) { if (--p.item.uses <= 0) breakItem(p); }
  p.m.meter = Math.min(100, p.m.meter + (blocked ? 3 : 6)); o.m.meter = Math.min(100, o.m.meter + (blocked ? 3 : 4));
  const pow = p.side ? .8 + F.lvl * .32 : 1;
  if (blocked) {
    o.st = 'block'; o.t = 0; o.stun = mv.stun * .7; o.vx = dir * mv.kb * .75;
    o.m.hp = Math.max(1, o.m.hp - mv.chip * pow);
    F.stop = mv.stop * .55; F.shake = Math.max(F.shake, mv.shake * .4);
    F.fx.push({ k: 'spark', x: hx, y: hy, t: 0, col: '#93c5fd', big: false }); beep(1200, .05, 'triangle', .06); beep(700, .06, 'square', .03);
    if (o.side === 0) buzz(15, 1);
  } else {
    const dmg = moveDmg(p, n) * pow * (o.st === 'hit' ? .85 : 1);
    o.m.hp = Math.max(0, o.m.hp - dmg); o.flash = .1;
    p.combo = (o.st === 'hit' || (o.st === 'down' && o.y > 0)) ? p.combo + 1 : 1; p.comboT = 1.3;
    F.cheer[p.side] = .9;
    if (o.m.hp <= 0) return koHit(p, o, hx, hy, dir);
    const counter = o.st === 'atk';
    if (mv.down || o.y > 0 || (mv.heavy && counter)) { dropHeld(o); o.st = 'down'; o.t = 0; o.landed = false; o.vy = 4.2; o.vx = dir * mv.kb * .9; }
    else { o.st = 'hit'; o.t = 0; o.stun = mv.stun; o.vx = dir * mv.kb; }
    if (Math.abs(o.x) > WALL - .1) p.vx = -dir * mv.kb * .5;
    F.stop = mv.stop * (counter ? 1.3 : 1); F.shake = Math.max(F.shake, mv.shake);
    F.fx.push({ k: 'spark', x: hx, y: hy, t: 0, col: mv.power ? '#f97316' : '#fde047', big: dmg > 10 });
    thud(dmg > 10 ? 1 : 0);
    buzz(mv.buzz * (o.side === 0 ? 1.4 : 1), 2);
    if (counter && o.side) banner('COUNTER', null, .7, '#f97316');
  }
}
function koHit(p, o, hx, hy, dir) {
  dropHeld(o); o.m.hp = 0; o.st = 'ko'; o.t = 0; o.landed = false; o.vy = 5; o.vx = dir * 3.2;
  F.stop = .24; F.slow = 1.3; F.shake = 26; F.koFlash = .14;
  F.fx.push({ k: 'spark', x: hx, y: hy, t: 0, col: '#ffffff', big: true });
  sfx('ko'); thud(1); buzz(380, 4, [90, 50, 220]); banner('K.O.', null, 1.5, '#ef4444');
  knockOut(o.side);
  F.winner = p;
}
function walkTo(p, h) {
  const dx = p.gx - p.x, dz = p.gz - p.z, L = Math.hypot(dx, dz);
  if (L < .05) { p.x = p.gx; p.z = p.gz; p.walking = false; return true; }
  const v = Math.min(2.6, L * 6); p.x += dx / L * v * h; p.z += dz / L * v * h; p.walking = true; return false;
}
function fbody(p, o, inp, h) {
  p.t += h; if (p.flash > 0) p.flash -= h; if (p.comboT > 0) p.comboT -= h; if (p.wpnT > 0) p.wpnT -= h;
  const air = p.y > 0 || p.vy > 0;
  p.back = inp.x !== 0 && inp.x === -p.face;
  // before the bell: the two walk out to their marks
  if (F.st === 'intro' && ['idle', 'walk'].includes(p.st)) { const there = walkTo(p, h); p.st = there ? 'idle' : 'walk'; p.face = o.x >= p.x ? 1 : -1; return; }
  if (F.st === 'intro' && p.st === 'win') { walkTo(p, h); return; }
  switch (p.st) {
    case 'idle': case 'walk': {
      p.face = o.x >= p.x ? 1 : -1;
      // PICK UP: grab what's at your feet. Holding something, every swing is a smash with it
      if (inp.atk === 'item' && !p.item) { inp.used = true; const it = itemNear(p); if (it) { p.st = 'pick'; p.t = 0; p.vx = 0; p.grab = it; break; } }
      if (inp.atk && p.item) inp.atk = 'item';
      if (inp.atk && inp.atk !== 'item' || inp.atk === 'item' && p.item) { if (canAtk(p, inp.atk)) { startAtk(p, inp.atk); inp.used = true; break; } }
      if (inp.jump) { p.st = 'jump'; p.t = 0; p.vy = 5.6; p.vx = inp.x * 2.4; p.airAtk = false; inp.usedJump = true; break; }
      p.vx = inp.x * (p.back ? .65 : .9); p.st = inp.x ? 'walk' : 'idle'; if (!inp.x) p.chain = 0; break;
    }
    case 'pick': p.vx = 0;
      if (p.t > .28 && p.grab) { const it = p.grab; p.grab = null; if (!it.held && F.items.includes(it) && Math.abs(it.x - p.x) < 1.1) { it.held = p; p.item = it; p.body && p.body.tiltG.add(it.mesh); beep(330, .06, 'triangle', .05); } }
      if (p.t > .62) { p.st = 'idle'; p.t = 0; } break;
    case 'jump': if (inp.atk && inp.atk !== 'power' && inp.atk !== 'item' && !p.item && !p.airAtk) { p.airAtk = true; startAtk(p, 'air'); inp.used = true; } break;
    case 'atk': {
      const A = p.atk, mv = MOVES[A.name], wp = FX.WEAPONS[p.m.weapon], sp = wspeed(p, A.name), T0 = mv.su / sp, T1 = T0 + mv.ac, T2 = T1 + mv.rc / sp;
      if (!air) p.vx *= Math.pow(.002, h);
      if ((A.name === 'heavy' || A.name === 'item') && p.t < T0) p.vx = p.face * .45;
      if (A.name === 'power' && wp.throws) { if (p.t >= T0 && !A.fired) { A.fired = true; throwRock(p); } }
      else if (p.t >= T0 && p.t < T1 && !A.hit) tryHit(p, o, mv, A.name);
      // a swing that lands can roll straight into the next one
      if (A.hit && p.t > T0 + .03 && inp.atk && !p.item && chainOK(A.name, inp.atk, p)) { startAtk(p, inp.atk); inp.used = true; break; }
      if (A.name === 'air') { if (!air && p.t > .05) { p.st = 'idle'; p.t = 0; } break; }
      if (p.t >= T2) { p.st = 'idle'; p.t = 0; }
      break;
    }
    case 'hit': case 'block': p.stun -= h; if (p.stun <= 0) { p.st = 'idle'; p.t = 0; } break;
    case 'down': if (!air && p.t > .12) { if (!p.landed) { p.landed = true; p.lieT = 0; F.fx.push({ k: 'dust', x: p.x, y: .05, t: 0 }); thud(0); F.shake = Math.max(F.shake, 8); } p.lieT += h; if (p.lieT > 1.2) { p.st = 'rise'; p.t = 0; } } break;
    case 'rise': if (p.t > .6) { p.st = 'idle'; p.t = 0; } break;
    case 'ko': if (!air && p.t > .12 && !p.landed) { p.landed = true; F.fx.push({ k: 'dust', x: p.x, y: .05, t: 0 }); thud(1); F.shake = Math.max(F.shake, 14); buzz(120, 3); } break;
  }
  physics(p, h, air);
}
function physics(p, h, air) {
  if (air || p.vy > 0) { p.vy -= GRAV * h; p.y += p.vy * h; if (p.y <= 0) { p.y = 0; p.vy = 0; if (p.st === 'jump' || (p.st === 'atk' && p.atk.name === 'air')) { p.st = 'idle'; p.t = 0; } } }
  p.x += p.vx * h;
  if (p.y === 0 && !['idle', 'walk', 'atk', 'jump'].includes(p.st)) p.vx *= Math.pow(p.st === 'ko' || p.st === 'down' ? .02 : .004, h);
  if (p.y === 0 && p.st === 'idle') p.vx = 0;
  p.x = clamp(p.x, -WALL, WALL);
}
function throwRock(p) {
  F.balls.push({ x: p.x + p.face * .5, y: 1.55, vx: p.face * 6.5, vy: 1.2, side: p.side, t: 0, spin: 0 });
  p.wpnT = .7; beep(260, .08, 'triangle', .06);
}
function stepBalls(h) {
  F.balls = F.balls.filter(b => {
    b.t += h; b.x += b.vx * h; b.vy -= 5 * h; b.y += b.vy * h; b.spin += h * 14;
    const o = F.p[1 - b.side], p = F.p[b.side];
    if (Math.abs(b.x - o.x) < .45 && b.y > o.y && b.y < o.y + 1.9 && !['ko', 'down', 'rise'].includes(o.st)) { landHit(p, o, MOVES.power, 'power', b.x, b.y, Math.sign(b.vx)); return false; }
    if (b.y < 0) { F.fx.push({ k: 'dust', x: b.x, y: .05, t: 0 }); thud(0); return false; }
    return Math.abs(b.x) < 9;
  });
}
function simStep(h) {
  const [me, them] = F.p, live = F.st === 'fight' && !F.end && F.ready;
  const NO = { x: 0, jump: false, atk: null };
  const iMe = live ? playerInput(me) : NO, iThem = live ? aiInput(them, me, h) : NO;
  fbody(me, them, iMe, h); fbody(them, me, iThem, h);
  if (iMe.used) F.buf = null; if (iMe.usedJump) F.jumpAt = -9;
  // bodies don't pass through each other on the ground
  const dx = them.x - me.x;
  if (Math.abs(dx) < .7 && me.y < .8 && them.y < .8 && me.st !== 'ko' && them.st !== 'ko' && me.z === 0 && them.z === 0) { const push = (.7 - Math.abs(dx)) / 2 * (Math.sign(dx) || 1); me.x -= push; them.x += push; }
  stepBalls(h);
  // everyone else walks to their spot and watches
  for (const v of F.view.values()) if (v !== me && v !== them) {
    v.t += h;
    if (v.st === 'out' || v.st === 'ko') { v.st = 'out'; if (v.gx != null) { v.x += (v.gx - v.x) * Math.min(1, h * 2.5); v.z += (v.gz - v.z) * Math.min(1, h * 2.5); } v.y = 0; }
    else if (v.gx != null) { v.st = 'side'; walkTo(v, h); v.face = v.side ? -1 : 1; v.y = 0; }
  }
  if (F.st === 'ko' && F.winner && ['idle', 'walk'].includes(F.winner.st) && F.winner.y === 0) { F.winner.st = 'win'; F.winner.t = 0; }
}
function updateFight(dt) {
  if (!F) return;
  F.t += dt; if (F.cap) F.cap.t += dt; if (F.ban) { F.ban.t += dt; if (F.ban.t > F.ban.dur) F.ban = null; }
  F.btn.forEach((v, k) => F.btn.set(k, v - dt)); F.cheer = F.cheer.map(c => Math.max(0, c - dt)); if (F.koFlash > 0) F.koFlash -= dt;
  F.fx = F.fx.filter(f => (f.t += dt) < .45);
  F.shake = Math.max(0, F.shake - dt * 70);
  if (F.end) { F.end.t += dt; if (F.end.t > 8) { endFight(); return; } }
  if (F.st === 'intro' && F.ready) {
    F.stT -= dt;
    if (F.stT <= 0) { F.st = 'fight'; banner('FIGHT!', null, .9, '#facc15'); sfx('fight'); buzz(40, 1); }
  } else if (F.st === 'ko') { F.stT -= dt; if (F.stT <= 0) { nextBout(); if (!F) return; } }
  if (F.spc) { stepSpecial(dt); return; }
  if (F.parts.length || F.rings.length) stepParts(dt);
  // hit stop: the whole yard freezes for a beat when a blow lands
  if (F.stop > 0) { F.stop -= dt; return; }
  let sdt = Math.min(dt, .1); if (F.slow > 0) { F.slow -= dt; sdt *= .3; }
  F.acc += sdt; let n = 0;
  while (F.acc >= 1 / 60 && n++ < 8) { F.acc -= 1 / 60; simStep(1 / 60); if (F.stop > 0) { F.acc = 0; break; } }
}
function fightOver(won) {
  const nm = F.name; F.st = 'done';
  const w = F.view.get(won ? F.mine[F.a] : F.theirs[F.b]); if (w) { w.st = 'win'; w.t = 0; }
  if (won) {
    const pay = Math.round((20 + Math.random() * 35) * F.theirs.length); S.kdu += pay; S.walletPulse = .5;
    F.end = { won, t: 0, title: 'YOUR CREW WINS', sub: `${nm.toUpperCase()}'S CREW LEFT ${pay} KDU IN THE DIRT` };
    narrate('win', { force: true, now: true, noCaption: true });
    ipo(F.ghost ? `Ho! You guys ran off da ${nm}. +${pay} KDU.` : `${nm} an dem stay lying in da road. +${pay} KDU.`); chime(true); setTimeout(() => react('win'), 3500);
  } else {
    // lose and you lose it all: the Kudoken on you and the trunk. Maybe the truck too. The stash at FlashTown stays safe.
    const lostK = Math.round(S.kdu), items = trunkCount(S.trunk || {}); S.kdu = 0; S.trunk = {}; lostTrunk();
    const truck = Math.random() < 0.35;
    F.end = { won, t: 0, truck, title: truck ? 'THEY TOOK YOUR TRUCK' : 'YOU LOST IT ALL', sub: `-${lostK} KDU${items ? ' · TRUNK EMPTY' : ''}` };
    narrate('lose', { force: true, now: true, noCaption: true });
    ipo(truck ? `${nm} wen take everyting an da truck. Somebody wen drop you back at FlashTown. Your stash stay safe.` : `${nm} wen take all your stuff. Stash your Kudoken at FlashTown next time, brah.`);
    chime(false); buzz(420, 4, [200, 60, 200]); setTimeout(() => react('lose'), 3500);
  }
  save(); updateHud();
}
function endFight() {
  if (!F) return;
  const end = F.end || { won: false };
  for (const v of F.view.values()) FV.A.scene.remove(v.root);
  F.rocks.forEach(r => FV.A.scene.remove(r));
  F.items.forEach(i => i.mesh.parent && i.mesh.parent.remove(i.mesh));
  F.parts.forEach(q => FV.A.scene.remove(q.m)); F.rings.forEach(r => FV.A.scene.remove(r.m)); if (F.spc) { if (F.spc.beam) FV.A.scene.remove(F.spc.beam); if (F.spc.ufo) FV.A.scene.remove(F.spc.ufo); }
  FV.wrap.style.display = 'none';
  if (F.car) { F.car.chase = null; F.car.bump = 10; F.car.wait = 1.5; }
  if (!end.won && end.truck) { T = new W.Truck(W.START.x, W.START.z, W.START.h); S.car = Math.min(S.car, 40); S.tyres = S.tyres.map(t => Math.min(t, 50)); camInit = true; }
  if (F.who && CREWK[F.who]) moodAdd(F.who, end.won ? -3 : 1);
  fightQuietUntil = S.time + 160 + Math.random() * 80;
  const after = F.after; F = null; S.mode = 'drive'; document.body.classList.remove('fight'); updateHud(); save(); if (after) after(!!end.won);
  punch(end.won ? 'fight-win' : 'fight-lose', { title: end.won ? 'YOUR CREW WON' : (end.truck ? 'BACK AT FLASHTOWN' : 'JACKED'), color: end.won ? '#86efac' : '#ef4444' });
}

// ---- drawing: pose everyone, film the yard, then the scoreboard and controls on top ----
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
function walkPose(base, t) {
  const s = Math.sin(t * 9), c = Math.cos(t * 9);
  const q = { d: { ...base.d }, wd: base.wd, hips: base.hips + Math.abs(s) * .025 - .02 };
  q.d.thighL = [.08, -.95, .1 + s * .45]; q.d.shinL = [.05, -1, Math.min(0, c * .5) - .05];
  q.d.thighR = [-.08, -.95, .1 - s * .45]; q.d.shinR = [-.05, -1, Math.min(0, -c * .5) - .05];
  return q;
}
function poseOf(p) {
  const K = FX.KEYS;
  switch (p.st) {
    case 'side': if (F.cheer[p.side] > 0) return FX.blend(K.idle, K.win, Math.min(1, F.cheer[p.side] * 3) * (.6 + .4 * Math.abs(Math.sin(F.t * 10))));
      return p.walking ? walkPose(K.idle, p.t * 1.6) : FX.blend(K.idle, K.guard, .15 + .1 * Math.sin(F.t * 1.3 + p.x));
    case 'out': return K.down;
    case 'idle': { const q = FX.blend(K.guard, K.idle, 0); q.hips += Math.sin(F.t * 3.2 + p.side) * .018; return q; }
    case 'walk': return walkPose(K.guard, p.t);
    case 'jump': return K.jump;
    case 'special': { const t = p.t; if (t < .9) return FX.blend(K.guard, K.win, ease(t / .5)); if (t < 1.25) return FX.blend(K.windH, K.smashH, ease((t - .9) / .2)); if (t < 2.1) return F.spc && (F.spc.def.fx === 'beam' || F.spc.def.fx === 'tornado') ? K.swingL : K.smashH; return FX.blend(K.smashH, K.guard, ease((t - 2.1) / .6)); }
    case 'pick': { const k = Math.sin(clamp(p.t / .62, 0, 1) * Math.PI), c = FX.blend(K.guard, K.guard, 0);
      Object.assign(c.d, { thighL: [.1, -.45, .88], shinL: [.05, -1, -.1], thighR: [-.1, -.6, .5], shinR: [-.05, -1, -.35], upperarmR: [-.15, -.75, .6], forearmR: [0, -.8, .55], spine: [0, .85, .55], chest: [0, .8, .6] });
      return FX.blend(K.guard, c, k * .95); }
    case 'atk': {
      const A = p.atk, mv = MOVES[A.name], sp = wspeed(p, A.name), T0 = mv.su / sp, T1 = T0 + mv.ac, T2 = T1 + mv.rc / sp, wind = K[mv.wind], hit = K[mv.hit];
      if (p.t < T0) return FX.blend(A.name === 'air' ? K.jump : K.guard, wind, ease(p.t / T0));
      if (p.t < T1) return FX.blend(wind, hit, ease((p.t - T0) / (T1 - T0) * 2.2));
      return FX.blend(hit, K.guard, ease((p.t - T1) / (T2 - T1)));
    }
    case 'hit': return FX.blend(K.hit, K.guard, ease((p.t - .2) / .35));
    case 'block': return K.block;
    case 'down': case 'ko': return p.y > .2 ? K.hit : K.down;
    case 'rise': return FX.blend(K.down, K.guard, ease(p.t / .6));
    case 'win': return FX.blend(K.win, K.idle, .25 + .25 * Math.sin(p.t * 7));
  }
  return K.guard;
}
const _pv = new FX.THREE.Vector3();
function proj(x, y, z) { _pv.set(x, y, z).project(FV.A.camera); return [(_pv.x + 1) / 2 * FL.W, (1 - _pv.y) / 2 * FL.H]; }
function drawFight() {
  if (!F || !FV) return;
  fvLayout();
  const A = FV.A, cam = A.camera;
  // the camera stays side on, follows the two in the ring and pulls back when they spread out
  const [a, b] = F.p, mid = (a.x + b.x) / 2, spread = Math.abs(a.x - b.x), sp = F.spc;
  let D = clamp(5.3 + spread * .32, 5.5, 7.2), camY = 1.45, lookY = 1.05, orbit = 0, tx = clamp(mid, -1.4, 1.4);
  if (sp) { const t = sp.t, high = sp.def.sky || sp.def.fx === 'meteor' || sp.def.fx === 'rain';
    if (t < .9) { tx = sp.p.x; D = 3.2; camY = 1.25; lookY = 1.2; orbit = -sp.p.face * 1.1 * ease(t / .9); }
    else { tx = (sp.p.x + sp.o.x) / 2; D = 7 + (high ? 1.6 : 0) + (sp.def.ufo ? 1.4 : 0); camY = high ? 2.2 : 1.5; lookY = sp.def.ufo ? 3.6 : high ? 2.2 : 1.1; orbit = Math.sin(t * .8) * .8; } }
  F.camD = F.camD == null ? D : F.camD + (D - F.camD) * (sp ? .09 : .12); F.camY = F.camY == null ? camY : F.camY + (camY - F.camY) * .1; F.lookY = F.lookY == null ? lookY : F.lookY + (lookY - F.lookY) * .1; F.orb = (F.orb || 0) + (orbit - (F.orb || 0)) * .1;
  F.camX += (tx - F.camX) * (sp ? .1 : .12); D = F.camD;
  const sh = F.shake * .006;
  cam.position.set(F.camX + F.orb + rnd(-sh, sh), F.camY + rnd(-sh, sh), D); cam.lookAt(F.camX, F.lookY, 0);
  // the painting behind: wide enough to fill the screen, its ground lined up with the bottom of the view
  const dd = D + 16, visH = 2 * dd * Math.tan(cam.fov * Math.PI / 360), bw = Math.max(visH * cam.aspect * 1.12, visH * 1.05 * 16 / 9), bh = bw * 9 / 16, yc = F.camY - .4 * dd / D;
  A.bg.scale.set(bw, bh, 1); A.bg.position.set(F.camX * .85, yc - visH / 2 - .4 + bh / 2, -16);
  A.sun.position.set(F.camX - 4, 9, 6); A.sun.target.position.set(F.camX, 0, 0);
  for (const v of F.view.values()) {
    if (!v.body) continue;
    const pz = poseOf(v);
    v.root.position.set(v.x + (v.flash > 0 && F.stop > 0 ? rnd(-.04, .04) : 0), v.y + (pz.hips || 0), v.z);
    v.body.facing(v.walking && v.st !== 'idle' && v.st !== 'walk' ? (v.gx > v.x ? 1 : -1) : v.face);
    const lying = v.st === 'out' || ((v.st === 'down' || v.st === 'ko') && v.y <= .2 && v.t > .15);
    const want = lying ? 1.45 : (v.st === 'down' || v.st === 'ko') ? Math.min(.9, v.t * 3) : v.st === 'rise' ? 1.45 * (1 - ease(v.t / .6)) : 0;
    v.tilt += (want - v.tilt) * .3; v.body.tilt(v.tilt);
    v.body.pose(pz);
    v.wpn.visible = v.wpnT <= 0 && !v.item; FX.aimWeapon(v.body, v.wpn, pz.wd);
    if (v.item) { if (v.item.mesh.parent !== v.body.tiltG) v.body.tiltG.add(v.item.mesh); FX.aimWeapon(v.body, v.item.mesh, pz.wd); }
  }
  // thrown rocks
  while (F.rocks.length < F.balls.length) { const r = FX.makeWeapon('rock'); F.rocks.push(r); A.scene.add(r); }
  F.rocks.forEach((r, i) => { const bl = F.balls[i]; r.visible = !!bl; if (bl) { r.position.set(bl.x, bl.y, 0); r.rotation.set(bl.spin, bl.spin * .7, 0); } });
  FV.R.render(A.scene, cam);
  drawFightHud();
}
function hudText(g, text, x, y, size, fill, stroke) {
  g.save(); g.font = `900 ${size}px Impact, 'Arial Black', system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = Math.max(4, size * .14); g.strokeStyle = stroke || '#450a0a'; g.strokeText(text, x, y);
  const gr = g.createLinearGradient(0, y - size / 2, 0, y + size / 2); gr.addColorStop(0, '#fff7c2'); gr.addColorStop(.5, fill || '#facc15'); gr.addColorStop(1, '#ea580c');
  g.fillStyle = gr; g.fillText(text, x, y); g.restore();
}
function wrapW(g, text, mw) { const words = text.split(' '), lines = []; let ln = ''; for (const w of words) { const t = ln ? ln + ' ' + w : w; if (g.measureText(t).width > mw && ln) { lines.push(ln); ln = w; } else ln = t; } if (ln) lines.push(ln); return lines; }
function drawFightHud() {
  const g = FV.hg, LW = FL.W, cx = LW / 2, f = F;
  g.setTransform(FL.dpr * FL.s, 0, 0, FL.dpr * FL.s, 0, 0); g.clearRect(0, 0, LW, 540);
  // hit sparks and dust, placed where the blow landed in the yard
  for (const e of f.fx) {
    const [x, y] = proj(e.x, e.y, 0), k = e.t / .45;
    if (e.k === 'spark') {
      const r = (e.big ? 70 : 44) * (.4 + k); g.globalAlpha = 1 - k; g.strokeStyle = e.col; g.lineWidth = e.big ? 6 : 4;
      g.beginPath(); for (let i = 0; i < 10; i++) { const an = i * .63 + e.x * 7; g.moveTo(x + Math.cos(an) * r * .35, y + Math.sin(an) * r * .35); g.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r); } g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, (e.big ? 24 : 14) * (1 - k), 0, 7); g.fill(); g.globalAlpha = 1;
    } else { g.globalAlpha = (1 - k) * .6; g.fillStyle = '#a8a29e'; for (let i = -2; i <= 2; i++) { g.beginPath(); g.arc(x + i * 22 * (1 + k), y - 6 - k * 14, 12 + k * 16, 0, 7); g.fill(); } g.globalAlpha = 1; }
  }
  // health bars, hung the way SF2 hangs them, with a red trail for what was just lost
  const bar = (m, side) => {
    const w = LW / 2 - 78, x = side ? cx + 52 : cx - 52 - w, y = 16, h = 24, fr = clamp(m.hp / m.max, 0, 1);
    m.lag = m.lag == null ? fr : Math.max(fr, m.lag - .006);
    g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x - 3, y - 3, w + 6, h + 6);
    g.fillStyle = '#7f1d1d'; g.fillRect(x, y, w, h);
    g.fillStyle = '#ef4444'; side ? g.fillRect(x, y, w * m.lag, h) : g.fillRect(x + w * (1 - m.lag), y, w * m.lag, h);
    const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#fef08a'); gr.addColorStop(1, '#eab308'); g.fillStyle = fr < .25 ? '#f97316' : gr;
    side ? g.fillRect(x, y, w * fr, h) : g.fillRect(x + w * (1 - fr), y, w * fr, h);
    g.strokeStyle = '#fde68a'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
    g.font = '900 17px Impact, system-ui'; g.textBaseline = 'top'; g.lineWidth = 4; g.strokeStyle = '#000'; g.textAlign = side ? 'right' : 'left';
    const nx = side ? x + w : x, label = m.name.toUpperCase() + '  ·  ' + FX.WEAPONS[m.weapon].name;
    g.strokeText(label, nx, y + h + 6); g.fillStyle = '#fff'; g.fillText(label, nx, y + h + 6);
    // power meter
    const pw = 130, px = side ? x + w - pw : x, py = y + h + 30;
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(px, py, pw, 8); g.fillStyle = m.meter >= 100 ? (Math.floor(F.t * 8) % 2 ? '#38bdf8' : '#e0f2fe') : '#0ea5e9';
    side ? g.fillRect(px + pw * (1 - m.meter / 100), py, pw * m.meter / 100, 8) : g.fillRect(px, py, pw * m.meter / 100, 8);
    // the whole crew in gauntlet order
    const team = side ? f.theirs : f.mine, act = side ? f.b : f.a;
    team.forEach((t, i) => {
      const s = 22, xx = side ? x + w - pw - 16 - (i + 1) * (s + 4) : x + pw + 16 + i * (s + 4), yy = py - 7;
      g.globalAlpha = t.hp > 0 ? 1 : .4; g.fillStyle = t.color || '#555'; g.fillRect(xx, yy, s, s);
      const im = t.img && t.img.naturalWidth ? t.img : null;
      if (im) { const k = Math.max(s / im.naturalWidth, s / im.naturalHeight); g.save(); g.beginPath(); g.rect(xx, yy, s, s); g.clip(); g.drawImage(im, xx + s / 2 - im.naturalWidth * k / 2, yy, im.naturalWidth * k, im.naturalHeight * k); g.restore(); }
      g.fillStyle = '#facc15'; g.fillRect(xx, yy + s - 3, s * clamp(t.hp / t.max, 0, 1), 3);
      g.strokeStyle = i === act ? '#fde68a' : '#000'; g.lineWidth = i === act ? 2.5 : 1; g.strokeRect(xx, yy, s, s);
      if (t.hp <= 0) { g.strokeStyle = '#ef4444'; g.lineWidth = 3; g.beginPath(); g.moveTo(xx + 3, yy + 3); g.lineTo(xx + s - 3, yy + s - 3); g.moveTo(xx + s - 3, yy + 3); g.lineTo(xx + 3, yy + s - 3); g.stroke(); }
      g.globalAlpha = 1;
    });
  };
  bar(f.mine[f.a], 0); bar(f.theirs[f.b], 1);
  g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(cx - 42, 10, 84, 40); g.strokeStyle = '#fde68a'; g.lineWidth = 2; g.strokeRect(cx - 42, 10, 84, 40);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fde68a'; g.font = '900 11px system-ui'; g.fillText('BOUT', cx, 22); g.font = '900 20px Impact, system-ui'; g.fillStyle = '#fff'; g.fillText(String(f.round), cx, 39);
  // every word anybody says sits in one slim strip on the bottom edge, between the stick and the buttons, never over the fighters
  // (Jan 1 phone test: captions and trash talk were in the middle of the screen)
  {
    const sx0 = 240, sx1 = Math.max(sx0 + 220, LW - 360), sw = sx1 - sx0, scx = (sx0 + sx1) / 2; let show = null, col = '#f5efe0', fnt = 'italic 600 13px Georgia, serif';
    g.font = fnt;
    if (!f.ready) { show = ['Everybody getting out the trucks…']; }
    else if (f.cap && f.cap.text) { const lines = wrapW(g, f.cap.text, sw - 20), pages = Math.ceil(lines.length / 2), pg = Math.floor(f.cap.t / 3.6); if (pg < pages) show = lines.slice(pg * 2, pg * 2 + 2); }
    if (!show && f.st === 'intro' && f.say) { fnt = 'italic 700 12px system-ui'; g.font = fnt; col = '#fde68a'; show = [[f.mine[f.a], f.say[0]], [f.theirs[f.b], f.say[1]]].map(([m, l]) => { let t = `${m.name}: "${l}"`; while (g.measureText(t).width > sw - 20 && t.length > 12) t = t.slice(0, -2); return t; }); }
    if (show) {
      const bh = 8 + show.length * 15, by = 540 - bh - 4;
      g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.roundRect ? g.roundRect(sx0, by, sw, bh, 8) : g.rect(sx0, by, sw, bh); g.fill();
      g.font = fnt; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'top'; show.forEach((l, i) => g.fillText(l, scx, by + 5 + i * 15));
    }
  }
  // the bout card over the yard while the next two walk out
  if (f.st === 'intro' && f.ready && !f.end) {
    const me = f.mine[f.a], them = f.theirs[f.b];
    hudText(g, 'BOUT ' + f.round, cx, 205, 58);
    g.font = '900 22px Impact, system-ui'; g.textBaseline = 'middle'; g.lineWidth = 5; g.strokeStyle = '#000'; const vs = `${me.name.toUpperCase()}  VS  ${them.name.toUpperCase()}`;
    g.strokeText(vs, cx, 252); g.fillStyle = '#fff'; g.fillText(vs, cx, 252);
    if (f.round > 1) { g.font = '800 13px system-ui'; g.fillStyle = '#fff'; g.fillText(`${alive(f.mine).length} left on your side, ${alive(f.theirs).length} on theirs`, cx, 336); }
  }
  for (const p of f.p) if (p.combo >= 2 && p.comboT > 0) { g.globalAlpha = Math.min(1, p.comboT * 2); hudText(g, p.combo + ' HITS', p.side ? LW - 150 : 150, 160, 34, p.side ? '#fca5a5' : '#facc15'); g.globalAlpha = 1; }
  if (f.ban) { const k = f.ban.t / f.ban.dur, sc = 1 + Math.max(0, .25 - f.ban.t) * 2; g.globalAlpha = k > .8 ? (1 - k) * 5 : 1; hudText(g, f.ban.text, cx, 200, 80 * sc, f.ban.color || '#facc15'); g.globalAlpha = 1; }
  if (f.spc) {
    const t = f.spc.t, d = f.spc.def, k = t < .9 ? Math.min(1, t / .25) : Math.max(0, 1 - (t - .9) / .4);
    if (k > 0) { g.fillStyle = `rgba(0,0,0,${.45 * k})`; g.fillRect(0, 0, LW, 540);
      // speed lines behind the name
      g.save(); g.globalAlpha = k; g.strokeStyle = d.col; g.lineWidth = 3; for (let i = 0; i < 18; i++) { const yy = 96 + ((i * 37 + t * 900) % 90); g.beginPath(); g.moveTo(0, yy); g.lineTo(LW, yy); g.globalAlpha = k * .25; g.stroke(); } g.restore();
      g.globalAlpha = k; g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(0, 100, LW, 78); g.fillStyle = d.col; g.fillRect(0, 100, LW, 4); g.fillRect(0, 174, LW, 4);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 13px system-ui'; g.fillStyle = '#fff'; g.fillText(f.spc.p.m.name.toUpperCase() + "'S SPECIAL", cx, 118);
      const sl = Math.min(1, t / .3); hudText(g, d.name, cx + (1 - sl) * 300, 150, 38, d.col2, '#000'); g.globalAlpha = 1; }
  }
  if (f.koFlash > 0) { g.fillStyle = f.flashCol ? f.flashCol : '#ffffff'; g.globalAlpha = Math.min(1, f.koFlash * 5); g.fillRect(0, 0, LW, 540); g.globalAlpha = 1; if (f.koFlash < .02) f.flashCol = null; }
  // controls
  const live = f.st === 'fight' && !f.end;
  g.globalAlpha = live ? 1 : .35;
  const s = f.stick, sx = s.id != null ? s.cx : 150, sy = s.id != null ? s.cy : 430;
  g.fillStyle = 'rgba(255,255,255,.12)'; g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 3; g.beginPath(); g.arc(sx, sy, 78, 0, 7); g.fill(); g.stroke();
  g.fillStyle = 'rgba(253,230,138,.75)'; g.beginPath(); g.arc(sx + (s.kx || 0), sy + (s.ky || 0), 32, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '900 11px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('▲ JUMP', sx, sy - 92);
  const me = f.mine[f.a];
  for (const bt of BTNS) {
    const mp = f.p[0], held = bt.id === 'item' && mp && mp.item, near = bt.id === 'item' && mp && !mp.item && itemNear(mp);
    const x = LW - bt.dx, y = bt.y, on = (f.btn.get(bt.id) || 0) > 0, ready = bt.id === 'item' ? !!(held || near) : bt.id !== 'power' || me.meter >= 100;
    if (bt.id === 'item') {
      g.fillStyle = on ? 'rgba(253,224,71,.85)' : held ? `rgba(251,146,60,${.5 + .25 * Math.abs(Math.sin(f.t * 5))})` : near ? 'rgba(134,239,172,.5)' : 'rgba(0,0,0,.22)';
      g.strokeStyle = held ? '#fdba74' : near ? '#bbf7d0' : 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, bt.r, 0, 7); g.fill(); g.stroke();
      g.fillStyle = ready ? '#fff' : 'rgba(255,255,255,.5)'; g.font = `900 ${held ? 15 : 14}px Impact, system-ui`; g.fillText(held ? 'SMASH' : 'PICK UP', x, y - (held ? 6 : 0));
      if (held) { g.font = '800 9px system-ui'; g.fillText(ITEMS[mp.item.kind].name, x, y + 12); }
      continue;
    }
    g.fillStyle = on ? 'rgba(253,224,71,.85)' : bt.id === 'power' ? (ready ? `rgba(56,189,248,${.45 + .3 * Math.abs(Math.sin(f.t * 6))})` : 'rgba(14,165,233,.18)') : 'rgba(0,0,0,.35)';
    g.strokeStyle = bt.id === 'power' ? '#7dd3fc' : '#fde68a'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, bt.r, 0, 7); g.fill(); g.stroke();
    if (bt.id === 'power' && !ready) { g.strokeStyle = '#38bdf8'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, bt.r - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * me.meter / 100); g.stroke(); }
    g.fillStyle = '#fff'; g.font = '900 15px Impact, system-ui'; g.fillText(bt.id === 'power' && ready ? 'SPECIAL' : bt.label, x, y);
  }
  g.globalAlpha = 1;
  if (f.end) {
    const e = f.end, y = 170; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, y, LW, 150);
    hudText(g, e.won ? 'YOU WIN' : 'YOU LOSE', cx, y + 44, 64, e.won ? '#86efac' : '#ef4444', e.won ? '#14532d' : '#450a0a');
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 18px system-ui'; g.fillStyle = '#fff'; g.fillText(e.title, cx, y + 90); g.font = '800 14px system-ui'; g.fillText(e.sub, cx, y + 114);
    if (e.t > 1.2) { g.fillStyle = '#fde68a'; g.font = '900 15px system-ui'; g.fillText('TAP TO DRIVE ON', cx, y + 138); }
  }
}
// Pac-Man: four jackers patrol Eden Roc. They take turns scattering and hunting, each with its own way of cutting you off.
const GHOST_DEFS = [
  { name: 'Red Jacker', color: '#ef4444', aim: 'you' }, { name: 'Pink Jacker', color: '#f472b6', aim: 'ahead' },
  { name: 'Blue Jacker', color: '#22d3ee', aim: 'side' }, { name: 'Orange Jacker', color: '#fb923c', aim: 'shy' },
];
const GHOSTS = []; let ghostClock = 0, ghostSeen = false;
function ghostTag(g) {
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 80; const x = cv.getContext('2d');
  x.fillStyle = 'rgba(8,8,10,.86)'; x.beginPath(); x.roundRect(2, 6, 316, 68, 34); x.fill(); x.lineWidth = 5; x.strokeStyle = g.color; x.stroke();
  x.font = '44px system-ui'; x.textBaseline = 'middle'; x.fillText('👻', 16, 42); x.fillStyle = g.color; x.font = '900 32px system-ui'; x.fillText(g.name.toUpperCase(), 76, 42);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, sizeAttenuation: false })); spr.scale.set(0.085, 0.085 / 4, 1); spr.center.set(0.5, 0); spr.renderOrder = 5; scene.add(spr);
  return spr;
}
function placeGhost(g, rMin, rMax) {
  const p = roadPointNear(T.x, T.z, rMin, rMax); if (!p) return false;
  G_ROADS = G_ROADS || buildGraph(W); g.run = makeRunner('ghost', [{ x: p.x, z: p.z }, { x: p.x + 1, z: p.z }], 14); g.rr = 0; return true;
}
function initGhosts() {
  for (const def of GHOST_DEFS) {
    const mat = new THREE.SpriteMaterial({ map: CAR_VIEWS.rear.tex, alphaTest: 0.35, color: new THREE.Color(def.color).multiplyScalar(0.42) });
    const spr = new THREE.Sprite(mat); spr.center.set(0.5, 0.02); scene.add(spr);
    const g = { ...def, who: 'ghost', spr, tag: null, view: '', h: 0, grace: 8 }; g.tag = ghostTag(g); vehicleFor(g, 'pickup', def.color, 0.42);
    if (placeGhost(g, 450, 900)) GHOSTS.push(g); else { scene.remove(spr, g.tag); g.gone = true; if (g.mesh) scene.remove(g.mesh); }
  }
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
  ghostClock += dt; const cyc = ghostClock % 27, hunting = cyc > 7 && loaded() && S.time > fightQuietUntil - 15;   // 7 s scatter, 20 s hunt, like the arcade
  for (const g of GHOSTS) {
    g.grace = Math.max(0, g.grace - dt);
    const dme = Math.hypot(g.run.x - T.x, g.run.z - T.z);
    if (dme > 1400) { placeGhost(g, 500, 900); continue; }
    g.rr -= dt;
    if (g.rr <= 0) { g.rr = 3; const t = ghostTarget(g, hunting && g.grace <= 0); g.run = makeRunner('ghost', route(G_ROADS, g.run.x, g.run.z, t.x, t.z), hunting ? 19 : 14); }
    stepRunner(g.run, dt);
    const [x, z] = stepCar(g, g.run, dt); placeCar(g, x, z, g.h); g.x = x; g.z = z;
    g.tag.position.set(x, W.groundY(x, z) + 3.4, z);
    if (!ghostSeen && dme < 140 && S.time > 20) { ghostSeen = true; narrate('ghosts', { force: true }); ipo('Jackers on da road! Da dark trucks. If you carrying, stay away.'); setTimeout(() => react('jacker'), 2500); punch('ghosts', { x, z, title: 'JACKERS ON THE ROAD', sub: 'DON\'T GET CAUGHT CARRYING', color: g.color }); }
    if (dme < 3.6 && g.grace <= 0 && loaded() && (!fightsAllowed() || Math.random() < 0.25 * S.riders.length)) { g.grace = 20; dm(pickL(DM.scare)); }
    else if (dme < 3.6 && g.grace <= 0 && loaded()) { g.grace = 30; T.v *= 0.3; T.hit = Math.max(T.hit || 0, 6); startCine('jacked', { x: g.x, z: g.z, title: 'JACKERS', sub: 'EVERYBODY OUT', color: g.color, force: true, then: () => storyScene('jacked', { ghost: g }) }); placeGhost(g, 600, 1000); }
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

// Crazy Taxi: a big arrow over the truck always points at where you're going.
const ARROW = new THREE.Group();
{ const m = new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.95, depthWrite: false, fog: false });
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 1.3), m); shaft.position.z = -0.35;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.1, 4), m); head.rotation.x = Math.PI / 2; head.rotation.y = Math.PI / 4; head.position.z = 0.75; head.scale.set(1, 1, 0.35);
  ARROW.add(shaft, head); ARROW.renderOrder = 6; scene.add(ARROW); }
function arrowTarget() { return job && job.x != null ? { x: job.x, z: job.z } : null; }
function updateArrow(now) {
  const t = arrowTarget();
  ARROW.visible = false; // Jan 1: he asked for the green arrow to go
  if (!ARROW.visible) return;
  const dx = t.x - T.x, dz = t.z - T.z, d = Math.hypot(dx, dz), up = TOPV() ? 4.5 : 3.3;
  const lead = TOPV() ? 9 / (d || 1) : 0; ARROW.position.set(T.x + dx * lead, T.y + up + Math.sin(now / 220) * 0.12, T.z + dz * lead);
  ARROW.rotation.set(0, Math.atan2(dx, dz), 0);
  const close = d < 60; ARROW.children[0].material.color.set(close ? (Math.floor(now / 160) % 2 ? 0xfde68a : 0x4ade80) : 0x4ade80);
  ARROW.scale.setScalar(TOPV() ? 1.7 : S.cam === 'chase' ? 1.7 : 1.2);
}

// ======== the movie: video punch-ins, and in-game camera punch-ins when there's no video yet ========
const FILM = initFilm({
  onStart() { S.filmPrev = S.mode === 'film' ? 'drive' : S.mode; S.mode = 'film'; if (AC) AC.suspend(); },
  onEnd() { S.mode = S.filmPrev || 'drive'; if (AC && S.sound) AC.resume(); last = performance.now(); camInit = true; },
});
const CINE = { hire: 1, pothole: 1, 'fight-win': 1, 'fight-lose': 1, 'chapter-1': 1, 'chapter-2': 1, 'chapter-3': 1, 'chapter-4': 1, 'chapter-5': 1, ram: 1, chase: 1, jacked: 1, ghosts: 1, 'race-win': 1, 'big-deal': 1, 'lost-them': 1, arrive: 1 };
let lastShort = -99, lastCine = -99, lastBanterCut = -99; const seenBase = new Set();
function punch(kind, o = {}) {
  const key = 'action/' + kind;
  if (kind.startsWith('banter-')) { if (S.time - lastBanterCut < 90) return; lastBanterCut = S.time; if (FILM.has(key) && S.time - lastShort > 40) { lastShort = S.time; endCine(); FILM.play(key, '', o.sub); } else startCine('banter', o); return; }
  if (FILM.has(key) && (o.force || S.time - lastShort > 40)) { lastShort = S.time; endCine(); FILM.play(key, o.title, o.sub); return; }
  if (CINE[kind]) startCine(kind, o);
}
function startCine(kind, o) {
  if (S.cine && !o.force) return; if (!o.force && kind !== 'arrive' && S.time - lastCine < 7) return;
  lastCine = S.time;
  const shot = { banter: [2.4, 1], hire: [1.6, 1], pothole: [1.1, 0.25], 'fight-win': [1.6, 1], 'fight-lose': [1.6, 1], 'chapter-1': [2.4, 1], 'chapter-2': [2.4, 1], 'chapter-3': [2.4, 1], 'chapter-4': [2.4, 1], 'chapter-5': [2.4, 1], ram: [1.3, 0.3], chase: [1.9, 0.55], jacked: [2.1, 0.25], ghosts: [1.7, 0.6], 'race-win': [1.6, 0.5], 'big-deal': [1.6, 1], 'lost-them': [1.6, 0.5], arrive: [2.3, 1] }[kind];
  S.cine = { kind, t: 0, dur: shot[0], slow: shot[1], x: o.x ?? T.x, z: o.z ?? T.z, title: o.title || '', sub: o.sub || '', color: o.color || '#fde68a', then: o.then, a0: Math.random() * 6.28 };
}
function endCine() { if (!S.cine) return; const f = S.cine.then; S.cine = null; camInit = true; if (f) f(); }
// the punch-in camera for this frame
function cineCam() {
  const c = S.cine, u = clamp(c.t / c.dur, 0, 1), e = u * u * (3 - 2 * u), fx = Math.sin(T.h), fz = Math.cos(T.h);
  rearPhoto.visible = false; if (!glbTruck) { body.visible = true; wheels.forEach(w => { w.pivot.visible = true; }); }
  const P0 = new THREE.Vector3(), L0 = new THREE.Vector3(T.x, T.y + 1.1, T.z);
  if (c.kind === 'ram') { const mx = (c.x + T.x) / 2, mz = (c.z + T.z) / 2, sx = -(c.z - T.z), sz = c.x - T.x, sl = Math.hypot(sx, sz) || 1; P0.set(mx + sx / sl * (12 - e * 3) - fx * 3, 0, mz + sz / sl * (12 - e * 3) - fz * 3); P0.y = W.groundY(P0.x, P0.z) + 1.7; L0.set(mx, T.y + 0.9, mz); camera.fov = 52 - e * 10; }
  else if (c.kind === 'chase' || c.kind === 'lost-them') { P0.set(T.x + fx * (11 - e * 3), 0, T.z + fz * (11 - e * 3)); P0.y = T.y + 2.4; L0.set(T.x - fx * 25, T.y + 1, T.z - fz * 25); camera.fov = 48; }
  else if (c.kind === 'ghosts') { P0.set(c.x - fx * 2, 0, c.z - fz * 2); P0.y = W.groundY(c.x, c.z) + 2.6; L0.set(T.x, T.y + 1, T.z); camera.fov = 40 - e * 8; }
  else if (c.kind === 'banter' || c.kind === 'hire') { const sx = Math.cos(T.h), sz = -Math.sin(T.h), r = 8 - e * 1.5; P0.set(T.x + fx * r * 0.8 + sx * r * 0.6, 0, T.z + fz * r * 0.8 + sz * r * 0.6); P0.y = T.y + 2.2; L0.set(T.x, T.y + 1.2, T.z); camera.fov = 42; }
  else if (c.kind === 'pothole') { const sx = Math.cos(T.h), sz = -Math.sin(T.h); P0.set(T.x + sx * 3.2 + fx * 1.5, 0, T.z + sz * 3.2 + fz * 1.5); P0.y = W.groundY(P0.x, P0.z) + 0.45; L0.set(T.x, T.y + 0.5, T.z); camera.fov = 58; }
  else if (c.kind.startsWith('chapter-')) { const a = c.a0 + e * 0.8; P0.set(T.x + Math.sin(a) * (30 + e * 25), 0, T.z + Math.cos(a) * (30 + e * 25)); P0.y = T.y + 14 + e * 22; L0.set(T.x, T.y, T.z); camera.fov = 55; }
  else if (c.kind === 'arrive') { const a = c.a0 + e * 1.4, r = 10 - e * 3; P0.set(c.x + Math.sin(a) * r, 0, c.z + Math.cos(a) * r); P0.y = W.groundY(P0.x, P0.z) + 2.4 + e * 1.2; L0.set(c.x, W.groundY(c.x, c.z) + 1.4, c.z); camera.fov = 50; }
  else { const a = c.a0 + e * 2.2, r = 8 - e * 2; P0.set(T.x + Math.sin(a) * r, 0, T.z + Math.cos(a) * r); P0.y = T.y + 2.2 + e * 1.5; camera.fov = 50; }
  P0.y = Math.max(P0.y, W.groundY(P0.x, P0.z) + 0.8);
  camera.position.copy(P0); if (S.kick) camera.position.y += (Math.random() - .5) * S.kick; camera.up.set(0, 1, 0); camera.lookAt(L0); camera.updateProjectionMatrix();
}
// letterbox bars and the title card
function drawCine() {
  const c = S.cine; if (!c) return;
  const L = layout(), u = c.t / c.dur, k = Math.min(1, u * 6, (1 - u) * 6), bh = VH * 0.1 * clamp(k, 0, 1);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, bh); ctx.fillRect(0, L.dashTop - bh, VW, bh);
  if (!c.title) return;
  ctx.globalAlpha = clamp(k * 1.4, 0, 1); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  { let fs = clamp(VW * 0.075, 22, 40); ctx.font = `900 ${fs}px Impact, system-ui`; while (ctx.measureText(c.title).width > VW - 24 && fs > 14) { fs -= 2; ctx.font = `900 ${fs}px Impact, system-ui`; } } ctx.lineWidth = 5; ctx.strokeStyle = '#000'; ctx.strokeText(c.title, VW / 2, L.dashTop - bh - 34); ctx.fillStyle = c.color; ctx.fillText(c.title, VW / 2, L.dashTop - bh - 34);
  if (c.sub) { ctx.font = '800 13px system-ui'; ctx.fillStyle = '#e8e2cf'; ctx.fillText(c.sub, VW / 2, L.dashTop - bh / 2); }
  ctx.globalAlpha = 1;
}
// a character's base: their video the first time you pull up each session, or a quick camera punch-in on their place
function beforeShow(spot, go0) {
  const fresh = spot.who && spot.who !== 'jessie' && known(spot.who) && !S.met.includes(spot.who);
  const go = fresh ? () => storyScene('meet', { who: spot.who, name: CREWK[spot.who].name, has: spot.sells.some(i => isStolen(i)) && !growsOwn(spot), spot }, go0) : go0;
  if (spot.who) storyEvent('meet', { who: spot.who });
  if (!spot.who || seenBase.has(spot.who)) return go();
  seenBase.add(spot.who); const c = CREWK[spot.who], key = 'base/' + spot.who;
  if (FILM.has(key)) FILM.play(key, c.name.toUpperCase(), spot.op || c.tag || '', go);
  else startCine('arrive', { x: spot.x, z: spot.z, title: c.name.toUpperCase(), sub: (spot.op || c.tag || '').toUpperCase(), color: c.color, then: go, force: true });
}
function onTradeEvent(k, a) {
  if (k === 'ride') { drawCrewWin(); updateHud(); if (S.riders.includes(a.who)) { narrate('hire', { chance: 0.7 }); setTimeout(() => talk(a.who, pickL(CAR[a.who]?.ride || ['Shoots.'])), 900); punch('hire', { title: CREWK[a.who].name.toUpperCase(), sub: 'RIDES WITH YOU', color: CREWK[a.who].color }); } return; }
  if (k === 'deal') { storyEvent('deal', a); return; }
  const nm = a && a.who && CREWK[a.who] ? CREWK[a.who].name.toUpperCase() : '';
  if (k === 'race-win') punch('race-win', { title: 'BEAT ' + nm + ' TO IT', sub: 'FIRST COME FIRST SERVE', color: '#86efac' });
  else if (k === 'race-lose') punch('race-lose', { title: nm + ' GOT THERE FIRST' });
  else if (k === 'big-deal') punch('big-deal', { title: 'BIG DEAL +' + a.kdu + ' KDU', sub: nm, color: '#fde68a' });
  else if (k === 'stash') punch('stash', { title: 'STASHED', sub: Math.round(a.kdu) + ' KDU SAFE AT FLASHTOWN' });
}
const hot = window.claude?.hot;
function snapshot() { return { kdu: S.kdu, deliveries: S.deliveries, jobStep: S.jobStep, x: T.x, z: T.z, h: T.h, cam: S.cam, cond: S.cond, cargo: S.cargo }; }
let last = performance.now(), frame = 0, edgeT = -99;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, (now - last) / 1000); // up to 10 fps still plays at full speed on a slow phone last = now; frame++; S.time += dt;
  if (!building && (!win || Math.hypot(T.x - win.cx, T.z - win.cz) > 230)) {
    const fx = Math.sin(T.h), fz = Math.cos(T.h), ahead = 120 * Math.min(1, Math.abs(T.v) / 10);
    building = W.buildWindow(T.x + fx * ahead, T.z + fz * ahead, QUALITY);
  }
  if (building) {
    const t0 = performance.now(); let r;
    do { r = building.next(); } while (!r.done && performance.now() - t0 < (win ? 7 : 400));
    if (r.done) { applyWindow(r.value); building = null; $('startBtn').disabled = false; $('loading').textContent = ''; }
    else if (!win) $('loading').textContent = 'Loading Eden Roc ' + Math.round(r.value * 100) + '%';
  }
  let d = 99;
  const dtS = dt * (S.cine ? S.cine.slow : 1);
  if (S.cine) { S.cine.t += dt; if (S.cine.t >= S.cine.dur) endCine(); }
  if (S.mode === 'fight') updateFight(dt);
  updateCtl(dt);
  if (S.mode === 'drive' && win) {
    updateControls(dt);
    T.step(dtS, { steer: P.steer, gas: P.gas, brake: P.brake, rev: P.rev, auto: true }, win);
    T.vis = Math.max(T.rattle, T.jolt / 8);
    feelRoad(dtS); updateHop(dtS);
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
    checkArrive(dtS); updateGigs(dtS);
    payCrew(dt);
    updateCarTalk(dt);
    if (T.v > 38 && Math.random() < dt * 0.04) react('fast', 0.6);
    { const Bd = W.BOUNDS, m = Math.min(T.x - Bd.x0, Bd.x1 - T.x, T.z - Bd.z0, Bd.z1 - T.z); if (m < 25 && S.time - edgeT > 8) { edgeT = S.time; ipo('Dat\'s da edge of Eden Roc. Turn around, brah.'); } }
    S.shake = Math.max(0, S.shake - dt * 24); S.kick = Math.max(0, S.kick - dt * 2.2 - S.kick * dt * 4); S.flash = Math.max(0, S.flash - dt); S.walletPulse = Math.max(0, S.walletPulse - dt);
    if (arrivalBanner.t > 0) arrivalBanner.t -= dt;
    if (doneStamp) { doneStamp.t -= dt; if (doneStamp.t <= 0) doneStamp = null; }
    floaters.forEach(f => { f.t -= dt; f.y -= 34 * dt; }); floaters = floaters.filter(f => f.t > 0);
    if (frame % 2 === 0) drawMini();
    if (frame % 6 === 0) drawMission();
    if (frame % 15 === 0 && !$('mapWrap').hidden) drawBig();
  }
  // the body leans out in a turn, dips its nose under the brakes and squats when you floor it
  if (S.mode === 'drive' && dt > 0) {
    const dh = Math.atan2(Math.sin(T.h - BODY.h), Math.cos(T.h - BODY.h)), yr = dh / dt, acc = (T.v - BODY.v) / dt; BODY.h = T.h; BODY.v = T.v;
    BODY.lean = damp(BODY.lean, clamp(T.v * yr * .0055, -.075, .075), 6, dt); BODY.dive = damp(BODY.dive, clamp(-acc * .006, -.04, .06), 5, dt);
  }
  truck.position.set(T.x, T.y + HOP.y, T.z); truck.rotation.set(-T.pitch + HOP.p * 0.6 + BODY.dive, T.h, T.roll + HOP.p * 0.25 + BODY.lean);
  wheels.forEach((wh, i) => { wh.pivot.position.y = 0.45 + T.wheelY[i] * Math.cos(T.pitch); wh.spin.rotation.x = T.spin; if (i < 2) wh.pivot.rotation.y = -T.steer; });
  glbWheels.forEach((w, i) => { w.rotation.x = T.spin; if (i < 2) w.rotation.y = -T.steer; });
  wheelMesh.rotation.z = T.steer * 2.2;
  blob.position.set(T.x, W.terrainY(T.x, T.z) + 0.12, T.z); blob.rotation.y = T.h; blob.material.opacity = Math.max(0, 1 - T.air * 2);
  cargoGroup.position.y = (T.vis || 0) > 5 ? Math.random() * 0.03 : 0;
  { const b = S.kick + Math.min(0.03, (T.vis || 0) * 0.003); rearPhoto.position.y = REAR_Y + (camWob(1) + .1) * b * 0.55; rearPhoto.rotation.z = Math.sin(performance.now() * .019) * b * 0.09; }
  skyMat.uniforms.t.value = now / 1000; sky.position.copy(camera.position);
  const rr2 = S.rain ? 1 : 0; skyMat.uniforms.rain.value += (rr2 - skyMat.uniforms.rain.value) * Math.min(1, dt);
  const wet = skyMat.uniforms.rain.value;
  scene.fog.density = 0.0015 + wet * 0.004; sun.intensity = 3.1 - wet * 2.0; scene.fog.color.copy(HORIZON).lerp(RAIN_FOG, wet);
  // the sun's shadow box rides along with the truck
  sun.position.set(T.x + SUN_DIR.x * 200, T.y + SUN_DIR.y * 200, T.z + SUN_DIR.z * 200); sun.target.position.set(T.x, T.y, T.z);
  adaptRes(dt);
  if (rainMesh.visible) { rainMesh.position.set(camera.position.x, camera.position.y - 12, camera.position.z); const p = rainGeo.attributes.position; for (let i = 0; i < rainN; i++) { let y = p.array[i * 6 + 1] - dt * 22; if (y < 0) y += 40; p.array[i * 6 + 1] = y; p.array[i * 6 + 4] = y - 0.6; } p.needsUpdate = true; }
  if (rainGain) rainGain.gain.value = S.rain && S.sound ? 0.02 : 0;
  beacon.userData.ring.scale.setScalar(1 + 0.08 * Math.sin(now / 250));
  if (eng && S.sound) { const rpm = 800 + 3600 * clamp(P.rpm, 0, 1.1); eng.o1.frequency.value = rpm / 30; eng.o2.frequency.value = rpm / 60; eng.f.frequency.value = 300 + rpm / 4; eng.g.gain.value = S.mode === 'drive' ? 0.022 : 0; }
  if (S.mode !== 'drive') { T.h += dt * 0.0; }
  updateArrow(now);
  document.body.classList.toggle('cine', !!S.cine);
  updateCamera(dt);
  if (S.mode !== 'fight') renderer.render(scene, camera);
  drawOverlay(d);
}

// ---- boot ----
function start(data) {
  data = data || {};
  if (data.kdu != null) { Object.assign(S, { kdu: data.kdu, deliveries: data.deliveries || 0, jobStep: data.jobStep || 0, cam: data.cam || 'hood', cond: 100, cargo: null }); const Bd = W.BOUNDS; if (data.x != null && data.x > Bd.x0 && data.x < Bd.x1 && data.z > Bd.z0 && data.z < Bd.z1) T = new W.Truck(data.x, data.z, data.h); }
  buildFar(); drawCrewWin(); nextJob(false); setCargoFromState(); updateHud(); resize();
  $('view').textContent = CAM_NAMES[S.cam];
  hot?.snapshot?.(snapshot);
  Promise.race([document.fonts?.ready, new Promise(r => setTimeout(r, 1500))]).then(() => { buildLandmarks(); buildStreetSigns(); refreshKnown(); });
  requestAnimationFrame(t => { last = t; tick(t); });
}
$('startBtn').onclick = () => {
  $('overlay').classList.add('hidden'); $('mapBtn').hidden = false; placeMapBtn(layout()); S.mode = 'drive'; S.time = 0; audioStart(); camInit = true; if (!S.seen.includes('ch-1') && S.chapter === 0) setTimeout(() => storyScene('ch-1'), 2500);
  if (FILM.has('action/intro') && !seenBase.has('intro')) { seenBase.add('intro'); FILM.play('action/intro', 'JUNGLE RUNNAHS', 'EDEN ROC'); }
  if (S.chapter === 0 && !S.met.length) setTimeout(() => dm(STORY[0].intro), 2500);
  if (!S.seen.includes('narr-start')) { S.seen.push('narr-start'); save(); setTimeout(() => narrate('start', { force: true, now: true }), 500); }
  nextJob(true); beep(440, .12, 'triangle', .06);
  if (isTouch) document.documentElement.requestFullscreen?.().catch(() => { });
};
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
FILM.probe();

// Test hooks
window.__smuggler = { voAudio: () => voAudio && voAudio.src, ipo, gigOffer: () => gigOffer, gigNow: () => { gigT = 0; }, narrate, HOP: () => HOP, sendCar, fightNearest, fightView: () => FV, special: side => F && startSpecial(F.p[side]), mission: () => mission(), drawBig: () => drawBig(), cycleCam, scene: storyScene, openDir, closeDir, moodAdd, updateFight, drawCrewWin, react, dm, talk, startFight, fight: () => F, endFight, storyEvent, known, STORY, S, P, T: () => T, W, layout, shift, job: () => job, resetToRoad, cycleCam, TRADE, TRAFFIC, toggleMap, BOULDER, PACKS, GHOSTS, FILM, punch, startCine, get cine() { return S.cine; } };
