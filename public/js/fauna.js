// Life on the ring: butterflies drifting over the open ground near you and small flocks of birds wheeling under the
// glass. Everything lives in flat ring coordinates and is bent onto the ring with frameAt, like the walkers.
// Wings are drawn once to a canvas (with alpha) and flap by turning each wing about the body axis every frame.
export function createFauna({ THREE, frameAt, surfaceAt, blocked = () => false, lite = false }) {
  const group = new THREE.Group(); group.name = 'fauna'; group.visible = false;
  const M = new THREE.Matrix4(), F = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YZX'), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();

  // ---- butterflies
  const wingTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const lobe = (cx, cy, rx, ry, rot) => { g.beginPath(); g.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); g.fill(); };
    g.fillStyle = '#ffffff'; lobe(62, 42, 58, 36, -0.35); lobe(46, 92, 38, 28, 0.5);
    g.globalCompositeOperation = 'source-atop';
    g.strokeStyle = 'rgba(20,16,12,.9)'; g.lineWidth = 9; g.beginPath(); g.ellipse(62, 42, 58, 36, -0.35, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.ellipse(46, 92, 38, 28, 0.5, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(20,16,12,.55)'; g.lineWidth = 2; for (const [x, y] of [[110, 30], [96, 62], [74, 100], [30, 112]]) { g.beginPath(); g.moveTo(4, 64); g.lineTo(x, y); g.stroke(); }
    g.fillStyle = '#ffffff'; for (const [x, y] of [[104, 26], [112, 44], [94, 18], [70, 112]]) { g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const wingMat = new THREE.MeshStandardMaterial({ map: wingTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75 });
  const right = new THREE.PlaneGeometry(0.12, 0.12).rotateX(Math.PI / 2).translate(0.06, 0, 0);
  const left = right.clone(); { const p = left.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, -p.getX(i)); left.index.array.reverse(); }
  // the canvas wing has its hinge on the left edge, so both wings share the texture
  const NB = lite ? 18 : 36, wR = new THREE.InstancedMesh(right, wingMat, NB), wL = new THREE.InstancedMesh(left, wingMat, NB);
  for (const m of [wR, wL]) { m.frustumCulled = false; m.castShadow = false; group.add(m); }
  const HUES = [0xf08a24, 0xf2d24b, 0xf4f1e6, 0x5ea8ff, 0xe86a92, 0xb9e06a];
  const flies = Array.from({ length: NB }, (_, i) => {
    C.setHex(HUES[i % HUES.length]); wR.setColorAt(i, C); wL.setColorAt(i, C);
    return { x: 0, z: 0, y: 1, h: Math.random() * 6.28, ax: 0, az: 0, ph: Math.random() * 6.28, sp: 0.9 + Math.random() * 0.7, rest: 0, live: false };
  });
  // ---- birds: two loose flocks circling under the glass
  const birdMat = new THREE.MeshStandardMaterial({ color: 0x2b2a28, roughness: 0.9, side: THREE.DoubleSide });
  const bw = new THREE.BufferGeometry(); bw.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.14, 0.62, 0, -0.06], 3)); bw.computeVertexNormals();
  const bl = bw.clone(); { const p = bl.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, -p.getX(i)); }
  const NBIRD = lite ? 8 : 16, bR = new THREE.InstancedMesh(bw, birdMat, NBIRD), bL = new THREE.InstancedMesh(bl, birdMat, NBIRD);
  for (const m of [bR, bL]) { m.frustumCulled = false; group.add(m); }
  const birds = Array.from({ length: NBIRD }, (_, i) => ({ flock: i % 2, a: Math.random() * 6.28, r: 4 + Math.random() * 7, dy: Math.random() * 4, ph: Math.random() * 6.28, sp: 0.9 + Math.random() * 0.3 }));
  const flocks = [{ x: 0, z: 0, R: 34, w: 0.05, y: 30, set: false }, { x: 0, z: 0, R: 48, w: -0.035, y: 38, set: false }];

  function place(m, i, x, y, z, yaw, flap, s) {
    E.set(0, yaw, flap); Q.setFromEuler(E); M.compose(P.set(x, y, z), Q, S.set(s, s, s));
    m.setMatrixAt(i, F.copy(frameAt(x, F)).multiply(M));
  }
  function spawn(f, px, pz, yaw, near) {
    for (let k = 0; k < 8; k++) {
      const a = yaw + (Math.random() - 0.5) * (near ? 6.28 : 2.2), d = near ? 3 + Math.random() * 18 : 16 + Math.random() * 10;
      const x = px + Math.sin(a) * d, z = pz + Math.cos(a) * d;
      if (Math.abs(z) > 47 || blocked(x, z)) continue;
      f.x = f.ax = x; f.z = f.az = z; f.y = (surfaceAt(x, z) || 0) + 0.5 + Math.random(); f.live = true; return;
    }
    f.live = false;
  }
  let t = 0;
  function update(dt, me, on) {
    group.visible = !!on; if (!on) return;
    dt = Math.min(dt, 0.05); t += dt;
    for (let i = 0; i < NB; i++) {
      const f = flies[i];
      if (!f.live || Math.hypot(f.x - me.x, f.z - me.z) > 32) spawn(f, me.x, me.z, me.ry || 0, !f.live && t < 1);
      if (!f.live) { place(wR, i, 0, -50, 0, 0, 0, 0.001); place(wL, i, 0, -50, 0, 0, 0, 0.001); continue; }
      // wander: a slow random turn, pulled back toward its patch of ground; now and then it settles for a moment
      if (f.rest > 0) f.rest -= dt;
      else {
        f.h += (Math.sin(t * 1.3 + f.ph * 3) + Math.sin(t * 2.9 + f.ph)) * dt * 1.6;
        const dx = f.ax - f.x, dz = f.az - f.z; if (dx * dx + dz * dz > 36) { const want = Math.atan2(dx, dz); f.h += Math.atan2(Math.sin(want - f.h), Math.cos(want - f.h)) * dt * 2; }
        const nx = f.x + Math.sin(f.h) * f.sp * dt, nz = f.z + Math.cos(f.h) * f.sp * dt;
        if (blocked(nx, nz) || Math.abs(nz) > 47) f.h += 2.2; else { f.x = nx; f.z = nz; }
        const g = surfaceAt(f.x, f.z); const ground = Number.isFinite(g) ? g : 0, target = ground + 0.7 + Math.sin(t * 0.7 + f.ph) * 0.45 + Math.sin(t * 2.3 + f.ph) * 0.12;
        f.y += (target - f.y) * Math.min(1, dt * 2.5);
        if (Math.random() < dt * 0.04) f.rest = 1.5 + Math.random() * 3;
      }
      const flap = f.rest > 0 ? 0.25 + Math.sin(t * 2 + f.ph) * 0.2 : 0.15 + Math.abs(Math.sin(t * 15 * f.sp + f.ph)) * 1.25;
      place(wR, i, f.x, f.y, f.z, f.h, flap, 1); place(wL, i, f.x, f.y, f.z, f.h, -flap, 1);
    }
    for (const fl of flocks) { if (!fl.set || Math.hypot(fl.x - me.x, fl.z - me.z) > 120) { fl.x = me.x + (Math.random() - 0.5) * 60; fl.z = Math.max(-30, Math.min(30, me.z)); fl.set = true; } fl.x += Math.sin(t * 0.05) * dt * 1.5; }
    for (let i = 0; i < NBIRD; i++) {
      const b = birds[i], fl = flocks[b.flock], a = t * fl.w * b.sp * 6 + b.a;
      const x = fl.x + Math.cos(a) * (fl.R + b.r), z = Math.max(-40, Math.min(40, fl.z * 0.4 + Math.sin(a) * (fl.R * 0.55 + b.r))), y = fl.y + b.dy + Math.sin(t * 0.4 + b.ph) * 1.5;
      const yaw = Math.atan2(-Math.sin(a) * Math.sign(fl.w), Math.cos(a) * Math.sign(fl.w) * 0.55), glide = Math.sin(t * 0.3 + b.ph) > 0.2;
      const flap = glide ? 0.08 : Math.sin(t * 7 + b.ph) * 0.6;
      place(bR, i, x, y, z, yaw, flap, 1.1); place(bL, i, x, y, z, yaw, -flap, 1.1);
    }
    for (const m of [wR, wL, bR, bL]) m.instanceMatrix.needsUpdate = true;
  }
  return { group, update, counts: { butterflies: NB, birds: NBIRD } };
}
