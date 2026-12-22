// Drawing store items on the clay people. Each item is a small, smooth model (lathe, sphere, torus and rounded
// shapes, cloth-like materials) fixed to one of the rig's bones, so it moves with the animation.
// Items are drawn in "item units" around three anchors (head, neck, chest). measure() finds each anchor on the body
// in its rest pose and how big one item unit is there, so the same item fits the man and the woman.
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { parseLook } from './store-catalog.js';

// where things sit, measured on the rig (bone-local, in rig units)
export const FIT = { hatY: 1.62, headR: 1.12, neckY: 0.02, chestZ: 0.74, chestY: 0.26, backZ: -0.78 };
export const TUNE = { headUp: 1.8, neckUnit: 0.9, chestUnit: 0.7, neckDrop: 0.07, cloth: 0.03 }; // anchor fitting (see measure)
const cache = new Map();
const cloth = (color, rough = 0.85, extra = {}) => { const k = color + rough + JSON.stringify(extra); if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra })); return cache.get(k); };
const texCache = new Map();
function markTex(text, bg, fg, round) {
  const k = text + bg + fg + round; if (texCache.has(k)) return texCache.get(k);
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  if (round) { g.fillStyle = bg; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.strokeStyle = fg; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 104, 0, 7); g.stroke(); }
  else { g.fillStyle = bg; g.fillRect(0, 0, 256, 256); }
  g.fillStyle = fg; g.font = `800 ${text.length > 2 ? 70 : 110}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 136);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(k, t); return t;
}
function idTex(name, color) {
  const k = 'id' + name + color; if (texCache.has(k)) return texCache.get(k);
  const c = document.createElement('canvas'); c.width = 256; c.height = 360; const g = c.getContext('2d');
  g.fillStyle = '#F4F1E9'; g.fillRect(0, 0, 256, 360); g.fillStyle = color; g.fillRect(0, 0, 256, 86);
  g.fillStyle = '#0d141c'; g.font = '800 30px Inter, system-ui, sans-serif'; g.fillText('TRIBE ID', 22, 56);
  g.fillStyle = '#c9cfd4'; g.beginPath(); g.arc(128, 168, 52, 0, 7); g.fill();
  g.fillStyle = '#0d141c'; g.font = '700 30px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(String(name).slice(0, 14), 128, 268);
  g.fillStyle = '#8a9399'; g.font = '600 20px Inter, system-ui, sans-serif'; g.fillText('VT-••••-••••', 128, 312);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache.set(k, t); return t;
}
const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

// one item as a group in rig units; `bone` says where it attaches
function build(it, who, FIT) {
  const g = new THREE.Group(), R = FIT.headR, col = it.color || '#888888';
  const add = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  switch (it.shape) {
    case 'cap': {
      add(new THREE.SphereGeometry(R * 0.98, 48, 20, 0, Math.PI * 2, 0, Math.PI * 0.46), cloth(col), 0, -0.12, 0).scale.set(1, 0.72, 1);
      const brim = add(new THREE.CylinderGeometry(R * 0.78, R * 0.82, 0.07, 48, 1, false, -Math.PI / 2, Math.PI), cloth(col, 0.8), 0, -0.1, R * 0.52); brim.scale.set(1, 1, 0.9);
      add(new THREE.SphereGeometry(0.08, 16, 10), cloth(col), 0, R * 0.58, 0);
      if (it.brand) { const p = add(new THREE.CircleGeometry(0.34, 40), new THREE.MeshStandardMaterial({ map: markTex(it.brand.mark, it.brand.primary, '#ffffff', true), roughness: 0.7 }), 0, 0.28, R * 0.9); p.rotation.x = -0.35; }
      g.userData.bone = 'Head'; g.position.y = FIT.hatY - 0.08; break;
    }
    case 'beanie': {
      add(new THREE.SphereGeometry(R * 1.0, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.5), cloth(col, 0.95), 0, -0.2, 0).scale.set(1, 0.78, 1);
      add(new THREE.TorusGeometry(R * 0.98, 0.14, 16, 64).rotateX(Math.PI / 2), cloth(col, 0.95), 0, -0.2, 0);
      add(new THREE.SphereGeometry(0.22, 20, 14), cloth('#F4F1E9', 1), 0, R * 0.62, 0);
      g.userData.bone = 'Head'; g.position.y = FIT.hatY - 0.1; break;
    }
    case 'bucket': {
      add(lathe([[0, 0.62], [R * 0.55, 0.6], [R * 0.85, 0.42], [R * 0.98, 0.0], [R * 1.42, -0.32], [R * 1.4, -0.36], [R * 0.96, -0.06], [0, -0.06]]), cloth(col, 0.95));
      add(new THREE.TorusGeometry(R * 0.97, 0.05, 10, 64).rotateX(Math.PI / 2), cloth('#5a4a32', 0.9), 0, 0.05, 0);
      g.userData.bone = 'Head'; g.position.y = FIT.hatY - 0.15; break;
    }
    case 'top': {
      add(new THREE.CylinderGeometry(R * 0.72, R * 0.68, 1.3, 48), cloth(col, 0.55), 0, 0.62, 0);
      add(new THREE.CylinderGeometry(R * 1.3, R * 1.3, 0.06, 64), cloth(col, 0.55), 0, -0.02, 0);
      add(new THREE.CylinderGeometry(R * 0.73, R * 0.73, 0.22, 48, 1, true), cloth('#7a1f2b', 0.6, { side: THREE.DoubleSide }), 0, 0.14, 0);
      g.userData.bone = 'Head'; g.position.y = FIT.hatY - 0.02; break;
    }
    case 'phones': {
      add(new THREE.TorusGeometry(R * 1.08, 0.09, 14, 64, Math.PI), cloth(col, 0.4, { metalness: 0.5 }), 0, -0.55, 0);
      for (const sx of [-1, 1]) { const cup = add(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 36), cloth(col, 0.5), sx * R * 1.1, -0.6, 0); cup.rotation.z = Math.PI / 2;
        const pad = add(new THREE.TorusGeometry(0.3, 0.1, 12, 36), cloth('#3a3f46', 0.9), sx * R * 1.0, -0.6, 0); pad.rotation.y = Math.PI / 2; }
      g.userData.bone = 'Head'; g.position.y = FIT.hatY - 0.25; break;
    }
    case 'halo': {
      add(new THREE.TorusGeometry(R * 0.8, 0.08, 16, 72).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2.2, roughness: 0.3, metalness: 0.4 }));
      g.userData.bone = 'Head'; g.position.y = FIT.hatY + 0.55; g.userData.spin = true; break;
    }
    case 'lanyard': {
      const strap = add(new THREE.TorusGeometry(0.62, 0.05, 8, 48, Math.PI * 1.25), cloth(col, 0.9), 0, -0.18, 0.05); strap.rotation.set(Math.PI / 2 + 0.55, 0, Math.PI * 0.62);
      const c = add(new THREE.PlaneGeometry(0.42, 0.58), new THREE.MeshStandardMaterial({ map: idTex(who || 'Visitor', col), roughness: 0.6 }), 0, -0.58, FIT.chestZ + 0.03); c.rotation.x = -0.18;
      g.userData.bone = 'Torso_1'; g.position.y = 0.2; break;
    }
    case 'scarf': {
      add(new THREE.TorusGeometry(0.7, 0.2, 18, 48).rotateX(Math.PI / 2), cloth(col, 1), 0, 0, 0);
      const tail = add(new RoundedBoxGeometry(0.34, 0.95, 0.12, 3, 0.05), cloth(col, 1), 0.32, -0.55, 0.66); tail.rotation.z = 0.12;
      g.userData.bone = 'Neck'; g.position.y = FIT.neckY; break;
    }
    case 'pack': {
      add(new RoundedBoxGeometry(1.0, 1.15, 0.5, 4, 0.16), cloth(col, 0.9), 0, 0, FIT.backZ - 0.2);
      add(new RoundedBoxGeometry(0.8, 0.42, 0.18, 3, 0.08), cloth(col, 0.9), 0, -0.3, FIT.backZ - 0.5);
      for (const sx of [-0.32, 0.32]) add(new RoundedBoxGeometry(0.1, 1.2, 0.08, 2, 0.03), cloth('#2a2d31', 0.9), sx, 0.05, FIT.backZ + 0.08);
      g.userData.bone = 'Torso_1'; g.position.y = 0.05; break;
    }
    case 'jet': {
      const metal = cloth(col, 0.35, { metalness: 0.8 });
      add(new RoundedBoxGeometry(0.9, 0.5, 0.3, 3, 0.1), metal, 0, 0.25, FIT.backZ - 0.12);
      for (const sx of [-0.3, 0.3]) {
        add(new THREE.CylinderGeometry(0.2, 0.2, 1.1, 32), metal, sx, -0.1, FIT.backZ - 0.32);
        add(new THREE.CylinderGeometry(0.14, 0.22, 0.25, 32), cloth('#2a2d31', 0.5, { metalness: 0.6 }), sx, -0.78, FIT.backZ - 0.32);
        add(new THREE.ConeGeometry(0.12, 0.35, 24).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#7fd8ff', transparent: true, opacity: 0.55, depthWrite: false }), sx, -1.06, FIT.backZ - 0.32).castShadow = false;
      }
      g.userData.bone = 'Torso_1'; g.position.y = 0.1; break;
    }
    case 'badge': {
      const b = it.brand || { mark: '?', primary: col, accent: '#ffffff' };
      add(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 40).rotateX(Math.PI / 2), cloth('#d8d4c8', 0.35, { metalness: 0.7 }), 0, 0, FIT.chestZ);
      add(new THREE.CircleGeometry(0.27, 40), new THREE.MeshStandardMaterial({ map: markTex(b.mark, b.primary, '#ffffff', true), roughness: 0.5 }), 0, 0, FIT.chestZ + 0.03);
      g.userData.bone = 'Torso_1'; g.position.set(0.32, FIT.chestY + 0.1, 0); g.rotation.x = -0.1; break;
    }
    default: return null;
  }
  g.traverse(o => { if (o.isMesh) o.userData.noOcc = true; });
  return g;
}

// dress an avatar model: outfit colours on the plating, and every other slot as a model on its bone.
// itemOf(id) resolves an item from the catalog; base = { main, trim } when no outfit is worn.
const ANCHOR = { Head: 'Head', Neck: 'neck_01', Torso_1: 'spine_03' };
// find the head and chest on the body in its rest pose (call before any animation runs; cached on the model)
function measure(model) {
  if (model.userData.fit) return model.userData.fit;
  model.updateMatrixWorld(true);
  let body = null; model.traverse(o => { if (o.isSkinnedMesh && o.geometry.attributes.cloth) body = o; });
  if (!body) return null;
  const inv = model.matrixWorld.clone().invert(), toModel = inv.clone().multiply(body.matrixWorld);
  const bones = body.skeleton.bones, iHead = bones.findIndex(b => b.name === 'Head'), iChest = bones.findIndex(b => b.name === 'spine_03');
  const hb = new THREE.Box3(), cb = new THREE.Box3(), v = new THREE.Vector3(), pos = body.geometry.attributes.position, si = body.geometry.attributes.skinIndex, sw = body.geometry.attributes.skinWeight;
  for (let i = 0; i < pos.count; i++) {
    let best = 0, bi = -1; for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j); if (w > best) { best = w; bi = si.getComponent(i, j); } }
    if (bi !== iHead && bi !== iChest) continue;
    v.fromBufferAttribute(pos, i).applyMatrix4(toModel); (bi === iHead ? hb : cb).expandByPoint(v);
  }
  // hair and eyebrows ride on the head bone too: hats sit on the hair, not the scalp
  model.traverse(o => { if (o.isSkinnedMesh && o !== body) { const p2 = o.geometry.attributes.position, m2 = inv.clone().multiply(o.matrixWorld); for (let i = 0; i < p2.count; i++) hb.expandByPoint(v.fromBufferAttribute(p2, i).applyMatrix4(m2)); } });
  const hc = hb.getCenter(new THREE.Vector3()), cc = cb.getCenter(new THREE.Vector3());
  const headR = (hb.max.x - hb.min.x) / 2, Uh = headR / FIT.headR, Ut = (cb.max.x - cb.min.x) / 2 / TUNE.chestUnit, Un = headR / TUNE.neckUnit;
  const halfD = (cb.max.z - cb.min.z) / 2 + TUNE.cloth; // the shirt stands off the skin
  const fit = {
    F: { ...FIT, chestZ: halfD / Ut + 0.04, backZ: -halfD / Ut - 0.04, chestY: 0.1 },
    at: {
      Head: { o: new THREE.Vector3(hc.x, hb.max.y - TUNE.headUp * Uh, hc.z), u: Uh },
      Neck: { o: new THREE.Vector3(cc.x, cb.max.y - TUNE.neckDrop, cc.z), u: Un },
      Torso_1: { o: cc.clone(), u: Ut },
    },
    rest: {},
  };
  // model space -> each anchor bone's local space, at rest
  model.traverse(o => { if (o.isBone && Object.values(ANCHOR).includes(o.name) && !fit.rest[o.name]) fit.rest[o.name] = o.matrixWorld.clone().invert().multiply(model.matrixWorld); });
  return model.userData.fit = fit;
}
const M4 = new THREE.Matrix4(), S4 = new THREE.Matrix4();

export function dress(model, code, itemOf, base, who) {
  const look = parseLook(code), old = model.userData.worn || [];
  for (const g of old) g.parent?.remove(g);
  const bones = {}; model.traverse(o => { if (o.isBone) bones[o.name] = o; });
  const outfit = look.outfit && itemOf(look.outfit);
  const U = model.userData.clay; if (U) { U.shirt.set(outfit ? outfit.main : base.main); U.pants.set(outfit?.trim || base.trim); }
  const fit = measure(model); if (!fit) { model.userData.worn = []; return; }
  const worn = [];
  for (const slot of ['hat', 'acc', 'badge']) {
    const it = look[slot] && itemOf(look[slot]); if (!it) continue;
    const g = build(it, who, fit.F); if (!g) continue;
    const name = ANCHOR[g.userData.bone], bone = bones[name], a = fit.at[g.userData.bone]; if (!bone || !a) continue;
    const outer = new THREE.Group(); outer.add(g);
    M4.copy(fit.rest[name]).multiply(S4.makeTranslation(a.o.x, a.o.y, a.o.z)).multiply(S4.makeScale(a.u, a.u, a.u));
    M4.decompose(outer.position, outer.quaternion, outer.scale); outer.userData.spin = g.userData.spin; outer.userData.inner = g;
    bone.add(outer); worn.push(outer);
  }
  model.userData.worn = worn;
}
export function tick(model, t) { for (const g of model.userData.worn || []) if (g.userData.spin) g.userData.inner.rotation.y = t * 0.8; }
