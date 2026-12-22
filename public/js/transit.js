// The North Dock joins the axial ship port to the walkable north terrace.
// Ring coordinates are flat (x around the ring, z across it, y up); the cargo
// spine and its short port elbow stay in the station's native 3D coordinates.
export const NORTH_HANGAR = Object.freeze({ x0: -30, z0: 96, w: 60, d: 32, y: 24 });
// Landings meet the river promenade and all four residential terrace walks.
export const NORTH_RAMP_PROFILE = Object.freeze([[48, 0], [51, 0], [60, 6], [62, 6], [66, 12], [68, 12], [72, 18], [74, 18], [78, 24], [80, 24]].map(Object.freeze));
const rampRuns = NORTH_RAMP_PROFILE.slice(1).map(([z1, y1], i) => ({ z0: NORTH_RAMP_PROFILE[i][0], y0: NORTH_RAMP_PROFILE[i][1], z1, y1 }));
export function northRampY(z) {
  const run = rampRuns.find(r => z >= r.z0 && z <= r.z1);
  return run ? run.y0 + (z - run.z0) * (run.y1 - run.y0) / (run.z1 - run.z0) : null;
}

export const NORTH_ROUTE = Object.freeze({
  port: Object.freeze({ x: 0, y: 200, z: 100 }),
  transfer: Object.freeze({ x: 0, y: 200, z: 112 }),
  lift: Object.freeze({ x: 0, z: 112, y0: 24, y1: 200 }),
  hangar: NORTH_HANGAR,
  ramp: Object.freeze({ x: -34, halfWidth: 3, z0: 48, z1: 80, y0: 0, y1: 24 }),
  bridge: Object.freeze({ x: -34, halfWidth: 3, z0: 80, z1: 112, y: 24 }),
  landing: Object.freeze({ x0: -38, x1: -30, z0: 106, z1: 118, y: 24 }),
  berth1: Object.freeze({ x: NORTH_HANGAR.x0 + NORTH_HANGAR.w / 14, y: NORTH_HANGAR.y, z: NORTH_HANGAR.z0 + 6.4 }),
});

const inRect = (x, z, x0, x1, z0, z1) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

// Return the route deck height in flat ring coordinates, or null off-route.
export function transitSurface(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  const h = NORTH_HANGAR, r = NORTH_ROUTE;
  if (inRect(x, z, h.x0, h.x0 + h.w, h.z0, h.z0 + h.d)) return h.y;
  if (inRect(x, z, r.landing.x0, r.landing.x1, r.landing.z0, r.landing.z1)) return r.landing.y;
  if (Math.abs(x - r.bridge.x) <= r.bridge.halfWidth && z >= r.bridge.z0 && z <= r.bridge.z1) return r.bridge.y;
  if (Math.abs(x - r.ramp.x) <= r.ramp.halfWidth && z >= r.ramp.z0 && z <= r.ramp.z1)
    return northRampY(z);
  return null;
}

// The bridge and hangar are sealed; the ramp stays inside the habitat shell.
// Also include the glass cargo shaft for the scripted native-frame transfer.
export function transitInside(x, y, z) {
  if (![x, y, z].every(Number.isFinite)) return false;
  if (Math.abs(x) <= 5.5 && Math.abs(z - NORTH_ROUTE.lift.z) <= 5.5 && y >= NORTH_ROUTE.lift.y0 - 0.5 && y <= NORTH_ROUTE.lift.y1 + 8) return true;
  if (Math.abs(x) <= 6 && z >= 99.5 && z <= 112.5 && y >= 194 && y <= 207) return true;
  const floor = transitSurface(x, z);
  return floor !== null && y > floor + 0.1 && y < floor + 13.5;
}

export function transitBlockers() {
  const out = [], { ramp, bridge, landing } = NORTH_ROUTE;
  for (const side of [-1, 1]) {
    const x = ramp.x + side * (ramp.halfWidth + 0.05);
    for (const run of rampRuns) {
      if (run.y0 === run.y1) continue;
      for (let z0 = run.z0; z0 < run.z1; z0 += 2) {
        const z1 = Math.min(run.z1, z0 + 2), y = northRampY((z0 + z1) / 2) + 0.55;
        out.push({ s: [x, z0, x, z1], r: 0.16, y });
      }
    }
    const bx = bridge.x + side * (bridge.halfWidth + 0.05);
    out.push({ s: [bx, bridge.z0, bx, side > 0 ? bridge.z1 - 6 : bridge.z1], r: 0.16, y: bridge.y + 1.1 });
  }
  out.push({ s: [landing.x0, landing.z0, landing.x0, landing.z1], r: 0.16, y: landing.y + 1.1 });
  return out;
}

function addBoxes(THREE, parent, specs, material, merge, name) {
  if (!specs.length) return;
  const geos = specs.map(({ w, h, d, x, y, z, rx = 0 }) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    g.translate(x, y, z);
    return g;
  });
  let geometry = null;
  try { if (typeof merge === 'function') geometry = merge(geos); } catch {}
  if (geometry) {
    for (const g of geos) g.dispose();
    const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.noOcc = true; parent.add(mesh);
    return;
  }
  geos.forEach((g, i) => {
    const mesh = new THREE.Mesh(g, material); mesh.name = `${name}-${i}`; mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.noOcc = true; parent.add(mesh);
  });
}

export function createTransitKit({ THREE, ST, canvasTex, merge }) {
  const group = new THREE.Group(); group.name = 'northTransit';
  const route = new THREE.Group(); route.name = 'northWalkConnector'; group.add(route);
  const native = new THREE.Group(); native.name = 'northCargoLift'; native.userData.ringNative = true; group.add(native);
  const deck = ST.deck || ST.hullDark || ST.shell, frame = ST.frame || ST.shell;
  const glass = ST.glass || new THREE.MeshPhysicalMaterial({ color: 0x72c6bd, roughness: 0.18, metalness: 0.08, transparent: true, opacity: 0.22, side: THREE.DoubleSide });
  const cyan = ST.glow ? ST.glow('#72C6BD', 1.3) : new THREE.MeshBasicMaterial({ color: 0x72c6bd });
  const { ramp, bridge, landing } = NORTH_ROUTE, half = ramp.halfWidth;

  // Flat-ring route: continuous ramp, level enclosed bridge and a side apron
  // that meets the west wall of the fixed hangar without blocking its berth aisle.
  addBoxes(THREE, route, [
    ...rampRuns.map(r => { const a = Math.atan2(r.y1 - r.y0, r.z1 - r.z0); return { w: 6, h: 0.4, d: Math.hypot(r.z1 - r.z0, r.y1 - r.y0), x: ramp.x, y: (r.y0 + r.y1) / 2 - 0.2 * Math.cos(a), z: (r.z0 + r.z1) / 2 + 0.2 * Math.sin(a), rx: -a }; }),
    { w: 6, h: 0.4, d: 32, x: bridge.x, y: 23.8, z: 96 },
    { w: landing.x1 - landing.x0, h: 0.4, d: landing.z1 - landing.z0, x: (landing.x0 + landing.x1) / 2, y: 23.8, z: (landing.z0 + landing.z1) / 2 },
  ], deck, merge, 'northRouteDeck');

  const rampPosts = [], rampTops = [], rampGlass = [];
  for (const [z, y] of NORTH_RAMP_PROFILE) {
    for (const side of [-1, 1]) rampPosts.push({ w: 0.18, h: 6.4, d: 0.18, x: ramp.x + side * half, y: y + 3.2, z });
    rampTops.push({ w: 6, h: 0.18, d: 0.18, x: ramp.x, y: y + 6.4, z });
  }
  const rampRails = [];
  for (const run of rampRuns) {
    const z = (run.z0 + run.z1) / 2, y = (run.y0 + run.y1) / 2, slope = Math.atan2(run.y1 - run.y0, run.z1 - run.z0), length = Math.hypot(run.z1 - run.z0, run.y1 - run.y0);
    rampGlass.push({ w: 6, h: 0.08, d: length, x: ramp.x, y: y + 6.3, z, rx: -slope });
    if (run.y0 !== run.y1) for (const side of [-1, 1]) rampRails.push({ w: 0.12, h: 0.12, d: length, x: ramp.x + side * half, y: y + 1.1, z, rx: -slope });
  }
  addBoxes(THREE, route, rampPosts, frame, merge, 'northRampFrames');
  addBoxes(THREE, route, rampTops, frame, merge, 'northRampCrossbeams');
  addBoxes(THREE, route, rampGlass, glass, merge, 'northRampGlazing');
  addBoxes(THREE, route, rampRails, frame, merge, 'northRampRails');

  const bridgeFrames = [], bridgeGlass = [];
  for (let z = bridge.z0; z <= bridge.z1; z += 8) {
    for (const side of [-1, 1]) {
      if (side > 0 && z === bridge.z1) continue; // keep the east-side landing opening clear
      bridgeFrames.push({ w: 0.18, h: 6.2, d: 0.18, x: bridge.x + side * half, y: bridge.y + 3.1, z });
    }
    bridgeFrames.push({ w: 6, h: 0.18, d: 0.18, x: bridge.x, y: bridge.y + 6.2, z });
  }
  bridgeGlass.push({ w: 6, h: 0.08, d: 32, x: bridge.x, y: bridge.y + 6.1, z: 96 });
  bridgeGlass.push({ w: 0.08, h: 6.0, d: 32, x: bridge.x - half + 0.05, y: bridge.y + 3.0, z: 96 });
  bridgeGlass.push({ w: 0.08, h: 6.0, d: 26, x: bridge.x + half - 0.05, y: bridge.y + 3.0, z: 93 });
  addBoxes(THREE, route, bridgeFrames, frame, merge, 'northBridgeFrames');
  addBoxes(THREE, route, bridgeGlass, glass, merge, 'northBridgeGlazing');
  addBoxes(THREE, route, [
    { w: 0.12, h: 0.06, d: 32, x: bridge.x - half + 0.3, y: bridge.y + 0.12, z: 96 },
    { w: 0.12, h: 0.06, d: 32, x: bridge.x + half - 0.3, y: bridge.y + 0.12, z: 96 },
    { w: 0.12, h: 0.06, d: 32, x: bridge.x, y: bridge.y + 0.12, z: 96 },
  ], cyan, merge, 'northRouteLights');

  // Native-axis cargo path: sealed elbow from the +Z docking hatch to a
  // transparent vertical lift centered over the hangar's central taxi aisle.
  const shaft = NORTH_ROUTE.lift, shaftW = 11, shaftH = shaft.y1 - shaft.y0, shaftMid = (shaft.y0 + shaft.y1) / 2, edge = shaftW / 2;
  const nativeFrames = [], nativeGlass = [];
  for (const side of [-1, 1]) {
    nativeFrames.push({ w: 0.42, h: shaftH, d: 0.42, x: side * edge, y: shaftMid, z: shaft.z - edge });
    nativeFrames.push({ w: 0.42, h: shaftH, d: 0.42, x: side * edge, y: shaftMid, z: shaft.z + edge });
    nativeFrames.push({ w: 0.42, h: shaftH, d: 0.42, x: side * edge, y: shaftMid, z: shaft.z });
  }
  nativeGlass.push({ w: shaftW - 0.6, h: shaftH, d: 0.08, x: 0, y: shaftMid, z: shaft.z - edge });
  nativeGlass.push({ w: shaftW - 0.6, h: shaftH, d: 0.08, x: 0, y: shaftMid, z: shaft.z + edge });
  nativeGlass.push({ w: 0.08, h: shaftH, d: shaftW - 0.6, x: -edge, y: shaftMid, z: shaft.z });
  nativeGlass.push({ w: 0.08, h: shaftH, d: shaftW - 0.6, x: edge, y: shaftMid, z: shaft.z });
  for (let y = shaft.y0; y <= shaft.y1; y += 22) {
    nativeFrames.push({ w: shaftW, h: 0.2, d: 0.2, x: 0, y, z: shaft.z - edge });
    nativeFrames.push({ w: shaftW, h: 0.2, d: 0.2, x: 0, y, z: shaft.z + edge });
    nativeFrames.push({ w: 0.2, h: 0.2, d: shaftW, x: -edge, y, z: shaft.z });
    nativeFrames.push({ w: 0.2, h: 0.2, d: shaftW, x: edge, y, z: shaft.z });
  }
  addBoxes(THREE, native, nativeFrames, frame, merge, 'northLiftFrame');
  addBoxes(THREE, native, nativeGlass, glass, merge, 'northLiftGlass');
  addBoxes(THREE, native, [
    { w: shaftW, h: 0.4, d: 6.5, x: 0, y: 199.8, z: 103.25 },
    { w: shaftW, h: 0.4, d: 12, x: 0, y: 23.8, z: shaft.z },
    { w: shaftW, h: 0.18, d: 12, x: 0, y: 206.1, z: 106 },
    { w: 0.18, h: 11.8, d: 12, x: -edge, y: 200, z: 106 },
    { w: 0.18, h: 11.8, d: 12, x: edge, y: 200, z: 106 },
  ], frame, merge, 'northDockTransferArm');
  addBoxes(THREE, native, [
    { w: 0.14, h: shaftH, d: 0.14, x: -edge + 0.45, y: shaftMid, z: shaft.z },
    { w: 0.14, h: shaftH, d: 0.14, x: edge - 0.45, y: shaftMid, z: shaft.z },
  ], cyan, merge, 'northLiftGuides');

  // A legible passenger terminal sits beside the west landing; the E action is
  // supplied by world.js at this same position, so the sign and interaction coincide.
  const signTexture = canvasTex(512, 128, (c, W, H) => {
    c.fillStyle = '#10151D'; c.fillRect(0, 0, W, H); c.fillStyle = '#F2C06B'; c.fillRect(0, 0, 10, H);
    c.fillStyle = '#F4F1E9'; c.font = '600 34px Inter, system-ui, sans-serif'; c.textBaseline = 'middle'; c.fillText('NORTH DOCK', 30, 47);
    c.fillStyle = '#72C6BD'; c.font = '500 22px Inter, system-ui, sans-serif'; c.fillText('E  ·  LIFT TO CENTRAL HUB', 30, 91);
  });
  const terminal = new THREE.Group(); terminal.name = 'northDockTerminal'; terminal.position.set(-36.5, 27.2, 112); route.add(terminal);
  const backing = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.6, 4.8), ST.panel || frame); backing.name = 'northDockTerminalBacking'; terminal.add(backing);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.25).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ map: signTexture, side: THREE.DoubleSide }));
  face.name = 'northDockTerminalSign'; face.position.x = 0.12; face.userData.noOcc = true; terminal.add(face);

  group.userData.route = NORTH_ROUTE;
  return { group, blockers: transitBlockers() };
}
