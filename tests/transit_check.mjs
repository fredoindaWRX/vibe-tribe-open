import assert from 'node:assert/strict';
import { NORTH_HANGAR, NORTH_ROUTE, transitBlockers, transitInside, transitSurface } from '../public/js/transit.js';
import { hubSurface } from '../public/js/hub-interior.js';

const near = (a, b, eps = 1e-8) => Math.abs(a - b) <= eps;
const rampY = z => transitSurface(NORTH_ROUTE.ramp.x, z);

assert.deepEqual(NORTH_HANGAR, { x0: -30, z0: 96, w: 60, d: 32, y: 24 });
assert.deepEqual(NORTH_ROUTE.port, { x: 0, y: 200, z: 100 });
assert.deepEqual(NORTH_ROUTE.transfer, { x: 0, y: 200, z: 112 });
assert.deepEqual(NORTH_ROUTE.lift, { x: 0, z: 112, y0: 24, y1: 200 });

assert.equal(rampY(48), 0);
assert.equal(rampY(80), 24);
let last = rampY(48);
for (let z = 48.25; z <= 80; z += 0.25) {
  const y = rampY(z);
  assert.ok(Number.isFinite(y), `ramp surface missing at z=${z}`);
  assert.ok(y >= last, `ramp slopes downward at z=${z}`);
  assert.ok(y - last <= 0.6, `ramp step exceeds walk limit at z=${z}`);
  last = y;
}
for (let z = 80; z <= 112; z += 0.5) assert.equal(transitSurface(-34, z), 24, `bridge discontinuity at z=${z}`);

const berth1 = NORTH_ROUTE.berth1;
const spawn = { x: berth1.x, z: berth1.z + 5.6 };
assert.equal(transitSurface(spawn.x, spawn.z), 24, 'starter berth spawn must be supported');
for (let x = spawn.x; x >= -34; x -= 0.25) assert.equal(transitSurface(x, 112), 24, `hangar-to-bridge floor gap at x=${x}`);
assert.equal(transitSurface(-34, 48), 0, 'ramp must meet valley floor');
assert.equal(transitSurface(0, 100), 24, 'hangar deck must have a floor');
assert.equal(transitSurface(-34, 47.9), null, 'route must not invent floor outside its ramp');
assert.equal(transitSurface(40, 100), null, 'route must not invent floor outside its hangar');
assert.equal(transitSurface(NaN, 100), null);

assert.equal(transitInside(0, 100, 112), true, 'cargo shaft should be enclosed');
assert.equal(transitInside(0, 200, 100), true, 'port elbow should be enclosed');
assert.equal(transitInside(-34, rampY(64) + 2, 64), true, 'ramp connector should remain pressurized');
assert.equal(transitInside(100, 200, 100), false);

function segmentDistance(px, pz, [ax, az, bx, bz]) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}
const blockers = transitBlockers();
assert.ok(blockers.length > 0);
for (let x = -34; x <= spawn.x; x += 0.1) {
  for (const b of blockers) {
    if (Math.abs(24 - (Number.isFinite(b.y) ? b.y : 0)) > 3.5) continue;
    if (b.s) assert.ok(segmentDistance(x, 112, b.s) >= b.r + 0.32, `rail blocks hangar aisle at x=${x}`);
    if (b.c) assert.ok(Math.hypot(x - b.c[0], 112 - b.c[1]) >= b.r + 0.32, `post blocks hangar aisle at x=${x}`);
  }
}

let previous = hubSurface(0, 94);
assert.equal(previous, 194);
for (let z = 93.5; z >= -20; z -= 0.5) {
  const y = hubSurface(0, z);
  assert.ok(Number.isFinite(y), `axial hub route missing at z=${z}`);
  assert.ok(Math.abs(y - previous) <= 0.6, `axial hub route step exceeds walk limit at z=${z}`);
  previous = y;
}
for (const x of [-7.7, 7.7]) for (const z of [-12, 12]) assert.equal(hubSurface(x, z), 184, `chamber floor unsupported at ${x},${z}`);
assert.equal(hubSurface(12, 0), Infinity, 'hub floor must stop outside its width');
assert.equal(hubSurface(0, 101), Infinity, 'hub floor must stop beyond the port corridor');
assert.equal(hubSurface(5, 25), Infinity, 'ramp must stop at its defined corridor width');

assert.ok(near(rampY(64), 9));
for (const [z, y] of [[49.5, 0], [60.9, 6], [66.9, 12], [72.9, 18], [78.9, 24]]) {
  assert.equal(rampY(z), y, `North Dock must meet the promenade at z=${z}`);
  for (let x = -39; x <= -29; x += 0.1) for (const b of blockers) {
    if (b.s && Math.abs(y - b.y) <= 3.5) assert.ok(segmentDistance(x, z, b.s) >= b.r + 0.32, `North Dock rail blocks terrace crossing at ${x},${z}`);
  }
}
console.log('Transit and hub route checks passed.');
