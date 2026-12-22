const key = (x, z) => `${x},${z}`;
const sq = x => x * x;

function cellOf(room) {
  const x = Number.isFinite(room?.cell?.x) ? room.cell.x : room?.x;
  const z = Number.isFinite(room?.cell?.z) ? room.cell.z : room?.z;
  return Number.isFinite(x) && Number.isFinite(z) ? { x: Math.floor(x), z: Math.floor(z) } : null;
}

function pointSegmentDistanceSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, d = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / d));
  return sq(px - ax - t * dx) + sq(pz - az - t * dz);
}

/** Build merged ground paths without painting over pod floors or creating walk blockers. */
export function createRoads(THREE, {
  rooms = [], cellSize = 16, roomRadius = 7.6, centerRadius = 15,
  centerDoors = [], width = 3, step = 0.4, y = 0.025,
  routes = [], lots = [], color = '#596566',
} = {}) {
  const group = new THREE.Group(); group.name = 'ground-roads';
  // every building is a node: its centre, radius and airlock angles (rooms, open lots and Tribe Center)
  const DOOR4 = [0, Math.PI / 2, Math.PI, Math.PI * 1.5], half = width / 2;
  const placed = rooms.map(room => {
    const c = cellOf(room), r = Number.isFinite(room?.podR) ? room.podR : roomRadius;
    const x = Number.isFinite(room?.px) ? room.px : c ? (c.x + 0.5) * cellSize : NaN, z = Number.isFinite(room?.pz) ? room.pz : c ? (c.z + 0.5) * cellSize : NaN;
    return Number.isFinite(x) && Number.isFinite(z) ? { x, z, r, doors: DOOR4 } : null;
  }).filter(Boolean);
  for (const l of lots) if (Number.isFinite(l?.x) && Number.isFinite(l?.z)) placed.push({ x: l.x, z: l.z, r: l.r || roomRadius, doors: DOOR4 });
  const cDoors = centerDoors.map(e => typeof e === 'number' ? e : Number(e?.a ?? e?.angle)).filter(Number.isFinite);
  const nodes = [{ x: 0, z: 0, r: centerRadius, doors: cDoors.length ? cDoors : DOOR4 }, ...placed];
  const keepouts = nodes.map(n => ({ x: n.x, z: n.z, r: n.r }));
  const segments = [];
  const add = (ax, az, bx, bz, h = half) => {
    if ([ax, az, bx, bz].every(Number.isFinite) && Math.hypot(bx - ax, bz - az) > 0.02) segments.push([ax, az, bx, bz, h]);
  };
  const rnd = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const ang = a => Math.atan2(Math.sin(a), Math.cos(a));
  const doorToward = (n, tx, tz) => { const b = Math.atan2(tz - n.z, tx - n.x); return n.doors.reduce((best, d) => Math.abs(ang(d - b)) < Math.abs(ang(best - b)) ? d : best, n.doors[0]); };
  // a footpath between two airlocks: leaves each door straight out, then bends through a curve with its own bow
  const used = new Set();
  const path = (A, B, id) => {
    const da = doorToward(A, B.x, B.z), db = doorToward(B, A.x, A.z); used.add(A); used.add(B);
    const p0 = [A.x + Math.cos(da) * A.r, A.z + Math.sin(da) * A.r], p3 = [B.x + Math.cos(db) * B.r, B.z + Math.sin(db) * B.r];
    const L = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]), k = Math.min(6, L * 0.38), bow = (rnd(id) - 0.5) * L * 0.35;
    const nx = -(p3[1] - p0[1]) / (L || 1), nz = (p3[0] - p0[0]) / (L || 1);
    const p1 = [p0[0] + Math.cos(da) * k + nx * bow, p0[1] + Math.sin(da) * k + nz * bow], p2 = [p3[0] + Math.cos(db) * k + nx * bow, p3[1] + Math.sin(db) * k + nz * bow];
    const n = Math.max(6, Math.round(L / 0.7)); let px = p0[0], pz = p0[1];
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t, x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], z = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
      add(px, pz, x, z, half * (0.78 + 0.22 * Math.sin(t * Math.PI * 2 + id) ** 2)); px = x; pz = z;
    }
  };
  // links: a spanning tree over all buildings (so everything connects) plus each one's nearest neighbour for loops
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r;
  const edges = new Set(), link = (i, j) => edges.add(i < j ? i + ',' + j : j + ',' + i);
  if (nodes.length > 1) {
    const inTree = new Set([0]);
    while (inTree.size < nodes.length) { let best = null; for (const i of inTree) for (let j = 0; j < nodes.length; j++) if (!inTree.has(j)) { const d = dist(nodes[i], nodes[j]); if (!best || d < best[2]) best = [i, j, d]; } if (!best || best[2] > cellSize * 3) break; link(best[0], best[1]); inTree.add(best[1]); }
    nodes.forEach((a, i) => { const near = nodes.map((b, j) => [j, i === j ? Infinity : dist(a, b)]).sort((p, q) => p[1] - q[1]); if (near[1] && near[1][1] < cellSize) link(i, near[1][0]); });
  }
  let id = 1; for (const e of edges) { const [i, j] = e.split(',').map(Number); path(nodes[i], nodes[j], id++ * 7.3); }
  // every airlock opens onto at least a short apron of path
  for (const n of nodes) for (const d of n.doors) add(n.x + Math.cos(d) * n.r, n.z + Math.sin(d) * n.r, n.x + Math.cos(d) * (n.r + 2.2), n.z + Math.sin(d) * (n.r + 2.2));
  for (const route of routes) {
    const points = (route || []).map(p => Array.isArray(p) ? { x: p[0], z: p[1] } : p)
      .filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.z));
    for (let i = 1; i < points.length; i++) add(points[i - 1].x, points[i - 1].z, points[i].x, points[i].z);
  }

  const occupied = new Set(), quads = [], pad = step * 0.72, padSq = pad * pad;
  function safeQuad(x0, z0, x1, z1) {
    if (z0 < -48 || z1 > 48) return false;
    for (const c of keepouts) {
      if (Math.hypot(Math.max(x0 - c.x, 0, c.x - x1), Math.max(z0 - c.z, 0, c.z - z1)) < c.r - 1e-4) return false;
      for (const [x, z] of [[x0, z0], [x0, z1], [x1, z0], [x1, z1]]) if (sq(x - c.x) + sq(z - c.z) < sq(c.r - 1e-4)) return false;
    }
    return true;
  }
  for (const [ax, az, bx, bz, half] of segments) {
    const minX = Math.floor((Math.min(ax, bx) - half - step) / step), maxX = Math.ceil((Math.max(ax, bx) + half + step) / step);
    const minZ = Math.floor((Math.min(az, bz) - half - step) / step), maxZ = Math.ceil((Math.max(az, bz) + half + step) / step);
    for (let ix = minX; ix < maxX; ix++) for (let iz = minZ; iz < maxZ; iz++) {
      const x0 = ix * step, z0 = iz * step, x1 = x0 + step, z1 = z0 + step;
      const id = key(ix, iz); if (occupied.has(id) || !safeQuad(x0, z0, x1, z1)) continue;
      const near = [[x0, z0], [x0, z1], [x1, z0], [x1, z1]];
      if (!near.every(([x, z]) => pointSegmentDistanceSq(x, z, ax, az, bx, bz) <= padSq + half * half)) continue;
      occupied.add(id); quads.push([x0, z0, x1, z1]);
    }
  }

  if (quads.length) {
    const positions = new Float32Array(quads.length * 12), indices = new Uint32Array(quads.length * 6);
    for (let i = 0; i < quads.length; i++) {
      const [x0, z0, x1, z1] = quads[i], v = i * 12, t = i * 6;
      positions.set([x0, y, z0, x0, y, z1, x1, y, z0, x1, y, z1], v);
      indices.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], t);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const normals = new Float32Array(positions.length); for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3)); geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeBoundingSphere();
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0.02 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'ground-road-surface'; mesh.receiveShadow = true; mesh.userData.noOcc = true;
    group.add(mesh);
  }

  let disposed = false;
  return { group, dispose() {
    if (disposed) return; disposed = true;
    for (const mesh of group.children) {
      mesh.geometry.dispose();
      if (mesh.userData.bendSrc && mesh.userData.bendSrc !== mesh.geometry) mesh.userData.bendSrc.dispose();
      mesh.material.dispose();
    }
    group.clear();
  } };
}
