// Real, shared CC0 furnishings for the ring's glazed terrace homes.
// Sites and furniture stay in flat ring coordinates for walking; instance
// matrices carry each nearby home onto the curved habitat with frameAt().
import { RING_C } from './homes-catalog.js';

const AISLE = 0.8;
const SIDE_GAP = 0.08;
const WALL_GAP = 0.08;
const MAX_NEARBY = 24;
const LOADS = [
  'Sofa_01', 'vintage_day_bed', 'ArmChair_01', 'gallinera_chair',
  'dining_table', 'gallinera_table', 'round_wooden_table_02',
  'side_table_tall_01', 'painted_wooden_cabinet', 'industrial_pipe_lamp',
  'calathea_orbifolia_01', 'potted_plant_01', 'potted_plant_02', 'book_encyclopedia_set_01',
  'vintage_spacecraft_instrument', 'television_02',
];

// every home is a private place to live: a bed to sleep in, a wardrobe to change clothes and a TV, in two layouts
const ROOM_BY_STYLE = ['home', 'loft', 'home', 'loft', 'home', 'loft'];
const KITS = {
  home: [
    { id: 'bed', model: 'vintage_day_bed', anchor: 'leftMid', axis: 'depth', height: 0.6, maxDepth: 2.05, maxWidth: 1.42, block: true },
    { id: 'side', model: 'side_table_tall_01', anchor: 'leftBack', height: 0.48, maxWidth: 0.54, maxDepth: 0.46, block: true },
    { id: 'wardrobe', model: 'painted_wooden_cabinet', anchor: 'rightBack', height: 1.75, maxWidth: 1.05, maxDepth: 0.62, block: true },
    { id: 'tv', model: 'television_02', anchor: 'rightMid', height: 0.95, maxWidth: 1.0, maxDepth: 0.55, block: true },
    { id: 'chair', model: 'ArmChair_01', anchor: 'rightFront', height: 0.84, maxWidth: 0.95, maxDepth: 0.88, block: true },
    { id: 'lamp', model: 'industrial_pipe_lamp', anchor: 'leftFront', height: 1.36, maxWidth: 0.42, maxDepth: 0.34, block: true },
  ],
  loft: [
    { id: 'bed', model: 'vintage_day_bed', anchor: 'rightMid', axis: 'depth', height: 0.6, maxDepth: 2.05, maxWidth: 1.42, block: true },
    { id: 'side', model: 'side_table_tall_01', anchor: 'rightBack', height: 0.48, maxWidth: 0.54, maxDepth: 0.46, block: true },
    { id: 'wardrobe', model: 'painted_wooden_cabinet', anchor: 'leftBack', height: 1.75, maxWidth: 1.05, maxDepth: 0.62, block: true },
    { id: 'tv', model: 'television_02', anchor: 'leftMid', height: 0.95, maxWidth: 1.0, maxDepth: 0.55, block: true },
    { id: 'sofa', model: 'Sofa_01', anchor: 'leftFront', height: 0.84, maxWidth: 1.6, maxDepth: 0.9, block: true },
    { id: 'plant', model: 'calathea_orbifolia_01', anchor: 'rightFront', height: 0.82, maxWidth: 0.54, maxDepth: 0.5, block: true },
  ],
  lounge: [
    { id: 'sofa', model: 'Sofa_01', anchor: 'leftBack', axis: 'depth', height: 0.84, maxWidth: 0.96, maxDepth: 1.9, block: true },
    { id: 'chair', model: 'ArmChair_01', anchor: 'rightBack', height: 0.86, maxWidth: 0.95, maxDepth: 0.92, block: true },
    { id: 'table', model: 'gallinera_table', anchor: 'leftFront', height: 0.54, maxWidth: 0.9, maxDepth: 0.62, block: true },
    { id: 'lamp', model: 'industrial_pipe_lamp', anchor: 'rightMid', height: 1.46, maxWidth: 0.42, maxDepth: 0.38, block: true },
    { id: 'plant', model: 'calathea_orbifolia_01', anchor: 'rightFront', height: 0.82, maxWidth: 0.54, maxDepth: 0.5, block: true },
  ],
  office: [
    { id: 'desk', model: 'dining_table', anchor: 'leftBack', axis: 'depth', height: 0.74, maxWidth: 0.96, maxDepth: 1.9, block: true },
    { id: 'chair', model: 'gallinera_chair', anchor: 'rightMid', height: 0.86, maxWidth: 0.9, maxDepth: 0.8, block: true },
    { id: 'screen', model: 'vintage_spacecraft_instrument', support: 'desk', height: 0.28, maxWidth: 0.52, maxDepth: 0.38, block: false },
    { id: 'lamp', model: 'industrial_pipe_lamp', anchor: 'leftFront', height: 1.42, maxWidth: 0.42, maxDepth: 0.36, block: true },
    { id: 'plant', model: 'potted_plant_01', anchor: 'rightBack', height: 0.8, maxWidth: 0.54, maxDepth: 0.48, block: true },
  ],
  kitchen: [
    { id: 'table', model: 'round_wooden_table_02', anchor: 'rightMid', height: 0.72, maxWidth: 0.92, maxDepth: 0.88, block: true },
    { id: 'chair', model: 'gallinera_chair', anchor: 'leftMid', height: 0.84, maxWidth: 0.9, maxDepth: 0.78, block: true },
    { id: 'cabinet', model: 'painted_wooden_cabinet', anchor: 'leftBack', height: 1.2, maxWidth: 1.05, maxDepth: 0.62, block: true },
    { id: 'lamp', model: 'industrial_pipe_lamp', anchor: 'rightFront', height: 1.35, maxWidth: 0.42, maxDepth: 0.34, block: true },
    { id: 'plant', model: 'potted_plant_02', anchor: 'rightBack', height: 0.75, maxWidth: 0.54, maxDepth: 0.5, block: true },
  ],
  library: [
    { id: 'shelf', model: 'painted_wooden_cabinet', anchor: 'leftBack', height: 1.45, maxWidth: 1.05, maxDepth: 0.68, block: true },
    { id: 'chair', model: 'ArmChair_01', anchor: 'rightMid', height: 0.84, maxWidth: 0.95, maxDepth: 0.88, block: true },
    { id: 'side', model: 'side_table_tall_01', anchor: 'leftFront', height: 0.5, maxWidth: 0.54, maxDepth: 0.48, block: true },
    { id: 'books', model: 'book_encyclopedia_set_01', support: 'shelf', height: 0.28, maxWidth: 0.62, maxDepth: 0.3, block: false },
    { id: 'lamp', model: 'industrial_pipe_lamp', anchor: 'rightFront', height: 1.35, maxWidth: 0.42, maxDepth: 0.34, block: true },
  ],
  bedroom: [
    { id: 'bed', model: 'vintage_day_bed', anchor: 'leftMid', axis: 'depth', height: 0.6, maxDepth: 2.05, maxWidth: 1.42, block: true },
    { id: 'side', model: 'side_table_tall_01', anchor: 'leftBack', height: 0.48, maxWidth: 0.54, maxDepth: 0.46, block: true },
    { id: 'chair', model: 'ArmChair_01', anchor: 'rightMid', height: 0.82, maxWidth: 0.95, maxDepth: 0.84, block: true },
    { id: 'lamp', model: 'industrial_pipe_lamp', anchor: 'rightBack', height: 1.36, maxWidth: 0.42, maxDepth: 0.34, block: true },
    { id: 'plant', model: 'potted_plant_01', anchor: 'rightFront', height: 0.74, maxWidth: 0.54, maxDepth: 0.46, block: true },
  ],
  studio: [
    { id: 'desk', model: 'dining_table', anchor: 'leftBack', axis: 'depth', height: 0.73, maxWidth: 0.96, maxDepth: 1.9, block: true },
    { id: 'chair', model: 'gallinera_chair', anchor: 'rightMid', height: 0.84, maxWidth: 0.9, maxDepth: 0.78, block: true },
    { id: 'screen', model: 'vintage_spacecraft_instrument', support: 'desk', height: 0.28, maxWidth: 0.54, maxDepth: 0.4, block: false },
    { id: 'lamp', model: 'industrial_pipe_lamp', anchor: 'leftFront', height: 1.42, maxWidth: 0.42, maxDepth: 0.36, block: true },
    { id: 'plant', model: 'calathea_orbifolia_01', anchor: 'rightBack', height: 0.8, maxWidth: 0.54, maxDepth: 0.46, block: true },
  ],
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const signedX = x => ((x + RING_C / 2) % RING_C + RING_C) % RING_C - RING_C / 2;
const wrapDelta = (a, b) => {
  let d = a - b;
  if (d > RING_C / 2) d -= RING_C;
  else if (d < -RING_C / 2) d += RING_C;
  return d;
};

function roomKind(site) {
  const k = String(site.roomKind || '').toLowerCase();
  return KITS[k] ? k : ROOM_BY_STYLE[(site.style | 0) % ROOM_BY_STYLE.length];
}

function modelParts(THREE, scene) {
  scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(scene);
  if (bounds.isEmpty()) return null;
  const size = bounds.getSize(new THREE.Vector3());
  if (!(size.x > 0.01 && size.y > 0.01 && size.z > 0.01)) return null;
  const center = bounds.getCenter(new THREE.Vector3()), parts = [];
  scene.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.material) return;
    const geometry = o.geometry.clone(); geometry.applyMatrix4(o.matrixWorld);
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    parts.push({ geometry, material: o.material });
  });
  return parts.length ? { bounds, size, center, parts } : null;
}

export function createHomeInteriors({ THREE, loadModel, frameAt, sites = [], tier = 'medium' } = {}) {
  if (!THREE || typeof loadModel !== 'function' || typeof frameAt !== 'function') throw new TypeError('createHomeInteriors requires THREE, loadModel, and frameAt');
  const group = new THREE.Group(); group.name = 'realHomeInteriors'; group.userData.ringNative = true; group.userData.noOcc = true; group.visible = false;
  const assetData = new Map(), batches = new Map(), activeRecords = [];
  let pendingState = { x: 0, y: 0, z: 0, native: true, aerial: true, tier };
  const ownedGeometries = [];
  let readyDone = false, disposed = false, currentTier = tier, lastX = NaN, lastY = NaN, lastZ = NaN, lastNative = true, lastAerial = true;
  let activeHomes = 0, activeInstances = 0, activeBlockers = [];

  const ready = Promise.all(LOADS.map(async name => {
    const source = await loadModel(name);
    if (!source || disposed) return;
    const data = modelParts(THREE, source); if (!data) return;
    assetData.set(name, data);
  })).then(() => {
    if (disposed) return;
    for (const [name, data] of assetData) data.parts.forEach((part, index) => {
      const capacity = MAX_NEARBY;
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, capacity);
      mesh.name = `home-furniture-${name}-${index}`; mesh.count = 0; mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.userData.noOcc = true; mesh.userData.ringNative = true; mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(mesh); batches.set(`${name}:${index}`, mesh); ownedGeometries.push(part.geometry);
    });
    readyDone = true; update(pendingState, true);
  }).catch(error => { console.warn('home interiors', error); readyDone = true; });

  function fitItem(site, item, data) {
    const w = Number(site.w), d = Number(site.d), floor = Number.isFinite(site.floorY) ? site.floorY : (Number(site.y) || 0) + 0.08;
    if (!(w > 1 && d > 1)) return null;
    const roomCeiling = Number.isFinite(site.ceilingY) ? site.ceilingY : (Number(site.y) || 0) + (Number(site.h) || 2.7) * 0.9;
    const heightLimit = Math.min(item.height || 0.9, roomCeiling - floor - 0.14);
    const raw = data.size, axisYaw = item.axis === 'depth' && raw.x > raw.z ? Math.PI / 2 : 0, yaw = (item.yaw || 0) + axisYaw;
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
    const rw = c * raw.x + s * raw.z, rd = s * raw.x + c * raw.z;
    const innerHalf = w * 0.43 - WALL_GAP;
    const sideSpace = innerHalf - AISLE / 2 - SIDE_GAP;
    const back = -d * 0.43 + WALL_GAP, front = d * 0.47 - WALL_GAP;
    const roomDepth = front - back;
    const maxW = Math.min(item.maxWidth ?? sideSpace, sideSpace);
    const maxD = Math.min(item.maxDepth ?? (roomDepth - SIDE_GAP * 2), roomDepth - SIDE_GAP * 2);
    if (!(heightLimit > 0.2 && maxW > 0.28 && maxD > 0.28)) return null;
    const scale = Math.min(heightLimit / raw.y, maxW / rw, maxD / rd);
    if (!(scale >= 0.52)) return null;
    const width = rw * scale, depth = rd * scale, height = raw.y * scale, gap = SIDE_GAP, aisleHalf = AISLE / 2;
    let x = 0, z = 0;
    if (item.support) {
      const parent = activeRecords.find(r => r.site === site && r.item.id === item.support);
      if (!parent) return null;
      x = parent.x + (item.dx || 0); z = parent.z + (item.dz || 0);
    } else {
      const right = item.anchor.startsWith('right'), forward = item.anchor.endsWith('Front'), middle = item.anchor.endsWith('Mid');
      x = (right ? 1 : -1) * (aisleHalf + width / 2 + gap);
      z = forward ? front - gap - depth / 2 : middle ? 0 : back + gap + depth / 2;
      if (Math.abs(x) + width / 2 > innerHalf + 1e-5) return null;
    }
    if (z - depth / 2 < back - 1e-5 || z + depth / 2 > front + 1e-5) return null;
    const parent = item.support ? activeRecords.find(r => r.site === site && r.item.id === item.support) : null;
    const y = parent ? parent.y + parent.height + 0.015 : 0;
    return { site, item, x, y, z, yaw, scale, width, depth, height, floor, blocker: item.block !== false && !item.support };
  }

  function layoutSite(site) {
    const kit = KITS[roomKind(site)] || KITS.lounge;
    for (const item of kit) {
      const data = assetData.get(item.model); if (!data) continue;
      const record = fitItem(site, item, data); if (!record) continue;
      const overlaps = activeRecords.some(other => other.site === site && !item.support && !other.item.support && Math.abs(other.x - record.x) < (other.width + record.width) / 2 + 0.04 && Math.abs(other.z - record.z) < (other.depth + record.depth) / 2 + 0.04);
      if (overlaps) continue;
      activeRecords.push(record);
    }
  }

  function recordMatrix(record) {
    const site = record.site, data = assetData.get(record.item.model), T = new THREE.Matrix4(), R = new THREE.Matrix4(), S = new THREE.Matrix4(), P = new THREE.Matrix4();
    const sideYaw = site.side > 0 ? Math.PI : 0;
    const local = T.makeTranslation(record.x, record.y, record.z)
      .multiply(R.makeRotationY(record.yaw))
      .multiply(S.makeScale(record.scale, record.scale, record.scale))
      .multiply(P.makeTranslation(-data.center.x, -data.bounds.min.y, -data.center.z));
    const root = frameAt(site.x, new THREE.Matrix4())
      .multiply(new THREE.Matrix4().makeTranslation(site.x, record.floor, site.z))
      .multiply(new THREE.Matrix4().makeRotationY(sideYaw));
    return root.multiply(local);
  }

  function rebuild(state) {
    activeRecords.length = 0; activeBlockers = [];
    const limit = state.tier === 'low' ? 8 : MAX_NEARBY, x = Number(state.x) || 0, y = Number(state.y) || 0, z = Number(state.z) || 0;
    const near = [];
    for (const site of sites) {
      if (!Number.isFinite(site.x) || !Number.isFinite(site.z) || site.garage) continue; // garages keep their floor clear for the cart
      const dx = wrapDelta(x, site.x), dz = z - site.z, dy = y - (site.floorY ?? site.y ?? 0), distance = Math.hypot(dx, dz, dy);
      if (distance <= 75) near.push({ site, distance });
    }
    near.sort((a, b) => a.distance - b.distance);
    for (const { site } of near.slice(0, limit)) layoutSite(site);

    const byAsset = new Map();
    for (const r of activeRecords) (byAsset.get(r.item.model) || byAsset.set(r.item.model, []).get(r.item.model)).push(r);
    activeHomes = new Set(activeRecords.map(r => r.site)).size; activeInstances = activeRecords.length;
    for (const [name, data] of assetData) {
      const records = byAsset.get(name) || [];
      data.parts.forEach((part, index) => {
        const mesh = batches.get(`${name}:${index}`); if (!mesh) return;
        mesh.count = Math.min(records.length, mesh.instanceMatrix.count);
        for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, recordMatrix(records[i]));
        mesh.instanceMatrix.needsUpdate = true;
      });
    }
    for (const r of activeRecords) {
      if (!r.blocker) continue;
      const sideYaw = r.site.side > 0 ? Math.PI : 0;
      const lx = Math.cos(sideYaw) * r.x + Math.sin(sideYaw) * r.z, lz = -Math.sin(sideYaw) * r.x + Math.cos(sideYaw) * r.z;
      const cx = signedX(r.site.x + lx), cz = r.site.z + lz, hw = r.width / 2, hd = r.depth / 2;
      activeBlockers.push({ b: [cx - hw, cx + hw, cz - hd, cz + hd], y: r.floor, minY: r.floor, maxY: r.floor + r.height });
    }
    buildInteractions();
    currentTier = state.tier || currentTier;
    lastX = x; lastY = y; lastZ = z; lastNative = !!state.native; lastAerial = !!state.aerial;
    group.visible = !lastNative && !lastAerial && activeInstances > 0;
    group.userData.activeHomes = activeHomes; group.userData.activeInstances = activeInstances; group.userData.tier = currentTier;
  }

  function update(state = {}, force = false) {
    pendingState = { ...pendingState, ...state, tier: state.tier || currentTier };
    const hidden = !!pendingState.native || !!pendingState.aerial;
    group.visible = !hidden && readyDone && activeInstances > 0;
    if (disposed || hidden || !readyDone) return;
    const dx = wrapDelta(Number(pendingState.x) || 0, lastX), dz = (Number(pendingState.z) || 0) - lastZ, dy = (Number(pendingState.y) || 0) - lastY;
    if (!force && pendingState.tier === currentTier && !!pendingState.native === lastNative && !!pendingState.aerial === lastAerial && dx * dx + dz * dz + dy * dy < 16) return;
    rebuild(pendingState);
  }

  // what you can use in the nearby homes: every chair, sofa and bed is a seat, desk chairs start a focus session,
  // the desk instrument is a computer, bookshelves can be read. Flat ring coordinates, like the blockers.
  const SEATS = { chair: 'chair', sofa: 'sofa', bed: 'bed' }, BOOKS = ['an old atlas of Earth', 'a field guide to ring farming', 'the 1975 Stanford torus study', 'a book of short stories from the hub', 'a manual for the docking port'];
  let activeInteractions = [];
  function toWorld(r, lx0, lz0) {
    const Y = r.site.side > 0 ? Math.PI : 0;
    return [Math.cos(Y) * lx0 + Math.sin(Y) * lz0, -Math.sin(Y) * lx0 + Math.cos(Y) * lz0];
  }
  function buildInteractions() {
    activeInteractions = [];
    for (const r of activeRecords) {
      const id = r.item.id, [lx, lz] = toWorld(r, r.x, r.z), x = signedX(r.site.x + lx), z = r.site.z + lz;
      const office = (id === 'chair') && activeRecords.some(o => o.site === r.site && o.item.id === 'desk');
      if (SEATS[id]) {
        const [fx, fz] = toWorld(r, r.x > 0 ? -1 : 1, 0); // face the room's centre aisle
        activeInteractions.push({ kind: 'seat', x, z, y: r.floor, radius: id === 'chair' ? 1.25 : 1.6,
          seat: { x, z, ry: Math.atan2(fx, fz), type: office ? 'office_chair' : id === 'bed' ? 'sofa' : SEATS[id], y: id === 'bed' ? 0.5 : id === 'sofa' ? 0.44 : 0.47 },
          label: office ? 'Sit and work' : id === 'bed' ? 'Sleep' : 'Sit down', icon: id === 'bed' ? 'bed' : id === 'sofa' ? 'sofa' : 'chair',
          ...(id === 'bed' ? { message: 'You lie down and sleep. Press E to get up rested.' } : {}) });
      } else if (id === 'wardrobe') {
        activeInteractions.push({ kind: 'trade', x, z, y: r.floor, radius: 1.6, label: 'Change clothes', icon: 'spark', message: 'Your wardrobe is open.', activate: () => globalThis.dispatchEvent?.(new CustomEvent('vt:wardrobe')) });
      } else if (id === 'tv') {
        activeInteractions.push({ kind: 'trade', x, z, y: r.floor, radius: 1.8, label: 'Watch TV', icon: 'computer', message: 'Tribe TV is on.', activate: () => globalThis.dispatchEvent?.(new CustomEvent('vt:tv')) });
      } else if (id === 'screen') {
        activeInteractions.push({ kind: 'computer', x, z, y: r.floor, radius: 1.9, label: 'Use the computer', icon: 'computer' });
      } else if (id === 'books' || id === 'shelf') {
        const book = BOOKS[Math.abs(Math.round(r.site.x * 7 + r.site.z)) % BOOKS.length];
        activeInteractions.push({ kind: 'trade', x, z, y: r.floor, radius: 1.6, label: 'Read a book', icon: 'book', message: `You leaf through ${book}.` });
      }
    }
  }
  function interactions() { return activeInteractions; }
  function blockers() { return activeBlockers; }
  function stats() { return { ready: readyDone, sites: sites.length, activeHomes, activeInstances, assets: assetData.size, blockers: activeBlockers.length, tier: currentTier }; }
  function dispose() {
    if (disposed) return; disposed = true;
    for (const mesh of [...group.children]) { group.remove(mesh); mesh.dispose?.(); }
    for (const g of ownedGeometries) g.dispose();
    ownedGeometries.length = 0; assetData.clear(); batches.clear(); activeRecords.length = 0; activeBlockers = [];
  }
  group.userData.stats = stats;
  group.userData.kind = 'home-interiors';
  return { group, ready, update, blockers, interactions, stats, dispose };
}
