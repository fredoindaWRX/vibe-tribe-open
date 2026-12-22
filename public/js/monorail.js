// The monorail runs around the habitat's inner valley. Flat walking coordinates
// remain x/z; only the rendered guideway and train are carried onto the torus.
import { RING_C, RING_R } from './homes-catalog.js';
import { HABITAT_SECTORS, routeClearance as defaultRouteClearance } from './habitat-routes.js';

const TAU = Math.PI * 2;
const TRACK_Z = -54;
const PLATFORM_Z = -58.4;
const PLATFORM_HALF_X = 5;
const PLATFORM_HALF_Z = 3;
const TRAIN_SPEED = 24;
const mod = (n, d) => ((n % d) + d) % d;
const signed = x => { const v = mod(x, RING_C); return v > RING_C / 2 ? v - RING_C : v; };
const deltaAround = (a, b) => mod(b - a + RING_C / 2, RING_C) - RING_C / 2;

export const MONORAIL_TRACK_Z = TRACK_Z;
export const MONORAIL_STATIONS = Object.freeze(HABITAT_SECTORS.map((sector, index) => {
  const x = mod(sector.x + 90, RING_C);
  return Object.freeze({
    index, id: `monorail-${index + 1}`, name: sector.name, x, walkX: signed(x), y: 6,
    z: PLATFORM_Z,
    platform: Object.freeze({ x0: x - PLATFORM_HALF_X, x1: x + PLATFORM_HALF_X, z0: -61.4, z1: -55.4 }),
    exit: Object.freeze({ x: signed(x), y: 6, z: -60.9 }),
  });
}));

export function monorailSurface(x, z) {
  if (![x, z].every(Number.isFinite)) return null;
  const px = mod(x, RING_C);
  for (const station of MONORAIL_STATIONS) {
    const dx = Math.abs(deltaAround(station.x, px));
    if (dx <= PLATFORM_HALF_X && z >= -61.4 && z <= -55.4) return 6;
  }
  return null;
}

export function monorailClearance(x, z, padding = 0) {
  if (![x, z, padding].every(Number.isFinite)) return false;
  const pad = Math.max(0, padding), px = mod(x, RING_C);
  if (Math.abs(z - TRACK_Z) <= 1.05 + pad) return true;
  for (const station of MONORAIL_STATIONS) {
    if (Math.abs(deltaAround(station.x, px)) <= PLATFORM_HALF_X + pad &&
        z >= -61.4 - pad && z <= -55.4 + pad) return true;
  }
  return false;
}

function box(THREE, w, h, d) { return new THREE.BoxGeometry(w, h, d); }

export function createMonorail(options = {}) {
  const { THREE, frameAt, canvasTex } = options;
  if (!THREE || typeof frameAt !== 'function') throw new TypeError('createMonorail requires THREE and frameAt');
  const routeClearance = typeof options.routeClearance === 'function' ? options.routeClearance : defaultRouteClearance;
  const group = new THREE.Group(); group.name = 'habitatMonorail'; group.userData.ringNative = true;
  const ownedGeometries = new Set(), ownedMaterials = new Set(), ownedTextures = new Set(), meshes = [];
  const externalMats = options.materials || options.ST || {};
  const mat = (key, color, props = {}) => {
    if (externalMats[key]) return externalMats[key];
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.68, metalness: 0.15, ...props });
    ownedMaterials.add(m); return m;
  };
  const beamMat = mat('monorailBeam', 0x59656a, { roughness: 0.72, metalness: 0.35 });
  const railMat = mat('monorailRail', 0x8d9895, { roughness: 0.38, metalness: 0.65 });
  const platformMat = mat('monorailPlatform', 0x908675, { roughness: 0.84 });
  const trimMat = mat('monorailTrim', 0xc69a5e, { roughness: 0.45, metalness: 0.55 });
  const supportMat = mat('monorailSupport', 0x526167, { roughness: 0.64, metalness: 0.4 });
  const carBodyMat = mat('monorailCarBody', 0xf4f2ec, { roughness: 0.34, metalness: 0.05 });
  const bandMat = mat('monorailBand', 0x72c6bd, { roughness: 0.4, metalness: 0.05 });
  const pinMat = mat('monorailPinstripe', 0xf2c06b, { roughness: 0.35, metalness: 0.4 });
  const carRoofMat = mat('monorailCarRoof', 0x394b50, { roughness: 0.47, metalness: 0.5 });
  const carGlassMat = mat('monorailCarGlass', 0x9bd2d0, { roughness: 0.2, metalness: 0.08, transparent: true, opacity: 0.18, depthWrite: false });
  const headlightMat = mat('monorailLights', 0xffd18b, { emissive: 0x9b5e23, emissiveIntensity: 0.75, roughness: 0.32 });
  const signMat = mat('monorailSign', 0xffffff, { roughness: 0.8, side: THREE.DoubleSide });
  const frame = new THREE.Matrix4(), local = new THREE.Matrix4(), rot = new THREE.Matrix4();
  const flatPose = (x, y, z, yaw = 0) => {
    const rx = mod(x, RING_C);
    frameAt(rx, frame);
    local.makeTranslation(rx, y, z);
    if (yaw) { rot.makeRotationY(yaw); local.multiply(rot); }
    return frame.clone().multiply(local);
  };
  const makeInstances = (geometry, material, specs, name, matrixFor) => {
    if (!specs.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, specs.length);
    mesh.name = name; mesh.count = specs.length; mesh.frustumCulled = false;
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.noOcc = true; mesh.userData.ringNative = true;
    specs.forEach((s, i) => mesh.setMatrixAt(i, matrixFor(s)));
    mesh.instanceMatrix.needsUpdate = true; group.add(mesh); meshes.push(mesh); return mesh;
  };
  const ownGeo = geometry => { ownedGeometries.add(geometry); return geometry; };

  // A segmented box ribbon tracks the ring closely while keeping rail geometry to four draws.
  const segment = 4.8, railCount = Math.ceil(RING_C / segment), railSpecs = [];
  for (let i = 0; i < railCount; i++) railSpecs.push({ x: i * RING_C / railCount + RING_C / railCount / 2 });
  const beamGeo = ownGeo(box(THREE, RING_C / railCount + 0.06, 0.34, 1.52));
  makeInstances(beamGeo, beamMat, railSpecs, 'monorailGuideway', s => flatPose(s.x, 5.28, TRACK_Z));
  const railGeo = ownGeo(box(THREE, RING_C / railCount + 0.08, 0.12, 0.15));
  for (const offset of [-0.48, 0.48]) {
    const specs = railSpecs.map(s => ({ x: s.x, z: TRACK_Z + offset }));
    makeInstances(railGeo, railMat, specs, `monorailRunningRail${offset}`, s => flatPose(s.x, 5.52, s.z));
  }
  // Keep the support columns clear of the six crosswalks and every bridge/ramp crossing.
  const supportSpecs = [], blockers = [], pillarRadius = 0.29, supportStep = 12.5;
  for (let x = supportStep / 2; x < RING_C; x += supportStep) {
    if (routeClearance(x, TRACK_Z, pillarRadius + 0.35)) continue;
    for (const z of [TRACK_Z - 0.91, TRACK_Z + 0.91]) {
      supportSpecs.push({ x, z });
      blockers.push({ c: [signed(x), z], r: pillarRadius, minY: -1.35, maxY: 5.02, y: 1.8 });
    }
  }
  const postGeo = ownGeo(new THREE.CylinderGeometry(pillarRadius, pillarRadius * 1.14, 6.2, 8));
  makeInstances(postGeo, supportMat, supportSpecs, 'monorailPillars', s => flatPose(s.x, 1.65, s.z));
  const crossGeo = ownGeo(box(THREE, 0.22, 0.2, 2.1));
  makeInstances(crossGeo, supportMat, supportSpecs.filter((_, i) => i % 2 === 0), 'monorailSupportCrossbeams', s => flatPose(s.x, 4.62, TRACK_Z));

  const platformGeo = ownGeo(box(THREE, PLATFORM_HALF_X * 2, 0.22, PLATFORM_HALF_Z * 2));
  const platformSpecs = MONORAIL_STATIONS.map(station => ({ x: station.x }));
  makeInstances(platformGeo, platformMat, platformSpecs, 'monorailPlatforms', s => flatPose(s.x, 5.89, PLATFORM_Z));
  const platformEdgeGeo = ownGeo(box(THREE, PLATFORM_HALF_X * 2, 0.06, 0.12));
  makeInstances(platformEdgeGeo, trimMat, platformSpecs, 'monorailPlatformEdge', s => flatPose(s.x, 6.03, -55.5));

  // Rain shelters: a shallow glass barrel vault on four slim columns over each platform, steel ribs, a warm light
  // strip, an oak bench and a route map, so riders wait dry when the misting rain comes through.
  const VR = 7.66, VA = 0.431, VTOP = 9.7, VY = VTOP - VR, VEDGE = VTOP - VR * (1 - Math.cos(VA));
  const glassMat = mat('monorailCanopyGlass', 0xcfe9e6, { roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const benchMat = mat('monorailBench', 0x9a7650, { roughness: 0.62, metalness: 0 });
  const glowMat = mat('monorailCanopyGlow', 0xffe2b0, { emissive: 0xffc77a, emissiveIntensity: 1.6, roughness: 0.4 });
  const vaultGeo = ownGeo(new THREE.CylinderGeometry(VR, VR, 10.6, 28, 1, true, -Math.PI / 2 - VA, 2 * VA).rotateZ(-Math.PI / 2).translate(0, VY, 0));
  makeInstances(vaultGeo, glassMat, platformSpecs, 'monorailShelterGlass', s => flatPose(s.x, 0, PLATFORM_Z)).castShadow = false;
  const ribGeo = ownGeo(new THREE.TorusGeometry(VR, 0.055, 6, 24, 2 * VA).rotateZ(Math.PI / 2 - VA).rotateY(Math.PI / 2).translate(0, VY, 0));
  const ribSpecs = []; for (const st of platformSpecs) for (let k = 0; k <= 5; k++) ribSpecs.push({ x: st.x - 5.2 + k * 2.08 });
  makeInstances(ribGeo, supportMat, ribSpecs, 'monorailShelterRibs', s => flatPose(s.x, 0, PLATFORM_Z));
  const eaveGeo = ownGeo(box(THREE, 10.6, 0.14, 0.14));
  const eaves = []; for (const st of platformSpecs) for (const dz of [-1, 1]) eaves.push({ x: st.x, z: PLATFORM_Z + dz * VR * Math.sin(VA) });
  makeInstances(eaveGeo, supportMat, eaves, 'monorailShelterEaves', s => flatPose(s.x, VEDGE, s.z));
  const colGeo = ownGeo(new THREE.CylinderGeometry(0.075, 0.09, VEDGE - 6, 12).translate(0, (VEDGE - 6) / 2, 0));
  const cols = []; for (const st of platformSpecs) for (const dx of [-4.4, 4.4]) for (const dz of [-1, 1]) cols.push({ x: st.x + dx, z: PLATFORM_Z + dz * (VR * Math.sin(VA) - 0.05) });
  makeInstances(colGeo, supportMat, cols, 'monorailShelterColumns', s => flatPose(s.x, 6, s.z));
  const stripGeo = ownGeo(box(THREE, 9.4, 0.05, 0.09));
  makeInstances(stripGeo, glowMat, platformSpecs, 'monorailShelterLight', s => flatPose(s.x, VTOP - 0.12, PLATFORM_Z)).castShadow = false;
  const seatGeo = ownGeo(box(THREE, 2.4, 0.07, 0.46)), backGeo = ownGeo(box(THREE, 2.4, 0.42, 0.06)), legGeo = ownGeo(box(THREE, 0.07, 0.42, 0.42));
  makeInstances(seatGeo, benchMat, platformSpecs, 'monorailBenchSeats', s => flatPose(s.x + 2.3, 6.47, -60.55));
  makeInstances(backGeo, benchMat, platformSpecs, 'monorailBenchBacks', s => flatPose(s.x + 2.3, 6.82, -60.8));
  const legs = []; for (const st of platformSpecs) for (const dx of [-1.05, 1.05]) legs.push({ x: st.x + 2.3 + dx });
  makeInstances(legGeo, supportMat, legs, 'monorailBenchLegs', s => flatPose(s.x, 6.22, -60.55));
  // route map: the ring with all six stops on one board
  if (typeof canvasTex === 'function') {
    try {
      const mapTex = canvasTex(256, 384, (c, W, H) => {
        c.fillStyle = '#12242a'; c.fillRect(0, 0, W, H); c.fillStyle = '#d0a768'; c.fillRect(0, 0, W, 8);
        c.fillStyle = '#f2ead8'; c.font = 'bold 24px system-ui'; c.textAlign = 'center'; c.fillText('MONORAIL', W / 2, 44);
        c.fillStyle = '#91cfbd'; c.font = '15px system-ui'; c.fillText('Covered stops round the ring', W / 2, 68);
        const cx = W / 2, cy = 200, R = 78; c.strokeStyle = '#72c6bd'; c.lineWidth = 7; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
        MONORAIL_STATIONS.forEach((st, i) => { const a = i / 6 * Math.PI * 2 - Math.PI / 2, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
          c.fillStyle = '#f2ead8'; c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); c.fillStyle = '#12242a'; c.font = 'bold 12px system-ui'; c.fillText(String(i + 1), x, y + 4); });
        c.textAlign = 'left'; c.font = '14px system-ui';
        MONORAIL_STATIONS.forEach((st, i) => { c.fillStyle = '#d0a768'; c.fillText(String(i + 1), 26, 312 + (i % 3) * 22 - (i < 3 ? 0 : 0)); c.fillStyle = '#f2ead8'; c.fillText(st.name.slice(0, 12), 40 + (i >= 3 ? 0 : 0), 312 + (i % 3) * 22); });
      });
      ownedTextures.add(mapTex);
      const mapMat = mat('monorailRouteMap', 0xffffff, { map: mapTex, roughness: 0.7, emissive: 0x222222 }); mapMat.map = mapTex;
      const boardGeo = ownGeo(new THREE.PlaneGeometry(1.0, 1.5));
      makeInstances(boardGeo, mapMat, platformSpecs, 'monorailRouteMaps', s => flatPose(s.x - 1.2, 7.25, -61.1)).castShadow = false;
      const frameGeo = ownGeo(box(THREE, 1.12, 1.62, 0.06));
      makeInstances(frameGeo, supportMat, platformSpecs, 'monorailRouteMapFrames', s => flatPose(s.x - 1.2, 7.25, -61.15));
      const standGeo = ownGeo(box(THREE, 0.08, 1.2, 0.08));
      const stands = []; for (const st of platformSpecs) for (const dx of [-0.5, 0.5]) stands.push({ x: st.x - 1.2 + dx });
      makeInstances(standGeo, supportMat, stands, 'monorailRouteMapStands', s => flatPose(s.x, 6.6, -61.15));
    } catch { /* the shelter still stands without its map */ }
  }

  // One small atlas serves every station sign; each quad selects its own label tile.
  let signTexture = null;
  if (typeof canvasTex === 'function') {
    try {
      signTexture = canvasTex(1024, 160, (ctx, width, height) => {
        ctx.fillStyle = '#12242a'; ctx.fillRect(0, 0, width, height);
        MONORAIL_STATIONS.forEach((station, i) => {
          const left = i * width / 6;
          ctx.fillStyle = i % 2 ? '#203a3e' : '#193136'; ctx.fillRect(left, 0, width / 6, height);
          ctx.fillStyle = '#d0a768'; ctx.fillRect(left, 0, 7, height);
          ctx.fillStyle = '#f2ead8'; ctx.font = 'bold 22px system-ui';
          ctx.fillText(`STOP ${i + 1}`, left + 18, 43);
          ctx.fillStyle = '#91cfbd'; ctx.font = 'bold 17px system-ui';
          ctx.fillText(station.name.toUpperCase(), left + 18, 82, width / 6 - 25);
        });
      });
      signMat.map = signTexture; signMat.needsUpdate = true; ownedTextures.add(signTexture);
    } catch { signTexture = null; }
  }
  const signGeo = ownGeo(new THREE.PlaneGeometry(2.6, 0.88));
  MONORAIL_STATIONS.forEach((station, index) => {
    const g = signGeo.clone(); ownedGeometries.add(g);
    const uvAttr = g.getAttribute('uv'), u0 = index / 6, u1 = (index + 1) / 6;
    for (let i = 0; i < uvAttr.count; i++) uvAttr.setXY(i, u0 + uvAttr.getX(i) * (u1 - u0), uvAttr.getY(i));
    uvAttr.needsUpdate = true;
    const sign = new THREE.Mesh(g, signMat); sign.name = `monorailSign:${station.name}`;
    sign.matrixAutoUpdate = false;
    sign.matrix.copy(flatPose(station.x - 3.65, 7.42, -58.45, Math.PI));
    sign.matrixWorldNeedsUpdate = true; sign.castShadow = false; sign.userData.noOcc = true; sign.userData.ringNative = true;
    group.add(sign); meshes.push(sign);
  });

  // The train is a real animated 3D object. Starting a trip places it at the
  // selected origin platform immediately (boarding is simulated); travel itself
  // advances continuously around the rendered rail with no intermediate jumps.
  const trainGroup = new THREE.Group(); trainGroup.name = 'monorailPassengerTrain';
  trainGroup.userData.ringNative = true; trainGroup.matrixAutoUpdate = false; group.add(trainGroup);
  const carFloorGeo = ownGeo(box(THREE, 5.4, 0.12, 2.3));
  const carRoofGeo = ownGeo(box(THREE, 5.34, 0.16, 2.24));
  const carBaseGeo = ownGeo(box(THREE, 4.7, 0.28, 1.5));
  const lowSideGeo = ownGeo(box(THREE, 5.3, 0.48, 0.12));
  const windowGeo = ownGeo(box(THREE, 1.56, 1.68, 0.035));
  const sidePostGeo = ownGeo(box(THREE, 0.11, 1.9, 0.15));
  const sideRailGeo = ownGeo(box(THREE, 5.22, 0.12, 0.14));
  const frontGeo = ownGeo(box(THREE, 0.045, 1.86, 1.72));
  const lightGeo = ownGeo(box(THREE, 0.08, 0.16, 0.3));
  const addTrainInstances = (geometry, material, specs, name) => {
    const mesh = new THREE.InstancedMesh(geometry, material, specs.length); mesh.name = name;
    mesh.count = specs.length; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    mesh.userData.noOcc = true; specs.forEach((s, i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(s.x, s.y, s.z)));
    mesh.instanceMatrix.needsUpdate = true; trainGroup.add(mesh); meshes.push(mesh);
  };
  const carCenters = [0, -5.9];
  addTrainInstances(carFloorGeo, carBodyMat, carCenters.map(x => ({ x, y: 0.06, z: 0 })), 'monorailCoachFloors');
  addTrainInstances(carRoofGeo, carRoofMat, carCenters.map(x => ({ x, y: 2.78, z: 0 })), 'monorailCoachRoofs');
  addTrainInstances(carBaseGeo, supportMat, carCenters.map(x => ({ x, y: 0.18, z: 0 })), 'monorailCoachUndercarriages');
  const sidePanels = [], sidePosts = [], sideRails = [];
  for (const cx of carCenters) for (const side of [-1, 1]) {
    sidePanels.push({ x: cx, y: 0.4, z: side * 1.09 });
    for (const dx of [-2.55, -0.85, 0.85, 2.55]) sidePosts.push({ x: cx + dx, y: 1.55, z: side * 1.09 });
    for (const y of [0.67, 2.47]) sideRails.push({ x: cx, y, z: side * 1.09 });
  }
  addTrainInstances(lowSideGeo, bandMat, sidePanels, 'monorailCoachLowerSidePanels');
  addTrainInstances(sidePostGeo, carRoofMat, sidePosts, 'monorailCoachWindowFrames');
  addTrainInstances(sideRailGeo, carBodyMat, sideRails.filter(r => r.y > 1), 'monorailCoachSideRails');
  addTrainInstances(sideRailGeo, pinMat, sideRails.filter(r => r.y < 1), 'monorailCoachPinstripe');
  const windows = [];
  for (const cx of carCenters) for (const side of [-1, 1]) for (const dx of [-1.7, 0, 1.7]) windows.push({ x: cx + dx, y: 1.58, z: side * 1.025 });
  addTrainInstances(windowGeo, carGlassMat, windows, 'monorailCoachWindows');
  const ends = [];
  for (const cx of carCenters) for (const direction of [-1, 1]) ends.push({ x: cx + direction * 2.72, y: 1.58, z: 0 });
  addTrainInstances(frontGeo, carGlassMat, ends, 'monorailCabWindows');
  const lights = [];
  for (const cx of carCenters) for (const direction of [-1, 1]) for (const side of [-1, 1]) lights.push({ x: cx + direction * 2.76, y: 0.48, z: side * 0.65 });
  addTrainInstances(lightGeo, headlightMat, lights, 'monorailHeadlights');
  let trainX = MONORAIL_STATIONS[0].x, ride = null, disposed = false;
  const applyTrainPose = (x, direction = 1) => {
    const rx = mod(x, RING_C); frameAt(rx, frame);
    local.makeTranslation(rx, 6.1, TRACK_Z);
    if (direction < 0) { rot.makeRotationY(Math.PI); local.multiply(rot); }
    trainGroup.matrix.copy(frame).multiply(local); trainGroup.matrixWorldNeedsUpdate = true;
  };
  applyTrainPose(trainX);

  const interactions = MONORAIL_STATIONS.map(station => Object.freeze({
    kind: 'monorail', stationIndex: station.index, x: station.walkX, y: 6,
    z: -60.9, radius: 2.7, label: `Board monorail · ${station.name}`,
  }));
  const blockersAtSupports = blockers;

  function startRide(fromIndex, toIndex) {
    if (disposed || ride || !Number.isInteger(fromIndex) || !Number.isInteger(toIndex) ||
        !MONORAIL_STATIONS[fromIndex] || !MONORAIL_STATIONS[toIndex] || fromIndex === toIndex) return false;
    const from = MONORAIL_STATIONS[fromIndex], to = MONORAIL_STATIONS[toIndex];
    const distance = deltaAround(from.x, to.x);
    ride = { fromIndex, toIndex, startX: from.x, delta: distance, duration: Math.abs(distance) / TRAIN_SPEED, elapsed: 0 };
    trainX = from.x; applyTrainPose(trainX, Math.sign(distance));
    return true;
  }
  // service loop: between rides the train keeps circling, dwelling at each stop so the line always looks alive
  const DWELL = 9; let service = { next: 1, dwell: DWELL };
  function serviceStep(dt) {
    if (service.dwell > 0) { service.dwell -= dt; return; }
    const target = MONORAIL_STATIONS[service.next].x, d = deltaAround(mod(trainX, RING_C), target), step = TRAIN_SPEED * dt;
    if (Math.abs(d) <= step) { trainX = target; service = { next: (service.next + 1) % MONORAIL_STATIONS.length, dwell: DWELL }; }
    else trainX += Math.sign(d) * step;
    applyTrainPose(trainX, Math.sign(d) || 1);
  }
  function update(dt, _t) {
    if (disposed) return null;
    if (!ride) { serviceStep(Math.min(0.1, Math.max(0, Number.isFinite(dt) ? dt : 0))); return null; }
    ride.elapsed = Math.min(ride.duration, ride.elapsed + Math.max(0, Number.isFinite(dt) ? dt : 0));
    const progress = ride.duration > 0 ? ride.elapsed / ride.duration : 1;
    trainX = ride.startX + ride.delta * progress;
    const direction = Math.sign(ride.delta) || 1;
    applyTrainPose(trainX, direction);
    const station = MONORAIL_STATIONS[ride.toIndex];
    if (progress >= 1) {
      const finished = ride; ride = null; service = { next: (finished.toIndex + 1) % MONORAIL_STATIONS.length, dwell: DWELL };
      return {
        arrived: true, stationIndex: finished.toIndex, stationName: station.name,
        x: finished.startX + finished.delta, ringX: mod(finished.startX + finished.delta, RING_C),
        y: station.exit.y, z: station.exit.z, yaw: direction * Math.PI / 2,
        destination: { ...station.exit }, progress: 1, riding: false,
      };
    }
    return {
      x: trainX, ringX: mod(trainX, RING_C), y: 6.22, z: TRACK_Z,
      yaw: direction * Math.PI / 2, fromIndex: ride.fromIndex, toIndex: ride.toIndex,
      progress, riding: true,
    };
  }
  function cancelRide() {
    if (!ride) return false;
    ride = null;
    return { cancelled: true, x: trainX, ringX: mod(trainX, RING_C), y: 6.22, z: TRACK_Z };
  }
  function stats() {
    return Object.freeze({ stations: MONORAIL_STATIONS.length, trackSegments: railCount,
      supports: supportSpecs.length, trainCars: carCenters.length, meshCount: meshes.length,
      drawCalls: meshes.length, riding: !!ride, simulatedBoarding: true });
  }
  function dispose() {
    if (disposed) return;
    disposed = true; ride = null; group.removeFromParent?.();
    for (const mesh of meshes) if (mesh.isInstancedMesh) mesh.dispose?.();
    group.clear?.();
    for (const g of ownedGeometries) g.dispose?.();
    for (const m of ownedMaterials) m.dispose?.();
    for (const t of ownedTextures) t.dispose?.();
    meshes.length = 0;
  }

  return { group, interactions, blockers: blockersAtSupports, startRide, update,
    get riding() { return !!ride; }, cancelRide, stats, dispose };
}
