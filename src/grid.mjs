// Grid math: Tribe Center is the 2x2 block x,z in [-1,0]. An open slot is a free cell inside the ring band that shares an edge
// with Tribe Center or with an approved room.
export const CELL = 16;
export const CENTER = { x0: -1, z0: -1, size: 2 };
// The world is the inside of a ring habitat: rooms live on a band six cells wide that runs round the ring.
export const BAND = { z0: -3, z1: 2, x0: -36, x1: 35 };
// lots kept for shared places (the food court east of Tribe Center); no room is ever placed on them
export const RESERVED = new Set(['5,-1', '6,-1', '5,0', '6,0', '-7,-1', '-6,-1', '-7,0', '-6,0']); // food court, recreation park
export const inBand = (x, z) => z >= BAND.z0 && z <= BAND.z1 && x >= BAND.x0 && x <= BAND.x1 && !RESERVED.has(`${x},${z}`);

const key = (x, z) => `${x},${z}`;

export function isCenterCell(x, z) {
  return x >= CENTER.x0 && x < CENTER.x0 + CENTER.size && z >= CENTER.z0 && z < CENTER.z0 + CENTER.size;
}

// Angle of the cell centre, measured clockwise (seen from above, +y up) starting at +z (the front).
// With x right and z toward the viewer, clockwise from +z turns toward -x first.
export function clockwiseAngleFromFront(x, z) {
  const cx = x * CELL + CELL / 2;
  const cz = z * CELL + CELL / 2;
  let a = Math.atan2(-cx, cz);
  if (a < 0) a += Math.PI * 2;
  return a;
}

export function centreDistance(x, z) {
  return Math.hypot(x * CELL + CELL / 2, z * CELL + CELL / 2);
}

// occupied: array of {x,z} cells held by approved rooms.
export function openSlots(occupied) {
  const taken = new Set(occupied.map((c) => key(c.x, c.z)));
  const anchors = [...occupied];
  for (let x = CENTER.x0; x < CENTER.x0 + CENTER.size; x++)
    for (let z = CENTER.z0; z < CENTER.z0 + CENTER.size; z++) anchors.push({ x, z });
  const seen = new Set();
  const out = [];
  for (const a of anchors) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = a.x + dx, z = a.z + dz, k = key(x, z);
      if (seen.has(k) || taken.has(k) || isCenterCell(x, z) || !inBand(x, z)) continue;
      seen.add(k);
      out.push({ x, z });
    }
  }
  return sortSlots(out);
}

const EPS = 1e-9;
export function sortSlots(slots) {
  return slots.sort((a, b) => {
    const d = centreDistance(a.x, a.z) - centreDistance(b.x, b.z);
    if (Math.abs(d) > EPS) return d;
    return clockwiseAngleFromFront(a.x, a.z) - clockwiseAngleFromFront(b.x, b.z);
  });
}

export function nearestOpenSlot(occupied) {
  return openSlots(occupied)[0] || null;
}

export function isOpenSlot(occupied, cell) {
  return openSlots(occupied).some((s) => s.x === cell.x && s.z === cell.z);
}
