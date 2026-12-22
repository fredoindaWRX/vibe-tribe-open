// The food court: an open plaza east of the business district. A crescent of six food stalls under striped awnings
// faces a courtyard of shared tables with parasols, planters and string lights between lamp masts. Every stall can be
// ordered from and every chair can be sat on. All plant-based kitchens: it is a station that grows its own food.
// boards, awning pairs and menus from the design pack (assets/signs, see CREDITS.md)
const STALLS = [
  { name: 'Noodle Bar', svg: 'noodle-bar', color: '#C65E45', light: '#F7F0E7', menu: 'Miso broth, buckwheat noodles, charred shiitake.' },
  { name: 'Hydro Greens', svg: 'hydro-greens', color: '#3C8576', light: '#DCE9E1', menu: 'Cut-to-order greens, lemon tahini, house herbs.' },
  { name: 'Tortilla Co.', svg: 'tortilla-co', color: '#D99A3D', light: '#FBF1D8', menu: 'Blue corn tortillas, adobo mushrooms, lime slaw.' },
  { name: 'Bakehouse', svg: 'bakehouse', color: '#AE7859', light: '#EAD8C3', menu: 'Olive-oil sourdough, rosemary buns, seeded loaf.' },
  { name: 'Smoothie Lab', svg: 'smoothie-lab', color: '#827AA4', light: '#E7E2EE', menu: 'Blended-to-order fruit, oat milk, tender greens.' },
  { name: 'Dumpling House', svg: 'dumpling-house', color: '#B96570', light: '#F0DFDA', menu: 'Steamed vegetable dumplings, ginger broth, chili crisp.' },
];

export function createFoodCourt({ THREE, pbr, canvasTex, svgTex, loadModel, mesh, merge, slab, ST, x: X, z: Z, size = 32 }) {
  const group = new THREE.Group(); group.name = 'foodCourt'; group.position.set(X, 0, Z);
  const interactions = [], blockers = [];
  const R = size / 2;
  const pave = pbr('hexagonal_concrete_paving', 4, { color: 0xd9d2c2 });
  group.add(slab(size, pave, 0));
  // a round inner court in warmer stone
  group.add(mesh(new THREE.CircleGeometry(9.2, 96).rotateX(-Math.PI / 2), pbr('hexagonal_concrete_paving', 2, { color: 0xc9b597 }), 0, 0.02, 0, false));
  group.add(mesh(new THREE.TorusGeometry(9.25, 0.05, 4, 128).rotateX(Math.PI / 2), ST.cyan, 0, 0.03, 0, false));

  const white = new THREE.MeshPhysicalMaterial({ color: 0xf1efe9, roughness: 0.35, clearcoat: 0.4 });
  const steel = new THREE.MeshPhysicalMaterial({ color: 0x5d666c, metalness: 0.75, roughness: 0.36 });
  const oak = pbr('white_oak_veneer', 1, { color: 0x9a7650 });
  const rounded = (w, h, d, r) => { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -d / 2); };

  // ---- the stalls: a crescent on the far side, each facing the courtyard
  const ARC0 = Math.PI * 0.62, ARC1 = Math.PI * 1.38, SR = 12.2;
  STALLS.forEach((st, i) => {
    const a = ARC0 + (ARC1 - ARC0) * (i + 0.5) / STALLS.length, sx = Math.cos(a) * SR, sz = Math.sin(a) * SR;
    const g = new THREE.Group(); g.position.set(sx, 0, sz); g.rotation.y = -a - Math.PI / 2; group.add(g); // local +z faces the court
    // counter, back wall, side panels and a slim roof slab
    g.add(mesh(rounded(3.2, 1.05, 0.8, 0.08).translate(0, 0.525, 0.7), white));
    g.add(mesh(new THREE.BoxGeometry(3.24, 0.06, 0.95).translate(0, 1.08, 0.7), oak));
    g.add(mesh(new THREE.BoxGeometry(3.4, 2.7, 0.14).translate(0, 1.35, -0.85), white));
    for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.12, 2.7, 1.9).translate(s * 1.64, 1.35, 0.05), white));
    g.add(mesh(new THREE.BoxGeometry(3.6, 0.12, 2.3).translate(0, 2.76, 0.1), white));
    // striped awning, sloping out over the counter
    const stripe = canvasTex(256, 64, (c, W, H) => { for (let k = 0; k < 8; k++) { c.fillStyle = k % 2 ? st.light : st.color; c.fillRect(k * W / 8, 0, W / 8, H); } c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(0, H - 6, W, 6); });
    const aw = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.1, 1, 1), new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.85, side: THREE.DoubleSide }));
    aw.position.set(0, 2.45, 1.65); aw.rotation.x = -Math.PI / 2 + 0.45; aw.castShadow = true; g.add(aw);
    // a lit name board
    const draw = (c, W, H) => { c.fillStyle = '#1d2226'; c.fillRect(0, 0, W, H); c.fillStyle = st.color; c.fillRect(0, H - 10, W, 10); c.font = '700 64px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#f7f3ea'; c.fillText(st.name, W / 2, H / 2 - 4); }, sign = svgTex ? svgTex(st.svg, 1040, 260, draw) : canvasTex(512, 128, draw);
    g.add(mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshBasicMaterial({ map: sign, toneMapped: false, alphaTest: 0.5 }), 0, 3.2, 1.0, false));
    g.add(mesh(new THREE.BoxGeometry(2.7, 0.72, 0.06).translate(0, 3.2, 0.96), steel));
    // warm light strip under the roof edge
    g.add(mesh(new THREE.BoxGeometry(3.3, 0.04, 0.04), ST.glow('#ffd9a0', 2), 0, 2.68, 1.2, false));
    blockers.push({ c: [X + sx + Math.cos(a) * 0.2, Z + sz + Math.sin(a) * 0.2], r: 1.7 });
    const ix = X + Math.cos(a) * (SR - 2.3), iz = Z + Math.sin(a) * (SR - 2.3);
    interactions.push({ kind: 'trade', icon: 'spark', x: ix, z: iz, y: 0, radius: 1.6, label: 'Order at ' + st.name, message: st.name + ': ' + st.menu + ' Meals here are free for residents.' });
    // something on each counter
    const props = [['ceramic_vase_02', 0.35], ['plastic_bottle_gallon', 0.32], ['wooden_crate_01', 0.3], ['potted_plant_01', 0.45]];
    const [pn, ph] = props[i % props.length];
    loadModel(pn).then(m => { if (!m) return; const bb = new THREE.Box3().setFromObject(m), k = ph / Math.max(0.01, bb.max.y - bb.min.y); for (const dx of [-0.9, 0.95]) { const o = m.clone(); o.scale.multiplyScalar(k); o.position.set(dx, 1.11, 0.75); o.traverse(n => { if (n.isMesh) n.userData.noOcc = true; }); g.add(o); } });
  });

  // ---- the courtyard: round tables with four chairs and a parasol each
  const TABLES = [[0, 0], [-4.2, -3.4], [-4.2, 3.4], [3.6, -4.6], [3.6, 4.6], [5.6, 0], [-1.2, -6.6], [-1.2, 6.6]];
  const parasol = (() => {
    const pts = [[0, 0.02], [0.6, 0.07], [1.25, 0.2], [1.7, 0.36], [1.72, 0.4]].map(([r, y]) => new THREE.Vector2(r, -y));
    return new THREE.LatheGeometry(pts, 8).translate(0, 2.55, 0);
  })();
  const canvasMat = col => new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, side: THREE.DoubleSide });
  TABLES.forEach(([tx, tz], i) => {
    group.add(mesh(parasol, canvasMat(['#e9e1cf', '#d9573b', '#4f9a5a', '#e0a73a'][i % 4]), tx, 0, tz));
    group.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 10).translate(0, 1.3, 0), steel, tx, 0, tz));
    blockers.push({ c: [X + tx, Z + tz], r: 0.6 });
    for (let k = 0; k < 4; k++) {
      const q = k * Math.PI / 2 + i * 0.3, cx = tx + Math.cos(q) * 0.85, cz = tz + Math.sin(q) * 0.85;
      interactions.push({ kind: 'seat', x: X + tx + Math.cos(q) * 1.25, z: Z + tz + Math.sin(q) * 1.25, y: 0, radius: 0.9, label: 'Sit and eat', seat: { x: X + cx, z: Z + cz, ry: Math.atan2(tx - cx, tz - cz), type: 'chair', y: 0.45 } });
    }
  });
  loadModel('round_wooden_table_02').then(m => { if (!m) return; for (const [tx, tz] of TABLES) { const o = m.clone(); o.position.set(tx, 0, tz); o.traverse(n => { if (n.isMesh) n.userData.noOcc = true; }); group.add(o); } });
  loadModel('gallinera_chair').then(m => { if (!m) return; TABLES.forEach(([tx, tz], i) => { for (let k = 0; k < 4; k++) { const q = k * Math.PI / 2 + i * 0.3, o = m.clone(); o.position.set(tx + Math.cos(q) * 0.85, 0, tz + Math.sin(q) * 0.85); o.rotation.y = Math.atan2(-Math.cos(q), -Math.sin(q)); o.traverse(n => { if (n.isMesh) n.userData.noOcc = true; }); group.add(o); } }); });

  // ---- lamp masts round the court with string lights swinging between them
  const MASTS = Array.from({ length: 8 }, (_, k) => { const a = k * Math.PI / 4 + Math.PI / 8; return [Math.cos(a) * 9.6, Math.sin(a) * 9.6]; });
  const bulbs = [], wires = [];
  MASTS.forEach(([mx, mz], k) => {
    group.add(mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.2, 12).translate(0, 2.1, 0), steel, mx, 0, mz));
    blockers.push({ c: [X + mx, Z + mz], r: 0.3 });
    const [nx, nz] = MASTS[(k + 1) % MASTS.length], pts = [];
    for (let j = 0; j <= 16; j++) { const t = j / 16, y = 4.1 - Math.sin(t * Math.PI) * 0.7; pts.push(new THREE.Vector3(mx + (nx - mx) * t, y, mz + (nz - mz) * t)); if (j && j < 16 && j % 2 === 0) bulbs.push(new THREE.SphereGeometry(0.07, 10, 8).translate(mx + (nx - mx) * t, y - 0.1, mz + (nz - mz) * t)); }
    wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012, 4));
    // and one wire to the centre parasol from every other mast, like a tent of lights
    if (k % 2 === 0) { const c = []; for (let j = 0; j <= 12; j++) { const t = j / 12, y = 4.1 - Math.sin(t * Math.PI) * 0.5 + t * -0.6; c.push(new THREE.Vector3(mx * (1 - t), y, mz * (1 - t))); if (j && j < 12 && j % 2 === 0) bulbs.push(new THREE.SphereGeometry(0.07, 10, 8).translate(mx * (1 - t), y - 0.1, mz * (1 - t))); } wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 18, 0.012, 4)); }
  });
  group.add(mesh(merge(wires), steel, 0, 0, 0, false));
  group.add(mesh(merge(bulbs), ST.glow('#ffd08a', 3), 0, 0, 0, false));

  // ---- planters on the open side, and the entrance sign
  loadModel('potted_plant_02').then(m => { if (!m) return; const bb = new THREE.Box3().setFromObject(m), k = 1.5 / Math.max(0.01, bb.max.y - bb.min.y); for (let i = 0; i < 6; i++) { const a = -Math.PI * 0.32 + i * Math.PI * 0.128, o = m.clone(); o.scale.multiplyScalar(k); o.position.set(Math.cos(a) * 13.6, 0, Math.sin(a) * 13.6); o.rotation.y = a; o.traverse(n => { if (n.isMesh) n.userData.noOcc = true; }); group.add(o); blockers.push({ c: [X + Math.cos(a) * 13.6, Z + Math.sin(a) * 13.6], r: 0.5 }); } });
  const board = canvasTex(1024, 256, (c, W, H) => { c.fillStyle = '#1d2226'; c.fillRect(0, 0, W, H); c.fillStyle = '#f2c06b'; c.fillRect(0, H - 14, W, 14); c.font = '800 120px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#f7f3ea'; c.fillText('FOOD COURT', W / 2, H / 2 - 6); });
  const gate = new THREE.Group(); gate.position.set(R - 1.2, 0, 0); gate.rotation.y = Math.PI / 2; group.add(gate);
  for (const s of [-1, 1]) { gate.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.6, 14).translate(0, 2.3, 0), steel, s * 2.9, 0, 0)); blockers.push({ c: [X + R - 1.2, Z + s * 2.9], r: 0.3 }); }
  gate.add(mesh(new THREE.PlaneGeometry(5.2, 1.3), new THREE.MeshBasicMaterial({ map: board, toneMapped: false, side: THREE.DoubleSide }), 0, 4.2, 0, false));
  gate.add(mesh(new THREE.BoxGeometry(5.5, 1.45, 0.08), steel, 0, 4.2, -0.06));
  { const back = mesh(new THREE.PlaneGeometry(5.2, 1.3), new THREE.MeshBasicMaterial({ map: board, toneMapped: false }), 0, 4.2, -0.11, false); back.rotation.y = Math.PI; gate.add(back); }
  interactions.push({ kind: 'trade', icon: 'info', x: X + R - 3, z: Z, y: 0, radius: 2.4, label: 'Read: Food Court', message: 'Food Court: six kitchens, all plant-based, cooked from what the station grows. Meals are free for residents. Grab a table and sit down to eat.' });

  group.traverse(o => { if (o.isMesh) o.userData.noOcc = o.userData.noOcc ?? true; });
  return { group, interactions, blockers, cells: [] };
}
