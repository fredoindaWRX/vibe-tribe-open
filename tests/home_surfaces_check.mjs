import assert from 'node:assert/strict';
import { createHomeSurfaces, createRoofSurfaces } from '../public/js/home-surfaces.js';

const C = 400 * Math.PI;
const sites = [{ x: C - 1, y: 6, z: 63.4, w: 4, h: 2.9, d: 3.8, side: 1, floorY: 6.08, ceilingY: 8.7, doorWidth: 1.1 },
  { x: C - 1, y: 9.3, z: 63.4, w: 3, h: 2.6, d: 3, side: 1, floorY: 9.38, ceilingY: 11.7, doorWidth: 1.1 }];
const h = createHomeSurfaces(sites, C);
assert.equal(h.floorAt(-1, 63.4, 6), 6.08, 'door enters the floor, not the roof');
assert.equal(h.floorAt(C - 1, 63.4, 6), h.floorAt(-1, 63.4, 6), 'signed coordinates wrap');
assert.equal(h.floorAt(0.5, 63.4, 6), 6.08, 'home straddling the seam stays solid');
assert.equal(h.floorAt(-1, 63.4, 9.3), 9.38, 'upper home has its own floor');
assert.equal(h.floorAt(-1, 63.4, 0), null, 'no floor teleport from the valley');
assert.equal(h.floorAt(-1, 60, 6), null, 'the terrace outside the home is unchanged');
assert.equal(h.ceilingAt(-1, 63.4, 6), 8.7);
assert.equal(h.ceilingAt(-1, 63.4, 12), null, 'a rooftop walker is outside the room');
const walls = h.blockersNear(-1, 61.4);
assert.equal(walls.length, 10);
assert.ok(walls.every(b => Math.abs(b.s[0]) < 5 && b.minY < b.maxY), 'walls wrap with the player');
const front = 63.4 - 3.8 * 0.503;
const doorWalls = walls.filter(b => b.minY === 6.08 && b.s[1] === front && b.s[3] === front);
assert.equal(doorWalls.length, 2);
assert.ok(doorWalls[0].s[2] < -1 - 0.32 && doorWalls[1].s[0] > -1 + 0.32, 'center doorway clears the avatar');
const roofs = createRoofSurfaces([[C - 1, 9.32, 63.4, 4, 3.8], [1, 12.32, 63.4, 2, 3.8], [40, 15.02, -63.4, 20, 3.8]], C);
for (const x of [-2.5, C - 2.5, 0.5, C + 0.5]) {
  const expected = x === 0.5 || x === C + 0.5 ? 12.3 : 9.3;
  assert.ok(Math.abs(roofs.floorAt(x, 63.4) - expected) < 1e-8, 'roof floor wraps across the partial last grid cell');
}
assert.equal(roofs.floorAt(3, 63.4), null, 'roof edge does not extend into an invisible platform');
assert.equal(roofs.floorAt(-1, 60), null, 'roof lookup respects its depth');
assert.equal(roofs.floorAt(31, -63.4), 15, 'wide roofs cover every touched grid cell');
assert.equal(roofs.floorAt(49, -63.4), 15);
console.log('Home entry floors, ceilings, stacked levels, doorway, roof spans and ring-seam checks passed.');
