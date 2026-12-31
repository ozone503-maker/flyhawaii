// Jungle Runnahs fight scene: the 3D side of the street fight (arena, fighters, yard weapons, posing).
// Crew with a finished 3D model (the 20-bone rigs from the characters repo, models/fighters/<id>.glb) fight as that model.
// Crew without one fight as a cut-out of their Jungle Runnahs wardrobe still (art/fight/dolls), driven by the same poses.
// Every pose is written as directions for each limb, seen from the fighter: +Z ahead, +Y up, +X their left.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';

export const MODELS = ['jessie', 'gavin', 'jay', '4waze', 'rich', 'ipo', 'vidu', 'maxwell'];
const loader = new GLTFLoader(), cache = {};
export function loadModel(id) { return cache[id] || (cache[id] = loader.loadAsync('models/fighters/' + id + '.glb').catch(() => null)); }
let DOLLS = null;
export function loadDolls() { return DOLLS || (DOLLS = fetch('art/fight/dolls/dolls.json').then(r => r.ok ? r.json() : {}).catch(() => ({}))); }

const ORDER = ['spine', 'spine1', 'chest', 'neck', 'head', 'upperarmL', 'forearmL', 'upperarmR', 'forearmR', 'thighL', 'shinL', 'thighR', 'shinR'];
const CHILD = { spine: 'spine1', spine1: 'chest', chest: 'neck', neck: 'head', upperarmL: 'forearmL', forearmL: 'handL', upperarmR: 'forearmR', forearmR: 'handR', thighL: 'shinL', shinL: 'footL', thighR: 'shinR', shinR: 'footR' };
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]).normalize();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4();

// ---- yard weapons: grip at the origin, the business end up +Y, flat face toward +X ----
const MAT = {};
const mat = (c, rough = .85, metal = 0) => MAT[c + rough + metal] || (MAT[c + rough + metal] = new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal }));
function cyl(r, y0, y1, m, r2) { const g = new THREE.CylinderGeometry(r2 || r, r, y1 - y0, 8); const o = new THREE.Mesh(g, m); o.position.y = (y0 + y1) / 2; return o; }
function box(x, y, z, px, py, pz, m) { const o = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m); o.position.set(px, py, pz); return o; }
export const WEAPONS = {
  machete: { name: 'MACHETE', reach: 1.25, light: 6, heavy: 11, speed: 1.05 },
  stick: { name: 'STICK', reach: 1.35, light: 5, heavy: 9, speed: 1.15 },
  shovel: { name: 'SHOVEL', reach: 1.5, light: 6, heavy: 13, speed: .88 },
  rake: { name: 'RAKE', reach: 1.65, light: 5, heavy: 11, speed: .92 },
  oobar: { name: "O'O BAR", reach: 1.7, light: 7, heavy: 15, speed: .78 },
  rock: { name: 'BIG ROCK', reach: 1.0, light: 7, heavy: 12, speed: .95, throws: true },
};
export function makeWeapon(kind) {
  const g = new THREE.Group(), wood = mat('#7c5a3a'), dark = mat('#3b2a1c'), steel = mat('#b8bec4', .35, .8), rust = mat('#6b4b3a', .7, .4), iron = mat('#2f3337', .45, .7);
  if (kind === 'machete') { g.add(cyl(.02, -.06, .1, dark)); const b = box(.008, .5, .075, 0, .36, .015, steel); g.add(b); g.add(box(.008, .07, .05, 0, .63, .03, steel)); }
  else if (kind === 'stick') { g.add(cyl(.028, -.18, .45, wood, .024)); const t = cyl(.024, 0, .45, wood, .017); t.position.y = .43; t.rotation.z = .12; g.add(t); }
  else if (kind === 'shovel') {
    g.add(cyl(.02, -.35, .74, wood)); g.add(cyl(.026, .7, .8, iron));
    const sh = new THREE.Shape(); sh.moveTo(-.12, 0); sh.lineTo(.12, 0); sh.lineTo(.12, .2); sh.quadraticCurveTo(.1, .3, 0, .36); sh.quadraticCurveTo(-.1, .3, -.12, .2); sh.lineTo(-.12, 0);
    const b = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .012, bevelEnabled: false }), rust); b.rotation.y = Math.PI / 2; b.position.set(-.006, .78, 0); b.rotation.order = 'YXZ'; b.rotation.x = .25; g.add(b);
  }
  else if (kind === 'rake') { g.add(cyl(.018, -.45, .95, wood)); g.add(box(.03, .03, .4, 0, .96, 0, iron)); for (let i = 0; i < 7; i++) g.add(box(.11, .012, .012, .055, .96, -.17 + i * .057, iron)); }
  else if (kind === 'oobar') { g.add(cyl(.024, -.65, .95, iron)); g.add(box(.012, .09, .05, 0, .99, 0, iron)); }
  else if (kind === 'rock') { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(.16, 0), new THREE.MeshStandardMaterial({ color: '#3d3a38', roughness: 1, flatShading: true })); r.scale.set(1, .85, 1.1); r.position.y = .1; g.add(r); }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  return g;
}

// ---- a 3D fighter from the characters repo rig ----
export class Rig {
  constructor(gltf, { height = 1.78, shade = null } = {}) {
    const o = skClone(gltf.scene), root = new THREE.Group(), tilt = new THREE.Group(); root.add(tilt); tilt.add(o); this.tiltG = tilt;
    o.updateMatrixWorld(true); const box0 = new THREE.Box3().setFromObject(o, true), sz = box0.getSize(new THREE.Vector3()), k = height / sz.y, c = box0.getCenter(new THREE.Vector3());
    o.scale.multiplyScalar(k); o.position.set(-c.x * k, -box0.min.y * k, -c.z * k);
    this.root = root; this.bones = {};
    o.traverse(b => {
      if (b.isBone) this.bones[b.name.replace(/[.\s]/g, '')] = b;
      if (b.isMesh) {
        b.castShadow = true; b.frustumCulled = false;
        if (!shade && b.material) { b.material = b.material.clone(); b.material.metalness = 0; b.material.roughness = .78; }
        if (shade) { const m = b.material.clone(); m.color = new THREE.Color(shade).lerp(new THREE.Color('#ffffff'), .15).multiplyScalar(.5); m.emissive = new THREE.Color(shade); m.emissiveIntensity = .07; m.metalness = 0; m.roughness = .85; b.material = m; }
      }
    });
    root.updateMatrixWorld(true);
    this.rest = {};
    for (const n of ORDER) {
      const b = this.bones[n]; if (!b) continue;
      const ch = this.bones[CHILD[n]], wp = b.getWorldPosition(new THREE.Vector3());
      const dir = ch ? ch.getWorldPosition(new THREE.Vector3()).sub(wp).normalize() : new THREE.Vector3(0, 1, 0);
      this.rest[n] = { local: b.quaternion.clone(), world: b.getWorldQuaternion(new THREE.Quaternion()), dir };
    }
    this.hand = this.bones.handR; this.handL = this.bones.handL;
    this.kind = 'rig';
  }
  // p.d: { boneName: [x,y,z] } in the fighter's own frame. Bones left out follow their parent.
  pose(p) {
    const rootInv = _q3.copy(this.tiltG.getWorldQuaternion(_q)).invert();
    for (const n of ORDER) { const r = this.rest[n]; if (r) this.bones[n].quaternion.copy(r.local); }
    this.root.updateMatrixWorld(true);
    for (const n of ORDER) {
      const r = this.rest[n], d = p.d[n]; if (!r || !d) continue;
      const b = this.bones[n];
      const want = _q.setFromUnitVectors(r.dir, _v.set(d[0], d[1], d[2]).normalize()).multiply(r.world);
      const parentQ = b.parent.getWorldQuaternion(_q2).premultiply(rootInv);
      b.quaternion.copy(parentQ.invert().multiply(want));
      b.updateMatrixWorld(true);
    }
  }
  handPos(out, left) { const h = left ? this.handL : this.hand; this.root.updateMatrixWorld(true); return this.tiltG.worldToLocal(h.getWorldPosition(out)); }
  tilt(a) { this.tiltG.rotation.x = -a; }
  facing(f) { this.root.rotation.y = f * (Math.PI / 2 - .42); }
}

// ---- a cut-out fighter from a Jungle Runnahs wardrobe still (front view, limbs on pins) ----
const texCache = {};
function tex(src) { if (texCache[src]) return texCache[src]; const t = new THREE.TextureLoader().load(src); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (texCache[src] = t); }
export class Doll {
  // spec from dolls.json: { h: image height px, parts: { name: { src, w, h, px, py, jx, jy } } } where (px,py) is the pin in the part image and (jx,jy) the pin in the whole still
  constructor(id, spec, { height = 1.78, shade = null } = {}) {
    const k = height / (spec.fy - spec.top); this.k = k; this.kind = 'doll';
    const root = new THREE.Group(), flip = new THREE.Group(); root.add(flip); this.root = root; this.flip = flip; this.tiltG = flip;
    this.parts = {}; this.pins = {};
    const mk = (n, parent, depth) => {
      const s = spec.parts[n]; if (!s) return null;
      const pin = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ map: tex('art/fight/dolls/' + id + '/' + n + '.webp'), transparent: true, alphaTest: .35, side: THREE.DoubleSide });
      if (shade) { m.color = new THREE.Color(shade).multiplyScalar(.35); }
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w * k, s.h * k), m);
      mesh.position.set((s.w / 2 - s.px) * k, (s.py - s.h / 2) * k, 0); mesh.castShadow = true; mesh.renderOrder = depth;
      pin.add(mesh); parent.add(pin); this.pins[n] = pin; this.parts[n] = s; return pin;
    };
    // body holds head and torso; arms and legs hang off it at their pins
    const body = mk('body', flip, 2); if (body) body.position.set((spec.parts.body.jx - spec.cx) * k, (spec.fy - spec.parts.body.jy) * k, 0);
    const at = (n, parent, z, depth) => { const p = mk(n, parent, depth); if (!p) return; const s = spec.parts[n], ps = parent === flip ? null : spec.parts[parent.userData.n]; p.userData.n = n;
      if (ps) p.position.set((s.jx - ps.jx) * k, (ps.jy - s.jy) * k, z); };
    if (body) body.userData.n = 'body';
    at('thighL', body, -.01, 1); at('thighR', body, .01, 3); at('upperarmL', body, -.02, 0); at('upperarmR', body, .03, 4);
    if (this.pins.thighL) at('shinL', this.pins.thighL, 0, 1); if (this.pins.thighR) at('shinR', this.pins.thighR, 0, 3);
    if (this.pins.upperarmL) at('forearmL', this.pins.upperarmL, 0, 0); if (this.pins.upperarmR) at('forearmR', this.pins.upperarmR, 0, 4);
    this.hand = new THREE.Object3D(); this.handL = new THREE.Object3D();
    const fr = spec.parts.forearmR, fl = spec.parts.forearmL;
    if (this.pins.forearmR) { this.hand.position.set((fr.hx - fr.jx) * k, (fr.jy - fr.hy) * k, 0); this.pins.forearmR.add(this.hand); }
    if (this.pins.forearmL) { this.handL.position.set((fl.hx - fl.jx) * k, (fl.jy - fl.hy) * k, 0); this.pins.forearmL.add(this.handL); }
    this.face = 1;
  }
  // the same limb directions as a rig, laid flat: ahead is toward the foe across the screen
  pose(p) {
    const ang = d => Math.atan2(d[1], d[2]);
    const rest = { upperarmR: Math.PI, forearmR: Math.PI, upperarmL: 0, forearmL: 0, thighL: -Math.PI / 2, shinL: -Math.PI / 2, thighR: -Math.PI / 2, shinR: -Math.PI / 2 };
    let parentA = { upperarmR: 0, upperarmL: 0, thighL: 0, thighR: 0 };
    const set = (n, par) => { const pin = this.pins[n], d = p.d[n]; if (!pin) return 0; if (!d) { pin.rotation.z = 0; return rest[n]; }
      // which way the cut-out limb points at rest, and where the pose wants it
      const want = ang(d), base = rest[n] + (par || 0); pin.rotation.z = want - rest[n] - (par || 0); return want - rest[n]; };
    const lean = p.d.chest ? Math.atan2(p.d.chest[2], p.d.chest[1]) : 0;
    if (this.pins.body) this.pins.body.rotation.z = -lean * .6;
    const b = -lean * .6;
    const uR = set('upperarmR', b); set('forearmR', uR);
    const uL = set('upperarmL', b); set('forearmL', uL);
    const tL = set('thighL', b); set('shinL', tL);
    const tR = set('thighR', b); set('shinR', tR);
  }
  handPos(out, left) { this.root.updateMatrixWorld(true); return this.flip.worldToLocal((left ? this.handL : this.hand).getWorldPosition(out)); }
  tilt(a) { this.flip.rotation.z = a * this.flip.scale.x; }
  facing(f) { this.flip.scale.x = f; }
}

// ---- a fighter with only a flat crew picture (no wardrobe still yet): the picture leans into the swings ----
export class Card {
  constructor(src, { height = 1.7 } = {}) {
    this.kind = 'doll'; const root = new THREE.Group(), flip = new THREE.Group(); root.add(flip); this.root = root; this.flip = flip; this.tiltG = flip;
    const t = new THREE.TextureLoader().load(src, () => { const a = t.image.width / t.image.height; mesh.scale.set(height * a, height, 1); mesh.position.y = height / 2; this.hand.position.set(height * a * .32, height * .55, .05); });
    t.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: .35, side: THREE.DoubleSide })); mesh.castShadow = true;
    mesh.scale.set(height * .6, height, 1); mesh.position.y = height / 2; this.mesh = mesh; flip.add(mesh);
    this.hand = new THREE.Object3D(); this.hand.position.set(height * .2, height * .55, .05); flip.add(this.hand); this.handL = this.hand;
  }
  pose(p) { const c = p.d.chest || [0, 1, 0]; this.mesh.rotation.z = -Math.atan2(c[2], c[1]) * .5; }
  handPos(out) { this.root.updateMatrixWorld(true); return this.flip.worldToLocal(this.hand.getWorldPosition(out)); }
  tilt(a) { this.flip.rotation.z = a * this.flip.scale.x; }
  facing(f) { this.flip.scale.x = f; }
}

// ---- the arena: his stage painting behind, a ground that catches shadows, light from the side ----
export function makeArena(renderer) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 2, .1, 80);
  scene.add(new THREE.HemisphereLight('#fff7e6', '#4a5a3a', 1.9));
  const sun = new THREE.DirectionalLight('#fff1d6', 2.6); sun.position.set(-4, 9, 6); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 6, bottom: -3, near: 1, far: 30 }); sun.shadow.bias = -.0008;
  scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 14), new THREE.ShadowMaterial({ opacity: .42 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const bgMat = new THREE.MeshBasicMaterial({ color: '#ffffff', depthWrite: false }), bg = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bgMat);
  bg.position.set(0, 0, -16); bg.renderOrder = -10; scene.add(bg);
  return { scene, camera, sun, ground, bg, setStage(src) { bgMat.map = tex(src); bgMat.needsUpdate = true; } };
}
// ---- poses: limb directions in the fighter's own frame, wd is where the weapon points (degrees: 0 ahead, 90 up) ----
const P = (d, wd, hips = 0) => ({ d, wd, hips });
const LEGS = { thighL: [.12, -.9, .38], shinL: [.06, -1, -.05], thighR: [-.12, -.9, -.35], shinR: [-.06, -.95, -.3] };
export const KEYS = {
  idle: P({ spine: [0, 1, .03], chest: [0, 1, .04], upperarmR: [-.18, -1, .05], forearmR: [-.05, -.8, .55], upperarmL: [.18, -1, .05], forearmL: [.05, -1, .2], thighL: [.06, -1, .02], shinL: [.03, -1, 0], thighR: [-.06, -1, -.02], shinR: [-.03, -1, 0] }, 25),
  guard: P({ spine: [0, 1, .1], chest: [0, 1, .18], head: [0, 1, .08], upperarmR: [-.35, -.6, .35], forearmR: [-.1, .55, .8], upperarmL: [.3, -.45, .6], forearmL: [.05, .6, .8], ...LEGS }, 100, -.07),
  windL: P({ spine: [0, 1, .05], chest: [-.1, 1, 0], head: [0, 1, .08], upperarmR: [-.55, -.25, -.4], forearmR: [-.35, .55, -.35], upperarmL: [.35, -.4, .55], forearmL: [.05, .5, .85], ...LEGS }, 165, -.08),
  swingL: P({ spine: [0, 1, .2], chest: [.1, 1, .35], head: [0, 1, .2], upperarmR: [-.12, .05, 1], forearmR: [0, .08, 1], upperarmL: [.4, -.6, -.15], forearmL: [.2, -.3, .3], thighL: [.1, -.75, .65], shinL: [.05, -1, .05], thighR: [-.1, -.85, -.5], shinR: [-.05, -.75, -.6] }, 12, -.14),
  windH: P({ spine: [0, 1, -.05], chest: [0, 1, -.18], head: [0, 1, -.02], upperarmR: [-.22, .85, -.3], forearmR: [-.05, .55, -.8], upperarmL: [.22, .85, -.25], forearmL: [.05, .6, -.75], ...LEGS }, 205, -.05),
  smashH: P({ spine: [0, .9, .45], chest: [0, .75, .65], head: [0, .85, .5], upperarmR: [-.1, -.3, .95], forearmR: [0, -.7, .7], upperarmL: [.1, -.3, .95], forearmL: [-.05, -.65, .75], thighL: [.1, -.7, .7], shinL: [.05, -1, .05], thighR: [-.1, -.8, -.6], shinR: [-.05, -.7, -.7] }, -45, -.22),
  hit: P({ spine: [0, 1, -.25], chest: [0, .9, -.45], head: [0, .8, -.6], upperarmR: [-.65, -.4, -.3], forearmR: [-.35, -.3, -.5], upperarmL: [.65, -.3, -.3], forearmL: [.35, -.2, -.5], thighL: [.1, -.95, .3], shinL: [.05, -1, 0], thighR: [-.1, -.95, -.25], shinR: [-.05, -1, -.1] }, 150, -.04),
  block: P({ spine: [0, 1, .05], chest: [0, 1, .02], head: [0, 1, -.08], upperarmR: [-.3, -.2, .6], forearmR: [.25, .9, .3], upperarmL: [.3, -.2, .6], forearmL: [-.25, .9, .3], ...LEGS }, 88, -.13),
  down: P({ spine: [0, 1, 0], chest: [0, 1, 0], head: [0, 1, -.2], upperarmR: [-.9, .1, .3], forearmR: [-.6, .4, .3], upperarmL: [.9, .1, .3], forearmL: [.6, .5, .2], thighL: [.15, -1, .1], shinL: [.1, -1, .25], thighR: [-.15, -1, -.05], shinR: [-.1, -1, .1] }, 60),
  win: P({ spine: [0, 1, -.05], chest: [0, 1, -.12], head: [0, 1, -.25], upperarmR: [-.35, .9, .1], forearmR: [-.05, 1, .1], upperarmL: [.35, .9, .1], forearmL: [.05, 1, .1], thighL: [.12, -1, .05], shinL: [.06, -1, 0], thighR: [-.12, -1, -.05], shinR: [-.06, -1, 0] }, 90),
  jump: P({ spine: [0, 1, .15], chest: [0, 1, .2], upperarmR: [-.35, -.3, .5], forearmR: [-.1, .6, .75], upperarmL: [.3, -.3, .6], forearmL: [.05, .6, .8], thighL: [.12, -.15, .98], shinL: [.06, -1, .15], thighR: [-.12, -.5, .8], shinR: [-.06, -1, -.2] }, 110),
};
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export function blend(a, b, t) {
  const d = {}; for (const k in a.d) d[k] = b.d[k] ? lerp3(a.d[k], b.d[k], t) : a.d[k]; for (const k in b.d) if (!d[k]) d[k] = b.d[k];
  let wa = a.wd, wb = b.wd; return { d, wd: wa + (wb - wa) * t, hips: a.hips + (b.hips - a.hips) * t };
}
// put the weapon in the fighter's hand, pointing where the pose says
const _y = new THREE.Vector3(0, 1, 0), _w = new THREE.Vector3(), _rq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
export function aimWeapon(body, wpn, wd) {
  body.handPos(wpn.position);
  const r = wd * Math.PI / 180;
  if (body.kind === 'rig') { _w.set(0, Math.sin(r), Math.cos(r)); wpn.quaternion.setFromUnitVectors(_y, _w); }
  else { _w.set(Math.cos(r), Math.sin(r), 0); wpn.quaternion.setFromUnitVectors(_y, _w).multiply(_rq); }
}
export { THREE };
