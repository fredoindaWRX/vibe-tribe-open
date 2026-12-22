import { RING_C } from './homes-catalog.js';

const FLAT_STYLES = new Set([0, 3, 5]);
const CHUNKS = 8;
const CELL = 8;
const CELL_COUNT = Math.ceil(RING_C / CELL);
const CELL_X = RING_C / CELL_COUNT;
const WALL_W = 0.12;
const WALL_H = 0.14;
const EDGE_GAP = 0.24;
const HEDGE_PALETTE = [0x526d3e, 0x617b45, 0x71844b, 0x4d673b, 0x7d8d54, 0x596f48];

const mod = (x, n) => ((x % n) + n) % n;
const wrapX = x => mod(x, RING_C);
const wrapDelta = (x, center) => mod(x - center + RING_C / 2, RING_C) - RING_C / 2;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function seedFor(site, index) {
  let h = 2166136261;
  for (const n of [wrapX(site.x), site.y, site.z, site.w, site.d, site.style, site.side, index]) {
    const v = Math.round((Number(n) || 0) * 1000) | 0;
    h = Math.imul(h ^ v, 16777619);
  }
  return h >>> 0 || 1;
}

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6D2B79F5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roofY(site) {
  if (Number.isFinite(site.roofY)) return site.roofY;
  const top = site.style === 0 ? 1.08 : site.style === 3 ? 1.06 : 1.25;
  return (Number(site.y) || 0) + (Number(site.h) || 2.9) * top;
}

function splitAroundRects(bed, exclusions) {
  const x0 = bed.x - bed.w / 2, x1 = bed.x + bed.w / 2;
  const z0 = bed.z - bed.d / 2, z1 = bed.z + bed.d / 2;
  const xs = [x0, x1], zs = [z0, z1], hits = [];
  for (const ex of exclusions) {
    if (ex.maxX <= x0 || ex.minX >= x1 || ex.maxZ <= z0 || ex.minZ >= z1) continue;
    const a = { minX: Math.max(x0, ex.minX), maxX: Math.min(x1, ex.maxX), minZ: Math.max(z0, ex.minZ), maxZ: Math.min(z1, ex.maxZ) };
    hits.push(a); xs.push(a.minX, a.maxX); zs.push(a.minZ, a.maxZ);
  }
  if (!hits.length) return [bed];
  xs.sort((a, b) => a - b); zs.sort((a, b) => a - b);
  const unique = values => values.filter((v, i) => i === 0 || v - values[i - 1] > 1e-4);
  const ux = unique(xs), uz = unique(zs), out = [];
  for (let ix = 0; ix + 1 < ux.length; ix++) for (let iz = 0; iz + 1 < uz.length; iz++) {
    const ax = ux[ix], bx = ux[ix + 1], az = uz[iz], bz = uz[iz + 1];
    if (bx - ax < 0.28 || bz - az < 0.28) continue;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (hits.some(ex => mx > ex.minX && mx < ex.maxX && mz > ex.minZ && mz < ex.maxZ)) continue;
    out.push({ ...bed, x: mx, z: mz, w: bx - ax, d: bz - az });
  }
  return out;
}

function upperFootprints(site, siteIndex, sites, deckY) {
  const sign = site.side > 0 ? -1 : 1, out = [];
  for (let i = 0; i < sites.length; i++) {
    const upper = sites[i];
    if (i === siteIndex || !Number.isFinite(upper.x) || !Number.isFinite(upper.z)) continue;
    const base = Number.isFinite(upper.y) ? upper.y : (Number(upper.floorY) || 0);
    if (base < deckY - 0.02) continue;
    const dx = wrapDelta(upper.x, site.x), dz = upper.z - site.z;
    const margin = 0.32;
    if (Math.abs(dx) > site.w / 2 + (Number(upper.w) || 0) / 2 + margin || Math.abs(dz) > site.d / 2 + (Number(upper.d) || 0) / 2 + margin) continue;
    const cx = dx * sign, cz = dz * sign;
    const halfW = (Number(upper.w) || 0) / 2 + margin, halfD = (Number(upper.d) || 0) / 2 + margin;
    out.push({ minX: cx - halfW, maxX: cx + halfW, minZ: cz - halfD, maxZ: cz + halfD });
  }
  return out;
}

function bedTemplates(site) {
  const w = Number(site.w), d = Number(site.d), edge = Math.min(EDGE_GAP, w * 0.09, d * 0.08);
  const sideW = Math.min(w * 0.15, Math.max(0.38, w - 2 * edge));
  const sideD = Math.min(d * 0.5, d - 2 * edge);
  const sideX = w / 2 - edge - sideW / 2;
  const backD = Math.min(0.58, Math.max(0.40, d * 0.15), d - 2 * edge);
  const backW = Math.min(w * 0.48, w - 2 * edge);
  const backZ = -d / 2 + edge + backD / 2;
  return [
    { x: -sideX, z: 0, w: sideW, d: sideD },
    { x: sideX, z: 0, w: sideW, d: sideD },
    { x: 0, z: backZ, w: backW, d: backD },
  ];
}

function worldPoint(site, localX, localZ, y) {
  const sign = site.side > 0 ? -1 : 1;
  return { x: wrapX(site.x + sign * localX), y, z: site.z + sign * localZ };
}

function addHedgeRows(out, bed, site, rng, lite, flowerPockets = []) {
  const innerW = bed.w - 2 * (WALL_W + 0.025), innerD = bed.d - 2 * (WALL_W + 0.025);
  if (innerW < 0.1 || innerD < 0.1) return;
  const alongX = innerW >= innerD, length = alongX ? innerW : innerD;
  const short = alongX ? innerD : innerW;
  const count = clamp(Math.floor(length / (lite ? 0.76 : 0.40)), 1, lite ? 3 : 6);
  const spacing = length / count;
  const rLong = Math.min(lite ? 0.15 : 0.19, spacing * 0.38);
  const rShort = Math.min(lite ? 0.10 : 0.12, short * 0.30);
  const syBase = lite ? 0.20 : 0.25;
  for (let i = 0; i < count; i++) {
    const along = -length / 2 + spacing * (i + 0.5) + (rng() - 0.5) * spacing * 0.14;
    const across = (rng() - 0.5) * short * 0.28;
    const lx = bed.x + (alongX ? along : across), lz = bed.z + (alongX ? across : along);
    if (flowerPockets.some(p => (p.x - lx) ** 2 + (p.z - lz) ** 2 < p.radius ** 2)) continue;
    const sx = alongX ? rLong * (0.86 + rng() * 0.25) : rShort * (0.85 + rng() * 0.25);
    const sz = alongX ? rShort * (0.85 + rng() * 0.25) : rLong * (0.86 + rng() * 0.25);
    const sy = syBase + rng() * (lite ? 0.055 : 0.105);
    const p = worldPoint(site, lx, lz, bed.y + bed.rimH + sy * 0.72);
    out.push({ ...p, sx, sy, sz, rotation: rng() * Math.PI * 2, color: HEDGE_PALETTE[(rng() * HEDGE_PALETTE.length) | 0] });
  }
}

function blockerSegments(bed, site, garden) {
  const sign = site.side > 0 ? -1 : 1, cx = wrapX(site.x + sign * bed.x), cz = site.z + sign * bed.z;
  const hw = bed.w / 2, hd = bed.d / 2, t = WALL_W;
  const y = bed.y, maxY = bed.y + bed.rimH;
  const line = (a, b, c, d) => ({
    cx,
    z: cz,
    ox0: sign * a,
    oz0: sign * b,
    ox1: sign * c,
    oz1: sign * d,
    r: t / 2,
    y,
    minY: y,
    maxY,
    siteIndex: garden.siteIndex,
  });
  return [
    line(-hw, -hd + t / 2, hw, -hd + t / 2),
    line(-hw, hd - t / 2, hw, hd - t / 2),
    line(-hw + t / 2, -hd + t, -hw + t / 2, hd - t),
    line(hw - t / 2, -hd + t, hw - t / 2, hd - t),
  ];
}

/** Pure, seeded roof planting layout. Positions are flat ring coordinates. */
export function roofGardenPlan(sites = [], { lite = false } = {}) {
  const gardens = [], flowers = [], blockers = [], bySide = { 1: [], '-1': [] };
  let bedsN = 0, hedgeN = 0, skippedCovered = 0;
  for (let siteIndex = 0; siteIndex < sites.length; siteIndex++) {
    const site = sites[siteIndex];
    if (!site || !FLAT_STYLES.has(site.style | 0) || !(site.w > 1.2 && site.d > 1.2) || !Number.isFinite(site.x) || !Number.isFinite(site.z) || ![-1, 1].includes(site.side)) continue;
    const roof = roofY(site), h = Number(site.h) || 2.9, deckY = roof + h * 0.06;
    const garden = { siteIndex, x: wrapX(site.x), z: site.z, side: site.side, style: site.style | 0, roofY: roof, y: deckY, chunk: Math.min(CHUNKS - 1, Math.floor(wrapX(site.x) / RING_C * CHUNKS)), beds: [], hedges: [], flowerPockets: [] };
    const exclusions = upperFootprints(site, siteIndex, sites, roof);
    const rng = random(seedFor(site, siteIndex));
    for (const template of bedTemplates(site)) {
      const source = { ...template, y: deckY, rimH: WALL_H };
      const fragments = splitAroundRects(source, exclusions);
      if (!fragments.length) { skippedCovered++; continue; }
      for (const bed of fragments) {
        if (bed.w < 0.32 || bed.d < 0.32) continue;
        const worldBed = { ...worldPoint(site, bed.x, bed.z, deckY), w: bed.w, d: bed.d, rimH: bed.rimH, wallW: WALL_W, siteIndex, side: site.side, chunk: garden.chunk };
        garden.beds.push(worldBed); bedsN++;
        const short = Math.min(bed.w, bed.d), long = Math.max(bed.w, bed.d);
        const bedFlowers = [];
        if (short >= 0.48) {
          const n = lite ? 1 : (long > 1.25 ? 2 : 1);
          for (let k = 0; k < n; k++) {
            const alongX = bed.w >= bed.d, usable = Math.max(0, long / 2 - WALL_W - 0.12);
            const along = n === 1 ? 0 : (k === 0 ? -usable * 0.42 : usable * 0.42);
            const cross = (rng() - 0.5) * Math.max(0, short * 0.22);
            const lx = bed.x + (alongX ? along : cross), lz = bed.z + (alongX ? cross : along);
            const clearX = Math.max(0, bed.w / 2 - (WALL_W + 0.04) - Math.abs(lx - bed.x));
            const clearZ = Math.max(0, bed.d / 2 - (WALL_W + 0.04) - Math.abs(lz - bed.z));
            const maxWidth = clearX * 2;
            const maxDepth = clearZ * 2;
            const pocket = {
              ...worldPoint(site, lx, lz, deckY + 0.0425),
              rotation: rng() * Math.PI * 2,
              scale: lite ? 0.72 : 0.78 + rng() * 0.22,
              maxWidth,
              maxDepth,
              maxRadius: Math.min(clearX, clearZ),
              seed: (rng() * 2147483646) | 0,
              siteIndex,
              side: site.side,
              chunk: garden.chunk,
            };
            garden.flowerPockets.push(pocket); flowers.push(pocket);
            bedFlowers.push({ x: lx, z: lz, radius: pocket.maxRadius + 0.05 });
          }
        }
        const before = garden.hedges.length;
        addHedgeRows(garden.hedges, bed, site, rng, lite, bedFlowers);
        hedgeN += garden.hedges.length - before;
        blockers.push(...blockerSegments(bed, site, garden));
      }
    }
    if (!garden.beds.length) continue;
    bySide[site.side].push(garden); gardens.push(garden);
  }
  return { gardens, flowers, blockers, bySide, beds: bedsN, hedges: hedgeN, skippedCovered, lite: !!lite };
}

/** Builds a lightweight, wrap-aware query for actual planter-wall segments. */
export function createRoofGardenBlockerQuery(blockers = []) {
  const blockersByCell = new Map();
  const blockerKey = (x, z) => `${Math.floor(wrapX(x) / CELL_X)},${Math.floor(z / CELL)}`;
  for (const b of blockers) {
    const key = blockerKey(b.cx, b.z);
    (blockersByCell.get(key) || blockersByCell.set(key, []).get(key)).push(b);
  }
  const blockersNear = function blockersNear(x, z, radius = 24) {
    if (!blockersByCell.size) return [];
    const cx = wrapX(Number(x) || 0), cz = Number(z) || 0, pad = 1.4;
    const spanX = Math.min(CELL_COUNT, Math.ceil((radius + pad) / CELL_X));
    const centerX = Math.floor(cx / CELL_X);
    const minZ = Math.floor((cz - radius - pad) / CELL), maxZ = Math.floor((cz + radius + pad) / CELL);
    const out = [];
    for (let ix = centerX - spanX; ix <= centerX + spanX; ix++) for (let iz = minZ; iz <= maxZ; iz++) {
      const list = blockersByCell.get(`${mod(ix, CELL_COUNT)},${iz}`);
      if (!list) continue;
      for (const b of list) {
        if (Math.abs(wrapDelta(cx, b.cx)) > radius + pad || Math.abs(cz - b.z) > radius + pad) continue;
        const nearX = cx - wrapDelta(cx, b.cx);
        out.push({ s: [nearX + b.ox0, b.z + b.oz0, nearX + b.ox1, b.z + b.oz1], r: b.r, y: b.y, minY: b.minY, maxY: b.maxY });
      }
    }
    return out;
  };
  blockersNear.clear = () => blockersByCell.clear();
  return blockersNear;
}

function makeHedgeGeometry(THREE) {
  const source = new THREE.IcosahedronGeometry(1, 0), positions = source.attributes.position;
  const centers = [[0, 0, 0, 0.78, 0.72, 0.78], [-0.50, 0.05, 0.04, 0.55, 0.58, 0.62], [0.48, 0.12, -0.08, 0.54, 0.66, 0.6]];
  const sourceIndices = source.index?.array || Array.from({ length: positions.count }, (_, i) => i);
  const out = new THREE.BufferGeometry(), p = new Float32Array(positions.count * centers.length * 3);
  const indices = new Uint16Array(sourceIndices.length * centers.length);
  let n = 0;
  for (let cluster = 0; cluster < centers.length; cluster++) {
    const [cx, cy, cz, sx, sy, sz] = centers[cluster], base = cluster * positions.count;
    for (let i = 0; i < positions.count; i++) {
      p[n++] = cx + positions.getX(i) * sx;
      p[n++] = cy + positions.getY(i) * sy;
      p[n++] = cz + positions.getZ(i) * sz;
    }
    for (let i = 0; i < sourceIndices.length; i++) indices[cluster * sourceIndices.length + i] = base + sourceIndices[i];
  }
  out.setAttribute('position', new THREE.BufferAttribute(p, 3));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  out.computeVertexNormals(); source.dispose();
  return out;
}

/** Builds the garden plan into eight frustum-cullable ring arcs per side. */
export function createRoofGardens({ THREE, frameAt, sites = [], lite = false, materials = null } = {}) {
  if (!THREE || typeof frameAt !== 'function') throw new TypeError('createRoofGardens requires THREE and frameAt');
  const plan = roofGardenPlan(sites, { lite }), group = new THREE.Group(), sides = { 1: new THREE.Group(), '-1': new THREE.Group() };
  group.name = 'roofGardens'; group.userData.ringNative = true; group.userData.noOcc = true;
  sides[1].name = 'roofGardens-near'; sides[-1].name = 'roofGardens-far';
  sides[1].userData.ringNative = sides[-1].userData.ringNative = true;
  sides[1].userData.noOcc = sides[-1].userData.noOcc = true;
  group.add(sides[1], sides[-1]);
  const ownedMaterials = [];
  const mat = (key, params) => {
    if (materials?.[key]) return materials[key];
    const m = new THREE.MeshStandardMaterial(params); ownedMaterials.push(m); return m;
  };
  const mats = {
    planter: mat('planter', { color: 0xe3d8c3, roughness: 0.82, metalness: 0.02 }),
    trim: mat('trim', { color: 0xf1e7d6, roughness: 0.76, metalness: 0.02 }),
    soil: mat('soil', { color: 0x332a20, roughness: 1 }),
    hedge: mat('hedge', { color: 0xffffff, roughness: 0.9, flatShading: true, vertexColors: false }),
  };
  const unitBox = new THREE.BoxGeometry(1, 1, 1), hedgeGeo = makeHedgeGeometry(THREE), yAxis = new THREE.Vector3(0, 1, 0);
  const ownedGeometries = [unitBox, hedgeGeo], meshes = [], disposed = { value: false };
  const translation = new THREE.Vector3(), scale = new THREE.Vector3(), rotation = new THREE.Quaternion(), local = new THREE.Matrix4(), flat = new THREE.Matrix4(), matrix = new THREE.Matrix4();
  const instanceColor = new THREE.Color();
  const blockersByCell = createRoofGardenBlockerQuery(plan.blockers);

  const putMatrix = (mesh, i, x, y, z, sx, sy, sz, yaw = 0) => {
    translation.set(x, y, z); scale.set(sx, sy, sz); rotation.setFromAxisAngle(yAxis, yaw);
    local.compose(translation, rotation, scale);
    frameAt(x, flat).multiply(local);
    matrix.copy(flat); mesh.setMatrixAt(i, matrix);
  };
  const makeBatch = (parent, geometry, material, count, name, cast = false, receive = true) => {
    if (!count) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.name = name; mesh.count = count; mesh.castShadow = cast; mesh.receiveShadow = receive; mesh.frustumCulled = true;
    mesh.userData.noOcc = true; mesh.userData.ringNative = true;
    parent.add(mesh); meshes.push(mesh); return mesh;
  };
  let chunksBuilt = 0;
  for (const side of [1, -1]) for (let arc = 0; arc < CHUNKS; arc++) {
    const gardens = plan.bySide[side].filter(g => g.chunk === arc);
    if (!gardens.length) continue;
    const chunk = new THREE.Group(); chunk.name = `roofGarden-${side > 0 ? 'near' : 'far'}-${arc}`;
    chunksBuilt++;
    chunk.userData.noOcc = true; chunk.userData.ringNative = true; sides[side].add(chunk);
    const beds = gardens.flatMap(g => g.beds), hedgeRows = gardens.flatMap(g => g.hedges);
    const wallMesh = makeBatch(chunk, unitBox, mats.planter, beds.length * 4, 'stone-planter-walls', true, true);
    const trimMesh = makeBatch(chunk, unitBox, mats.trim, beds.length * 4, 'stone-planter-cap', false, true);
    const soilMesh = makeBatch(chunk, unitBox, mats.soil, beds.length, 'dark-planter-soil', false, false);
    const leafMesh = makeBatch(chunk, hedgeGeo, mats.hedge, hedgeRows.length, 'rounded-hedge-clusters', true, true);
    let wi = 0, si = 0;
    for (let bi = 0; bi < beds.length; bi++) {
      const bed = beds[bi];
      const hw = bed.w / 2, hd = bed.d / 2, t = bed.wallW, rh = bed.rimH, capH = 0.026;
      const edgeRows = [
        [bed.x, bed.z - hd + t / 2, bed.w, t, rh],
        [bed.x, bed.z + hd - t / 2, bed.w, t, rh],
        [bed.x - hw + t / 2, bed.z, t, Math.max(0.02, bed.d - 2 * t), rh],
        [bed.x + hw - t / 2, bed.z, t, Math.max(0.02, bed.d - 2 * t), rh],
      ];
      for (const [x, z, sx, sz, sy] of edgeRows) {
        putMatrix(wallMesh, wi, x, bed.y + sy / 2, z, sx, sy, sz); wi++;
      }
      for (const [x, z, sx, sz] of edgeRows.map(([x, z, sx, sz]) => [x, z, sx, sz === t ? t + 0.045 : sz])) {
        putMatrix(trimMesh, si, x, bed.y + rh - capH / 2, z, sx, capH, sz); si++;
      }
      putMatrix(soilMesh, bi, bed.x, bed.y + 0.025, bed.z, Math.max(0.02, bed.w - 2 * t - 0.025), 0.035, Math.max(0.02, bed.d - 2 * t - 0.025));
    }
    if (wallMesh) wallMesh.instanceMatrix.needsUpdate = true;
    if (trimMesh) trimMesh.instanceMatrix.needsUpdate = true;
    if (soilMesh) soilMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < hedgeRows.length; i++) {
      const h = hedgeRows[i];
      putMatrix(leafMesh, i, h.x, h.y, h.z, h.sx, h.sy, h.sz, h.rotation);
      instanceColor.setHex(h.color); leafMesh.setColorAt(i, instanceColor);
    }
    if (leafMesh) {
      leafMesh.instanceMatrix.needsUpdate = true;
      if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
    }
  }

  function blockersNear(x, z, radius = 24) {
    return disposed.value ? [] : blockersByCell(x, z, radius);
  }
  function stats() {
    return { sites: sites.length, gardens: plan.gardens.length, beds: plan.beds, hedges: plan.hedges, flowerPockets: plan.flowers.length, blockers: plan.blockers.length, chunks: chunksBuilt, drawCalls: meshes.length, lite: plan.lite };
  }
  function dispose() {
    if (disposed.value) return;
    disposed.value = true;
    for (const mesh of meshes) { mesh.parent?.remove(mesh); mesh.dispose?.(); }
    for (const side of [sides[1], sides[-1]]) { side.clear?.(); group.remove(side); }
    for (const geometry of ownedGeometries) geometry.dispose();
    for (const material of ownedMaterials) material.dispose();
    blockersByCell.clear?.(); meshes.length = 0; ownedGeometries.length = 0; ownedMaterials.length = 0;
  }
  group.userData.kind = 'roof-gardens'; group.userData.stats = stats; group.userData.dispose = dispose;
  return { group, sides, plan, stats, blockersNear, dispose };
}
