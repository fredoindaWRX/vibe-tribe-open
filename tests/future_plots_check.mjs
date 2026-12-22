import assert from 'node:assert/strict';
import { RING_C } from '../public/js/homes-catalog.js';
import { routeClearance } from '../public/js/habitat-routes.js';
import {
  FUTURE_PLOT_SEED, FUTURE_PLOTS, createFuturePlots, futurePlotClearance, futurePlotSurface,
} from '../public/js/future-plots.js';

const mod = (v, n) => ((v % n) + n) % n;
const signedX = x => { const v = mod(x, RING_C); return v > RING_C / 2 ? v - RING_C : v; };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

assert.equal(FUTURE_PLOTS.length, 18);
const replay = await import(`../public/js/future-plots.js?replay=${FUTURE_PLOT_SEED}`);
assert.deepEqual(replay.FUTURE_PLOTS, FUTURE_PLOTS, 'seeded plot coordinates must be deterministic');
const perSector = new Map();
for (const p of FUTURE_PLOTS) {
  perSector.set(p.sector, (perSector.get(p.sector) || 0) + 1);
  assert.ok(Math.abs(signedX(p.x)) >= 70, `${p.id} intrudes into the central business area`);
  assert.ok(Math.abs(p.z) - p.d / 2 >= 42, `${p.id} crosses into the central river avoid band`);
  assert.ok(!routeClearance(p.x, p.z, Math.max(p.w, p.d) / 2), `${p.id} overlaps a habitat route`);
  assert.ok(['sage', 'copper', 'slate'].includes(p.theme));
  assert.equal(p.label, 'COMING SOON');
  assert.ok(p.w >= 7 && p.d >= 5);
  assert.ok(p.connector.length > 0 && p.connector.length < 10, `${p.id} connector should reach a nearby public path`);
  if (p.connector.kind === 'river-promenade') {
    assert.ok(near(p.connector.x, p.x));
    assert.ok(near(Math.abs(p.connector.z), 49.5));
  } else {
    assert.ok(near(Math.abs(p.connector.z), Math.abs(p.door.z)));
  }
  assert.equal(futurePlotClearance(p.x, p.z), true, `${p.id} foundation should reserve vegetation clearance`);
  assert.ok(futurePlotClearance((p.door.x + p.connector.x) / 2, (p.door.z + p.connector.z) / 2), `${p.id} connector should reserve clearance`);
  assert.ok(futurePlotSurface(p.x, p.z) > 0, `${p.id} foundation needs a walkable surface`);
  assert.ok(futurePlotSurface((p.door.x + p.connector.x) / 2, (p.door.z + p.connector.z) / 2) > 0, `${p.id} pavers need a walkable surface`);
}
assert.equal(perSector.size, 6);
for (const [name, count] of perSector) assert.equal(count, 3, `${name} should get three future pads`);
assert.equal(futurePlotSurface(250, 10), null);
assert.equal(futurePlotClearance(250, 10), false);
assert.equal(futurePlotSurface(FUTURE_PLOTS[0].x - RING_C, FUTURE_PLOTS[0].z), futurePlotSurface(FUTURE_PLOTS[0].x, FUTURE_PLOTS[0].z), 'surface query must wrap around the ring');
assert.equal(futurePlotClearance(FUTURE_PLOTS[0].x - RING_C, FUTURE_PLOTS[0].z), true, 'clearance query must wrap around the ring');

class FakeGeometry {
  constructor() { this.attributes = {}; this.disposals = 0; }
  translate() { return this; }
  rotateY() { return this; }
  setAttribute(name, attr) { this.attributes[name] = attr; return this; }
  computeVertexNormals() { return this; }
  computeBoundingSphere() { return this; }
  dispose() { this.disposals++; }
}
class FakeAttribute {
  constructor(values, itemSize) { this.array = Float32Array.from(values); this.itemSize = itemSize; this.count = this.array.length / itemSize; }
}
class FakeGroup {
  constructor() { this.children = []; this.userData = {}; }
  add(mesh) { this.children.push(mesh); }
  traverse(fn) { const visit = o => { fn(o); for (const child of o.children || []) visit(child); }; visit(this); }
}
class FakeMesh {
  constructor(geometry, material) { this.geometry = geometry; this.material = material; this.userData = {}; }
}
class FakeMaterial {
  constructor(options) { this.options = options; this.disposals = 0; }
  dispose() { this.disposals++; }
}
class FakeTexture { constructor() { this.disposals = 0; } dispose() { this.disposals++; } }
const fakeTHREE = {
  Group: FakeGroup, Mesh: FakeMesh, BufferGeometry: FakeGeometry, Float32BufferAttribute: FakeAttribute,
  BoxGeometry: FakeGeometry, CylinderGeometry: FakeGeometry, ConeGeometry: FakeGeometry,
  MeshStandardMaterial: FakeMaterial, MeshBasicMaterial: FakeMaterial,
  FrontSide: 0, DoubleSide: 2,
};
const texture = new FakeTexture();
const excluded = new Set([FUTURE_PLOTS[0].id]);
const kit = createFuturePlots({
  THREE: fakeTHREE,
  ST: { deck: new FakeMaterial(), frame: new FakeMaterial(), hullDark: new FakeMaterial() },
  canvasTex: () => texture,
  merge: geometries => { const merged = new FakeGeometry(); merged.sources = geometries; return merged; },
  excludedPlots: excluded,
});
assert.equal(kit.group.userData.plotCount, 17);
const signBatch = kit.group.children.find(child => child.name === 'futurePlotSigns');
assert.ok(signBatch, 'all sites should share one sign batch');
assert.equal(signBatch.material.options.side, fakeTHREE.FrontSide, 'signs use separate front-facing geometry, not mirrored double-sided text');
const signPositions = signBatch.geometry.attributes.position.array;
const signUvs = signBatch.geometry.attributes.uv.array;
assert.equal(signPositions.length, 17 * 12 * 3, 'each visible sign has front and back faces in one batch');
assert.equal(signUvs.length, 17 * 12 * 2, 'both sign faces share the same atlas UV layout');
for (const [plotIndex, p] of FUTURE_PLOTS.slice(1).entries()) {
  for (const [faceIndex, facing] of [[0, p.side], [1, -p.side]]) {
    const vertex = (plotIndex * 12 + faceIndex * 6) * 3;
    const uv = (plotIndex * 12 + faceIndex * 6) * 2;
    const x0 = signPositions[vertex], y0 = signPositions[vertex + 1];
    const x1 = signPositions[vertex + 3], y1 = signPositions[vertex + 4];
    const x2 = signPositions[vertex + 6], y2 = signPositions[vertex + 7];
    const normalZ = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
    const textDirection = (x1 - x0) * (signUvs[uv + 2] - signUvs[uv]);
    assert.equal(Math.sign(normalZ), facing, `${p.id} face ${faceIndex} faces the correct side`);
    assert.equal(Math.sign(textDirection), facing, `${p.id} face ${faceIndex} keeps text readable from its side`);
  }
}
assert.ok(kit.blockers.length > 0);
assert.ok(kit.blockers.every(b => b.c[0] >= -RING_C / 2 && b.c[0] <= RING_C / 2), 'blockers use signed walk coordinates');
assert.equal(futurePlotClearance(FUTURE_PLOTS[0].x, FUTURE_PLOTS[0].z, 0, excluded), false, 'excluded pad should not reserve clearance');
assert.equal(futurePlotSurface(FUTURE_PLOTS[0].x, FUTURE_PLOTS[0].z, excluded), null, 'excluded pad should not add a floor');
assert.equal(kit.blockers.length, 17 * 4, 'excluded pads must not leave invisible blockers');
function pointSegmentDistance(px, pz, [ax, az, bx, bz]) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}
for (const p of FUTURE_PLOTS.slice(1)) {
  const steps = Math.max(1, Math.ceil(p.connector.length / 0.25));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, x = signedX(p.door.x + (p.connector.x - p.door.x) * t);
    const z = p.door.z + (p.connector.z - p.door.z) * t;
    for (const b of kit.blockers) assert.ok(pointSegmentDistance(x, z, [b.c[0], b.c[1], b.c[0], b.c[1]]) >= b.r + 0.32 - 1e-5,
      `connector to ${p.id} must remain open for a walking avatar`);
  }
}
kit.dispose();
kit.dispose();
assert.ok(texture.disposals === 1, 'owned sign texture should be disposed once');
assert.ok(kit.group.children.every(child => child.geometry.disposals === 1), 'owned group geometries should be disposed once');

console.log('Future plot distribution, paths, clearance, geometry, exclusions, and disposal checks passed.');
