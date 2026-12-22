// Walkable paths across the habitat valley and up its four terrace levels.
// Coordinates are flat ring coordinates: x follows the circumference, z crosses
// the valley, and y is height. world.js bends the returned meshes onto the ring.
import { RING_C } from './homes-catalog.js';

const SECTION = RING_C / 6;
const TAU = Math.PI * 2;
const mod = (v, n) => ((v % n) + n) % n;
const SIDE_NAMES = Object.freeze({ 1: 'north', '-1': 'south' });
const SECTOR_NAMES = Object.freeze([
  'Tribe Center', 'Grain Gardens', 'Lakeside', 'Market Farms', 'Orchard Hill', 'Green Commons',
]);

export const HABITAT_SECTORS = Object.freeze(SECTOR_NAMES.map((name, i) => Object.freeze({
  name, x: i * SECTION, z: 0,
})));

export const ROUTE_WIDTH = 3;
export const PROMENADE_WIDTH = 1;
export const HABITAT_PATHS = [];
const addPath = (kind, points, width, label, sector = -1, side = 0) => {
  for (let i = 0; i + 1 < points.length; i++) HABITAT_PATHS.push(Object.freeze({
    kind, a: Object.freeze(points[i]), b: Object.freeze(points[i + 1]), width, label, sector, side,
  }));
};

// Spoke lift bases connect to both existing bank promenades. Sector 0's city
// street already serves this link; keeping its central disk clear matters here.
for (let i = 1; i < 6; i++) {
  const x = HABITAT_SECTORS[i].x + 18;
  addPath('crosswalk', [{ x, y: 0, z: -49.5 }, { x, y: 0, z: 49.5 }], ROUTE_WIDTH, `${HABITAT_SECTORS[i].name} valley crossing`, i, 0);
}

const rampEntries = [];
for (let i = 0; i < 6; i++) {
  const sector = HABITAT_SECTORS[i];
  const cx = mod(sector.x + 60, RING_C), x0 = cx - 18, x1 = cx + 18;
  for (const side of [1, -1]) {
    const sideName = SIDE_NAMES[side], label = `${sector.name} ${sideName} terrace ramp`;
    const z0 = side * 49.5, zFirst = side * 58.5;
    rampEntries.push(Object.freeze({ x: x0, z: z0, label, sector: i, side }));
    // Level river bridge into the lower terrace's first switchback run.
    addPath('bridge', [{ x: x0, y: 0, z: z0 }, { x: x0, y: 0, z: zFirst }], ROUTE_WIDTH, label, i, side);
    for (let level = 0; level < 4; level++) {
      const z = side * (58.5 + level * 6), y0 = level * 6, y1 = y0 + 6;
      const forward = level % 2 === 0;
      const startX = forward ? x0 : x1, endX = forward ? x1 : x0;
      addPath('ramp', [{ x: startX, y: y0, z }, { x: endX, y: y1, z }], ROUTE_WIDTH, label, i, side);
      const endZ = level === 3 ? side * 78.5 : side * (64.5 + level * 6);
      const endY = y1;
      if (Math.abs(endZ - z) > 1e-8) addPath('landing', [
        { x: endX, y: endY, z }, { x: endX, y: endY, z: endZ },
      ], ROUTE_WIDTH, label, i, side);
    }
  }
}

export const HABITAT_RAMPS = Object.freeze(rampEntries);

// Continuous, level promenades at the valley-facing edge of each terrace.
for (const side of [1, -1]) for (let level = 0; level < 4; level++) {
  const y = 6 * (level + 1), z = side * (60.9 + 6 * level);
  addPath('promenade', [{ x: 0, y, z }, { x: RING_C, y, z }], PROMENADE_WIDTH,
    `${SIDE_NAMES[side]} terrace ${level + 1} promenade`, -1, side);
}
Object.freeze(HABITAT_PATHS);

// Snap the ramp connection's lower end to the existing bank walk at z=49.5;
// every segment has a continuous, explicit floor height. Off-route points are
// left to world.surfaceAt's normal valley/terrace profile.
function segmentAt(px, pz, path) {
  const { a, b, width } = path;
  const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
  if (!len2) return null;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / len2));
  const qx = a.x + t * dx, qz = a.z + t * dz;
  const d = Math.hypot(px - qx, pz - qz);
  return d <= width / 2 + 1e-7 ? { distance: d, y: a.y + (b.y - a.y) * t } : null;
}

function pointOnPath(x, z, path) {
  const px = mod(x, RING_C);
  // Paths near the origin are queried in either signed or wrapped ring coords.
  const mid = (path.a.x + path.b.x) / 2;
  const nearest = px + Math.round((mid - px) / RING_C) * RING_C;
  return segmentAt(nearest, z, path);
}

export function habitatRouteSurface(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  let best = null;
  for (const path of HABITAT_PATHS) {
    const hit = pointOnPath(x, z, path);
    if (hit && (!best || hit.distance < best.distance)) best = hit;
  }
  return best ? best.y : null;
}

// padding is the planting/building footprint radius that should stay clear.
export function routeClearance(x, z, padding = 0) {
  if (![x, z, padding].every(Number.isFinite)) return false;
  const pad = Math.max(0, padding);
  const px = mod(x, RING_C);
  for (const path of HABITAT_PATHS) {
    const mid = (path.a.x + path.b.x) / 2;
    const nearest = px + Math.round((mid - px) / RING_C) * RING_C;
    const { a, b } = path, dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((nearest - a.x) * dx + (z - a.z) * dz) / l2));
    if (Math.hypot(nearest - a.x - t * dx, z - a.z - t * dz) <= path.width / 2 + pad) return true;
  }
  return false;
}

function pushTriangle(out, uv, a, b, c, ua, ub, uc) {
  out.push(...a, ...b, ...c);
  if (uv) uv.push(...ua, ...ub, ...uc);
}
function lerpPoint(a, b, t) { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }; }
function pushRibbon(out, uv, path) {
  const { a, b, width } = path, dx = b.x - a.x, dz = b.z - a.z;
  const len = Math.hypot(dx, dz); if (!len) return;
  const nx = -dz / len, nz = dx / len, h = width / 2;
  const renderY = 0.035;
  const al = [a.x + nx * h, a.y + renderY, a.z + nz * h], ar = [a.x - nx * h, a.y + renderY, a.z - nz * h];
  const bl = [b.x + nx * h, b.y + renderY, b.z + nz * h], br = [b.x - nx * h, b.y + renderY, b.z - nz * h];
  const u = len / 4, v = width / 4;
  // Winding keeps the upper face normal pointed toward +y, including reverse runs.
  pushTriangle(out, uv, al, bl, br, [0, 0], [u, 0], [u, v]);
  pushTriangle(out, uv, al, br, ar, [0, 0], [u, v], [0, v]);
}

function pushRail(out, uv, a0, b0, nx, nz, sign, half, radius = 0.065) {
  const a = [a0.x + nx * sign * half, a0.y + 1.08, a0.z + nz * sign * half];
  const b = [b0.x + nx * sign * half, b0.y + 1.08, b0.z + nz * sign * half];
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], length = Math.hypot(...d);
  if (length < 1e-6) return;
  for (let i = 0; i < 3; i++) d[i] /= length;
  const lat = [nx * sign, 0, nz * sign], up = [
    lat[1] * d[2] - lat[2] * d[1], lat[2] * d[0] - lat[0] * d[2], lat[0] * d[1] - lat[1] * d[0],
  ];
  const ul = Math.hypot(...up); for (let i = 0; i < 3; i++) up[i] /= ul;
  const ringA = [], ringB = [];
  for (let i = 0; i < 6; i++) {
    const angle = i * TAU / 6, c = Math.cos(angle) * radius, s = Math.sin(angle) * radius;
    const offset = [lat[0] * c + up[0] * s, lat[1] * c + up[1] * s, lat[2] * c + up[2] * s];
    ringA.push(a.map((v, k) => v + offset[k])); ringB.push(b.map((v, k) => v + offset[k]));
  }
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    const v0 = i / 6, v1 = (i + 1) / 6, u = length / 4;
    pushTriangle(out, uv, ringA[i], ringB[i], ringB[j], [0, v0], [u, v0], [u, v1]);
    pushTriangle(out, uv, ringA[i], ringB[j], ringA[j], [0, v0], [u, v1], [0, v1]);
  }
}

function meshFromPositions(THREE, positions, uvs, material, name, { castShadow = false, receiveShadow = true } = {}) {
  if (!positions.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (uvs?.length) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals(); geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, material); mesh.name = name;
  mesh.castShadow = castShadow; mesh.receiveShadow = receiveShadow; mesh.userData.noOcc = true;
  return mesh;
}

export function createHabitatRoutes({ THREE, deck, rail, merge } = {}) {
  if (!THREE) throw new TypeError('createHabitatRoutes requires THREE');
  const group = new THREE.Group(); group.name = 'habitatPromenadesAndTerraceRamps';
  const deckMaterial = deck || new THREE.MeshStandardMaterial({ color: 0x8f806c, roughness: 0.82 });
  const railMaterial = rail || new THREE.MeshStandardMaterial({ color: 0x53656a, roughness: 0.42, metalness: 0.45 });
  const deckPositions = [], deckUvs = [], railPositions = [], railUvs = [], blockers = [];
  for (const path of HABITAT_PATHS) {
    pushRibbon(deckPositions, deckUvs, path);
    if (path.kind === 'promenade' || path.kind === 'crosswalk') continue;
    const { a, b } = path, dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    const turnClearance = path.width / 2 + 0.4;
    const trimStart = path.kind === 'bridge' ? 0 : turnClearance;
    const trimEnd = turnClearance;
    const t0 = Math.min(0.45, trimStart / len), t1 = Math.max(0.55, 1 - trimEnd / len);
    const intervals = [[t0, t1]];
    if (path.kind === 'landing' && Math.abs(dz) > 1e-8) {
      const level = Math.round(a.y / 6) - 1, promenadeZ = path.side * (60.9 + 6 * level);
      const crossing = (promenadeZ - a.z) / dz, gap = (PROMENADE_WIDTH / 2 + 0.4) / Math.abs(dz);
      if (crossing > t0 && crossing < t1) {
        intervals.pop();
        if (crossing - gap > t0) intervals.push([t0, crossing - gap]);
        if (crossing + gap < t1) intervals.push([crossing + gap, t1]);
      }
    }
    for (const [lo, hi] of intervals) for (const side of [-1, 1])
      pushRail(railPositions, railUvs, lerpPoint(a, b, lo), lerpPoint(a, b, hi), nx, nz, side, path.width / 2);
    // Leave clear openings at every L-turn so a traveler can turn onto the
    // landing. Split slope blockers to follow each local rail height.
    for (const [intervalStart, intervalEnd] of intervals) {
      const cuts = [intervalStart, intervalEnd];
      if (Math.abs(dx) > 1e-8) for (const seam of [RING_C / 2, RING_C * 1.5]) {
        const t = (seam - a.x) / dx;
        if (t > intervalStart + 1e-8 && t < intervalEnd - 1e-8) cuts.push(t);
      }
      cuts.sort((u, v) => u - v);
      for (let c = 0; c + 1 < cuts.length; c++) {
        const lo = cuts[c], hi = cuts[c + 1], count = Math.max(1, Math.ceil(len * (hi - lo) / 4));
      for (let i = 0; i < count; i++) {
        const tA = lo + (hi - lo) * i / count, tB = lo + (hi - lo) * (i + 1) / count;
        const pA = lerpPoint(a, b, tA), pB = lerpPoint(a, b, tB);
        for (const side of [-1, 1]) {
          const ox = nx * side * path.width / 2, oz = nz * side * path.width / 2;
          let ax = pA.x + ox, bx = pB.x + ox;
          const mid = (ax + bx) / 2, shift = mid > RING_C / 2 ? -RING_C : mid < -RING_C / 2 ? RING_C : 0;
          ax += shift; bx += shift;
          blockers.push({ s: [ax, pA.z + oz, bx, pB.z + oz], r: 0.12, y: (pA.y + pB.y) / 2 + 1.08 });
        }
      }
      }
    }
  }
  const decks = meshFromPositions(THREE, deckPositions, deckUvs, deckMaterial, 'habitatRouteDecks');
  const rails = meshFromPositions(THREE, railPositions, railUvs, railMaterial, 'habitatRouteHandrails', { castShadow: true });
  if (decks) group.add(decks); if (rails) group.add(rails);
  group.userData.routeCount = HABITAT_PATHS.length;
  group.userData.ringNative = false;
  return { group, blockers };
}
