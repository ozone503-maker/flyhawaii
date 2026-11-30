// Real overhead imagery draped on the terrain at one site: the FlashTown property in
// Mountain View, home of the Brobots Space Factory. One 1024 px texture (USGS NAIP Plus,
// public domain, see public/art/flashtown-aerial.json) on a small grid that follows the
// ground. Edges fade out in the texture alpha so it blends into the Sentinel-2 terrain.
import * as THREE from 'three';

export const FLASHTOWN_AERIAL = {
  url: '/art/flashtown-aerial.webp',
  bbox: { west: -155.101327, south: 19.478784, east: -155.095609, north: 19.484176 },
  // the middle of the photo (where the feather is fully opaque) keeps procedural trees away
  clearFrac: 0.78,
  lift: 0.035, // chunk terrain draws 2 m above its heights; this sits 1.5 m over that so it never z-fights
};

/** World rect {x0, z0, x1, z1} for a lat/lon bbox. toWorld(lat, lon) returns {x, y} (y is world z). */
export function patchRect(bbox, toWorld) {
  const a = toWorld(bbox.north, bbox.west), b = toWorld(bbox.south, bbox.east);
  return { x0: Math.min(a.x, b.x), z0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), z1: Math.max(a.y, b.y) };
}

/** True when world x, z is inside the middle `frac` of the rect (1 = the whole rect). */
export function insidePatch(rect, x, z, frac = 1) {
  if (!rect) return false;
  const cx = (rect.x0 + rect.x1) / 2, cz = (rect.z0 + rect.z1) / 2;
  const hx = (rect.x1 - rect.x0) / 2 * frac, hz = (rect.z1 - rect.z0) / 2 * frac;
  return Math.abs(x - cx) <= hx && Math.abs(z - cz) <= hz;
}

/**
 * ctx: { scene, toWorld, groundY(x, z), maxAniso, segments, liftAt(x, z) }
 * liftAt is optional: how far above groundY to sit (the coarse base terrain draws higher than the chunks)
 * Returns { rect, mesh, reseat(), skipTree(x, z) }. reseat() re-drapes on sharper heights.
 */
export function createAerialPatch(ctx, cfg = FLASHTOWN_AERIAL) {
  const { scene, toWorld, groundY, maxAniso = 4, segments = 48, liftAt = null } = ctx;
  const rect = patchRect(cfg.bbox, toWorld);
  const n = segments + 1;
  const pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const v = j * n + i;
    pos[v * 3] = rect.x0 + (rect.x1 - rect.x0) * i / segments;
    pos[v * 3 + 2] = rect.z0 + (rect.z1 - rect.z0) * j / segments;
    uv[v * 2] = i / segments; uv[v * 2 + 1] = 1 - j / segments; // north at the top of the image
  }
  const idx = new Uint16Array(segments * segments * 6); let q = 0;
  for (let j = 0; j < segments; j++) for (let i = 0; i < segments; i++) {
    const a = j * n + i, b = a + 1, d = a + n, e = d + 1;
    idx[q++] = a; idx[q++] = d; idx[q++] = b; idx[q++] = b; idx[q++] = d; idx[q++] = e;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.MeshLambertMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'flashtown aerial'; mesh.renderOrder = 1; mesh.visible = false;
  scene.add(mesh);
  new THREE.TextureLoader().load(cfg.url, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    mat.map = tex; mat.needsUpdate = true; mesh.visible = true;
  }, undefined, (e) => console.warn('[aerial] could not load', cfg.url, e));

  function reseat() {
    for (let v = 0; v < n * n; v++) pos[v * 3 + 1] = groundY(pos[v * 3], pos[v * 3 + 2]) + (liftAt ? liftAt(pos[v * 3], pos[v * 3 + 2]) : cfg.lift);
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals(); geo.computeBoundingSphere();
  }
  reseat();
  return { rect, mesh, reseat, skipTree: (x, z) => insidePatch(rect, x, z, cfg.clearFrac) };
}
