const SCALE_STEPS = [1, 0.9, 0.8, 0.7, 0.6];
const GRID_STEP = 0.3;
const CLEARANCE = 0.12;
const EPSILON = 1e-9;
const OFFSET_CACHE = new Map();

const number = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

function shapeOf(item, scale = 1, x = item.x, z = item.z) {
  const rotation = number(item.rotation);
  return {
    id: item.id,
    x: number(x),
    z: number(z),
    halfX: Math.max(0, number(item.halfX)) * scale,
    halfZ: Math.max(0, number(item.halfZ)) * scale,
    rotation,
    scale: 1,
    cos: Math.cos(rotation),
    sin: Math.sin(rotation),
  };
}

function axesOf(shape) {
  // Match a positive Three.js rotation around Y in the x/z plane.
  return [
    { x: shape.cos, z: -shape.sin },
    { x: shape.sin, z: shape.cos },
  ];
}

function projectionRadius(shape, axis) {
  const [xAxis, zAxis] = axesOf(shape);
  return shape.halfX * Math.abs(xAxis.x * axis.x + xAxis.z * axis.z)
    + shape.halfZ * Math.abs(zAxis.x * axis.x + zAxis.z * axis.z);
}

/** The four floor-plane corners of an oriented, scaled footprint. */
export function rotatedCorners(item, scale = 1) {
  const shape = shapeOf(item, scale);
  const [xAxis, zAxis] = axesOf(shape);
  const corners = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    corners.push({
      x: shape.x + sx * shape.halfX * xAxis.x + sz * shape.halfZ * zAxis.x,
      z: shape.z + sx * shape.halfX * xAxis.z + sz * shape.halfZ * zAxis.z,
    });
  }
  return corners;
}

/** True when two rotated footprints overlap, including the requested edge clearance. */
export function overlapsFootprints(a, b, margin = CLEARANCE) {
  const one = shapeOf(a, number(a.scale, 1));
  const two = shapeOf(b, number(b.scale, 1));
  const gap = Math.max(0, number(margin, CLEARANCE));
  const delta = { x: two.x - one.x, z: two.z - one.z };
  for (const axis of [...axesOf(one), ...axesOf(two)]) {
    const distance = Math.abs(delta.x * axis.x + delta.z * axis.z);
    if (distance >= projectionRadius(one, axis) + projectionRadius(two, axis) + gap - EPSILON) return false;
  }
  return true;
}

function makeOffsets(radius) {
  const cached = OFFSET_CACHE.get(radius);
  if (cached) return cached;
  const limit = radius * 2;
  const steps = Math.ceil(limit / GRID_STEP);
  const points = [];
  for (let ix = -steps; ix <= steps; ix++) for (let iz = -steps; iz <= steps; iz++) {
    const dx = ix * GRID_STEP, dz = iz * GRID_STEP, distance2 = dx * dx + dz * dz;
    if (distance2 > limit * limit + EPSILON || distance2 < EPSILON) continue;
    const angle = (Math.atan2(dx, dz) + Math.PI * 2) % (Math.PI * 2);
    points.push({ dx, dz, distance2, angle });
  }
  points.sort((a, b) => a.distance2 - b.distance2 || a.angle - b.angle || a.dx - b.dx || a.dz - b.dz);
  for (const point of points) Object.freeze(point);
  Object.freeze(points);
  if (OFFSET_CACHE.size >= 4) OFFSET_CACHE.delete(OFFSET_CACHE.keys().next().value);
  OFFSET_CACHE.set(radius, points);
  return points;
}

function fits(shape, radius, aisles, blockers) {
  if (rotatedCorners(shape).some(c => Math.hypot(c.x, c.z) > radius + EPSILON)) return false;
  if (aisles.some(aisle => overlapsFootprints(shape, aisle, 0))) return false;
  for (const blocker of blockers) if (overlapsFootprints(shape, blocker)) return false;
  return true;
}

/**
 * Place floor props without changing the input. Exact requested positions win; otherwise
 * search the nearest deterministic 0.3 m grid point. Large footprints are placed first,
 * while results keep the caller's original order. `aisle` is the half-width of both
 * center cross corridors. Scale is a uniform multiplier relative to the supplied extents.
 */
export function placeFloorProps(items, { radius = 7.05, aisle = 0.85, obstacles = [] } = {}) {
  const floorRadius = Math.max(0, number(radius, 7.05));
  const aisleHalf = Math.max(0, number(aisle, 0.85));
  const lanes = aisleHalf > 0 ? [
    shapeOf({ x: 0, z: 0, halfX: aisleHalf, halfZ: floorRadius, rotation: 0 }),
    shapeOf({ x: 0, z: 0, halfX: floorRadius, halfZ: aisleHalf, rotation: 0 }),
  ] : [];
  const fixed = obstacles.filter(o => o && typeof o === 'object' && Number.isFinite(Number(o.x)) && Number.isFinite(Number(o.z)))
    .map(o => shapeOf(o, number(o.scale, 1)));
  const order = items.map((item, index) => ({ item, index }))
    .sort((a, b) => number(b.item.halfX) * number(b.item.halfZ) - number(a.item.halfX) * number(a.item.halfZ)
      || Math.max(number(b.item.halfX), number(b.item.halfZ)) - Math.max(number(a.item.halfX), number(a.item.halfZ))
      || a.index - b.index);
  const offsets = makeOffsets(floorRadius), result = new Array(items.length), placed = [...fixed];

  for (const { item, index } of order) {
    const preferred = { x: number(item.x), z: number(item.z) };
    let placement = null;
    for (const scale of SCALE_STEPS) {
      const tryAt = (x, z) => {
        const shape = shapeOf(item, scale, x, z);
        if (!fits(shape, floorRadius, lanes, placed)) return false;
        placement = { id: item.id, x, z, scale };
        placed.push(shape);
        return true;
      };
      if (tryAt(preferred.x, preferred.z)) break;
      for (const offset of offsets) if (tryAt(preferred.x + offset.dx, preferred.z + offset.dz)) break;
      if (placement) break;
    }
    if (!placement) {
      const shape = shapeOf(item, SCALE_STEPS.at(-1), preferred.x, preferred.z);
      placement = { id: item.id, x: preferred.x, z: preferred.z, scale: SCALE_STEPS.at(-1), unresolved: true };
      placed.push(shape);
    }
    result[index] = placement;
  }
  return result;
}
