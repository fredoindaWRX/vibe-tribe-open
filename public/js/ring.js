// The habitat is a Stanford-torus style ring. Everything in the city is laid out on a flat strip (x runs around the
// ring, z across it, y up) and drawn bent onto the inside of the ring. Walking, blockers and the grid stay flat,
// because spin gravity makes the land feel flat. Only the picture curves: the floor rises ahead and behind until it
// closes over your head.
//
// The ring's axis runs along world z through (0, RING_R, 0). The flat point (x, y, z) lands at angle x / RING_R,
// at height y above the floor.
import * as THREE from 'three/webgpu';

export const RING_R = 200;
export const RING_C = Math.PI * 2 * RING_R;

export function bendPoint(p, out = p) {
  const th = p.x / RING_R, r = RING_R - p.y, z = p.z;
  return out.set(r * Math.sin(th), RING_R - r * Math.cos(th), z);
}
// rigid frame that carries the flat neighbourhood of x onto the ring (exact at x, tangent around it)
export function frameAt(x, m = new THREE.Matrix4()) {
  const th = x / RING_R, c = Math.cos(th), s = Math.sin(th);
  return m.set(c, -s, 0, -x * c + RING_R * s, s, c, 0, -x * s - RING_R * c + RING_R, 0, 0, 1, 0, 0, 0, 0, 1);
}
// rotate a flat direction at x into the ring
export function bendDir(x, d, out = d) {
  const th = x / RING_R, c = Math.cos(th), s = Math.sin(th), dx = d.x, dy = d.y;
  return out.set(dx * c - dy * s, dx * s + dy * c, d.z);
}

// bend a geometry whose positions are already in flat world coordinates (in place)
export function bendGeometry(g) {
  const P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), th = x / RING_R, c = Math.cos(th), s = Math.sin(th), r = RING_R - y;
    P.setXYZ(i, r * s, RING_R - r * c, P.getZ(i));
    if (N) { const nx = N.getX(i), ny = N.getY(i); N.setXY(i, nx * c - ny * s, nx * s + ny * c); }
  }
  P.needsUpdate = true; if (N) N.needsUpdate = true;
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

const rd = (a, i) => a.itemSize === 1 ? [a.getX(i)] : a.itemSize === 2 ? [a.getX(i), a.getY(i)] : a.itemSize === 3 ? [a.getX(i), a.getY(i), a.getZ(i)] : [a.getX(i), a.getY(i), a.getZ(i), a.getW(i)];
const mid = (A, B) => A.map((a, k) => a.map((v, j) => (v + B[k][j]) / 2));

// split triangles until no edge is longer than L, so a flat floor follows the curve instead of cutting a chord
export function tessellate(src, L, cap = 600000) {
  const g = src.index ? src.toNonIndexed() : src;
  const names = Object.keys(g.attributes).filter(n => !g.attributes[n].isInterleavedBufferAttribute || true);
  const A = names.map(n => g.attributes[n]), pi = names.indexOf('position'), L2 = L * L;
  const out = names.map(() => []), groups = g.groups.length ? g.groups : [{ start: 0, count: A[pi].count, materialIndex: 0 }], ng = [];
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  let n = 0;
  for (const gr of groups) {
    const start = n, end = Math.min(gr.start + gr.count, A[pi].count);
    for (let i = gr.start; i + 2 < end + 0.5 && i + 2 < A[pi].count; i += 3) {
      const stack = [[0, 1, 2].map(k => A.map(a => rd(a, i + k)))];
      while (stack.length) {
        const t = stack.pop(), p = t.map(v => v[pi]);
        const e = [d2(p[0], p[1]), d2(p[1], p[2]), d2(p[2], p[0])], m = e.indexOf(Math.max(...e));
        if (e[m] > L2 && n < cap) {
          const [a, b, c] = m === 0 ? t : m === 1 ? [t[1], t[2], t[0]] : [t[2], t[0], t[1]], h = mid(a, b);
          stack.push([a, h, c], [h, b, c]);
        } else { for (const v of t) v.forEach((val, k) => out[k].push(...val)); n++; }
      }
    }
    ng.push({ start: start * 3, count: (n - start) * 3, materialIndex: gr.materialIndex ?? 0 });
  }
  const r = new THREE.BufferGeometry();
  names.forEach((nm, k) => r.setAttribute(nm, new THREE.Float32BufferAttribute(out[k], A[k].itemSize)));
  if (g.groups.length) for (const q of ng) r.addGroup(q.start, q.count, q.materialIndex);
  return r;
}
// lines: insert points so long runs bend with the floor
function tessLines(src, segments, L) {
  const g = src.index ? src.toNonIndexed() : src, P = g.attributes.position, pts = [];
  const push = (a, b, first) => { const d = a.distanceTo(b), k = Math.max(1, Math.ceil(d / L)); for (let j = first ? 0 : 1; j <= k; j++) { if (segments && j > 0 && j < k) { const q = a.clone().lerp(b, j / k); pts.push(q, q.clone()); } else pts.push(a.clone().lerp(b, j / k)); } };
  const V = i => new THREE.Vector3(P.getX(i), P.getY(i), P.getZ(i));
  if (segments) for (let i = 0; i + 1 < P.count; i += 2) push(V(i), V(i + 1), true);
  else for (let i = 0; i + 1 < P.count; i++) push(V(i), V(i + 1), i === 0);
  return new THREE.BufferGeometry().setFromPoints(pts);
}

// Each frame: after the scene's flat matrices are computed, carry every drawable onto the ring.
// Small things move rigidly (frame at their centre); large static meshes get their vertices bent once.
export function createBender(S) {
  const B = new THREE.Matrix4(), c = new THREE.Vector3();
  const now = () => performance.now();
  function bake(o) {
    const u = o.userData, src = u.bendSrc || (u.bendSrc = o.geometry);
    let g = src.clone(); g.applyMatrix4(o.matrixWorld);
    g = o.isMesh ? tessellate(g, 3) : tessLines(g, !!o.isLineSegments, 3);
    bendGeometry(g);
    if (o.geometry !== src) o.geometry.dispose();
    o.geometry = g; if (o.isLine && o.material?.isLineDashedMaterial) { o.matrixWorld.identity(); o.computeLineDistances(); }
  }
  function unbake(o) { const u = o.userData; if (u.bendSrc && o.geometry !== u.bendSrc) { o.geometry.dispose(); o.geometry = u.bendSrc; } u.bakedAt = null; }
  function rigid(o) {
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    c.copy(g.boundingSphere ? g.boundingSphere.center : c.set(0, 0, 0)).applyMatrix4(o.matrixWorld);
    o.matrixWorld.premultiply(frameAt(c.x, B));
  }
  function handle(o) {
    const u = o.userData;
    if (u.bendMode === undefined) {
      const g = o.geometry; if (g && !g.boundingSphere) g.computeBoundingSphere();
      const r = (g?.boundingSphere?.radius || 0) * o.matrixWorld.getMaxScaleOnAxis();
      u.bendMode = r > 5 && !u.bendRigid && !o.isSkinnedMesh && !o.isInstancedMesh && !o.isSprite && !o.isPoints && g?.attributes.position ? 'bake' : 'rigid';
    }
    if (u.bendMode === 'bake') {
      if (u.bakedAt && u.bakedAt.equals(o.matrixWorld)) { o.matrixWorld.identity(); return; }
      if (!u.lastM) { u.lastM = o.matrixWorld.clone(); u.stillSince = now() - 1000; }
      else if (!u.lastM.equals(o.matrixWorld)) { u.lastM.copy(o.matrixWorld); u.stillSince = now(); }
      if (now() - u.stillSince > 250) { unbake(o); bake(o); u.bakedAt = (u.bakedAt || new THREE.Matrix4()).copy(u.lastM); o.matrixWorld.identity(); return; }
      unbake(o); // still moving (a room growing in): ride rigidly until it settles
    }
    rigid(o);
  }
  function visit(o) {
    if (!o.visible || o.userData.ringNative) return;
    if (o.isMesh || o.isLine || o.isPoints || o.isSprite) handle(o);
    const ch = o.children; for (let i = 0; i < ch.length; i++) visit(ch[i]);
  }
  return { pass() { S.updateMatrixWorld(); for (const o of S.children) visit(o); } };
}
