import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// All dimensions and collisions are pod-local. Nothing is inserted into room.props.
const TAU = Math.PI * 2;
const TRADES = {
  farm: { title: 'GROW LAB', sub: 'Hydroponics / propagation', metric: '24.6', unit: 'canopy / C', rows: ['Nutrients balanced', 'Seed library / 08', 'Next harvest / 06 days'], flags: ['STABLE', 'STOCKED', '06 DAYS'], wood: '#ad9271', light: '#9aca70', action: 'Check the grow racks', message: 'Nutrient lines are balanced. The next harvest is 6 days away.' },
  media: { title: 'STUDIO / LIVE', sub: 'Sound / picture / broadcast', metric: '03:24', unit: 'take / 07', rows: ['01 / Opening sequence', '02 / Field recording', '03 / Closing theme'], flags: ['CUE 01', 'CUE 02', 'READY'], wood: '#a88b6e', light: '#f06056', action: 'Cue the studio tally', message: 'Studio live. The tally light is on and the next take is ready.' },
  phone: { title: 'CALL DESK', sub: 'Voice / routing / reception', metric: '128', unit: 'connections today', rows: ['Reception / available', 'Bookings / connected', 'Messages / synchronised'], flags: ['OPEN', 'LINKED', 'SYNCED'], wood: '#bba98d', light: '#80c9dc', action: 'Open the call desk', message: 'Reception is available. Bookings and messages are synchronised.' },
  health: { title: 'CARE STUDIO', sub: 'Movement / recovery / wellbeing', metric: '08:30', unit: 'next appointment', rows: ['Treatment / prepared', 'Hydration / replenished', 'Recovery / quiet room'], flags: ['READY', 'FULL', 'QUIET'], wood: '#c7bda7', light: '#a9d6c8', action: 'Prepare a recovery session', message: 'The treatment space is prepared. Take a moment to settle in.' },
  calm: { title: 'QUIET HOURS', sub: 'Breathe / focus / restore', metric: '25:00', unit: 'focus session', rows: ['Rain on the canopy', 'A moment to breathe', 'Rest begins in 25 min'], flags: ['SOFT', 'INHALE', '25 MIN'], wood: '#b28c61', light: '#77c8d0', action: 'Start a quiet session', message: '25-minute focus session started. Find a seat and take a breath.', focus: true },
  history: { title: 'LIVING ARCHIVE', sub: 'Objects / voices / memory', metric: '024', unit: 'collection / objects', rows: ['The river settlements', 'Clay, pigment and time', 'Listening room / ready'], flags: ['ON VIEW', 'CATALOGUED', 'OPEN'], wood: '#94734f', light: '#ddb87e', action: 'Read the archive label', message: 'The river settlements — clay, pigment and time. The listening room is ready.' },
  creative: { title: 'MAKING ROOM', sub: 'Material / colour / composition', metric: '06', unit: 'studies in progress', rows: ['Clay / form studies', 'Paper / colour library', 'Light / composition'], flags: ['ACTIVE', 'SORTED', 'STUDY 06'], wood: '#c1a27c', light: '#d5a1c7', action: 'Review the current study', message: 'Current studies: clay forms, paper colour, and light composition.' },
  web: { title: 'BUILD STUDIO', sub: 'Design / test / release', metric: '98.4', unit: 'performance / score', rows: ['Layout / approved', 'Accessibility / checked', 'Release / preview ready'], flags: ['PASS', 'CHECKED', 'PREVIEW'], wood: '#a98e74', light: '#8faddd', action: 'Inspect the release station', message: 'Layout approved, accessibility checked, and release preview ready.' },
  community: { title: 'COMMON GROUND', sub: 'Meet / share / make together', metric: '18:00', unit: 'open table tonight', rows: ['Bring a project', 'Skill swap / Thursday', 'Garden club / Saturday'], flags: ['OPEN', 'THURSDAY', 'SATURDAY'], wood: '#b79569', light: '#dfc98c', action: 'Read the noticeboard', message: 'Bring a project and meet at the table. Open chat to share a note with the room.' },
  tech: { title: 'SYSTEMS LAB', sub: 'Compute / networks / research', metric: '99.9', unit: 'service availability', rows: ['Cluster / online', 'Cooling / nominal', 'Build queue / 03'], flags: ['ONLINE', 'NOMINAL', '03 JOBS'], wood: '#968977', light: '#72cbb9', action: 'Wake the systems rack', message: 'Cluster online, cooling nominal, and 3 builds in the queue.' },
};

function hash(value) {
  let h = 2166136261;
  for (const c of String(value)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function distanceToSegment(x, z, s) {
  const dx = s[2] - s[0], dz = s[3] - s[1];
  const t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - s[0] - t * dx, z - s[1] - t * dz);
}

// Preview fallback for rooms whose imported prop models have not been measured yet.
// Small items placed ON_TOP inherit their supporting furniture's footprint.
function occupiedProps(room, propFootprints) {
  const out = [{ c: [-2.6, -2.6], r: 1.25 }];
  if (Array.isArray(propFootprints)) {
    for (const p of propFootprints) {
      const x = Number.isFinite(p?.x) ? p.x : p?.c?.[0], z = Number.isFinite(p?.z) ? p.z : p?.c?.[1], r = Number(p?.r);
      if (Number.isFinite(x) && Number.isFinite(z) && Number.isFinite(r) && r > 0) out.push({ c: [x, z], r: r + 0.08 });
    }
    return out;
  }
  const atop = new Set(['laptop', 'desk_lamp', 'lantern', 'plant_small', 'mug', 'books']);
  for (const p of (room.props || []).slice(0, 40)) {
    if (atop.has(p.type) || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
    const base = /sofa_large/.test(p.type) ? 1.55 : /sofa|desk|bench|coffee_cart/.test(p.type) ? 1.1
      : /screen|neon_sign|on_air_sign/.test(p.type) ? 1.3 : /table/.test(p.type) ? 0.95
      : /chair|plant_large|logo_stand/.test(p.type) ? 0.65 : 0.5;
    const scale = 1.6 * Math.max(0.5, Math.min(2, Number(p.scale) || 1));
    const rad = Math.min(2.5, base * scale);
    let x = Math.max(-7, Math.min(7, p.x)), z = Math.max(-7, Math.min(7, p.z));
    const d = Math.hypot(x, z), limit = Math.min(6.2, 7 - rad);
    if (d > limit) { x *= limit / d; z *= limit / d; }
    // Also reserve the original clamped position: imported models can have smaller bounds.
    const rawD = Math.hypot(p.x, p.z), rawK = Math.min(1, 6.2 / (rawD || 1));
    out.push({ c: [x, z], r: rad + 0.12 }, { c: [p.x * rawK, p.z * rawK], r: rad + 0.12 });
  }
  return out;
}

function dashboard(THREE, trade, accent, low, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = low ? 768 : 1024;
  canvas.height = low ? 576 : 768;
  const cx = canvas.getContext('2d');
  if (!cx) throw new Error('Interiors require a 2D canvas for the procedural displays.');
  cx.scale(canvas.width / 1024, canvas.height / 768);
  for (let panel = 0; panel < 2; panel++) {
    const top = panel * 384;
    cx.fillStyle = '#101e26'; cx.fillRect(0, top, 1024, 384);
    cx.fillStyle = '#1b3038'; cx.fillRect(26, top + 24, 972, 2);
    cx.fillStyle = accent; cx.fillRect(30, top + 45, 7, 38);
    cx.font = '600 30px sans-serif'; cx.fillText(panel ? 'NOTES / NEXT' : trade.title, 56, top + 73);
    cx.font = '18px sans-serif'; cx.fillStyle = '#b4c8cb'; cx.fillText(trade.sub, 56, top + 107);
    cx.fillStyle = '#203740'; cx.fillRect(811, top + 48, 165, 33);
    cx.strokeStyle = '#3d5c60'; cx.lineWidth = 1; cx.strokeRect(811.5, top + 48.5, 164, 32);
    cx.fillStyle = accent; cx.beginPath(); cx.arc(831, top + 64, 5, 0, TAU); cx.fill();
    cx.fillStyle = '#d4e4df'; cx.font = '600 14px sans-serif'; cx.fillText('STATION / READY', 845, top + 69);
    if (!panel) {
      cx.fillStyle = '#172931'; cx.fillRect(48, top + 137, 438, 163);
      cx.strokeStyle = '#2b444b'; cx.strokeRect(48.5, top + 137.5, 437, 162);
      cx.font = '600 13px sans-serif'; cx.fillStyle = '#91aaab'; cx.fillText('PRIMARY READOUT', 62, top + 157);
      cx.font = '500 104px sans-serif'; cx.fillStyle = '#f2f1e8'; cx.fillText(trade.metric, 50, top + 239);
      cx.font = '20px sans-serif'; cx.fillStyle = accent; cx.fillText(trade.unit.toUpperCase(), 57, top + 278);
      for (let n = 0; n < 4; n++) {
        const gy = top + 146 + n * 45;
        cx.strokeStyle = '#29414a'; cx.beginPath(); cx.moveTo(530, gy); cx.lineTo(970, gy); cx.stroke();
        cx.fillStyle = '#789197'; cx.font = '12px sans-serif'; cx.fillText(String(100 - n * 25).padStart(3, '0'), 503, gy + 4);
      }
      cx.strokeStyle = accent; cx.lineWidth = 4; cx.beginPath();
      for (let n = 0; n < 20; n++) {
        const y = top + 264 - n * 4 - Math.sin(n * 0.65 + seed % 9) * 22;
        if (!n) cx.moveTo(536, y); else cx.lineTo(536 + n * 22, y);
      }
      cx.stroke();
      cx.font = '600 14px sans-serif'; cx.fillStyle = '#94afb4'; cx.fillText('LOCAL / LAST 24 HOURS', 534, top + 318);
      cx.textAlign = 'right'; cx.fillStyle = accent; cx.fillText('LIVE', 970, top + 318); cx.textAlign = 'left';
    } else {
      trade.rows.forEach((line, i) => {
        const y = top + 168 + i * 66;
        cx.fillStyle = '#172931'; cx.fillRect(48, y - 29, 924, 51);
        cx.strokeStyle = '#2b444b'; cx.strokeRect(48.5, y - 28.5, 923, 50);
        cx.fillStyle = accent; cx.fillRect(48, y - 29, 4, 51);
        cx.fillStyle = accent; cx.beginPath(); cx.arc(75, y - 3, 5, 0, TAU); cx.fill();
        cx.fillStyle = '#e5edeb'; cx.font = '25px sans-serif'; cx.fillText(line, 96, y + 5);
        cx.fillStyle = '#253b42'; cx.fillRect(785, y - 18, 168, 30);
        cx.fillStyle = '#a9c5c0'; cx.font = '600 13px sans-serif'; cx.textAlign = 'right'; cx.fillText(trade.flags?.[i] || 'READY', 940, y + 2); cx.textAlign = 'left';
        cx.fillStyle = '#8fa6ac'; cx.font = '16px sans-serif'; cx.fillText('0' + (i + 1), 62, y + 5);
      });
    }
    cx.fillStyle = accent; cx.font = '600 15px sans-serif'; cx.fillText('E  /  ' + trade.action.toUpperCase(), 50, top + 359);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
  return texture;
}

/**
 * Fitted workplace kit; call after the pod establishes its wallH.
 * Call group.userData.dispose() when removing the kit. Interaction pulses share one
 * merged status batch and update during its normal render pass.
 */
export function interior(THREE, { room = {}, sector = 'tech', accent, wallH = 4.7, r = 7.6, seed, tier = 'high', propFootprints, grainMaterial = null } = {}) {
  sector = Object.hasOwn(TRADES, sector) ? sector : 'tech';
  const trade = TRADES[sector], low = tier === 'low', group = new THREE.Group();
  group.name = 'interior:' + sector;
  const blockers = [], seats = [], interactions = [], occupied = occupiedProps(room, propFootprints), batches = new Map();
  const H = Math.max(3.8, Number(wallH) || 4.7), R = Math.max(5, Number(r) || 7.6), shift = R - 7.6;
  const color = new THREE.Color(accent ?? room.colors?.primary ?? '#72c6bd');
  const accentCSS = '#' + color.getHexString(), sd = hash(seed ?? room.slug ?? room.name ?? sector);
  let randomState = sd || 1;
  const rnd = () => { randomState ^= randomState << 13; randomState ^= randomState >>> 17; randomState ^= randomState << 5; return (randomState >>> 0) / 4294967296; };
  const texture = dashboard(THREE, trade, accentCSS, low, sd);
  const materials = {
    finish: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.55, side: low ? THREE.DoubleSide : THREE.FrontSide }),
    grain: grainMaterial ? grainMaterial.clone() : new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.88 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.35, metalness: 0.65 }),
    soft: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.98, side: THREE.DoubleSide }),
    warm: new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, toneMapped: false }),
    cool: new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, toneMapped: false }),
    status: new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, toneMapped: false }),
    screen: new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, side: THREE.BackSide }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#c4e9e8', roughness: 0.12, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.FrontSide }),
  };
  materials.grain.color?.set(0xffffff);
  materials.grain.vertexColors = true;
  materials.grain.roughness = 0.82;
  const keyOf = key => !low ? key : key === 'grain' || key === 'soft' ? 'finish' : key === 'cool' ? 'warm' : key;
  const tint = new THREE.Color();
  function put(geometry, key = 'finish', paint = '#e5e1d6') {
    const target = keyOf(key);
    let g = geometry;
    if (g.index) { g = geometry.toNonIndexed(); geometry.dispose(); }
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (target !== 'screen' && target !== 'glass') {
      tint.set(paint);
      const arr = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < arr.length; i += 3) { arr[i] = tint.r; arr[i + 1] = tint.g; arr[i + 2] = tint.b; }
      g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
    }
    if (!batches.has(target)) batches.set(target, []);
    batches.get(target).push(g);
  }
  function box(w, h, d, x, y, z, a = 0, key = 'finish', paint = '#e5e1d6', bevel = 0) {
    const g = new THREE.BoxGeometry(w, h, d, bevel ? 2 : 1, bevel ? 2 : 1, bevel ? 2 : 1);
    if (bevel) {
      const pos = g.attributes.position, normal = g.attributes.normal;
      const b = Math.min(bevel, w * 0.24, h * 0.24, d * 0.24), v = new THREE.Vector3(), core = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        core.set(Math.max(-w / 2 + b, Math.min(w / 2 - b, v.x)), Math.max(-h / 2 + b, Math.min(h / 2 - b, v.y)), Math.max(-d / 2 + b, Math.min(d / 2 - b, v.z)));
        v.sub(core).normalize(); normal.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(b).add(core); pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
    put(g.rotateY(a).translate(x, y, z), key, paint);
  }
  // Local x follows the wall tangent; local +z faces the room.
  function atWall(w, h, d, a, radius, y, key, paint, bevel = 0) {
    box(w, h, d, Math.cos(a) * radius, y, Math.sin(a) * radius, -a - Math.PI / 2, key, paint, bevel);
  }
  function cylinder(top, bottom, h, x, y, z, key, paint, segments = low ? 8 : 12) {
    put(new THREE.CylinderGeometry(top, bottom, h, segments).translate(x, y, z), key, paint);
  }
  function ring(radius, tube, y, key, paint, a0 = 0, span = TAU) {
    put(new THREE.TorusGeometry(radius, tube, low ? 4 : 6, Math.max(5, Math.ceil(span * (low ? 8 : 14))), span).rotateX(Math.PI / 2).rotateY(-a0).translate(0, y, 0), key, paint);
  }
  function arc(inner, outer, y0, y1, a0, a1, key, paint, bevel = 0.025) {
    const b = Math.min(outer - inner, y1 - y0) <= 0.09 ? 0 : Math.min(bevel, (outer - inner) / 3, (y1 - y0) / 3);
    const profile = b ? [[inner + b, y0], [outer - b, y0], [outer, y0 + b], [outer, y1 - b],
      [outer - b, y1], [inner + b, y1], [inner, y1 - b], [inner, y0 + b]]
      : [[inner, y0], [outer, y0], [outer, y1], [inner, y1]];
    const points = profile.map(([x, y]) => new THREE.Vector2(x, y));
    points.push(points[0].clone());
    put(new THREE.LatheGeometry(points, Math.max(2, Math.ceil((a1 - a0) * (low ? 6 : 12))), Math.PI / 2 - a1, a1 - a0), key, paint);
    for (const [angle, reverse] of [[a0, true], [a1, false]]) {
      const cap = new THREE.ShapeGeometry(new THREE.Shape(points));
      if (reverse) { const ix = cap.index; for (let i = 0; i < ix.count; i += 3) { const old = ix.getX(i); ix.setX(i, ix.getX(i + 2)); ix.setX(i + 2, old); } cap.computeVertexNormals(); }
      put(cap.rotateY(-angle), key, paint);
    }
  }
  function footprints(a0, a1, inner, outer) {
    const radius = (inner + outer) / 2, n = Math.max(1, Math.ceil((a1 - a0) / 0.1)), list = [];
    const step = (a1 - a0) / n, padding = radius * (1 - Math.cos(step / 2)) + 0.025;
    for (let i = 0; i < n; i++) {
      const a = a0 + i * step, b = a + step;
      list.push({ s: [radius * Math.cos(a), radius * Math.sin(a), radius * Math.cos(b), radius * Math.sin(b)], r: (outer - inner) / 2 + padding });
    }
    return list;
  }
  function clear(list) {
    return list.every(b => {
      const points = b.c ? [b.c] : [[b.s[0], b.s[1]], [b.s[2], b.s[3]]];
      if (points.some(([x, z]) => Math.min(Math.abs(x), Math.abs(z)) < 0.83 + b.r)) return false;
      return occupied.every(o => (b.c ? Math.hypot(o.c[0] - b.c[0], o.c[1] - b.c[1]) : distanceToSegment(...o.c, b.s)) > o.r + b.r + 0.04);
    });
  }
  function screen(a, radius, y, span, height, panel = 0) {
    arc(radius + 0.025, radius + 0.14, y - height / 2 - 0.08, y + height / 2 + 0.08, a - span / 2 - 0.014, a + span / 2 + 0.014, 'metal', '#283a3e');
    const g = new THREE.CylinderGeometry(radius, radius, height, low ? 10 : 18, 1, true, Math.PI / 2 - a - span / 2, span);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) { uv.setX(i, 1 - uv.getX(i)); uv.setY(i, (uv.getY(i) + (panel ? 0 : 1)) * 0.5); }
    put(g.translate(0, y, 0), 'screen');
  }
  function bottle(a, radius, y, height, paint) {
    const x = Math.cos(a) * radius, z = Math.sin(a) * radius;
    cylinder(0.065, 0.08, height * 0.75, x, y + height * 0.375, z, 'finish', paint);
    cylinder(0.032, 0.05, height * 0.25, x, y + height * 0.875, z, 'metal', '#d1d8d1');
  }
  function plant(a, radius, y, size = 1) {
    const x = Math.cos(a) * radius, z = Math.sin(a) * radius;
    cylinder(0.13 * size, 0.09 * size, 0.16 * size, x, y + 0.08 * size, z, 'finish', '#b9bcb0', low ? 6 : 8);
    const count = low ? 2 : 3;
    for (let k = 0; k < count; k++) {
      const angle = k * TAU / count + a, leaf = new THREE.BufferGeometry(), positions = [], indices = [];
      // A folded, tapered blade has a raised midrib and curved tip, at twelve triangles.
      for (let j = 0; j < 5; j++) {
        const t = j / 4, width = Math.sin(t * Math.PI) * 0.075;
        for (const side of [-1, 0, 1]) positions.push(side * width, t * 0.34, t * t * 0.16 + (side ? 0 : Math.sin(t * Math.PI) * 0.035));
      }
      for (let j = 0; j < 4; j++) for (let side = 0; side < 2; side++) {
        const i = j * 3 + side;
        if (j) indices.push(i, i + 1, i + 3);
        if (j < 3) indices.push(i + 1, i + 4, i + 3);
      }
      leaf.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      leaf.setIndex(indices); leaf.computeVertexNormals();
      leaf.scale(size, size, size).rotateZ(0.42).rotateY(angle);
      leaf.translate(x + Math.cos(angle) * 0.10 * size, y + 0.26 * size, z + Math.sin(angle) * 0.10 * size);
      put(leaf, 'soft', k % 2 ? '#71945b' : '#386a4f');
    }
  }
  function cabinet(a0, a1, height = 0.91, paint = '#e2dfd2', detailed = false) {
    const inner = 6.38 + shift, outer = 7.16 + shift, a = (a0 + a1) / 2;
    arc(inner + 0.07, outer - 0.05, 0.02, 0.14, a0, a1, 'metal', '#303d3e');
    arc(inner + 0.04, outer - 0.02, 0.14, height, a0 + 0.007, a1 - 0.007, 'finish', paint, 0.045);
    arc(inner - 0.035, outer + 0.045, height, height + 0.07, a0 - 0.006, a1 + 0.006, 'grain', trade.wood);
    for (const y of low ? [height * 0.6] : [height * 0.42, height * 0.73]) {
      arc(inner + 0.025, inner + 0.038, y, y + 0.012, a0 + 0.025, a1 - 0.025, 'metal', '#5e6965', 0);
      atWall(0.32, 0.025, 0.032, a, inner, y + 0.06, 'metal', '#89988f');
    }
    if (!low && detailed) {
      arc(inner - 0.005, inner + 0.005, 0.12, 0.135, a0 + 0.014, a1 - 0.014, 'warm', '#e1b783', 0);
      // Fine door reveals, satin pulls and a low vent make the cabinet read as a usable station.
      atWall(0.014, Math.max(0.24, height - 0.24), 0.012, a, inner + 0.035, height * 0.49, 'metal', '#67756e');
      for (const side of [-1, 1]) atWall(0.032, 0.12, 0.03, a + side * 0.045, inner + 0.035, height * 0.58, 'metal', '#b29d77');
      for (let i = 0; i < 4; i++) atWall(0.19, 0.012, 0.01, a + (i - 1.5) * 0.04, inner + 0.035, 0.165 + i * 0.019, 'metal', '#455752');
    } else if (!low) {
      atWall(0.012, Math.max(0.22, height - 0.24), 0.012, a, inner + 0.035, height * 0.49, 'metal', '#67756e');
    }
    const indicators = !low && detailed ? [-1, 0, 1] : [0];
    for (let i = 0; i < indicators.length; i++) {
      const offset = indicators[i] * 0.04;
      atWall(0.03, 0.03, 0.018, a + offset, inner + 0.038, height * 0.82, 'status', i === 1 ? trade.light : '#78b8aa');
    }
  }
  function shelf(a0, a1, y, paint = trade.wood) {
    arc(6.57 + shift, 7.15 + shift, y, y + 0.065, a0, a1, 'grain', paint);
    for (const a of [a0 + 0.025, a1 - 0.025]) atWall(0.045, 0.22, 0.30, a, 6.98 + shift, y - 0.1, 'metal', '#87918c');
  }
  function books(a0, a1, y) {
    const count = low ? 4 : 7;
    for (let k = 0; k < count; k++) {
      const a = a0 + 0.025 + (a1 - a0 - 0.05) * (k + 0.5) / count, h = 0.24 + rnd() * 0.16;
      atWall(0.09 + rnd() * 0.04, h, 0.25, a, 6.9 + shift, y + 0.065 + h / 2, 'grain', ['#85755e', '#506b6c', '#b3aa8d', '#9a604c'][k % 4]);
      if (!low) atWall(0.065, 0.012, 0.01, a, 6.768 + shift, y + h * 0.8, 'finish', '#d4cbb4');
    }
  }

  const bayStart = 0.35, bayEnd = Math.PI / 2 - bayStart;
  const timber = ['calm', 'history', 'community', 'creative'].includes(sector);
  const studio = sector === 'media' || sector === 'creative';
  // Four wall panels are behind the furniture band; their trim stops before the airlocks.
  for (let q = 0; q < 4; q++) {
    const start = q * Math.PI / 2 + bayStart, end = q * Math.PI / 2 + bayEnd;
    arc(R - 0.34, R - 0.27, 0.08, 3.18, start, end, timber ? 'grain' : 'finish', timber ? '#605344' : sector === 'health' ? '#c4d2cc' : '#46565a');
    blockers.push(...footprints(start, end, R - 0.34, R - 0.27));
    if (timber && !(studio && q % 2)) {
      const n = low ? 7 : 13;
      for (let i = 0; i < n; i++) atWall(low ? 0.13 : 0.095, 2.93, 0.06, start + (i + 0.5) * (end - start) / n, R - 0.38, 1.64, 'grain', trade.wood);
    } else if (studio) {
      const n = low ? 4 : 7;
      for (let i = 0; i < n; i++) {
        const a = start + (i + 0.5) * (end - start) / n;
        atWall(0.53, 1.55, 0.12, a, R - 0.43, 2.24, 'soft', i % 2 ? '#465663' : '#273942', 0.025);
        if (!low) for (const y of [1.8, 2.15, 2.5]) atWall(0.51, 0.035, 0.035, a, R - 0.51, y, 'soft', '#657171');
      }
    } else {
      for (const y of low ? [1.1, 2.15] : [0.65, 1.3, 1.95, 2.6]) arc(R - 0.352, R - 0.342, y, y + 0.014, start, end, 'metal', '#80918c', 0);
      for (let i = 1; i < (low ? 3 : 6); i++) atWall(0.015, 3.02, 0.012, start + i * (end - start) / (low ? 3 : 6), R - 0.354, 1.63, 'metal', '#80918c');
    }
    arc(R - 0.48, R - 0.25, 3.16, 3.23, start, end, 'metal', '#a3afa7');
    arc(R - 0.46, R - 0.37, H - 0.20, H - 0.15, start, end, 'warm', '#f5cf95');
    arc(R - 0.50, R - 0.25, H - 0.27, H - 0.21, start, end, 'finish', '#a6afa5');
    if (!low) {
      for (const side of [start + 0.018, end - 0.018]) for (const y of [0.25, H - 0.34]) {
        atWall(0.048, 0.048, 0.032, side, R - 0.375, y, 'metal', '#ae9872');
      }
    }
    // Thin floor inlay is walkable and adds no obstacle.
    arc(5.98 + shift, 6.03 + shift, 0.020, 0.024, start, end, 'metal', accentCSS, 0);
  }
  // An outer suspension avoids the tall mainframe monitor.
  const ceilingY = H - 0.45, lightR = R - 1.94;
  // Each room gets its own plan: the light rig overhead and the inlay underfoot are round, square, linear or
  // hexagonal, so walking into two rooms of the same trade does not feel like the same room twice.
  const plan = ['round', 'square', 'linear', 'hex'][(sd >>> 3) % 4];
  const hanger = (x, z) => cylinder(0.009, 0.009, 0.40, x, H - 0.22, z, 'metal', '#81918b', 5);
  const bar = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), a = -Math.atan2(z1 - z0, x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    box(len, 0.07, 0.11, cx, ceilingY, cz, a, 'metal', '#5c6e6a', 0.015);
    box(len - 0.04, 0.02, 0.06, cx, ceilingY - 0.045, cz, a, 'cool', accentCSS);
  };
  const polyRig = (n, rr, phase) => { const p = Array.from({ length: n }, (_, k) => [Math.cos(phase + k * TAU / n) * rr, Math.sin(phase + k * TAU / n) * rr]); p.forEach(([x, z], k) => { bar(x, z, ...p[(k + 1) % n]); hanger(x, z); }); };
  if (plan === 'square') polyRig(4, lightR, Math.PI / 4);
  else if (plan === 'hex') polyRig(6, lightR * 0.92, 0);
  else if (plan === 'linear') for (const zz of [-lightR * 0.62, 0, lightR * 0.62]) { const half = Math.sqrt(lightR * lightR - zz * zz) * 0.92, rot = (x, z) => [(x - z) * Math.SQRT1_2, (x + z) * Math.SQRT1_2], p0 = rot(-half, zz), p1 = rot(half, zz); bar(...p0, ...p1); hanger(...p0); hanger(...p1); }
  else {
    ring(lightR, 0.048, ceilingY, 'metal', '#5c6e6a');
    ring(lightR, 0.026, ceilingY - 0.045, 'cool', accentCSS);
    for (let q = 0; q < 4; q++) { const a = Math.PI / 4 + q * Math.PI / 2; hanger(Math.cos(a) * lightR, Math.sin(a) * lightR); }
  }
  // the matching floor inlay: flush, walkable, no obstacle
  const inlay = timber ? '#6e5a42' : sector === 'health' ? '#8e9c96' : '#4d5856', edge = accentCSS, fr = lightR * 0.9;
  if (plan === 'square') {
    box(fr * 1.42, 0.006, fr * 1.42, 0, 0.024, 0, Math.PI / 4, timber ? 'grain' : 'finish', inlay);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; box(fr * 1.42, 0.008, 0.035, Math.cos(a + Math.PI / 4) * fr * 0.71, 0.028, Math.sin(a + Math.PI / 4) * fr * 0.71, -a - Math.PI / 4 + Math.PI / 2, 'metal', edge, 0); }
  } else if (plan === 'hex') {
    put(new THREE.CylinderGeometry(fr, fr, 0.006, 6).translate(0, 0.024, 0), timber ? 'grain' : 'finish', inlay);
    put(new THREE.TorusGeometry(fr, 0.02, 3, 6).rotateX(Math.PI / 2).translate(0, 0.028, 0), 'metal', edge);
  } else if (plan === 'linear') {
    // a long runner on the diagonal with brass edge lines
    box(fr * 1.9, 0.006, 1.5, 0, 0.024, 0, -Math.PI / 4, 'soft', inlay);
    for (const o of [-0.78, 0.78]) box(fr * 1.9, 0.008, 0.035, -o * Math.SQRT1_2, 0.028, o * Math.SQRT1_2, -Math.PI / 4, 'metal', edge, 0);
  }

  let skippedBays = 0, fittedBays = 0;
  const fittedAngles = [];
  for (let q = 0; q < 4; q++) {
    for (let b = 0; b < 3; b++) {
      const a = q * Math.PI / 2 + 0.49 + b * 0.295, a0 = a - 0.132, a1 = a + 0.132;
      // Counter lips, equipment and rounded ends are included in the footprint.
      const footprint = footprints(a0 - 0.01, a1 + 0.01, 6.32 + shift, 7.23 + shift);
      if (!clear(footprint)) { skippedBays++; continue; }
      blockers.push(...footprint); fittedBays++; fittedAngles.push(a);
      const radius = 6.84 + shift;
      if (sector === 'tech') {
        arc(6.52 + shift, 7.14 + shift, 0.06, 2.73, a0 + 0.025, a1 - 0.025, 'metal', '#293a40', 0.05);
        const n = low ? 5 : 8;
        for (let j = 0; j < n; j++) {
          const y = 0.36 + j * 2.1 / n;
          atWall(1.08, 0.16, 0.11, a, 6.50 + shift, y, 'finish', '#536366', 0.015);
          atWall(0.1, 0.025, 0.02, a - 0.05, 6.43 + shift, y, 'status', j % 3 ? '#68dec4' : accentCSS);
          if (!low) for (const off of [-0.02, 0.015, 0.05]) atWall(0.13, 0.012, 0.02, a + off, 6.43 + shift, y, 'metal', '#1d2c31');
        }
        shelf(a0, a1, 2.86, '#6c7875');
        if (!low) for (const off of [-0.07, 0, 0.07]) atWall(0.026, 0.7, 0.026, a + off, 7.16 + shift, 2.65, 'metal', off ? '#809184' : accentCSS);
      } else if (sector === 'farm') {
        cabinet(a0, a1, 0.65, '#b4c8b4', b === 1);
        for (const y of low ? [0.91, 1.96] : [0.91, 1.67, 2.43]) {
          shelf(a0, a1, y, '#c4d1bc');
          arc(6.66 + shift, 7.03 + shift, y + 0.08, y + 0.14, a0 + 0.015, a1 - 0.015, 'finish', '#56685a');
          const n = 2;
          for (let k = 0; k < n; k++) plant(a0 + 0.035 + k * (a1 - a0 - 0.07) / (n - 1), radius, y + 0.14, 0.8);
          arc(6.62 + shift, 7.08 + shift, y + 0.54, y + 0.575, a0 + 0.01, a1 - 0.01, 'cool', '#ed9bcc');
        }
        for (const edge of [a0, a1]) atWall(0.045, 2.53, 0.045, edge, 7.07 + shift, 1.61, 'metal', '#9caca5');
      } else if (sector === 'history') {
        cabinet(a0, a1, 0.7, '#827260', b === 1);
        if (q % 2) {
          for (const y of low ? [0.89, 1.97] : [0.89, 1.51, 2.13]) { shelf(a0, a1, y); books(a0, a1, y); }
          for (const edge of [a0, a1]) atWall(0.06, 2.22, 0.51, edge, radius, 1.83, 'grain', trade.wood);
        } else {
          arc(6.60 + shift, 7.09 + shift, 0.80, 0.91, a0 + 0.01, a1 - 0.01, 'finish', '#c3bba8');
          const vase = new THREE.LatheGeometry([[0, 0], [0.1, 0], [0.16, 0.1], [0.21, 0.28], [0.15, 0.46], [0.08, 0.52], [0.08, 0.57], [0.11, 0.58]].map(p => new THREE.Vector2(...p)), low ? 10 : 18);
          put(vase.translate(Math.cos(a) * radius, 0.91, Math.sin(a) * radius), 'grain', b % 2 ? '#9c7153' : '#bcb69b');
          if (!low) {
            atWall(1.28, 0.85, 0.48, a, radius, 1.32, 'glass', '#ffffff');
            for (const edge of [a0 + 0.03, a1 - 0.03]) atWall(0.022, 0.84, 0.022, edge, 6.59 + shift, 1.32, 'metal', '#ad9670');
          }
          arc(6.58 + shift, 7.11 + shift, 1.75, 1.81, a0, a1, 'warm', '#f2d2a3');
        }
      } else if (sector === 'health') {
        if (q % 2 === 0) {
          cabinet(a0, a1, 1.0, '#eef0e6', b === 1);
          for (const off of [-0.07, 0, 0.07]) bottle(a + off, radius, 1.07, 0.22 + rnd() * 0.16, '#d3e1dd');
          atWall(1.22, 0.64, 0.38, a, 7.0 + shift, 2.0, 'finish', '#f0f0e6', 0.04);
          atWall(0.38, 0.025, 0.025, a, 6.795 + shift, 1.81, 'metal', '#79908a');
        } else {
          arc(6.42 + shift, 7.10 + shift, 0.59, 0.77, a0, a1, 'soft', '#b8cec4', 0.065);
          arc(6.45 + shift, 7.08 + shift, 0.77, 0.82, a0 + 0.008, a1 - 0.008, 'soft', '#ebece1');
          for (const edge of [a0 + 0.045, a1 - 0.045]) atWall(0.08, 0.58, 0.47, edge, radius, 0.30, 'metal', '#a7b9b2');
          atWall(0.38, 0.09, 0.48, a0 + 0.045, radius, 0.86, 'soft', '#e1e3d5', 0.035);
        }
      } else if (sector === 'calm') {
        if (b === 1 && q % 2 === 0) {
          arc(6.38 + shift, 7.17 + shift, 0.04, 0.42, a0, a1, 'grain', '#9f9d8e', 0.07);
          arc(6.48 + shift, 7.08 + shift, 0.423, 0.434, a0 + 0.025, a1 - 0.025, 'metal', '#68999a', 0);
          atWall(0.88, 1.33, 0.12, a, 7.10 + shift, 1.04, 'grain', '#87928c', 0.04);
          for (let i = 0; i < (low ? 3 : 7); i++) atWall(0.018, 1.06, 0.008, a + (i - (low ? 1 : 3)) * 0.012, 7.027 + shift, 1.02, 'cool', '#91c8c4');
        } else {
          cabinet(a0, a1, 0.58, '#b09c80', b === 1);
          plant(a, radius, 0.65, 1.4);
          if (!low) bottle(a + 0.075, radius, 0.65, 0.25, '#b9a68a');
        }
      } else if (sector === 'media' || sector === 'creative') {
        cabinet(a0, a1, 0.93, '#8c9b9b', b === 1);
        if ((q + b) % 2) {
          atWall(0.72, 0.60, 0.37, a, radius, 1.30, 'soft', '#25373c', 0.045);
          for (const y of [1.20, 1.45]) {
            const speaker = new THREE.CylinderGeometry(y < 1.3 ? 0.18 : 0.075, y < 1.3 ? 0.18 : 0.075, 0.028, low ? 10 : 18).rotateX(Math.PI / 2).rotateY(-a - Math.PI / 2);
            put(speaker.translate(Math.cos(a) * (radius - 0.20), y, Math.sin(a) * (radius - 0.20)), 'metal', '#7a8a87');
          }
        } else {
          shelf(a0, a1, 1.77);
          books(a0, a1, 1.77);
          for (const off of [-0.06, 0.04]) bottle(a + off, radius, 1.0, 0.22, '#d3c4a6');
        }
      } else if (sector === 'phone' || sector === 'web') {
        cabinet(a0, a1, 0.98, '#c2cbc3', b === 1);
        const n = low ? 2 : 3;
        for (let i = 0; i < n; i++) {
          const angle = a0 + 0.047 + i * (a1 - a0 - 0.094) / (n - 1);
          atWall(0.28, 0.035, 0.28, angle, radius, 1.07, 'metal', '#3c5458', 0.02);
          atWall(0.18, 0.35, 0.032, angle, radius, 1.25, 'finish', '#263a40', 0.018);
          atWall(0.14, 0.28, 0.008, angle, radius - 0.022, 1.26, 'cool', i % 2 ? '#a6ccd0' : accentCSS);
          atWall(0.015, 0.015, 0.25, angle, radius + 0.18, 1.06, 'metal', '#61726e');
        }
      } else if (sector === 'community') {
        // Adjacent modules form a long curved shared table around each free quadrant.
        arc(6.34 + shift, 7.19 + shift, 0.77, 0.85, a0 - 0.014, a1 + 0.014, 'grain', trade.wood, 0.035);
        for (const edge of [a0 + 0.04, a1 - 0.04]) atWall(0.075, 0.75, 0.58, edge, radius, 0.385, 'metal', '#536963');
        if (b === 1) plant(a, radius + 0.05, 0.85, 0.8);
        else atWall(0.31, 0.018, 0.23, a, radius, 0.87, 'soft', '#d9cba6');
        const sr = 5.78 + shift, sx = Math.cos(a) * sr, sz = Math.sin(a) * sr, seat = { c: [sx, sz], r: 0.36 };
        if (clear([seat])) {
          cylinder(0.29, 0.29, 0.10, sx, 0.48, sz, 'soft', '#adb69d');
          cylinder(0.04, 0.04, 0.39, sx, 0.245, sz, 'metal', '#73827b');
          cylinder(0.24, 0.27, 0.06, sx, 0.03, sz, 'metal', '#53665f');
          seats.push({ x: sx, z: sz, ry: Math.PI / 2 - a, type: 'chair', y: 0.53 });
          blockers.push(seat);
        }
      }
    }
  }

  // Screens sit above counter height, but do not run through tall seed props.
  const displayCandidates = [Math.PI * 1.25, Math.PI * 1.75, Math.PI * 0.75, Math.PI * 0.25];
  const upperDisplay = ['farm', 'tech', 'history', 'health', 'media', 'creative'].includes(sector);
  let screenCount = 0;
  for (const a of displayCandidates) {
    if ((studio || sector === 'community') && a === Math.PI / 4) continue;
    const span = upperDisplay ? 0.27 : 0.53;
    const fp = footprints(a - span / 2, a + span / 2, 6.98 + shift, 7.19 + shift);
    if (!clear(fp)) continue;
    // Upper ribbon displays clear racks, bookcases, wall cupboards and cable trays.
    const screenRadius = upperDisplay ? 7.12 + shift : 7.03 + shift;
    screen(a, screenRadius, upperDisplay ? H - 0.58 : 2.39, span, upperDisplay ? 0.64 : 1.05, screenCount);
    interactions.push({ id: 'screen-' + screenCount, kind: 'screen', x: Math.cos(a) * (screenRadius - 1.55), z: Math.sin(a) * (screenRadius - 1.55), radius: 1.8, label: 'Open business profile' });
    if (++screenCount >= (low ? 1 : 2)) break;
  }
  // If furniture blocks every regular display bay, try one narrower high ribbon; omit it if
  // even that footprint is occupied, since the room's mainframe already provides the profile screen.
  if (!screenCount) for (const a of displayCandidates) {
    const screenRadius = 7.12 + shift, fp = footprints(a - 0.135, a + 0.135, 6.98 + shift, 7.19 + shift);
    if (!clear(fp)) continue;
    screen(a, screenRadius, H - 0.58, 0.27, 0.64);
    interactions.push({ id: 'screen-0', kind: 'screen', x: Math.cos(a) * (screenRadius - 1.55), z: Math.sin(a) * (screenRadius - 1.55), radius: 1.8, label: 'Open business profile' });
    screenCount = 1; break;
  }

  // Every room gets a trade-specific station interaction. It uses one merged status-light batch,
  // so the visual response adds no per-frame allocations or extra mesh per rack.
  let activity = null;
  const activityRadii = [4.9, 4.4, 3.9, 3.4];
  for (const radius of activityRadii) {
    for (const a of fittedAngles) {
      const point = { c: [Math.cos(a) * radius, Math.sin(a) * radius], r: 0.55 };
      if (clear([point])) { activity = { a, point }; break; }
    }
    if (activity) break;
  }
  // If props occupy the first aisle spots, scan other clear points inside the fitted bay ring.
  // This remains tied to the hardware perimeter instead of placing an arbitrary room-center prompt.
  if (!activity) for (let radius = 5.2; radius >= 3.2 && !activity; radius -= 0.4) {
    for (let i = 0; i < 48; i++) {
      const a = i * TAU / 48, point = { c: [Math.cos(a) * radius, Math.sin(a) * radius], r: 0.55 };
      if (!clear([point])) continue;
      const bay = fittedAngles.reduce((best, x) => Math.abs(Math.atan2(Math.sin(a - x), Math.cos(a - x))) < Math.abs(Math.atan2(Math.sin(a - best), Math.cos(a - best))) ? x : best, fittedAngles[0] ?? a);
      activity = { a: bay, point }; break;
    }
  }
  if (activity) {
    interactions.push({ id: 'trade', kind: 'trade', x: activity.point.c[0], z: activity.point.c[1], radius: 1.45, label: trade.action, message: trade.message, focus: !!trade.focus });
    const marker = { c: [Math.cos(activity.a) * (6.43 + shift), Math.sin(activity.a) * (6.43 + shift)], r: 0.11 };
    if (clear([marker])) atWall(0.095, 0.095, 0.018, activity.a, 6.43 + shift, 1.12, 'status', trade.light || accentCSS);
  }

  if (studio || sector === 'community') {
    const a = Math.PI / 4;
    atWall(2.36, 1.18, 0.065, a, 7.07 + shift, 2.30, 'grain', studio ? '#b9ab90' : '#8e9d85', 0.025);
    const n = low ? 4 : 6;
    for (let i = 0; i < n; i++) {
      const angle = a + ((i % 3) - 1) * 0.095, y = 2.05 + Math.floor(i / 3) * 0.48;
      atWall(0.45, 0.34, 0.012, angle, 6.99 + shift, y, 'soft', ['#e3d6b6', '#c68c71', '#8daba4', '#b6bcc5'][i % 4]);
      atWall(0.045, 0.045, 0.02, angle, 6.97 + shift, y + 0.15, 'metal', '#b79b69');
    }
    if (sector === 'community') for (let i = 0; i < (low ? 3 : 5); i++) {
      const a = Math.PI * 0.75 + (i - (low ? 1 : 2)) * 0.085;
      atWall(0.045, 0.20, 0.045, a, 7.16 + shift, 1.83, 'metal', '#b49a72');
      atWall(0.045, 0.045, 0.18, a, 7.09 + shift, 1.75, 'metal', '#b49a72');
    }
    if (!low && studio) {
      for (const a of [Math.PI * 0.68, Math.PI * 0.84]) atWall(0.78, 0.52, 0.07, a, 6.98 + shift, 2.70, 'warm', '#f0dfbd', 0.03);
    }
  }
  if (sector === 'tech') {
    for (let q = 0; q < 4; q++) {
      const a0 = q * Math.PI / 2 + bayStart, a1 = q * Math.PI / 2 + bayEnd;
      arc(6.97 + shift, 7.20 + shift, 3.22, 3.29, a0, a1, 'metal', '#788a87');
      if (!low) for (const y of [3.32, 3.36]) arc(7.02 + shift, 7.11 + shift, y, y + 0.017, a0, a1, 'metal', y < 3.35 ? '#b49d75' : '#688c91', 0);
    }
  }

  let triangles = 0;
  for (const [key, geometries] of batches) {
    const merged = mergeGeometries(geometries, false);
    for (const g of geometries) g.dispose();
    if (!merged) throw new Error('Unable to merge interior material batch: ' + key);
    merged.computeBoundingSphere();
    const m = new THREE.Mesh(merged, materials[key]);
    m.name = 'interior:' + key; m.receiveShadow = !['warm', 'cool', 'status', 'screen', 'glass'].includes(key);
    m.userData.noOcc = true;
    if (key === 'glass') m.renderOrder = 2;
    group.add(m); triangles += merged.attributes.position.count / 3;
  }
  for (const [key, mat] of Object.entries(materials)) if (!batches.has(key)) mat.dispose();
  group.userData.interior = { sector, tier: low ? 'low' : 'high', triangles, drawCalls: group.children.length, fittedBays, skippedBays, screenCount };
  // One merged status-light batch drives every short room interaction cue.
  const statusMat = materials.status, phase = (sd % 1000) / 1000 * TAU;
  let pulseUntil = 0;
  group.userData.update = seconds => {
    const now = performance.now();
    if (sector === 'tech') {
      const hz = now < pulseUntil ? 8.5 : 2.1;
      statusMat.color.setScalar(0.32 + 0.68 * Math.sin(seconds * hz + phase) ** 4);
    } else if (sector === 'media') statusMat.color.setScalar(now < pulseUntil ? 1.25 : 0.22);
    else if (sector === 'calm' && now < pulseUntil) statusMat.color.setScalar(0.48 + 0.24 * Math.sin(seconds * 1.7 + phase));
    else if (now < pulseUntil) {
      statusMat.color.setScalar(0.36 + 0.64 * Math.sin(seconds * 5.6 + phase) ** 4);
    } else statusMat.color.setScalar(0.6);
  };
  const statusMesh = group.children.find(m => m.material === statusMat);
  if (statusMesh) statusMesh.onBeforeRender = () => group.userData.update(performance.now() / 1000);
  group.userData.interact = id => {
    if (!disposed && (id === 'trade' || String(id).startsWith('screen-'))) pulseUntil = performance.now() + (id === 'trade' ? 8000 : 2400);
  };
  let disposed = false;
  group.userData.dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const m of group.children) { m.geometry.dispose(); m.material.dispose(); }
    texture.dispose();
  };
  return { group, blockers, seats, interactions };
}
