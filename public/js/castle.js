// Castle kit: stone towers with slate cone roofs, crenellated walls, a great hall, an arched gate, lit gothic windows
// and house banners. Every piece is textured in world units so stone courses line up across pieces.
import * as THREE from 'three/webgpu';
import { positionLocal, time, sin, vec3, uv } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawIcon } from './icons.js';

// UVs from world-space position, picked by each face's dominant normal (s = metres per texture tile)
export function boxUV(geo, s = 4) {
  geo = geo.index ? geo.toNonIndexed() : geo; geo.computeVertexNormals();
  const p = geo.attributes.position, n = geo.attributes.normal, a = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v; if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    a[i * 2] = u / s; a[i * 2 + 1] = v / s;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return geo;
}
export function cylUV(geo, r, s = 4) {
  const k = (2 * Math.PI * r) / Math.max(1, Math.round((2 * Math.PI * r) / s)); // whole tiles around: no seam
  const p = geo.attributes.position, n = geo.attributes.normal, a = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(n.getY(i)) > 0.9) { a[i * 2] = x / s; a[i * 2 + 1] = z / s; continue; }
    let ang = Math.atan2(x, z); const u0 = geo.attributes.uv.getX(i); if (u0 >= 0.999 && ang < 0) ang += Math.PI * 2; if (u0 <= 0.001 && ang > 0) ang -= Math.PI * 2;
    a[i * 2] = ang * r / k; a[i * 2 + 1] = y / s;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return geo;
}

function ashlar(seed, base, var_ = 14) {
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d');
  const hc = document.createElement('canvas'); hc.width = hc.height = N; const hg = hc.getContext('2d');
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = `rgb(${base.map(v => v * 0.62 | 0)})`; g.fillRect(0, 0, N, N); hg.fillStyle = '#000'; hg.fillRect(0, 0, N, N);
  const CH = 64; // a course is 0.5 m at 4 m per tile
  for (let y = 0; y < N; y += CH) {
    let x = -(rnd() * 120 | 0);
    while (x < N) {
      const w = 90 + (rnd() * 90 | 0), k = 1 + (rnd() - 0.5) * var_ / 50;
      const col = base.map(v => Math.min(255, v * k + (rnd() - 0.5) * 8) | 0);
      for (const ox of [0, N]) for (const oy of [0]) { // wrap horizontally
        g.fillStyle = `rgb(${col})`; g.fillRect(x + 3 - ox, y + 3 + oy, w - 6, CH - 6);
        g.fillStyle = 'rgba(255,240,210,.10)'; g.fillRect(x + 3 - ox, y + 3, w - 6, 5);
        g.fillStyle = 'rgba(40,25,10,.10)'; g.fillRect(x + 3 - ox, y + CH - 9, w - 6, 6);
        const gr = hg.createLinearGradient(0, y, 0, y + CH); gr.addColorStop(0, '#999'); gr.addColorStop(0.12, '#fff'); gr.addColorStop(0.88, '#fff'); gr.addColorStop(1, '#999');
        hg.fillStyle = gr; hg.fillRect(x + 3 - ox, y + 3, w - 6, CH - 6);
      }
      for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,245,225' : '60,40,20'},${0.05 + rnd() * 0.07})`; g.fillRect(x + rnd() * w, y + rnd() * CH, 2 + rnd() * 5, 2 + rnd() * 4); }
      x += w;
    }
  }
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
  const hd = hg.getImageData(0, 0, N, N).data, nc = document.createElement('canvas'); nc.width = nc.height = N; const ng = nc.getContext('2d'), nd = ng.createImageData(N, N);
  const H = (x, y) => hd[(((y + N) % N) * N + ((x + N) % N)) * 4] / 255;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (H(x - 1, y) - H(x + 1, y)) * 2.5, dy = (H(x, y - 1) - H(x, y + 1)) * 2.5, l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
    nd.data[i] = (dx / l * 0.5 + 0.5) * 255; nd.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; nd.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; nd.data[i + 3] = 255;
  }
  ng.putImageData(nd, 0, 0); const normalMap = new THREE.CanvasTexture(nc);
  for (const t of [map, normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  return new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.88, metalness: 0 });
}

export function createCastleKit({ pbr, canvasTex, PAL }) {
  const stone = ashlar(11, [178, 150, 110]);
  const stoneDark = ashlar(23, [140, 120, 92]);
  const blocks = ashlar(37, [186, 170, 150]);
  const slate = pbr('roof_slates_02', 1, { color: 0x5d6675 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x5b5048, roughness: 0.8 });
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xd9a952, metalness: 1, roughness: 0.25, clearcoat: 0.3 });
  // gothic window: warm light inside a pointed arch, dark leading
  const winTex = canvasTex(64, 128, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const arch = () => { g.beginPath(); g.moveTo(6, H - 4); g.lineTo(6, 44); g.quadraticCurveTo(6, 10, W / 2, 4); g.quadraticCurveTo(W - 6, 10, W - 6, 44); g.lineTo(W - 6, H - 4); g.closePath(); };
    arch(); const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#ffe3a1'); gr.addColorStop(1, '#ff9d3c'); g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(40,24,10,.85)'; g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2, 6); g.lineTo(W / 2, H - 4); for (let y = 40; y < H; y += 22) { g.moveTo(6, y); g.lineTo(W - 6, y); } g.stroke();
    arch(); g.lineWidth = 5; g.strokeStyle = '#3a3028'; g.stroke();
  });
  const winMat = new THREE.MeshBasicMaterial({ map: winTex, transparent: true, alphaTest: 0.3, toneMapped: false, side: THREE.DoubleSide });
  const winDim = new THREE.MeshBasicMaterial({ map: winTex, transparent: true, alphaTest: 0.3, toneMapped: false, color: 0x6a5a4a, side: THREE.DoubleSide });
  const mk = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; };

  function merlons(len, h, thick, step = 1.3) { // battlements along x, centred, top at h
    const g = []; const n = Math.max(2, Math.round(len / step));
    for (let i = 0; i < n; i++) { if (i % 2) continue; const b = new THREE.BoxGeometry(len / n, 0.75, thick + 0.08); b.translate(-len / 2 + (i + 0.5) * len / n, h + 0.37, 0); g.push(b); }
    return g;
  }
  function wall(len, h, thick = 0.9, { crenel = true, mat = stone, windows = 0 } = {}) {
    const grp = new THREE.Group();
    const parts = [new THREE.BoxGeometry(len, h, thick).translate(0, h / 2, 0)];
    if (crenel) { parts.push(new THREE.BoxGeometry(len + 0.1, 0.25, thick + 0.25).translate(0, h, 0)); parts.push(...merlons(len, h + 0.12, thick)); }
    grp.add(mk(boxUV(mergeGeometries(parts.map(p => p.toNonIndexed()))), mat));
    for (let i = 0; i < windows; i++) { const w = mk(new THREE.PlaneGeometry(0.8, 1.6), winMat, false); w.position.set(-len / 2 + (i + 0.5) * len / windows, h * 0.55, thick / 2 + 0.02); grp.add(w); }
    return grp;
  }
  function tower(r, h, { roofH = r * 3.6, roof = slate, mat = stone, windows = true, flag = null, battle = false, seed = 1 } = {}) {
    const g = new THREE.Group();
    const body = new THREE.CylinderGeometry(r, r * 1.06, h, 28, 1, false); body.translate(0, h / 2, 0); body.computeVertexNormals();
    g.add(mk(cylUV(body, r), mat));
    const corbel = new THREE.CylinderGeometry(r + 0.35, r, 0.7, 28); corbel.translate(0, h + 0.1, 0); g.add(mk(cylUV(corbel, r + 0.3), mat));
    if (battle) {
      const parts = []; const n = Math.max(8, Math.round(2 * Math.PI * (r + 0.3) / 1.1));
      for (let i = 0; i < n; i += 2) { const a = (i / n) * Math.PI * 2, b = new THREE.BoxGeometry(0.6, 0.8, 0.5); b.rotateY(a); b.translate(Math.sin(a) * (r + 0.2), h + 0.85, Math.cos(a) * (r + 0.2)); parts.push(b.toNonIndexed()); }
      g.add(mk(boxUV(mergeGeometries(parts)), mat));
    }
    if (roofH > 0) {
      const cone = new THREE.ConeGeometry(r + 0.45, roofH, 12, 4); cone.translate(0, h + 0.45 + roofH / 2, 0); cone.computeVertexNormals();
      g.add(mk(cylUV(cone, r + 0.3, 2), roof));
      const tip = new THREE.Group(); tip.position.y = h + 0.45 + roofH;
      const spike = mk(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6), gold); spike.position.y = 0.7; tip.add(mk(new THREE.SphereGeometry(0.18, 12, 8), gold), spike);
      if (flag) { const f = pennant(flag); f.position.set(0, 1.1, 0); tip.add(f); }
      g.add(tip);
    }
    if (windows) {
      let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let y = 2.4; y < h - 1.5; y += 3.2) for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + k * Math.PI / 2 + (rnd() - 0.5) * 0.5, w = mk(new THREE.PlaneGeometry(0.7, 1.5), rnd() < 0.7 ? winMat : winDim, false);
        w.position.set(Math.sin(a) * (r + 0.03), y, Math.cos(a) * (r + 0.03)); w.rotation.y = a; g.add(w);
      }
    }
    return g;
  }
  function pennant(color) {
    const geo = new THREE.PlaneGeometry(1.4, 0.5, 8, 1); geo.translate(0.7, 0, 0);
    const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) * (1 - x / 1.6)); }
    const m = new THREE.MeshStandardNodeMaterial({ color, side: THREE.DoubleSide, roughness: 0.8 });
    m.positionNode = positionLocal.add(vec3(0, 0, sin(time.mul(4).add(positionLocal.x.mul(3))).mul(positionLocal.x.mul(0.18))));
    return mk(geo, m, false);
  }
  function banner(room, w = 1.3, h = 3.2) {
    const c1 = room.colors?.primary || PAL.signs, c2 = room.colors?.accent || PAL.screens;
    const t = canvasTex(256, 640, (g, W, H) => {
      g.clearRect(0, 0, W, H);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, H - 70); g.lineTo(W / 2, H); g.lineTo(0, H - 70); g.closePath();
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, shade(c1, -0.15)); gr.addColorStop(1, shade(c1, -0.45)); g.fillStyle = gr; g.fill();
      g.lineWidth = 10; g.strokeStyle = '#d9a952'; g.stroke();
      g.fillStyle = shade(c2, -0.2); g.fillRect(18, 40, W - 36, 10); g.fillRect(18, H - 150, W - 36, 10);
      drawIcon(g, room.icon || 'spark', 48, 150, 160, '#F4F1E9', 2.2);
      g.fillStyle = '#F4F1E9'; g.font = '700 30px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText((room.name || '').slice(0, 13).toUpperCase(), W / 2, 400);
    });
    const geo = new THREE.PlaneGeometry(w, h, 6, 10); geo.translate(0, -h / 2, 0);
    const m = new THREE.MeshStandardNodeMaterial({ map: t, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 });
    m.positionNode = positionLocal.add(vec3(0, 0, sin(time.mul(1.6).add(positionLocal.y.mul(1.4))).mul(positionLocal.y.mul(-0.05))));
    const g = new THREE.Group(); const rod = mk(new THREE.CylinderGeometry(0.04, 0.04, w + 0.3, 8).rotateZ(Math.PI / 2), gold, false); g.add(rod, mk(geo, m, false)); return g;
  }
  function gable(w, l, rh) { // roof prism, ridge along x
    const s = new THREE.Shape(); s.moveTo(-w / 2 - 0.5, 0); s.lineTo(0, rh); s.lineTo(w / 2 + 0.5, 0); s.lineTo(-w / 2 - 0.5, 0);
    const geo = new THREE.ExtrudeGeometry(s, { depth: l + 0.8, bevelEnabled: false }); geo.translate(0, 0, -(l + 0.8) / 2); geo.rotateY(Math.PI / 2);
    const g2 = geo.toNonIndexed(); g2.computeVertexNormals();
    const p = g2.attributes.position, a = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { a[i * 2] = p.getX(i) / 2; a[i * 2 + 1] = (p.getY(i) + Math.abs(p.getZ(i))) / 2; }
    g2.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return g2;
  }
  function hall(w, l, h, rh) { // long axis x: length l, width w
    const g = new THREE.Group();
    g.add(mk(boxUV(new THREE.BoxGeometry(l, h, w).translate(0, h / 2, 0)), stone));
    const roof = mk(gable(w, l, rh), slate); roof.position.y = h; g.add(roof);
    for (const sz of [-1, 1]) for (let i = 0; i < 6; i++) {
      const x = -l / 2 + (i + 0.5) * l / 6, win = mk(new THREE.PlaneGeometry(1.2, 4.4), winMat, false); win.position.set(x, h * 0.55, sz * (w / 2 + 0.03)); if (sz < 0) win.rotation.y = Math.PI; g.add(win);
      if (i < 5) { const b = mk(boxUV(new THREE.BoxGeometry(0.7, h * 0.85, 1.1).translate(0, h * 0.425, 0)), stone); b.position.set(x + l / 12, 0, sz * (w / 2 + 0.5)); g.add(b); }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const pn = tower(0.55, h + 1.2, { roofH: 3.2, windows: false }); pn.position.set(sx * l / 2, 0, sz * w / 2); g.add(pn); }
    for (let i = 0; i < 8; i++) for (const sz of [-1, 1]) { const x = -l / 2 + (i + 0.5) * l / 8, d = mk(new THREE.PlaneGeometry(0.6, 1.1), winMat, false); d.position.set(x, h * 0.2, sz * (w / 2 + 0.03)); if (sz < 0) d.rotation.y = Math.PI; g.add(d); }
    for (const sx of [-1, 1]) { const gw = mk(new THREE.PlaneGeometry(2, 5.5), winMat, false); gw.position.set(sx * (l / 2 + 0.03), h * 0.6, 0); gw.rotation.y = sx * Math.PI / 2; g.add(gw); }
    return g;
  }
  function gate(width, height, depth, thick) { // stone wall with a round-topped passage, facing +z
    const W = width + thick * 2, H = height + thick * 1.6;
    const s = new THREE.Shape(); s.moveTo(-W / 2, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, H); s.lineTo(-W / 2, H); s.lineTo(-W / 2, 0);
    const hole = new THREE.Path(); const r = width / 2; hole.moveTo(-r, 0); hole.lineTo(r, 0); hole.lineTo(r, height - r); hole.absarc(0, height - r, r, 0, Math.PI, false); hole.lineTo(-r, 0); s.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 24 }); geo.translate(0, 0, -depth / 2);
    const g = new THREE.Group(); g.add(mk(boxUV(geo), stone));
    g.add(mk(boxUV(mergeGeometries(merlons(W, H, depth).map(m => m.toNonIndexed()))), stone));
    const ring = new THREE.TorusGeometry(r + 0.15, 0.16, 10, 40, Math.PI); const ar = mk(ring, gold, false); ar.position.set(0, height - r, depth / 2 + 0.05); g.add(ar);
    return g;
  }
  function viaduct(spans, span = 5, h = 9, w = 3) { // along +z, starts at z = 0, top at y = 0
    const g = new THREE.Group();
    for (let i = 0; i < spans; i++) { const a = gate(span - 1.4, h - 2.4, w, 0.7); a.position.set(0, -h + 1, i * span + span / 2); a.rotation.y = Math.PI / 2; a.children[1].removeFromParent(); g.add(a); }
    const deck = mk(boxUV(new THREE.BoxGeometry(w + 0.4, 0.5, spans * span).translate(0, -0.25, spans * span / 2)), stone); g.add(deck);
    for (const sx of [-1, 1]) { const p = mk(boxUV(new THREE.BoxGeometry(0.35, 0.9, spans * span).translate(sx * (w / 2), 0.45, spans * span / 2)), stone); g.add(p); }
    return g;
  }
  return { stone, stoneDark, blocks, slate, trim, gold, winMat, wall, tower, banner, hall, gate, pennant, mk, viaduct };
}
export function shade(hex, k) { const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l * (1 + k)))); return '#' + c.getHexString(); }
