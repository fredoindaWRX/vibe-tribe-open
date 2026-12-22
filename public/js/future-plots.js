// Small, unoccupied development pads beside the river promenade. These are
// scenery only: they do not create businesses, rooms, or purchasable lots.
import { RING_C } from './homes-catalog.js';
import { HABITAT_SECTORS, routeClearance } from './habitat-routes.js';

const BANK_Z = 49.5;
const PAD_SIDE = 5.2;
const PAD_TOP = 0.07;
const PAVER_TOP = 0.075;
const mod = (v, n) => ((v % n) + n) % n;
const signedX = x => { const v = mod(x, RING_C); return v > RING_C / 2 ? v - RING_C : v; };
const isExcluded = (plot, excluded) => !!excluded?.has?.(plot.id);
const wrappedDelta = (from, to) => {
  let d = mod(to - from + RING_C / 2, RING_C) - RING_C / 2;
  return d === -RING_C / 2 ? RING_C / 2 : d;
};
const SECTOR_OFFSETS = Object.freeze([
  Object.freeze([82, 130, 178]), Object.freeze([78, 128, 178]),
  Object.freeze([78, 128, 178]), Object.freeze([78, 128, 178]),
  Object.freeze([78, 128, 178]), Object.freeze([78, 104, 132]),
]);
export const FUTURE_PLOT_SEED = 0x4c545242;
let plotRngState = FUTURE_PLOT_SEED;
const plotRandom = () => {
  plotRngState = (plotRngState * 1664525 + 1013904223) >>> 0;
  return plotRngState / 4294967296;
};
const THEMES = Object.freeze([
  Object.freeze({ name: 'sage', frame: 0x536b5e, canopy: 0x9bad84 }),
  Object.freeze({ name: 'copper', frame: 0x765846, canopy: 0xc2946e }),
  Object.freeze({ name: 'slate', frame: 0x52646c, canopy: 0x8fa9ad }),
]);

function nearestConnector(x, doorZ) {
  const side = Math.sign(doorZ) || 1;
  let target = { x, z: side * BANK_Z };
  let best = Math.abs(target.z - doorZ);
  for (let i = 1; i < HABITAT_SECTORS.length; i++) {
    const crossX = HABITAT_SECTORS[i].x + 18;
    const dx = wrappedDelta(x, crossX), d = Math.abs(dx);
    if (d < best) { target = { x: x + dx, z: Math.max(-BANK_Z, Math.min(BANK_Z, doorZ)) }; best = d; }
  }
  return Object.freeze({ x: target.x, z: target.z, length: best, kind: best === Math.abs(side * BANK_Z - doorZ) ? 'river-promenade' : 'valley-crosswalk' });
}

const plots = [];
for (let i = 0; i < HABITAT_SECTORS.length; i++) for (let j = 0; j < 3; j++) {
  const sector = HABITAT_SECTORS[i], w = 7.4 + plotRandom();
  const d = PAD_SIDE + (plotRandom() < 0.5 ? 0 : 0.4);
  const side = (i + j) % 2 === 0 ? 1 : -1;
  const x = mod(sector.x + SECTOR_OFFSETS[i][j] + (plotRandom() - 0.5) * 9, RING_C);
  const z = side * (45.1 + (plotRandom() - 0.5) * 0.4);
  const door = Object.freeze({ x, z: side * (Math.abs(z) + d / 2) });
  const connector = nearestConnector(x, door.z);
  plots.push(Object.freeze({
    id: `future-${i + 1}-${j + 1}`, sector: sector.name, x, z, w, d, y: 0,
    side, theme: THEMES[Math.floor(plotRandom() * THEMES.length)].name, label: 'COMING SOON',
    door, connector,
  }));
}

export const FUTURE_PLOTS = Object.freeze(plots);

function pointToSegmentDistance(px, pz, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / l2));
  return Math.hypot(px - a.x - t * dx, pz - a.z - t * dz);
}

export function futurePlotClearance(x, z, padding = 0, excludedPlots = null) {
  if (![x, z, padding].every(Number.isFinite)) return false;
  const pad = Math.max(0, padding), px = mod(x, RING_C);
  for (const plot of FUTURE_PLOTS) {
    if (isExcluded(plot, excludedPlots)) continue;
    const dx = Math.abs(wrappedDelta(plot.x, px)), dz = Math.abs(z - plot.z);
    // Rectangular pad expanded by the caller's footprint radius.
    const rx = Math.max(0, dx - plot.w / 2), rz = Math.max(0, dz - plot.d / 2);
    if (Math.hypot(rx, rz) <= pad + 1e-7) return true;
    // Connector clearance includes its full 2.4m paver width.
    const end = plot.connector;
    const midpoint = (plot.door.x + end.x) / 2;
    const nearX = px + Math.round((midpoint - px) / RING_C) * RING_C;
    const a = { x: plot.door.x, z: plot.door.z }, b = { x: end.x, z: end.z };
    if (pointToSegmentDistance(nearX, z, a, b) <= 1.2 + pad) return true;
  }
  return false;
}

export function futurePlotSurface(x, z, excludedPlots = null) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  const px = mod(x, RING_C);
  for (const plot of FUTURE_PLOTS) {
    if (isExcluded(plot, excludedPlots)) continue;
    const dx = Math.abs(wrappedDelta(plot.x, px)), dz = Math.abs(z - plot.z);
    if (dx <= plot.w / 2 && dz <= plot.d / 2) return PAD_TOP;
    const end = plot.connector, mid = (plot.door.x + end.x) / 2;
    const nearX = px + Math.round((mid - px) / RING_C) * RING_C;
    if (pointToSegmentDistance(nearX, z,
      { x: plot.door.x, z: plot.door.z }, { x: end.x, z: end.z }) <= 1.2 + 1e-7) return PAVER_TOP;
  }
  return null;
}

function addBox(list, THREE, w, h, d, x, y, z, ry = 0) {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (ry) geo.rotateY(ry);
  geo.translate(x, y, z); list.push(geo); return geo;
}

function addSegmentBox(list, THREE, a, b, width, height, y) {
  const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
  if (length < 0.02) return;
  const angle = Math.atan2(-dz, dx);
  addBox(list, THREE, length, height, width, (a.x + b.x) / 2, y, (a.z + b.z) / 2, angle);
  return { dx, dz, length, angle };
}

function addBatch(THREE, group, geos, material, merge, name, { castShadow = false } = {}) {
  if (!geos.length) return;
  let geometry = null;
  try { if (typeof merge === 'function') geometry = merge(geos); } catch {}
  if (geometry) geos.forEach(g => g.dispose());
  else if (geos.length === 1) geometry = geos[0];
  if (geometry) {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.castShadow = castShadow;
    mesh.receiveShadow = true; mesh.userData.noOcc = true; group.add(mesh); return;
  }
  geos.forEach((g, i) => {
    const mesh = new THREE.Mesh(g, material); mesh.name = `${name}-${i}`;
    mesh.castShadow = castShadow; mesh.receiveShadow = true; mesh.userData.noOcc = true; group.add(mesh);
  });
}

function makeSignTexture(canvasTex) {
  if (typeof canvasTex !== 'function') return null;
  return canvasTex(512, 160, (c, W, H) => {
    c.fillStyle = '#18232a'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#d3a46f'; c.fillRect(0, 0, 10, H);
    c.strokeStyle = 'rgba(232,225,210,.28)'; c.lineWidth = 3; c.strokeRect(16, 12, W - 30, H - 24);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#f5f1e8'; c.font = '700 58px Inter, system-ui, sans-serif'; c.fillText('COMING SOON', W / 2 + 5, H * 0.43);
    c.fillStyle = '#b7c9c0'; c.font = '500 23px Inter, system-ui, sans-serif'; c.fillText('SPACE FOR A NEW NEIGHBOR', W / 2 + 5, H * 0.78);
  });
}

export function createFuturePlots({ THREE, ST = {}, canvasTex, merge, frameAt, excludedPlots = null } = {}) {
  if (!THREE) throw new TypeError('createFuturePlots requires THREE');
  const group = new THREE.Group(); group.name = 'futureDevelopmentPads';
  const ownedMaterials = [], ownedTextures = [];
  const ownMaterial = material => { ownedMaterials.push(material); return material; };
  const deck = ST.deck || ownMaterial(new THREE.MeshStandardMaterial({ color: 0x807a6d, roughness: 0.9 }));
  const frame = ST.frame || ownMaterial(new THREE.MeshStandardMaterial({ color: 0x52636a, roughness: 0.55, metalness: 0.28 }));
  const planterMat = ST.hullDark || ownMaterial(new THREE.MeshStandardMaterial({ color: 0x41484a, roughness: 0.9 }));
  const leafMat = ownMaterial(new THREE.MeshStandardMaterial({ color: 0x66805d, roughness: 0.96 }));
  const themeMats = Object.fromEntries(THEMES.map(t => [t.name, ownMaterial(new THREE.MeshStandardMaterial({ color: t.canopy, roughness: 0.7, metalness: 0.12 }))]));
  const padGeos = [], pathGeos = [], accentGeos = [], frameGeos = [], planterGeos = [], foliageGeos = [];
  const canopyGeos = Object.fromEntries(THEMES.map(t => [t.name, []]));
  const signPositions = [], signUvs = [], blockers = [];
  const visiblePlotIds = [];

  const signTexture = makeSignTexture(canvasTex);
  if (signTexture) ownedTextures.push(signTexture);
  const signMaterial = signTexture ? ownMaterial(new THREE.MeshBasicMaterial({ map: signTexture, side: THREE.FrontSide, toneMapped: false })) : frame;

  for (let pIndex = 0; pIndex < FUTURE_PLOTS.length; pIndex++) {
    const p = FUTURE_PLOTS[pIndex];
    if (isExcluded(p, excludedPlots)) continue;
    const theme = THEMES.find(t => t.name === p.theme);
    if (routeClearance(p.x, p.z, Math.max(p.w, p.d) / 2)) continue;
    visiblePlotIds.push(p.id);
    const frontZ = p.door.z, side = p.side;
    // Low foundation pad, a narrow threshold and a restrained perimeter accent.
    addBox(padGeos, THREE, p.w, 0.12, p.d, p.x, 0.01, p.z);
    addBox(accentGeos, THREE, p.w - 0.25, 0.035, 0.08, p.x, 0.09, p.z - side * (p.d / 2 - 0.14));
    addBox(accentGeos, THREE, p.w - 0.25, 0.035, 0.08, p.x, 0.09, p.z + side * (p.d / 2 - 0.14));
    addBox(accentGeos, THREE, 0.08, 0.035, p.d - 0.25, p.x - p.w / 2 + 0.14, 0.09, p.z);
    addBox(accentGeos, THREE, 0.08, 0.035, p.d - 0.25, p.x + p.w / 2 - 0.14, 0.09, p.z);

    // Front door arch: the frame is open on the side facing the valley.
    const postX = 1.62, doorZ = frontZ + side * 0.12;
    addBox(frameGeos, THREE, 0.18, 2.65, 0.18, p.x - postX, 1.34, doorZ);
    addBox(frameGeos, THREE, 0.18, 2.65, 0.18, p.x + postX, 1.34, doorZ);
    addBox(frameGeos, THREE, 3.45, 0.22, 0.22, p.x, 2.68, doorZ);

    // Each theme has a distinct but small entrance gesture.
    if (p.theme === 'sage') {
      addBox(canopyGeos[p.theme], THREE, 4.5, 0.13, 1.45, p.x, 2.78, doorZ + side * 0.55);
    } else if (p.theme === 'copper') {
      addBox(canopyGeos[p.theme], THREE, 4.15, 0.12, 1.7, p.x, 2.8, doorZ + side * 0.58);
      for (let k = -2; k <= 2; k++) addBox(canopyGeos[p.theme], THREE, 0.09, 0.18, 1.75, p.x + k * 0.72, 2.92, doorZ + side * 0.58);
    } else {
      addBox(canopyGeos[p.theme], THREE, 0.12, 2.9, 0.12, p.x - 2.0, 1.45, doorZ + side * 0.28);
      addBox(canopyGeos[p.theme], THREE, 0.12, 2.9, 0.12, p.x + 2.0, 1.45, doorZ + side * 0.28);
      addBox(canopyGeos[p.theme], THREE, 4.35, 0.14, 1.3, p.x, 2.91, doorZ + side * 0.55);
    }

    // A shared, readable sign texture keeps all 18 markers to one draw call.
    const signZ = doorZ + side * 0.18, sx = p.x - 1.72, ex = p.x + 1.72, sy = 3.03, ey = 3.98;
    const pushTri = (a, b, c, ua, ub, uc) => { signPositions.push(...a, ...b, ...c); signUvs.push(...ua, ...ub, ...uc); };
    const pushFace = (z, facing) => {
      const quad = facing > 0
        ? [[sx, sy, z], [ex, sy, z], [ex, ey, z], [sx, ey, z]]
        : [[ex, sy, z], [sx, sy, z], [sx, ey, z], [ex, ey, z]];
      pushTri(quad[0], quad[1], quad[2], [0, 0], [1, 0], [1, 1]);
      pushTri(quad[0], quad[2], quad[3], [0, 0], [1, 1], [0, 1]);
    };
    const signFaceOffset = 0.01;
    pushFace(signZ + side * signFaceOffset, side);
    pushFace(signZ - side * signFaceOffset, -side);

    // Planters frame the door; bollards stay outside the 2.4m approach lane.
    for (const s of [-1, 1]) {
      const px = p.x + s * 2.65, pz = frontZ - side * 0.35;
      addBox(planterGeos, THREE, 0.95, 0.5, 0.78, px, 0.25, pz);
      const leaf = new THREE.ConeGeometry(0.32, 0.72, 7); leaf.translate(px, 0.82, pz); foliageGeos.push(leaf);
      const bx = p.x + s * (p.w / 2 + 0.35), bz = frontZ + side * 0.2;
      const bollard = new THREE.CylinderGeometry(0.13, 0.16, 0.62, 8); bollard.translate(bx, 0.31, bz); frameGeos.push(bollard);
      blockers.push({ c: [signedX(bx), bz], r: 0.2, y: 0.35 });
      blockers.push({ c: [signedX(p.x + s * 2.65), pz], r: 0.48, y: 0.5 });
    }

    // A short, level paver connector joins the front door to the nearer public path.
    const info = addSegmentBox(pathGeos, THREE, p.door, p.connector, 2.4, 0.08, 0.035);
    if (info) {
      const nx = -info.dz / info.length, nz = info.dx / info.length;
      for (const s of [-1, 1]) {
        const off = s * (2.4 / 2 - 0.06);
        addSegmentBox(accentGeos, THREE,
          { x: p.door.x + nx * off, z: p.door.z + nz * off },
          { x: p.connector.x + nx * off, z: p.connector.z + nz * off }, 0.08, 0.035, 0.09);
      }
    }
  }

  addBatch(THREE, group, padGeos, deck, merge, 'futurePlotFoundations');
  addBatch(THREE, group, pathGeos, deck, merge, 'futurePlotPavers');
  addBatch(THREE, group, accentGeos, frame, merge, 'futurePlotEdgeAccents');
  addBatch(THREE, group, frameGeos, frame, merge, 'futurePlotFramesAndBollards');
  addBatch(THREE, group, planterGeos, planterMat, merge, 'futurePlotPlanters');
  addBatch(THREE, group, foliageGeos, leafMat, merge, 'futurePlotGreenery');
  for (const theme of THEMES) addBatch(THREE, group, canopyGeos[theme.name], themeMats[theme.name], merge, `futurePlotCanopy-${theme.name}`);
  if (signPositions.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(signPositions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(signUvs, 2));
    geo.computeVertexNormals?.(); geo.computeBoundingSphere?.();
    const signs = new THREE.Mesh(geo, signMaterial); signs.name = 'futurePlotSigns'; signs.userData.noOcc = true; group.add(signs);
  }
  group.userData.plotCount = visiblePlotIds.length;
  group.userData.plotIds = Object.freeze(visiblePlotIds);
  group.userData.ringNative = false;
  let disposed = false;
  const dispose = () => {
    if (disposed) return; disposed = true;
    const geometries = new Set();
    const visit = o => {
      if (o.geometry) geometries.add(o.geometry);
      if (o.userData?.bendSrc) geometries.add(o.userData.bendSrc);
      for (const child of o.children || []) visit(child);
    };
    visit(group);
    for (const geometry of geometries) geometry.dispose?.();
    for (const material of ownedMaterials) material.dispose?.();
    for (const texture of ownedTextures) texture.dispose?.();
  };
  return { group, blockers, dispose };
}
