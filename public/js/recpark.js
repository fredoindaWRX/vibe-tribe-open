// The recreation park: a lawn west of Tribe Center with a five-a-side pitch (goals with nets and a ball you can kick),
// a picnic lawn of tables and benches, two food kiosks, shrubs round the edge and a gate sign. Mirrors the food court.
const KIOSKS = [
  { name: 'Sorbet Cart', svg: 'sorbet-cart', color: '#827AA4', light: '#E7E2EE', menu: 'Orchard fruit sorbet: mango, berry or lime. Free for residents.' },
  { name: 'Veggie Grill', svg: 'veggie-grill', color: '#64835F', light: '#E0E9DC', menu: 'Grilled corn, mushroom skewers and flatbread from station wheat.' },
];

export function createRecPark({ THREE, pbr, canvasTex, svgTex, loadModel, mesh, slab, ST, x: X, z: Z, size = 32 }) {
  const group = new THREE.Group(); group.name = 'recPark'; group.position.set(X, 0, Z);
  const interactions = [], blockers = [], R = size / 2;
  group.add(slab(size, pbr('hexagonal_concrete_paving', 4, { color: 0xd9d2c2 }), 0));
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf1efe9, roughness: 0.35, clearcoat: 0.4 });
  const steel = new THREE.MeshPhysicalMaterial({ color: 0x5d666c, metalness: 0.75, roughness: 0.36 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.7 });
  const flat = (w, d, x, z, y = 0.035) => mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), paint, x, y, z, false);

  // ---- the pitch: 22 x 13 m of bright lawn, painted lines, two goals with nets
  const PW = 22, PD = 13, PX = -2.5, PZ = -6.5 + 3.5;
  group.add(mesh(new THREE.PlaneGeometry(PW + 2, PD + 2).rotateX(-Math.PI / 2), pbr('leafy_grass', 2, { color: 0x8fc46a }), PX, 0.02, PZ, false));
  const L = 0.09;
  group.add(flat(PW, L, PX, PZ - PD / 2)); group.add(flat(PW, L, PX, PZ + PD / 2));
  group.add(flat(L, PD, PX - PW / 2, PZ)); group.add(flat(L, PD, PX + PW / 2, PZ)); group.add(flat(L, PD, PX, PZ));
  group.add(mesh(new THREE.RingGeometry(1.95, 2.04, 48).rotateX(-Math.PI / 2), paint, PX, 0.035, PZ, false));
  for (const s of [-1, 1]) {
    group.add(flat(L, 6, PX + s * (PW / 2 - 3), PZ)); group.add(flat(3, L, PX + s * (PW / 2 - 1.5), PZ - 3)); group.add(flat(3, L, PX + s * (PW / 2 - 1.5), PZ + 3));
  }
  const net = canvasTex(256, 256, (c, W, H) => { c.clearRect(0, 0, W, H); c.strokeStyle = 'rgba(245,245,240,.95)'; c.lineWidth = 3; for (let i = 0; i <= W; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, H); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(W, i); c.stroke(); } });
  net.wrapS = net.wrapT = THREE.RepeatWrapping; net.repeat.set(3, 2);
  const netMat = new THREE.MeshStandardMaterial({ map: net, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9 });
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(PX + s * PW / 2, 0, PZ); g.rotation.y = s > 0 ? 0 : Math.PI; group.add(g);
    const GW = 3, GH = 1.6, GD = 1.1, tube = (len) => new THREE.CylinderGeometry(0.045, 0.045, len, 12);
    for (const z of [-GW / 2, GW / 2]) g.add(mesh(tube(GH).translate(0, GH / 2, 0), white, 0, 0, z));
    g.add(mesh(tube(GW).rotateX(Math.PI / 2), white, 0, GH, 0));
    for (const z of [-GW / 2, GW / 2]) g.add(mesh(tube(Math.hypot(GD, GH)).rotateZ(Math.atan2(GD, GH)).translate(GD / 2, GH / 2, 0), steel, 0, 0, z));
    g.add(mesh(new THREE.PlaneGeometry(GW, Math.hypot(GD, GH)).rotateY(Math.PI / 2).rotateZ(Math.atan2(GD, GH)), netMat, GD / 2, GH / 2, 0, false));
    for (const z of [-GW / 2, GW / 2]) g.add(mesh(new THREE.PlaneGeometry(GD, GH).translate(GD / 2, GH / 2, 0), netMat, 0, 0, z, false));
    blockers.push({ c: [X + PX + s * (PW / 2 + 0.5), Z + PZ - GW / 2], r: 0.3 }, { c: [X + PX + s * (PW / 2 + 0.5), Z + PZ + GW / 2], r: 0.3 });
  }
  // the ball: kick it and it rolls somewhere new on the pitch
  let ball = null, roll = null;
  loadModel('football').then(m => { if (!m) return; const bb = new THREE.Box3().setFromObject(m), k = 0.22 / Math.max(0.01, bb.max.y - bb.min.y); ball = m.clone(); ball.userData.dynamic = true; ball.scale.multiplyScalar(k); ball.position.set(PX, 0, PZ); group.add(ball); });
  const kick = { kind: 'trade', icon: 'spark', sound: 'kick', x: X + PX, z: Z + PZ, y: 0, radius: 1.6, label: 'Kick the ball', message: 'Nice kick!',
    activate() {
      if (!ball) return false; const from = ball.position.clone(), to = new THREE.Vector3(PX + (Math.random() - 0.5) * (PW - 3), 0, PZ + (Math.random() - 0.5) * (PD - 3)), t0 = performance.now();
      cancelAnimationFrame(roll);
      const step = () => { const t = Math.min(1, (performance.now() - t0) / 1400), e = 1 - Math.pow(1 - t, 3); ball.position.lerpVectors(from, to, e); ball.position.y = Math.sin(t * Math.PI) * 0.9 * (1 - t); ball.rotation.x += 0.25 * (1 - t); kick.x = X + ball.position.x; kick.z = Z + ball.position.z; if (t < 1) roll = requestAnimationFrame(step); };
      roll = requestAnimationFrame(step);
    } };
  interactions.push(kick);

  // ---- picnic lawn on the south side: round tables with two benches each
  const PIC = [[-10, 10.5], [-4.5, 11], [1, 10.5], [6.5, 11]];
  group.add(mesh(new THREE.PlaneGeometry(22, 7).rotateX(-Math.PI / 2), pbr('leafy_grass', 2, { color: 0x86b863 }), -2, 0.02, 10.8, false));
  loadModel('round_wooden_table_02').then(m => { if (!m) return; for (const [tx, tz] of PIC) { const o = m.clone(); o.position.set(tx, 0, tz); group.add(o); } });
  loadModel('painted_wooden_bench').then(m => {
    if (!m) return; const bb = new THREE.Box3().setFromObject(m), sz = bb.getSize(new THREE.Vector3()), k = 1.6 / Math.max(sz.x, sz.z);
    for (const [tx, tz] of PIC) for (const s of [-1, 1]) { const o = m.clone(); o.scale.multiplyScalar(k); o.position.set(tx, 0, tz + s * 1.15); o.rotation.y = s > 0 ? Math.PI : 0; group.add(o); }
  });
  for (const [tx, tz] of PIC) {
    blockers.push({ c: [X + tx, Z + tz], r: 0.6 });
    for (const s of [-1, 1]) interactions.push({ kind: 'seat', x: X + tx, z: Z + tz + s * 1.6, y: 0, radius: 0.9, label: 'Sit and picnic', seat: { x: X + tx, z: Z + tz + s * 1.15, ry: s > 0 ? Math.PI : 0, type: 'chair', y: 0.45 } });
  }

  // ---- two food kiosks on the north edge, facing the pitch
  const rounded = (w, h, d, r) => { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -d / 2); };
  KIOSKS.forEach((k, i) => {
    const kx = -9 + i * 13, kz = -13.4, g = new THREE.Group(); g.position.set(kx, 0, kz); group.add(g); // local +z faces the pitch
    g.add(mesh(rounded(2.6, 1.05, 1.0, 0.1).translate(0, 0.525, 0), white));
    g.add(mesh(new THREE.BoxGeometry(2.7, 0.06, 1.1).translate(0, 1.08, 0), pbr('white_oak_veneer', 1, { color: 0x9a7650 })));
    for (const x of [-1.25, 1.25]) for (const z of [-0.45, 0.45]) g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 10).translate(0, 1.2, 0), steel, x, 0, z));
    const stripe = canvasTex(256, 64, (c, W, H) => { for (let j = 0; j < 8; j++) { c.fillStyle = j % 2 ? k.light : k.color; c.fillRect(j * W / 8, 0, W / 8, H); } });
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.7), new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.85, side: THREE.DoubleSide }));
    roof.position.set(0, 2.5, 0.1); roof.rotation.x = -Math.PI / 2 + 0.18; roof.castShadow = true; g.add(roof);
    const draw = (c, W, H) => { c.fillStyle = '#1d2226'; c.fillRect(0, 0, W, H); c.fillStyle = k.color; c.fillRect(0, H - 10, W, 10); c.font = '700 62px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#f7f3ea'; c.fillText(k.name, W / 2, H / 2 - 4); }, sign = svgTex ? svgTex(k.svg, 1080, 300, draw) : canvasTex(512, 128, draw);
    g.add(mesh(new THREE.PlaneGeometry(1.98, 0.55), new THREE.MeshBasicMaterial({ map: sign, toneMapped: false, alphaTest: 0.5 }), 0, 1.5, 0.52, false));
    blockers.push({ c: [X + kx, Z + kz], r: 1.4 });
    interactions.push({ kind: 'trade', icon: 'spark', x: X + kx, z: Z + kz + 1.8, y: 0, radius: 1.5, label: 'Order at ' + k.name, message: k.name + ': ' + k.menu });
  });

  // ---- shrubs round the edge, benches along the touchline, the gate sign facing Tribe Center
  loadModel('shrub_02').then(m => { if (!m) return; const bb = new THREE.Box3().setFromObject(m), s = 1.1 / Math.max(0.01, bb.max.y - bb.min.y); for (let i = 0; i < 14; i++) { const t = i / 13, o = m.clone(); o.scale.multiplyScalar(s * (0.85 + (i % 3) * 0.12)); o.position.set(-R + 0.9, 0, -R + 2 + t * (size - 4)); o.rotation.y = i * 1.7; group.add(o); } });
  loadModel('painted_wooden_bench').then(m => { if (!m) return; const bb = new THREE.Box3().setFromObject(m), sz = bb.getSize(new THREE.Vector3()), k = 1.8 / Math.max(sz.x, sz.z); for (const bx of [-9, -2.5, 4]) { const o = m.clone(); o.scale.multiplyScalar(k); o.position.set(bx, 0, PZ - PD / 2 - 1.6); group.add(o); interactions.push({ kind: 'seat', x: X + bx, z: Z + PZ - PD / 2 - 1.2, y: 0, radius: 0.9, label: 'Watch the game', seat: { x: X + bx, z: Z + PZ - PD / 2 - 1.6, ry: 0, type: 'chair', y: 0.45 } }); } });
  const board = canvasTex(1024, 256, (c, W, H) => { c.fillStyle = '#1d2226'; c.fillRect(0, 0, W, H); c.fillStyle = '#72c6bd'; c.fillRect(0, H - 14, W, 14); c.font = '800 104px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#f7f3ea'; c.fillText('RECREATION PARK', W / 2, H / 2 - 6); });
  const gate = new THREE.Group(); gate.position.set(R - 1.2, 0, 0); gate.rotation.y = Math.PI / 2; group.add(gate);
  for (const s of [-1, 1]) { gate.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.6, 14).translate(0, 2.3, 0), steel, s * 2.9, 0, 0)); blockers.push({ c: [X + R - 1.2, Z + s * 2.9], r: 0.3 }); }
  gate.add(mesh(new THREE.BoxGeometry(5.5, 1.45, 0.08), steel, 0, 4.2, 0));
  for (const s of [1, -1]) { const p = mesh(new THREE.PlaneGeometry(5.2, 1.3), new THREE.MeshBasicMaterial({ map: board, toneMapped: false }), 0, 4.2, s * 0.05, false); if (s < 0) p.rotation.y = Math.PI; gate.add(p); }
  interactions.push({ kind: 'trade', icon: 'info', x: X + R - 3, z: Z, y: 0, radius: 2.4, label: 'Read: Recreation Park', message: 'Recreation Park: a five-a-side pitch, a picnic lawn and two food kiosks. Kick the ball, grab a sorbet, sit in the sun.' });

  group.traverse(o => { if (o.isMesh) o.userData.noOcc = o.userData.noOcc ?? true; });
  return { group, interactions, blockers };
}
