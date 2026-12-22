// Grain Gardens' central lake, wetland banks, and water-side crossing.
// All query coordinates and authored geometry use the flat habitat strip
// (x around the ring, y up, z across the valley).
import { RING_C } from './homes-catalog.js';

const TAU = Math.PI * 2;
const LAKE_CX = RING_C / 6;
const BRIDGE_X = LAKE_CX + 18;
const OUTER_SEGMENTS = 160;
const INNER_SEGMENTS = 96;
const WATER_Y = 0.06;
const BRIDGE_Y = 0.13;
const BANK_CLEARANCE = 9.5;
const WATER_TEX_SCALE = 0.16;

const outerPoint = (angle, scale = 1) => {
  const c = Math.cos(angle), s = Math.sin(angle);
  const uneven = 1 + 0.035 * Math.sin(2 * angle) + 0.018 * Math.sin(4 * angle);
  const rx = (65 - 17 * c) * uneven;
  const rz = 30 * (1 + 0.035 * Math.sin(2 * angle));
  return [BRIDGE_X + rx * c * scale, rz * s * scale];
};

const islandPoint = (angle, scale = 1) => {
  const c = Math.cos(angle), s = Math.sin(angle);
  const rx = 10.3 * (1 + 0.06 * Math.sin(3 * angle));
  const rz = 7.2 * (1 + 0.04 * Math.cos(3 * angle));
  return [BRIDGE_X + rx * c * scale, rz * s * scale];
};

const OUTER = Array.from({ length: OUTER_SEGMENTS }, (_, i) => outerPoint(i * TAU / OUTER_SEGMENTS));
const ISLAND = Array.from({ length: INNER_SEGMENTS }, (_, i) => islandPoint(i * TAU / INNER_SEGMENTS));

const wrapNearLake = x => x + Math.round((LAKE_CX - x) / RING_C) * RING_C;

function pointInPolygon(x, z, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i], [xj, zj] = polygon[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function distanceToPolygon(x, z, polygon) {
  let best = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
    best = Math.min(best, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz));
  }
  return best;
}

const STREAM_XS = [171, 258];
function edgeZAtX(x, side) {
  const hits = [];
  for (let i = 0; i < OUTER.length; i++) {
    const a = OUTER[i], b = OUTER[(i + 1) % OUTER.length];
    if ((a[0] <= x && x <= b[0]) || (b[0] <= x && x <= a[0])) {
      const dx = b[0] - a[0];
      if (Math.abs(dx) > 1e-8) hits.push(a[1] + (b[1] - a[1]) * ((x - a[0]) / dx));
    }
  }
  const z = side > 0 ? Math.max(...hits) : Math.min(...hits);
  return Number.isFinite(z) ? z : side * 18;
}

function streamPath(x0, side, branch) {
  const start = edgeZAtX(x0, side);
  const distance = 54 - Math.abs(start);
  const out = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const z = side * (Math.abs(start) + distance * t);
    const x = x0 + branch * 1.9 * Math.sin(Math.PI * t) + 0.6 * Math.sin(2 * Math.PI * t);
    out.push({ x, z, t });
  }
  return out;
}

const STREAMS = STREAM_XS.flatMap((x, i) => [1, -1].map(side => ({
  side,
  x0: x,
  width: 2.7,
  points: streamPath(x, side, i === 0 ? 1 : -1),
})));

function distanceToStream(x, z, stream) {
  let best = Infinity, bestT = 0;
  for (let i = 0; i + 1 < stream.points.length; i++) {
    const a = stream.points[i], b = stream.points[i + 1], dx = b.x - a.x, dz = b.z - a.z;
    const l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
    const d = Math.hypot(x - a.x - t * dx, z - a.z - t * dz);
    if (d < best) { best = d; bestT = a.t + (b.t - a.t) * t; }
  }
  return { distance: best, t: bestT };
}

const onBridge = (x, z) => Math.abs(x - BRIDGE_X) <= 3.25 && Math.abs(z) >= 6.8 && Math.abs(z) <= 31.5;

function streamWaterY(z) {
  const az = Math.abs(z);
  if (az <= 47.5) return WATER_Y;
  if (az >= 51.4) return -0.55;
  return WATER_Y + (-0.55 - WATER_Y) * ((az - 47.5) / (51.4 - 47.5));
}

function streamXAtZ(stream, z) {
  let best = stream.points[0], delta = Infinity;
  for (const point of stream.points) {
    const d = Math.abs(point.z - z);
    if (d < delta) { best = point; delta = d; }
  }
  return best.x;
}

const onStreamBridge = (x, z) => STREAMS.some(stream =>
  Math.abs(z - stream.side * 49.5) <= 2.5 && Math.abs(x - streamXAtZ(stream, stream.side * 49.5)) <= 4.2);

/** True over the lake's water and its narrow outlet streams (including beneath the crossing). */
export function lakeContains(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const px = wrapNearLake(x);
  if (px < 140 || px > 280 || Math.abs(z) > 58) return false;
  const inLake = pointInPolygon(px, z, OUTER) && !pointInPolygon(px, z, ISLAND);
  if (inLake) return true;
  return STREAMS.some(stream => distanceToStream(px, z, stream).distance <= stream.width / 2);
}

/** Plant/building exclusion for the lake, island, shore path, bridge, and connected outlets. */
export function waterwayClearance(x, z, padding = 0) {
  if (![x, z, padding].every(Number.isFinite)) return false;
  const px = wrapNearLake(x), pad = Math.max(0, padding);
  if (px < 135 - pad || px > 285 + pad || Math.abs(z) > 64 + pad) return false;
  if (pointInPolygon(px, z, OUTER) || distanceToPolygon(px, z, OUTER) <= BANK_CLEARANCE + pad) return true;
  if (onBridge(px, z)) return true;
  return STREAMS.some(stream => distanceToStream(px, z, stream).distance <= stream.width / 2 + BANK_CLEARANCE * 0.45 + pad);
}

/** Walkable shallow basin bed; the existing spoke crossing stays dry and raised. */
export function waterwaySurface(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  const px = wrapNearLake(x);
  if (px < 140 || px > 280 || Math.abs(z) > 58) return null;
  if (onStreamBridge(px, z)) return 0.04;
  if (pointInPolygon(px, z, ISLAND)) return 0;
  if (onBridge(px, z)) return BRIDGE_Y;
  if (pointInPolygon(px, z, OUTER)) {
    if (!lakeContains(px, z)) return 0;
    const shoreDistance = distanceToPolygon(px, z, OUTER);
    return -0.32 - Math.min(0.28, shoreDistance * 0.025);
  }
  for (const stream of STREAMS) {
    const hit = distanceToStream(px, z, stream);
    if (hit.distance <= stream.width / 2) return streamWaterY(z) - 0.34;
  }
  return null;
}

function triangle(out, a, b, c) {
  const dz1 = b[2] - a[2], dx1 = b[0] - a[0];
  const dz2 = c[2] - a[2], dx2 = c[0] - a[0];
  const ny = dz1 * dx2 - dx1 * dz2;
  if (ny < 0) [b, c] = [c, b];
  out.push(...a, ...b, ...c);
}

function pushQuad(out, a, b, c, d) {
  triangle(out, a, b, c); triangle(out, a, c, d);
}

const vert = (x, y, z) => [x, y, z];
const uvFor = (x, z) => [x * WATER_TEX_SCALE, z * WATER_TEX_SCALE];

function geometryFrom(THREE, positions, withUv = false) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (withUv) {
    const uv = [];
    for (let i = 0; i < positions.length; i += 3) uv.push(...uvFor(positions[i], positions[i + 2]));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  }
  geometry.computeVertexNormals?.(); geometry.computeBoundingSphere?.();
  return geometry;
}

function appendBox(out, x0, y0, z0, x1, y1, z1) {
  const p000 = vert(x0, y0, z0), p001 = vert(x0, y0, z1), p010 = vert(x0, y1, z0), p011 = vert(x0, y1, z1);
  const p100 = vert(x1, y0, z0), p101 = vert(x1, y0, z1), p110 = vert(x1, y1, z0), p111 = vert(x1, y1, z1);
  pushQuad(out, p000, p001, p011, p010); pushQuad(out, p100, p110, p111, p101);
  pushQuad(out, p000, p010, p110, p100); pushQuad(out, p001, p101, p111, p011);
  pushQuad(out, p000, p100, p101, p001); pushQuad(out, p010, p011, p111, p110);
}

function contourRing(out, innerFn, outerFn, yInner, yOuter, angularSteps = OUTER_SEGMENTS, radialSteps = 4, angleStart = 0, angleEnd = TAU) {
  const angularCount = Math.max(2, Math.ceil(angularSteps * (angleEnd - angleStart) / TAU));
  const angleAt = i => angleStart + (angleEnd - angleStart) * i / angularCount;
  for (let a = 0; a < angularCount; a++) {
    const a0 = angleAt(a), a1 = angleAt(a + 1);
    for (let r = 0; r < radialSteps; r++) {
      const t0 = r / radialSteps, t1 = (r + 1) / radialSteps;
      const point = (angle, t, y) => {
        const i = innerFn(angle), o = outerFn(angle);
        return vert(i[0] + (o[0] - i[0]) * t, y, i[1] + (o[1] - i[1]) * t);
      };
      pushQuad(out,
        point(a0, t0, yInner + (yOuter - yInner) * t0),
        point(a0, t1, yInner + (yOuter - yInner) * t1),
        point(a1, t1, yInner + (yOuter - yInner) * t1),
        point(a1, t0, yInner + (yOuter - yInner) * t0));
    }
  }
}

function buildLakeSurface() {
  const positions = [], radialSteps = 22;
  const angleAt = i => i * TAU / OUTER_SEGMENTS;
  for (let a = 0; a < OUTER_SEGMENTS; a++) {
    const a0 = angleAt(a), a1 = angleAt(a + 1);
    for (let r = 0; r < radialSteps; r++) {
      const t0 = r / radialSteps, t1 = (r + 1) / radialSteps;
      const point = (angle, t) => {
        const inner = islandPoint(angle), outer = outerPoint(angle);
        return vert(inner[0] + (outer[0] - inner[0]) * t, WATER_Y, inner[1] + (outer[1] - inner[1]) * t);
      };
      pushQuad(positions, point(a0, t0), point(a0, t1), point(a1, t1), point(a1, t0));
    }
  }
  return positions;
}

function buildIsland() {
  const positions = [], center = vert(BRIDGE_X, 0.015, 0);
  for (let i = 0; i < ISLAND.length; i++) {
    const a = ISLAND[i], b = ISLAND[(i + 1) % ISLAND.length];
    triangle(positions, center, vert(a[0], 0.015, a[1]), vert(b[0], 0.015, b[1]));
  }
  return positions;
}

function buildStreamSurface(stream) {
  const positions = [], half = stream.width / 2;
  for (let i = 0; i + 1 < stream.points.length; i++) {
    const a = stream.points[i], b = stream.points[i + 1], dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1, nx = -dz / len, nz = dx / len;
    const yA = streamWaterY(a.z), yB = streamWaterY(b.z);
    const aL = vert(a.x + nx * half, yA, a.z + nz * half), aR = vert(a.x - nx * half, yA, a.z - nz * half);
    const bL = vert(b.x + nx * half, yB, b.z + nz * half), bR = vert(b.x - nx * half, yB, b.z - nz * half);
    pushQuad(positions, aL, bL, bR, aR);
  }
  return positions;
}

function buildStreamBanks(stream) {
  const positions = [], half = stream.width / 2, outer = half + 1.8;
  for (let i = 0; i + 1 < stream.points.length; i++) {
    const a = stream.points[i], b = stream.points[i + 1], dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1, nx = -dz / len, nz = dx / len;
    const ya = streamWaterY(a.z), yb = streamWaterY(b.z);
    for (const side of [-1, 1]) {
      const a0 = vert(a.x + nx * side * half, ya, a.z + nz * side * half);
      const a1 = vert(a.x + nx * side * outer, 0, a.z + nz * side * outer);
      const b0 = vert(b.x + nx * side * half, yb, b.z + nz * side * half);
      const b1 = vert(b.x + nx * side * outer, 0, b.z + nz * side * outer);
      pushQuad(positions, a0, a1, b1, b0);
    }
  }
  return positions;
}

function makeReeds() {
  const out = []; let seed = 0x51a7e;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const addClump = (x, z, count, scale = 1) => {
    for (let i = 0; i < count; i++) {
      const a = rnd() * TAU, h = (0.65 + rnd() * 0.7) * scale, lean = 0.12 + rnd() * 0.42;
      const bx = x + Math.cos(a) * rnd() * 0.55, bz = z + Math.sin(a) * rnd() * 0.55;
      const tx = bx + Math.cos(a + 0.7) * lean, tz = bz + Math.sin(a + 0.7) * lean;
      const wx = Math.cos(a + Math.PI / 2) * (0.07 + rnd() * 0.05), wz = Math.sin(a + Math.PI / 2) * (0.07 + rnd() * 0.05);
      const base = vert(bx, 0.015, bz), tip = vert(tx, h, tz), left = vert(bx + wx, h * 0.45, bz + wz), right = vert(bx - wx, h * 0.45, bz - wz);
      pushQuad(out, base, left, tip, right);
    }
  };
  for (let i = 0; i < 72; i++) {
    const angle = i * TAU / 72 + (rnd() - 0.5) * 0.025;
    if (Math.abs(Math.cos(angle)) < 0.20) continue; // keep bridge approaches open at both shores
    const p = outerPoint(angle, 1.025), tangent = (rnd() - 0.5) * 2.4;
    addClump(p[0] - Math.sin(angle) * tangent, p[1] + Math.cos(angle) * tangent, 3 + Math.floor(rnd() * 3));
  }
  // A few low grasses soften the island edge while keeping the lift pad clear.
  for (let i = 0; i < 24; i++) {
    const angle = i * TAU / 24 + 0.08;
    if (Math.abs(Math.cos(angle)) < 0.35) continue;
    const p = islandPoint(angle, 0.96);
    addClump(p[0], p[1], 2 + Math.floor(rnd() * 2), 0.72);
  }
  return out;
}

function makeRipples(THREE, canvasTex) {
  if (typeof canvasTex !== 'function') return null;
  const tex = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#39838a'; ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 0.25; ctx.fillStyle = '#286e78';
    for (let i = 0; i < 14; i++) {
      const x = (i * 37) % w, y = (i * 61) % h;
      ctx.beginPath(); ctx.ellipse?.(x, y, 30 + i % 4 * 8, 6 + i % 3 * 2, -0.2, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 0.7; ctx.strokeStyle = '#b8e0d0'; ctx.lineWidth = 2.2;
    for (let i = 0; i < 12; i++) {
      const y = 10 + i * 21;
      ctx.beginPath(); ctx.moveTo(-8, y);
      for (let x = 0; x <= w + 8; x += 32) ctx.quadraticCurveTo(x + 8, y + Math.sin((x + i * 29) * 0.035) * 5, x + 20, y + Math.cos((x + i * 17) * 0.025) * 4);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
  if (THREE.RepeatWrapping !== undefined) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (tex.repeat?.set) tex.repeat.set(1, 1);
  return tex;
}

function colorMaterial(THREE, color, options = {}) {
  const { physical, ...params } = options;
  const Ctor = physical && THREE.MeshPhysicalMaterial ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  return new Ctor({ color, roughness: 0.82, metalness: 0, side: THREE.DoubleSide, ...params });
}

/** Build the Grain Gardens lake, bank, shore path and dry crosswalk. */
export function createWaterways({ THREE, frameAt, bendGeometry, canvasTex, materials = {} } = {}) {
  if (!THREE) throw new TypeError('createWaterways requires THREE');
  const group = new THREE.Group(); group.name = 'grainGardensWaterways';
  const ownedGeometries = [], ownedMaterials = [], ownedTextures = [];
  const blockers = [];
  let disposed = false, elapsed = 0;
  const ownMaterial = material => { ownedMaterials.push(material); return material; };
  const ownTexture = tex => { if (tex) ownedTextures.push(tex); return tex; };
  const waterTex = ownTexture(makeRipples(THREE, canvasTex));
  let waterMat;
  if (materials.water?.clone) {
    waterMat = materials.water.clone();
    // keep the shared water's ripple normals; tint deeper and damp the room reflection so it reads as water, not chrome
    waterMat.color?.set?.(0x174f5a);
    waterMat.roughness = 0.14; waterMat.metalness = 0; waterMat.clearcoat = 0.9; waterMat.clearcoatRoughness = 0.02; waterMat.envMapIntensity = 0.3;
    waterMat.map = null;
    waterMat.side = THREE.DoubleSide;
  } else {
    waterMat = colorMaterial(THREE, 0x39838a, { physical: true, roughness: 0.23, metalness: 0.08, clearcoat: 0.65, map: waterTex, side: THREE.DoubleSide });
  }
  ownMaterial(waterMat);
  const bankMat = ownMaterial(colorMaterial(THREE, 0x617457));
  const siltMat = ownMaterial(colorMaterial(THREE, 0x9b9a78, { roughness: 1 }));
  const pathMat = ownMaterial(colorMaterial(THREE, 0xa18e70, { roughness: 0.94 }));
  const islandMat = ownMaterial(colorMaterial(THREE, 0x607c4c));
  const plazaMat = ownMaterial(colorMaterial(THREE, 0xc1ad8c, { roughness: 0.9 }));
  const reedMat = ownMaterial(colorMaterial(THREE, 0x556d43, { side: THREE.DoubleSide, roughness: 0.94 }));
  const bridgeMat = ownMaterial(colorMaterial(THREE, 0x876a4e, { roughness: 0.82 }));
  const railMat = ownMaterial(colorMaterial(THREE, 0x52645d, { roughness: 0.58, metalness: 0.18 }));

  function addMesh(name, positions, material, uv = false, options = {}) {
    if (!positions.length) return null;
    const geometry = geometryFrom(THREE, positions, uv); ownedGeometries.push(geometry);
    if (options.bend !== false && typeof bendGeometry === 'function') {
      bendGeometry(geometry);
    }
    const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.userData.noOcc = true;
    if (options.bend !== false && typeof bendGeometry === 'function') mesh.userData.ringNative = true;
    else if (options.bend === false) mesh.userData.ringNative = true;
    mesh.castShadow = !!options.castShadow; mesh.receiveShadow = options.receiveShadow ?? true;
    group.add(mesh); return mesh;
  }

  addMesh('lakeWater', buildLakeSurface(), waterMat, true);
  const streamPositions = [];
  for (const stream of STREAMS) streamPositions.push(...buildStreamSurface(stream));
  const streamMesh = addMesh('lakeOutlets', streamPositions, waterMat, true);
  if (streamMesh) streamMesh.renderOrder = 2;

  const silt = [];
  contourRing(silt, a => outerPoint(a), a => outerPoint(a, 1.025), WATER_Y - 0.015, WATER_Y + 0.015, OUTER_SEGMENTS, 2);
  addMesh('irregularSiltShore', silt, siltMat, false);
  const bank = [];
  contourRing(bank, a => outerPoint(a, 1.025), a => outerPoint(a, 1.12), WATER_Y + 0.01, 0.035, OUTER_SEGMENTS, 4);
  addMesh('slopedWetlandBanks', bank, bankMat, false, { receiveShadow: true });
  const streamBanks = [];
  for (const stream of STREAMS) streamBanks.push(...buildStreamBanks(stream));
  addMesh('outletStreamBanks', streamBanks, bankMat, false);

  const trail = [];
  for (const [a0, a1] of [[0.22 * Math.PI, 0.78 * Math.PI], [1.22 * Math.PI, 1.78 * Math.PI]]) {
    contourRing(trail, a => outerPoint(a, 1.12), a => outerPoint(a, 1.17), 0.04, 0.055, OUTER_SEGMENTS, 1, a0, a1);
  }
  addMesh('shadedShoreWalk', trail, pathMat, false);
  addMesh('liftIslandGreen', buildIsland(), islandMat, false);

  // Small circular plaza leaves the existing spoke-lift pad centered and easy to reach.
  const plaza = [];
  const plazaSteps = 48, plazaR = 4.0;
  for (let i = 0; i < plazaSteps; i++) {
    const a0 = i * TAU / plazaSteps, a1 = (i + 1) * TAU / plazaSteps;
    triangle(plaza, vert(BRIDGE_X, 0.055, 0), vert(BRIDGE_X + Math.cos(a0) * plazaR, 0.055, Math.sin(a0) * plazaR), vert(BRIDGE_X + Math.cos(a1) * plazaR, 0.055, Math.sin(a1) * plazaR));
  }
  addMesh('spokeLiftPlaza', plaza, plazaMat, false);

  addMesh('reedsAndIslandGrasses', makeReeds(), reedMat, false, { castShadow: true, receiveShadow: false });

  // Timber deck matches the existing crosswalk while standing slightly above the wet basin.
  const bridge = [], halfWidth = 3.25, zMin = -31.5, zMax = 31.5, slice = 2.0;
  for (const [spanStart, spanEnd] of [[zMin, -6.8], [6.8, zMax]]) {
    for (let z = spanStart; z < spanEnd; z += slice) {
      const z1 = Math.min(spanEnd, z + slice);
      for (let x = BRIDGE_X - halfWidth; x < BRIDGE_X + halfWidth; x += 2.0) {
        const x1 = Math.min(BRIDGE_X + halfWidth, x + 2.0);
        appendBox(bridge, x, -0.18, z, x1, BRIDGE_Y, z1);
      }
    }
  }
  addMesh('lakeCrossingDeck', bridge, bridgeMat, false, { castShadow: true });

  const bridgeRails = [];
  for (const side of [-1, 1]) {
    const railX = BRIDGE_X + side * 2.95;
    for (let z = -28; z < 28; z += 2.6) {
      if (z < 8 && z + 2.6 > -8) continue;
      appendBox(bridgeRails, railX - 0.1, 0.16, z, railX + 0.1, 0.94, Math.min(28, z + 0.14));
      appendBox(bridgeRails, railX - 0.08, 0.82, z, railX + 0.08, 0.96, Math.min(28, z + 2.6));
    }
  }
  addMesh('crossingRails', bridgeRails, railMat, false, { castShadow: true });
  for (const side of [-1, 1]) {
    const x = BRIDGE_X + side * 2.95;
    blockers.push({ s: [x, -28, x, -8], r: 0.12, y: 0.78, minY: 0.12, maxY: 1.05 });
    blockers.push({ s: [x, 8, x, 28], r: 0.12, y: 0.78, minY: 0.12, maxY: 1.05 });
  }

  // Dry crossings keep each small outlet continuous beneath the existing bank promenade.
  const streamCrossings = [];
  for (const stream of STREAMS) for (const side of [-1, 1]) {
    const x = streamXAtZ(stream, side * 49.5);
    for (let x0 = x - 4.2; x0 < x + 4.2; x0 += 1.8) {
      appendBox(streamCrossings, x0, -0.02, side * 49.5 - 2.5, Math.min(x + 4.2, x0 + 1.8), 0.04, side * 49.5 + 2.5);
    }
  }
  addMesh('outletCrosswalkBridges', streamCrossings, bridgeMat, false, { castShadow: true });

  const lakeOutline = OUTER.map(([x, z]) => [x, z]);
  group.userData.lakeOutline = lakeOutline;
  group.userData.lakeCenter = { x: LAKE_CX, z: 0 };
  group.userData.bridge = { x: BRIDGE_X, z0: zMin, z1: zMax, width: halfWidth * 2, y: BRIDGE_Y };

  let rippleOffset = 0;
  function update(dt = 0, t) {
    if (disposed) return;
    const delta = Number.isFinite(dt) ? Math.max(0, dt) : 0; elapsed += delta;
    const time = Number.isFinite(t) ? t : elapsed;
    if (waterTex?.offset) {
      waterTex.offset.x = ((time * 0.012) % 1 + 1) % 1;
      waterTex.offset.y = ((time * 0.004) % 1 + 1) % 1;
      rippleOffset = waterTex.offset.x;
    } else rippleOffset = (rippleOffset + delta * 0.012) % 1;
  }

  function stats() {
    return { lakeCenterX: LAKE_CX, bridgeX: BRIDGE_X, lakeSegments: OUTER_SEGMENTS, streamCount: STREAMS.length, reedTriangles: Math.round((group.children.find(c => c.name === 'reedsAndIslandGrasses')?.geometry?.attributes?.position?.count || 0) / 3), rippleOffset };
  }

  function dispose() {
    if (disposed) return; disposed = true;
    for (const geometry of ownedGeometries) geometry.dispose?.();
    for (const material of ownedMaterials) material.dispose?.();
    for (const texture of ownedTextures) texture.dispose?.();
    group.clear?.();
  }

  update(0, 0);
  return { group, blockers, update, stats, dispose };
}
