import assert from 'node:assert/strict';
import { RING_C } from '../public/js/homes-catalog.js';
import { createRoofGardenBlockerQuery, roofGardenPlan } from '../public/js/roof-gardens.js';

const ROOF_TOP = [1.08, 1.10, 1.18, 1.06, 1.10, 1.25];
const WALL_W = 0.12;
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const mod = (x, n) => ((x % n) + n) % n;
const wrapX = x => mod(x, RING_C);
const wrapDelta = (x, center) => mod(x - center + RING_C / 2, RING_C) - RING_C / 2;

function site({ x, y = 6, z = 60, w = 4, h = 2.9, d = 3.8, side = 1, style = 0 } = {}) {
  return { x, y, z, w, h, d, side, style, roofY: y + h * ROOF_TOP[style], floorY: y + h * 0.08 };
}

function local(siteData, x, z) {
  const sign = siteData.side > 0 ? -1 : 1;
  return [wrapDelta(x, siteData.x) * sign, (z - siteData.z) * sign];
}

function overlap(a0, a1, b0, b1) {
  return Math.min(a1, b1) - Math.max(a0, b0) > 1e-6;
}

function compareSegments(a, b) {
  const pointA = [[wrapX(a.s[0]), a.s[1]], [wrapX(a.s[2]), a.s[3]]].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const pointB = [[wrapX(b.s[0]), b.s[1]], [wrapX(b.s[2]), b.s[3]]].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  return pointA.flat().map(v => Math.round(v * 1e6) / 1e6).join(',') === pointB.flat().map(v => Math.round(v * 1e6) / 1e6).join(',');
}

function assertFiniteTree(value, path = 'plan') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} contains non-finite ${value}`);
  else if (Array.isArray(value)) value.forEach((v, i) => assertFiniteTree(v, `${path}[${i}]`));
  else if (value && typeof value === 'object') for (const [key, child] of Object.entries(value)) assertFiniteTree(child, `${path}.${key}`);
}

const fixtures = [
  site({ x: RING_C - 0.25, style: 0, side: 1 }),
  site({ x: 318.5, z: -66, style: 3, side: -1 }),
  site({ x: 804.25, z: 72, style: 5, side: 1 }),
  site({ x: 1140, z: 30, style: 2, side: -1 }),
];
const full = roofGardenPlan(fixtures);
const lite = roofGardenPlan(fixtures, { lite: true });

assert.deepEqual(full.gardens.map(g => g.siteIndex), [0, 1, 2], 'only the three flat roof styles receive gardens');
assert.ok(full.beds > 0 && full.flowers.length > 0 && full.blockers.length > 0, 'full plan contains beds, flowers, and wall blockers');
assert.ok(lite.hedges < full.hedges, 'lite mode reduces hedge instances');
assert.ok(lite.flowers.length < full.flowers.length, 'lite mode reduces flower pockets');
assertFiniteTree(full);
assertFiniteTree(lite);

for (const garden of full.gardens) {
  const home = fixtures[garden.siteIndex];
  const expectedRoof = home.y + home.h * ROOF_TOP[home.style];
  const expectedDeck = expectedRoof + home.h * 0.06;
  assert.ok(near(garden.roofY, expectedRoof), `style ${home.style} roof height matches station bounds`);
  assert.ok(near(garden.y, expectedDeck), `style ${home.style} deck sits on the real soil slab`);
  assert.ok(garden.beds.length >= 3, 'each open roof keeps its three perimeter beds');

  for (const bed of garden.beds) {
    const [lx, lz] = local(home, bed.x, bed.z);
    assert.ok(Math.abs(lx) + bed.w / 2 <= home.w / 2 + 1e-6, 'bed stays within roof width');
    assert.ok(Math.abs(lz) + bed.d / 2 <= home.d / 2 + 1e-6, 'bed stays within roof depth');
    assert.ok(near(bed.y, expectedDeck), 'planter wall bottom matches the roof garden deck');
    assert.ok(near(bed.rimH, 0.14), 'planter wall height matches rendered wall geometry');

    const candidates = full.blockers.filter(b => b.siteIndex === garden.siteIndex && near(wrapDelta(b.cx, bed.x), 0) && near(b.z, bed.z) && near(b.minY, bed.y));
    assert.equal(candidates.length, 4, 'each rendered planter has four wall blockers');
    for (const blocker of candidates) {
      assert.ok(near(blocker.r, WALL_W / 2), 'blocker radius matches half the rendered wall thickness');
      assert.ok(near(blocker.maxY, bed.y + bed.rimH), 'blocker height matches the rendered planter wall');
    }

    const [bx, bz] = [bed.x, bed.z], hw = bed.w / 2, hd = bed.d / 2, t = bed.wallW;
    const expectedWalls = [
      { s: [wrapX(bx - hw), bz - hd + t / 2, wrapX(bx + hw), bz - hd + t / 2] },
      { s: [wrapX(bx - hw), bz + hd - t / 2, wrapX(bx + hw), bz + hd - t / 2] },
      { s: [wrapX(bx - hw + t / 2), bz - hd + t, wrapX(bx - hw + t / 2), bz + hd - t] },
      { s: [wrapX(bx + hw - t / 2), bz - hd + t, wrapX(bx + hw - t / 2), bz + hd - t] },
    ];
    const actualWalls = candidates.map(b => ({ s: [wrapX(b.cx + b.ox0), b.z + b.oz0, wrapX(b.cx + b.ox1), b.z + b.oz1] }));
    for (const expected of expectedWalls) assert.ok(actualWalls.some(actual => compareSegments(expected, actual)), 'blocker centerline matches a rendered stone wall');
  }

  // The front door faces local +Z. Keep a 1.2 m central aisle open from the door to the roof center.
  for (const bed of garden.beds) {
    const [x, z] = local(home, bed.x, bed.z);
    assert.ok(!overlap(x - bed.w / 2, x + bed.w / 2, -0.6, 0.6) || !overlap(z - bed.d / 2, z + bed.d / 2, -0.85, 1.55), 'center aisle stays clear to the front door');
  }
}

for (const pocket of full.flowers) {
  const garden = full.gardens.find(g => g.siteIndex === pocket.siteIndex);
  const home = fixtures[pocket.siteIndex];
  const [lx, lz] = local(home, pocket.x, pocket.z);
  const bed = garden.beds.find(b => {
    const [bx, bz] = local(home, b.x, b.z);
    return Math.abs(lx - bx) <= b.w / 2 + 1e-6 && Math.abs(lz - bz) <= b.d / 2 + 1e-6;
  });
  assert.ok(bed, 'flower pocket belongs to a real planter bed');
  const [bx, bz] = local(home, bed.x, bed.z);
  const clearX = bed.w / 2 - (bed.wallW + 0.04) - Math.abs(lx - bx);
  const clearZ = bed.d / 2 - (bed.wallW + 0.04) - Math.abs(lz - bz);
  assert.ok(pocket.maxWidth <= 2 * clearX + 1e-6, 'flower width fits at its actual offset inside the soil');
  assert.ok(pocket.maxDepth <= 2 * clearZ + 1e-6, 'flower depth fits at its actual offset inside the soil');
  assert.ok(pocket.maxRadius <= Math.min(clearX, clearZ) + 1e-6, 'yaw-safe flower radius stays inside all four soil edges');
  assert.ok(near(pocket.y, bed.y + 0.0425), 'flower base rests on the actual soil surface');
}

const aisleHome = site({ x: 244, z: 63, side: 1, style: 0 });
const upperY = aisleHome.roofY + aisleHome.h * 0.06;
const upperHome = site({ x: aisleHome.x - 1.45, y: upperY, z: aisleHome.z, w: 1.2, h: 2.3, d: 1.8, side: 1, style: 2 });
const stacked = roofGardenPlan([aisleHome, upperHome]);
const lowerGarden = stacked.gardens.find(g => g.siteIndex === 0);
const openRoof = roofGardenPlan([aisleHome]).gardens[0];
const upperCenter = local(aisleHome, upperHome.x, upperHome.z);
const upperHalfW = upperHome.w / 2 + 0.32, upperHalfD = upperHome.d / 2 + 0.32;
const area = beds => beds.reduce((sum, bed) => sum + bed.w * bed.d, 0);
assert.ok(area(lowerGarden.beds) < area(openRoof.beds), 'upper house removes planted area under its footprint and margin');
for (const bed of lowerGarden.beds) {
  const [x, z] = local(aisleHome, bed.x, bed.z);
  assert.ok(!overlap(x - bed.w / 2, x + bed.w / 2, upperCenter[0] - upperHalfW, upperCenter[0] + upperHalfW) || !overlap(z - bed.d / 2, z + bed.d / 2, upperCenter[1] - upperHalfD, upperCenter[1] + upperHalfD), 'no planter bed sits under an upper house or its clearance margin');
}
for (const hedge of lowerGarden.hedges) {
  const [x, z] = local(aisleHome, hedge.x, hedge.z);
  const hx = 1.05 * hedge.sx, hz = 1.05 * hedge.sz;
  assert.ok(!overlap(x - hx, x + hx, upperCenter[0] - upperHalfW, upperCenter[0] + upperHalfW) || !overlap(z - hz, z + hz, upperCenter[1] - upperHalfD, upperCenter[1] + upperHalfD), 'hedge canopy keeps clear of upper-house footprint and margin');
}
for (const pocket of lowerGarden.flowerPockets) {
  const [x, z] = local(aisleHome, pocket.x, pocket.z);
  assert.ok(!overlap(x - pocket.maxRadius, x + pocket.maxRadius, upperCenter[0] - upperHalfW, upperCenter[0] + upperHalfW) || !overlap(z - pocket.maxRadius, z + pocket.maxRadius, upperCenter[1] - upperHalfD, upperCenter[1] + upperHalfD), 'flower canopy keeps clear of upper-house footprint and margin');
}

const signedA = roofGardenPlan([site({ x: 420, z: 62, side: 1 })]).gardens[0];
const signedB = roofGardenPlan([site({ x: 420, z: 62, side: -1 })]).gardens[0];
const localBedSignature = (garden, home) => garden.beds.map(b => {
  const [x, z] = local(home, b.x, b.z);
  return [x, z, b.w, b.d].map(n => Math.round(n * 1e6) / 1e6).join(',');
}).sort();
assert.deepEqual(localBedSignature(signedA, site({ x: 420, z: 62, side: 1 })), localBedSignature(signedB, site({ x: 420, z: 62, side: -1 })), 'signed ring sides preserve the same local garden layout');

const seamA = site({ x: 0.25, z: 62, side: 1, style: 0 });
const seamB = { ...seamA, x: seamA.x + RING_C };
const seamPlanA = roofGardenPlan([seamA]);
const seamPlanB = roofGardenPlan([seamB]);
const signature = plan => JSON.stringify({
  beds: plan.gardens[0].beds.map(b => [wrapX(b.x), b.y, b.z, b.w, b.d].map(n => Math.round(n * 1e6) / 1e6)).sort(),
  flowers: plan.flowers.map(p => [wrapX(p.x), p.y, p.z, p.rotation, p.maxWidth, p.maxDepth, p.maxRadius].map(n => Math.round(n * 1e6) / 1e6)).sort(),
  blockers: plan.blockers.map(b => [b.cx, b.z, b.ox0, b.oz0, b.ox1, b.oz1, b.minY, b.maxY].map(n => Math.round(n * 1e6) / 1e6)).sort(),
});
assert.equal(signature(seamPlanA), signature(seamPlanB), 'coordinates shifted by one full ring circumference produce the same layout');

const seamBed = seamPlanA.gardens[0].beds.find(b => Math.abs(wrapDelta(b.x, 0.25)) < 0.05);
assert.ok(seamBed, 'fixture includes a planter centered at the ring seam');
const query = createRoofGardenBlockerQuery(seamPlanA.blockers);
const nearZero = query(0.1, seamBed.z, 1);
const nearCircumference = query(RING_C - 0.1, seamBed.z, 1);
assert.ok(nearZero.length >= 4 && nearCircumference.length >= 4, 'wall query finds the seam planter from either side of x=0/C');
assert.equal(
  JSON.stringify(nearZero.map(b => [wrapX(b.s[0]), b.s[1], wrapX(b.s[2]), b.s[3], b.r, b.minY, b.maxY].map(n => Math.round(n * 1e6) / 1e6)).sort()),
  JSON.stringify(nearCircumference.map(b => [wrapX(b.s[0]), b.s[1], wrapX(b.s[2]), b.s[3], b.r, b.minY, b.maxY].map(n => Math.round(n * 1e6) / 1e6)).sort()),
  'seam queries return the same physical planter walls',
);

console.log(`roof gardens: ${full.gardens.length} gardens, ${full.beds} beds, ${full.flowers.length} flowers, ${full.blockers.length} wall segments; lite ${lite.hedges} hedges vs full ${full.hedges}`);
