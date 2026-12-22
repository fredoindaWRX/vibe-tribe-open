import assert from 'node:assert/strict';
import { RING_C } from '../public/js/homes-catalog.js';
import { transitSurface } from '../public/js/transit.js';
import {
  HABITAT_PATHS, HABITAT_RAMPS, HABITAT_SECTORS, PROMENADE_WIDTH,
  createHabitatRoutes, habitatRouteSurface, routeClearance,
} from '../public/js/habitat-routes.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const mod = (v, n) => ((v % n) + n) % n;

assert.equal(HABITAT_SECTORS.length, 6);
assert.deepEqual(HABITAT_SECTORS.map(s => s.name), [
  'Tribe Center', 'Grain Gardens', 'Lakeside', 'Market Farms', 'Orchard Hill', 'Green Commons',
]);
for (let i = 0; i < 6; i++) assert.ok(near(HABITAT_SECTORS[i].x, i * RING_C / 6));
assert.equal(HABITAT_RAMPS.length, 12);
assert.ok(HABITAT_PATHS.length > 100);

// The sector-0 crosswalk remains on the existing street network to protect
// its central business disk; the other five spoke bases get direct crossings.
for (let i = 1; i < 6; i++) {
  const x = HABITAT_SECTORS[i].x + 18;
  assert.equal(habitatRouteSurface(x, 0), 0, `spoke ${i} valley path missing`);
  assert.equal(habitatRouteSurface(x, 49.5), 0, `spoke ${i} bank connection missing`);
  assert.equal(habitatRouteSurface(x, -49.5), 0, `spoke ${i} opposite bank connection missing`);
}

// Each terrace approach has a continuous level bridge, four shallow ramps,
// three switchback landings and a final landing on the top promenade.
for (const entry of HABITAT_RAMPS) {
  const cx = mod(entry.x + 18, RING_C), side = entry.side;
  assert.ok(near(entry.z, side * 49.5));
  let y = 0;
  for (let z = side * 49.5; side > 0 ? z <= side * 58.5 : z >= side * 58.5; z += side * 0.25) {
    const h = habitatRouteSurface(entry.x, z);
    assert.ok(Number.isFinite(h), `bridge gap near ${entry.label}, z=${z}`);
    assert.ok(Math.abs(h - y) <= 0.6, `bridge step too large near ${entry.label}, z=${z}`);
    y = h;
  }
  for (let level = 0; level < 4; level++) {
    const z = side * (58.5 + level * 6), forward = level % 2 === 0;
    const from = forward ? cx - 18 : cx + 18, to = forward ? cx + 18 : cx - 18;
    const startY = level * 6, endY = startY + 6;
    let prev = startY;
    for (let t = 0; t <= 1.000001; t += 0.25 / 36) {
      const x = from + (to - from) * t, h = habitatRouteSurface(x, z);
      assert.ok(Number.isFinite(h), `ramp gap near ${entry.label}, level=${level}, x=${x}`);
      assert.ok(Math.abs(h - prev) <= 0.6, `ramp step exceeds 0.6m near ${entry.label}, level=${level}`);
      assert.ok(near(h, startY + (endY - startY) * t, 0.08), `unexpected ramp grade near ${entry.label}, level=${level}`);
      prev = h;
    }
    assert.ok(near(habitatRouteSurface(to, z), endY));
    const landingEnd = level === 3 ? side * 78.5 : side * (64.5 + level * 6);
    const landingSteps = Math.ceil(Math.abs(landingEnd - z) / 0.25);
    for (let step = 0; step <= landingSteps; step++) {
      const qz = z + (landingEnd - z) * step / landingSteps;
      assert.ok(near(habitatRouteSurface(to, qz), endY), `landing gap near ${entry.label}, z=${qz}`);
    }
  }
}

// The continuous terrace walks are wide enough for a person and wrap cleanly
// at the ring seam. Their elevations also match North Dock's revised landings.
for (let level = 0; level < 4; level++) for (const side of [1, -1]) {
  const y = 6 * (level + 1), z = side * (60.9 + 6 * level);
  for (const x of [-0.25, 0, 0.25, RING_C - 0.25, RING_C, RING_C + 0.25]) {
    assert.equal(habitatRouteSurface(x, z), y, `promenade wrap/elevation at level ${level + 1}`);
  }
  assert.ok(PROMENADE_WIDTH >= 0.9, 'promenade should leave a safe walking lane');
  if (side > 0) assert.equal(transitSurface(-34, z), y, `North Dock landing must align with level ${level + 1}`);
}
assert.equal(transitSurface(-34, 49.5), 0, 'North Dock foot must align with the bank promenade');

// Every defined route point has headroom inside the station arch. Sample along
// the centerline so a future geometry edit cannot silently enter the hull.
function roofY(z) { return 24 + 60 * Math.sqrt(Math.max(0, 1 - (z / 84) ** 2)) - 1; }
for (const p of HABITAT_PATHS) {
  const length = Math.hypot(p.b.x - p.a.x, p.b.z - p.a.z), steps = Math.max(1, Math.ceil(length / 1));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, x = p.a.x + (p.b.x - p.a.x) * t, y = p.a.y + (p.b.y - p.a.y) * t, z = p.a.z + (p.b.z - p.a.z) * t;
    const h = habitatRouteSurface(x, z);
    assert.ok(Number.isFinite(h), `missing surface on ${p.label} at t=${t}`);
    assert.ok(roofY(z) - h > 2, `insufficient headroom on ${p.label} at z=${z}`);
  }
}

// Clearance includes the deck footprint plus requested prop radius, respects
// ring wrapping, and leaves unrelated ground untouched.
const ramp = HABITAT_RAMPS[0];
assert.equal(routeClearance(ramp.x, ramp.z), true);
assert.equal(routeClearance(ramp.x - RING_C, ramp.z), true);
assert.equal(routeClearance(ramp.x + 2.4, ramp.z), false);
assert.equal(routeClearance(ramp.x + 2.4, ramp.z, 1), true);
assert.equal(routeClearance(100, 20), false);
assert.equal(habitatRouteSurface(100, 20), null);
assert.equal(habitatRouteSurface(NaN, 20), null);

// Smoke the generated meshes with the minimal Three.js surface API and verify
// every centerline point remains clear of the returned handrail blockers.
class FakeAttribute {
  constructor(array, itemSize) { this.array = Float32Array.from(array); this.itemSize = itemSize; this.count = this.array.length / itemSize; }
}
class FakeGeometry {
  constructor() { this.attributes = {}; }
  setAttribute(name, value) { this.attributes[name] = value; }
  computeVertexNormals() {}
  computeBoundingSphere() {}
}
class FakeGroup {
  constructor() { this.children = []; this.userData = {}; }
  add(child) { this.children.push(child); }
}
class FakeMesh {
  constructor(geometry, material) { this.geometry = geometry; this.material = material; this.userData = {}; }
}
const fakeTHREE = {
  Group: FakeGroup, Mesh: FakeMesh, BufferGeometry: FakeGeometry,
  Float32BufferAttribute: FakeAttribute, MeshStandardMaterial: class { constructor(options) { this.options = options; } },
};
const kit = createHabitatRoutes({ THREE: fakeTHREE, deck: { map: true }, rail: {} });
assert.equal(kit.group.children.length, 2);
for (const mesh of kit.group.children) {
  const pos = mesh.geometry.attributes.position, uv = mesh.geometry.attributes.uv;
  assert.ok(pos?.count > 0);
  assert.ok(uv && uv.count === pos.count, `${mesh.name} needs complete UVs for mapped materials`);
  assert.ok([...uv.array].every(Number.isFinite), `${mesh.name} UVs must be finite`);
}
assert.ok(kit.blockers.length > 0);
function segmentDistance(px, pz, [ax, az, bx, bz]) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}
function signedRingX(x) { const v = mod(x, RING_C); return v > RING_C / 2 ? v - RING_C : v; }
for (const path of HABITAT_PATHS) {
  const length = Math.hypot(path.b.x - path.a.x, path.b.z - path.a.z), steps = Math.max(1, Math.ceil(length / 0.5));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, x = signedRingX(path.a.x + (path.b.x - path.a.x) * t);
    const z = path.a.z + (path.b.z - path.a.z) * t, y = path.a.y + (path.b.y - path.a.y) * t;
    for (const b of kit.blockers) {
      if (Math.abs(y - b.y) > 3.5) continue;
      assert.ok(segmentDistance(x, z, b.s) >= b.r + 0.32 - 1e-5,
        `${path.label} centerline is blocked at (${x.toFixed(2)},${z.toFixed(2)},${y.toFixed(2)})`);
    }
  }
}

console.log('Habitat route continuity, wrap, clearance, and headroom checks passed.');
