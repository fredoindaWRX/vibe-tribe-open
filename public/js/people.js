// Clay-style people. The base bodies (Quaternius Universal Base Characters, CC0) come without clothes, so clothes are
// painted on from the skin weights: whatever moves with the spine and arms is the shirt, the pelvis and legs are the
// trousers, the feet are shoes. Each region gets a flat, matte, slightly uneven colour, like modelling clay, and the
// store's outfits simply recolour the shirt and trousers.
import * as THREE from 'three/webgpu';
import { attribute, texture, materialReference, uv, smoothstep, mix, min, positionLocal, normalLocal, mx_noise_float } from 'three/tsl';

export const PUFF = { shirt: 0.03, pants: 0.022, shoes: 0.028 }; // how far cloth stands off the body (model units)

const SHIRT = new Set(['spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r']);
const PANTS = new Set(['pelvis', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r']);
const SHOES = new Set(['foot_l', 'foot_r', 'ball_l', 'ball_r', 'ball_leaf_l', 'ball_leaf_r']);

// per-vertex (shirt, trousers, shoes) weights from the skinning, stored once on the shared geometry
export function clothRegions(mesh) {
  const g = mesh.geometry; if (g.attributes.cloth || !mesh.skeleton) return;
  const cat = mesh.skeleton.bones.map(b => SHIRT.has(b.name) ? 0 : PANTS.has(b.name) ? 1 : SHOES.has(b.name) ? 2 : -1);
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, out = new Float32Array(si.count * 3);
  for (let i = 0; i < si.count; i++) for (let j = 0; j < 4; j++) { const c = cat[si.getComponent(i, j)]; if (c >= 0) out[i * 3 + c] += sw.getComponent(i, j); }
  g.setAttribute('cloth', new THREE.BufferAttribute(out, 3));
}

// WebGPU draws shadows with an override material that borrows our colour node; it has no clay fields of its own, so
// every material gets quiet defaults (read-only fallbacks on the prototype, shadowed by each person's own values)
for (const [k, v] of Object.entries({ clayShirt: new THREE.Color(), clayPants: new THREE.Color(), clayShoes: new THREE.Color(), clayBelt: new THREE.Color(), clayTone: new THREE.Vector3(1, 1, 1) }))
  if (!(k in THREE.Material.prototype)) Object.defineProperty(THREE.Material.prototype, k, { value: v, writable: true, configurable: true, enumerable: false });

const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const TONES = [[1, 1, 1], [1.1, 1.04, 0.98], [0.86, 0.76, 0.68], [0.66, 0.54, 0.45], [0.5, 0.4, 0.33], [1.04, 0.95, 0.88]];
const HAIR = ['#3a2516', '#5a3820', '#8a5a2e', '#c9a46a', '#1d1a18', '#93452a', '#6b6460'];
// trousers never in skin-like tans or browns, so legs always read as clothed
const PANTS_C = ['#2f4a7a', '#1f2a44', '#3a3d42', '#1c1c1f', '#3f5233', '#5a2430', '#3b5f8a'];

// give a freshly cloned person its own clay materials; returns the base { main, trim } colours for dress()
export function clayPerson(model, col, kind) {
  const h = hash(col + kind), tone = TONES[h % TONES.length], hair = HAIR[(h >>> 4) % HAIR.length];
  const base = { main: col, trim: PANTS_C[(h >>> 8) % PANTS_C.length] };
  let U = null;
  model.traverse(o => {
    if (!o.isMesh) return;
    const src = o.material, mt = o.material = src.clone();
    mt.metalness = 0; mt.metalnessMap = null; mt.envMapIntensity = 0.45;
    const thumb = mx_noise_float(positionLocal.mul(38)).mul(0.05).add(1); // faint hand-pressed unevenness
    if (o.geometry.attributes.cloth && src.map) {
      // colours live on the material (materialReference), so people sharing one compiled shader still differ
      Object.assign(mt, { clayShirt: new THREE.Color(base.main), clayPants: new THREE.Color(base.trim), clayShoes: new THREE.Color('#2a1d16'), clayBelt: new THREE.Color('#33261c'), clayTone: new THREE.Vector3(...tone) });
      U = { shirt: mt.clayShirt, pants: mt.clayPants };
      const C = k => materialReference(k, 'color'), r = attribute('cloth', 'vec3');
      const skin = texture(src.map, uv()).rgb.mul(materialReference('clayTone', 'vec3'));
      let c = mix(skin, C('clayShirt'), smoothstep(0.42, 0.58, r.x));
      c = mix(c, C('clayPants'), smoothstep(0.42, 0.58, r.y));
      c = mix(c, C('clayShoes'), smoothstep(0.42, 0.58, r.z));
      c = mix(c, C('clayBelt'), smoothstep(0.3, 0.42, min(r.x, r.y))); // a belt where the shirt meets the trousers
      // cloth stands a little off the skin, so a shirt reads as a shirt and not paint
      mt.positionNode = positionLocal.add(normalLocal.mul(smoothstep(0.3, 0.7, r.x).mul(PUFF.shirt).add(smoothstep(0.3, 0.7, r.y).mul(PUFF.pants)).add(smoothstep(0.3, 0.7, r.z).mul(PUFF.shoes))));
      mt.colorNode = c.mul(thumb);
      mt.roughnessMap = null; mt.roughness = 0.88; mt.normalMap = null; // clay is smooth: no sculpted muscle detail
    } else if (/hair|eyebrow/i.test(src.name + o.name)) {
      mt.color.set(hair); mt.roughness = 0.9; mt.roughnessMap = null;
    }
  });
  model.userData.clay = U;
  return base;
}
