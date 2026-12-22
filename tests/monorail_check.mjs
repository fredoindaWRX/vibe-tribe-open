import assert from 'node:assert/strict';
import { RING_C } from '../public/js/homes-catalog.js';
import { HABITAT_PATHS, routeClearance } from '../public/js/habitat-routes.js';
import {
  MONORAIL_STATIONS, MONORAIL_TRACK_Z, createMonorail,
  monorailClearance, monorailSurface,
} from '../public/js/monorail.js';

const mod = (n, d) => ((n % d) + d) % d;
const deltaAround = (a, b) => mod(b - a + RING_C / 2, RING_C) - RING_C / 2;
const signed = x => { const v = mod(x, RING_C); return v > RING_C / 2 ? v - RING_C : v; };
assert.equal(MONORAIL_STATIONS.length, 6);
assert.deepEqual(MONORAIL_STATIONS.map(s => s.name), [
  'Tribe Center', 'Grain Gardens', 'Lakeside', 'Market Farms', 'Orchard Hill', 'Green Commons',
]);
assert.ok(MONORAIL_STATIONS.every(s => Math.abs(s.walkX - signed(s.x)) < 1e-8));
for (const station of MONORAIL_STATIONS) {
  assert.equal(monorailSurface(station.x, -58.4), 6, `${station.name} platform surface`);
  assert.equal(monorailSurface(station.x + RING_C, -58.4), 6, `${station.name} platform wrap`);
  assert.equal(monorailSurface(station.x + 5, -61.4), 6, `${station.name} platform edge`);
  assert.equal(monorailSurface(station.x + 5.01, -58.4), null, `${station.name} outside platform`);
  assert.ok(monorailClearance(station.x, -60.9), `${station.name} promenade exit clearance`);
}
assert.equal(monorailSurface(NaN, -58), null);
assert.equal(monorailClearance(10, -54), true);
assert.equal(monorailClearance(RING_C + 10, -54), true, 'guideway clearance wraps around ring');
assert.equal(monorailClearance(10, -55.11), false);
assert.equal(monorailClearance(10, -55.11, 0.1), true);
assert.equal(monorailClearance(100, 20), false);

class FakeMatrix {
  constructor() { this.parts = []; }
  set(...values) { this.parts = [['set', ...values]]; return this; }
  makeTranslation(x, y, z) { this.parts = [['translate', x, y, z]]; return this; }
  makeRotationY(y) { this.parts = [['rotateY', y]]; return this; }
  multiply(other) { this.parts.push(...other.parts); return this; }
  clone() { const m = new FakeMatrix(); m.parts = this.parts.map(p => [...p]); return m; }
  copy(other) { this.parts = other.parts.map(p => [...p]); return this; }
}
class FakeAttribute {
  constructor(values, itemSize) { this.array = Float32Array.from(values); this.itemSize = itemSize; this.count = this.array.length / itemSize; }
  getX(i) { return this.array[i * this.itemSize]; }
  getY(i) { return this.array[i * this.itemSize + 1]; }
  setXY(i, x, y) { this.array[i * this.itemSize] = x; this.array[i * this.itemSize + 1] = y; }
}
class FakeGeometry {
  constructor(...args) { this.args = args; this.attributes = {}; this.disposed = false; }
  getAttribute(name) { return this.attributes[name]; }
  setAttribute(name, attr) { this.attributes[name] = attr; return this; }
  computeVertexNormals() {}
  rotateX() { return this; } rotateY() { return this; } rotateZ() { return this; } translate() { return this; }
  clone() {
    const g = new FakeGeometry(...this.args);
    for (const [name, attr] of Object.entries(this.attributes)) g.attributes[name] = new FakeAttribute(attr.array, attr.itemSize);
    return g;
  }
  dispose() { this.disposed = true; }
}
class FakeGroup {
  constructor() { this.children = []; this.userData = {}; this.matrix = new FakeMatrix(); }
  add(...items) { this.children.push(...items); items.forEach(item => { item.parent = this; }); }
  remove(item) { this.children = this.children.filter(child => child !== item); item.parent = null; }
  removeFromParent() { this.parent?.remove(this); }
}
class FakeMesh extends FakeGroup {
  constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; this.matrixAutoUpdate = true; }
}
class FakeInstancedMesh extends FakeMesh {
  constructor(geometry, material, count) { super(geometry, material); this.count = count; this.matrices = []; this.instanceMatrix = {}; }
  setMatrixAt(index, matrix) { this.matrices[index] = matrix.clone(); }
}
class FakeMaterial { constructor(options) { Object.assign(this, options); this.options = options; } dispose() {} }
class FakeTexture { dispose() {} }
const fakeTHREE = {
  Group: FakeGroup, Mesh: FakeMesh, InstancedMesh: FakeInstancedMesh,
  Matrix4: FakeMatrix, BoxGeometry: FakeGeometry, CylinderGeometry: FakeGeometry, TorusGeometry: FakeGeometry,
  PlaneGeometry: class extends FakeGeometry {
    constructor(w, h) { super(w, h); this.setAttribute('uv', new FakeAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); }
  },
  MeshStandardMaterial: FakeMaterial, DoubleSide: 2,
};
const fakeFrameAt = (x, matrix) => matrix.set('frame', x, RING_C);
const kit = createMonorail({
  THREE: fakeTHREE, frameAt: fakeFrameAt,
  canvasTex(width, height, draw) { draw({ fillRect() {}, fillText() {} }, width, height); return new FakeTexture(); },
});
assert.equal(kit.group.userData.ringNative, true);
assert.equal(kit.interactions.length, 6);
assert.ok(kit.interactions.every((it, i) => it.kind === 'monorail' && it.stationIndex === i && it.y === 6 && it.z === -60.9));
assert.ok(kit.interactions.every((it, i) => Math.abs(it.x - MONORAIL_STATIONS[i].walkX) < 1e-8), 'every stop is reachable from its promenade');
assert.ok(kit.group.children.length >= 12, 'track, platforms, signs and moving train should be rendered');
assert.ok(kit.stats().drawCalls <= 40, 'track, rain shelters and hollow coach use batched geometry with a bounded draw count');
assert.ok(kit.stats().supports > 0 && kit.stats().trackSegments > 100);
assert.ok(kit.blockers.length > 0);
for (const b of kit.blockers) {
  assert.ok(Number.isFinite(b.minY) && Number.isFinite(b.maxY) && b.maxY > b.minY);
  assert.equal(routeClearance(b.c[0], MONORAIL_TRACK_Z, 0.64), false,
    `support near x=${b.c[0].toFixed(1)} blocks an existing crossing`);
}
// A support column cannot intersect any route at walking height.
for (const path of HABITAT_PATHS) {
  const length = Math.hypot(path.b.x - path.a.x, path.b.z - path.a.z), steps = Math.max(1, Math.ceil(length / 5));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, x = signed(path.a.x + (path.b.x - path.a.x) * t), z = path.a.z + (path.b.z - path.a.z) * t;
    for (const b of kit.blockers) {
      const y = path.a.y + (path.b.y - path.a.y) * t;
      if (Number.isFinite(b.minY) && !(y + 2.05 > b.minY && y < b.maxY)) continue;
      assert.ok(Math.hypot(x - b.c[0], z - b.c[1]) >= b.r + 0.32 - 1e-5,
        `support blocks ${path.label} around (${x.toFixed(1)},${z.toFixed(1)})`);
    }
  }
}

assert.equal(kit.startRide(0, 0), false, 'same-stop rides are rejected');
assert.equal(kit.startRide(-1, 2), false, 'unknown stations are rejected');
assert.equal(kit.startRide(0, 6), false, 'unknown destinations are rejected');
assert.equal(kit.riding, false);
assert.equal(kit.startRide(5, 0), true, 'last-to-first ride should use the short ring wrap');
assert.equal(kit.riding, true);
assert.equal(kit.startRide(0, 1), false, 'cannot replace an active ride');
const startX = MONORAIL_STATIONS[5].x;
let previous = null, arrived = null, steps = 0;
while (kit.riding && steps < 60) {
  const pose = kit.update(0.2, steps * 0.2); steps++;
  if (pose?.arrived) { arrived = pose; break; }
  assert.ok(pose && pose.riding);
  assert.ok(pose.progress > 0 && pose.progress < 1);
  assert.ok(Math.abs(pose.z - MONORAIL_TRACK_Z) < 1e-8 && Math.abs(pose.y - 6.22) < 1e-8);
  if (previous !== null) {
    const travelled = deltaAround(previous, pose.ringX);
    assert.ok(travelled > 0 && travelled <= 4.81, 'car advances smoothly without a mid-route jump');
  }
  previous = pose.ringX;
}
assert.ok(arrived, 'ride should reach its destination');
assert.equal(arrived.arrived, true);
assert.equal(arrived.stationIndex, 0);
assert.equal(arrived.stationName, MONORAIL_STATIONS[0].name);
assert.equal(arrived.z, -60.9, 'arrival exits onto the terrace promenade');
assert.equal(kit.riding, false);
assert.equal(kit.update(1, 1), null, 'arrival notification is emitted once');
assert.equal(kit.startRide(1, 4), true);
assert.ok(kit.update(0.5, 0.5).riding);
assert.equal(kit.cancelRide().cancelled, true);
assert.equal(kit.riding, false);
assert.equal(kit.update(1, 1), null);
kit.dispose(); kit.dispose();
assert.equal(kit.startRide(0, 1), false, 'disposed ride cannot restart');

console.log('Monorail station access, support clearance, wraparound travel, arrival, and cancellation checks passed.');
