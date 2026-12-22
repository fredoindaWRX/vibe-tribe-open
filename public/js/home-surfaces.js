// Physical floors and walls share the generated homes' dimensions.
export function createRoofSurfaces(spots, circumference) {
  const wrap = x => ((x % circumference) + circumference) % circumference;
  const grid = new Map(), cellSize = 8;
  for (const [rx, top, z, w, d] of spots) {
    const x = wrap(rx), left = x - w / 2, right = x + w / 2;
    const ranges = left < 0 ? [[0, right], [circumference + left, circumference]]
      : right >= circumference ? [[left, circumference], [0, right - circumference]] : [[left, right]];
    const roof = { x, z, w, d, floor: top - 0.02 };
    for (const [a, b] of ranges) for (let k = Math.floor(a / cellSize); k <= Math.floor(Math.min(circumference - 1e-7, b) / cellSize); k++) {
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(roof);
    }
  }
  return { floorAt(x, z) {
    const px = wrap(x); let top = null;
    for (const roof of grid.get(Math.floor(px / cellSize)) || []) {
      const dx = Math.abs(px - roof.x), distance = Math.min(dx, circumference - dx);
      if (distance < roof.w / 2 && Math.abs(z - roof.z) < roof.d / 2) top = Math.max(top ?? -Infinity, roof.floor);
    }
    return top;
  } };
}

export function createHomeSurfaces(sites, circumference) {
  const wrapped = x => ((x % circumference) + circumference) % circumference;
  const delta = (x, cx) => ((x - cx + circumference / 2) % circumference + circumference) % circumference - circumference / 2;
  const grid = new Map(), cellSize = 16;
  const key = (x, z) => `${Math.floor(wrapped(x) / cellSize)},${Math.floor(z / cellSize)}`;
  for (const site of sites) {
    const touched = new Set();
    for (const dx of [-site.w / 2, 0, site.w / 2]) for (const dz of [-site.d / 2, 0, site.d / 2]) {
      const id = key(site.x + dx, site.z + dz); if (touched.has(id)) continue;
      touched.add(id); if (!grid.has(id)) grid.set(id, []); grid.get(id).push(site);
    }
  }
  function containing(x, z) {
    return (grid.get(key(x, z)) || []).filter(s => Math.abs(delta(x, s.x)) < s.w / 2 && Math.abs(z - s.z) < s.d / 2);
  }
  const floor = s => s.floorY ?? s.y + 0.08;
  const ceiling = s => s.ceilingY ?? s.y + s.h * 0.9;
  function insideAt(x, z, feetY) {
    return containing(x, z).filter(s => feetY >= floor(s) - 0.65 && feetY < ceiling(s) - 0.15).sort((a, b) => b.y - a.y)[0] || null;
  }
  function floorAt(x, z, feetY) { const s = insideAt(x, z, feetY); return s ? floor(s) : null; }
  function ceilingAt(x, z, feetY) { const s = insideAt(x, z, feetY); return s ? ceiling(s) : null; }
  function blockersNear(x, z, radius = 24) {
    const nearby = new Set();
    for (let dx = -radius - cellSize; dx <= radius + cellSize; dx += cellSize) for (let dz = -radius - cellSize; dz <= radius + cellSize; dz += cellSize)
      for (const s of grid.get(key(x + dx, z + dz)) || []) nearby.add(s);
    const out = [];
    for (const s of nearby) {
      const cx = x - delta(x, s.x); if (Math.abs(cx - x) > radius + s.w / 2 || Math.abs(s.z - z) > radius + s.d / 2) continue;
      const left = cx - s.w * 0.465, right = cx + s.w * 0.465;
      const front = s.z - s.side * s.d * 0.503, back = s.z + s.side * s.d * 0.465, door = (s.doorWidth ?? 1.1) / 2;
      for (const [segment, radius] of [[[left, front, left, back], s.w * 0.035], [[right, front, right, back], s.w * 0.035], [[left, back, right, back], s.d * 0.035], [[left, front, cx - door, front], s.d * 0.035], [[cx + door, front, right, front], s.d * 0.035]])
        out.push({ s: segment, r: radius, y: floor(s), minY: floor(s), maxY: ceiling(s) });
    }
    return out;
  }
  return { floorAt, ceilingAt, insideAt, blockersNear };
}
