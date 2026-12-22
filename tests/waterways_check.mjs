import assert from 'node:assert/strict';
import { RING_C } from '../public/js/homes-catalog.js';
import { lakeContains, waterwayClearance, waterwaySurface, createWaterways } from '../public/js/waterways.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const lakeCenter = RING_C / 6;
const bridgeX = lakeCenter + 18;

assert.ok(lakeContains(lakeCenter, 0), 'the main lake should cover the grain/wetland valley');
assert.ok(lakeContains(lakeCenter + 40, 16), 'the irregular lake should have broad open water');
assert.equal(lakeContains(bridgeX, 0), false, 'the spoke lift plaza stays on a dry island');
assert.equal(lakeContains(bridgeX + 100, 0), false, 'the lake stays bounded to its valley');
assert.equal(lakeContains(bridgeX + RING_C, 0), lakeContains(bridgeX, 0), 'lake lookups wrap around the ring');
assert.ok(waterwayClearance(bridgeX, 0), 'the island and lift base reserve vegetation clearance');
assert.ok(waterwayClearance(bridgeX + 50, 0), 'lake water reserves clearance');
assert.ok(waterwayClearance(bridgeX + 57, 0), 'the outer wetland bank/path also reserves clearance');
assert.equal(waterwayClearance(bridgeX + 100, 0), false, 'unrelated land remains plantable');
assert.equal(waterwayClearance(NaN, 0), false);
assert.equal(waterwayClearance(bridgeX + 100, 0, 60), true, 'explicit plant radius expands the exclusion');

assert.equal(waterwaySurface(bridgeX + 100, 0), null, 'unrelated ground uses its existing floor');
assert.equal(waterwaySurface(bridgeX, 0), 0, 'the lift island remains at grade');
assert.ok(waterwaySurface(bridgeX + 5, 15) < 0, 'the lake provides a shallow basin floor');
assert.equal(waterwaySurface(bridgeX, 20), 0.13, 'the main crossing remains dry above the water');
assert.ok(near(waterwaySurface(171, 49.5), 0.04), 'outlet crossing deck remains dry at the existing bank promenade');
assert.ok(lakeContains(171, 49.5), 'the first outlet reaches the existing side channel');
assert.ok(lakeContains(258, -49.5), 'the second outlet reaches the opposite side channel');
assert.equal(waterwaySurface(NaN, 1), null);

class FakeAttribute {
  constructor(values, itemSize) { this.array = Float32Array.from(values); this.itemSize = itemSize; this.count = this.array.length / itemSize; }
}
class FakeGeometry {
  constructor() { this.attributes = {}; this.disposals = 0; this.normals = false; }
  setAttribute(name, attr) { this.attributes[name] = attr; return this; }
  computeVertexNormals() { this.normals = true; return this; }
  computeBoundingSphere() { this.boundingSphere = {}; return this; }
  dispose() { this.disposals++; }
}
class FakeGroup {
  constructor() { this.children = []; this.userData = {}; }
  add(child) { this.children.push(child); return this; }
  clear() { this.children.length = 0; }
}
class FakeMesh {
  constructor(geometry, material) { this.geometry = geometry; this.material = material; this.userData = {}; }
}
class FakeMaterial {
  constructor(options = {}) { this.options = options; this.color = { set: value => { this.colorValue = value; } }; this.disposals = 0; }
  dispose() { this.disposals++; }
}
class FakeTexture {
  constructor() { this.offset = { x: 0, y: 0 }; this.repeat = { set() {} }; this.disposals = 0; }
  dispose() { this.disposals++; }
}
class FakeContext {
  constructor() { this.strokes = 0; this.fills = 0; }
  fillRect() { this.fills++; }
  beginPath() {}
  ellipse() {}
  fill() { this.fills++; }
  moveTo() {}
  quadraticCurveTo() {}
  stroke() { this.strokes++; }
}

const fakeTHREE = {
  Group: FakeGroup, Mesh: FakeMesh, BufferGeometry: FakeGeometry, Float32BufferAttribute: FakeAttribute,
  MeshStandardMaterial: FakeMaterial, MeshPhysicalMaterial: FakeMaterial,
  DoubleSide: 2, RepeatWrapping: 1000,
};
const contexts = [], textures = [], bent = [];
const kit = createWaterways({
  THREE: fakeTHREE,
  frameAt: () => {},
  bendGeometry: geometry => { bent.push(geometry); },
  canvasTex: (w, h, draw) => { const ctx = new FakeContext(); draw(ctx, w, h); contexts.push(ctx); const texture = new FakeTexture(); textures.push(texture); return texture; },
});

assert.equal(kit.group.name, 'grainGardensWaterways');
assert.ok(kit.group.children.length >= 10, 'lake, banks, shore, bridge and outlet crossings are real meshes');
const lakeMesh = kit.group.children.find(child => child.name === 'lakeWater');
assert.ok(lakeMesh, 'one connected annular lake surface is generated');
assert.ok(lakeMesh.geometry.attributes.position.count > 10000, 'water surface is densely tessellated for ring curvature');
assert.ok(lakeMesh.geometry.attributes.uv.count === lakeMesh.geometry.attributes.position.count, 'flow texture has complete UVs');
assert.ok([...lakeMesh.geometry.attributes.position.array].every(Number.isFinite));
assert.ok(lakeMesh.geometry.normals, 'surface normals are built before ring bending');
assert.ok(Math.min(...lakeMesh.geometry.attributes.position.array.filter((_, i) => i % 3 === 1)) > 0,
  'rendered water sits above the existing opaque valley ground');
assert.ok(bent.length >= kit.group.children.length - 1, 'static meshes use the supplied ring bend helper');
assert.ok(contexts[0].strokes > 0, 'procedural canvas draws ripples for the flowing water texture');
assert.equal(kit.group.children.some(child => /monorail|train/i.test(child.name || '')), false,
  'the monorail has a separate owner and is not duplicated in the lake module');

const bridgeBlockers = kit.blockers.filter(b => Math.abs(b.s[0] - bridgeX) < 3.2);
assert.ok(bridgeBlockers.length >= 4, 'bridge rails have physical edge blockers');
for (const blocker of bridgeBlockers) {
  const [ax, az, bx, bz] = blocker.s;
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((bridgeX - ax) * dx + (0 - az) * dz) / l2));
  assert.ok(Math.hypot(bridgeX - ax - t * dx, 0 - az - t * dz) > blocker.r + 0.32,
    'bridge centerline and lift plaza stay open between rail sections');
}

const before = textures[0].offset.x;
kit.update(1 / 60, 10);
assert.notEqual(textures[0].offset.x, before, 'water texture scrolls to show flow');
assert.ok(kit.stats().lakeSegments >= 128);
assert.equal(kit.stats().streamCount, 4);
assert.ok(kit.stats().reedTriangles > 200, 'shoreline and island include aggregated reed clusters');

const geometries = kit.group.children.map(child => child.geometry);
kit.dispose(); kit.dispose();
assert.equal(kit.group.children.length, 0);
assert.ok(geometries.every(geometry => geometry.disposals === 1), 'owned geometries dispose once');
assert.ok(textures.every(texture => texture.disposals === 1), 'owned ripple texture disposes once');

console.log('Waterway shape, wrap, clearance, wading, dry crossings, bending, flow, and disposal checks passed.');
