// The world map: a fixed 2:1 isometric diorama of square rooms around Tribe Center.
import * as THREE from 'three/webgpu';
import { pass, positionLocal, time, sin, vec3, vec4, mrt, output, normalView, packNormalToRGB as directionToColor, unpackRGBToNormal as colorToDirection, sample, uv, float, smoothstep, mix, luminance } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawIcon, svg } from './icons.js';
import { boxUV, cylUV } from './castle.js';
import { createStationKit, merge } from './station.js';
import { interior } from './interiors.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RING_R, RING_C, bendPoint, bendDir, bendGeometry, frameAt, createBender } from './ring.js';
import { homesCatalog } from './homes-catalog.js';
import { createFoodCourt } from './foodcourt.js';
import { createRecPark } from './recpark.js';
import { SECTORS, ZONES, sectorOf, zoneAt, instances, ringInstances, heightOf, yardGeometry, plotGeometry } from './eco.js';
import { DISTRICTS } from './districts.js';
import { createFauna } from './fauna.js';
import { placeFloorProps } from './room-layout.js';
import { NORTH_HANGAR, transitSurface, transitInside, createTransitKit } from './transit.js';
import { createHubInterior, hubSurface } from './hub-interior.js';
import { createSpokeTransit } from './spoke-transit.js';
import { createRoads } from './paths.js';
import { HABITAT_SECTORS, HABITAT_RAMPS, habitatRouteSurface, routeClearance, createHabitatRoutes } from './habitat-routes.js';
import { createHomeSurfaces, createRoofSurfaces } from './home-surfaces.js';
import { createHomeInteriors } from './home-interiors.js';
import { createRoofGardens } from './roof-gardens.js';
import { MONORAIL_STATIONS, monorailSurface, monorailClearance, createMonorail } from './monorail.js';
import { waterwayClearance, waterwaySurface, createWaterways } from './waterways.js';
import { FUTURE_PLOTS, futurePlotClearance, futurePlotSurface, createFuturePlots } from './future-plots.js';
const cylStone = (g, r) => { g.computeVertexNormals(); return cylUV(g, r); };
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 2147483647; return h || 1; };

export const CELL = 16;
export const PAL = { canvas: '#10151D', outline: '#F4F1E9', signs: '#F2C06B', screens: '#72C6BD', shadows: '#566675' };
// 2:1 projection: a 30° camera elevation at 45° makes floor edges run 2 px across for every 1 px up.
const ELEV = Math.PI / 6, AZ = Math.PI / 4;
const DIR = new THREE.Vector3(Math.cos(ELEV) * Math.sin(AZ), Math.sin(ELEV), Math.cos(ELEV) * Math.cos(AZ));
const RIGHT = new THREE.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2);
const UPG = new THREE.Vector3(-Math.SQRT1_2, 0, -Math.SQRT1_2); // "up the screen" along the ground
const SUN = new THREE.Vector3(-0.8, 0.55, 0.35).normalize();

const TIERS = {
  low:    { pr: 1,    shadow: 0,    post: false },
  medium: { pr: 1.25, shadow: 1024, post: false },
  high:   { pr: 2,    shadow: 2048, post: true, ao: true },
  ultra:  { pr: 3,    shadow: 4096, post: true, ao: true },
};
const ORDER = ['low', 'medium', 'high', 'ultra'];
// never past 4K: the drawing buffer stops at 3840 x 2160 whatever the screen's pixel density
const pixelRatio = Q => Math.max(0.5, Math.min(devicePixelRatio, Q.pr, 3840 / Math.max(1, innerWidth), 2160 / Math.max(1, innerHeight)));
let HW_TIER = null; // set from the loading screen's hardware check (syscheck.js)
export function setHardwareTier(t) { HW_TIER = t; }
function autoTier() {
  if (HW_TIER) return HW_TIER;
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || matchMedia('(pointer:coarse)').matches;
  if (mobile) return 'low';
  if (!navigator.gpu) return 'medium';
  const c = navigator.hardwareConcurrency || 4;
  return c >= 12 ? 'ultra' : c >= 8 ? 'high' : 'medium';
}

// station fit-out: every prop type maps to its own CC0 model (Poly Haven)
const MODEL = {
  desk: 'dining_table', office_chair: 'gallinera_chair', laptop: 'vintage_spacecraft_instrument', desk_lamp: 'industrial_pipe_lamp',
  sofa: 'Sofa_01', sofa_large: 'vintage_day_bed', lounge_chair: 'ArmChair_01', coffee_table: 'gallinera_table',
  ottoman: 'metal_stool_02', side_table: 'side_table_tall_01', bar_stool: 'metal_stool_01', round_table: 'round_wooden_table_02',
  plant: 'calathea_orbifolia_01', plant_large: 'pachira_aquatica_01', coffee_cart: 'industrial_storage_cart', bench: 'modular_street_seating',
  barrel: 'industrial_pastic_container', crate: 'old_military_crate', lantern: 'portable_searchlight', street_lamp: 'street_lamp_01',
};
const PLANT_VARIANT = {
  grass_medium_01: 'grass_medium_01_small_b_LOD0', flower_gazania: 'flower_gazania_a_LOD0',
  nettle_plant: 'nettle_plant_small_b_LOD0', periwinkle_plant: 'periwinkle_plant_06_LOD0',
  dandelion_01: 'dandelion_01_e_LOD0', celandine_01: 'celandine_01_e_LOD0', shrub_02: 'shrub_02_d',
};
const PROP_K = 1; // imported furniture uses metres, matching walk mode and the pod floor plan
// real-world size limits per item, [widest footprint side, height] in metres: a desk is a desk and a screen a
// wall display, whatever scale the room's layout asked for, so nothing dwarfs a 5 m room
const PROP_MAX = {
  desk: [1.6, 0.78], office_chair: [0.66, 1.05], laptop: [0.42, 0.3], desk_lamp: [0.32, 0.55], sofa: [2.0, 0.9], sofa_large: [2.2, 1.1],
  lounge_chair: [0.9, 1.05], coffee_table: [1.1, 0.48], ottoman: [0.55, 0.46], side_table: [0.5, 0.66], bar_stool: [0.42, 0.8], round_table: [1.0, 0.76],
  plant: [0.9, 1.3], plant_large: [1.3, 2.3], coffee_cart: [1.2, 1.1], bench: [1.9, 0.9], barrel: [0.6, 0.9], crate: [1.0, 0.65], lantern: [0.35, 0.45],
  street_lamp: [0.6, 2.7], screen: [1.8, 2.6], neon_sign: [1.6, 2.7], logo_stand: [1.2, 2.3], on_air_sign: [1.4, 2.7], play_sign: [1.3, 2.5], camera: [0.8, 1.8],
};
const SEAT = { office_chair: 0.45, sofa: 0.39, sofa_large: 0.525, lounge_chair: 0.45, bench: 0.45, bar_stool: 0.60, ottoman: 0.45 };
const SURFACES = new Set(['desk', 'round_table', 'side_table', 'coffee_table', 'crate', 'barrel']);
const ON_TOP = new Set(['laptop', 'desk_lamp', 'lantern']);
const FLOORS = {
  oak: ['laminate_floor', 3, {}], walnut: ['herringbone_parquet', 3, { color: 0x8a6a50 }], marble: ['long_white_tiles', 3, { color: 0xaeb3b8 }],
  terrazzo: ['large_grey_tiles', 3, {}], concrete: ['hangar_concrete_floor', 2, {}], pavers: ['anti_skid_tiles', 3, {}],
  planks: ['laminate_floor', 3, { color: 0xbba58a }], cobble: ['dashed_anti_skid_tiles', 3, {}], grass: ['leafy_grass', 3, {}],
};

export async function createWorld(canvas, ui) {
  let tierName = localStorage.getItem('vt.tier') || 'auto';
  let tier = tierName === 'auto' ? autoTier() : tierName, Q = TIERS[tier] || TIERS.medium;
  let autoReadyAt = performance.now() + 15000;

  const R = new THREE.WebGPURenderer({ canvas, antialias: true });
  R.setPixelRatio(pixelRatio(Q));
  R.setSize(innerWidth, innerHeight, false);
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.88;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
  await R.init();
  const backend = R.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';

  const S = new THREE.Scene(); S.matrixWorldAutoUpdate = false;
  // Keep the fog node stable; only the inhabited ring's air has visible depth.
  S.fog = new THREE.FogExp2(0xc4d3d6, 0);
  let nativeWalk = false, transitRide = null, hubInterior = null, liftCabin = null, spokeTransit = null;
  const bender = createBender(S), tmpM = new THREE.Matrix4();
  // ---------- static batching: every model prop used to be its own draw call (plus one more for the shadow map), about
  // 4,800 a frame. Once an area has settled, model meshes that share a material are merged into one mesh. Anything that
  // moves, toggles or is referenced elsewhere (userData links, picking, the kickable ball) is left as it is.
  const BATCH_SAFE = new Set(['name', 'fromModel', 'top', 'noOcc', 'ownGeo', 'bendMode', 'lastM', 'stillSince', 'bakedAt', 'bendSrc']);
  const batchQueue = [];
  const NO_BATCH = /[?&]nobatch/.test(location.search); // ?nobatch turns it off, to compare
  const queueBatch = (root, delay = 1500) => { if (root && !NO_BATCH) batchQueue.push({ root, at: performance.now() + delay }); };
  const toFloat = (src, m) => {
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv']) { const a = src.attributes[k]; if (!a) continue; const n = a.itemSize, out = new Float32Array(a.count * n);
      for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) out[i * n + j] = a.getComponent(i, j);
      g.setAttribute(k, new THREE.BufferAttribute(out, n)); }
    if (src.index) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(src.index.array), 1));
    g.applyMatrix4(m); return g;
  };
  function batchStatic(root) { // root: an area whose meshes stay put (rooms, Tribe Center, food court, park, lots, eco)
    if (!root.parent) return 0;
    root.updateMatrixWorld(true);
    const keep = new Set(), picked = new Set(pickables), linked = v => { if (v?.isObject3D) keep.add(v); else if (Array.isArray(v)) v.forEach(linked); else if (v && typeof v === 'object' && v.mesh?.isObject3D) keep.add(v.mesh); };
    root.traverse(o => { for (const k in o.userData) if (k !== 'pick') linked(o.userData[k]); });
    const inv = root.matrixWorld.clone().invert(), groups = new Map(), m = new THREE.Matrix4();
    root.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.batched || Array.isArray(o.material) || o.morphTargetInfluences) return;
      const mt = o.material; if (mt.transparent || mt.vertexColors || mt.positionNode || mt.aoMap || mt.lightMap || mt.isShaderMaterial || mt.isLineBasicMaterial) return;
      let pick = null; // props carry their room's pick tag so a click anywhere on them selects the room; the merged mesh keeps it
      for (let p = o; p && p !== root; p = p.parent) { if (!p.visible || keep.has(p) || p.userData.dynamic) return; for (const k in p.userData) if (k === 'pick') pick = pick || p.userData.pick; else if (!BATCH_SAFE.has(k)) return; }
      if (o.matrixWorld.determinant() <= 0) return;
      const g = o.userData.bendSrc || o.geometry; if (!g.attributes.position || !g.attributes.normal) return;
      const key = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder, !!g.index, !!g.attributes.uv, pick ? JSON.stringify(pick) + picked.has(o) : ''].join('|');
      o.userData._pick = pick; (groups.get(key) || groups.set(key, []).get(key)).push(o);
    });
    const made = [];
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const geo = mergeGeometries(list.map(o => toFloat(o.userData.bendSrc || o.geometry, m.multiplyMatrices(inv, o.matrixWorld))));
      if (!geo) continue;
      const a = list[0], mm = new THREE.Mesh(geo, a.material); mm.castShadow = a.castShadow; mm.receiveShadow = a.receiveShadow; mm.renderOrder = a.renderOrder;
      mm.userData.batched = true; if (list.every(o => o.userData.noOcc)) mm.userData.noOcc = true;
      made.push([mm, list]);
    }
    if (!made.length) return;
    const tmp = new THREE.Group(); for (const [mm] of made) tmp.add(mm);
    warm(tmp).then(() => {
      for (const [mm, list] of made) {
        if (!root.parent || list.some(o => !o.parent)) { mm.geometry.dispose(); continue; } // the area was rebuilt meanwhile
        root.add(mm);
        if (list[0].userData._pick) { mm.userData.pick = list[0].userData._pick; if (list.some(o => pickables.includes(o))) pickables.push(mm); }
        for (const o of list) { if (o.userData.bendSrc && o.geometry !== o.userData.bendSrc) o.geometry.dispose(); o.removeFromParent(); const i = pickables.indexOf(o); if (i >= 0) pickables.splice(i, 1); }
      }
    });
  }
  // render cameras: the flat cameras carried onto the ring at the spot they look at
  const rcam = new THREE.OrthographicCamera(), rwalk = new THREE.PerspectiveCamera(); rcam.matrixWorldAutoUpdate = rwalk.matrixWorldAutoUpdate = false;
  // Build the GPU pipelines for new things before they first draw. A first draw otherwise compiles its shaders on the
  // spot, and on Macs (Metal) a burst of those froze loading for seconds. compileAsync lets the browser do it in the background.
  const postOn = () => { try { return !!pipe; } catch { return false; } };
  async function warm(obj) {
    // with post-processing on, the scene pass draws into its own targets, so a plain precompile would not match it
    if (!R.compileAsync || postOn()) return;
    const off = []; obj.traverse(o => { if (o.frustumCulled) { o.frustumCulled = false; off.push(o); } });
    try { await R.compileAsync(obj, rcam, S); } catch { /* same */ } finally { for (const o of off) o.frustumCulled = true; }
  }
  function ringCam(src, dst, x) {
    src.updateMatrixWorld(); dst.coordinateSystem = R.coordinateSystem; // the renderer's own depth convention (WebGPU or WebGL)
    for (const k of ['left', 'right', 'top', 'bottom', 'near', 'far', 'zoom', 'fov', 'aspect']) if (k in src) dst[k] = src[k];
    dst.updateProjectionMatrix();
    dst.matrixWorld.copy(src.matrixWorld); if (!(dst === rwalk && nativeWalk)) dst.matrixWorld.premultiply(frameAt(x, tmpM)); dst.matrixWorld.decompose(dst.position, dst.quaternion, dst.scale); dst.matrixWorldInverse.copy(dst.matrixWorld).invert();
  }
  const acam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 1, 6000);
  const aerial = { on: false, az: 0.75, el: 0.95, d: 820, k: 0 }, aerialCenter = new THREE.Vector3(0, RING_R, 0);
  function aerialCam(dt) {
    const c = aerialCenter, q = aerial.az, distance = aerial.d / Math.min(1, innerWidth / innerHeight);
    // spherical around the hub; the ring axis is world z, so orbiting about it shows the spin
    acam.position.set(c.x + Math.sin(q) * Math.cos(aerial.el) * distance, c.y - Math.cos(q) * Math.cos(aerial.el) * distance, Math.sin(aerial.el) * distance);
    acam.up.set(-Math.sin(q) * Math.sin(aerial.el), Math.cos(q) * Math.sin(aerial.el), Math.cos(aerial.el)); acam.lookAt(c); acam.aspect = innerWidth / innerHeight; acam.updateProjectionMatrix(); acam.updateMatrixWorld();
  }
  function setAerial(on, rebuild = true) {
    aerial.on = on; document.body.classList.toggle('aerial', on); labelLayer.style.visibility = on ? 'hidden' : '';
    if (rebuild) buildPipeline(); ui.toast?.(on ? 'Station view · drag to orbit · scroll to zoom · Esc to land' : 'Back on the map');
  }
  document.getElementById('aerialBtn')?.addEventListener('click', e => { e.stopPropagation(); if (!walk) setAerial(!aerial.on); });
  let spin = 0; const SPIN = Math.PI * 2 / 150; // one turn every two and a half minutes
  S.environmentIntensity = 0.95;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 150, 1300); // near plane cuts away the glass roof over the map
  const view = { target: new THREE.Vector3(0, 0, 0), h: 120, goalT: null, goalH: null };

  // ---------- light
  const hemi = new THREE.HemisphereLight(0xbfd3ea, 0x3a4a3a, 0.5); S.add(hemi);
  const sun = new THREE.DirectionalLight(0xffdcab, 3.4);
  sun.castShadow = Q.shadow > 0;
  sun.shadow.mapSize.set(Q.shadow || 1024, Q.shadow || 1024);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  S.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0x5f7fd0, 0.7); fill.position.set(60, -20, 80); S.add(fill); // cool ambient fill from below
  // Reuse one pair of practical lights for the occupied room, rather than adding
  // lights to every business. Their positions are already carried onto the ring.
  const roomKey = new THREE.PointLight(0xffcf99, 0, 15, 2), roomFill = new THREE.PointLight(0x83bdcb, 0, 12, 2);
  roomKey.userData.ringNative = roomFill.userData.ringNative = true; S.add(roomKey, roomFill);
  let interiorLight = 0;
  try { const pm = new THREE.PMREMGenerator(R); S.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; } catch (e) { new HDRLoader().loadAsync('/assets/kloofendal_48d_partly_cloudy_puresky_2k.hdr').then(t => { t.mapping = THREE.EquirectangularReflectionMapping; S.environment = t; }).catch(() => {}); }

  // ---------- loaders, textures, shared materials
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), texL = new THREE.TextureLoader();
  const lowImages = new WeakMap(), originalImages = new WeakMap(), qualityTextures = new Map();
  function textureImage(image) {
    if (tier !== 'low' || !image || Math.max(image.width, image.height) <= 512) return image;
    if (lowImages.has(image)) return lowImages.get(image);
    const ratio = 512 / Math.max(image.width, image.height), reduced = document.createElement('canvas');
    reduced.width = Math.max(1, Math.round(image.width * ratio)); reduced.height = Math.max(1, Math.round(image.height * ratio));
    const ctx = reduced.getContext('2d'); ctx.drawImage(image, 0, 0, reduced.width, reduced.height);
    lowImages.set(image, reduced); originalImages.set(reduced, image); return reduced;
  }
  function setTextureQuality(texture) {
    if (!qualityTextures.has(texture)) qualityTextures.set(texture, originalImages.get(texture.image) || texture.image);
    const image = textureImage(qualityTextures.get(texture));
    if (image !== texture.image) {
      // Reallocate storage as well as the source image when its dimensions change.
      texture.dispose(); texture.image = image; texture.needsUpdate = true;
    }
  }
  const refreshTextureQuality = () => { for (const texture of qualityTextures.keys()) setTextureQuality(texture); };
  // which HD files exist (written by `npm run build`); missing list = use the 1K set
  const HD = new Set(await fetch('/assets/hd.json').then(r => r.ok ? r.json() : []).catch(() => []));
  const TEX2K = new Set(['anti_skid_tiles', 'forrest_ground_01', 'hexagonal_concrete_paving', 'leafy_grass', 'smooth_concrete_floor', 'white_oak_veneer', 'laminate_floor', 'herringbone_parquet', 'long_white_tiles', 'large_grey_tiles', 'hangar_concrete_floor', 'rubber_tiles', 'dashed_anti_skid_tiles', 'farm_furrows', 'farm_soil', 'sparse_grass', 'forest_floor', 'mud_forest', 'coast_sand_01', 'wood_chip_path', 'flower_scattered_dirt', 'forest_leaves_02']);
  const TEX4K = new Set(['farm_furrows', 'farm_soil', 'sparse_grass', 'forest_floor', 'mud_forest', 'coast_sand_01', 'wood_chip_path', 'flower_scattered_dirt', 'leafy_grass', 'forest_leaves_02']);
  const sharp = tier === 'high' || tier === 'ultra', aniso = Math.min(16, R.getMaxAnisotropy?.() || 8), textureCache = new Map();
  const tex = (name, srgb, rep) => {
    const key = `${name}:${srgb}:${rep}`;
    if (textureCache.has(key)) return textureCache.get(key);
    const base = name.replace(/_(diff|nor|arm)$/, ''), hd = tier === 'ultra' && TEX4K.has(base) ? '/assets/tex4k/' : sharp && TEX2K.has(base) ? '/assets/tex2k/' : null;
    // HD sets may be WebP (local) or JPG (fetched at build time); if neither is there, use the 1K set that always ships
    const have = hd && ['.webp', '.jpg'].map(e => hd + name + e).find(u => HD.has(u.slice(8)));
    const urls = have ? [have, '/assets/tex/' + name + '.webp'] : ['/assets/tex/' + name + '.webp'];
    const t = new THREE.Texture(); textureCache.set(key, t);
    let i = 0; const next = () => texL.load(urls[i], img => { t.image = img.image; setTextureQuality(t); t.needsUpdate = true; }, undefined, () => { if (++i < urls.length) next(); }); next(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const pbrCache = {};
  const pbr = (set, rep, extra = {}) => {
    const k = set + rep + JSON.stringify(extra);
    if (pbrCache[k]) return pbrCache[k];
    const arm = tex(set + '_arm', false, rep);
    return pbrCache[k] = new THREE.MeshStandardMaterial({ map: tex(set + '_diff', true, rep), normalMap: tex(set + '_nor', false, rep), roughnessMap: arm, aoMap: arm, metalness: 0, roughness: 1, ...extra });
  };
  const rippleN = (() => {
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), img = x.createImageData(N, N), h = new Float32Array(N * N);
    const waves = [[3, 1, 0.0, 1], [1, 4, 1.3, 0.8], [5, -2, 2.1, 0.5], [-4, 3, 0.7, 0.45], [7, 5, 2.9, 0.25], [-9, 6, 1.1, 0.2], [11, -7, 0.4, 0.14]];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let v = 0; for (const [a, b, ph, amp] of waves) v += amp * Math.sin((a * i + b * j) / N * Math.PI * 2 + ph); h[j * N + i] = v; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const dx = h[j * N + (i + 1) % N] - h[j * N + (i + N - 1) % N], dz = h[((j + 1) % N) * N + i] - h[((j + N - 1) % N) * N + i], k = 6;
      let nx = -dx * k, ny = -dz * k, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const o = (j * N + i) * 4; img.data[o] = (nx * 0.5 + 0.5) * 255; img.data[o + 1] = (ny * 0.5 + 0.5) * 255; img.data[o + 2] = (nz * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
    }
    x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 10); t.anisotropy = 8; return t;
  })();
  const canvasTex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  // a sign board drawn from an SVG in /assets/signs (the design pack); the canvas fallback shows until the SVG has loaded
  const svgTex = (name, w, h, fallback = () => {}) => { const t = canvasTex(w, h, fallback), img = new Image(); img.onload = () => { const c = t.image.getContext('2d'); c.clearRect(0, 0, w, h); c.drawImage(img, 0, 0, w, h); t.needsUpdate = true; }; img.src = '/assets/signs/' + name + '.svg'; return t; };
  const M = {
    slab: null,
    metal: new THREE.MeshStandardMaterial({ color: 0x20252c, roughness: 0.35, metalness: 0.85 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.3, metalness: 1 }),
    black: new THREE.MeshStandardMaterial({ color: 0x0c0e11, roughness: 0.4, metalness: 0.2 }),
    gold: new THREE.MeshPhysicalMaterial({ color: 0xd9a952, metalness: 1, roughness: 0.22, clearcoat: 0.3 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xbad3e0, metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.22, envMapIntensity: 2, side: THREE.DoubleSide, depthWrite: false }),
    // water: a deep teal body with soft sky reflections and drifting ripple normals (animated in frame())
    water: new THREE.MeshPhysicalMaterial({ color: 0x1f5866, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.75,
      normalMap: rippleN, normalScale: new THREE.Vector2(0.55, 0.55), clearcoatNormalMap: rippleN, clearcoatNormalScale: new THREE.Vector2(0.35, 0.35),
      sheen: 0.4, sheenColor: new THREE.Color(0x6fb7b8), sheenRoughness: 0.5, specularIntensity: 0.8 }),
    ground: new THREE.MeshStandardMaterial({ color: 0x0c1118, roughness: 1 }),
    red: new THREE.MeshBasicMaterial({ color: 0xff3b3b, toneMapped: false }),
    teal: new THREE.MeshBasicMaterial({ color: new THREE.Color(PAL.screens).multiplyScalar(1.6), toneMapped: false }),
    warm: new THREE.MeshBasicMaterial({ color: 0xffc37a, toneMapped: false }),
  };
  const ST = createStationKit({ pbr, canvasTex, PAL }); M.slab = ST.hullDark; M.glass = ST.glass;
  S.background = ST.starfield(); S.backgroundIntensity = 1;
  // drifting through deep space: three depths of real 3D stars stream slowly past the station along its axis, near ones
  // faster than far ones, over the painted sky. Each layer is tiled twice along the axis so the stream never runs out.
  const drift = (() => {
    const g = new THREE.Group(); g.name = 'deepSpaceDrift'; g.userData.ringNative = true; g.userData.noOcc = true; S.add(g);
    const L = 3200, geo = new THREE.IcosahedronGeometry(1, 1), col = new THREE.Color(), M4 = new THREE.Matrix4(), layers = [];
    let sd = 4242; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (const [n, rMin, rMax, rad0, speed] of [[700, 720, 1150, 0.55, 9], [1100, 950, 1650, 0.9, 4.5], [900, 1300, 1750, 1.25, 2]]) {
      const lay = new THREE.Group(); g.add(lay); layers.push({ lay, speed });
      const mat = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false });
      for (const off of [0, -L]) {
        const im = new THREE.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.userData.noOcc = true; im.userData.ringNative = true;
        let sd2 = sd; const r2 = () => (sd2 = (sd2 * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < n; i++) {
          const a = r2() * Math.PI * 2, d = rMin + r2() * (rMax - rMin), z = (r2() - 0.5) * L + off, s = rad0 * (0.55 + r2() * 0.9);
          M4.makeScale(s, s, s).setPosition(Math.cos(a) * d, Math.sin(a) * d, z); im.setMatrixAt(i, M4);
          const c = r2(), b = 1.4 + r2() * 1.8; col.setRGB(...(c < 0.12 ? [1, 0.82, 0.62] : c < 0.3 ? [0.7, 0.8, 1] : [1, 1, 1])).multiplyScalar(b); im.setColorAt(i, col);
        }
        lay.add(im);
      }
      rnd(); sd = (sd + 977) % 2147483647;
    }
    return { g, update(t, spin) { g.rotation.z = -spin; for (const l of layers) l.lay.position.z = (t * l.speed) % L; } };
  })();
  const tileTex = canvasTex(256, 256, (g, W, H) => { for (let y = 0; y < H; y += 32) for (let x = (y / 32) % 2 ? -16 : 0; x < W; x += 64) { const l = 12 + Math.random() * 6; g.fillStyle = `hsl(162,30%,${l}%)`; g.fillRect(x + 1, y + 1, 62, 30); g.fillStyle = `hsla(150,40%,${l + 16}%,.45)`; g.fillRect(x + 3, y + 2, 58, 1.5); } });
  tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
  const WALLS = {
    glass: () => M.glass,
    tile: () => new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.25 }),
    wood: () => pbr('white_oak_veneer', 1, { color: 0x8a6a4a }),
    concrete: () => pbr('smooth_concrete_floor', 1),
  };

  const modelCache = {};
  const loadModel = name => modelCache[name] || (modelCache[name] = gltf.loadAsync(`/assets/models/${name}/${name}.gltf`).then(g => {
    // Transmission glass makes WebGPU copy the screen for every render target, and those copies outlive a rebuilt
    // post-processing chain (2 textures, ~17 MB per quality change). Plain see-through glass looks the same at prop size.
    g.scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = Math.min(m.opacity, 0.35); m.depthWrite = false; } });
    // These packs contain independent alternatives. Ground one complete plant
    // at its own origin instead of repeating the offset display kit.
    if (PLANT_VARIANT[name]) {
      g.scene.updateMatrixWorld(true);
      const variant = g.scene.getObjectByName(PLANT_VARIANT[name]);
      if (variant?.isMesh) {
        const geometry = variant.geometry.clone(), source = geometry.attributes.position;
        // Meshopt's normalized integer positions cannot hold translated world
        // coordinates. Expand them before baking the selected variant's origin.
        const positions = new Float32Array(source.count * 3);
        for (let i = 0; i < source.count; i++) positions.set([source.getX(i), source.getY(i), source.getZ(i)], i * 3);
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.applyMatrix4(variant.matrixWorld);
        geometry.computeBoundingBox();
        const bounds = geometry.boundingBox, center = bounds.getCenter(new THREE.Vector3());
        geometry.translate(-center.x, -bounds.min.y, -center.z);
        const selected = new THREE.Group(), clump = new THREE.Mesh(geometry, variant.material);
        clump.name = variant.name; selected.add(clump);
        g.scene.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
        g.scene = selected;
      }
    }
    g.scene.traverse(o => { if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true;
      for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
        for (const texture of Object.values(material)) if (texture?.isTexture && texture.image) {
          setTextureQuality(texture);
        }
      }
    } });
    const box = new THREE.Box3().setFromObject(g.scene); g.scene.userData.top = box.max.y; g.scene.traverse(o => { o.userData.fromModel = true; }); return warm(g.scene).then(() => g.scene);
  }).catch(() => null));

  // ---------- the station hull: every built cell sits on plated hull; glass corridors join neighbouring pods
  const island = new THREE.Group(); S.add(island);
  let treeKinds = null, stationBlk = [], shell = { pods: [], tubes: [] };
  const POD_R = 6.2, CEN_R = 15;
  // Each business has its own building size (5.9 to 6.5 m) on its own kerbed plot inside its 16 m lot, which leaves
  // a full street between neighbours instead of buildings pressed wall to wall.
  const podR = room => 5.0 + (hash(room.slug) % 10) * 0.09, plotHalf = R => Math.min(6.6, R + 0.6);
  // no grid: each building sits off its lot's centre by its own amount and direction, so the district reads
  // as a scattered village joined by winding paths, not rows of tiles (the lot itself stays on the grid)
  const podOffset = room => { const R = podR(room), lim = Math.max(0, CELL / 2 - R - 0.7), h = hash(room.slug + ':spot'), a = (h % 3600) / 3600 * Math.PI * 2, m = lim * (0.4 + ((h >>> 12) % 600) / 1000); return [Math.cos(a) * m, Math.sin(a) * m]; };
  // is a point inside the pressurised volume (a dome or a corridor)? keeps the walk camera from leaving the glass
  function inShell(x, y, z) {
    if (nativeWalk) { const h = hubSurface(x, z); return !!transitRide || (Number.isFinite(h) && y > h - 0.1 && y < h + 6.4); }
    if (transitInside(x, y, z)) return true;
    for (const p of shell.pods) { const d = Math.hypot(x - p.x, z - p.z); if (p.r < 10) { if (d < p.r - 0.5 && y < p.wallH - 0.35) return true; continue; } if (d < p.r - 0.5 && y < p.h * Math.sqrt(1 - (d / p.r) ** 2) - 0.45) return true; }
    for (const p of shell.pods) if (Math.hypot(x - p.x, z - p.z) < p.r + 0.3) return false; // inside a footprint but above the roof line
    const az = Math.abs(z); return az < 83 && y > surfaceAt(x, z) + 0.1 && y < 24 + 60 * Math.sqrt(Math.max(0, 1 - (az / 84) ** 2)) - 1;
  }
  // the solid surface under a point of the habitat (flat ring coordinates): valley floor, the river channel, the four
  // terrace steps up each wall and the roofs of the terraced homes. No invisible walls: walk off any edge and you drop.
  let roofSurfaces = null;
  // ---------- rolling ground: past the city the land rises and falls in soft, uneven swells (several waves at odd
  // angles, never a pattern). The city band, farms, ponds and anything built on the ground stay flat.
  const HILLY = new Set(['orchard', 'forest', 'pasture', 'meadow']), HG = 2;
  let hillG = null, ark = null;
  function hillShape(x, z) {
    const v = 0.9 + 0.85 * Math.sin(x * 0.043 + 1.3) * Math.cos(z * 0.071 - 0.4) + 0.5 * Math.sin(x * 0.11 + z * 0.083 + 2.1)
      + 0.28 * Math.sin(x * 0.23 - z * 0.19 + 0.7) + 0.15 * Math.sin(x * 0.47 + z * 0.41 + 1.9);
    return v <= 0 ? 0 : v * v / (v + 0.4);
  }
  function hillAt(x, z) {
    const g = hillG; if (!g) return 0;
    const fx = (x - g.x0) / HG, fz = (z + 48) / HG; if (fx < 0 || fz < 0 || fx >= g.nx - 1 || fz >= 48) return 0;
    const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, w = fz - iz, h = g.h, i = iz * g.nx + ix;
    return (h[i] * (1 - u) + h[i + 1] * u) * (1 - w) + (h[i + g.nx] * (1 - u) + h[i + g.nx + 1] * u) * w;
  }
  const builtAt = (x, z) => transitSurface(x, z) !== null || monorailSurface(x, z) !== null || waterwaySurface(x, z) !== null
    || habitatRouteSurface(x, z) !== null || futurePlotSurface(x, z, futureExcluded) !== null;
  function buildHills(bx0, bx1) {
    const x0 = (-XC - 1) * CELL, nx = Math.ceil((2 * XC + 1) * CELL / HG) + 1, nz = 49, h = new Float32Array(nx * nz);
    const W = c => (c >= bx0 && c <= bx1) ? 0 : HILLY.has(zoneAt(c, CELL, RING_C)) ? 1 : 0, cw = new Map();
    const colW = c => { if (!cw.has(c)) cw.set(c, W(c)); return cw.get(c); };
    const sm = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
    for (let ix = 0; ix < nx; ix++) {
      const x = x0 + ix * HG, c = x / CELL - 0.5, c0 = Math.floor(c), xw = colW(c0) + (colW(c0 + 1) - colW(c0)) * sm(c - c0);
      if (xw <= 0) continue;
      for (let iz = 0; iz < nz; iz++) {
        const z = -48 + iz * HG, zw = sm((46 - Math.abs(z)) / 8); if (zw <= 0) continue;
        let k = 1;
        if (ark) { const d = Math.hypot(x - ark.x, z - ark.z); k = Math.min(k, sm((d - 17) / 6)); }
        if (k > 0 && builtAt(x, z)) k = 0;
        for (let a = 0; k > 0 && a < 8; a++) if (builtAt(x + Math.cos(a * 0.785) * 5, z + Math.sin(a * 0.785) * 5)) k = Math.min(k, 0.35);
        h[iz * nx + ix] = hillShape(x, z) * xw * zw * k;
      }
    }
    hillG = { x0, nx, h };
  }
  function surfaceAt(x, z) {
    if (nativeWalk) return hubSurface(x, z);
    const dockFloor = transitSurface(x, z); if (dockFloor !== null) return dockFloor;
    const railFloor = monorailSurface(x, z); if (railFloor !== null) return railFloor;
    const lakeFloor = waterwaySurface(x, z);
    const gardenFloor = habitatRouteSurface(x, z); if (gardenFloor !== null) return Math.max(gardenFloor, lakeFloor ?? -Infinity);
    if (lakeFloor !== null) return lakeFloor;
    const futureFloor = futurePlotSurface(x, z, futureExcluded); if (futureFloor !== null) return futureFloor;
    const homeFloor = homeSurfaces?.floorAt(x, z, walk?.me.y ?? Infinity); if (homeFloor != null) return homeFloor;
    const az = Math.abs(z);
    if (az >= 84) return Infinity; // the hull
    if (az < 51) return hillAt(x, z); if (az < 57) return az < 51.6 || az > 56.4 ? -0.6 : -1.15; if (az < 60) return 0;
    let g = 6 * (Math.floor((az - 60) / 6) + 1);
    const roof = roofSurfaces?.floorAt(x, z);
    return roof == null ? g : Math.max(g, roof);
  }
  const treesReady = import('@dgreenheck/ez-tree').then(({ Tree }) => {
    treeKinds = ['Oak Medium', 'Ash Medium', 'Oak Medium', 'Bush 1'].map((k, i) => {
      const t = new Tree(); t.loadPreset(k); t.options.seed = 400 + i * 91; { // half as many leaf cards, each a third larger: the crown reads just as full for half the triangles (leaves were ~10k per tree)
        const lk = tier === 'low' ? 0.25 : tier === 'medium' ? 0.38 : tier === 'high' ? 0.5 : 0.7; t.options.leaves.count = Math.round(t.options.leaves.count * lk); t.options.leaves.size *= Math.min(1.5, 1 / Math.sqrt(lk * 1.1)); }
      // trunks and limbs are seen from metres away: fewer rings along each branch and fewer sides around it (was ~10k triangles of bark per tree)
      { const k = tier === 'ultra' ? 0.8 : tier === 'high' ? 0.6 : 0.45, br = t.options.branch; for (const lv in br.sections) br.sections[lv] = Math.min(br.sections[lv], Math.max(3, Math.round(br.sections[lv] * k))); for (const lv in br.segments) br.segments[lv] = Math.min(br.segments[lv], Math.max(3, Math.round(br.segments[lv] * k))); }
      t.generate();
      t.traverse(o => { if (!o.isMesh) return; if (!o.geometry?.attributes?.position) { o.visible = false; return; } const old = o.material, leaf = old.name === 'leaves';
        const m = new THREE.MeshStandardNodeMaterial({ map: old.map, normalMap: old.normalMap || null, roughness: leaf ? 0.75 : 0.95, color: old.color, side: leaf ? THREE.DoubleSide : THREE.FrontSide, alphaTest: leaf ? 0.25 : 0 });
        if (leaf) m.positionNode = positionLocal.add(vec3(sin(time.mul(0.9).add(positionLocal.y.mul(0.08))).mul(0.12), 0, sin(time.mul(0.7).add(positionLocal.x.mul(0.07))).mul(0.1)));
        o.material = m; o.castShadow = true; o.receiveShadow = true; o.userData.noOcc = true; });
      const bb = new THREE.Box3().setFromObject(t); t.userData.h = bb.max.y - bb.min.y; return new THREE.Group().copy(t, true);
    });
  }).catch(e => console.warn('trees', e));
  function pods() {
    const out = [{ x: 0, z: 0, r: CEN_R, cells: [[-1, -1], [-1, 0], [0, -1], [0, 0]], dome: centerDome }];
    for (const r of rooms.values()) { const c = r.group.position; out.push({ x: c.x, z: c.z, r: r.group.userData.podR || POD_R, cells: [[r.room.cell.x, r.room.cell.z]], dome: r.group.userData.dome, wallH: r.group.userData.dome?.userData.wallH }); }
    for (const c of slots) { const cc = cellCenter(c); out.push({ x: cc.x, z: cc.z, r: POD_R, cells: [[c.x, c.z]], dome: null }); }
    return out;
  }
  // the land inside the ring: the city sits on the cell band (z cells -3..2); trees fill free cells near it
  const BAND = { z0: -3, z1: 2 }, XC = Math.floor(RING_C / 2 / CELL);
  let hubFixed = null; const HUB_T = new THREE.Matrix4().makeTranslation(0, RING_R, 0), HUB_B = new THREE.Matrix4().makeTranslation(0, -RING_R, 0);
  let habitatG = null, habitatRoutes = null, homeSurfaces = null, homeInteriors = null, roofGardens = null, futurePlots = null, futureExcluded = new Set(), futureKey = '', beltKey = '', treeBlk = [];
  let monorail = null, waterways = null, railBoarding = false, railRequest = 0, railDone = null, railJustBoarded = false;
  const plantingClearance = (x, z, padding) => routeClearance(x, z, padding) || waterwayClearance(x, z, padding) || monorailClearance(x, z, padding) || futurePlotClearance(x, z, padding, futureExcluded);
  const belt = new THREE.Group(), valley = new THREE.Group(); S.add(belt, valley);
  // ---------- the hangar bay beside Tribe Center: every member's ship parked in its own bay
  const hangar = new THREE.Group(); hangar.name = "northDockHangar"; S.add(hangar);
  let transit = null;
  let hangarBox = null, hangarBlk = [], fleet = [], hangarShips = new THREE.Group(); hangar.add(hangarShips);
  const shipsMod = () => import('./ships.js').catch(() => null);
  function fallbackShip(color) { // used only if ships.js is missing: a smooth lathed hull, canopy, wings, glowing engines
    const g = new THREE.Group(), hullM = new THREE.MeshPhysicalMaterial({ color: 0xe9e7e2, roughness: 0.35, clearcoat: 0.6 }), liv = new THREE.MeshStandardMaterial({ color, roughness: 0.4 });
    const prof = [[0, -4.5], [0.9, -4.3], [1.25, -2.5], [1.2, 1.5], [0.7, 3.6], [0, 4.6]].map(([r, z]) => new THREE.Vector2(r, z));
    g.add(mesh(new THREE.LatheGeometry(prof, 28).rotateX(Math.PI / 2), hullM, 0, 1.7, 0));
    g.add(mesh(new THREE.SphereGeometry(0.75, 20, 12).scale(1, 0.6, 1.8), new THREE.MeshPhysicalMaterial({ color: 0x1b2a36, roughness: 0.05, clearcoat: 1, metalness: 0.4 }), 0, 2.45, 1.6));
    const wing = new THREE.Shape([new THREE.Vector2(0, -1.5), new THREE.Vector2(3.2, -3), new THREE.Vector2(3.2, -2.2), new THREE.Vector2(0, 1.4)]);
    for (const s of [1, -1]) { const w = mesh(new THREE.ExtrudeGeometry(wing, { depth: 0.14, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.04, bevelSegments: 2 }).rotateX(Math.PI / 2), liv, 0, 1.5, 0); w.scale.x = s; g.add(w); }
    const ex = []; for (const s of [1, -1]) { g.add(mesh(new THREE.CylinderGeometry(0.42, 0.5, 2.4, 20).rotateX(Math.PI / 2), hullM, s * 1.4, 1.5, -3.3)); const e = mesh(new THREE.CircleGeometry(0.38, 20).rotateY(Math.PI), ST.glow('#8fd8ff', 2.2), s * 1.4, 1.5, -4.52, false); g.add(e); ex.push(e); }
    const gear = new THREE.Group(); for (const [x, z] of [[0, 2.6], [1.3, -1.8], [-1.3, -1.8]]) gear.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.2, 8), hullM, x, 0.6, z));
    g.add(gear); g.userData.exhaust = ex; g.userData.gear = gear; return g;
  }
  async function newShip(color, seed) { const m = await shipsMod(); try { if (m?.makeShip) return m.makeShip(THREE, { color, seed, glow: ST.glow, tier }); } catch (e) { console.warn('ships', e); } return fallbackShip(color); }
  const plate = (name, color) => { const t = canvasTex(512, 128, (c, W, H) => { c.fillStyle = 'rgba(16,21,29,.88)'; c.fillRect(0, 0, W, H); c.fillStyle = color; c.fillRect(0, 0, 14, H); c.fillStyle = '#F4F1E9'; c.font = '600 54px Inter, system-ui, sans-serif'; c.textBaseline = 'middle'; c.fillText(name.slice(0, 16), 36, H / 2 + 2); }); return new THREE.Mesh(new THREE.PlaneGeometry(4, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t })); };
  function placeHangar() {
    if (hangarBox) return;
    const { x0: X0, z0: Z0, w: L, d: D, y } = NORTH_HANGAR;
    hangarBox = { X0, L, Z0, D, y, cells: new Set() };
    for (let x = Math.floor(X0 / CELL); x <= Math.floor((X0 + L) / CELL); x++)
      for (let z = Math.floor(Z0 / CELL); z <= Math.floor((Z0 + D) / CELL); z++) hangarBox.cells.add(x + ',' + z);
    hangar.position.set(X0 + L / 2, y, Z0 + D / 2);
    transit = createTransitKit({ THREE, ST, canvasTex, merge }); S.add(transit.group);
    hubInterior = createHubInterior({ THREE, ST, canvasTex, merge }); S.add(hubInterior.group);
    spokeTransit = createSpokeTransit({ THREE, ST, canvasTex, bendPoint, ringRadius: RING_R, circumference: RING_C }); S.add(spokeTransit.group);
    liftCabin = new THREE.Group(); liftCabin.name = 'passengerLiftCabin'; liftCabin.userData.ringNative = true; liftCabin.visible = false;
    liftCabin.add(mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.18, 24), ST.hullDark, 0, -0.09, 0));
    liftCabin.add(mesh(new THREE.CylinderGeometry(2.1, 2.1, 2.6, 24, 1, true), ST.glass, 0, 1.3, 0)); S.add(liftCabin);
    // real sealed hangar concrete (CC0 PBR set) with the bay markings painted on a decal just above it
    const floorG = new THREE.PlaneGeometry(L, D).rotateX(-Math.PI / 2), fuv = floorG.attributes.uv;
    for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * L / 6, fuv.getY(i) * D / 6);
    hangar.add(mesh(floorG, pbr('hangar_concrete_floor', 1, { roughness: 0.82, envMapIntensity: 0.9 }), 0, 0.02, 0, false));
    const marks = canvasTex(2048, 1024, (c, W, H) => { c.clearRect(0, 0, W, H);
      c.globalAlpha = 0.9; c.fillStyle = 'rgba(20,24,28,.35)'; const n0 = 7, bw0 = W / n0; for (let i = 0; i < n0; i++) for (const y of [0.04, 0.6]) c.fillRect(i * bw0 + bw0 * 0.12, H * y, bw0 * 0.76, H * 0.36); c.globalAlpha = 1;
      c.save(); c.scale(2, 2); W /= 2; H /= 2;
      c.strokeStyle = '#F2C06B'; c.lineWidth = 5; const n = 7, bw = W / n; for (let i = 0; i <= n; i++) { c.beginPath(); c.moveTo(i * bw, 0); c.lineTo(i * bw, H * 0.36); c.moveTo(i * bw, H); c.lineTo(i * bw, H * 0.64); c.stroke(); }
      c.setLineDash([26, 18]); c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke(); c.setLineDash([]);
      c.fillStyle = 'rgba(242,192,106,.9)'; for (let i = 0; i < n; i++) for (const y of [H * 0.06, H * 0.94]) { c.beginPath(); c.arc(i * bw + bw / 2, y, 7, 0, 7); c.fill(); }
      c.font = '600 22px system-ui, sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(242,192,106,.75)'; for (let i = 0; i < n; i++) { c.fillText('BAY ' + (i + 1), i * bw + bw / 2, H * 0.42); c.fillText('BAY ' + (i + 8), i * bw + bw / 2, H * 0.6); } c.restore(); });
    hangar.add(mesh(new THREE.PlaneGeometry(L, D).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: marks, transparent: true, roughness: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 0, 0.04, 0, false));
    // a warm work light hangs over every berth: a dark housing with a glowing lens and a soft pool of light on the floor
    { const n = 7, bw = L / n, hous = [], lens = [], pools = [], arch = z => (D / 2 + 1) * 0.62 * Math.sqrt(1 - (z / (D / 2 + 1)) ** 2);
      for (let i = 0; i < n; i++) for (const row of [-1, 1]) { const x = -L / 2 + bw * (i + 0.5), z = row * (D / 2 - 6.4), hY = arch(z) - 1.7;
        hous.push(new THREE.CylinderGeometry(0.9, 1.25, 0.5, 20, 1, true).translate(x, hY, z), new THREE.CylinderGeometry(0.06, 0.06, 1.8, 6).translate(x, hY + 1.1, z));
        lens.push(new THREE.CircleGeometry(0.85, 20).rotateX(Math.PI / 2).translate(x, hY - 0.22, z));
        pools.push(new THREE.CircleGeometry(4.2, 32).rotateX(-Math.PI / 2).translate(x, 0.05, z)); }
      const pool = canvasTex(256, 256, (c, W) => { const g = c.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); g.addColorStop(0, 'rgba(255,226,180,.32)'); g.addColorStop(0.6, 'rgba(255,214,160,.1)'); g.addColorStop(1, 'rgba(255,214,160,0)'); c.fillStyle = g; c.fillRect(0, 0, W, W); });
      const hm = M.metal.clone(); hm.side = THREE.DoubleSide;
      hangar.add(mesh(merge(hous), hm, 0, 0, 0, false), mesh(merge(lens), ST.glow('#ffe2b4', 2.6), 0, 0, 0, false),
        mesh(merge(pools), new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 0, 0, 0, false)); }
    // an arched canopy on slim ribs, open at both ends, with light strips along the ridge
    const shellG = new THREE.CylinderGeometry(D / 2 + 1, D / 2 + 1, (L - 12) / 2, 40, 1, true, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).scale(1, 0.62, 1);
    const roofM = ST.shell.clone(); roofM.side = THREE.DoubleSide; const roofGeo = shellG.rotateY(Math.PI / 2);
    for (const side of [-1, 1]) hangar.add(mesh(roofGeo, roofM, side * (L + 12) / 4, 0, 0));
    const ribs = []; for (let i = 0; i <= 6; i++) if (i !== 3) ribs.push(new THREE.TorusGeometry(D / 2 + 1.25, 0.28, 6, 40, Math.PI).scale(1, 0.62, 1).translate(0, 0, 0).rotateY(Math.PI / 2).translate(-L / 2 + i * L / 6, 0, 0));
    hangar.add(mesh(merge(ribs), ST.shell, 0, 0, 0));
    const strips = []; for (const z of [-4, 0, 4]) for (const side of [-1, 1]) strips.push(new THREE.BoxGeometry((L - 14) / 2, 0.12, 0.4).translate(side * (L + 12) / 4, (D / 2 + 0.6) * 0.62 * Math.sqrt(1 - (z / (D / 2 + 1)) ** 2) - 0.3, z));
    hangar.add(mesh(merge(strips), ST.glow('#fff1d6', 2), 0, 0, 0, false));
    hangar.add(mesh(new THREE.BoxGeometry(L, 0.5, 0.6), ST.shell, 0, 0.25, -D / 2 - 0.4), mesh(new THREE.BoxGeometry(L, 0.5, 0.6), ST.shell, 0, 0.25, D / 2 + 0.4));
    hangar.traverse(o => { if (o.isMesh) o.userData.noOcc = true; });
    buildFleet();
  }
  async function buildFleet() {
    if (!hangarBox) return; const { L, D } = hangarBox, my = ++fleetGen, n = 7, bw = L / n;
    const list = fleet.slice(0, 14), made = await Promise.all(list.map((f, i) => newShip(f.color, f.seed ?? i + 3))); if (my !== fleetGen) return;
    hangar.remove(hangarShips); hangarShips = new THREE.Group(); hangar.add(hangarShips); hangarBlk = [];
    made.forEach((sh, i) => { const row = i < n ? -1 : 1, k = i % n, x = -L / 2 + bw * (k + 0.5), z = row * (D / 2 - 6.4);
      if (i === 0 && cine) sh.visible = false;
      sh.position.set(x, 0, z); sh.rotation.y = row < 0 ? 0 : Math.PI; hangarShips.add(sh);
      const p = plate(list[i].name, list[i].color); p.position.set(x, 0.05, row * (D / 2 - 1.4)); hangarShips.add(p);
      hangarBlk.push({ c: [hangarBox.X0 + L / 2 + x, hangarBox.Z0 + D / 2 + z], r: 3.4, y: hangarBox.y }); });
    hangarShips.traverse(o => { if (o.isMesh) { o.castShadow = true; o.userData.noOcc = true; } });
  }
  let fleetGen = 0;
  function setFleet(list) { fleet = list; buildFleet(); }
  const starterBerth = () => hangarBox && ({ x: hangarBox.X0 + hangarBox.L / 14, y: hangarBox.y, z: hangarBox.Z0 + 6.4 });
  const hangarSpawn = () => { const b = starterBerth(); return b && { x: b.x, y: b.y, z: b.z + 5.6, spread: 0.2, lookAt: b }; };

  function setNativeWalk(value) {
    cancelMonorail();
    nativeWalk = !!value; transitRide = null; if (liftCabin) liftCabin.visible = false;
  }
  function cancelMonorail() {
    railRequest++; railBoarding = false; railDone = null; railJustBoarded = false; monorail?.cancelRide(); ui.closeMonorail?.();
  }
  async function beginMonorail(fromIndex, done) {
    if (!walk || nativeWalk || transitRide || railBoarding || monorail?.riding || !MONORAIL_STATIONS[fromIndex]) return;
    const request = ++railRequest; railBoarding = true;
    let toIndex;
    try { toIndex = await ui.onMonorail?.(MONORAIL_STATIONS, fromIndex); }
    catch (error) { console.warn('monorail destination picker', error); ui.toast?.('The station could not open. Please try again.'); }
    finally { if (request === railRequest) railBoarding = false; }
    if (request !== railRequest || !walk) return;
    if (Number.isInteger(toIndex) && monorail?.startRide(fromIndex, toIndex)) {
      walk.sound?.('transit');
      railDone = done; railJustBoarded = true; ui.toast?.(`Next stop: ${MONORAIL_STATIONS[toIndex].name}`);
    }
  }
  function updateMonorail(dt, t) {
    const pose = monorail?.update(dt, t); if (!pose || !walk) return;
    if (railJustBoarded) { walk.lookAlong?.(pose.yaw); railJustBoarded = false; }
    const delta = ((pose.x - walk.me.x + RING_C / 2) % RING_C + RING_C) % RING_C - RING_C / 2;
    Object.assign(walk.me, { x: walk.me.x + delta, y: pose.y, z: pose.z, ry: pose.yaw, vy: 0, mv: 0 });
    if (pose.arrived) { railDone?.(); railDone = null; ui.toast?.(`${MONORAIL_STATIONS[pose.stationIndex].name} · Step onto the promenade to explore.`); }
  }
  function beginTransit(target, done) {
    if (!walk || transitRide) return;
    const dest = target.destination, start = new THREE.Vector3(walk.me.x, walk.me.y, walk.me.z);
    if (!nativeWalk) bendPoint(start);
    const end = new THREE.Vector3(dest.x, dest.y, dest.z); if (!dest.native) bendPoint(end);
    const pts = target.route ? [start, ...target.route.map(p => new THREE.Vector3(...p)), end] : dest.native
      ? [start, new THREE.Vector3(0, 24, 112), new THREE.Vector3(0, 194, 112), new THREE.Vector3(0, 194, 94), end]
      : [start, new THREE.Vector3(0, 194, 112), new THREE.Vector3(0, 24, 112), end];
    nativeWalk = true; Object.assign(walk.me, { x: start.x, y: start.y, z: start.z, vy: 0 });
    transitRide = { pts, leg: 0, u: 0, dest, done }; liftCabin.visible = true;
    walk.sound?.('transit');
  }
  function updateTransit(dt) {
    const r = transitRide; if (!r || !walk) return;
    const a = r.pts[r.leg], b = r.pts[r.leg + 1], duration = Math.max(0.5, a.distanceTo(b) / 30);
    r.u = Math.min(1, r.u + dt / duration); const v = a.clone().lerp(b, r.u * r.u * (3 - 2 * r.u));
    Object.assign(walk.me, { x: v.x, y: v.y, z: v.z, vy: 0, mv: 0 }); liftCabin.position.copy(v);
    if (r.u >= 1) { r.leg++; r.u = 0; if (r.leg >= r.pts.length - 1) {
      nativeWalk = !!r.dest.native; Object.assign(walk.me, { x: r.dest.x, y: r.dest.y, z: r.dest.z, vy: 0 });
      transitRide = null; liftCabin.visible = false; r.done?.();
    } }
  }

  // ---------- arriving by ship: fly free round the outside, find the north docking port, dock; the doors open and close
  // behind you. Hit the hull, the hub, a spoke or the fabrication sphere and you bounce off. Autopilot flies it for you.
  let cine = null;
  const fade = (() => { const d = document.createElement('div'); d.id = 'arrive'; d.innerHTML = '<div class="dockmark" hidden><i></i><span></span></div><p></p><small class="fhelp"></small><div class="fbtns"><button type="button" data-a="auto">Autopilot</button><button type="button" data-a="skip">Skip</button></div>'; document.body.append(d); return d; })();
  const say = t => { fade.querySelector('p').textContent = t; };
  const MOUTH = new THREE.Vector3(0, RING_R, 100), DOCK_AT = new THREE.Vector3(0, RING_R, 128);
  const guide = new THREE.Mesh(new THREE.TorusGeometry(11, 0.35, 8, 64), ST.glow('#F2C06B', 2.4)); guide.position.copy(MOUTH).setZ(102); guide.userData.ringNative = true;
  const lane = new THREE.Group(); lane.userData.ringNative = true;
  for (let i = 0; i < 9; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(12 + i * 0.6, 0.18, 6, 48), ST.glow(i % 2 ? '#72C6BD' : '#F2C06B', 2)); r.position.set(0, RING_R, 116 + i * 22); lane.add(r); }
  const flyKeys = new Set(); let flyDrag = null;
  addEventListener('keydown', e => { if (!cine || e.target.closest?.('input,textarea')) return; const k = e.key.toLowerCase(); flyKeys.add(k); if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault(); if (k === 'escape') endArrive(); if (k === 'e' && cine.mode === 'fly' && cine.p.distanceTo(MOUTH) < 260) startDock(false); });
  addEventListener('keyup', e => flyKeys.delete(e.key.toLowerCase()));
  canvas.addEventListener('pointerdown', e => { if (cine) flyDrag = { x: e.clientX, y: e.clientY }; });
  addEventListener('pointermove', e => { if (!cine || !flyDrag || cine.mode !== 'fly') return; cine.yaw -= (e.clientX - flyDrag.x) * 0.003; cine.pitch = clamp(cine.pitch - (e.clientY - flyDrag.y) * 0.003, -1.3, 1.3); flyDrag = { x: e.clientX, y: e.clientY }; });
  addEventListener('pointerup', () => { flyDrag = null; });
  // what you can hit: the habitat tube, the hub, the docking barrel, the spokes, the fabrication sphere
  function hull(p) {
    const rx = p.x, ry = p.y - RING_R, rho = Math.hypot(rx, ry), az = Math.abs(p.z);
    if (rho > 108 && rho < 234 && az < 92) return 'the habitat ring';
    if (rho < 27 && az < 36) return 'the hub';
    if (rho < 9.5 && p.z > 30 && p.z < 96) return 'the docking module';
    if (p.distanceTo(cv3.set(0, RING_R, -110)) < 54) return 'the fabrication sphere';
    if (rho > 20 && rho < 116 && az < 5) { const th = Math.atan2(rx, -ry); for (let k = 0; k < 6; k++) { let d = Math.abs(th - k * Math.PI / 3); d = Math.min(d, Math.PI * 2 - d); if (d * rho < 5) return 'a spoke'; } }
    return null;
  }
  const cv3 = new THREE.Vector3();
  async function arrive(color, done, shouldContinue = () => true) {
    if (cine) return; const m = await shipsMod(); if (!shouldContinue()) return;
    const ship = await newShip(color, 7); if (!shouldContinue()) return;
    if (ship.userData.gear) ship.userData.gear.visible = false; ship.userData.ringNative = true; ship.traverse(o => { if (o.isMesh) o.userData.noOcc = true; });
    let doors = null; try { if (m?.makeBayDoors) doors = m.makeBayDoors(THREE, { radius: 9, glow: ST.glow }); } catch (e) { console.warn('doors', e); }
    if (doors) { doors.userData.ringNative = true; doors.position.set(0, RING_R, 97); S.add(doors); doors.userData.setOpen?.(0); }
    S.add(ship, guide, lane); if (hangarShips.children[0]) hangarShips.children[0].visible = false;
    const p = new THREE.Vector3(170, RING_R + 120, 760), to = MOUTH.clone().sub(p).normalize();
    cine = { mode: 'fly', t: 0, ship, doors, done, p, prev: p.clone(), speed: 22, yaw: Math.atan2(to.x, to.z), pitch: Math.asin(to.y), bank: 0, cam: p.clone().add(new THREE.Vector3(40, 30, 90)), look: MOUTH.clone(), bumpT: 0 };
    aerial.on = true; buildPipeline(); document.body.classList.add('arriving'); labelLayer.style.visibility = 'hidden';
    fade.className = 'show fly'; say('Fly to the north docking port');
    fade.querySelector('.fhelp').textContent = matchMedia('(pointer:coarse)').matches ? 'Tap Autopilot to dock' : 'W / S throttle · A / D or drag to steer · Shift boost · Space brake';
    fade.querySelector('[data-a=skip]').onclick = () => endArrive();
    fade.querySelector('[data-a=auto]').onclick = () => startDock(true);
  }
  function startDock(auto) {
    const c = cine; if (!c || c.mode !== 'fly') return;
    c.mode = auto ? 'auto' : 'align'; c.t = 0; c.from = c.p.clone(); c.fromYaw = c.yaw; c.fromPitch = c.pitch;
    if (auto) { const a = c.p.clone(), d = DOCK_AT.clone(); c.P = [a, a.clone().lerp(d, 0.35).add(new THREE.Vector3(60, 40, 120)), d.clone().add(new THREE.Vector3(0, 0, 120)), d]; }
    say(auto ? 'Autopilot engaged · docking at the north port' : 'Docking clamps engaged');
  }
  function endArrive() {
    if (!cine) return; const c = cine; cine = null; S.remove(c.ship, guide, lane); if (c.doors) S.remove(c.doors);
    aerial.on = false; buildPipeline(); document.body.classList.remove('arriving'); labelLayer.style.visibility = '';
    fade.className = 'show white'; say('North Dock · parked in your reserved berth');
    if (hangarShips.children[0]) hangarShips.children[0].visible = true; c.done?.(); setTimeout(() => { fade.className = ''; }, 1400);
  }
  const bez = (P, u, out) => { const a = 1 - u; return out.set(0, 0, 0).addScaledVector(P[0], a * a * a).addScaledVector(P[1], 3 * a * a * u).addScaledVector(P[2], 3 * a * u * u).addScaledVector(P[3], u * u * u); };
  const cv = new THREE.Vector3(), cv2 = new THREE.Vector3(), fwd3 = new THREE.Vector3(), up3 = new THREE.Vector3(0, 1, 0), ease = u => u * u * (3 - 2 * u);
  const dirOf = (yaw, pitch, out) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  function cineUpdate(dt) {
    const c = cine, s = c.ship, ex = s.userData.exhaust || []; c.t += dt;
    guide.scale.setScalar(1 + Math.sin(performance.now() / 300) * 0.06); lane.children.forEach((r, i) => r.visible = ((performance.now() / 120 - i) % 9 + 9) % 9 > 2);
    if (c.mode === 'fly') {
      const k = flyKeys, boost = k.has('shift'), max = boost ? 140 : 70;
      if (k.has('w') || k.has('arrowup')) c.speed = Math.min(max, c.speed + 30 * dt); if (k.has('s') || k.has('arrowdown')) c.speed = Math.max(-15, c.speed - 30 * dt);
      if (k.has(' ')) c.speed *= Math.exp(-dt * 3); if (!boost && c.speed > 70) c.speed -= 40 * dt;
      const turn = (k.has('a') || k.has('arrowleft') ? 1 : 0) - (k.has('d') || k.has('arrowright') ? 1 : 0); c.yaw += turn * 0.9 * dt; c.bank += (turn * 0.5 - c.bank) * Math.min(1, dt * 4);
      if (k.has('r')) c.pitch = Math.min(1.3, c.pitch + 0.8 * dt); if (k.has('f')) c.pitch = Math.max(-1.3, c.pitch - 0.8 * dt);
      dirOf(c.yaw, c.pitch, fwd3); c.prev.copy(c.p); c.p.addScaledVector(fwd3, c.speed * dt);
      const hit = hull(c.p); if (hit) { c.p.copy(c.prev).addScaledVector(fwd3, -2); c.speed = -Math.abs(c.speed) * 0.45 - 4; c.bumpT = 0.5; say(`Bounced off ${hit}. Shields held.`); }
      if (c.p.length() > 3500) { c.p.set(170, RING_R + 120, 760); c.speed = 10; say('Too far out. Respawned near the station.'); }
      const dist = c.p.distanceTo(MOUTH); if (!hit && c.bumpT <= 0) say(dist < 60 ? 'Slow down to dock' : `Fly to the north docking port · ${Math.round(dist)} m`);
      if (dist < 45 && Math.abs(c.speed) < 30) startDock(false);
      else if (dist < 260 && !hit && c.bumpT <= 0) say(`Docking clearance granted · press E to dock · ${Math.round(dist)} m`);
      c.bumpT -= dt; ex.forEach(e => e.scale.setScalar(0.5 + Math.max(0, c.speed) / 60));
      s.position.copy(c.p); s.lookAt(cv.copy(c.p).add(fwd3)); s.rotateZ(-c.bank);
      const shake = c.bumpT > 0 ? (Math.random() - 0.5) * 2 : 0;
      c.cam.lerp(cv.copy(c.p).addScaledVector(fwd3, -24).addScaledVector(up3, 7).addScalar(shake), 1 - Math.exp(-dt * 5)); c.look.lerp(cv2.copy(c.p).addScaledVector(fwd3, 30), 1 - Math.exp(-dt * 6));
      // the docking marker on screen, pinned to the edge when the port is behind you or off screen
      const mk = fade.querySelector('.dockmark'), q = MOUTH.clone().project(acam), behind = q.z > 1;
      let x = (q.x * 0.5 + 0.5) * innerWidth, y = (-q.y * 0.5 + 0.5) * innerHeight; if (behind) { x = innerWidth - x; y = innerHeight - 40; }
      x = clamp(x, 40, innerWidth - 40); y = clamp(y, 60, innerHeight - 60); mk.hidden = false; mk.style.transform = `translate(${x}px,${y}px)`; mk.querySelector('span').textContent = `DOCK ${Math.round(dist)} m`;
    } else {
      fade.querySelector('.dockmark').hidden = true;
      const T0 = c.mode === 'auto' ? 7 : 3.2, T1 = T0 + 2, T2 = T1 + 2.6, T3 = T2 + 2, T4 = T3 + 6, T5 = T4 + 3, T6 = T5 + 2;
      if (c.t < T0) { const u = ease(c.t / T0);
        if (c.mode === 'auto') { bez(c.P, u, s.position); bez(c.P, Math.min(1, u + 0.02), cv2); s.lookAt(cv2); }
        else { const a = c.from, mid = cv.set(0, RING_R, 230); s.position.copy(a).multiplyScalar((1 - u) ** 2).addScaledVector(mid, 2 * u * (1 - u)).addScaledVector(DOCK_AT, u * u); s.lookAt(cv2.set(0, RING_R, 0)); }
        dirOf(0, 0, fwd3); cv.copy(s.position).sub(cv2).normalize(); c.cam.lerp(cv2.copy(s.position).addScaledVector(cv, c.mode === 'auto' ? 30 : 24).add(cv.set(8, 8, 0)), 1 - Math.exp(-dt * 2.4)); c.look.lerp(s.position, 1 - Math.exp(-dt * 4));
      } else if (c.t < T1) { const u = ease((c.t - T0) / (T1 - T0)); s.position.set(0, RING_R, 128 - 18 * u); s.lookAt(cv2.set(0, RING_R, 0)); c.doors?.userData.setOpen?.(u); ex.forEach(e => e.scale.setScalar(1 - 0.5 * u));
        c.cam.lerp(cv.set(22, RING_R + 9, 152), 1 - Math.exp(-dt * 2)); c.look.lerp(cv2.set(0, RING_R, 100), 1 - Math.exp(-dt * 3)); say('Cleared to dock · doors opening');
      } else if (c.t < T2) { const u = ease((c.t - T1) / (T2 - T1)); s.position.set(0, RING_R, 110 - 10 * u); c.doors?.userData.setOpen?.(u < 0.45 ? 1 : 1 - ease((u - 0.45) / 0.55));
        c.look.lerp(cv2.set(0, RING_R, 96), 1 - Math.exp(-dt * 3)); say('Docking');
      } else if (c.t < T3) {
        const u = ease((c.t - T2) / (T3 - T2)); s.position.set(0, RING_R, 100 + 12 * u);
        c.cam.lerp(cv.set(24, RING_R + 12, 144), 1 - Math.exp(-dt * 3)); c.look.lerp(s.position, 1 - Math.exp(-dt * 4)); say('Dock transfer · cargo lift');
      } else if (c.t < T4) {
        const u = ease((c.t - T3) / (T4 - T3)); s.position.set(0, RING_R + (NORTH_HANGAR.y - RING_R) * u, 112);
        c.cam.lerp(cv.copy(s.position).add(cv2.set(22, 10, 28)), 1 - Math.exp(-dt * 3)); c.look.lerp(s.position, 1 - Math.exp(-dt * 4)); say('Cargo lift · descending to North Dock hangar');
      } else {
        const berth = starterBerth(); if (!berth || c.t >= T6) { endArrive(); return; }
        const taxiX = berth.x * ease(Math.min(1, (c.t - T4) / (T5 - T4)));
        const taxiZ = c.t < T5 ? 112 : 112 + (berth.z - 112) * ease((c.t - T5) / (T6 - T5));
        bendPoint(cv.set(taxiX, berth.y, taxiZ), s.position);
        s.rotation.set(0, c.t < T5 ? -Math.PI / 2 : 0, taxiX / RING_R);
        if (s.userData.gear) s.userData.gear.visible = true;
        c.cam.lerp(cv.copy(s.position).add(cv2.set(-10, 8, 15)), 1 - Math.exp(-dt * 3)); c.look.lerp(s.position, 1 - Math.exp(-dt * 4)); say('North Dock · taxiing to bay 1');
      }
    }
    acam.position.copy(c.cam); acam.up.set(0, 1, 0); acam.lookAt(c.look); acam.aspect = innerWidth / innerHeight; acam.updateProjectionMatrix(); acam.updateMatrixWorld();
  }
  function plantBelt(own) {
    const key = [...own.keys()].sort().join('|'); if (key === beltKey) return; beltKey = key;
    let x0 = -1, x1 = 0; for (const k of own.keys()) { const x = +k.split(',')[0]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    placeHangar();
    treesReady.then(() => { if (!treeKinds) return;
      belt.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); belt.clear();
      let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, per = tier === 'low' ? 1 : 2, blk = [], lists = treeKinds.map(() => []);
      for (let x = x0 - 5; x <= x1 + 5; x++) for (let z = BAND.z0; z <= BAND.z1; z++) {
        if (own.has(x + ',' + z) || hangarBox?.cells.has(x + ',' + z)) continue;
        for (let k = 0; k < per; k++) {
          const px = (x + 0.15 + rnd() * 0.7) * CELL, pz = (z + 0.15 + rnd() * 0.7) * CELL;
          if (plantingClearance(px, pz, 1.4)) continue;
          const kind = Math.floor(rnd() * 3), v = treeKinds[kind], h = 6 + rnd() * 5;
          lists[kind].push([px, -0.3, pz, rnd() * 6.3, h / v.userData.h]); blk.push({ c: [px, pz], r: 0.8 });
        }
      }
      lists.forEach((list, kind) => addRingPlantBatches(belt, treeKinds[kind], list, true));
      fillZones(own, x0 - 5, x1 + 5, blk);
      treeBlk = blk;
    });
  }
  // the rest of the ring: land zones that keep the habitat alive (see eco.js)
  const ecoG = new THREE.Group(); S.add(ecoG);
  const ZONE_PLANTS = {
    orchard: [['grass_medium_01', 0.5, 10], ['dandelion_01', 0.4, 2], ['celandine_01', 0.35, 1.5]], farm: [['grass_medium_01', 0.75, 0], ['grass_medium_01', 0.75, 0]], farm2: [['nettle_plant', 0.9, 0], ['grass_medium_01', 0.75, 0]], wetland: [['grass_medium_01', 1.5, 0], ['fern_02', 0.8, 4], ['rock_moss_set_01', 0.8, 1]],
    forest: [['fern_02', 0.9, 6], ['tree_stump_01', 0.6, 0.4], ['boulder_01', 1.4, 0.3], ['rock_moss_set_01', 0.8, 0.5]], pasture: [['shrub_01', 1.2, 1.5], ['shrub_04', 1, 1], ['boulder_01', 1.6, 0.3], ['grass_medium_01', 0.6, 12], ['flower_gazania', 0.45, 1.5]],
    meadow: [['flower_gazania', 0.45, 10], ['dandelion_01', 0.4, 8], ['celandine_01', 0.35, 8], ['periwinkle_plant', 0.4, 6], ['shrub_02', 1, 0.5]],
  };
  let ecoGen = 0;
  function addRingPlantBatches(parent, model, list, shadows = false) {
    if (!model || !list.length) return;
    const arcs = Array.from({ length: 8 }, () => []);
    for (const row of list) {
      const x = ((row[0] % RING_C) + RING_C) % RING_C;
      arcs[Math.min(7, Math.floor(x / RING_C * 8))].push(row);
    }
    for (const arc of arcs) {
      if (!arc.length) continue;
      const batch = ringInstances(model, arc, frameAt, shadows);
      batch.traverse(o => {
        if (!o.isInstancedMesh) return;
        o.computeBoundingSphere(); if (o.boundingSphere) o.boundingSphere.radius += 0.5;
        o.frustumCulled = true;
      });
      parent.add(batch);
    }
  }
  // ---------- crop rows: leaf cards along every furrow so the fields read as cultivated land from across the ring.
  // Each 1.55 m segment is a V of two leaning side cards plus a top card, with painted, alpha-cut leaves.
  const cropTex = (top, tones) => canvasTex(512, top ? 256 : 128, (c, W, H) => {
    let sd = top ? 11 : 5; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < (top ? 1400 : 900); i++) {
      const x = r() * W, y = top ? r() * H : H - Math.pow(r(), 0.7) * H * 0.95, t = top ? 0.5 + r() * 0.5 : 1 - (H - y) / H * 0.55;
      const col = tones[Math.floor(r() * tones.length)];
      c.fillStyle = `rgb(${col.map(v => Math.round(v * (0.55 + 0.45 * t) * (0.85 + r() * 0.3))).join(',')})`;
      c.save(); c.translate(x, y); c.rotate(top ? r() * 6.3 : -Math.PI / 2 + (r() - 0.5) * 1.1);
      c.beginPath(); c.ellipse(0, 0, top ? 7 + r() * 7 : 9 + r() * 10, 2 + r() * 2.5, 0, 0, 7); c.fill(); c.restore(); }
    if (!top) { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)'); c.globalCompositeOperation = 'source-atop'; c.fillStyle = g; c.fillRect(0, 0, W, H); }
  });
  const cropMats = {};
  const cropMat = (key, top, tones) => cropMats[key] || (cropMats[key] = new THREE.MeshStandardMaterial({ map: cropTex(top, tones), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, vertexColors: true }));
  const CROP_GRAIN = { key: 'grain', tones: [[158, 150, 64], [134, 146, 58], [176, 160, 80], [112, 134, 54]] };
  // every farm field grows one named crop, so the farmland reads as fields, not one green blanket
  const CROPS = {
    wheat:    { key: 'wheat', name: 'Wheat', h: 0.95, tones: [[196, 164, 78], [212, 182, 96], [178, 146, 64], [222, 196, 120]] },
    barley:   { key: 'barley', name: 'Barley', h: 0.8, tones: [[204, 190, 128], [188, 172, 108], [216, 202, 146], [170, 160, 98]] },
    corn:     { key: 'corn', name: 'Corn', h: 1.75, tones: [[96, 140, 52], [120, 156, 60], [84, 122, 46], [150, 168, 76]] },
    soy:      { key: 'soy', name: 'Soybeans', h: 0.6, tones: [[70, 128, 52], [92, 150, 60], [58, 110, 46], [112, 160, 72]] },
    lettuce:  { key: 'lettuce', name: 'Lettuce', h: 0.32, tones: [[132, 190, 84], [150, 204, 96], [112, 170, 70], [170, 214, 120]] },
    potatoes: { key: 'potatoes', name: 'Potatoes', h: 0.5, tones: [[62, 104, 50], [78, 118, 58], [52, 92, 44], [96, 132, 66]] },
    beans:    { key: 'beans', name: 'Green beans', h: 1.1, tones: [[72, 134, 60], [88, 146, 66], [60, 116, 50], [110, 156, 80]] },
  };
  const FIELD_CROPS = { farm: ['wheat', 'barley', 'corn', 'wheat'], farm2: ['soy', 'lettuce', 'potatoes', 'beans'] };
  const cropFor = (zn, x, z) => FIELD_CROPS[zn][(((x * 73856093) ^ (z * 19349663)) >>> 0) % 4];
  const CROP_GREENS = { key: 'greens', tones: [[70, 128, 52], [92, 150, 60], [58, 110, 46], [112, 160, 72]] };
  function cropRows(list, kind) {
    const side = [], top = [], L = 1.7, card = new THREE.PlaneGeometry(L, 1, 3, 1).translate(0, 0.5, 0), cap = new THREE.PlaneGeometry(L, 0.95, 3, 1).rotateX(-Math.PI / 2), col = new THREE.Color();
    const tint = (g, k) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); col.setScalar(k).toArray(a, 0); for (let i = 1; i < n; i++) a.set(a.subarray(0, 3), i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    for (const [x, z, h, k] of list) {
      for (const lean of [-0.42, 0.42]) side.push(tint(card.clone().scale(1, h * 0.8, 1).rotateX(lean).translate(x + 0.78, 0, z), k));
      top.push(tint(cap.clone().translate(x + 0.78, h * 0.62, z), k));
    }
    const g = new THREE.Group();
    for (const [geos, isTop] of [[side, false], [top, true]]) { if (!geos.length) continue; const m = new THREE.Mesh(mergeGeometries(geos), cropMat(kind.key + isTop, isTop, kind.tones)); m.receiveShadow = true; m.castShadow = false; m.userData.noOcc = true; g.add(m); }
    card.dispose(); cap.dispose(); return g;
  }
  // fenced fields: a weathered post-and-rail fence round every field with a gate onto the track, and a painted sign
  // at the gate naming the crop. Fence bays are instanced; the signs are merged per crop.
  let fenceBay = null, fencePost = null;
  function makeFence() {
    const wood = pbr('white_oak_veneer', 1, { color: 0x8c7458 }), bay = new THREE.Group(), B = 13.5 / 7;
    const post = mergeGeometries([new RoundedBoxGeometry(0.13, 1.2, 0.13, 2, 0.02).translate(0, 0.6, 0), new THREE.ConeGeometry(0.1, 0.07, 4).rotateY(Math.PI / 4).translate(0, 1.235, 0)].map(g => g.toNonIndexed()));
    bay.add(new THREE.Mesh(post, wood));
    for (const y of [0.48, 0.96]) bay.add(new THREE.Mesh(new RoundedBoxGeometry(B, 0.11, 0.05, 2, 0.015).translate(B / 2, y, 0.08), wood));
    fencePost = new THREE.Group(); fencePost.add(new THREE.Mesh(post, wood));
    return bay;
  }
  const signMats = {};
  function farmFields(fields, blk) {
    fenceBay = fenceBay || makeFence();
    const H = 6.75, n = 7, step = 2 * H / n, bays = [], posts = [], signs = {};
    for (const [cx, cz, ck] of fields) {
      // four sides; the side facing the ring's middle keeps a gate in its centre bay
      const gateSide = cz > 0 ? 0 : 2;
      for (let side = 0; side < 4; side++) {
        const a = side * Math.PI / 2, dx = Math.cos(a), dz = Math.sin(a), ox = dz, oz = -dx;
        const sx = cx - dx * H + ox * H, sz = cz - dz * H + oz * H;
        for (let i = 0; i < n; i++) {
          const px = sx + dx * i * step, pz = sz + dz * i * step;
          if (side === gateSide && i === (n - 1) / 2) { posts.push([px, 0, pz, 0, 1]); continue; }
          bays.push([px, 0, pz, -a, 1]);
        }
      }
      // the sign beside the gate, facing the track
      const out = cz > 0 ? -1 : 1, sgx = cx + 2.2, sgz = cz + out * (H + 0.75);
      (signs[ck] = signs[ck] || []).push([sgx, sgz, out > 0 ? 0 : Math.PI]);
      blk.push({ c: [sgx, sgz], r: 0.35 });
    }
    for (const [cx, cz] of fields) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) posts.push([cx + u * H, 0, cz + v * H, 0, 1]);
    addRingPlantBatches(ecoG, fenceBay, bays, true);
    addRingPlantBatches(ecoG, fencePost, posts, true);
    const wood = pbr('white_oak_veneer', 1, { color: 0x7a644c });
    for (const ck in signs) {
      const C = CROPS[ck];
      const mat = signMats[ck] || (signMats[ck] = new THREE.MeshStandardMaterial({ roughness: 0.8, alphaTest: 0.5, map: svgTex('farm-' + ({ soy: 'soybeans', beans: 'green-beans' }[ck] || ck), 1040, 520, (c, W, Hh) => {
        c.fillStyle = '#e9dfc6'; c.fillRect(0, 0, W, Hh); c.strokeStyle = '#5a4630'; c.lineWidth = 14; c.strokeRect(7, 7, W - 14, Hh - 14);
        const t = C.tones[1]; c.fillStyle = 'rgb(' + t.join(',') + ')'; c.beginPath(); c.ellipse(74, Hh / 2, 32, 50, -0.5, 0, 7); c.fill();
        c.fillStyle = '#3b2e20'; c.font = '800 80px Georgia, serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(C.name, 128, Hh / 2 - 22);
        c.font = '500 38px Georgia, serif'; c.fillStyle = '#6b5638'; c.fillText('Tribe farm field', 130, Hh / 2 + 50); }) }));
      const boards = [], legs = [];
      for (const [x, z, r] of signs[ck]) {
        boards.push(new THREE.PlaneGeometry(1.3, 0.65).translate(0, 1.35, 0.045).rotateY(r).translate(x, 0, z));
        boards.push(new THREE.PlaneGeometry(1.3, 0.65).rotateY(Math.PI).translate(0, 1.35, -0.045).rotateY(r).translate(x, 0, z));
        legs.push(new THREE.BoxGeometry(1.4, 0.75, 0.07).translate(0, 1.35, 0).rotateY(r).translate(x, 0, z));
        for (const sx of [-0.6, 0.6]) legs.push(new THREE.BoxGeometry(0.09, 1.7, 0.09).translate(sx, 0.85, 0).rotateY(r).translate(x, 0, z));
      }
      const b = new THREE.Mesh(mergeGeometries(boards), mat); b.userData.noOcc = true; ecoG.add(b);
      const l = new THREE.Mesh(mergeGeometries(legs), wood); l.castShadow = true; l.receiveShadow = true; l.userData.noOcc = true; ecoG.add(l);
    }
  }
  async function fillZones(own, bx0, bx1, blk) {
    const gen = ++ecoGen; let sd = 77; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const plots = {}, lists = {}, trees = [[], [], [], []], ponds = [], crops = {}, fields = [];
    // the Seed Ark garden sits on the first open land past the city's park belt
    let ax = bx1 + 1; while (ax < bx1 + 14 && (!HILLY.has(zoneAt(ax, CELL, RING_C)) || !HILLY.has(zoneAt(ax + 1, CELL, RING_C)) || [-1, 0, 1].some(i => [-1, 0, 1].some(j => builtAt((ax + 1) * CELL + i * 12, j * 12))))) ax++;
    ark = { x: (ax + 1) * CELL, z: 0, cells: new Set([ax + ',-1', ax + ',0', (ax + 1) + ',-1', (ax + 1) + ',0']) };
    buildHills(bx0, bx1); buildArk();
    const add = (n, v) => { if (!plantingClearance(v[0], v[2], 0.6)) (lists[n] = lists[n] || []).push(v); };
    for (let x = -XC - 1; x <= XC; x++) {
      if (x >= bx0 && x <= bx1) continue; const zn = zoneAt(x, CELL, RING_C); if (!zn) continue;
      for (let z = BAND.z0; z <= BAND.z1; z++) {
        if (own.has(x + ',' + z)) continue;
        const cx = (x + 0.5) * CELL, cz = (z + 0.5) * CELL, Z = ZONES[zn];
        if (zn === 'farm' || zn === 'farm2') { (plots.track = plots.track || []).push(plotGeometry(cx, cz, CELL, 4, 0.01, 4)); (plots[zn] = plots[zn] || []).push(plotGeometry(cx, cz, 13.6, Z.ground[1], 0.025, 4)); }
        else { const g = plotGeometry(cx, cz, CELL, Z.ground[1], 0.01, HILLY.has(zn) ? 8 : 4), P = g.attributes.position; if (HILLY.has(zn)) for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) + hillAt(P.getX(i), P.getZ(i))); (plots[zn] = plots[zn] || []).push(g); }
        if (ark.cells.has(x + ',' + z)) continue;
        const P = (u, v) => [cx + u, 0, cz + v];
        if (zn === 'orchard') for (const [a, b] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) { const p = P(a + rnd() - 0.5, b + rnd() - 0.5); if (plantingClearance(p[0], p[2], 1.2)) continue; trees[rnd() < 0.5 ? 0 : 2].push([...p, rnd() * 6.3, 4.5 + rnd() * 1.5]); blk.push({ c: [p[0], p[2]], r: 0.6 }); }
        if (zn === 'forest') for (let k = 0; k < 3; k++) { const u = (rnd() * 2 - 1) * 6, v = (rnd() * 2 - 1) * 6; if (plantingClearance(cx + u, cz + v, 1.4)) continue; trees[Math.floor(rnd() * 3)].push([...P(u, v), rnd() * 6.3, 9 + rnd() * 5]); blk.push({ c: [cx + u, cz + v], r: 0.8 }); }
        if (zn === 'farm' || zn === 'farm2') {
          const ck = cropFor(zn, x, z), C = CROPS[ck], rows = C.h > 1.2 ? 5 : C.h < 0.4 ? 9 : 7, gap = 12 / (rows - 1);
          fields.push([cx, cz, ck]);
          for (let r = 0; r < rows; r++) for (let c = 0; c < 8; c++) { const sx = cx - 6.55 + c * 1.55, sz = cz - 6 + r * gap; if (!plantingClearance(sx + 0.78, sz, 0.9)) (crops[ck] = crops[ck] || []).push([sx, sz, C.h * (0.9 + rnd() * 0.2), 0.86 + rnd() * 0.24]); }
        }
        if ((zn === 'farm' || zn === 'farm2') && x % 6 === 0 && z === BAND.z0) { add('wooden_barrels_01', [...P(-6, -7), 0.4, 1]); add('wooden_crate_01', [...P(-4.6, -7.2), 1.1, 1]); add('watering_can_metal_01', [...P(-5.2, -6.2), 2, 1]); }
        if (zn === 'wetland' && !plantingClearance(cx, cz, 6)) { ponds.push([cx, cz]); blk.push({ c: [cx, cz], r: 5 }); for (let k = 0; k < 18; k++) { const a = k / 18 * 6.283 + rnd() * 0.2, d = 5.6 + rnd() * 1.4; add('grass_medium_01', [...P(Math.cos(a) * d, Math.sin(a) * d), rnd() * 6.3, 0.8 + rnd() * 0.5]); } }
        for (const [name, , n] of ZONE_PLANTS[zn]) {
          if (zn === 'farm' || zn === 'farm2' || (zn === 'wetland' && name === 'grass_medium_01')) continue;
          const cnt = Math.floor(n) + (rnd() < n % 1 ? 1 : 0);
          for (let k = 0; k < cnt; k++) { const u = (rnd() * 2 - 1) * 7.2, v = (rnd() * 2 - 1) * 7.2; if ((zn === 'wetland' && Math.hypot(u, v) < 6.2) || plantingClearance(cx + u, cz + v, 1.2)) continue; add(name, [...P(u, v), rnd() * 6.3, 0.8 + rnd() * 0.4]); if (name === 'boulder_01') blk.push({ c: [cx + u, cz + v], r: 0.9 }); }
        }
      }
    }
    const H = { wooden_barrels_01: 1.2, wooden_crate_01: 0.8, watering_can_metal_01: 0.45 }; for (const zn in ZONE_PLANTS) for (const [n, h] of ZONE_PLANTS[zn]) if (!H[n]) H[n] = h;
    H.grass_medium_01 = 0.75;
    for (const n in lists) for (const v of lists[n]) v[1] += hillAt(v[0], v[2]);
    for (const l of trees) for (const v of l) v[1] = hillAt(v[0], v[2]);
    const names = Object.keys(lists), models = await Promise.all(names.map(n => loadModel(n)));
    if (gen !== ecoGen) return;
    while (ecoG.children.length) ecoG.remove(ecoG.children[0]);
    for (const zn in plots) { const geo = mergeGeometries(plots[zn]); if (HILLY.has(zn)) geo.computeVertexNormals(); const m = new THREE.Mesh(geo, zn === 'track' ? pbr('coast_sand_01', 1, { color: 0xa89274 }) : pbr(ZONES[zn].ground[0], 1, ZONES[zn].tint ? { color: ZONES[zn].tint } : {})); m.receiveShadow = true; m.userData.noOcc = true; ecoG.add(m); }
    soundSpots.fields = fields.map(([x, z]) => [x, z]); soundSpots.ponds = ponds.map(([x, z]) => [x, z]);
    if (fields.length) farmFields(fields, blk);
    if (ponds.length) { const m = new THREE.Mesh(mergeGeometries(ponds.map(([x, z]) => new THREE.CircleGeometry(5.2, 40).rotateX(-Math.PI / 2).translate(x, 0.04, z))), M.water); m.userData.noOcc = true; ecoG.add(m); }
    for (const ck in crops) ecoG.add(cropRows(crops[ck], CROPS[ck]));
    queueBatch(ecoG, 3000);
    names.forEach((n, i) => { const m = models[i]; if (m) { const s = H[n] / heightOf(m); addRingPlantBatches(ecoG, m, lists[n].map(([x, y, z, r, f]) => [x, y, z, r, f * s]), n === 'boulder_01'); } });
    if (treeKinds) trees.forEach((l, k) => { if (!l.length) return; const v = treeKinds[k]; addRingPlantBatches(ecoG, v, l.map(([x, y, z, r, h]) => [x, y - 0.3, z, r, h / v.userData.h]), true); });
  }
  let fauna = null;
  const arkG = new THREE.Group(); arkG.name = 'seed-ark'; S.add(arkG); queueBatch(arkG, 6000); queueBatch(arkG, 15000);
  let arkKey = '', arkInteractions = [];
  const ARK_SPECIES = [
    ['dandelion_01', 0.4, 'Dandelion', 'Taraxacum officinale', 'Europe and Asia', 'Every part is food, and its early flowers feed the first bees of the year.'],
    ['flower_gazania', 0.45, 'Treasure flower', 'Gazania rigens', 'Southern Africa', 'Handles drought and closes at night to keep its water.'],
    ['celandine_01', 0.35, 'Lesser celandine', 'Ficaria verna', 'Europe', 'One of the first spring flowers, an early meal for pollinators.'],
    ['periwinkle_plant', 0.4, 'Periwinkle', 'Vinca minor', 'Southern Europe', 'Evergreen ground cover that holds soil on slopes.'],
    ['fern_02', 0.85, 'Fern', 'Polypodiopsida', 'Every continent', 'One of the oldest plant lines on Earth. It spreads by spores, not seeds.'],
    ['nettle_plant', 0.9, 'Stinging nettle', 'Urtica dioica', 'Europe, Asia, Americas', 'Food, fibre for cloth, and the nursery plant for many butterflies.'],
    ['calathea_orbifolia_01', 0.8, 'Calathea', 'Goeppertia orbifolia', 'Bolivia', 'A rainforest floor plant whose leaves fold up at night.'],
    ['pachira_aquatica_01', 1.6, 'Malabar chestnut', 'Pachira aquatica', 'Central and South America', 'A wetland tree with edible nuts.'],
  ];
  function arkPlaque(name, latin, from, color) {
    return canvasTex(384, 192, (g, W, H) => {
      g.fillStyle = '#1b1a16'; g.fillRect(0, 0, W, H); g.fillStyle = color; g.fillRect(0, 0, 8, H);
      g.fillStyle = '#efe8d6'; g.font = '700 34px Inter, system-ui, sans-serif'; g.fillText(name, 28, 58);
      g.fillStyle = '#c9bf9f'; g.font = 'italic 500 22px Georgia, serif'; g.fillText(latin, 28, 96);
      g.fillStyle = 'rgba(239,232,214,.6)'; g.font = '600 15px Inter, system-ui, sans-serif'; g.fillText('FROM EARTH · ' + from.toUpperCase(), 28, 146);
    });
  }
  function buildArk() {
    const key = ark.x + ',' + ark.z; if (key === arkKey) return; arkKey = key;
    arkG.traverse(o => { if (o.isMesh) { if (o.userData.ownMat) { o.material.map?.dispose(); o.material.dispose(); } if (o.userData.ownGeo) o.geometry.dispose(); } }); arkG.clear();
    arkG.position.set(ark.x, 0, ark.z); arkInteractions = [];
    const ring = new THREE.Mesh(new THREE.RingGeometry(5.6, 7.4, 64).rotateX(-Math.PI / 2), pbr('hexagonal_concrete_paving', 1, { color: 0xc8c0ad }));
    ring.position.y = 0.03; ring.userData.noOcc = true; ring.userData.ownGeo = true; ring.receiveShadow = true; arkG.add(ring);
    for (let k = 0; k < 4; k++) { const sp = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 6.2).rotateX(-Math.PI / 2).translate(0, 0.031, 10.5).rotateY(k * Math.PI / 2), ring.material); sp.userData.noOcc = true; sp.userData.ownGeo = true; arkG.add(sp); }
    const N = ARK_SPECIES.length, cols = ['#8CC36A', '#F2C06B', '#E8D35A', '#A7B7FF', '#6FB58A', '#C9A46A', '#4FD1C5', '#E07A5F'];
    loadModel('planter_box_03').then(box => ARK_SPECIES.forEach(([model, h, name, latin, from, note], i) => {
      const a = (i + 0.5) / N * Math.PI * 2, x = Math.cos(a) * 9.2, z = Math.sin(a) * 9.2, bed = new THREE.Group();
      bed.position.set(x, 0, z); bed.rotation.y = Math.atan2(-x, -z); arkG.add(bed);
      const top = box ? 0.62 : 0; if (box) { const b = box.clone(); b.scale.setScalar(0.62 / heightOf(box)); bed.add(b); }
      loadModel(model).then(m => { if (!m) return; const sc = h / heightOf(m); for (let k = 0; k < 3; k++) { const o = m.clone(); o.scale.setScalar(sc * (0.85 + k * 0.12)); o.position.set((k - 1) * 0.5, top - 0.08, (k % 2) * 0.16 - 0.08); o.rotation.y = k * 2.1 + i; o.traverse(n => { if (n.isMesh) n.userData.noOcc = true; }); bed.add(o); } });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.36), new THREE.MeshBasicMaterial({ map: arkPlaque(name, latin, from, cols[i]), toneMapped: false }));
      pl.position.set(0, 0.72, 1.05); pl.rotation.x = -0.55; bed.add(mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.6, 8).translate(0, 0.3, 0), ST.frame, 0, 0, 1.0, false)); pl.userData.ownMat = true; pl.userData.ownGeo = true; pl.userData.noOcc = true; bed.add(pl);
      arkInteractions.push({ kind: 'trade', icon: 'book', x: ark.x + Math.cos(a) * 7.7, z: ark.z + Math.sin(a) * 7.7, y: 0, radius: 1.6, label: 'Read: ' + name, message: `${name} (${latin}), from ${from}. ${note}` });
    }));
    // the ark's sign: what the garden is for
    const tex = canvasTex(512, 640, (g, W, H) => {
      g.fillStyle = '#14130f'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(239,232,214,.25)'; g.lineWidth = 3; g.strokeRect(14, 14, W - 28, H - 28);
      g.fillStyle = '#8CC36A'; g.fillRect(40, 64, 90, 5);
      g.fillStyle = '#efe8d6'; g.font = '800 58px Inter, system-ui, sans-serif'; g.fillText('SEED ARK', 40, 140);
      g.fillStyle = '#d7cfb9'; g.font = '500 26px Inter, system-ui, sans-serif';
      ['Plants carried here from Earth.', 'We grow them, save their seed,', 'and carry them on to the', 'next world this station reaches.'].forEach((t, i) => g.fillText(t, 40, 210 + i * 40));
      g.fillStyle = 'rgba(239,232,214,.55)'; g.font = '600 18px Inter, system-ui, sans-serif';
      ['8 species growing now', 'Seeds banked every harvest', 'Pollinators: butterflies and bees'].forEach((t, i) => g.fillText('·  ' + t, 40, 420 + i * 36));
    });
    const sign = new THREE.Group(), face = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    sign.add(mesh(RB(2.3, 2.85, 0.16, 0.05), ST.hullDark, 0, 2.6, 0, false));
    for (const sd of [1, -1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.62), face); f.position.set(0, 2.6, sd * 0.085); if (sd < 0) f.rotation.y = Math.PI; f.userData.noOcc = true; sign.add(f); }
    for (const sx of [-0.9, 0.9]) sign.add(mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.2, 10).translate(0, 0.6, 0), ST.frame, sx, 0, 0, false));
    sign.rotation.y = Math.PI / 2; arkG.add(sign); sign.children[1].userData.ownMat = true;
    arkInteractions.push({ kind: 'trade', icon: 'info', x: ark.x - 1.4, z: ark.z, y: 0, radius: 2, label: 'Read the Seed Ark sign', message: 'Seed Ark: plants carried from Earth. The station grows them, banks their seed every harvest and carries them on to the next world. Walk the beds and read each plaque.' });
    arkG.traverse(o => { if (o.isMesh) o.userData.noOcc = true; });
  }
  function buildHabitat() {
    // Stanford-torus hub hardware (Astra's hub.js): secondary mirrors spin with the ring; the primary mirror, the
    // fabrication sphere and the docking cap stay still while the ring turns, so they get the stars' rotation instead
    import('./hub.js').then(({ hubKit }) => {
      const k = hubKit(THREE, { RING_R, shellMat: ST.shell, glassMat: M.glass, glow: ST.glow }), fx = k.userData.fixed;
      if (fx) { k.remove(fx); fx.matrixAutoUpdate = false; S.add(fx); hubFixed = fx; }
      habitatG.userData.cut[0].add(k);
    }).catch(e => console.warn('hub', e));
    habitatG = ST.habitat({ grass: pbr('leafy_grass', 1, { color: 0x79a85b }), water: M.water, density: tier === 'low' ? 0.5 : 1, routeClearance }); S.add(habitatG);
    roofSurfaces = createRoofSurfaces((habitatG.userData.homeSites || [])
      .filter(site => [0, 3, 5].includes(site.style))
      .map(site => [site.x, site.roofY + site.h * 0.06, site.z, site.w, site.d]), RING_C);
    habitatG.userData.setDetail?.(tier);
    homeSurfaces = createHomeSurfaces(habitatG.userData.homeSites || [], RING_C);
    roofGardens = createRoofGardens({ THREE, frameAt, sites: habitatG.userData.homeSites || [], lite: tier === 'low' });
    habitatG.userData.cut[1].add(roofGardens.sides[1]); habitatG.add(roofGardens.sides[-1]);
    homeInteriors = createHomeInteriors({ THREE, loadModel, frameAt, sites: habitatG.userData.homeSites || [], tier });
    S.add(homeInteriors.group);
    // every villa garage holds a little solar electric cart, parked nose-out (our own model, see CREDITS.md)
    { const hg = habitatG; loadModel('ev_solar_cart').then(m => { if (!m || hg !== habitatG) return;
      for (const side of [1, -1]) { const list = (hg.userData.homeSites || []).filter(t => t.garage && Math.sign(t.side) === side).map(t => [t.x, t.floorY + 0.01, t.z, side > 0 ? Math.PI : 0, 1]);
        if (list.length) (side > 0 ? hg.userData.cut[1] : hg).add(ringInstances(m, list, frameAt, tier !== 'low')); } }); }
    habitatRoutes = createHabitatRoutes({ THREE, deck: ST.deck, rail: ST.frame, merge }); S.add(habitatRoutes.group);
    waterways = createWaterways({ THREE, frameAt, bendGeometry, canvasTex }); S.add(waterways.group);
    monorail = createMonorail({ THREE, frameAt, canvasTex }); S.add(monorail.group);
    treesReady.then(() => {
      if (!treeKinds) return;
      const spots = habitatG.userData.treeSpots, step = tier === 'low' ? 3 : tier === 'medium' ? 2 : 1;
      const chunks = Array.from({ length: 8 }, () => treeKinds.map(() => []));
      for (let i = 0; i < spots.length; i += step) {
        const kind = i % treeKinds.length, v = treeKinds[kind], h = 5 + (i % 5), [x, y, z] = spots[i];
        if (plantingClearance(x, z, 1.2)) continue;
        const ringX = ((x % RING_C) + RING_C) % RING_C, arc = Math.min(7, Math.floor(ringX / RING_C * 8));
        chunks[arc][kind].push([x, y, z, i, h / v.userData.h]);
      }
      const habitatTrees = new THREE.Group(); habitatTrees.name = 'habitatTrees';
      chunks.forEach((kinds, arc) => kinds.forEach((list, k) => {
        if (!list.length) return;
        const batch = ringInstances(treeKinds[k], list, frameAt, true); batch.name = `habitatTrees-${arc}-${k}`;
        batch.traverse(o => {
          if (!o.isInstancedMesh) return;
          o.computeBoundingSphere(); if (o.boundingSphere) o.boundingSphere.radius += 0.5;
          o.frustumCulled = true;
        });
        habitatTrees.add(batch);
      }));
      valley.add(habitatTrees);
    });
    fauna = createFauna({ THREE, frameAt, surfaceAt, lite: tier === 'low', blocked: (x, z) => shell.pods.some(p => Math.hypot(x - p.x, z - p.z) < p.r + 0.8) }); S.add(fauna.group);
    plantTerraces(); if (homesArgs) setHomes(...homesArgs);
  }
  // roof gardens and terrace planting: real CC0 shrubs, grasses and flowers, instanced and bent onto the ring
  async function plantTerraces() {
    const edges = habitatG.userData.terraceSpots || [], lite = tier === 'low';
    const names = ['shrub_01', 'shrub_02', 'grass_medium_01', 'flower_gazania'], H = [1, 0.9, 0.55, 0.4];
    const lists = names.map(() => []), trees = [[], [], []]; let sd = 31; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (const [x, y, z, kind] of edges) {
      if (plantingClearance(x, z, kind === 'tree' ? 1.2 : 0.6)) continue;
      if (kind === 'tree') { if (treeKinds) trees[Math.floor(rnd() * 3)].push([x, y - 0.2, z + (z > 0 ? 1.6 : -1.6), rnd() * 6.3, 4 + rnd() * 3]); continue; }
      if (lite && rnd() < 0.5) continue; const i = Math.floor(rnd() * 3); lists[i].push([x + (rnd() - 0.5) * 2, y, z, rnd() * 6.3, 0.8 + rnd() * 0.5]);
    }
    const models = await Promise.all(names.map(n => loadModel(n)));
    const flowerRows = [], flower = models[3];
    if (flower) {
      const size = new THREE.Box3().setFromObject(flower).getSize(new THREE.Vector3()), radius = Math.hypot(size.x, size.z) / 2;
      for (const pocket of roofGardens?.plan.flowers || []) {
        const scale = Math.min(0.18 / Math.max(size.y, 0.001), pocket.maxRadius / Math.max(radius, 0.001)) * pocket.scale;
        flowerRows.push([pocket.x, pocket.y, pocket.z, pocket.rotation, scale]);
      }
    }
    await treesReady;
    // the near-side (+z) terraces hide with the map cutaway, so their plants live in the same group
    for (const side of [1, -1]) {
      const grp = new THREE.Group(); grp.userData.ringNative = true; const f = l => l.filter(v => Math.sign(v[2]) === side);
      names.forEach((n, i) => { const m = models[i], l = f(lists[i]); if (m && l.length) addRingPlantBatches(grp, m, l.map(([x, y, z, r, k]) => [x, y, z, r, k * H[i] / heightOf(m)])); });
      if (flower) addRingPlantBatches(grp, flower, f(flowerRows));
      if (treeKinds) trees.forEach((t, k) => { const l = f(t); if (l.length) addRingPlantBatches(grp, treeKinds[k], l.map(([x, y, z, r, h]) => [x, y, z, r, h / treeKinds[k].userData.h]), true); });
      (side > 0 ? habitatG.userData.cut[1] : habitatG).add(grp);
    }
  }
  // terrace homes market: a glowing marker over each home's roof. Gold = for sale, pale = owned, your colour = yours.
  const HOME_CAT = homesCatalog(); let homeMarks = [];
  let homesArgs = null;
  function setHomes(list, myColor) {
    homesArgs = [list, myColor]; if (!habitatG) return; for (const m of homeMarks) m.parent?.remove(m); homeMarks = [];
    const by = new Map((list || []).map(h => [h.id, h])), geo = new THREE.OctahedronGeometry(0.7, 0), mat = new THREE.MeshBasicMaterial({ toneMapped: false });
    const F = new THREE.Matrix4(), T = new THREE.Matrix4(), C = new THREE.Color();
    for (const side of [1, -1]) {
      const cat = HOME_CAT.filter(h => h.side === side), im = new THREE.InstancedMesh(geo, mat, cat.length);
      cat.forEach((h, i) => { const st = by.get(h.id), mine = st?.mine, s = mine ? 1.8 : 1;
        im.setMatrixAt(i, frameAt(h.x, F).multiply(T.compose(new THREE.Vector3(h.x, h.h + 5.2, h.z), new THREE.Quaternion(), new THREE.Vector3(s * 0.7, s * 1.3, s * 0.7))));
        im.setColorAt(i, C.set(mine ? (myColor || '#72C6BD') : st?.owner ? '#dfe6ee' : '#F2C06B').multiplyScalar(mine ? 3 : 2)); });
      im.userData.ringNative = true; im.frustumCulled = false; im.userData.noOcc = true;
      (side > 0 ? habitatG.userData.cut[1] : habitatG).add(im); homeMarks.push(im);
    }
  }
  let groundRoads = null;
  const DOORS4 = [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
  function rebuildIsland() {
    if (!habitatG) buildHabitat();
    const P = pods(), own = new Map();
    P.forEach((p, i) => p.cells.forEach(([x, z]) => own.set(x + ',' + z, i))); FOOD.cells.forEach(k => own.set(k, -1)); PARK.cells.forEach(k => own.set(k, -1));
    futureExcluded = new Set(FUTURE_PLOTS.filter(site => waterwayClearance(site.x, site.z, Math.hypot(site.w, site.d) / 2) || P.some(p => {
      const dx = Math.abs(((site.x - p.x + RING_C / 2) % RING_C + RING_C) % RING_C - RING_C / 2);
      return Math.hypot(Math.max(0, dx - site.w / 2), Math.max(0, Math.abs(site.z - p.z) - site.d / 2)) < p.r + 0.5;
    })).map(site => site.id));
    const nextFutureKey = [...futureExcluded].sort().join('|');
    if (!futurePlots || nextFutureKey !== futureKey) {
      if (futurePlots) { S.remove(futurePlots.group); futurePlots.dispose(); }
      futurePlots = createFuturePlots({ THREE, ST, canvasTex, merge, frameAt, excludedPlots: futureExcluded }); S.add(futurePlots.group); futureKey = nextFutureKey;
    }
    plantBelt(own);
    if (groundRoads) { S.remove(groundRoads.group); groundRoads.dispose(); }
    groundRoads = createRoads(THREE, { rooms: [...rooms.values()].map(r => ({ ...r.room, podR: r.group.userData.podR, px: r.group.position.x, pz: r.group.position.z })), lots: [...slots.map(c => ({ x: (c.x + 0.5) * CELL, z: (c.z + 0.5) * CELL, r: POD_R })), { x: FOOD.x, z: FOOD.z, r: 15.2 }, { x: PARK.x, z: PARK.z, r: 15.2 }], roomRadius: POD_R, centerDoors: CEN_DOORS,
      routes: [[[-32, 0], [-32, 48], [-34, 48]]] }); S.add(groundRoads.group);
    // every pod is a glass building on open land: its wall is a ring of blockers with a gap at each door
    const segs = [];
    P.forEach(p => {
      const N = p.r > 10 ? 128 : 64, R0 = p.r - 0.15, doors = p.dome?.userData.doors?.map(d => d.a) || DOORS4, half = p.r > 10 ? 0.118 : 0.215;
      for (let k = 0; k < N; k++) {
        const a0 = k * Math.PI * 2 / N, a1 = (k + 1) * Math.PI * 2 / N, am = (a0 + a1) / 2;
        if (doors.some(d => Math.abs(Math.atan2(Math.sin(am - d), Math.cos(am - d))) < half + 0.02)) continue;
        segs.push({ s: [p.x + Math.cos(a0) * R0, p.z + Math.sin(a0) * R0, p.x + Math.cos(a1) * R0, p.z + Math.sin(a1) * R0], r: 0.3 });
      }
      for (const d of p.dome?.userData.doors || []) d.mesh.visible = false; // the doors stand open
    });
    stationBlk = segs;
    shell = { pods: P.map(p => ({ x: p.x, z: p.z, r: p.r, h: p.r * (p.r > 10 ? 1.42 : 0.95), wallH: p.wallH || 4.4 })), tubes: [] };
  }

  // ---------- helpers
  const mesh = (geo, mat, x = 0, y = 0, z = 0, cast = true) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; return o; };
  const lineMat = new THREE.LineBasicMaterial({ color: 0x3b4654, transparent: true, opacity: 0.35 });
  const lineGold = new THREE.LineBasicMaterial({ color: PAL.signs });
  function outline(size) {
    const h = size / 2, p = [];
    const sq = y => [[-h, y, -h], [h, y, -h], [h, y, -h], [h, y, h], [h, y, h], [-h, y, h], [-h, y, h], [-h, y, -h]];
    for (const v of [...sq(0.02), ...sq(-1), [h, 0.02, h], [h, -1, h], [-h, 0.02, h], [-h, -1, h], [h, 0.02, -h], [h, -1, -h]]) p.push(...v);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    return new THREE.LineSegments(g, lineMat);
  }
  function slab(size, floorMat, round) {
    const g = new THREE.Group();
    g.add(mesh(boxUV(new RoundedBoxGeometry(size - 0.06, 1, size - 0.06, 2, 0.08)), M.slab, 0, -0.5, 0, false));
    if (round) g.add(mesh(boxUV(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), size / 8), ST.deck, 0, 0.002, 0, false));
    const f = mesh(round ? new THREE.CircleGeometry(round, 96).rotateX(-Math.PI / 2) : new THREE.PlaneGeometry(size - 0.3, size - 0.3).rotateX(-Math.PI / 2), floorMat, 0, 0.016, 0, false);
    g.add(f); const ol = outline(size); g.add(ol); g.userData.outline = ol; g.userData.floor = f;
    return g;
  }

  // ---------- animated canvas screens (the motion bonus: no models, just drawing)
  const screens = new Set();
  function wrap(g, t, x, y, w, lh, max) { let l = '', n = 0; for (const word of String(t).split(' ')) { const tt = l ? l + ' ' + word : word; if (g.measureText(tt).width > w && l) { g.fillText(l, x, y + n * lh); n++; l = word; if (n >= max) return; } else l = tt; } if (n < max) g.fillText(l, x, y + n * lh); }
  function screen(kind, room, text, w = 512, h = 288) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: false, transparent: kind === 'neon' });
    const s = { kind, room, text, c, g: c.getContext('2d'), t, mat, seed: Math.random() * 10, logo: null, alive: true };
    if (room?.logo && kind === 'main') { const im = new Image(); im.onload = () => s.logo = im; im.src = room.logo; }
    screens.add(s); drawScreen(s, 0); return s;
  }
  function drawScreen(s, time) {
    const { g, c } = s, W = c.width, H = c.height, r = s.room || {}, acc = r.colors?.accent || PAL.screens, pri = r.colors?.primary || PAL.signs;
    const tt = time + s.seed;
    if (s.kind === 'onair') {
      g.clearRect(0, 0, W, H); g.fillStyle = '#120708'; g.fillRect(0, 0, W, H);
      const on = 0.55 + 0.45 * Math.sin(tt * 3.2) ** 2;
      g.strokeStyle = `rgba(255,70,70,${0.35 + 0.5 * on})`; g.lineWidth = 6; g.strokeRect(10, 10, W - 20, H - 20);
      g.font = `800 ${H * 0.52}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = '#ff3030'; g.shadowBlur = 30 * on; g.fillStyle = `rgba(255,${80 + 60 * on},${80 + 40 * on},${0.45 + 0.55 * on})`;
      g.fillText(s.text || 'ON AIR', W / 2, H / 2 + 4); g.shadowBlur = 0;
    } else if (s.kind === 'play') {
      g.fillStyle = '#0d1016'; g.fillRect(0, 0, W, H);
      const p = 0.75 + 0.25 * Math.sin(tt * 2);
      g.fillStyle = PAL.signs; g.globalAlpha = p; g.beginPath(); g.roundRect(W * 0.08, H * 0.1, W * 0.84, H * 0.8, 40); g.fill(); g.globalAlpha = 1;
      g.fillStyle = '#10151D'; g.beginPath(); g.moveTo(W * 0.42, H * 0.3); g.lineTo(W * 0.64, H * 0.5); g.lineTo(W * 0.42, H * 0.7); g.closePath(); g.fill();
    } else if (s.kind === 'neon') {
      g.clearRect(0, 0, W, H);
      const f = 0.85 + 0.15 * Math.sin(tt * 9) * Math.sin(tt * 2.3);
      g.font = `700 ${Math.min(H * 0.5, (W * 1.6) / Math.max(4, (s.text || '').length))}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = pri; g.shadowBlur = 28; g.fillStyle = pri; g.globalAlpha = f; g.fillText(s.text, W / 2, H / 2);
      g.shadowBlur = 8; g.fillStyle = '#fff8e8'; g.fillText(s.text, W / 2, H / 2); g.globalAlpha = 1; g.shadowBlur = 0;
    } else { // 'main' mainframe screen and 'signal' screens
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0d1a1f'); bg.addColorStop(1, '#060b0e'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(114,198,189,.08)'; g.lineWidth = 1;
      for (let x = 0; x < W; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let y = 0; y < H; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      const main = s.kind === 'main';
      if (main) {
        if (s.logo) { const k = 84 / Math.max(s.logo.width, s.logo.height); g.drawImage(s.logo, 28, 26, s.logo.width * k, s.logo.height * k); }
        else drawIcon(g, r.icon || 'spark', 30, 28, 78, acc, 1.6);
        g.fillStyle = PAL.outline; g.font = '700 34px Inter, system-ui, sans-serif'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
        g.fillText((r.name || '').slice(0, 20), 130, 62);
        g.fillStyle = 'rgba(244,241,233,.66)'; g.font = '400 19px Inter, system-ui, sans-serif'; wrap(g, r.screen || r.tagline || '', 130, 92, W - 160, 24, 2);
      } else {
        g.fillStyle = PAL.outline; g.font = '700 30px Inter, system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        g.fillText(String(s.text || r.screen || r.name || '').slice(0, 26), 26, 52);
      }
      // the signal: a trace drawn across the screen, its head sweeping left to right
      const y0 = main ? H * 0.72 : H * 0.62, amp = H * (main ? 0.11 : 0.15), head = ((tt * 0.35) % 1.25) * W;
      g.lineWidth = 3; g.lineCap = 'round';
      for (let pass = 0; pass < 2; pass++) {
        g.beginPath();
        for (let x = 0; x <= Math.min(head, W); x += 4) {
          const u = x / W, y = y0 - amp * (Math.sin(u * 18 + tt * 2) * 0.55 + Math.sin(u * 47 - tt * 3) * 0.25 + (Math.abs(((u * 6 + 0.5) % 1) - 0.5) < 0.04 ? 1.4 : 0) * Math.sin(u * 140));
          x ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.strokeStyle = pass ? acc : 'rgba(114,198,189,.25)'; g.shadowColor = acc; g.shadowBlur = pass ? 10 : 0; g.lineWidth = pass ? 3 : 9; g.stroke();
      }
      g.shadowBlur = 0;
      const live = 0.5 + 0.5 * Math.sin(tt * 4);
      g.fillStyle = `rgba(242,192,107,${0.4 + 0.6 * live})`; g.beginPath(); g.arc(W - 70, 34, 7, 0, 7); g.fill();
      g.font = '700 16px Inter, system-ui, sans-serif'; g.fillStyle = PAL.signs; g.textAlign = 'left'; g.fillText(main ? 'OPEN' : 'LIVE', W - 56, 40);
      if (main) { g.fillStyle = 'rgba(244,241,233,.5)'; g.font = '600 15px Inter, system-ui, sans-serif'; g.fillText('TAP TO OPEN PROFILE', 30, H - 22); }
    }
    s.t.needsUpdate = true;
  }

  // ---------- procedural pieces (signs, camera, screens, mainframe)
  const RB = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
  const face = (w, h, mat, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.z = z; return m; };
  const BUILD = {
    screen(room, p) {
      const g = new THREE.Group(), s = screen('signal', room, p.text);
      g.add(mesh(RB(2.5, 1.5, 0.12), M.black, 0, 1.75, 0)); g.add(at(face(2.36, 1.33, s.mat, 0.065), 0, 1.75, 0.065));
      g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.05, 12), M.steel, 0, 0.55, -0.05), mesh(RB(0.9, 0.05, 0.5), M.steel, 0, 0.03, -0.05));
      return g;
    },
    on_air_sign(room, p) {
      const g = new THREE.Group(), s = screen('onair', room, p.text || 'ON AIR', 512, 170);
      g.add(mesh(RB(1.9, 0.66, 0.16), M.black, 0, 2.1, 0)); g.add(at(face(1.8, 0.6, s.mat), 0, 2.1, 0.085));
      for (const x of [-0.7, 0.7]) g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 8), M.steel, x, 0.9, 0));
      return g;
    },
    play_sign(room, p) {
      const g = new THREE.Group(), s = screen('play', room, '', 384, 256);
      g.add(mesh(RB(1.5, 1.0, 0.14), M.black, 0, 1.9, 0)); g.add(at(face(1.42, 0.94, s.mat), 0, 1.9, 0.075));
      g.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.45, 10), M.metal, 0, 0.72, 0), mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.06, 24), M.metal, 0, 0.03, 0));
      return g;
    },
    neon_sign(room, p) {
      const txt = (p.text || room.sign || room.name || '').slice(0, 24), g = new THREE.Group(), s = screen('neon', room, txt, 768, 192);
      g.add(mesh(RB(3.0, 0.9, 0.08), M.black, 0, 2.2, 0)); g.add(at(face(3.0, 0.75, s.mat), 0, 2.2, 0.06));
      for (const x of [-1.2, 1.2]) g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.8, 8), M.metal, x, 0.9, 0));
      return g;
    },
    camera(room) {
      const g = new THREE.Group(), head = new THREE.Group(); head.position.y = 1.55; head.rotation.x = -0.08; g.add(head);
      head.add(mesh(RB(0.38, 0.34, 0.62, 0.05), M.black), mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.34, 24).rotateX(Math.PI / 2), M.metal, 0, 0, 0.45));
      head.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 24).rotateX(Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x0a1830, metalness: 0.2, roughness: 0.05, clearcoat: 1 }), 0, 0, 0.62));
      head.add(mesh(RB(0.26, 0.18, 0.02), M.teal, 0.2, 0.06, -0.12).rotateY(Math.PI / 2));
      const tally = mesh(new THREE.SphereGeometry(0.035, 12, 8), M.red, 0, 0.2, 0.2); head.add(tally); g.userData.tally = tally;
      for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2, leg = mesh(new THREE.CylinderGeometry(0.022, 0.018, 1.6, 8), M.metal); leg.position.set(Math.sin(a) * 0.3, 0.76, Math.cos(a) * 0.3); leg.rotation.set(Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2); g.add(leg); }
      g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), M.steel, 0, 1.38, 0));
      return g;
    },
    logo_stand(room) {
      const g = new THREE.Group();
      g.add(mesh(RB(1.1, 2.3, 0.22, 0.06), M.metal, 0, 1.15, 0));
      const t = canvasTex(256, 512, (cx, W, H) => { cx.fillStyle = '#0d1218'; cx.fillRect(0, 0, W, H); drawIcon(cx, room.icon, 48, 120, 160, room.colors?.primary || PAL.signs, 1.6); cx.fillStyle = PAL.outline; cx.font = '700 30px Inter, system-ui, sans-serif'; cx.textAlign = 'center'; cx.fillText((room.name || '').slice(0, 14), W / 2, 380); });
      const mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
      g.add(at(face(0.98, 1.96, mat), 0, 1.17, 0.115));
      const owned = [t, mat, ...g.children.map(o => o.geometry)]; let disposed = false;
      g.userData.disposeOwned = () => { if (disposed) return; disposed = true; for (const resource of owned) resource.dispose(); };
      if (room.logo) texL.load(room.logo, lt => {
        if (disposed) { lt.dispose(); return; }
        lt.colorSpace = THREE.SRGBColorSpace; const lm = new THREE.MeshBasicMaterial({ map: lt, transparent: true, toneMapped: false });
        const panel = at(face(0.8, 0.8, lm), 0, 1.55, 0.12); owned.push(lt, lm, panel.geometry); g.add(panel);
      });
      return g;
    },
  };
  function mainframe(room) {
    const g = new THREE.Group(), s = screen('main', room, '', 640, 360);
    const cab = mesh(RB(1.3, 2.2, 0.9, 0.05), M.metal, 0, 1.1, 0); g.add(cab);
    const lights = [];
    for (let r = 0; r < 7; r++) for (let c = 0; c < 4; c++) lights.push(new THREE.PlaneGeometry(0.12, 0.05).translate(-0.36 + c * 0.24, 0.45 + r * 0.24, 0.455));
    const lightGeometry = mergeGeometries(lights), lightColors = new THREE.Float32BufferAttribute(new Float32Array(28 * 4 * 3).fill(1), 3);
    for (const geometry of lights) geometry.dispose();
    lightColors.setUsage(THREE.DynamicDrawUsage); lightGeometry.setAttribute('color', lightColors);
    const lightMesh = mesh(lightGeometry, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), 0, 0, 0, false); g.add(lightMesh);
    g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 10), M.steel, 0, 2.6, -0.1));
    const panel = new THREE.Group(); panel.position.y = 3.45; panel.rotation.x = -0.12; g.add(panel);
    panel.add(mesh(RB(2.9, 1.7, 0.14), M.black));
    const sm = face(2.76, 1.55, s.mat, 0.075); panel.add(sm);
    g.userData.lights = lightColors; g.userData.lightMesh = lightMesh; g.userData.hits = [cab, sm];
    return g;
  }
  async function prop(room, p) {
    let content;
    if (BUILD[p.type]) content = BUILD[p.type](room, p);
    else if (MODEL[p.type]) {
      const src = await loadModel(MODEL[p.type]); if (!src) return null; content = src.clone();
      // The street-seating download includes spare connectors and a second module.
      // Use its assembled bench, keeping those loose kit parts out of the room.
      if (p.type === 'bench') for (const part of [...content.children]) {
        if (part.name.startsWith('connector_') || ['seat_bench', 'suspended_support_02'].includes(part.name)) content.remove(part);
      }
      if (p.type === 'crate') for (const part of [...content.children]) { if (!part.name.endsWith('_a')) content.remove(part); }
      if (p.type === 'plant_large') for (const part of [...content.children]) { if (!part.name.endsWith('_d')) content.remove(part); }
    }
    else return null;
    // Model pivots are not floor contacts. Centre the actual geometry and ground
    // its lowest point before applying the room's rotation, scale and placement.
    const raw = new THREE.Box3().setFromObject(content), o = new THREE.Group();
    content.position.x -= (raw.min.x + raw.max.x) / 2;
    content.position.y -= raw.min.y;
    content.position.z -= (raw.min.z + raw.max.z) / 2;
    o.add(content); o.userData.tally = content.userData.tally;
    o.scale.setScalar(clamp(p.scale || 1, 0.8, 1.25) * PROP_K);
    const height = (raw.max.y - raw.min.y) * o.scale.y, wide = Math.max(raw.max.x - raw.min.x, raw.max.z - raw.min.z) * o.scale.x, cap = PROP_MAX[p.type];
    const fit = Math.min(1, 3.2 / height, cap ? cap[0] / wide : 1, cap ? cap[1] / height : 1);
    if (fit < 1) o.scale.multiplyScalar(fit);
    const size = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    Object.assign(o.userData, { type: p.type, source: p, halfX: size.x / 2, halfZ: size.z / 2, height: size.y });
    o.position.set(clamp(p.x, -7, 7), 0.018, clamp(p.z, -7, 7));
    o.rotation.y = (p.rot || 0) * Math.PI / 180;
    return o;
  }

  function findSupports(items) {
    const supports = new Map();
    for (const item of items) {
      if (!ON_TOP.has(item.userData.type)) continue;
      const p = item.userData.source;
      let support = null, best = 2.2;
      for (const candidate of items) {
        if (!SURFACES.has(candidate.userData.type)) continue;
        const s = candidate.userData.source, distance = Math.hypot(p.x - s.x, p.z - s.z);
        if (distance < best) { best = distance; support = candidate; }
      }
      if (support) supports.set(item, support);
    }
    return supports;
  }
  function placeTabletop(supports) {
    for (const [item, support] of supports) {
      const p = item.userData.source;
      const s = support.userData.source, a = support.rotation.y, c = Math.cos(a), sn = Math.sin(a);
      const relative = item.rotation.y - a, rc = Math.abs(Math.cos(relative)), rs = Math.abs(Math.sin(relative));
      const hx = support.userData.halfX * support.userData.layoutScale, hz = support.userData.halfZ * support.userData.layoutScale;
      const ix = item.userData.halfX * rc + item.userData.halfZ * rs, iz = item.userData.halfX * rs + item.userData.halfZ * rc;
      const shrink = Math.min(1, hx * 0.85 / Math.max(ix, 0.01), hz * 0.85 / Math.max(iz, 0.01));
      item.scale.multiplyScalar(shrink);
      const lx = clamp(c * (p.x - s.x) - sn * (p.z - s.z), -hx + ix * shrink + 0.02, hx - ix * shrink - 0.02);
      const lz = clamp(sn * (p.x - s.x) + c * (p.z - s.z), -hz + iz * shrink + 0.02, hz - iz * shrink - 0.02);
      item.position.set(support.position.x + c * lx + sn * lz, support.position.y + support.userData.height * support.userData.layoutScale + 0.012, support.position.z - sn * lx + c * lz);
      item.userData.supportId = support.userData.layoutId;
    }
  }

  // ---------- rooms
  const rooms = new Map(); // slug -> {room, group, hits:[], tile}
  const roomAppearance = ({ votes, my_vote, ...room }) => JSON.stringify({ ...room, tiles: Math.max(1, votes?.tiles || 1) });
  const pickables = [];
  const cellCenter = c => new THREE.Vector3((c.x + 0.5) * CELL, 0, (c.z + 0.5) * CELL);
  const camUp = () => new THREE.Vector3(0, 1, 0).sub(DIR.clone().multiplyScalar(DIR.y)).normalize();

  // each room keeps one building family; new rooms take a family nobody is using yet while any is free
  const reservedStyles = Object.entries({ colateral: 'pleat', breezedeploy: 'spire', tommyyipxyz: 'wave', vital: 'canopy', dollarvibeclub: 'halo', 'b2g-pomodoro': 'petal', novafront: 'tilt', 'hey-quad': 'ring', 'yiplabs-be': 'terrace', vestige: 'swell' }).map(([slug, name]) => [slug, ST.pod.STYLES.indexOf(name)]);
  const styleOf = new Map(reservedStyles);
  function pickStyle(slug) {
    if (styleOf.has(slug)) return styleOf.get(slug);
    const N = ST.pod.STYLES.length, used = new Map(); for (const v of styleOf.values()) used.set(v, (used.get(v) || 0) + 1);
    const least = Math.min(...Array.from({ length: N }, (_, i) => used.get(i) || 0));
    const h = hash(slug); let pick = h % N; for (let i = 0; i < N; i++) { const s = (h + i) % N; if ((used.get(s) || 0) === least) { pick = s; break; } }
    styleOf.set(slug, pick); return pick;
  }
  // the yard outside each dome shows what the business does (see eco.js)
  const PLANTS = {
    crops: [['grass_medium_01', 0.75], ['nettle_plant', 0.9]], flowers: [['flower_gazania', 0.4], ['dandelion_01', 0.35], ['celandine_01', 0.3], ['periwinkle_plant', 0.35]],
    shrubs: [['shrub_01', 1.1], ['shrub_02', 1], ['grass_medium_01', 0.6]], ruins: [['rock_moss_set_01', 0.7], ['fern_02', 0.8], ['grass_medium_01', 0.5]],
  };
  function yard(room, group, blk, R = POD_R) {
    const sec = SECTORS[sectorOf(room)], hs = hash(room.slug), PH = plotHalf(R), cor = PH - 0.85; group.userData.sector = sec.label;
    // the yard is a soft, uneven blob round the building (kept inside its lot), edged with low stones except where paths leave
    const [ox, oz] = group.userData.offset || [0, 0], ph1 = (hs % 628) / 100, ph2 = ((hs >>> 10) % 628) / 100;
    const blobR = a => R + 1.4 + 0.75 * Math.sin(a * 2 + ph1) + 0.45 * Math.sin(a * 3 + ph2) + 0.25 * Math.sin(a * 5 + ph1 * 2);
    const inLot = (x, z) => [Math.max(-CELL / 2 + 0.35 - ox, Math.min(CELL / 2 - 0.35 - ox, x)), Math.max(-CELL / 2 + 0.35 - oz, Math.min(CELL / 2 - 0.35 - oz, z))];
    const edge = Array.from({ length: 96 }, (_, i) => { const a = i / 96 * Math.PI * 2, r = blobR(a); return inLot(Math.cos(a) * r, Math.sin(a) * r); });
    const ysh = new THREE.Shape(edge.map(([x, z]) => new THREE.Vector2(x, -z))); ysh.holes.push(new THREE.Path().absarc(0, 0, R + 0.25, 0, Math.PI * 2, false));
    const yg = new THREE.ShapeGeometry(ysh, 4).rotateX(-Math.PI / 2); { const P = yg.attributes.position, uv = yg.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / sec.ground[1], P.getZ(i) / sec.ground[1]); }
    const g = new THREE.Mesh(yg, pbr(sec.ground[0], 1)); g.position.y = 0.006; g.receiveShadow = true; g.userData.noOcc = true; group.add(g);
    const kerb = [], doorGap = a => [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI * 2].some(d => Math.abs(a - d) < 0.32);
    for (let i = 0; i < edge.length; i++) { const a = i / edge.length * Math.PI * 2; if (doorGap(a)) continue; const [x0, z0] = edge[i], [x1, z1] = edge[(i + 1) % edge.length], L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.01) continue;
      kerb.push(new THREE.BoxGeometry(L + 0.04, 0.12, 0.22).rotateY(-Math.atan2(z1 - z0, x1 - x0)).translate((x0 + x1) / 2, 0.06, (z0 + z1) / 2)); }
    if (kerb.length) group.add(mesh(boxUV(merge(kerb), 1), pbr('smooth_concrete_floor', 1, { color: 0xd9d4c8 }), 0, 0, 0, false));
    const inYard = (x, z, pad) => { const a = Math.atan2(z, x), d = Math.hypot(x, z), [ex, ez] = inLot(Math.cos(a) * (blobR(a) - pad), Math.sin(a) * (blobR(a) - pad)); return d > R + 0.6 && d < Math.hypot(ex, ez); };
    let sd = hs % 2147483646 + 1; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].filter(([a, b]) => !(room.art && a > 0 && b > 0)).map(([a, b]) => { const q = Math.atan2(b, a) + ((hs >>> 4) % 40 - 20) / 100, rr = (R + 0.6 + Math.hypot(...inLot(Math.cos(q) * blobR(q), Math.sin(q) * blobR(q)))) / 2; return [Math.cos(q) * rr, Math.sin(q) * rr]; });
    corners.forEach(([cx, cz], k) => {
      const [name, h] = sec.props[(k + hs) % sec.props.length];
      blk.push({ c: [cx, cz], r: 0.8 });
      loadModel(name).then(m => { if (!m) return; const o = m.clone(); o.scale.setScalar(h / heightOf(m)); o.position.set(cx, 0, cz); o.rotation.y = Math.atan2(-cx, -cz); o.traverse(n => { if (n.isMesh) { n.userData.noOcc = true; n.userData.pick = { kind: 'room', slug: room.slug }; } }); group.add(o); });
    });
    const kinds = PLANTS[sec.plants] || PLANTS.shrubs, lists = kinds.map(() => []), crops = sec.plants === 'crops';
    for (let i = 0; i < (crops ? 90 : 40); i++) {
      let x, z;
      if (crops) { const row = i % 9, col = Math.floor(i / 9), k = (PH - 0.35) / 7.3; x = (-7.2 + col * 1.6) * k; z = (row < 5 ? -7.3 + row * 0.55 : 7.3 - (row - 5) * 0.55) * k; if (!inYard(x, z, 0.3)) continue; }
      else { x = (rnd() * 2 - 1) * (PH - 0.4); z = (rnd() * 2 - 1) * (PH - 0.4); if (!inYard(x, z, 0.35) || corners.some(([a, b]) => Math.hypot(x - a, z - b) < 1.1) || (room.art && x > 4 && z > 4)) continue; }
      const k = crops ? Math.floor(i / 9) % 2 : Math.floor(rnd() * kinds.length); lists[k].push([x, 0, z, rnd() * 6.3, 0.8 + rnd() * 0.4]);
    }
    kinds.forEach(([name, h], k) => loadModel(name).then(m => { if (!m || !lists[k].length) return; const s = h / heightOf(m); group.add(instances(m, lists[k].map(([x, y, z, r, f]) => [x, y, z, r, f * s]), false)); }));
  }
  async function buildRoom(room, animate) {
    const group = new THREE.Group(); group.name = 'room:' + room.slug; group.userData.offset = podOffset(room); group.position.copy(cellCenter(room.cell)).add(new THREE.Vector3(group.userData.offset[0], 0, group.userData.offset[1]));
    const R = podR(room); group.userData.podR = R;
    // Legacy outdoor finish names remain valid in the API, but inside a building
    // they resolve to finished flooring. Trade landscaping belongs in the yard.
    const floorFinish = ({ grass: 'walnut', pavers: 'terrazzo', cobble: 'oak' })[room.floor] || room.floor || 'oak';
    const fl = FLOORS[floorFinish] || FLOORS.oak; group.userData.floorFinish = floorFinish;
    const woodFloor = ['oak', 'walnut', 'planks'].includes(floorFinish);
    const floorMaterial = pbr(fl[0], fl[1], { ...fl[2], ...(woodFloor ? { roughnessMap: null, roughness: 0.72, normalScale: new THREE.Vector2(0.3, 0.3) } : {}) });
    const tile = slab(CELL, floorMaterial, R); group.add(tile); tile.position.set(-group.userData.offset[0], 0, -group.userData.offset[1]); tile.userData.floor.position.set(group.userData.offset[0], 0.016, group.userData.offset[1]);
    const hits = [tile.userData.floor];
    const blk = [], seats = [], interactions = [], propFootprints = [];
    tile.userData.floor.userData.pick = { kind: 'room', slug: room.slug };
    yard(room, group, blk, R);
    // the pod: glass walls with an airlock on each side, a ribbon window, a white ring roof with a skylight;
    // the base light and the skylight ring glow in the room's colour, a beacon stands on the roof's back edge
    const acc = room.colors?.primary || PAL.signs;
    const dm = ST.pod({ r: R, doors: [0, Math.PI / 2, Math.PI, Math.PI * 1.5], half: 0.215, doorH: 2.9, accent: acc, seed: hash(room.slug), style: ST.pod.STYLES[pickStyle(room.slug)] });
    group.userData.top = dm.userData.top;
    // the vote tower: every 10 net votes stacks one more glass storey on the roof
    const tiles = Math.max(1, Math.floor(room.votes?.tiles || 1));
    if (tiles > 1) {
      const tw = new THREE.Group(), base = dm.userData.top - 0.1, n = tiles - 1, Hs = Math.max(0.7, 2.6 * Math.min(1, 8 / n)), rad = k => 3.6 - 1.12 * k / Math.max(8, n);
      for (let k = 0; k < tiles - 1; k++) {
        const y = base + k * Hs, rr = rad(k);
        tw.add(mesh(new THREE.CylinderGeometry(rr, rr, 0.35, 48), ST.shell, 0, y + 0.17, 0));
        tw.add(mesh(new THREE.CylinderGeometry(rr - 0.15, rr - 0.15, Hs - 0.35, 48, 1, true), ST.ribbon, 0, y + 0.35 + (Hs - 0.35) / 2, 0, false));
        tw.add(mesh(new THREE.TorusGeometry(rr + 0.02, 0.05, 6, 64).rotateX(Math.PI / 2), ST.glow(acc, 1.6), 0, y + 0.37, 0, false));
      }
      const top = base + (tiles - 1) * Hs; tw.add(mesh(new THREE.CylinderGeometry(rad(tiles - 1) + 0.1, rad(tiles - 1) + 0.1, 0.35, 48), ST.shell, 0, top + 0.17, 0));
      tw.traverse(o => { if (o.isMesh) o.userData.noOcc = true; }); group.add(tw); group.userData.top = top + 0.35;
    }
    dm.traverse(o => { if (o.isMesh) o.userData.noOcc = true; }); group.add(dm); group.userData.dome = dm;
    const mast = new THREE.Group(); mast.position.set(0, group.userData.top + 0.2, 0);
        const bc = mesh(new THREE.SphereGeometry(0.2, 16, 10), ST.glow(acc, 2.4), 0, 0.5, 0, false); mast.add(bc); group.userData.beacon = bc;
    mast.traverse(o => { if (o.isMesh) o.userData.noOcc = true; }); group.add(mast);
    if (room.art) {
      const t = await new Promise(res => texL.load(room.art, res, undefined, () => res(null)));
      if (t) {
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
        const w = CELL * Math.SQRT2, h = w * t.image.height / t.image.width;
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide }));
        const front = new THREE.Vector3(CELL / 2, 0.02, CELL / 2);
        plane.position.copy(front).addScaledVector(camUp(), h / 2);
        plane.lookAt(plane.position.clone().add(DIR));
        plane.userData.pick = { kind: 'mainframe', slug: room.slug };
        plane.userData.disposeOwned = () => { t.dispose(); plane.material.dispose(); plane.geometry.dispose(); if (plane.userData.bendSrc && plane.userData.bendSrc !== plane.geometry) plane.userData.bendSrc.dispose(); };
        group.add(plane); hits.push(plane);
      }
    } else {
      const mf = mainframe(room); mf.position.set(-2.6, 0.018, -2.6); mf.rotation.y = Math.PI / 4; group.add(mf); blk.push({ c: [-2.6, -2.6], r: 1.45 }); group.userData.mfPos = [-2.6, -2.6];
      for (const h of mf.userData.hits) { h.userData.pick = { kind: 'mainframe', slug: room.slug }; hits.push(h); }
      group.userData.mf = mf;
      const items = (await Promise.all((room.props || []).slice(0, 40).map(p => prop(room, p)))).filter(Boolean);
      items.forEach((o, i) => { o.userData.layoutId = String(i); });
      const supports = findSupports(items), floorItems = items.filter(o => !supports.has(o));
      const layout = placeFloorProps(floorItems.map(o => ({ id: o.userData.layoutId, x: o.position.x, z: o.position.z,
        halfX: o.userData.halfX, halfZ: o.userData.halfZ, rotation: o.rotation.y })),
      { radius: R - 0.55, aisle: 0.85, obstacles: [{ id: 'mainframe', x: -2.6, z: -2.6, halfX: 1.45, halfZ: 0.52, rotation: Math.PI / 4 }] });
      group.userData.layout = layout;
      for (let i = 0; i < floorItems.length; i++) {
        const o = floorItems[i], placed = layout[i], factor = placed.scale || 1;
        o.position.x = placed.x; o.position.z = placed.z; o.scale.multiplyScalar(factor); o.userData.layoutScale = factor;
        const hx = o.userData.halfX * factor, hz = o.userData.halfZ * factor;
        propFootprints.push({ c: [o.position.x, o.position.z], r: Math.hypot(hx, hz) });
      }
      placeTabletop(supports);
      for (const o of items) {
        o.traverse(m => { if (m.isMesh && !m.userData.pick) m.userData.pick = { kind: 'room', slug: room.slug }; });
        group.add(o);
        const ty = o.userData.type;
        if (ty === 'screen') interactions.push({ id: 'prop-screen-' + o.userData.layoutId, kind: 'screen', x: o.position.x, z: o.position.z, radius: 2.2, label: 'Open business profile' });
        if (ty === 'camera' && o.userData.tally) {
          const tally = o.userData.tally; tally.visible = false;
          interactions.push({ id: 'camera-' + o.userData.layoutId, kind: 'trade', x: o.position.x, z: o.position.z, radius: 1.6,
            label: 'Switch the camera tally', message: 'Camera tally switched.', activate: () => { tally.visible = !tally.visible; } });
        }
        if (!supports.has(o)) {
          const hx = o.userData.halfX * o.userData.layoutScale, hz = o.userData.halfZ * o.userData.layoutScale;
          const radius = Math.max(0.12, Math.min(hx, hz)), length = Math.max(hx, hz) - radius, a = o.rotation.y + (hx >= hz ? Math.PI / 2 : 0);
          const dx = Math.sin(a) * length, dz = Math.cos(a) * length;
          blk.push({ s: [o.position.x - dx, o.position.z - dz, o.position.x + dx, o.position.z + dz], r: radius });
          if (SEAT[ty]) seats.push({ x: o.position.x, z: o.position.z, ry: o.rotation.y, type: ty, y: SEAT[ty] * o.scale.y });
        }
      }
    }
    // Fit the trade's wall fixtures around the final furniture positions.
    try {
      const it = interior(THREE, { room, sector: sectorOf(room), accent: acc, wallH: dm.userData.wallH, r: R,
        seed: hash(room.slug), tier: tier === 'low' ? 'low' : 'high', propFootprints, grainMaterial: tier === 'low' ? null : pbr('white_oak_veneer', 1) });
      it.group.traverse(o => { if (o.isMesh) { o.userData.noOcc = true; o.receiveShadow = true; } });
      group.add(it.group); blk.push(...(it.blockers || [])); seats.push(...(it.seats || [])); group.userData.interior = it.group;
      for (const target of it.interactions || []) interactions.push({ ...target, activate: () => it.group.userData.interact?.(target.id) });
    } catch (e) { console.warn('interior', room.slug, e); }
    for (const h of hits) pickables.push(h);
    group.traverse(o => { if (o.isMesh && o.userData.pick && !hits.includes(o)) pickables.push(o); });
    if (animate) { group.userData.born = performance.now(); group.scale.set(1, 0.01, 1); }
    S.add(group);
    const ox = group.position.x, oz = group.position.z;
    const wb = blk.map(b => b.c ? { c: [b.c[0] + ox, b.c[1] + oz], r: b.r } : { s: [b.s[0] + ox, b.s[1] + oz, b.s[2] + ox, b.s[3] + oz], r: b.r });
    return { room, group, hits, tile, blockers: wb, seats: seats.map(t => ({ ...t, x: t.x + ox, z: t.z + oz, slug: room.slug })),
      interactions: interactions.map(t => ({ ...t, x: t.x + ox, z: t.z + oz, slug: room.slug })) };
  }
  function disposeRoom(r) {
    S.remove(r.group);
    for (let i = pickables.length - 1; i >= 0; i--) { let o = pickables[i], inside = false; while (o) { if (o === r.group) { inside = true; break; } o = o.parent; } if (inside) pickables.splice(i, 1); }
    for (const s of screens) if (s.room?.slug === r.room.slug) { screens.delete(s); s.t.dispose(); s.mat.dispose(); }
    const lightMesh = r.group.userData.mf?.userData.lightMesh;
    if (lightMesh) lightMesh.material.dispose();
    r.group.userData.mf?.traverse(o => o.geometry?.dispose());
    r.group.traverse(o => { if (o.userData.batched) { o.geometry?.dispose(); o.userData.bendSrc?.dispose(); } });
    r.group.traverse(o => o.userData.disposeOwned?.());
    r.group.userData.interior?.userData.dispose?.();
    r.label?.remove();
  }

  const centerBlockers = [], hubInteractions = [], centerSpawn = { x: 14, z: 14 }; let stairs = null, stairT = 4;
  // the food court: an open plaza on the reserved lots east of the district (cells 5..6 x -1..0, see src/grid.mjs)
  const FOOD = { x: 6 * CELL, z: 0, cells: ['5,-1', '6,-1', '5,0', '6,0'] };
  const PARK = { x: -6 * CELL, z: 0, cells: ['-7,-1', '-6,-1', '-7,0', '-6,0'] };
  const soundSpots = { fields: [], ponds: [] }; // for the ambience: where the birds and the water are
  // ---------- Tribe Center (2x2 cells): the hub. A glass-walled greenhouse open to the sky under a ring canopy, the moving stairs
  // round a steel core in the middle, and the station spine on top of that core with its ring habitats.
  const center = new THREE.Group(); S.add(center); queueBatch(center, 5000); queueBatch(center, 14000);
  { const fc = createFoodCourt({ THREE, pbr, canvasTex, svgTex, loadModel, mesh, merge, slab, ST, x: FOOD.x, z: FOOD.z, size: CELL * 2 }); S.add(fc.group); FOOD.group = fc.group; queueBatch(fc.group, 5000); queueBatch(fc.group, 14000);
    hubInteractions.push(...fc.interactions); centerBlockers.push(...fc.blockers); }
  { const rp = createRecPark({ THREE, pbr, canvasTex, svgTex, loadModel, mesh, slab, ST, x: PARK.x, z: PARK.z, size: CELL * 2 }); S.add(rp.group); PARK.group = rp.group; queueBatch(rp.group, 5000); queueBatch(rp.group, 14000);
    hubInteractions.push(...rp.interactions); centerBlockers.push(...rp.blockers); }
  const CEN_DOORS = []; for (let q = 0; q < 4; q++) for (const sd of [-1, 1]) CEN_DOORS.push(q * Math.PI / 2 + sd * Math.asin(8 / CEN_R));
  const centerDome = ST.pod({ r: CEN_R, doors: CEN_DOORS, half: 0.118, doorH: 3, accent: PAL.screens, seed: 7, style: 'atrium' });
  {
    const size = CELL * 2;
    const t = slab(size, pbr('hexagonal_concrete_paving', 6, { color: 0xc4c7ca }), CEN_R); center.add(t);
    t.userData.floor.userData.pick = { kind: 'center' }; pickables.push(t.userData.floor);
    centerDome.traverse(o => { if (o.isMesh) o.userData.noOcc = true; }); center.add(centerDome);
    // the spine: a plated column out of the dome's crown with two ring habitats and a small observation dome on top
    const H0 = CEN_R * 1.42, spine = new THREE.Group(); spine.position.set(0.5, 0, 0.5); center.add(spine);
    const sp = [];
    sp.push(new THREE.CylinderGeometry(1.7, 3.2, 22, 32, 1, true).translate(0, H0 + 10, 0));
    for (const y of [H0 + 1, H0 + 21]) sp.push(new THREE.CylinderGeometry(3.4, 3.4, 1.6, 32).translate(0, y, 0));
    spine.add(mesh(boxUV(merge(sp), 3), ST.hull, 0, 0, 0));
    for (const [y, R0, th] of [[H0 + 5, 10, 2.4], [H0 + 12, 7.5, 2], [H0 + 18, 5.2, 1.6]]) {
      spine.add(at(ST.lens(R0, th), 0, y, 0));
      const band = mesh(new THREE.CylinderGeometry(R0 * 0.93, R0 * 0.99, th * 0.22, 96, 1, true).translate(0, -th * 0.08, 0), ST.ribbon, 0, y, 0, false); spine.add(band);
      spine.add(mesh(new THREE.TorusGeometry(R0 * 0.965, 0.06, 6, 128).rotateX(Math.PI / 2), ST.glow('#ffd9a0', 1.6), 0, y - th * 0.2, 0, false));
    }
    spine.add(at(ST.lens(3.6, 1.3), 0, H0 + 22.4, 0));
    spine.add(mesh(new THREE.CylinderGeometry(0.08, 0.12, 6, 8).translate(0, 3, 0), ST.frame, 0, H0 + 25.3, 0, false));
    const tip = mesh(new THREE.SphereGeometry(0.35, 16, 10), ST.glow('#ff5a4a', 2.4), 0, H0 + 31.4, 0, false); spine.add(tip); center.userData.tip = tip;
    spine.traverse(o => { if (o.isMesh) o.userData.noOcc = true; });
    // the moving staircases: four columns with landings, flights that swing a quarter turn between them,
    // and a lookout gallery on top. A flight you wait for swings round to you.
    const fx = 0.5, fz = 0.5, SR = 3.4, SH = 3.4, SN = 4, PR = 4.4, LR = 7.6, TOP = SN * SH, HOLE = 3.0;
    {
      const well = new THREE.Group(); well.position.set(fx, 0, fz); center.add(well);
      const pa = p => Math.PI / 4 + p * Math.PI / 2;
      // graphite steel structure, oak treads and decks, brushed-steel handrails and low-iron glass balustrades
      const steel = new THREE.MeshPhysicalMaterial({ color: 0x5d666c, metalness: 0.75, roughness: 0.36, clearcoat: 0.3, clearcoatRoughness: 0.4 });
      const brushed = new THREE.MeshPhysicalMaterial({ color: 0xcdd2d6, metalness: 0.95, roughness: 0.22 });
      const oak = pbr('white_oak_veneer', 1, { color: 0x9a7650 });
      const pane = new THREE.MeshPhysicalMaterial({ color: 0xcfe9ef, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.16, envMapIntensity: 1.2, side: THREE.DoubleSide, depthWrite: false });
      const rounded = (w, d, r) => { const sh = new THREE.Shape(), x = w / 2, z = d / 2; sh.moveTo(-x + r, -z); sh.lineTo(x - r, -z); sh.quadraticCurveTo(x, -z, x, -z + r); sh.lineTo(x, z - r); sh.quadraticCurveTo(x, z, x - r, z); sh.lineTo(-x + r, z); sh.quadraticCurveTo(-x, z, -x, z - r); sh.lineTo(-x, -z + r); sh.quadraticCurveTo(-x, -z, -x + r, -z); return sh; };
      const plate = (shape, t, bev, segs = 12) => new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: segs }).rotateX(-Math.PI / 2);
      const ringShape = (ro, ri) => { const sh = new THREE.Shape().absarc(0, 0, ro, 0, Math.PI * 2); sh.holes.push(new THREE.Path().absarc(0, 0, ri, 0, Math.PI * 2, true)); return sh; };
      // the core: a slim steel mast up the middle of the well that carries the spine overhead
      const coreH = CEN_R * 1.42 + 1;
      const core = mesh(boxUV(new THREE.CylinderGeometry(0.95, 1.25, coreH, 40).translate(0, coreH / 2, 0), 2), ST.hull); core.userData.occ = true; well.add(core);
      for (let k = 0; k < 3; k++) { const q = k * Math.PI * 2 / 3; well.add(mesh(new THREE.CylinderGeometry(0.97, 1.27, coreH - 1, 40, 1, true, q - 0.04, 0.08).translate(0, coreH / 2, 0), ST.cyan, 0, 0, 0, false)); }
      for (let y = SH; y < coreH; y += SH) well.add(mesh(new THREE.TorusGeometry(1.12 - y * 0.012, 0.05, 8, 48).rotateX(Math.PI / 2), brushed, 0, y, 0, false));
      // four slim columns, each with a lit seam facing the well
      for (let p = 0; p < 4; p++) {
        const col = new THREE.Group(); col.position.set(Math.cos(pa(p)) * PR, 0, Math.sin(pa(p)) * PR); well.add(col);
        const colH = TOP - 0.3, face = 1.5 * Math.PI - pa(p);
        col.add(mesh(new THREE.CylinderGeometry(0.28, 0.34, colH, 28).translate(0, colH / 2, 0), steel));
        col.add(mesh(new THREE.CylinderGeometry(0.6, 0.68, 0.1, 32).translate(0, 0.05, 0), steel));
        col.add(mesh(new THREE.CylinderGeometry(0.29, 0.35, colH - 1, 28, 1, true, face - 0.1, 0.2).translate(0, colH / 2, 0), ST.cyan, 0, 0, 0, false));
        col.traverse(o => { o.userData.occ = true; });
      }
      // landings: an oak pad on a steel tray, collared to its column, glass on the open side
      const padG = boxUV(plate(rounded(2.4, 2.4, 0.35), 0.08, 0.015).translate(0, -0.095, 0));
      const trayG = plate(rounded(2.24, 2.24, 0.3), 0.12, 0.01).translate(0, -0.235, 0);
      const padGlass = new THREE.PlaneGeometry(2.0, 0.95).rotateY(Math.PI / 2).translate(1.14, 0.55, 0);
      const padRail = mergeGeometries([new THREE.CylinderGeometry(0.035, 0.035, 2.1, 10).rotateX(Math.PI / 2).translate(1.14, 1.05, 0), new THREE.BoxGeometry(0.07, 0.08, 2.08).translate(1.14, 0.04, 0)].map(g => g.toNonIndexed()));
      for (let p = 0; p < 4; p++) for (let i = 1; i < SN; i++) {
        const L0 = new THREE.Group(); L0.position.set(Math.cos(pa(p)) * (SR + 0.25), i * SH, Math.sin(pa(p)) * (SR + 0.25)); L0.rotation.y = -pa(p); well.add(L0);
        L0.add(mesh(padG, oak)); L0.add(mesh(trayG, steel)); L0.add(mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 28), steel, PR - SR - 0.25, -0.2, 0));
        L0.add(mesh(padGlass, pane, 0, 0, 0, false)); L0.add(mesh(padRail, brushed, 0, 0, 0, false));
        L0.add(mesh(new THREE.BoxGeometry(0.06, 0.03, 2.2), ST.cyan, -1.17, -0.02, 0, false));
      }
      // one flight, in its pivot's frame: from the landing at 45 degrees up to the one at -45
      const P0 = new THREE.Vector3(Math.cos(pa(0)) * SR, 0, Math.sin(pa(0)) * SR), P1 = new THREE.Vector3(Math.cos(pa(-1)) * SR, SH, Math.sin(pa(-1)) * SR);
      const L = Math.hypot(P1.x - P0.x, P1.z - P0.z), NS = 13, slope = Math.atan2(SH, L), sl = Math.hypot(L, SH), rotS = new THREE.Matrix4().makeRotationZ(slope);
      const treads = [], noses = [], stringers = [];
      for (let j = 0; j < NS; j++) { const x0 = j * L / NS, y = (j + 1) * SH / NS; treads.push(new THREE.BoxGeometry(L / NS * 0.94, 0.055, 1.44).translate(x0 + L / NS * 0.5, y - 0.028, 0)); noses.push(new THREE.BoxGeometry(0.025, 0.02, 1.3).translate(x0 + 0.02, y - 0.06, 0)); }
      for (const sz of [-0.75, 0.75]) stringers.push(new THREE.BoxGeometry(sl + 0.1, 0.36, 0.06).translate(sl / 2, -0.04, sz).applyMatrix4(rotS));
      const treadGeo = boxUV(mergeGeometries(treads.map(g => g.toNonIndexed()))), noseGeo = mergeGeometries(noses.map(g => g.toNonIndexed())), stringerGeo = mergeGeometries(stringers.map(g => g.toNonIndexed()));
      const rail = new THREE.CylinderGeometry(0.035, 0.035, sl, 10).rotateZ(Math.PI / 2 - slope).translate(L / 2, SH / 2 + 1.0, 0);
      const glassRail = new THREE.PlaneGeometry(sl, 0.82).translate(sl / 2, 0.56, 0).applyMatrix4(rotS);
      const flightLed = new THREE.BoxGeometry(sl, 0.03, 0.03).translate(sl / 2, -0.23, 0).applyMatrix4(rotS);
      const flights = [];
      for (let i = 0; i < SN; i++) {
        const pivot = new THREE.Group(); pivot.position.y = i * SH; well.add(pivot);
        const f = new THREE.Group(); f.position.copy(P0); f.rotation.y = -Math.atan2(P1.z - P0.z, P1.x - P0.x); pivot.add(f);
        f.add(mesh(treadGeo, oak)); f.add(mesh(stringerGeo, steel)); f.add(mesh(noseGeo, ST.cyan, 0, 0, 0, false));
        for (const sz of [-0.79, 0.79]) { f.add(mesh(rail, brushed, 0, 0, sz, false)); f.add(mesh(glassRail, pane, 0, 0, sz, false)); f.add(mesh(flightLed, ST.cyan, 0, 0, sz, false)); }
        const k = [0, 1, 3, 2][i]; pivot.rotation.y = k * Math.PI / 2; flights.push({ pivot, k, from: k, to: k, t0: 0, hold: 0 });
      }
      // the lookout: a wide oak ring deck cantilevered off the columns, glass all round, benches facing out, planters and lamps
      well.add(mesh(boxUV(plate(ringShape(LR, HOLE), 0.1, 0, 128).translate(0, -0.1, 0)), oak, 0, TOP, 0));
      well.add(mesh(plate(ringShape(LR - 0.06, HOLE + 0.05), 0.24, 0, 128), steel, 0, TOP - 0.34, 0));
      well.add(mesh(new THREE.TorusGeometry(LR - 0.35, 0.03, 6, 160).rotateX(Math.PI / 2), ST.cyan, 0, TOP - 0.36, 0, false));
      well.add(mesh(new THREE.TorusGeometry(HOLE + 0.03, 0.04, 8, 96).rotateX(Math.PI / 2), ST.cyan, 0, TOP - 0.02, 0, false));
      const braces = [];
      for (let p = 0; p < 4; p++) for (const da of [-0.5, 0, 0.5]) { const q = pa(p) + da, c = Math.cos(q), s2 = Math.sin(q), r0 = da ? HOLE + 0.4 : PR, y0 = da ? TOP - 0.34 : TOP - 2.6;
        const a3 = new THREE.Vector3(c * r0, y0, s2 * r0), b3 = new THREE.Vector3(c * (LR - 0.5), TOP - 0.34, s2 * (LR - 0.5)), len = a3.distanceTo(b3);
        const g = new THREE.BoxGeometry(0.12, 0.22, len).translate(0, 0, len / 2); g.applyMatrix4(new THREE.Matrix4().lookAt(b3.clone().sub(a3), new THREE.Vector3(), new THREE.Vector3(0, 1, 0)).setPosition(a3)); braces.push(g.toNonIndexed()); }
      well.add(mesh(mergeGeometries(braces), steel));
      const RB = LR - 0.14, posts = [];
      for (let k = 0; k < 40; k++) { const q = k * Math.PI / 20; posts.push(new THREE.CylinderGeometry(0.022, 0.022, 1.04, 8).translate(Math.cos(q) * RB, 0.54, Math.sin(q) * RB)); }
      well.add(mesh(mergeGeometries(posts.map(g => g.toNonIndexed())), brushed, 0, TOP, 0, false));
      well.add(mesh(new THREE.CylinderGeometry(RB, RB, 0.96, 128, 1, true).translate(0, 0.56, 0), pane, 0, TOP, 0, false));
      well.add(mesh(new THREE.TorusGeometry(RB, 0.04, 10, 160).rotateX(Math.PI / 2), brushed, 0, TOP + 1.07, 0, false));
      well.add(mesh(new THREE.TorusGeometry(RB, 0.05, 8, 160).rotateX(Math.PI / 2), steel, 0, TOP + 0.04, 0, false));
      const fitModel = (m, size, axis = 'x') => { const bb = new THREE.Box3().setFromObject(m), v = bb.getSize(new THREE.Vector3()); return size / Math.max(0.01, axis === 'y' ? v.y : Math.max(v.x, v.z)); };
      const place = (o, r, q, face) => { o.position.set(Math.cos(q) * r, TOP, Math.sin(q) * r); o.rotation.y = face; o.traverse(n => { if (n.isMesh) { n.userData.noOcc = true; n.castShadow = true; } }); well.add(o); };
      loadModel('painted_wooden_bench').then(m => { if (!m) return; const k = fitModel(m, 1.8); for (let p = 0; p < 4; p++) for (const da of [-0.32, 0.32]) { const q = pa(p) + Math.PI / 4 + da, o = m.clone(); o.scale.multiplyScalar(k); place(o, LR - 1.35, q, -Math.PI / 2 - q); } });
      loadModel('potted_plant_02').then(m => { if (!m) return; const k = fitModel(m, 1.4, 'y'); for (let p = 0; p < 4; p++) { const q = pa(p) + Math.PI / 4, o = m.clone(); o.scale.multiplyScalar(k); place(o, LR - 0.75, q, q); } });
      loadModel('street_lamp_01').then(m => { if (!m) return; const k = fitModel(m, 3.2, 'y'); for (let p = 0; p < 4; p++) { const q = pa(p), o = m.clone(); o.scale.multiplyScalar(k); place(o, LR - 0.55, q, -q - Math.PI / 2); } });
      well.traverse(o => { if (o.isMesh && !o.userData.occ) o.userData.noOcc = true; });
      const mod4 = n => ((n % 4) + 4) % 4;
      stairs = {
        x: fx, z: fz, R: SR, H: SH, N: SN, P0, P1, flights, len: sl, well, pa, lookIn: HOLE + 0.05, lookOut: LR - 0.5,
        startPillar: i => mod4(-flights[i].k), endPillar: i => mod4(-flights[i].k - 1),
        moving: i => flights[i].from !== flights[i].to,
        point(i, u, out = new THREE.Vector3()) { const p = flights[i].pivot; p.updateWorldMatrix(true, false); return p.localToWorld(out.copy(P0).lerp(P1, u)); },
        landing: (p, lvl) => new THREE.Vector3(fx + Math.cos(pa(p)) * SR, lvl * SH, fz + Math.sin(pa(p)) * SR),
        hold(i, sec = 1.5) { flights[i].hold = performance.now() / 1000 + sec; },
        call(i, wantK) { const f = flights[i]; if (f.from !== f.to) return; const d = mod4(wantK - f.k); if (!d) return; f.to = f.k + (d === 3 ? -1 : 1); f.t0 = performance.now() / 1000; },
        mod4,
      };
    }
    // the greenhouse: four tree beds on the axes, plant pots between the airlock paths, seating and hanging lamps
    const BEDS = [0, 1, 2, 3].map(q => [Math.cos(Math.PI / 4 + q * Math.PI / 2) * 12.3, Math.sin(Math.PI / 4 + q * Math.PI / 2) * 12.3]);
    const soil = pbr('forrest_ground_01', 1, { color: 0x6f6a52 });
    for (const [x, z] of BEDS) {
      center.add(mesh(boxUV(new THREE.CylinderGeometry(1.35, 1.45, 0.6, 40, 1, true).translate(0, 0.3, 0), 2), ST.panel, x, 0, z));
      center.add(mesh(new THREE.TorusGeometry(1.4, 0.08, 8, 48).rotateX(Math.PI / 2), ST.frame, x, 0.6, z, false));
      center.add(mesh(new THREE.CircleGeometry(1.35, 40).rotateX(-Math.PI / 2), soil, x, 0.52, z, false));
      centerBlockers.push({ c: [x, z], r: 1.6 });
    }
    treesReady.then(() => { if (!treeKinds) return; BEDS.forEach(([x, z], i) => { const v = treeKinds[i % 3], tr = v.clone(); tr.scale.setScalar((6.5 + (i % 2) * 1.5) / v.userData.h); tr.rotation.y = i * 1.7; tr.position.set(x, 0.5, z); center.add(tr); }); });
    loadModel('nettle_plant').then(m => { if (!m) return; BEDS.forEach(([x, z], i) => { for (let k = 0; k < 4; k++) { const q = k * 1.57 + i, o = m.clone(); o.scale.setScalar(1); o.position.set(x + Math.cos(q) * 0.85, 0.5, z + Math.sin(q) * 0.85); o.rotation.y = q * 2; o.traverse(n => { if (n.isMesh) n.userData.noOcc = true; }); center.add(o); } }); });
    // the floor between the stairs and the walls stays open: a crowd can gather here




    const HUB_SEATS = []; for (let q = 0; q < 4; q++) for (const sd of [-1, 1]) { const a = q * Math.PI / 2 + sd * 0.33; HUB_SEATS.push([Math.cos(a) * 12.7, Math.sin(a) * 12.7, a]); }
    loadModel('modular_street_seating').then(m => { if (!m) return; for (const [x, z, a] of HUB_SEATS) { const o = m.clone(); o.scale.setScalar(1.15); o.position.set(x, 0, z); o.rotation.y = Math.PI - a; o.traverse(n => { if (n.isMesh) n.userData.noOcc = true; }); center.add(o); } });
    for (const [x, z] of HUB_SEATS) { centerBlockers.push({ c: [x, z], r: 0.7 }); hubInteractions.push({ kind: 'seat', x: x * 0.93, z: z * 0.93, y: 0, radius: 1.6, label: 'Sit down', seat: { x: x * 0.95, z: z * 0.95, ry: Math.atan2(-x, -z), type: 'bench', y: 0.45 } }); }
    // how-to boards on the wall between each pair of airlocks, facing the open floor
    const HOWTO = [
      ['Getting around', '#72C6BD', ['W A S D or arrows: walk', 'Shift: run    Space: jump', 'M: station map    V: first person', 'Signposts at street corners point', 'to every district, the farms and', 'the Seed Ark. Lifts reach the hub.']],
      ['Using things', '#F2C06B', ['Round icons float over things', 'you can use. Walk up and press E', '(or tap the icon).', 'Sit on chairs and benches.', 'Computers open the Tribe terminal:', 'directory, focus timer, chat.']],
      ['Finding a business', '#E879F9', ['Every trade has its own street:', 'Tech Quarter, Telecom Row,', 'Health Row, Media Row, Design Row,', 'Growers Lane, Calm Row, Web Row,', 'History Walk, Community Square.', 'Each building sits on its own plot.']],
      ['Your own place', '#8CC36A', ['Join with your email, then claim', 'an open lot for your business.', 'Connect an agent or upload art', 'and your room is built for you.', 'Earn Vibe Credits for a home', 'on the terraces.']],
    ];
    HOWTO.forEach(([title, color, lines], q) => {
      const tex = canvasTex(1024, 640, (g, W, H) => {
        g.fillStyle = '#0d141c'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(225,236,244,.2)'; g.lineWidth = 3; g.strokeRect(16, 16, W - 32, H - 32);
        g.fillStyle = color; g.fillRect(56, 70, 120, 7);
        g.fillStyle = '#F4F1E9'; g.font = '800 64px Inter, system-ui, sans-serif'; g.fillText(title, 56, 160);
        g.fillStyle = '#c9d4dc'; g.font = '500 38px Inter, system-ui, sans-serif'; lines.forEach((t, i) => g.fillText(t, 56, 240 + i * 58));
        g.fillStyle = 'rgba(228,237,245,.45)'; g.font = '600 20px Inter, system-ui, sans-serif'; g.fillText('TRIBE CENTER · MAIN HUB · ' + (q + 1) + ' OF 4', 56, H - 40);
      });
      const a = q * Math.PI / 2, x = Math.cos(a) * 13.4, z = Math.sin(a) * 13.4, b = new THREE.Group();
      b.position.set(x, 0, z); b.rotation.y = Math.atan2(-x, -z); center.add(b);
      b.add(mesh(RB(4.1, 2.6, 0.14, 0.05), ST.hullDark, 0, 2.45, 0, false));
      b.add(mesh(new THREE.PlaneGeometry(3.94, 2.46), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 2.45, 0.075, false));
      for (const sx of [-1.7, 1.7]) b.add(mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.2, 10).translate(0, 0.6, 0), ST.frame, sx, 0, 0, false));
      b.traverse(o => { if (o.isMesh) o.userData.noOcc = true; });
      centerBlockers.push({ c: [x, z], r: 0.6 }, { c: [x + Math.sin(a) * 1.7, z - Math.cos(a) * 1.7], r: 0.4 }, { c: [x - Math.sin(a) * 1.7, z + Math.cos(a) * 1.7], r: 0.4 });
      hubInteractions.push({ kind: 'trade', icon: 'info', x: Math.cos(a) * 11.6, z: Math.sin(a) * 11.6, y: 0, radius: 2.2, label: 'Read: ' + title, message: title + ': ' + lines.join(' ') });
    });
    loadModel('hanging_industrial_lamp').then(m => { if (!m) return; for (let q = 0; q < 8; q++) { const a = q * Math.PI / 4 + Math.PI / 8, o = m.clone(); o.scale.setScalar(1); o.position.set(Math.cos(a) * 12.4, 4.6, Math.sin(a) * 12.4); o.traverse(n => { if (n.isMesh) n.userData.noOcc = true; }); center.add(o); } });
    // wayfinding: a holo sign over the front airlocks
    center.traverse(o => { if (o.isMesh) { if (!o.userData.pick) o.userData.pick = { kind: 'center' }; pickables.push(o); } });
    centerBlockers.push(...[0, 1, 2, 3].map(k => ({ c: [fx + Math.cos(Math.PI / 4 + k * Math.PI / 2) * PR, fz + Math.sin(Math.PI / 4 + k * Math.PI / 2) * PR], r: 0.9 })));
    centerSpawn.x = 7.2; centerSpawn.z = 7.2;
  }

  // ---------- trade street wayfinding: one two-sided sign at each district's plaza corner
  const districtBodyGeo = RB(1.3, 4.2, 0.3, 0.08), districtFaceGeo = new THREE.PlaneGeometry(1.04, 3.12);
  const districtLines = (ctx, text, maxWidth) => {
    const lines = []; let line = '';
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word; }
      else line = next;
    }
    if (line) lines.push(line);
    return lines;
  };
  for (const [trade, district] of Object.entries(DISTRICTS)) {
    const sector = SECTORS[trade]; if (!sector) continue;
    const texture = canvasTex(192, 576, (ctx, W, H) => {
      ctx.fillStyle = '#0d141c'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(225,236,244,.22)'; ctx.lineWidth = 2; ctx.strokeRect(10, 10, W - 20, H - 20);
      ctx.fillStyle = district.color; ctx.fillRect(18, 18, 6, H - 36);
      ctx.fillStyle = 'rgba(228,237,245,.64)'; ctx.font = '600 10px Inter, system-ui, sans-serif'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('TRADE DISTRICT', 36, 62);
      ctx.fillStyle = district.color; ctx.fillRect(36, 82, 120, 3);
      ctx.fillStyle = '#F4F1E9'; ctx.font = '700 23px Inter, system-ui, sans-serif';
      districtLines(ctx, district.name, 146).slice(0, 2).forEach((line, i) => ctx.fillText(line, 36, 151 + i * 31));
      ctx.fillStyle = 'rgba(228,237,245,.54)'; ctx.font = '600 9px Inter, system-ui, sans-serif'; ctx.fillText('BUSINESS TYPE', 36, 253);
      ctx.fillStyle = '#c5d0d8'; ctx.font = '500 14px Inter, system-ui, sans-serif';
      districtLines(ctx, sector.label, 146).slice(0, 3).forEach((line, i) => ctx.fillText(line, 36, 282 + i * 21));
      ctx.strokeStyle = 'rgba(228,237,245,.17)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(36, H - 70); ctx.lineTo(W - 24, H - 70); ctx.stroke();
      ctx.fillStyle = 'rgba(228,237,245,.5)'; ctx.font = '500 8px Inter, system-ui, sans-serif'; ctx.fillText('TRIBE STATION · WAYFINDING', 36, H - 45);
    });
    const panelMat = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    const [x, z] = district.at, pylon = new THREE.Group();
    pylon.position.set(x, 0, z); pylon.rotation.y = Math.atan2(-x, -z);
    pylon.add(mesh(districtBodyGeo, ST.hullDark, 0, 2.1, 0, false));
    pylon.add(mesh(districtFaceGeo, panelMat, 0, 2.1, 0.157, false));
    const back = mesh(districtFaceGeo, panelMat, 0, 2.1, -0.157, false); back.rotation.y = Math.PI; pylon.add(back);
    pylon.traverse(o => { if (o.isMesh) o.userData.noOcc = true; });
    center.add(pylon);
    centerBlockers.push({ c: [x, z], r: 0.72 });
  }

  // ---------- signposts: at the street corners around the hub, blades point the way (with the distance) to the hub,
  // the nearest trade streets and the farms and Seed Ark out past the city
  {
    const blade = (() => { const sh = new THREE.Shape(); sh.moveTo(0, -0.17); sh.lineTo(1.45, -0.17); sh.lineTo(1.66, 0); sh.lineTo(1.45, 0.17); sh.lineTo(0, 0.17); sh.lineTo(0, -0.17);
      return boxUV(new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false }).translate(0, 0, -0.025), 1); })();
    const faceGeo = new THREE.PlaneGeometry(1.5, 0.3).translate(0.8, 0, 0), backGeo = new THREE.PlaneGeometry(1.5, 0.3).rotateY(Math.PI).translate(0.8, 0, 0), poleGeo = new THREE.CylinderGeometry(0.06, 0.075, 3.4, 12).translate(0, 1.7, 0);
    const capGeo = new THREE.SphereGeometry(0.09, 12, 8), texCache = new Map();
    const bladeTex = (name, dist, color, back) => {
      const k = name + dist + back; if (texCache.has(k)) return texCache.get(k);
      const t = canvasTex(400, 80, (g, W, H) => {
        g.fillStyle = '#0d141c'; g.fillRect(0, 0, W, H); g.fillStyle = color; g.fillRect(back ? W - 8 : 0, 0, 8, H);
        g.fillStyle = '#F4F1E9'; g.font = '700 30px Inter, system-ui, sans-serif'; g.textBaseline = 'middle';
        const dl = dist + ' m'; g.textAlign = back ? 'right' : 'left';
        if (back) { g.fillText(name, W - 24, H / 2); g.fillStyle = 'rgba(228,237,245,.6)'; g.font = '600 22px Inter, system-ui, sans-serif'; g.textAlign = 'left'; g.fillText('◀ ' + dl, 14, H / 2); }
        else { g.fillText(name, 24, H / 2); g.fillStyle = 'rgba(228,237,245,.6)'; g.font = '600 22px Inter, system-ui, sans-serif'; g.textAlign = 'right'; g.fillText(dl + ' ▶', W - 14, H / 2); }
      });
      const m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false }); texCache.set(k, m); return m;
    };
    const DEST = Object.values(DISTRICTS).map(d => ({ name: d.name, color: d.color, x: d.at[0], z: d.at[1] }));
    const corners = []; for (let gx = -2; gx <= 2; gx++) for (let gz = -2; gz <= 2; gz++) if (Math.max(Math.abs(gx), Math.abs(gz)) === 2) corners.push([gx, gz]);
    for (const [gx, gz] of corners) {
      const x = gx * CELL + 1.75 * Math.sign(gx || 1), z = gz * CELL + 1.75 * Math.sign(gz || 1), post = new THREE.Group(); post.position.set(x, 0, z); center.add(post);
      post.add(mesh(poleGeo, ST.frame, 0, 0, 0, false)); post.add(mesh(capGeo, ST.frame, 0, 3.42, 0, false));
      const picks = [{ name: 'Tribe Center hub', color: '#72C6BD', x: 0, z: 0 }, ...DEST.filter(d => Math.hypot(d.x - x, d.z - z) > 8).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 2), { name: 'Farms & Seed Ark', color: '#8CC36A', x: x + 200, z }];
      picks.forEach((d, i) => {
        const dx = d.x - x, dz = d.z - z, dist = Math.round(Math.hypot(dx, dz) / 5) * 5, arm = new THREE.Group();
        arm.position.y = 3.05 - i * 0.42; arm.rotation.y = Math.atan2(-dz, dx); post.add(arm);
        arm.add(mesh(blade, ST.hullDark, 0, 0, 0, false));
        arm.add(mesh(faceGeo, bladeTex(d.name, d.name.startsWith('Farms') ? '200+' : dist, d.color, false), 0, 0, 0.027, false));
        arm.add(mesh(backGeo, bladeTex(d.name, d.name.startsWith('Farms') ? '200+' : dist, d.color, true), 0, 0, -0.027, false));
      });
      post.traverse(o => { if (o.isMesh) o.userData.noOcc = true; });
      centerBlockers.push({ c: [x, z], r: 0.35 });
    }
  }

  // ---------- open slots
  const slotGroup = new THREE.Group(); S.add(slotGroup);
  const slotMat = new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.8, gapSize: 0.6, transparent: true, opacity: 0.85 });
  const slotFill = new THREE.MeshBasicMaterial({ color: PAL.screens, transparent: true, opacity: 0, depthWrite: false });
  const plusTex = canvasTex(256, 256, (g, W, H) => { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(W / 2, 90); g.lineTo(W / 2, 166); g.moveTo(90, H / 2); g.lineTo(166, H / 2); g.stroke(); });
  const plusMat = new THREE.MeshBasicMaterial({ map: plusTex, transparent: true, depthWrite: false });
  let slots = [], placing = null, hoverSlot = null;
  // ---------- open lots: an empty docking deck. The pod that will dock there shows as a pulsing hologram pod
  // over a real base ring, with an OPEN LOT sign; the corridors reach it like any other pod.
  let lotTpl = null, lotBlockers = [], lotSigns = [];
  const LOT_BLK = [{ c: [4.1, -4.4], r: 1.2 }, { c: [-4.6, 3.6], r: 0.6 }];
  const ghostMat = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x4f9fd6, emissiveIntensity: 0.25, roughness: 0.35, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide });
  const ghostLine = new THREE.LineBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.3, depthWrite: false });
  function lotTemplate() {
    if (lotTpl) return lotTpl;
    const out = new THREE.Group();
    const geo = merge([ST.podRoofGeo(POD_R, 4.8), new THREE.CylinderGeometry(POD_R, POD_R, 4.4, 96, 1, true).translate(0, 2.6, 0)]);
    const gm = new THREE.Mesh(geo, ghostMat); gm.renderOrder = 2; out.add(gm);
    const ed = new THREE.LineSegments(new THREE.EdgesGeometry(ST.podRoofGeo(POD_R, 4.8), 20), ghostLine); ed.renderOrder = 3; out.add(ed);
    out.add(ST.baseRing(POD_R, [], 0, '#9fe8ff'));
    out.add(mesh(new THREE.CircleGeometry(POD_R, 64).rotateX(-Math.PI / 2).translate(0, 0.008, 0), pbr('hexagonal_concrete_paving', 3, { color: 0xb9b6ae }), 0, 0, 0, false));
    out.add(mesh(boxUV(new THREE.PlaneGeometry(CELL - 0.3, CELL - 0.3).rotateX(-Math.PI / 2), 2), ST.deck, 0, 0.002, 0, false));
    out.add(mesh(boxUV(new THREE.BoxGeometry(CELL - 0.06, 1, CELL - 0.06).translate(0, -0.5, 0)), M.slab, 0, 0, 0, false));
    // docking clamps at the four diagonals, outside the ring
    const cl = []; for (let k = 0; k < 4; k++) { const q = Math.PI / 4 + k * Math.PI / 2; cl.push(new THREE.BoxGeometry(1.2, 1.1, 0.7).translate(POD_R + 0.9, 0.55, 0).rotateY(-q)); }
    out.add(mesh(boxUV(merge(cl), 1), ST.hullDark));
    const sign = ST.holo('OPEN LOT', 5.2); sign.position.set(0, 7.6, 0); sign.rotation.y = Math.PI / 4; out.add(sign);
    out.traverse(o => { if (o.isMesh || o.isLineSegments) o.userData.noOcc = true; });
    return lotTpl = out;
  }
  function setSlots(list) {
    slots = list || []; rebuildIsland(); queueBatch(slotGroup, 3000); queueBatch(slotGroup, 10000);
    while (slotGroup.children.length) slotGroup.remove(slotGroup.children[0]);
    for (let i = pickables.length - 1; i >= 0; i--) if (pickables[i].userData.pick?.kind === 'slot') pickables.splice(i, 1);
    lotBlockers = []; lotSigns = [];
    for (const c of slots) {
      const cc = cellCenter(c), lot = lotTemplate().clone(); lot.position.set(cc.x, 0, cc.z); slotGroup.add(lot);
      for (const b of LOT_BLK) lotBlockers.push({ c: [b.c[0] + cc.x, b.c[1] + cc.z], r: b.r });
      lotSigns.push({ x: cc.x - 1.65, z: cc.z, cell: c });
      const deco = new THREE.Group(); deco.position.set(cc.x, 0, cc.z); slotGroup.add(deco);
      loadModel('old_military_crate').then(m => { if (!m || !deco.parent) return; for (const [x, y, z, r] of [[3.7, 0, -4.8, 0.2], [4.7, 0, -4.0, 0.9], [4.2, 0.42, -4.4, 0.5]]) { const o = m.clone(); o.scale.setScalar(1.6); o.position.set(x, y, z); o.rotation.y = r; deco.add(o); } });
      loadModel('potted_plant_01').then(m => { if (!m || !deco.parent) return; const o = m.clone(); o.scale.setScalar(1.4); o.position.set(-4.6, 0, 3.6); deco.add(o); });
      const g = new THREE.Group(); g.position.copy(cc); g.position.y = 0.03;
      const h = CELL / 2 - 0.3, pts = [[-h, -h], [h, -h], [h, h], [-h, h], [-h, -h]].map(([x, z]) => new THREE.Vector3(x, 0, z));
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), slotMat); l.computeLineDistances(); g.add(l);
      const fillM = slotFill.clone(); const f = new THREE.Mesh(new THREE.PlaneGeometry(CELL - 0.6, CELL - 0.6).rotateX(-Math.PI / 2), fillM); f.position.y = 0.01; g.add(f);
      f.userData.pick = { kind: 'slot', cell: c }; f.userData.fill = fillM; pickables.push(f);
      g.userData.f = f; slotGroup.add(g);
    }
  }

  // ---------- labels (HTML, projected each frame)
  const labelLayer = ui.labels;
  function makeLabel(r) {
    const b = document.createElement('button'); b.className = 'lbl'; b.type = 'button';
    b.innerHTML = `<span class="ic">${svg(r.room.icon, 15)}</span><span class="nm"></span>`;
    b.querySelector('.nm').textContent = r.room.name; b.title = r.room.name;
    b.onclick = e => { e.stopPropagation(); ui.onOpen?.(r.room.slug); }; // the label is the mainframe's sign: open the profile
    labelLayer.append(b); r.label = b;
  }
  const centerLabel = document.createElement('button'); centerLabel.className = 'lbl center'; centerLabel.type = 'button';
  centerLabel.innerHTML = `<span class="ic">${svg('arch', 15)}</span><span class="nm">Tribe Center</span>`;
  centerLabel.onclick = e => { e.stopPropagation(); ui.onOpen?.('center'); };
  labelLayer.append(centerLabel);

  // ---------- presence markers
  const peers = new Map();
  const pinGeo = new THREE.OctahedronGeometry(0.7, 0).scale(1, 1.6, 1);
  function setPeer(id, st) {
    let p = peers.get(id);
    if (!p) {
      const m = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({ color: st.c || PAL.screens, toneMapped: false }));
      const tag = document.createElement('div'); tag.className = 'peer'; labelLayer.append(tag);
      p = { m, tag, x: st.x || 0, z: st.z || 0 }; S.add(m); peers.set(id, p);
    }
    Object.assign(p, { tx: +st.x || 0, tz: +st.z || 0, n: st.n || 'Visitor' });
    if (st.c) p.m.material.color.set(st.c);
    p.tag.textContent = p.n;
  }
  function removePeer(id) { const p = peers.get(id); if (!p) return; S.remove(p.m); p.tag.remove(); peers.delete(id); }

  // ---------- camera control
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane0 = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const sunD = new THREE.Vector3();
  function placeSun(p, ext) {
    if (nativeWalk) { sun.target.position.copy(p); sunD.copy(SUN); } else { bendPoint(p, sun.target.position); bendDir(p.x, sunD.copy(SUN)); } sun.position.copy(sun.target.position).addScaledVector(sunD, 200);
    bendDir(p.x, hemi.position.set(0, 1, 0)); bendDir(p.x, fill.position.set(60, -20, 80));
    Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 10, far: 450 }); sun.shadow.camera.updateProjectionMatrix();
  }
  function applyCam() {
    const a = innerWidth / innerHeight, h = view.h;
    Object.assign(cam, { left: -h * a / 2, right: h * a / 2, top: h / 2, bottom: -h / 2 });
    cam.position.copy(view.target).addScaledVector(DIR, 300); cam.lookAt(view.target); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const ext = Math.max(h * a, h) * 0.8 + 20;
    placeSun(view.target, ext);
  }
  function groundAt(px, py) { ndc.set(px / innerWidth * 2 - 1, -(py / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam); const v = new THREE.Vector3(); return ray.ray.intersectPlane(plane0, v) ? v : null; }
  const H_MIN = 14, H_MAX = 260;
  function zoomAt(factor, px, py) {
    const before = px != null ? groundAt(px, py) : null;
    view.h = clamp(view.h * factor, H_MIN, H_MAX); view.goalH = null; applyCam();
    if (before) { const after = groundAt(px, py); if (after) view.target.add(before.sub(after)); applyCam(); }
  }
  function panBy(dx, dy) {
    const wpp = view.h / innerHeight;
    view.target.addScaledVector(RIGHT, -dx * wpp).addScaledVector(UPG, dy * wpp / Math.sin(ELEV));
    view.goalT = null; applyCam();
  }
  function fitPoints(pts, pad = 1.15) {
    const inv = cam.matrixWorldInverse; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    const c = new THREE.Vector3(); pts.forEach(p => c.add(p)); c.divideScalar(pts.length); c.y = 0;
    for (const p of pts) { const q = p.clone().applyMatrix4(inv); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    const a = innerWidth / innerHeight, h = Math.max(y1 - y0, (x1 - x0) / a) * pad;
    // centre of the projected box, mapped back to the ground
    const mid = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0).applyMatrix4(cam.matrixWorld);
    const r = new THREE.Ray(mid, DIR.clone().negate()); const g = new THREE.Vector3();
    return { t: r.intersectPlane(plane0, g) ? g : c, h: clamp(h, H_MIN, H_MAX) };
  }
  function boxPoints(cx0, cz0, cx1, cz1) { const p = []; for (const x of [cx0 * CELL, (cx1 + 1) * CELL]) for (const z of [cz0 * CELL, (cz1 + 1) * CELL]) p.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, 6, z)); return p; }
  function fitAll(instant) {
    let x0 = -1, x1 = 0, z0 = -1, z1 = 0;
    for (const r of rooms.values()) { x0 = Math.min(x0, r.room.cell.x); x1 = Math.max(x1, r.room.cell.x); z0 = Math.min(z0, r.room.cell.z); z1 = Math.max(z1, r.room.cell.z); }
    applyCam();
    const mobile = innerWidth < 700;
    const f = fitPoints([...boxPoints(x0, z0, x1, z1), new THREE.Vector3(0.5, 44, 0.5)], mobile ? 1.02 : 1.08);
    if (instant) { view.target.copy(f.t); view.h = f.h; applyCam(); } else { view.goalT = f.t; view.goalH = f.h; }
  }
  function focus(slug, opts = {}) {
    const r = slug === 'center' ? { room: { cell: { x: -1, z: -1 } }, big: true } : rooms.get(slug); if (!r) return;
    applyCam();
    const c = r.room.cell, f = r.big ? fitPoints(boxPoints(-1, -1, 0, 0), 1.3) : fitPoints(boxPoints(c.x, c.z, c.x, c.z), innerWidth < 700 ? 1.35 : 1.9);
    // on a phone the profile sheet covers the lower half: aim the room into the upper half
    if (opts.sheet && innerWidth < 700) f.t.addScaledVector(UPG, -f.h * 0.22 / Math.sin(ELEV));
    else if (opts.sheet) f.t.addScaledVector(RIGHT, f.h * innerWidth / innerHeight * 0.14);
    view.goalT = f.t; view.goalH = f.h;
  }

  // ---------- input
  let walk = null;
  const ptrs = new Map(); let downAt = null, moved = 0, pinch0 = 0, hoverRoom = null;
  canvas.addEventListener('pointerdown', e => { if (walk) return; if (aerial.on) { canvas.dispatchEvent(new CustomEvent('manual-orbit')); aerial.drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); return; } canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); downAt = { x: e.clientX, y: e.clientY }; moved = 0; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); } ui.onInteract?.(); });
  canvas.addEventListener('pointermove', e => {
    if (walk) return;
    if (aerial.on) { if (aerial.drag) { aerial.az -= (e.clientX - aerial.drag.x) * 0.004; aerial.el += (e.clientY - aerial.drag.y) * 0.004; aerial.drag = { x: e.clientX, y: e.clientY }; } return; }
    const p = ptrs.get(e.pointerId);
    if (!p) { hover(e.clientX, e.clientY); return; }
    if (ptrs.size === 2) {
      p.x = e.clientX; p.y = e.clientY; const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch0) zoomAt(pinch0 / d, (a.x + b.x) / 2, (a.y + b.y) / 2); pinch0 = d; moved = 99; return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 6) { panBy(dx, dy); canvas.classList.add('drag'); }
  });
  const up = e => {
    if (walk) return; if (aerial.on) { aerial.drag = null; return; }
    ptrs.delete(e.pointerId); canvas.classList.remove('drag'); if (ptrs.size < 2) pinch0 = 0;
    if (downAt && moved <= 6 && e.type === 'pointerup') click(e.clientX, e.clientY);
    if (!ptrs.size) downAt = null;
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { if (walk) return; e.preventDefault(); if (aerial.on) { canvas.dispatchEvent(new CustomEvent('manual-orbit')); aerial.d = clamp(aerial.d * Math.exp(e.deltaY * 0.0012), 260, 2200); return; } zoomAt(Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0012)), e.clientX, e.clientY); }, { passive: false });
  addEventListener('keydown', e => {
    if (walk || e.target.closest?.('input,textarea,select')) return;
    if (aerial.on) { if (e.key === 'Escape') setAerial(false); return; }
    const k = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
    if (k) panBy(...k); if (e.key === '+' || e.key === '=') zoomAt(0.8); if (e.key === '-') zoomAt(1.25);
  });
  function pick(px, py) { ndc.set(px / innerWidth * 2 - 1, -(py / innerHeight) * 2 + 1); ray.setFromCamera(ndc, rcam); const h = ray.intersectObjects(pickables, false); for (const i of h) if (i.object.userData.pick && i.object.visible) return i.object.userData.pick; return null; }
  function click(px, py) {
    const p = pick(px, py); if (!p) { ui.onEmpty?.(); return; }
    if (placing) { if (p.kind === 'slot') { const cb = placing; setPlacing(null); cb(p.cell); } return; }
    if (p.kind === 'mainframe') ui.onOpen?.(p.slug);
    else if (p.kind === 'room') { focus(p.slug); ui.onRoom?.(p.slug); }
    else if (p.kind === 'center') ui.onOpen?.('center');
    else if (p.kind === 'slot') ui.onSlot?.(p.cell);
  }
  let hoverT = 0; const liftM = new THREE.Matrix4();
  function hover(px, py) {
    const now = performance.now(); if (now - hoverT < 50) return; hoverT = now;
    const p = pick(px, py);
    canvas.style.cursor = p && (p.kind === 'mainframe' || p.kind === 'center' || (placing && p.kind === 'slot') || p.kind === 'room') ? 'pointer' : '';
    const slug = p && (p.kind === 'room' || p.kind === 'mainframe') ? p.slug : null;
    if (slug !== hoverRoom) { if (hoverRoom && rooms.get(hoverRoom)) rooms.get(hoverRoom).tile.userData.outline.material = lineMat; hoverRoom = slug; if (slug && rooms.get(slug)) rooms.get(slug).tile.userData.outline.material = lineGold; }
    hoverSlot = p?.kind === 'slot' ? p.cell : null;
    ui.onHover?.(p, px, py);
  }
  function setPlacing(cb) { placing = cb; document.body.classList.toggle('placing', !!cb); }

  // ---------- frame loop
  let pipe = null, pipeCamera = null, pipelineQuality = null;
  // Three caches scene render contexts by MRT identity across pass rebuilds.
  const sceneMrt = mrt({ output, normal: directionToColor(normalView) }), pipelines = new Map();
  function buildPipeline() {
    const signature = `${Q.post}:${Q.ao}:${tier === 'ultra'}`;
    if (signature !== pipelineQuality) {
      for (const entry of pipelines.values()) {
        entry.pipe.dispose();
        for (const node of entry.nodes.reverse()) node.dispose();
      }
      pipelines.clear(); pipelineQuality = signature;
    }
    pipe = null; pipeCamera = null;
    if (!Q.post) return;
    const sourceCamera = walk ? rwalk : aerial.on ? acam : rcam, key = sourceCamera.isPerspectiveCamera ? 'perspective' : 'orthographic';
    const cached = pipelines.get(key);
    if (cached) { pipe = cached.pipe; pipeCamera = cached.camera; return; }
    // GTAO captures camera uniforms and projection type. Keep those references
    // stable while the walking and exterior cameras move or exchange control.
    const camNow = sourceCamera.clone(); camNow.matrixAutoUpdate = camNow.matrixWorldAutoUpdate = false;
    const sp = pass(S, camNow, { samples: 4 }), pipeNodes = [sp]; let c = sp.getTextureNode('output');
    // photographic finish on High and Ultra: contact shadows (ambient occlusion), a gentle grade and a soft vignette.
    // Low and Medium skip all of this, so slower computers run exactly as before.
    if (Q.ao) {
      sp.setMRT(sceneMrt);
      const nrm = sp.getTextureNode('normal'), aoP = ao(sp.getTextureNode('depth'), sample(u => colorToDirection(nrm.sample(u))), camNow);
      pipeNodes.push(aoP);
      aoP.resolutionScale = tier === 'ultra' ? 0.75 : 0.5; aoP.radius.value = 0.6; aoP.thickness.value = 1;
      c = vec4(c.rgb.mul(aoP.getTextureNode().r.mul(0.85).add(0.15)), c.a);
    }
    const bloomNode = bloom(c, 0.22, 0.35, 0.97); pipeNodes.push(bloomNode);
    let col = c.add(bloomNode);
    const L = luminance(col.rgb), graded = mix(vec3(L), col.rgb, 1.08), d = uv().sub(0.5).length();
    col = vec4(graded.mul(float(1).sub(smoothstep(0.45, 0.95, d).mul(0.22))), c.a);
    pipe = new THREE.RenderPipeline(R); pipe.outputNode = col; pipeCamera = camNow;
    pipelines.set(key, { pipe, camera: camNow, nodes: pipeNodes });
  }
  buildPipeline();
  function setTier(name) {
    tierName = name; localStorage.setItem('vt.tier', name);
    tier = name === 'auto' ? autoTier() : name; Q = TIERS[tier];
    applyQuality();
  }
  function applyQuality() {
    autoReadyAt = Math.max(autoReadyAt, performance.now() + 4000);
    refreshTextureQuality();
    habitatG?.userData.setDetail?.(tier);
    R.setPixelRatio(pixelRatio(Q)); sun.castShadow = Q.shadow > 0;
    sun.shadow.mapSize.set(Q.shadow || 512, Q.shadow || 512);
    sun.shadow.map?.setSize(Q.shadow || 512, Q.shadow || 512);
    sun.shadow.needsUpdate = true;
    buildPipeline(); resize();
  }
  function resize() { R.setPixelRatio(pixelRatio(Q)); R.setSize(innerWidth, innerHeight, false); applyCam(); if (walk) { walk.cam.aspect = innerWidth / innerHeight; walk.cam.updateProjectionMatrix(); } }
  addEventListener('resize', resize);

  const frust = new THREE.Frustum(), m4 = new THREE.Matrix4();
  const v = new THREE.Vector3(), mapUp = camUp();
  const ledOn = new THREE.Color(PAL.screens), ledOff = new THREE.Color('#1c3a38');
  let last = performance.now(), tScreens = 0, lightTick = -1, frames = 0, fpsT = last, fps = 60, lowFor = 0;
  function drawFrame() {
    const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05), t = now / 1000; last = now;
    rippleN.offset.set((t * 0.011) % 1, (t * 0.007) % 1);
    if (view.goalT) { view.target.lerp(view.goalT, 1 - Math.exp(-dt * 6)); if (view.target.distanceTo(view.goalT) < 0.02) view.goalT = null; }
    if (view.goalH) { view.h += (view.goalH - view.h) * (1 - Math.exp(-dt * 6)); if (Math.abs(view.h - view.goalH) < 0.02) view.goalH = null; }
    if (stairs) { // every few seconds one flight swings a quarter turn to new landings
      if (t > stairT) { stairT = t + 3.5 + Math.random() * 3; const idle = stairs.flights.filter(f => f.from === f.to && f.hold < t); if (idle.length) { const f = idle[Math.random() * idle.length | 0]; f.to = f.k + (Math.random() < 0.5 ? 1 : -1); f.t0 = t; } }
      for (const f of stairs.flights) if (f.from !== f.to) { const u = Math.min(1, (t - f.t0) / 3), e = u * u * (3 - 2 * u); f.pivot.rotation.y = (f.from + (f.to - f.from) * e) * Math.PI / 2; if (u >= 1) { f.k = f.from = f.to; } }
    }
    updateTransit(dt);
    waterways?.update(dt, t); updateMonorail(dt, t);
    homeInteriors?.update({ x: walk?.me.x || 0, y: walk?.me.y || 0, z: walk?.me.z || 0, native: nativeWalk, aerial: !walk, tier });
    if (walk) walk.update(dt, t); else applyCam();
    fauna?.update(dt, walk?.me || {}, !!walk && !nativeWalk);
    if (hubInterior) for (const light of hubInterior.lights) light.visible = nativeWalk;
    let occupiedRoom = null;
    if (walk && walk.me.y < 3) for (const r of rooms.values()) {
      if (Math.hypot(walk.me.x - r.group.position.x, walk.me.z - r.group.position.z) < (r.group.userData.podR || POD_R) - 0.45) { occupiedRoom = r; break; }
    }
    const occupiedHome = walk && !nativeWalk ? homeSurfaces?.insideAt(walk.me.x, walk.me.z, walk.me.y) : null;
    interiorLight += ((occupiedRoom || occupiedHome || nativeWalk ? 1 : 0) - interiorLight) * (1 - Math.exp(-dt * 4));
    if (occupiedRoom) {
      const p = occupiedRoom.group.position, height = occupiedRoom.group.userData.dome?.userData.wallH || 4.4;
      bendPoint(roomKey.position.set(p.x - 2.2, height - 0.65, p.z + 1.8));
      bendPoint(roomFill.position.set(p.x + 3.5, 2.6, p.z - 2.8));
    } else if (occupiedHome) {
      const p = occupiedHome, floor = p.floorY ?? p.y + 0.08, ceiling = p.ceilingY ?? p.y + p.h * 0.9;
      bendPoint(roomKey.position.set(p.x - 0.5, ceiling - 0.25, p.z + p.side * 0.5));
      bendPoint(roomFill.position.set(p.x + 0.8, floor + 1.4, p.z - p.side * p.d * 0.25));
    }
    roomKey.intensity = nativeWalk ? 0 : (occupiedHome ? 7 : 22) * interiorLight; roomFill.intensity = (nativeWalk ? 0 : occupiedHome ? 1.5 : (tier === 'low' ? 3 : 6)) * interiorLight;
    sun.intensity = 3.4 - 1.5 * interiorLight; hemi.intensity = 0.5 - 0.16 * interiorLight; S.environmentIntensity = 0.95 - 0.35 * interiorLight;
    S.fog.density = walk && !nativeWalk ? 0.0024 * (1 - interiorLight) : 0; // aerial haze: the far side of the ring softens with distance
    spin += dt * SPIN; if (S.backgroundRotation) S.backgroundRotation.set(0, 0, -spin); drift.update(t, spin);
    if (walk) ringCam(walk.cam, rwalk, walk.me.x); else ringCam(cam, rcam, view.target.x);
    if (cine) cineUpdate(dt); else if (aerial.on) aerialCam(dt);

    const ac = walk ? rwalk : aerial.on ? acam : rcam;
    if (now - tScreens > (tier === 'low' ? 250 : 100)) {
      tScreens = now; frust.setFromProjectionMatrix(m4.multiplyMatrices(ac.projectionMatrix, ac.matrixWorldInverse));
      for (const s of screens) {
        const r = s.room && rooms.get(s.room.slug);
        if (!r || (!aerial.on && (walk ? Math.hypot(walk.me.x - r.group.position.x, walk.me.z - r.group.position.z) < 48 : view.h < 135)
          && frust.containsPoint(bendPoint(v.copy(r.group.position))))) drawScreen(s, t);
      }
    }
    const nextLightTick = Math.floor(t * 6), updateLights = nextLightTick !== lightTick; lightTick = nextLightTick;
    for (const r of rooms.values()) {
      const g = r.group;
      if (g.userData.born) { const k = Math.min(1, (now - g.userData.born) / 900); const e = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; g.scale.y = Math.max(0.01, e); if (k >= 1) { g.scale.y = 1; delete g.userData.born; } }
      const mf = g.userData.mf;
      if (mf && updateLights) {
        const colors = mf.userData.lights;
        for (let i = 0; i < 28; i++) { const color = ((i * 7 + lightTick) % 11) < 6 ? ledOn : ledOff; for (let j = 0; j < 4; j++) colors.setXYZ(i * 4 + j, color.r, color.g, color.b); }
        colors.needsUpdate = true;
      }
    }
    ghostMat.opacity = 0.035 + 0.02 * Math.sin(t * 1.4); ghostLine.opacity = 0.16 + 0.1 * Math.sin(t * 1.4);
    if (habitatG) { const whole = !!walk || aerial.on || view.h * Math.min(1, innerWidth / innerHeight) > 170; for (const c of habitatG.userData.cut) c.visible = whole; }
    if (center.userData.tip) center.userData.tip.visible = (t % 1.6) < 0.25;
    for (const r of rooms.values()) { const bc = r.group.userData.beacon; if (bc) bc.visible = ((t + r.room.cell.x * 0.37 + r.room.cell.z * 0.61) % 2.2) < 0.5; }
    for (const s of slotGroup.children) { if (!s.userData.f) continue; const f = s.userData.f.userData.fill; const hot = hoverSlot && hoverSlot.x === s.userData.f.userData.pick.cell.x && hoverSlot.z === s.userData.f.userData.pick.cell.z; f.opacity = placing ? (hot ? 0.45 : 0.12 + 0.1 * Math.sin(t * 4)) : hot ? 0.08 : 0; }
    // labels
    labelLayer.classList.toggle('walking', !!walk);
    // the Tribe Center sign hangs over the gate; room labels that would overlap a nearer one shrink to their icon
    const zf = clamp(90 / view.h, 0.62, 1.15), placed = [];
    bendPoint(v.set(9.6, 11.5, 9.6)).project(rcam);
    { const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; centerLabel.style.transform = `translate(${x | 0}px,${y | 0}px) translate(-50%,-100%)`; placed.push([x, y, (150 * zf) / 2, 34 * zf]); }
    const lab = [];
    for (const r of rooms.values()) {
      if (!r.label) continue;
      v.copy(r.group.position); v.y = (r.group.userData.top || 6) + 1.4; bendPoint(v).project(rcam);
      const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight, vis = v.z < 1 && x > -100 && x < innerWidth + 100 && y > -40 && y < innerHeight + 40;
      r.label.style.transform = `translate(${x | 0}px,${y | 0}px) translate(-50%,-100%)`; r.label.hidden = !vis;
      if (vis) lab.push({ r, x, y });
    }
    lab.sort((a, b) => b.y - a.y);
    for (const { r, x, y } of lab) {
      const hw = (40 + r.room.name.length * 8.2) * zf / 2, h = 34 * zf;
      const hit = placed.some(([px, py, pw, ph]) => Math.abs(x - px) < hw + pw + 4 && Math.abs(y - py) < (h + ph) / 2 + 2);
      r.label.classList.toggle('mini', hit);
      placed.push(hit ? [x, y, 16 * zf, h] : [x, y, hw, h]);
    }
    labelLayer.style.setProperty('--z', clamp(90 / view.h, 0.62, 1.15).toFixed(3));
    for (const p of peers.values()) {
      p.m.visible = !walk; p.tag.hidden = !!walk;
      p.x += (p.tx - p.x) * (1 - Math.exp(-dt * 5)); p.z += (p.tz - p.z) * (1 - Math.exp(-dt * 5));
      p.m.position.set(p.x, 3 + Math.sin(t * 2 + p.x) * 0.3, p.z); p.m.rotation.y = t;
      v.copy(p.m.position); v.y += 1.6; bendPoint(v).project(rcam); p.tag.style.transform = `translate(${((v.x + 1) / 2 * innerWidth) | 0}px,${((1 - v.y) / 2 * innerHeight) | 0}px) translate(-50%,-100%)`;
    }
    if (hubFixed) { hubFixed.visible = aerial.on || !!walk; hubFixed.matrix.copy(HUB_T).multiply(tmpM.makeRotationZ(-spin)).multiply(HUB_B); }
    { const i = batchQueue.findIndex(q => now >= q.at); if (i >= 0) batchStatic(batchQueue.splice(i, 1)[0].root); } // one area per frame
    bender.pass();
    // hover lift: the hovered room rises off the land (applied after bending, so nothing is re-baked)
    for (const [slug, r] of rooms) {
      const goal = !walk && !aerial.on && slug === hoverRoom ? 1 : 0; r.lift = (r.lift || 0) + (goal - (r.lift || 0)) * Math.min(1, dt * 10);
      if (r.lift < 0.01) continue;
      const lx = r.group.position.x, up = bendDir(lx, new THREE.Vector3(0, 1.3 * r.lift, 0)); liftM.makeTranslation(up.x, up.y, up.z);
      r.group.traverseVisible(o => { if (o.isMesh || o.isLine || o.isSprite || o.isPoints) o.matrixWorld.premultiply(liftM); });
    }
    let rendered;
    if (pipe) {
      pipeCamera.copy(ac); pipeCamera.matrixAutoUpdate = pipeCamera.matrixWorldAutoUpdate = false;
      rendered = pipe.render();
    } else rendered = R.render(S, ac);
    frames++; if (now - fpsT > 1000) { fps = frames * 1000 / (now - fpsT); frames = 0; fpsT = now; if (tierName === 'auto' && now >= autoReadyAt && fps < 32 && document.visibilityState === 'visible') { if (++lowFor >= 3) { const i = ORDER.indexOf(tier); if (i > 0) { tier = ORDER[i - 1]; Q = TIERS[tier]; applyQuality(); } lowFor = 0; } } else lowFor = 0; }
    return rendered;
  }
  const frameSignal = createFrameSignal(drawFrame);
  applyCam();
  R.setAnimationLoop(frameSignal.frame);

  // ---------- public surface
  return {
    backend, get tier() { return tier; }, get tierName() { return tierName; }, setTier, get fps() { return fps; },
    afterNextFrame: frameSignal.afterNextFrame,
    async setRooms(list) {
      styleOf.clear(); for (const [slug, style] of reservedStyles) styleOf.set(slug, style); for (const rm of [...list].sort((a, b) => a.slug < b.slug ? -1 : 1)) pickStyle(rm.slug);
      for (const r of rooms.values()) disposeRoom(r); rooms.clear();
      const built = await Promise.all(list.map(room => buildRoom(room, false)));
      for (const r of built) { rooms.set(r.room.slug, r); makeLabel(r); queueBatch(r.group, 2500); queueBatch(r.group, 9000); }
      rebuildIsland();
      fitAll(true);
      autoReadyAt = performance.now() + 8000;
    },
    async upsertRoom(room, animate = true) {
      const old = rooms.get(room.slug);
      // Voting often arrives through both its response and SSE. Keep the existing
      // furniture and GPU resources when the visible building has not changed.
      if (old && roomAppearance(old.room) === roomAppearance(room)) {
        old.room = room;
        for (const screen of screens) if (screen.room?.slug === room.slug) screen.room = room;
        return old;
      }
      const r = await buildRoom(room, animate);
      if (old) disposeRoom(old); rooms.set(room.slug, r); makeLabel(r); rebuildIsland(); queueBatch(r.group, 3000); return r;
    },
    removeRoom(slug) { const r = rooms.get(slug); styleOf.delete(slug); if (r) { disposeRoom(r); rooms.delete(slug); rebuildIsland(); } },
    room: slug => rooms.get(slug)?.room, rooms: () => [...rooms.values()].map(r => r.room),
    setSlots, focus, fitAll, setPlacing, get placing() { return !!placing; },
    zoom: f => { view.goalH = clamp((view.goalH || view.h) * f, H_MIN, H_MAX); },
    center: () => ({ x: +view.target.x.toFixed(1), z: +view.target.z.toFixed(1) }),
    setPeer, removePeer,
    // walk mode
    S, R, PAL, CELL, loadModel, labelLayer,
    orbitView: () => ({ az: aerial.az, el: aerial.el, distance: aerial.d }),
    setAerial, setHomes, arrive, setFleet, hangarSpawn, hangarInfo: () => hangarBox && { x0: hangarBox.X0, z0: hangarBox.Z0, w: hangarBox.L, d: hangarBox.D, y: hangarBox.y, ship: starterBerth() }, get arriving() { return !!cine; }, get aerial() { return aerial.on; },
    setNativeWalk, beginTransit, beginMonorail, get nativeWalk() { return nativeWalk; }, get inTransit() { return !!transitRide || railBoarding || !!monorail?.riding; },
    setWalk(w) { if (!w) cancelMonorail(); if (w && aerial.on) setAerial(false, false); walk = w; if (w) { w.cam.aspect = innerWidth / innerHeight; w.cam.updateProjectionMatrix(); } buildPipeline(); if (!w) applyCam(); },
    shadowAt(p, ext = 40) { placeSun(p, ext); },
    blockers: () => { if (nativeWalk) return hubInterior?.blockers || []; const out = [...centerBlockers, ...lotBlockers, ...stationBlk, ...treeBlk, ...hangarBlk, ...(transit?.blockers || []), ...(habitatRoutes?.blockers || []), ...(waterways?.blockers || []), ...(monorail?.blockers || []), ...(futurePlots?.blockers || []), ...(homeInteriors?.blockers() || []), ...(walk && homeSurfaces ? homeSurfaces.blockersNear(walk.me.x, walk.me.z) : []), ...(walk && roofGardens ? roofGardens.blockersNear(walk.me.x, walk.me.z) : [])]; for (const r of rooms.values()) out.push(...r.blockers); return out; },
    seats: () => { const out = []; for (const r of rooms.values()) out.push(...r.seats); return out; },
    interactions: () => { if (nativeWalk) return [...(hubInterior?.interactions || []), ...(spokeTransit?.hub || [])]; const out = [...(monorail?.interactions || []), ...(spokeTransit?.ground || []), { kind: 'transit', x: -34, y: 24, z: 112, radius: 2.8, label: 'Lift to central hub concourse', destination: { native: true, x: 0, y: 194, z: 94 } }]; out.push(...hubInteractions, ...arkInteractions); for (const r of rooms.values()) out.push(...r.interactions); if (homeInteriors?.group.visible) out.push(...homeInteriors.interactions()); return out; },
    // the whole band of land around the ring is walkable
    walkCells: () => { const set = new Set(); for (let x = -XC - 1; x <= XC; x++) for (let z = -6; z <= 5; z++) set.add(x + ',' + z); if (hangarBox) for (const c of hangarBox.cells) set.add(c); return set; },
    cityCells: () => { const set = new Set(['-1,-1', '-1,0', '0,-1', '0,0', ...FOOD.cells, ...PARK.cells]); for (const r of rooms.values()) set.add(r.room.cell.x + ',' + r.room.cell.z); for (const c of slots) set.add(c.x + ',' + c.z); if (hangarBox) for (const c of hangarBox.cells) set.add(c); return set; },
    RING_C,
    habitatSpawn: () => ({ x: -65, y: 24, z: 78.9, spread: 0, pitch: -0.16, firstPerson: true, fov: 70, lookAt: { x: 60, y: 30, z: -15 } }),
    habitatLandmarks: () => ({ sectors: HABITAT_SECTORS, ramps: HABITAT_RAMPS, monorail: MONORAIL_STATIONS, lake: waterways?.group.userData.lakeOutline || [], futurePlots: FUTURE_PLOTS.filter(p => !futureExcluded.has(p.id)) }),
    habitatInfo: () => ({ homes: habitatG?.userData.homeSites || [], futurePlots: futurePlots?.group.userData.plotCount || 0, furnishings: homeInteriors?.stats?.() || homeInteriors?.group.userData || null, roofGardens: roofGardens?.stats(), lake: waterways?.stats(), monorail: monorail?.stats() }),
    ceilingAt: (x, z, y) => nativeWalk ? null : homeSurfaces?.ceilingAt(x, z, y),
    lotSigns: () => lotSigns, inShell, surfaceAt, podAt: (x, z) => shell.pods.find(p => Math.hypot(x - p.x, z - p.z) < p.r),
    projectFlat(p, native = nativeWalk) { if (!native) bendPoint(p); return p.project(walk ? rwalk : rcam); },
    bendRay(r) { if (!nativeWalk) { bendDir(r.origin.x, r.direction); bendPoint(r.origin); } return r; },
    project(x, y, z) { const q = bendPoint(new THREE.Vector3(x, y, z)).project(rcam); return [(q.x * 0.5 + 0.5) * innerWidth, (-q.y * 0.5 + 0.5) * innerHeight]; }, // test helper
    // the developer editor's view of the world: what can be moved, and the cameras to pick and drag with
    editCtx: () => ({ walk: !!walk, pickCam: walk ? rwalk : rcam, flatCam: walk ? walk.cam : cam, relayout: rebuildIsland,
      targets: [{ key: 'center', group: center }, ...(stairs?.well ? [{ key: 'well', group: stairs.well }] : []), ...[...rooms.values()].map(r => ({ key: 'room:' + r.room.slug, group: r.group, building: true }))] }),
    ambientPlaces: () => ({ food: [[FOOD.x, FOOD.z], [centerSpawn.x, centerSpawn.z]], green: [[PARK.x, PARK.z], ...soundSpots.fields], water: soundSpots.ponds }),
    centerSpawn, slots: () => slots, occluders: () => pickables.filter(o => o.userData.pick?.kind !== 'slot' && !o.userData.floor && !o.userData.noOcc), stairs: () => stairs,
    mainframes: () => [...rooms.values()].filter(r => r.group.userData.mfPos).map(r => ({ slug: r.room.slug, x: r.group.position.x + r.group.userData.mfPos[0], z: r.group.position.z + r.group.userData.mfPos[1] })),
    styles: () => Object.fromEntries([...styleOf].map(([k, v]) => [k, ST.pod.STYLES[v]])),
    debug: { view, applyCam, cam, R, S },
  };
}
function at(o, x, y, z) { o.position.set(x, y, z); return o; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, +v || 0)); }


// Notify after a frame that began after registration. Async renderers must settle
// before another frame starts or the UI can call that scene ready.
export function createFrameSignal(draw, reportError = error => console.error(error)) {
  const waiting = new Set();
  let inFlight = false, failed = false;
  function finish(batch, error, rejected = false) {
    if (rejected && !failed) reportError(error);
    failed = rejected;
    for (const listener of batch) {
      if (!waiting.delete(listener)) continue;
      try { if (rejected) listener.onError?.(error); else listener.callback(); }
      catch (callbackError) { reportError(callbackError); }
    }
  }
  return {
    afterNextFrame(callback, onError) {
      if (typeof callback !== 'function') throw new TypeError('A frame callback is required');
      const listener = { callback, onError }; waiting.add(listener);
      return () => waiting.delete(listener);
    },
    frame() {
      if (inFlight) return;
      const batch = [...waiting];
      try {
        const rendered = draw();
        if (rendered && typeof rendered.then === 'function') {
          inFlight = true;
          return Promise.resolve(rendered).then(
            () => { inFlight = false; finish(batch); },
            error => { inFlight = false; finish(batch, error, true); },
          );
        }
        finish(batch);
      } catch (error) { finish(batch, error, true); }
    },
  };
}
