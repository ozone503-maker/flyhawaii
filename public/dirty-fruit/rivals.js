// Crew who race you to a first-come-first-serve special. They drive the real roads, shown on your map.
// Pure logic, no three.js: a road graph from the world's road polylines and walkers moving along it.

export function buildGraph(W) {
  const key = p => Math.round(p.x) + ',' + Math.round(p.z), id = new Map(), N = [], E = [];
  const node = p => { const k = key(p); if (!id.has(k)) { id.set(k, N.length); N.push({ x: p.x, z: p.z }); E.push([]); } return id.get(k); };
  const segs = [];
  for (const r of W.roads) for (let i = 1; i < r.pts.length; i++) {
    const a = node(r.pts[i - 1]), b = node(r.pts[i]); if (a === b) continue;
    const d = Math.hypot(N[a].x - N[b].x, N[a].z - N[b].z); E[a].push([b, d]); E[b].push([a, d]); segs.push([a, b]);
  }
  // tie road ends that stop just short of another road's vertex
  for (let i = 0; i < N.length; i++) if (E[i].length === 1) {
    let best = -1, bd = 12; for (let j = 0; j < N.length; j++) { if (j === i) continue; const d = Math.hypot(N[i].x - N[j].x, N[i].z - N[j].z); if (d < bd) { bd = d; best = j; } }
    if (best >= 0) { E[i].push([best, bd]); E[best].push([i, bd]); }
  }
  return { N, E, segs };
}
// nearest point on any road segment: returns {x, z, a, b}
function snap(G, x, z) {
  let best = null, bd = 1e18;
  for (const [a, b] of G.segs) {
    const A = G.N[a], B = G.N[b], dx = B.x - A.x, dz = B.z - A.z, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - A.x) * dx + (z - A.z) * dz) / L2)), px = A.x + dx * t, pz = A.z + dz * t, d = (px - x) ** 2 + (pz - z) ** 2;
    if (d < bd) { bd = d; best = { x: px, z: pz, a, b }; }
  }
  return best;
}
// shortest road path between two world points, as a list of {x,z}
export function route(G, x0, z0, x1, z1) {
  const s = snap(G, x0, z0), e = snap(G, x1, z1), n = G.N.length, S = n, T = n + 1;
  const pos = i => i === S ? s : i === T ? e : G.N[i];
  const adj = i => {
    if (i === S) return [[s.a, Math.hypot(s.x - G.N[s.a].x, s.z - G.N[s.a].z)], [s.b, Math.hypot(s.x - G.N[s.b].x, s.z - G.N[s.b].z)]];
    const out = G.E[i].slice();
    if (i === e.a || i === e.b) out.push([T, Math.hypot(e.x - G.N[i].x, e.z - G.N[i].z)]);
    return out;
  };
  const dist = new Float64Array(n + 2).fill(Infinity), prev = new Int32Array(n + 2).fill(-1), done = new Uint8Array(n + 2);
  dist[S] = 0; const heap = [[0, S]];
  const push = (d, i) => { heap.push([d, i]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  while (heap.length) {
    const [d, i] = pop(); if (done[i]) continue; done[i] = 1; if (i === T) break;
    for (const [j, w] of adj(i)) { const nd = d + w; if (nd < dist[j]) { dist[j] = nd; prev[j] = i; push(nd, j); } }
  }
  if (!isFinite(dist[T])) return [{ x: x0, z: z0 }, { x: x1, z: z1 }];
  const path = []; for (let i = T; i >= 0; i = prev[i]) { const p = pos(i); path.push({ x: p.x, z: p.z }); if (i === S) break; }
  return path.reverse();
}
export function pathLength(p) { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); return L; }

// A crew member driving a path. speed in m/s.
export function makeRunner(who, path, speed) { return { who, path, speed, k: 1, x: path[0].x, z: path[0].z, done: false }; }
export function stepRunner(r, dt) {
  let move = r.speed * dt;
  while (move > 0 && r.k < r.path.length) {
    const t = r.path[r.k], dx = t.x - r.x, dz = t.z - r.z, d = Math.hypot(dx, dz);
    if (d <= move) { r.x = t.x; r.z = t.z; r.k++; move -= d; } else { r.x += dx / d * move; r.z += dz / d * move; move = 0; }
  }
  if (r.k >= r.path.length) r.done = true;
}
