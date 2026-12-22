import assert from 'node:assert/strict';
import { createHomeInteriors } from '../public/js/home-interiors.js';

class Vec3 {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
}

class Matrix4 {
  constructor() { this.identity(); }
  identity() {
    this.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    return this;
  }
  makeTranslation(x, y, z) { this.identity(); this.elements[12] = x; this.elements[13] = y; this.elements[14] = z; return this; }
  makeScale(x, y, z) { this.identity(); this.elements[0] = x; this.elements[5] = y; this.elements[10] = z; return this; }
  makeRotationY(a) {
    this.identity(); const c = Math.cos(a), s = Math.sin(a);
    this.elements[0] = c; this.elements[2] = -s; this.elements[8] = s; this.elements[10] = c;
    return this;
  }
  multiply(m) { return this.multiplyMatrices(this, m); }
  multiplyMatrices(a, b) {
    const ae = a.elements, be = b.elements, te = Array(16);
    for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) {
      te[col * 4 + row] = ae[row] * be[col * 4] + ae[4 + row] * be[col * 4 + 1] + ae[8 + row] * be[col * 4 + 2] + ae[12 + row] * be[col * 4 + 3];
    }
    this.elements = te; return this;
  }
  clone() { const m = new Matrix4(); m.elements = [...this.elements]; return m; }
}

class Box3 {
  constructor() { this.makeEmpty(); }
  makeEmpty() { this.min = new Vec3(Infinity, Infinity, Infinity); this.max = new Vec3(-Infinity, -Infinity, -Infinity); return this; }
  expandByPoint(p) {
    this.min.x = Math.min(this.min.x, p.x); this.min.y = Math.min(this.min.y, p.y); this.min.z = Math.min(this.min.z, p.z);
    this.max.x = Math.max(this.max.x, p.x); this.max.y = Math.max(this.max.y, p.y); this.max.z = Math.max(this.max.z, p.z); return this;
  }
  setFromObject(root) {
    this.makeEmpty(); root.updateMatrixWorld(true);
    root.traverse(o => {
      if (!o.isMesh || !o.geometry?.boundingBox) return;
      const b = o.geometry.boundingBox, e = o.matrixWorld.elements;
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z])
        this.expandByPoint(new Vec3(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]));
    });
    return this;
  }
  isEmpty() { return this.min.x > this.max.x; }
  getSize(out) { return out.set(this.max.x - this.min.x, this.max.y - this.min.y, this.max.z - this.min.z); }
  getCenter(out) { return out.set((this.max.x + this.min.x) / 2, (this.max.y + this.min.y) / 2, (this.max.z + this.min.z) / 2); }
}

class BoxGeometry {
  constructor(w, h, d) { this.boundingBox = new Box3().expandByPoint(new Vec3(-w / 2, 0, -d / 2)).expandByPoint(new Vec3(w / 2, h, d / 2)); }
  clone() { const g = new BoxGeometry(1, 1, 1); g.boundingBox = new Box3().expandByPoint(this.boundingBox.min).expandByPoint(this.boundingBox.max); return g; }
  applyMatrix4(m) {
    const old = this.boundingBox, next = new Box3(), e = m.elements;
    for (const x of [old.min.x, old.max.x]) for (const y of [old.min.y, old.max.y]) for (const z of [old.min.z, old.max.z])
      next.expandByPoint(new Vec3(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]));
    this.boundingBox = next; return this;
  }
  computeBoundingBox() {}
  computeBoundingSphere() {}
  dispose() {}
}

class Object3D {
  constructor() { this.children = []; this.parent = null; this.userData = {}; this.position = new Vec3(); this.matrixWorld = new Matrix4(); this.isMesh = false; }
  add(o) { o.parent = this; this.children.push(o); return this; }
  remove(o) { this.children = this.children.filter(v => v !== o); o.parent = null; }
  traverse(fn) { fn(this); for (const o of this.children) o.traverse(fn); }
  updateMatrixWorld() { this.matrixWorld = this.parent ? this.parent.matrixWorld.clone() : new Matrix4(); for (const o of this.children) o.updateMatrixWorld(); }
}
class Group extends Object3D {}
class Mesh extends Object3D {
  constructor(geometry, material) { super(); this.isMesh = true; this.geometry = geometry; this.material = material; }
}
class InstancedMesh extends Object3D {
  constructor(geometry, material, capacity) { super(); this.isInstancedMesh = true; this.geometry = geometry; this.material = material; this.instanceMatrix = { count: capacity, setUsage() {}, needsUpdate: false }; this.matrices = []; this.count = capacity; }
  setMatrixAt(i, matrix) { this.matrices[i] = matrix.clone(); }
}

const THREE = { Group, Mesh, InstancedMesh, BoxGeometry, Box3, Vector3: Vec3, Matrix4, DynamicDrawUsage: 1 };
const shapes = {
  Sofa_01: [1.9, 0.9, 0.85], vintage_day_bed: [2, 0.7, 1], ArmChair_01: [0.95, 1, 0.9],
  gallinera_chair: [0.65, 0.96, 0.62], dining_table: [1.5, 0.74, 0.82], gallinera_table: [0.9, 0.55, 0.62],
  round_wooden_table_02: [1, 0.72, 1], side_table_tall_01: [0.5, 0.82, 0.5],
  painted_wooden_cabinet: [1.1, 1.5, 0.58], industrial_pipe_lamp: [0.35, 1.6, 0.35],
  calathea_orbifolia_01: [0.65, 1.15, 0.65], potted_plant_01: [0.55, 1, 0.55], potted_plant_02: [0.6, 1.05, 0.6],
  book_encyclopedia_set_01: [0.5, 0.35, 0.26], vintage_spacecraft_instrument: [0.7, 0.45, 0.4], television_02: [0.9, 0.75, 0.5],
};
const requested = new Set();
async function loadModel(name) {
  requested.add(name);
  const [w, h, d] = shapes[name]; const root = new Group();
  root.add(new Mesh(new BoxGeometry(w, h, d), { name }));
  return root;
}
const frameAt = (_x, matrix) => matrix;

for (const side of [1, -1]) for (const roomKind of ['home', 'loft', 'lounge', 'office', 'kitchen', 'library', 'bedroom', 'studio']) {
  const site = { x: 0, y: 6, z: 63, w: 3.4, h: 2.6, d: 3.4, side, style: 0, roomKind, floorY: 6.21, ceilingY: 8.48, doorWidth: 1.29 };
  const kit = createHomeInteriors({ THREE, loadModel, frameAt, sites: [site], tier: 'medium' });
  await kit.ready;
  kit.update({ x: 0, y: site.floorY, z: site.z, native: false, aerial: false, tier: 'medium' });
  const stats = kit.stats(), blockers = kit.blockers();
  assert.equal(kit.group.visible, true, `${roomKind}: active interiors become visible`);
  assert.equal(stats.activeHomes, 1, `${roomKind}: nearby home is active`);
  assert.ok(stats.activeInstances >= 3, `${roomKind}: real furniture instances are present`);
  assert.ok(blockers.length >= 2, `${roomKind}: floor furniture has matching walk blockers`);
  const innerHalf = site.w * 0.43 - 0.08, back = -site.d * 0.43 + 0.08, front = site.d * 0.47 - 0.08;
  const worldBack = site.z + (site.side > 0 ? -front : back), worldFront = site.z + (site.side > 0 ? -back : front);
  for (const b of blockers) {
    assert.ok(b.b[1] <= -0.4 + 1e-4 || b.b[0] >= 0.4 - 1e-4, `${roomKind}: furniture leaves the 0.8m central aisle`);
    assert.ok(b.b[1] + 0.32 <= 1e-4 || b.b[0] - 0.32 >= -1e-4, `${roomKind}: a 0.32m avatar radius clears the aisle center`);
    assert.ok(Math.max(Math.abs(b.b[0]), Math.abs(b.b[1])) <= innerHalf + 1e-5, `${roomKind}: furniture stays inside the side walls`);
    assert.ok(b.b[2] >= worldBack - 1e-5 && b.b[3] <= worldFront + 1e-5, `${roomKind}: furniture stays inside front/back walls`);
    assert.equal(b.minY, site.floorY, `${roomKind}: blockers use the home floor elevation`);
  }
  for (let i = 0; i < blockers.length; i++) for (let j = i + 1; j < blockers.length; j++) {
    const a = blockers[i].b, b = blockers[j].b;
    const overlapX = Math.min(a[1], b[1]) - Math.max(a[0], b[0]), overlapZ = Math.min(a[3], b[3]) - Math.max(a[2], b[2]);
    assert.ok(!(overlapX > 1e-5 && overlapZ > 1e-5), `${roomKind}: fixtures do not overlap`);
  }
  const nonempty = kit.group.children.filter(m => m.count > 0);
  assert.ok(nonempty.length > 0, `${roomKind}: batches contain placed meshes`);
  for (const mesh of nonempty) assert.ok(mesh.matrices[0].elements[13] >= site.floorY - 1e-6, `${roomKind}: furniture transform is at floor height`);
  kit.update({ native: true });
  assert.equal(kit.group.visible, false, `${roomKind}: native hub hides ring furniture`);
  kit.update({ native: false, aerial: false });
  assert.equal(kit.group.visible, true, `${roomKind}: returning to the ring restores furniture without state errors`);
  kit.dispose();
}

assert.ok(requested.has('potted_plant_02'), 'kitchen asset is loaded');
console.log('Home interiors checks passed: all six room kits fit compact shells, preserve the aisle, block furniture, place meshes at floor height, and toggle visibility.');
