// Drop-in 3D models. Put a .glb at the path and the game uses it next load; no code change.
//   models/crew/<crew id>.glb   a character, stands in their yard (stand-in: their 2D art)
//   models/cars/<crew id>.glb   that character's ride (models/cars/jessie.glb replaces the jungle truck)
//   models/props/mantis-ship.glb  the Mantis spaceship (stand-in: green saucer)
// Any scale or origin works: the game sizes it to the stand-in's height and sets it on the ground.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';

const loader = new GLTFLoader(), cache = {};
function get(url) {
  if (!(url in cache)) cache[url] = fetch(url, { method: 'HEAD' }).then(r => r.ok ? loader.loadAsync(url) : null).catch(() => null);
  return cache[url];
}
// height: meters tall (or long, with byLength). onReady gets a fresh copy, feet on y=0, centered.
export function dropIn(url, size, onReady, byLength = false) {
  get(url).then(g => {
    if (!g) return;
    const o = skClone(g.scene), box = new THREE.Box3().setFromObject(o), sz = box.getSize(new THREE.Vector3());
    const k = size / Math.max(1e-6, byLength ? Math.max(sz.x, sz.z) : sz.y);
    const wrap = new THREE.Group(); o.scale.setScalar(k);
    const c = box.getCenter(new THREE.Vector3()); o.position.set(-c.x * k, -box.min.y * k, -c.z * k);
    o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    wrap.add(o); onReady(wrap);
  });
}
