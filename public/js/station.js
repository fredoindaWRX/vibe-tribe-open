// Orbital garden-city kit. Design language after The Venus Project's circular cities (smooth white shells, ribbon
// windows, a central dome, ring roads and green belts), built from our own shapes: ring-roofed pods with a skylight,
// glass corridors, the city disc, lens-shaped tower decks, holo signs.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxUV } from './castle.js';
import { RING_R, RING_C, frameAt } from './ring.js';
import { homesCatalog } from './homes-catalog.js';

const TAU = Math.PI * 2;
const strip = g => { if (g.index) g = g.toNonIndexed(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
export const merge = list => mergeGeometries(list.map(strip));

export function createStationKit({ pbr, canvasTex, PAL }) {
  // Neutral titanium shells use shared PBR normals with procedural painted panels and seam relief.
  const hullPbr = pbr('smooth_concrete_floor', 1);
  const hullColorMap = canvasTex(256, 256, (c, W, H) => {
    c.fillStyle = '#d8dbda'; c.fillRect(0, 0, W, H);
    for (let row = 0; row < 4; row++) {
      const y = row * H / 4, offset = row % 2 ? W / 8 : 0;
      for (let x = -W / 8 + offset; x < W; x += W / 4) {
        c.fillStyle = row % 2 ? '#d1d5d5' : '#d9dcda'; c.fillRect(x + 2, y + 2, W / 4 - 4, H / 4 - 4);
        c.fillStyle = 'rgba(74,86,90,.28)'; c.fillRect(x, y, 1.4, H / 4);
        c.fillStyle = 'rgba(245,246,243,.72)'; c.fillRect(x + 1.5, y, 0.7, H / 4);
      }
      c.fillStyle = 'rgba(71,82,86,.24)'; c.fillRect(0, y, W, 1.4);
      c.fillStyle = 'rgba(248,248,244,.68)'; c.fillRect(0, y + 1.5, W, 0.7);
    }
    let n = 19331;
    for (let i = 0; i < 1200; i++) {
      n = (n * 48271) % 2147483647; const x = n % W;
      n = (n * 48271) % 2147483647; const y = n % H, shade = 110 + (n % 52);
      c.fillStyle = 'rgba(' + shade + ',' + shade + ',' + shade + ',.055)'; c.fillRect(x, y, 1, 1);
    }
  });
  const seamMap = canvasTex(256, 256, (c, W, H) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, W, H);
    for (let row = 0; row < 4; row++) {
      const y = row * H / 4, offset = row % 2 ? W / 8 : 0;
      for (let x = -W / 8 + offset; x < W; x += W / 4) {
        c.fillStyle = '#525252'; c.fillRect(x, y, 1.4, H / 4);
        c.fillStyle = '#a5a5a5'; c.fillRect(x + 1.5, y, 0.8, H / 4);
      }
      c.fillStyle = '#5a5a5a'; c.fillRect(0, y, W, 1.3);
      c.fillStyle = '#a2a2a2'; c.fillRect(0, y + 1.4, W, 0.7);
    }
    let n = 71423;
    for (let i = 0; i < 900; i++) {
      n = (n * 48271) % 2147483647;
      const x = n % W; n = (n * 48271) % 2147483647;
      const y = n % H, shade = 105 + (n % 55);
      c.fillStyle = 'rgba(' + shade + ',' + shade + ',' + shade + ',.16)'; c.fillRect(x, y, 1, 1);
    }
  }, false);
  const masonryMap = canvasTex(384, 384, (c, W, H) => {
    const cols = 4, rows = 6, bw = W / cols, bh = H / rows;
    const blocks = ['#d8cfbf', '#d2c8b6', '#ded5c6', '#cbc1af', '#d6cdbc', '#d9d0c0'];
    c.fillStyle = '#b7ad9b'; c.fillRect(0, 0, W, H);
    for (let row = 0; row < rows; row++) {
      const y = row * bh, offset = row % 2 ? bw * 0.5 : 0;
      for (let x = -bw + offset; x < W; x += bw) {
        const col = Math.floor((x + bw - offset) / bw), color = blocks[(row * 5 + ((col % cols) + cols) % cols) % blocks.length];
        c.fillStyle = color; c.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        c.fillStyle = 'rgba(255,250,238,.2)'; c.fillRect(x + 3, y + 3, bw - 6, 1.1);
        c.fillStyle = 'rgba(83,75,62,.13)'; c.fillRect(x + 2, y + bh - 3, bw - 4, 1.1);
      }
    }
    let n = 81371;
    for (let i = 0; i < 1600; i++) {
      n = (n * 48271) % 2147483647; const x = n % W;
      n = (n * 48271) % 2147483647; const y = n % H;
      c.fillStyle = (n & 1) ? 'rgba(255,248,231,.05)' : 'rgba(70,65,56,.028)'; c.fillRect(x, y, 1, 1);
    }
  });
  const masonryRelief = canvasTex(384, 384, (c, W, H) => {
    const cols = 4, rows = 6, bw = W / cols, bh = H / rows;
    c.fillStyle = '#777777'; c.fillRect(0, 0, W, H);
    for (let row = 0; row < rows; row++) {
      const y = row * bh, offset = row % 2 ? bw * 0.5 : 0;
      for (let x = -bw + offset; x < W; x += bw) {
        c.fillStyle = '#646464'; c.fillRect(x, y, bw, bh);
        c.fillStyle = '#858585'; c.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        c.fillStyle = '#929292'; c.fillRect(x + 3, y + 3, bw - 6, 1.1);
      }
    }
    let n = 4817;
    for (let i = 0; i < 900; i++) {
      n = (n * 48271) % 2147483647; const x = n % W;
      n = (n * 48271) % 2147483647; const y = n % H;
      c.fillStyle = (n & 1) ? 'rgba(255,255,255,.11)' : 'rgba(0,0,0,.08)'; c.fillRect(x, y, 1, 1);
    }
  }, false);
  for (const t of [hullColorMap, seamMap, masonryMap, masonryRelief]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1); }
  const shellMat = new THREE.MeshPhysicalMaterial({ color: 0x8c969a, map: hullColorMap, normalMap: hullPbr.normalMap, normalScale: new THREE.Vector2(0.3, 0.3), bumpMap: seamMap, bumpScale: 0.028, roughness: 0.65, metalness: 0.42, clearcoat: 0.12, clearcoatRoughness: 0.48 });
  const terraceMasonry = new THREE.MeshStandardMaterial({ color: 0xe4dac8, map: masonryMap, normalMap: hullPbr.normalMap, normalScale: new THREE.Vector2(0.16, 0.16), bumpMap: masonryRelief, bumpScale: 0.022, roughness: 0.94, metalness: 0, side: THREE.DoubleSide });
  const hull = shellMat, frame = shellMat;
  const hullDark = new THREE.MeshPhysicalMaterial({ color: 0x7e898c, map: hullColorMap, normalMap: hullPbr.normalMap, normalScale: new THREE.Vector2(0.3, 0.3), bumpMap: seamMap, bumpScale: 0.028, roughness: 0.68, metalness: 0.38, clearcoat: 0.08 });
  const panel = hullDark;
  const grate = pbr('anti_skid_tiles', 2, { color: 0xe2e0da });
  const deck = pbr('hexagonal_concrete_paving', 4, { color: 0xcfccc4 });
  const ribbon = new THREE.MeshPhysicalMaterial({ color: 0x15303a, metalness: 0.2, roughness: 0.06, transparent: true, opacity: 0.62, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xd4ecf7, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.05, envMapIntensity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  const glow = (c, k = 1.8) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: false });
  const cyan = glow('#9fe8ff', 1.6), white = glow('#fff4e0', 2.2);

  // a glass dome over a round floor: doors are gaps cut down to the floor, closed by a glass panel when nothing is docked there
  function dome({ r, hy = 1, doors = [], half = 0.2, doorH = 3, ribs = 12, accent = PAL.screens }) {
    const g = new THREE.Group(), H = r * hy, td = Math.acos(Math.min(0.98, doorH / H));
    const sph = (a0, a1, t0, t1, ws) => new THREE.SphereGeometry(r, Math.max(3, Math.ceil(ws * (a1 - a0) / TAU)), Math.max(2, Math.ceil((t1 - t0) * 10)), Math.PI - a1, a1 - a0, t0, t1 - t0).scale(1, hy, 1);
    const parts = [new THREE.SphereGeometry(r, 72, 12, 0, TAU, 0, td).scale(1, hy, 1)];
    const ds = [...doors].sort((a, b) => a - b), n = ds.length;
    for (let i = 0; i < n; i++) { const a0 = ds[i] + half, a1 = (i + 1 < n ? ds[i + 1] : ds[0] + TAU) - half; if (a1 > a0) parts.push(sph(a0, a1, td, Math.PI / 2, 72)); }
    if (!n) parts.push(sph(0, TAU, td, Math.PI / 2, 72));
    const shell = new THREE.Mesh(merge(parts), glass); shell.renderOrder = 5; g.add(shell);
    const doorMeshes = ds.map(a => { const m = new THREE.Mesh(sph(a - half, a + half, td, Math.PI / 2, 72), glass); m.renderOrder = 5; g.add(m); return { a, mesh: m }; });
    // ribs: meridians, stopping above any door they would cross
    const fr = [];
    for (let k = 0; k < ribs; k++) {
      const a = k * TAU / ribs, inDoor = ds.some(d => Math.abs(Math.atan2(Math.sin(a - d), Math.cos(a - d))) < half + 0.04), t1 = inDoor ? td : Math.PI / 2, pts = [];
      for (let j = 0; j <= 16; j++) { const t = 0.06 + (t1 - 0.06) * j / 16; pts.push(new THREE.Vector3(Math.cos(a) * r * Math.sin(t), H * Math.cos(t), Math.sin(a) * r * Math.sin(t))); }
      fr.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, Math.max(0.07, r * 0.009), 6));
    }
    fr.push(new THREE.TorusGeometry(r * Math.sin(td), Math.max(0.07, r * 0.008), 6, 128).rotateX(Math.PI / 2).translate(0, doorH, 0));
    fr.push(new THREE.CylinderGeometry(r * 0.1, r * 0.12, 0.5, 24).translate(0, H - 0.05, 0)); // crown hub
    // airlock frames
    for (const a of ds) {
      const c = Math.cos(a), s = Math.sin(a), w = r * Math.sin(half);
      for (const sd of [-1, 1]) fr.push(new THREE.BoxGeometry(0.4, doorH, 0.28).translate(0, doorH / 2, sd * (w + 0.1)).rotateY(-a).translate(c * r * Math.cos(half), 0, s * r * Math.cos(half)));
      fr.push(new THREE.BoxGeometry(0.4, 0.32, w * 2 + 0.5).translate(0, doorH + 0.05, 0).rotateY(-a).translate(c * r * Math.cos(half), 0, s * r * Math.cos(half)));
    }
    const fm = new THREE.Mesh(merge(fr), frame); fm.castShadow = true; g.add(fm);
    g.add(baseRing(r, ds, half, accent));
    g.userData.doors = doorMeshes; g.userData.glass = [shell, ...doorMeshes.map(d => d.mesh)];
    return g;
  }
  // base curb with a light strip, broken at the doors
  function baseRing(r, ds, half, accent) {
    const g = new THREE.Group(), n = ds.length, curb = [], led = [];
    const arcs = n ? ds.map((d, i) => [d + half, (i + 1 < n ? ds[i + 1] : ds[0] + TAU) - half]) : [[0, TAU]];
    for (const [a0, a1] of arcs) {
      if (a1 <= a0) continue;
      curb.push(new THREE.CylinderGeometry(r + 0.12, r + 0.18, 0.42, Math.ceil(96 * (a1 - a0) / TAU), 1, true, Math.PI / 2 - a1, a1 - a0).translate(0, 0.21, 0));
      led.push(new THREE.CylinderGeometry(r + 0.2, r + 0.2, 0.06, Math.ceil(96 * (a1 - a0) / TAU), 1, true, Math.PI / 2 - a1, a1 - a0).translate(0, 0.3, 0));
    }
    if (curb.length) { const cm = new THREE.Mesh(merge(curb), hullDark); cm.receiveShadow = true; g.add(cm); g.add(new THREE.Mesh(merge(led), glow(accent, 1.4))); }
    return g;
  }
  // a pod: clear glass walls with airlock doors, a dark ribbon window above, and a smooth white ring roof
  // whose skylight lets you look in from the map
  const podCache = {};
  function podRoofGeo(r, wallH) {
    const k = r + ':' + wallH; if (podCache[k]) return podCache[k];
    const ri = r * 0.7, pts = [[ri, wallH + 0.95], [ri - 0.12, wallH + 1.18], [ri + 0.45, wallH + 1.3], [r * 0.88, wallH + 1.02], [r + 0.2, wallH + 0.42], [r + 0.38, wallH + 0.16], [r + 0.1, wallH - 0.02], [r - 0.6, wallH + 0.02], [ri + 0.3, wallH + 0.5], [ri, wallH + 0.95]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.LatheGeometry(pts, 128); g.computeVertexNormals(); return podCache[k] = g;
  }
  // Ten shell families keep the shared airlock footprint but give each pod a different architectural mass.
  const STYLES = ['ring', 'wave', 'terrace', 'canopy', 'halo', 'pleat', 'petal', 'swell', 'tilt', 'spire'];
  const tints = ['#15303a', '#2a2118', '#1b2236', '#1f3029', '#30202a'], ribbonCache = {};
  const ribbonOf = c => ribbonCache[c] || (ribbonCache[c] = Object.assign(ribbon.clone(), { color: new THREE.Color(c) }));
  // a ring roof: lathe profile from the skylight lip (ri) out past the wall (ro), thickness th
  function ringRoofGeo(ri, ro, y, th, segs = 128) {
    const pts = [[ri, y + th * 0.85], [ri - 0.12, y + th * 1.05], [ri + 0.4, y + th * 1.18], [ri + (ro - ri) * 0.6, y + th * 0.95], [ro - 0.15, y + th * 0.38], [ro, y + th * 0.14], [ro - 0.25, y - 0.02], [ro - 0.9, y + 0.02], [ri + 0.3, y + th * 0.45], [ri, y + th * 0.85]].map(([x, yy]) => new THREE.Vector2(x, yy));
    const g = new THREE.LatheGeometry(pts, segs); g.computeVertexNormals(); return g;
  }
  const bend = (g, f) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) + f(Math.atan2(z, x), Math.hypot(x, z))); } g.computeVertexNormals(); return g; };
  function pod({ r, doors = [], half = 0.2, doorH = 2.9, accent = PAL.screens, seed = 1, style }) {
    let sd = seed % 2147483646 + 1; const q = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    style = STYLES.includes(style) || style === 'atrium' ? style : STYLES[Math.abs(seed) % STYLES.length];
    const g = new THREE.Group(), ds = [...doors].sort((a, b) => a - b), n = ds.length;
    const wallBase = { ring: 4.2, wave: 4.35, terrace: 4.15, canopy: 4.05, halo: 4.2, pleat: 4.35, atrium: 4.6, petal: 4.05, swell: 4.4, tilt: 4.25, spire: 4.15 }[style] || 4.2;
    const wallH = +(wallBase + q() * 0.28).toFixed(2), rib = ribbonOf(tints[Math.floor(q() * tints.length)]);
    const cyl = (a0, a1, y0, y1, rr = r) => new THREE.CylinderGeometry(rr, rr, y1 - y0, Math.max(3, Math.ceil(128 * (a1 - a0) / TAU)), 1, true, Math.PI / 2 - a1, a1 - a0).translate(0, (y0 + y1) / 2, 0);
    const walls = [];
    for (let i = 0; i < n; i++) { const a0 = ds[i] + half, a1 = (i + 1 < n ? ds[i + 1] : ds[0] + TAU) - half; if (a1 > a0) walls.push(cyl(a0, a1, 0.4, doorH)); }
    if (!n) walls.push(cyl(0, TAU, 0.4, doorH));
    const add = (geo, mat, ro = 0) => { const m = new THREE.Mesh(geo, mat); if (ro) m.renderOrder = ro; if (mat === shellMat || mat === hullDark) { m.castShadow = true; m.receiveShadow = true; } g.add(m); return m; };
    add(merge(walls), glass, 5);
    const doorMeshes = ds.map(a => ({ a, mesh: add(cyl(a - half, a + half, 0.02, doorH), glass, 5) }));
    add(cyl(0, TAU, doorH, wallH + 0.05), rib, 4);
    const fr = [];
    for (const a of ds) { const w = r * Math.sin(half); for (const s2 of [-1, 1]) fr.push(new THREE.BoxGeometry(0.34, doorH, 0.22).translate(0, doorH / 2, s2 * (w + 0.08)).rotateY(-a).translate(Math.cos(a) * r * Math.cos(half), 0, Math.sin(a) * r * Math.cos(half))); }
    if (style === 'ring') fr.push(new THREE.TorusGeometry(r + 0.02, 0.07, 6, 128).rotateX(Math.PI / 2).translate(0, doorH, 0));
    // vertical mullions give the glass a rhythm of its own
    const mul = 6 + Math.floor(q() * 10), mo = q() * TAU;
    for (let k = 0; k < mul; k++) { const ang = mo + k * TAU / mul; if (ds.some(d => Math.abs(Math.atan2(Math.sin(ang - d), Math.cos(ang - d))) < half + 0.12)) continue; fr.push(new THREE.BoxGeometry(0.12, doorH - 0.4, 0.12).translate(Math.cos(ang) * (r + 0.03), 0.4 + (doorH - 0.4) / 2, Math.sin(ang) * (r + 0.03))); }
    add(merge(fr), shellMat);
    g.add(baseRing(r, ds, half, accent));
    const glowRing = (rr, y, t = 0.05) => g.add(new THREE.Mesh(new THREE.TorusGeometry(rr, t, 6, 96).rotateX(Math.PI / 2).translate(0, y, 0), glow(accent, 1.6)));
    const skylight = (rr, y) => { add(new THREE.CircleGeometry(rr, 64).rotateX(-Math.PI / 2).translate(0, y, 0), glass, 5); glowRing(rr + 0.12, y + 0.05); };
    const th = 0.95 + q() * 0.32, ri = r * (0.54 + q() * 0.08), ro = r + 0.25 + q() * 0.3;
    const radialLift = d => Math.max(0, Math.min(1, (d - ri + 0.08) / (ro - ri)));
    if (style === 'ring') {
      const ri0 = r * 0.52;
      add(ringRoofGeo(ri0, r + 0.3, wallH, 1.15 + q() * 0.2), shellMat);
      skylight(ri0, wallH + 1.1);
    } else if (style === 'wave') {
      const k = 4, amp = 2.25 + q() * 0.65, ph = q() * TAU, rise = amp + 0.35;
      add(bend(ringRoofGeo(ri, ro, wallH + rise, th, 192), (p, d) => amp * Math.sin(k * p + ph) * radialLift(d)), shellMat);
      skylight(ri, wallH + rise + th * 0.9);
    } else if (style === 'terrace') {
      const r2 = r * (0.59 + q() * 0.04), h2 = 2.45 + q() * 0.45;
      add(ringRoofGeo(r2 + 0.15, r + 0.25, wallH, 0.82), shellMat);
      add(cyl(0, TAU, wallH + 0.62, wallH + 0.62 + h2, r2), glass, 5);
      add(cyl(0, TAU, wallH + 0.62 + h2 * 0.62, wallH + 0.62 + h2, r2 + 0.04), rib, 4);
      add(new THREE.TorusGeometry(r2 + 0.08, 0.14, 8, 96).rotateX(Math.PI / 2).translate(0, wallH + 0.7, 0), shellMat);
      const ri2 = r2 * 0.46, y2 = wallH + 0.62 + h2;
      add(ringRoofGeo(ri2, r2 + 0.25, y2, 0.9), shellMat); skylight(ri2, y2 + 0.85);
    } else if (style === 'atrium') {
      // a ring canopy round an open sky: the hub stands open to the habitat above
      const ri0 = r * 0.64; add(ringRoofGeo(ri0, r + 0.35, wallH, 1.3, 192), shellMat); glowRing(ri0 + 0.1, wallH + 1.02, 0.07);
    } else if (style === 'canopy') {
      // a thin cantilevered disc roof with a deep overhang on slim posts, an oculus in the middle
      const ri0 = r * 0.3; add(ringRoofGeo(ri0, r + 1.5, wallH, 0.55, 160), shellMat); skylight(ri0, wallH + 0.5);
      const posts = []; for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + 0.2; if (ds.some(d => Math.abs(Math.atan2(Math.sin(a - d), Math.cos(a - d))) < half + 0.15)) continue; posts.push(new THREE.CylinderGeometry(0.07, 0.07, wallH, 10).translate(Math.cos(a) * (r + 1.15), wallH / 2, Math.sin(a) * (r + 1.15))); }
      if (posts.length) add(merge(posts), shellMat);
    } else if (style === 'halo') {
      add(ringRoofGeo(r * 0.5, r + 0.25, wallH, 0.9), shellMat); skylight(r * 0.5, wallH + 0.8);
      add(new THREE.TorusGeometry(r + 0.04, 0.2, 12, 128).rotateX(Math.PI / 2).translate(0, wallH, 0), shellMat);
      const hr = r * 0.64, hh = wallH + 5.7 + q() * 0.45;
      add(new THREE.TorusGeometry(hr, 0.34, 16, 160).rotateX(Math.PI / 2).translate(0, hh, 0), shellMat);
      glowRing(hr, hh - 0.36, 0.07);
      const braces = [];
      for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + 0.12, p0 = new THREE.Vector3(Math.cos(a) * (r - 0.35), wallH + 0.15, Math.sin(a) * (r - 0.35)), p1 = new THREE.Vector3(Math.cos(a) * hr, hh - 0.22, Math.sin(a) * hr); braces.push(new THREE.TubeGeometry(new THREE.LineCurve3(p0, p1), 12, 0.13, 8)); }
      add(merge(braces), shellMat);
    } else if (style === 'pleat') {
      // a folded-plate roof: twelve crisp pleats round a skylight
      const zig = p => { const u = ((p * 12 / TAU) % 1 + 1) % 1; return 1 - Math.abs(u * 2 - 1); };
      add(bend(ringRoofGeo(ri, ro, wallH + 0.15, th, 288), (p, d) => 0.9 * zig(p) * radialLift(d)), shellMat);
      skylight(ri, wallH + 0.15 + th * 0.9);
    } else if (style === 'petal') {
      const np = 8, sector = TAU / np, w = sector * 0.64, ph = q() * TAU;
      const prof = [[r * 0.2, wallH + 0.85], [r * 0.48, wallH + 2.7], [r * 0.86, wallH + 4.15], [r + 0.12, wallH + 2.45]].map(([x, y]) => new THREE.Vector2(x, y));
      const pet = [];
      for (let k = 0; k < np; k++) { const a = ph + k * sector, lg = new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(16), 18, a - w / 2, w); const p = lg.attributes.position; for (let i = 0; i < p.count; i++) { const ang = Math.atan2(p.getX(i), p.getZ(i)), u = Math.abs(Math.atan2(Math.sin(ang - a), Math.cos(ang - a))) / (w / 2); p.setY(i, p.getY(i) - (p.getY(i) - wallH) * Math.min(1, u * u * 0.52)); } lg.computeVertexNormals(); pet.push(lg); }
      add(merge(pet), shellMat);
      add(new THREE.CircleGeometry(r * 0.2, 48).rotateX(-Math.PI / 2).translate(0, wallH + 0.88, 0), glass, 5); glowRing(r * 0.2, wallH + 0.9, 0.055);
    } else if (style === 'swell') {
      const amp = 3.1 + q() * 0.65, ph = q() * TAU;
      add(bend(ringRoofGeo(ri, ro, wallH + 0.12, th, 192), (p, d) => amp * (0.5 + 0.5 * Math.cos(p - ph)) * radialLift(d)), shellMat);
      skylight(ri, wallH + 0.12 + th * 0.9);
    } else if (style === 'tilt') {
      const amp = 2.45 + q() * 0.45, ph = q() * TAU;
      add(bend(ringRoofGeo(ri, ro, wallH + amp + 0.38, th, 192), (p, d) => amp * Math.cos(p - ph) * radialLift(d)), shellMat);
      skylight(ri, wallH + amp + 0.38 + th * 0.9);
      const supports = [];
      for (const a of [ph, ph + Math.PI]) { const y = wallH + amp + 0.35 + amp * Math.cos(a - ph); const p0 = new THREE.Vector3(Math.cos(a) * (r - 0.55), doorH + 0.15, Math.sin(a) * (r - 0.55)), p1 = new THREE.Vector3(Math.cos(a) * (r - 0.55), y, Math.sin(a) * (r - 0.55)); supports.push(new THREE.TubeGeometry(new THREE.LineCurve3(p0, p1), 10, 0.12, 8)); }
      add(merge(supports), shellMat);
    } else if (style === 'spire') {
      add(ringRoofGeo(ri, ro, wallH, th * 0.82), shellMat); skylight(ri, wallH + th * 0.72);
      const H = 8.5 + q() * 2.2;
      add(new THREE.CylinderGeometry(0.22, 0.78, H, 24).translate(0, wallH + th + H / 2, 0), shellMat);
      const nd = 3;
      for (let k = 0; k < nd; k++) { const y = wallH + th + H * (0.32 + k * 0.21), R0 = 1.65 - k * 0.32; const ln = lens(R0, 0.48); ln.position.y = y; g.add(ln); g.add(new THREE.Mesh(new THREE.TorusGeometry(R0 * 0.94, 0.045, 6, 64).rotateX(Math.PI / 2).translate(0, y - 0.08, 0), glow(accent, 1.5))); }
      add(new THREE.SphereGeometry(0.2, 16, 10).translate(0, wallH + th + H + 0.12, 0), glow(accent, 2.2));
    }
    const portalAt = a => { const p = new THREE.Group(); p.position.set(Math.cos(a) * (r - 0.42), 0, Math.sin(a) * (r - 0.42)); p.rotation.y = -a; g.add(p); return p; };
    const pbox = (p, rad, h, wide, x, y, z, rz = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(rad, h, wide), shellMat); m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = true; p.add(m); };
    const pcurve = (p, pts, radius = 0.12, mat = shellMat) => { const path = new THREE.CatmullRomCurve3(pts.map(v => new THREE.Vector3(v[0], v[1], v[2]))), m = new THREE.Mesh(new THREE.TubeGeometry(path, 24, radius, 8, false), mat); m.castShadow = true; p.add(m); };
    const pRing = (p, radius, tube, y) => { const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, 64).rotateY(Math.PI / 2).translate(0, y, 0), shellMat); m.castShadow = true; p.add(m); };
    for (const a of ds) {
      const p = portalAt(a), w = r * Math.sin(half), side = w + 0.14;
      if (style === 'ring') continue;
      if (style === 'wave') pcurve(p, [[0, 0.22, -side], [0, 1.45, -side * 0.82], [0, 2.35, -0.82], [0, 3.7, 0], [0, 2.55, 0.82], [0, 1.35, side * 0.82], [0, 0.22, side]], 0.13);
      else if (style === 'terrace') { for (const z of [-side, side]) pbox(p, 0.34, doorH + 0.55, 0.32, 0, (doorH + 0.55) / 2, z); pbox(p, 0.38, 0.24, side * 2 + 0.58, 0, doorH + 0.16, 0); pbox(p, 0.48, 0.24, side * 2 + 0.26, 0, doorH + 0.48, 0); }
      else if (style === 'dome') pcurve(p, [[0, 0.18, -side], [0, 1.1, -side * 0.94], [0, 2.45, -side * 0.58], [0, 3.75, 0], [0, 2.45, side * 0.58], [0, 1.1, side * 0.94], [0, 0.18, side]], 0.17);
      else if (style === 'halo') pRing(p, 1.66, 0.12, 1.82);
      else if (style === 'lattice') for (const sign of [-1, 1]) { const z0 = sign * side, z1 = sign * (side + 0.7), mid = sign * (side + 0.35); pcurve(p, [[0, 0.34, z0], [0, 1.62, mid], [0, doorH, z1]], 0.075); pcurve(p, [[0, doorH, z0], [0, 1.62, mid], [0, 0.34, z1]], 0.075); }
      else if (style === 'petal') { pcurve(p, [[0, doorH - 0.06, -side], [0, doorH + 0.55, -side * 0.9], [0, wallH + 0.9, -0.28], [0, wallH + 1.25, 0]], 0.15); pcurve(p, [[0, doorH - 0.06, side], [0, doorH + 0.55, side * 0.9], [0, wallH + 0.9, 0.28], [0, wallH + 1.25, 0]], 0.15); }
      else if (style === 'swell') pcurve(p, [[0, 0.2, -side], [0, 1.55, -side * 0.72], [0, 3.65, -0.15], [0, 3.15, 0.74], [0, 1.25, side * 0.82], [0, 0.2, side]], 0.14);
      else if (style === 'tilt') { pbox(p, 0.34, doorH + 0.45, 0.32, 0, (doorH + 0.45) / 2, -side, -0.08); pbox(p, 0.34, doorH + 0.45, 0.32, 0, (doorH + 0.45) / 2, side, 0.08); pcurve(p, [[0, doorH + 0.25, -side], [0, doorH + 0.68, 0], [0, doorH + 1.12, side]], 0.17); }
      else if (style === 'spire') { pcurve(p, [[0, 0.2, -side], [0, doorH + 0.4, -side], [0, wallH + 2.55, 0]], 0.2); pcurve(p, [[0, 0.2, side], [0, doorH + 0.4, side], [0, wallH + 2.55, 0]], 0.2); }
    }
    g.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(g);
    g.userData.doors = doorMeshes; g.userData.top = bb.max.y; g.userData.wallH = wallH; g.userData.style = style; g.userData.architecture = style;
    return g;
  }
  pod.STYLES = STYLES;
  // a lens-shaped deck for the central tower
  function lens(R0, th, mat = shellMat) {
    const pts = [[0.01, -th / 2], [R0 * 0.7, -th * 0.42], [R0, -th * 0.05], [R0 * 0.98, th * 0.12], [R0 * 0.6, th * 0.45], [0.01, th / 2]].map(([x, y]) => new THREE.Vector2(x, y));
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 96), mat); m.geometry.computeVertexNormals(); m.castShadow = true; return m;
  }
  // the city disc: a smooth white platform with a grass belt, ring roads, radial avenues and a water ring at the rim
  function cityDisc(R, grass, water) {
    const g = new THREE.Group(), y0 = -0.32;
    const pts = [[0.01, y0], [R, y0], [R + 1.2, y0 - 0.3], [R + 1.6, y0 - 1.2], [R * 0.82, y0 - 4.5], [R * 0.4, y0 - 8], [0.01, y0 - 9.5]].map(([x, y]) => new THREE.Vector2(x, y));
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 160), shellMat); body.geometry.computeVertexNormals(); body.receiveShadow = true; g.add(body);
    const top = new THREE.Mesh(new THREE.CircleGeometry(R, 160).rotateX(-Math.PI / 2).translate(0, y0 + 0.02, 0), grass); top.receiveShadow = true; g.add(top);
    const roads = [];
    for (let rr = 26; rr < R - 5; rr += 18) roads.push(new THREE.RingGeometry(rr - 1.1, rr + 1.1, 160).rotateX(-Math.PI / 2));
    for (let k = 0; k < 8; k++) roads.push(new THREE.PlaneGeometry(R - 18, 2.4).rotateX(-Math.PI / 2).translate((R + 14) / 2, 0, 0).rotateY(k * Math.PI / 4 + Math.PI / 8));
    const rm = new THREE.Mesh(merge(roads), deck); rm.position.y = y0 + 0.04; rm.receiveShadow = true; g.add(rm);
    const wr = new THREE.Mesh(new THREE.RingGeometry(R - 3.4, R - 0.8, 160).rotateX(-Math.PI / 2).translate(0, y0 + 0.05, 0), water); g.add(wr);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(R + 1.45, 0.1, 6, 200).rotateX(Math.PI / 2).translate(0, y0 - 0.9, 0), glow('#ffe2b0', 1.8)));
    g.traverse(o => { if (o.isMesh) o.userData.noOcc = true; });
    return g;
  }
  // the habitat ring: a torus around the city on spokes from the central tower. Its upper half is glass with
  // sunlit slats; inside, a green valley follows the curve of the tube, lined with white terraced homes with garden roofs.
  function torus(Rt, tr, yc, { grass, hub, seed = 7, density = 1, rim = 0 }) {
    const g = new THREE.Group(); let sd = seed; const q = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const arc = (r0, a0, a1, n = 40) => { const pts = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push(new THREE.Vector2(Rt + r0 * Math.cos(a), yc + r0 * Math.sin(a))); } return pts; };
    const lathe = (pts, mat, segs = 256) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts, segs), mat); m.geometry.computeVertexNormals(); m.receiveShadow = true; g.add(m); return m; };
    const shell2 = shellMat.clone(); shell2.side = THREE.DoubleSide;
    lathe(arc(tr + 0.6, Math.PI * 0.98, Math.PI * 2.02), shell2).castShadow = true;
    const gm = grass.clone(); gm.side = THREE.DoubleSide; lathe(arc(tr - 0.1, Math.PI * 1.12, Math.PI * 1.88, 48), gm);
    const gl = lathe(arc(tr + 0.55, 0, Math.PI, 40), glass); gl.renderOrder = 6; gl.receiveShadow = false;
    // window frames across the glass, and the long sunlit slats
    const fr = [], nr = 72;
    for (let k = 0; k < nr; k++) fr.push(new THREE.TorusGeometry(tr + 0.6, 0.14, 5, 36, Math.PI).translate(Rt, yc, 0).rotateY(-k * TAU / nr));
    for (const a of [0.02, Math.PI - 0.02]) fr.push(new THREE.TorusGeometry(Rt + (tr + 0.6) * Math.cos(a), 0.35, 8, 256).rotateX(Math.PI / 2).translate(0, yc + (tr + 0.6) * Math.sin(a), 0));
    const fm = new THREE.Mesh(merge(fr), shellMat); fm.castShadow = true; g.add(fm);
    const sl = []; for (const a of [0.55, 0.95, 1.35, 1.75, 2.15, 2.55]) sl.push(new THREE.TorusGeometry(Rt + (tr + 0.62) * Math.cos(a), 0.07, 4, 256).rotateX(Math.PI / 2).translate(0, yc + (tr + 0.62) * Math.sin(a), 0));
    g.add(new THREE.Mesh(merge(sl), glow('#ffcf8a', 1.5)));
    // terraced homes: instanced white blocks with a ribbon window and a garden roof, stepping up the curve of the valley
    const walls = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), win = new THREE.BoxGeometry(1.02, 0.3, 1.02).translate(0, 0.55, 0), roof = new THREE.BoxGeometry(1.06, 0.12, 1.06).translate(0, 1.04, 0);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x6e9a4c, roughness: 0.95 });
    const spots = [], trees = [], M4 = new THREE.Matrix4(), Qn = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3();
    const cols = Math.round(TAU * Rt / 5.2);
    for (let c = 0; c < cols; c++) for (const u0 of [-6.4, -3.9, -1.4, 1.2, 3.7, 6.2]) {
      if (q() > 0.62 * density) { if (q() < 0.3) trees.push([c, u0]); continue; }
      const u = u0 + (q() - 0.5) * 0.8, th = (c + (q() - 0.5) * 0.3) * TAU / cols, floorY = yc - Math.sqrt(Math.max(0, (tr - 0.1) ** 2 - u * u));
      const w = 2.2 + q() * 2.2, d = 1.8 + q() * 1.6, h = 1.3 + Math.floor(q() * 2.4) * 1.1;
      spots.push({ x: Math.cos(th) * (Rt + u), z: Math.sin(th) * (Rt + u), y: floorY - 0.3, w, d, h, ry: -th + (q() < 0.5 ? 0 : Math.PI / 2) });
    }
    const make = (geo, mat) => { const im = new THREE.InstancedMesh(geo, mat, spots.length); spots.forEach((s, i) => { Qn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.ry); M4.compose(V.set(s.x, s.y, s.z), Qn, Sc.set(s.w, s.h, s.d)); im.setMatrixAt(i, M4); }); im.castShadow = mat === shellMat; im.receiveShadow = true; g.add(im); return im; };
    make(walls, shellMat); make(win, ribbon); make(roof, roofMat);
    g.userData.treeSpots = trees.map(([c, u]) => { const th = c * TAU / cols; return [Math.cos(th) * (Rt + u), yc - Math.sqrt(Math.max(0, (tr - 0.1) ** 2 - u * u)) - 0.1, Math.sin(th) * (Rt + u)]; });
    // spokes from the hub to the inner wall of the ring
    if (hub) { const sp = [], gl2 = []; for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + TAU / 12, p1 = new THREE.Vector3(Math.cos(a) * (Rt - tr + 0.2), yc + 1.5, Math.sin(a) * (Rt - tr + 0.2)), p0 = new THREE.Vector3(hub.x + Math.cos(a) * 3, hub.y, hub.z + Math.sin(a) * 3);
      sp.push(new THREE.TubeGeometry(new THREE.LineCurve3(p0, p1), 4, 0.75, 16)); gl2.push(new THREE.TubeGeometry(new THREE.LineCurve3(p0.clone().setY(p0.y + 0.78), p1.clone().setY(p1.y + 0.78)), 4, 0.07, 6)); }
      const spk = new THREE.Group(); const sm = new THREE.Mesh(merge(sp), shellMat); spk.add(sm, new THREE.Mesh(merge(gl2), glow('#ffcf8a', 1.4))); g.add(spk); g.userData.spokes = spk; }
    // short bridges from the city's rim to the ring
    if (rim) { const br = []; for (let k = 0; k < 6; k++) { const a = k * TAU / 6, L = Rt - tr - rim + 1; br.push(new THREE.BoxGeometry(L, 0.5, 3).translate(rim + L / 2 - 0.5, -0.6, 0).rotateY(-a)); for (const s2 of [-1, 1]) br.push(new THREE.BoxGeometry(L, 0.9, 0.12).translate(rim + L / 2 - 0.5, 0.1, s2 * 1.45).rotateY(-a)); } const bm = new THREE.Mesh(merge(br), shellMat); bm.castShadow = true; g.add(bm); }
    g.traverse(o => { if (o.isMesh) o.userData.noOcc = true; });
    return g;
  }
  // a glass corridor along +x from 0 to len, floor at y 0
  const corrCache = {};
  function corridor(len) {
    const key = len.toFixed(2); if (corrCache[key]) return corrCache[key].clone();
    const g = new THREE.Group(), R = 1.75, K = 1.75;
    const tube = new THREE.CylinderGeometry(R, R, len, 28, 1, true, Math.PI, Math.PI).rotateZ(-Math.PI / 2).scale(1, K, 1).translate(len / 2, 0, 0);
    const t = new THREE.Mesh(tube, glass); t.renderOrder = 5; g.add(t);
    const ribs = [], n = Math.max(2, Math.round(len / 1.8));
    for (let i = 0; i <= n; i++) ribs.push(new THREE.TorusGeometry(R, 0.075, 6, 24, Math.PI).rotateY(Math.PI / 2).scale(1, K, 1).translate(i * len / n, 0, 0));
    for (const sd of [-1, 1]) ribs.push(new THREE.BoxGeometry(len, 0.14, 0.3).translate(len / 2, 0.07, sd * (R - 0.1)));
    const rm = new THREE.Mesh(merge(ribs), frame); rm.castShadow = true; g.add(rm);
    const fl = new THREE.Mesh(boxUV(new THREE.BoxGeometry(len, 0.08, R * 2 - 0.2).translate(len / 2, -0.03, 0), 1.2), grate); fl.receiveShadow = true; g.add(fl);
    const leds = []; for (const sd of [-1, 1]) leds.push(new THREE.BoxGeometry(len, 0.04, 0.05).translate(len / 2, 0.16, sd * (R - 0.28)));
    g.add(new THREE.Mesh(merge(leds), cyan));
    g.traverse(o => { if (o.isMesh) o.userData.noOcc = true; });
    corrCache[key] = g; return g.clone();
  }
  // the hull under a deck cell: tapered plating with a keel and running lights
  const hullCache = {};
  function underside(size) {
    if (hullCache[size]) return hullCache[size].clone();
    const geo = new THREE.BoxGeometry(size - 0.1, 4.2, size - 0.1, 4, 2, 4), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0) { const k = y < -1 ? 0.62 : 0.84; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } }
    geo.translate(0, -3.1, 0); geo.computeVertexNormals();
    const g = new THREE.Group(), m = new THREE.Mesh(boxUV(geo, 6), hullDark); m.receiveShadow = true; g.add(m);
    const keel = new THREE.Mesh(boxUV(new THREE.CylinderGeometry(size * 0.18, size * 0.05, 5, 8).translate(0, -7, 0), 2), hull); g.add(keel);
    const lp = []; for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) lp.push(new THREE.SphereGeometry(0.16, 10, 6).translate(x * (size / 2 - 0.4), -1.05, z * (size / 2 - 0.4)));
    g.add(new THREE.Mesh(merge(lp), white));
    hullCache[size] = g; return g.clone();
  }
  // floating holographic text
  function holo(text, w = 6, color = '#9fe8ff') {
    const t = canvasTex(1024, 256, (g, W, H) => {
      g.clearRect(0, 0, W, H); g.strokeStyle = color; g.globalAlpha = 0.5; g.lineWidth = 4; g.strokeRect(6, 6, W - 12, H - 12); g.globalAlpha = 1;
      for (let y = 10; y < H; y += 6) { g.fillStyle = 'rgba(159,232,255,.05)'; g.fillRect(0, y, W, 2); }
      g.font = '700 110px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = color; g.shadowBlur = 24; g.fillStyle = color; g.fillText(text, W / 2, H / 2 + 6);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.userData.noOcc = true; return m;
  }
  // a starfield with a faint galactic band, as an equirect background
  // The habitat ring (Stanford torus): flat green land across the tube, a river and promenade on each side,
  // white terraced homes stepping up both walls, a glass arch overhead, six spokes to the hub on the axis.
  // Built directly in ring coordinates: profile points are (height above the floor, z across the ring).
  function habitat({ grass, water, seed = 5, density = 1, routeClearance = null }) {
    const g = new THREE.Group(); g.userData.ringNative = true;
    const signedRingX = x => ((x + RING_C / 2) % RING_C + RING_C) % RING_C - RING_C / 2;
    const northRampBlocked = (x, z, padding = 0) => Math.abs(signedRingX(x) + 34) <= 3 + padding && z >= 48 - padding && z <= 80 + padding;
    const routeBlocked = (x, z, padding = 0.12) => northRampBlocked(x, z, padding) || (typeof routeClearance === 'function' && routeClearance(((x % RING_C) + RING_C) % RING_C, z, padding));
    const footprintRouteBlocked = (x, z, w, d) => {
      const nx = Math.max(1, Math.ceil(w / 0.5)), nz = Math.max(1, Math.ceil(d / 0.5));
      for (let ix = 0; ix <= nx; ix++) for (let iz = 0; iz <= nz; iz++)
        if (routeBlocked(x - w / 2 + w * ix / nx, z - d / 2 + d * iz / nz, 0)) return true;
      return false;
    };
    // the map view is a cutaway: roof and the near (+z) wall hide while you look down on the city
    const roof = new THREE.Group(), near = new THREE.Group(); g.add(roof, near); g.userData.cut = [roof, near];
    const ds = m => { const c = m.clone(); c.side = THREE.DoubleSide; return c; };
    let sd = seed; const q = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const SEG = 720;
    // a profile [[h, z], ...] swept all the way round the axis
    const profileGeo = (prof, segs = SEG) => new THREE.LatheGeometry(prof.map(([h, z]) => new THREE.Vector2(RING_R - h, z)), segs).rotateX(Math.PI / 2).translate(0, RING_R, 0);
    const lathe = (prof, mat, uS = 0, segs = SEG, to = g) => {
      const geo = profileGeo(prof, segs);
      if (uS) { const uv = geo.attributes.uv; let len = 0; for (let i = 1; i < prof.length; i++) len += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * RING_C / uS, uv.getY(i) * len / uS); }
      const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; to.add(m); return m;
    };
    const grassD = ds(grass), shellD = ds(shellMat), glassD = ds(glass), deckD = ds(deck), masonryD = terraceMasonry;
    // land, promenades, rivers, banks
    lathe([[-0.05, -48], [-0.05, 48]], grassD, 8);
    const terraceBands = { 1: [], '-1': [] };
    for (const s of [1, -1]) {
      lathe([[-0.04, 48 * s], [-0.04, 51 * s]], deckD, 4);
      lathe([[-0.04, 51 * s], [-1.2, 51.6 * s], [-1.2, 56.4 * s], [-0.04, 57 * s]], masonryD, 3.2);
      lathe([[-0.55, 51.4 * s], [-0.55, 56.6 * s]], ds(water));
      lathe([[-0.05, 57 * s], [-0.05, 60 * s]], grassD, 8);
      // terraces: four steps of homes up each wall
      const prof = [[0, 60 * s]]; for (let k = 0; k < 4; k++) prof.push([6 * (k + 1), (60 + 6 * k) * s], [6 * (k + 1), (66 + 6 * k) * s]);
      const side = s > 0 ? near : g, st = lathe(prof, masonryD, 3.2, SEG, side); st.castShadow = true;
      for (let k = 0; k < 4; k++) {
        const h = 6 * (k + 1), z0 = (60 + 6 * k) * s;
        lathe([[h + 0.02, (60.4 + 6 * k) * s], [h + 0.02, (65.6 + 6 * k) * s]], grassD, 8, SEG, side);
        for (const y of [h - 4.1, h - 1.65]) { const zA = z0 - s * 0.1, zB = z0 + s * 0.02; terraceBands[s].push(profileGeo([[y, Math.min(zA, zB)], [y, Math.max(zA, zB)], [y + 0.12, Math.max(zA, zB)], [y + 0.12, Math.min(zA, zB)]], SEG)); }
      }
    }
    for (const s of [1, -1]) { const band = new THREE.Mesh(merge(terraceBands[s]), hullDark); band.receiveShadow = true; (s > 0 ? near : g).add(band); }
    // glass arch, outer hull
    const arch = []; for (let i = 0; i <= 48; i++) { const z = 84 - 168 * i / 48; arch.push([24 + 60 * Math.sqrt(Math.max(0, 1 - (z / 84) ** 2)), z]); }
    const gl = lathe(arch, glassD, 0, 360, roof); gl.renderOrder = 6; gl.receiveShadow = false;
    const diffuseMat = new THREE.MeshPhysicalMaterial({ color: 0xe9c983, emissive: 0xd8a65a, emissiveIntensity: 0.32, roughness: 0.58, metalness: 0, transparent: true, opacity: 0.58, envMapIntensity: 0.18, side: THREE.DoubleSide, depthWrite: false });
    const diffuseBands = [];
    for (const [z0, z1] of [[-76, -44], [-34, 34], [44, 76]]) {
      const points = [], steps = Math.max(18, Math.ceil((z1 - z0) / 2));
      for (let i = 0; i <= steps; i++) { const z = z0 + (z1 - z0) * i / steps; points.push([24 + 60 * Math.sqrt(Math.max(0, 1 - (z / 84) ** 2)) + 0.08, z]); }
      diffuseBands.push(profileGeo(points, 360));
    }
    const diffuseGlass = new THREE.Mesh(merge(diffuseBands), diffuseMat); diffuseGlass.renderOrder = 7; diffuseGlass.castShadow = false; diffuseGlass.receiveShadow = false; roof.add(diffuseGlass);
    const hullP = [[24, 84], [22, 87], [0, 89]]; for (let i = 1; i < 24; i++) { const z = 89 - 178 * i / 24; hullP.push([-26 * Math.sqrt(Math.max(0, 1 - (z / 89) ** 2)), z]); } hullP.push([0, -89], [22, -87], [24, -84]);
    const half = hullP.findIndex(([, z]) => z < 0);
    lathe(hullP.slice(0, half + 1), shellD, 0, 360, near).castShadow = true; lathe(hullP.slice(half), shellD, 0, 360).castShadow = true;
    // arch ribs every 3 degrees, and long frames and sun slats round the ring
    const ribG = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arch.map(([h, z]) => new THREE.Vector3(0, h, z))), 48, 0.24, 5);
    const N = 120, ribs = new THREE.InstancedMesh(ribG, shellMat, N), M = new THREE.Matrix4();
    for (let k = 0; k < N; k++) { const x = k * RING_C / N; ribs.setMatrixAt(k, frameAt(x, M).multiply(new THREE.Matrix4().makeTranslation(x, 0, 0))); }
    ribs.castShadow = true; roof.add(ribs);
    const fr = [], sl = [];
    for (const i of [6, 12, 18, 24, 30, 36, 42]) { const [h, z] = arch[i]; fr.push(new THREE.TorusGeometry(RING_R - h, 0.3, 6, SEG).translate(0, RING_R, z)); }
    for (const i of [9, 15, 21, 27, 33, 39]) { const [h, z] = arch[i]; sl.push(new THREE.TorusGeometry(RING_R - h + 0.3, 0.08, 4, SEG).translate(0, RING_R, z)); }
    roof.add(new THREE.Mesh(merge(fr), shellMat), new THREE.Mesh(merge(sl), glow('#ffd59a', 1.6)));
    // Each house is an open shell; these six instanced roof forms keep the rooflines varied.
    const B = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const houseShell = merge([B(0.07, 0.9, 0.94, -0.465, 0.49, 0), B(0.07, 0.9, 0.94, 0.465, 0.49, 0), B(0.92, 0.9, 0.07, 0, 0.49, -0.465)]);
    const SHAPES = [
      merge([B(1.04, 0.1, 1.04, 0, 1.03, 0)]),
      merge([new THREE.BoxGeometry(0.58, 0.08, 1.04).rotateZ(0.14).translate(-0.22, 1.02, 0), new THREE.BoxGeometry(0.58, 0.08, 1.04).rotateZ(-0.14).translate(0.22, 1.02, 0)]),
      merge([new THREE.CylinderGeometry(0.5, 0.5, 0.96, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.56, 1).translate(0, 0.91, 0)]),
      merge([B(1.08, 0.06, 1.32, 0, 1.03, 0.15), ...[-0.42, -0.3, 0.3, 0.42].map(x => B(0.035, 0.9, 0.05, x, 0.52, 0.55))]),
      merge([new THREE.BoxGeometry(0.56, 0.08, 1.04).rotateZ(-0.2).translate(-0.22, 1.02, 0), new THREE.BoxGeometry(0.56, 0.08, 1.04).rotateZ(0.2).translate(0.22, 1.02, 0)]),
      merge([B(1.06, 0.08, 1.06, 0, 1.21, 0), ...[-0.42, 0.42].flatMap(x => [-0.42, 0.42].map(z => B(0.045, 0.34, 0.045, x, 1.02, z))) ]),
      merge([new THREE.CylinderGeometry(0.7975, 0.7975, 1.12, 40, 1, false, Math.PI / 2 - 0.761, 1.522).rotateZ(Math.PI / 2).translate(0, 0.3625, 0), B(1.12, 0.06, 1.1, 0, 0.94, 0)]),
    ];
    const FLAT = [true, false, false, true, false, true, false], ROOF_TOP = [1.08, 1.10, 1.18, 1.06, 1.10, 1.25, 1.16], CEILING_TOP = [0.98, 0.96, 0.9, 0.98, 0.96, 1.17, 0.93];
    const FINISH = [[0xe9e3d8, 0xdce2d5, 0xd9ded1, 0xe3ddd1], [0x9c856a, 0x8d775f, 0xb39b7d, 0x806d59], [0xc9ccc4, 0xbfc6bd, 0xd3d4cc, 0xb6beb7], [0xe1d5c0, 0xd6c6ad, 0xe5dccb, 0xcbb99d]];
    const houseFront = merge([B(0.28, 0.78, 0.018, -0.33, 0.45, 0.503), B(0.28, 0.78, 0.018, 0.33, 0.45, 0.503)]),
      frontFrame = merge([B(0.045, 0.9, 0.05, -0.48, 0.48, 0.5), B(0.045, 0.9, 0.05, 0.48, 0.48, 0.5), B(0.04, 0.9, 0.05, -0.21, 0.48, 0.5), B(0.04, 0.9, 0.05, 0.21, 0.48, 0.5), B(0.8, 0.055, 0.05, 0, 0.93, 0.5), B(0.28, 0.035, 0.035, -0.33, 0.51, 0.516), B(0.28, 0.035, 0.035, 0.33, 0.51, 0.516), B(0.025, 0.78, 0.035, -0.33, 0.45, 0.516), B(0.025, 0.78, 0.035, 0.33, 0.45, 0.516)]),
      floor = B(0.94, 0.08, 0.98, 0, 0.04, 0), soil = B(0.92, 0.06, 0.92, 0, 0, 0), deckG = B(0.9, 0.06, 0.6, 0, 0.02, 0.8), railG = B(0.9, 0.22, 0.02, 0, 0.16, 1.1);
    const homePlasterMap = canvasTex(384, 384, (c, W, H) => {
      const panels = ['#e6e0d4', '#d8ddd0', '#dfd9cc', '#d2d8cc', '#e2ddd2', '#d7d8ce', '#d4dacd', '#e4ded2', '#dad6cb', '#d2d8cd', '#e1dccc', '#d6d9cf'];
      c.fillStyle = '#dcd7cb'; c.fillRect(0, 0, W, H);
      const cols = 3, rows = 4, pw = W / cols, ph = H / rows;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const px = x * pw, py = y * ph, color = panels[(y * cols + x + (y % 2)) % panels.length];
        c.fillStyle = color; c.fillRect(px + 2, py + 2, pw - 4, ph - 4);
        c.fillStyle = 'rgba(255,250,239,.24)'; c.fillRect(px + 3, py + 3, pw - 6, 1.2);
        c.fillStyle = 'rgba(87,83,74,.13)'; c.fillRect(px + 2, py + ph - 3, pw - 4, 1.2);
      }
      let n = 19331;
      for (let i = 0; i < 2400; i++) {
        n = (n * 48271) % 2147483647; const x = n % W;
        n = (n * 48271) % 2147483647; const y = n % H;
        c.fillStyle = (n & 1) ? 'rgba(255,249,235,.045)' : 'rgba(73,72,67,.025)'; c.fillRect(x, y, 1, 1);
      }
    });
    homePlasterMap.wrapS = homePlasterMap.wrapT = THREE.RepeatWrapping;
    const wallMat = pbr('smooth_concrete_floor', 1, { color: 0xffffff, roughness: 0.9, metalness: 0 });
    wallMat.map = homePlasterMap; wallMat.normalMap = hullPbr.normalMap; wallMat.normalScale.set(0.22, 0.22); wallMat.roughness = 0.9; wallMat.needsUpdate = true;
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xc5c2b4, roughness: 0.8 }), soilMat = new THREE.MeshStandardMaterial({ color: 0x5c7a3a, roughness: 1 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.45, metalness: 0.6 }), wood = new THREE.MeshStandardMaterial({ color: 0x9a7350, roughness: 0.8 });
    const homeFloorMaterial = pbr('laminate_floor', 1, { color: 0xbda482, roughnessMap: null, roughness: 0.8 });
    const pane = new THREE.MeshPhysicalMaterial({ color: 0xc5d8dc, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.16, envMapIntensity: 1.1, depthWrite: false });
    const vineMat = ds(soilMat); vineMat.color.set(0xffffff); vineMat.roughness = 0.92;
    const vineGeo = (() => {
      const p = [], tri = (a, b, c) => p.push(...a, ...b, ...c);
      const leaf = (x, y, z, dx, dy, width, fold) => {
        const len = Math.hypot(dx, dy) || 1, px = -dy / len * width, py = dx / len * width;
        const base = [x, y, z], ridge = [x + dx * 0.48, y + dy * 0.48, z + fold], tip = [x + dx, y + dy, z + fold * 0.45];
        const left = [x + dx * 0.48 + px, y + dy * 0.48 + py, z], right = [x + dx * 0.48 - px, y + dy * 0.48 - py, z];
        tri(base, left, ridge); tri(left, tip, ridge); tri(ridge, tip, right); tri(ridge, right, base);
      };
      for (let stem = 0; stem < 4; stem++) {
        const sx = -0.39 + stem * 0.26, sway = stem < 2 ? -1 : 1;
        let last = null;
        for (let j = 0; j <= 8; j++) {
          const t = j / 8, y = 0.5 - t, x = sx + Math.sin(t * 5.8 + stem * 1.7) * (0.025 + t * 0.045) + t * (stem % 2 ? 0.025 : -0.025), z = 0.035 + Math.sin(t * 6 + stem) * 0.035, here = [x, y, z];
          if (last) { const dx = here[0] - last[0], dy = here[1] - last[1], len = Math.hypot(dx, dy), nx = -dy / len * 0.014, ny = dx / len * 0.014, nz = 0.018; tri([last[0] + nx, last[1] + ny, last[2] + nz], [here[0] + nx, here[1] + ny, here[2] + nz], [here[0] - nx, here[1] - ny, here[2] - nz]); tri([last[0] + nx, last[1] + ny, last[2] + nz], [here[0] - nx, here[1] - ny, here[2] - nz], [last[0] - nx, last[1] - ny, last[2] - nz]); }
          if (j < 8) {
            const leafLen = 0.14 + (j % 3) * 0.035, side = (stem + j) % 2 ? 1 : -1, leafY = j === 0 || j === 7 ? -0.075 : (j % 2 ? 0.02 : -0.035);
            leaf(x, y, z, side * sway * leafLen, leafY, 0.09, 0.055);
            if (j % 2 === 0) leaf(x, y, z, -side * sway * leafLen * 0.72, -0.055, 0.07, 0.04);
          }
          last = here;
        }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.computeVertexNormals(); return geo;
    })();
    const ROOMS = ['home', 'loft']; // private homes: bed, wardrobe and TV in every one
    const CAT = homesCatalog(), homes = [], homeSide = [], tint = [], hStyle = [], hRoom = [], homeSites = [], roofs = [], hedges = [], Q4 = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    const homeGarage = [];
    const put = (s, x, y, z, w, hh, d, style = Math.floor(q() * SHAPES.length), garage = false) => {
      // Venus Project homes are mostly white; a few keep the warmer finishes
      const fin = FINISH[garage || q() < 0.75 ? 0 : 1 + Math.floor(q() * 3)], roomKind = garage ? 'garage' : ROOMS[Math.floor(q() * ROOMS.length)];
      homeSide.push(s); hStyle.push(style); hRoom.push(roomKind); tint.push(fin[Math.floor(q() * fin.length)]); homeGarage.push(garage);
      homes.push(frameAt(x, new THREE.Matrix4()).multiply(new THREE.Matrix4().compose(V.set(x, y, z), Q4.setFromAxisAngle(Y, s > 0 ? Math.PI : 0), Sc.set(w, hh, d))));
      homeSites.push({ x, y, z, w, h: hh, d, side: s, style, roomKind, garage, roofY: y + hh * ROOF_TOP[style], ceilingY: y + hh * CEILING_TOP[style], floorY: y + hh * 0.08, doorWidth: garage ? w * 0.7 : w * 0.38 });
      if (FLAT[style] && !routeBlocked(x, z, 0.6)) roofs.push([x, y + hh * (ROOF_TOP[style] + 0.06), z, w, d]);
      return style;
    };
    // one villa: a wide main house (rounded roofs get a glass lantern cupola with a flat hat), a golf-cart garage on one side with a planted
    // roof, a stone patio with a pergola on the other, and the deck along the front. Order along the ring, by sign:
    // garage | house | patio (dir = -1 mirrors it). Returns the villa's full width.
    const patios = [], pergolas = [], cupolas = [];
    const villa = (s, x, y, zc, w, d, style, patioW, dir = 1) => {
      const gw = 3.2, hh = 2.9, gx = x - dir * (w / 2 + gw / 2 + 0.12), px = x + dir * (w / 2 + patioW / 2 + 0.1);
      put(s, x, y, zc, w, hh, d, style);
      put(s, gx, y, zc + s * 0.1, gw, 2.45, d - 0.2, 0, true);
      if (patioW > 1.6) { patios.push([px, y, zc, patioW, d]); if (patioW > 2.4) pergolas.push([px, y, zc, patioW, d]); }
      if (!FLAT[style]) cupolas.push([x, y + hh * ROOF_TOP[style], zc, style]);
    };
    for (const s of [1, -1]) for (let k = 0; k < 4; k++) {
      const h = 6 * (k + 1), z0 = (60 + 6 * k) * s, zc = z0 + s * 3.88;
      // homes on the market (homes-catalog.js) always stand on their plots as compact villas; between them the
      // terrace has far fewer, bigger villas with room around them instead of a wall of little houses
      const plots = CAT.filter(c => c.side === s && c.level === k + 1);
      for (const c of plots) villa(s, c.x, h, c.z, 6.6, 3.8, [0, 6, 5, 2][CAT.indexOf(c) % 4], 2.6, CAT.indexOf(c) % 2 ? 1 : -1);
      for (let x = q() * 10; x < RING_C;) {
        const w = 8 + q() * 3.5, patioW = 3 + q() * 1.6, span = 3.32 + w + 0.1 + patioW, cx = x + span / 2, hx = cx - span / 2 + 3.32 + w / 2;
        const sx = signedRingX(cx); if (s > 0 && Math.abs(sx + 34) < 7 + span / 2) { x += 6; continue; }
        if (plots.some(c => Math.abs(c.x - cx) < 7 + span / 2 + 2)) { x += 6; continue; }
        if (q() > 0.85 * density || routeBlocked(cx, zc, 0.85) || footprintRouteBlocked(cx, zc, span, 3.8)) {
          const tz = z0 + s * 2.8; if (!routeBlocked(cx, tz, 0.12)) hedges.push([cx, h, tz, 'tree']); x += 8 + q() * 6; continue;
        }
        villa(s, hx, h, zc, w, 3.8, [6, 2, 6, 0, 5, 3][Math.floor(q() * 6)], patioW);
        for (const tx of [x - 2.2, x + span + 2.2]) { const tz = z0 + s * 2.4; if (!routeBlocked(tx, tz, 0.12)) hedges.push([tx, h, tz, q() < 0.5 ? 'tree' : 'shrub']); }
        x += span + 6 + q() * 8; // gardens between neighbours
      }
    }
    const vineMatrices = { 1: [], '-1': [] }, identity = new THREE.Quaternion();
    for (const s of [1, -1]) for (let k = 0; k < 4; k++) {
      const z = (60 + 6 * k) * s - s * 0.08;
      for (let x = q() * 2.2; x < RING_C; x += 4.3 + q() * 0.7) {
        if (footprintRouteBlocked(x, z, 6.3, 0.38)) continue;
        const m = frameAt(x, new THREE.Matrix4()).multiply(new THREE.Matrix4().compose(V.set(x, 6 * k + 3, z), Q4.setFromAxisAngle(Y, s > 0 ? Math.PI : 0), Sc.set(4.2, 5.8, 1)));
        vineMatrices[s].push(m);
      }
    }
    const inst = (geo, mat, cast, col, keep = () => true) => { for (const s of [1, -1]) { const idx = homes.map((m, i) => i).filter(i => homeSide[i] === s && keep(i)); if (!idx.length) continue; const im = new THREE.InstancedMesh(geo, mat, idx.length); idx.forEach((i, j) => { im.setMatrixAt(j, homes[i]); if (col) im.setColorAt(j, new THREE.Color(tint[i])); }); im.castShadow = cast; im.receiveShadow = true; (s > 0 ? near : g).add(im); } };
    inst(houseShell, wallMat, true, true); SHAPES.forEach((geo, k) => inst(geo, roofMat, true, false, i => hStyle[i] === k));
    const isHouse = i => !homeGarage[i], isGarage = i => homeGarage[i], wide = i => isHouse(i) && homeSites[i].w > 5, narrow = i => isHouse(i) && !wide(i);
    inst(houseFront, pane, false, false, narrow); inst(frontFrame, frameMat, false, false, narrow);
    // wide villas: one long glass front with slim mullions (frame sizes are fractions of the width, so they stay thin)
    inst(B(0.9, 0.78, 0.018, 0, 0.45, 0.503), pane, false, false, wide);
    inst(merge([B(0.92, 0.04, 0.04, 0, 0.88, 0.5), B(0.92, 0.03, 0.04, 0, 0.07, 0.5), ...[-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45].map(x => B(0.008, 0.82, 0.04, x, 0.47, 0.5))]), frameMat, false, false, wide); inst(floor, homeFloorMaterial, false); inst(deckG, wood, false, false, isHouse); inst(railG, glass, false, false, isHouse);
    // garages stand open to the front (a lintel and side jambs) with a smooth concrete floor for the golf cart
    inst(merge([B(0.92, 0.12, 0.05, 0, 0.88, 0.5), B(0.06, 0.88, 0.05, -0.46, 0.44, 0.5), B(0.06, 0.88, 0.05, 0.46, 0.44, 0.5)]), frameMat, false, false, isGarage);
    { // patios (stone paving), pergolas over the wider ones (timber posts and slats), and glass cupolas on rounded roofs
      const paveMat = pbr('hexagonal_concrete_paving', 1.4, { color: 0xe8e2d6 }), M2 = new THREE.Matrix4();
      const place = (list, geo, mat, scaleOf) => { for (const s of [1, -1]) { const rows = list.filter(r => Math.sign(r[2]) === s); if (!rows.length) continue;
        const im = new THREE.InstancedMesh(geo, mat, rows.length); rows.forEach((r, j) => im.setMatrixAt(j, frameAt(r[0], M2).multiply(new THREE.Matrix4().compose(V.set(r[0], r[1], r[2]), Q4.setFromAxisAngle(Y, s > 0 ? Math.PI : 0), scaleOf(r))))); im.castShadow = true; im.receiveShadow = true; (s > 0 ? near : g).add(im); } };
      place(patios, B(1, 0.05, 1, 0, 0.025, 0.06), paveMat, r => Sc.set(r[3], 1, r[4] * 1.04));
      const posts = [-0.45, 0.45].flatMap(x => [-0.4, 0.4].map(z => B(0.03, 2.3, 0.03, x, 1.15, z)));
      const slats = Array.from({ length: 9 }, (_, i) => B(0.025, 0.07, 0.92, -0.44 + i * 0.11, 2.32, 0));
      place(pergolas, merge([...posts, B(0.96, 0.08, 0.03, 0, 2.24, -0.4), B(0.96, 0.08, 0.03, 0, 2.24, 0.4), ...slats]), wood, r => Sc.set(r[3], 1, r[4]));
      const drum = new THREE.CylinderGeometry(0.62, 0.62, 0.55, 28, 1, true).translate(0, 0.3, 0), cap = merge([new THREE.CylinderGeometry(0.66, 0.66, 0.06, 28).translate(0, 0.02, 0), new THREE.CylinderGeometry(0.86, 0.86, 0.07, 28).translate(0, 0.6, 0), new THREE.CylinderGeometry(0.3, 0.78, 0.16, 28).translate(0, 0.71, 0)]);
      const cupolaScale = () => Sc.set(1, 1, 1);
      place(cupolas.map(c => [c[0], c[1] - 0.1, c[2]]), drum, pane, cupolaScale); place(cupolas.map(c => [c[0], c[1] - 0.1, c[2]]), cap, roofMat, cupolaScale);
    }
    for (const s of [1, -1]) {
      const idx = homes.map((m, i) => i).filter(i => homeSide[i] === s && FLAT[hStyle[i]]);
      if (!idx.length) continue;
      const soilIm = new THREE.InstancedMesh(soil, soilMat, idx.length);
      idx.forEach((i, j) => soilIm.setMatrixAt(j, homes[i].clone().multiply(new THREE.Matrix4().makeTranslation(0, ROOF_TOP[hStyle[i]] + 0.03, 0))));
      soilIm.castShadow = false; soilIm.receiveShadow = false; (s > 0 ? near : g).add(soilIm);
    }
    const vineColors = [0x627d4b, 0x738858, 0x566f41, 0x84956a, 0x6b834e];
    for (const s of [1, -1]) if (vineMatrices[s].length) {
      const im = new THREE.InstancedMesh(vineGeo, vineMat, vineMatrices[s].length);
      vineMatrices[s].forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, new THREE.Color(vineColors[(i * 7 + (s > 0 ? 1 : 3)) % vineColors.length])); }); im.castShadow = false; im.receiveShadow = false; (s > 0 ? near : g).add(im);
    }
    // where the world adds real plants: roof gardens and the front edge of every terrace (flat coordinates)
    g.userData.roofSpots = roofs; g.userData.terraceSpots = hedges; g.userData.homeSites = homeSites; g.userData.patioSpots = patios;
    // spokes and hub on the axis
    const sp = [], spW = [];
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6, len = RING_R - 84 - 20, mid = 20 + len / 2, rot = new THREE.Matrix4().makeRotationZ(a), pos = new THREE.Vector3(Math.sin(a) * mid, RING_R - Math.cos(a) * mid, 0);
      sp.push(new THREE.CylinderGeometry(3.4, 3.4, len, 24, 1, true).applyMatrix4(rot).translate(pos.x, pos.y, pos.z));
      spW.push(new THREE.CylinderGeometry(3.46, 3.46, len * 0.9, 24, 1, true, -0.5, 1).applyMatrix4(rot).translate(pos.x, pos.y, pos.z)); }
    roof.add(new THREE.Mesh(merge(sp), shellMat), new THREE.Mesh(merge(spW), glow('#ffd59a', 1.2)));
    const hubP = [[0, -30], [14, -30], [20, -24], [22, -8], [22, 8], [20, 24], [14, 30], [0, 30]].map(([r, z]) => new THREE.Vector2(r, z));
    const hub = new THREE.Mesh(new THREE.LatheGeometry(hubP, 96).rotateX(Math.PI / 2).translate(0, RING_R, 0), shellMat); roof.add(hub);
    roof.add(new THREE.Mesh(new THREE.TorusGeometry(22.2, 0.5, 8, 96).translate(0, RING_R, 0), glow('#9fe8ff', 1.6)));
    roof.add(new THREE.Mesh(new THREE.TorusGeometry(24, 1.4, 10, 96).translate(0, RING_R, -31), shellMat));
    g.traverse(o => { if (o.isMesh) o.userData.noOcc = true; });
    // flat spots for trees on the strip of land between river and terraces
    g.userData.treeSpots = []; for (const s of [1, -1]) for (let x = q() * 10; x < RING_C; x += 11 + q() * 9) { const z = (58.5 + (q() - 0.5) * 1.2) * s; if (!routeBlocked(x - RING_C / 2, z, 1.2)) g.userData.treeSpots.push([x - RING_C / 2, 0, z]); }
    return g;
  }
  function starfield() {
    const t = canvasTex(4096, 2048, (g, W, H) => {
      g.fillStyle = '#020307'; g.fillRect(0, 0, W, H);
      // soft nebula clouds in reds, magentas and blues, gathered along the galactic band
      { let n = 29; const rn = () => (n = (n * 16807) % 2147483647) / 2147483647; const cols = ['200,50,70', '160,40,140', '90,60,190', '40,90,200', '230,120,60'];
        for (let i = 0; i < 26; i++) { const x = rn() * W, y = (0.5 + Math.sin(x / W * TAU) * 0.18) * H + (rn() - 0.5) * H * 0.22, rad = (120 + rn() * 420) * W / 4096, c = cols[Math.floor(rn() * cols.length)], gr2 = g.createRadialGradient(x, y, 0, x, y, rad); gr2.addColorStop(0, 'rgba(' + c + ',' + (0.1 + rn() * 0.12) + ')'); gr2.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = gr2; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); } }
      let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 5000; i++) { const x = r() * W, y = (0.5 + Math.sin(x / W * TAU) * 0.18) * H + (r() - 0.5) * (r() * H * 0.22); g.fillStyle = `rgba(${120 + r() * 60},${130 + r() * 60},${180 + r() * 55},${0.012 + r() * 0.02})`; g.beginPath(); g.arc(x, y, 2 + r() * 9, 0, 7); g.fill(); }
      for (let i = 0; i < 9000; i++) { const x = r() * W, y = r() * H, b = r() ** 3, c = r(); g.fillStyle = c < 0.1 ? `rgba(255,210,170,${0.3 + b * 0.7})` : c < 0.2 ? `rgba(170,200,255,${0.3 + b * 0.7})` : `rgba(255,255,255,${0.25 + b * 0.75})`; g.fillRect(x, y, b > 0.6 ? 2.4 : 1.2, b > 0.6 ? 2.4 : 1.2); }
      // fine dust of faint stars, thickest along the band of the galaxy
      for (let i = 0; i < 40000; i++) { const x = r() * W, band = r() < 0.55, y = band ? (0.5 + Math.sin(x / W * TAU) * 0.18) * H + (r() - 0.5) * H * 0.16 * r() : r() * H; g.fillStyle = `rgba(${200 + r() * 55},${200 + r() * 55},255,${0.12 + r() * 0.28})`; g.fillRect(x, y, 0.8, 0.8); }
      // a few hundred bright stars with a soft halo, and the brightest with fine diffraction spikes
      for (let i = 0; i < 420; i++) { const x = r() * W, y = r() * H, big = r() < 0.12, rad = big ? 7 + r() * 9 : 2.5 + r() * 3.5, c = ['255,236,214', '206,224,255', '255,255,255', '255,214,170'][Math.floor(r() * 4)];
        const h = g.createRadialGradient(x, y, 0, x, y, rad); h.addColorStop(0, `rgba(${c},1)`); h.addColorStop(0.18, `rgba(${c},.75)`); h.addColorStop(1, `rgba(${c},0)`); g.fillStyle = h; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        if (big) { g.strokeStyle = `rgba(${c},.45)`; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x - rad * 2.6, y); g.lineTo(x + rad * 2.6, y); g.moveTo(x, y - rad * 2.6); g.lineTo(x, y + rad * 2.6); g.stroke(); } }
    });
    t.mapping = THREE.EquirectangularReflectionMapping; return t;
  }
  // the planet the station orbits: banded rock and cloud texture, lit by the sun, with a thin atmosphere rim
  function planet() {
    const map = canvasTex(2048, 1024, (g, W, H) => {
      let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#dfe8ee'); gr.addColorStop(0.12, '#1d4a73'); gr.addColorStop(0.5, '#123a63'); gr.addColorStop(0.88, '#1d4a73'); gr.addColorStop(1, '#e6edf2'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      for (let c = 0; c < 9; c++) { const cx = r() * W, cy = H * (0.25 + r() * 0.5); for (let i = 0; i < 140; i++) { const rad = 6 + r() * 60; g.fillStyle = `rgba(${r() < 0.5 ? '74,104,62' : '138,118,82'},${0.25 + r() * 0.35})`; g.beginPath(); g.ellipse(cx + (r() - 0.5) * 360, cy + (r() - 0.5) * 180, rad * 1.6, rad, r() * 3, 0, 7); g.fill(); } }
      for (let i = 0; i < 260; i++) { const y = r() * H, x = r() * W, w = 200 + r() * 700; g.fillStyle = `rgba(245,248,252,${0.08 + r() * 0.22})`; g.beginPath(); g.ellipse(x, y, w, 6 + r() * 22, 0, 0, 7); g.fill(); }
      
    });
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0, envMapIntensity: 0 }));
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.025, 96, 64), new THREE.MeshBasicMaterial({ color: 0x6fa8ff, transparent: true, opacity: 0.16, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    g.add(body, atmo); g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.userData.noOcc = true; } });
    return g;
  }
  return { habitat, torus, pod, podRoofGeo, lens, cityDisc, ribbon, shell: shellMat, baseRing, hull, hullDark, panel, grate, deck, frame, glass, glow, cyan, white, dome, corridor, underside, holo, starfield, planet };
}
