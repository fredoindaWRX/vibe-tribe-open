import assert from 'node:assert/strict';
import { overlapsFootprints, placeFloorProps, rotatedCorners } from '../public/js/room-layout.js';

let passed = 0;
function check(name, run) {
  run();
  passed++;
  console.log(`ok  ${name}`);
}

const placedShape = (item, placement) => ({
  ...item,
  x: placement.x,
  z: placement.z,
  scale: placement.scale,
});
const closeTo = (actual, expected, epsilon = 1e-9) => Math.abs(actual - expected) <= epsilon;

check('keeps an unobstructed requested position and leaves input unchanged', () => {
  const item = { id: 'keep', x: 2, z: 2, halfX: 0.2, halfZ: 0.25, rotation: 0.3 };
  const before = structuredClone(item);
  const [placement] = placeFloorProps([item]);
  assert.deepEqual(placement, { id: 'keep', x: 2, z: 2, scale: 1 });
  assert.deepEqual(item, before);
});

check('uses rotated footprints and keeps a 0.12 m gap', () => {
  const a = { x: 0, z: 0, halfX: 1, halfZ: 0.2, rotation: Math.PI / 4 };
  const offset = (gap) => ({
    x: gap / Math.sqrt(2), z: gap / Math.sqrt(2),
    halfX: 1, halfZ: 0.2, rotation: Math.PI / 4,
  });
  assert.equal(overlapsFootprints(a, offset(0.5), 0.12), true);
  assert.equal(overlapsFootprints(a, offset(0.6), 0.12), false);

  const sameSpot = [
    { id: 'long-a', x: 2, z: 2, halfX: 1, halfZ: 0.2, rotation: Math.PI / 4 },
    { id: 'long-b', x: 2, z: 2, halfX: 1, halfZ: 0.2, rotation: Math.PI / 4 },
  ];
  const placed = placeFloorProps(sameSpot);
  assert.equal(placed.length, 2);
  assert.equal(placed.every(p => !p.unresolved), true);
  assert.equal(overlapsFootprints(placedShape(sameSpot[0], placed[0]), placedShape(sameSpot[1], placed[1]), 0.12), false);
});

check('checks room radius against the rotated corners', () => {
  const item = { id: 'turned', x: 4.5, z: 3, halfX: 1, halfZ: 0.2, rotation: Math.PI / 2 };
  const [placement] = placeFloorProps([item], { radius: 6.2 });
  assert.equal(placement.unresolved, undefined);
  assert.equal(placement.scale, 1);
  assert.equal(placement.x, item.x);
  assert.equal(placement.z, item.z);
  const farthest = Math.max(...rotatedCorners(placedShape(item, placement)).map(c => Math.hypot(c.x, c.z)));
  assert(farthest <= 6.2 + 1e-9);
  assert(Math.hypot(item.x + item.halfX, item.z + item.halfZ) > 6.2,
    'the unrotated footprint would cross this boundary');
});

check('keeps props out of both 1.7 m center aisles', () => {
  const radius = 7.05, halfWidth = 0.85;
  const aisles = [
    { x: 0, z: 0, halfX: halfWidth, halfZ: radius, rotation: 0 },
    { x: 0, z: 0, halfX: radius, halfZ: halfWidth, rotation: 0 },
  ];
  const verticalRequest = { id: 'vertical', x: 0, z: 3, halfX: 0.2, halfZ: 0.2, rotation: 0 };
  const [verticalPlacement] = placeFloorProps([verticalRequest]);
  assert.equal(verticalPlacement.unresolved, undefined);
  assert.equal(overlapsFootprints(placedShape(verticalRequest, verticalPlacement), aisles[0], 0), false);

  const horizontalRequest = { id: 'horizontal', x: 3, z: 0, halfX: 0.2, halfZ: 0.2, rotation: 0 };
  const [horizontalPlacement] = placeFloorProps([horizontalRequest]);
  assert.equal(horizontalPlacement.unresolved, undefined);
  assert.equal(overlapsFootprints(placedShape(horizontalRequest, horizontalPlacement), aisles[1], 0), false);

  const verticalEdge = { id: 'vertical-edge', x: 1.06, z: 3, halfX: 0.2, halfZ: 0.2, rotation: 0 };
  const [verticalEdgePlacement] = placeFloorProps([verticalEdge]);
  assert.deepEqual(verticalEdgePlacement, { id: verticalEdge.id, x: verticalEdge.x, z: verticalEdge.z, scale: 1 });
  const horizontalEdge = { id: 'horizontal-edge', x: 3, z: 1.06, halfX: 0.2, halfZ: 0.2, rotation: 0 };
  const [horizontalEdgePlacement] = placeFloorProps([horizontalEdge]);
  assert.deepEqual(horizontalEdgePlacement, { id: horizontalEdge.id, x: horizontalEdge.x, z: horizontalEdge.z, scale: 1 });
});

check('chooses the same nearest-grid tie break on repeated runs', () => {
  const item = { id: 'tie', x: 2, z: 2, halfX: 0.2, halfZ: 0.2, rotation: 0 };
  const options = {
    radius: 7.05,
    obstacles: [{ x: 2, z: 2, halfX: 0.5, halfZ: 0.5, rotation: 0 }],
  };
  const first = placeFloorProps([item], options)[0];
  const second = placeFloorProps([item], options)[0];
  assert.deepEqual(first, second);
  assert.equal(first.scale, 1);
  assert(closeTo(first.x, 2));
  assert(closeTo(first.z, 2.9), 'the +z nearest tie wins');
});

check('places the larger footprint first but returns input order', () => {
  const items = [
    { id: 'small', x: 2, z: 2, halfX: 0.2, halfZ: 0.2, rotation: 0 },
    { id: 'large', x: 2, z: 2, halfX: 0.8, halfZ: 0.7, rotation: 0 },
  ];
  const placed = placeFloorProps(items);
  assert.deepEqual(placed.map(p => p.id), ['small', 'large']);
  assert.equal(placed[1].x, 2);
  assert.equal(placed[1].z, 2);
  assert.notEqual(placed[0].x === 2 && placed[0].z === 2, true);
  assert.equal(overlapsFootprints(placedShape(items[0], placed[0]), placedShape(items[1], placed[1]), 0.12), false);
});

check('uses scale fallback steps 1, 0.9, 0.8, 0.7, then 0.6', () => {
  const cases = [
    { radius: 5, expected: 1 },
    { radius: 2.1, expected: 0.9 },
    { radius: 1.95, expected: 0.8 },
    { radius: 1.7, expected: 0.7 },
    { radius: 1.5, expected: 0.6 },
  ];
  for (const { radius, expected } of cases) {
    const item = { id: `scale-${expected}`, x: 0, z: 0, halfX: 2, halfZ: 1, rotation: 0 };
    const [placement] = placeFloorProps([item], { radius, aisle: 0 });
    assert.equal(placement.scale, expected, `radius ${radius} should select scale ${expected}`);
    assert.equal(placement.unresolved, undefined);
  }
});

check('reports impossible placement explicitly instead of claiming success', () => {
  const item = { id: 'impossible', x: 2, z: 2, halfX: 20, halfZ: 20, rotation: 0 };
  const [placement] = placeFloorProps([item]);
  assert.equal(placement.id, item.id);
  assert.equal(placement.unresolved, true);
  assert.equal(placement.scale, 0.6);
});

console.log(`${passed} room layout checks passed`);
