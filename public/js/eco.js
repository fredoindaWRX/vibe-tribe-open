// The ring is a closed habitat, so its land has to feed and clean itself. Beyond the city the band of land is split
// into zones a real settlement would need: orchards and crop fields for food, a wetland that filters the river water,
// forest for air and timber, pasture and a flower meadow for pollinators. Each room's yard also shows what the
// business does: a film studio gets cameras and floodlights, a farm gets crop rows, a history app gets statues.
// Every model and texture here is CC0 from Poly Haven (see CREDITS.md).
import * as THREE from 'three/webgpu';

// ---------- what each business looks like outside its dome
// props: [model, height in metres]; ground: [texture, metres per tile]; plants: which planting lines the yard
export const SECTORS = {
  farm:      { label: 'Agriculture', ground: ['farm_soil', 4], plants: 'crops', props: [['wooden_barrels_01', 1.2], ['wooden_crate_01', 0.8], ['watering_can_metal_01', 0.45], ['wooden_crate_01', 0.8]] },
  media:     { label: 'Media studio', ground: ['hangar_concrete_floor', 6], plants: 'shrubs', props: [['vintage_video_camera', 1.7], ['flood_lights', 3.2], ['filmstrip_projector_8mm', 1.1], ['Megaphone_01', 0.8]] },
  phone:     { label: 'Telecom', ground: ['anti_skid_tiles', 3], plants: 'shrubs', props: [['korean_public_payphone_01', 2.3], ['vintage_radio_transceiver', 0.8], ['flood_lights', 3.2], ['plastic_crate_02', 0.8]] },
  health:    { label: 'Health and fitness', ground: ['leafy_grass', 4], plants: 'shrubs', props: [['football', 0.5], ['plastic_bottle_gallon', 0.6], ['painted_wooden_bench', 1], ['potted_plant_02', 1.3]] },
  calm:      { label: 'Focus and calm', ground: ['flower_scattered_dirt', 4], plants: 'flowers', props: [['vintage_grandfather_clock_01', 2.4], ['painted_wooden_bench', 1], ['wooden_lantern_01', 1.5], ['potted_plant_02', 1.3]] },
  history:   { label: 'History and stories', ground: ['forest_leaves_02', 4], plants: 'ruins', props: [['horse_statue_01', 2.2], ['marble_bust_01', 1.1], ['antique_ceramic_vase_01', 1.1], ['book_encyclopedia_set_01', 0.5]] },
  creative:  { label: 'Design and portfolios', ground: ['wood_chip_path', 4], plants: 'flowers', props: [['painted_wooden_cabinet', 1.8], ['ceramic_vase_02', 0.9], ['spray_paint_bottles', 0.45], ['potted_plant_02', 1.3]] },
  web:       { label: 'Web studio', ground: ['rubber_tiles', 3], plants: 'shrubs', props: [['television_02', 1.3], ['plastic_crate_02', 0.8], ['lightbulb_led', 0.7], ['gaming_console', 0.4]] },
  community: { label: 'Community', ground: ['hexagonal_concrete_paving', 3], plants: 'flowers', props: [['painted_wooden_bench', 1], ['wooden_lantern_01', 1.5], ['brass_diya_lantern', 0.7], ['potted_plant_02', 1.3]] },
  tech:      { label: 'Technology', ground: ['metal_plate', 3], plants: 'shrubs', props: [['flood_lights', 3.2], ['vintage_radio_transceiver', 0.8], ['television_02', 1.3], ['plastic_crate_02', 0.8]] },
};
const RULES = [
  ['farm', /\b(agri\w*|farm\w*|crops?|harvest\w*|orchard|vegetables?|gardening|greenhouse|livestock|seeds?)\b/],
  ['media', /\b(youtube|stream\w*|video\w*|film\w*|podcast\w*|music|broadcast\w*|twitch)\b/],
  ['phone', /\b(phones?|calls?|receptionist|telecom\w*|sms)\b/],
  ['health', /\b(workouts?|fitness|health\w*|gym|meals?|nutrition|wellness|medical)\b/],
  ['calm', /\b(focus|timer|pomodoro|meditat\w*|calm|sleep|mindful\w*)\b/],
  ['history', /\b(history|historical|myths?|mytholog\w*|stories|ancient|museum)\b/],
  ['creative', /\b(portfolios?|design\w*|art|artists?|freelanc\w*|photo\w*|creative)\b/],
  ['community', /\b(community|club|square|members|meetups?|collaborators?)\b/],
  ['web', /\b(wordpress|websites?|web design|landing pages?)\b/],
];
export function sectorOf(room) {
  if (room.sector && SECTORS[room.sector]) return room.sector;
  const text = [room.name, room.tagline, room.description, room.icon].join(' ').toLowerCase();
  for (const [k, re] of RULES) if (re.test(text)) return k;
  return 'tech';
}

// ---------- land zones, following the 1975 NASA Stanford torus study: the ring is cut into six equal sections that
// alternate between homes and farming, with a spoke landing in the middle of each. Farm sections hold crop fields, fish
// ponds that also clean the water, and animal pasture; home sections get parks, fruit orchards and woods.
export const ZONES = {
  orchard: { label: 'Fruit orchard', ground: ['leafy_grass', 4], tint: 0xa9c98e },
  farm:    { label: 'Grain fields', ground: ['farm_furrows', 5] },
  farm2:   { label: 'Vegetable and soy beds', ground: ['farm_soil', 4] },
  wetland: { label: 'Fish ponds and water treatment', ground: ['mud_forest', 4] },
  forest:  { label: 'Park woods', ground: ['forest_floor', 4] },
  pasture: { label: 'Animal pasture', ground: ['sparse_grass', 5], tint: 0xa8c487 },
  meadow:  { label: 'Public park', ground: ['flower_scattered_dirt', 4] },
};
export const SECTIONS = 6;
// x: cell column; cell: cell size; circ: ring circumference
export function zoneAt(x, cell = 16, circ = 1256.6) {
  const L = circ / SECTIONS, xf = (x + 0.5) * cell, k = Math.round(xf / L), t = (xf - k * L) / L, sec = ((k % SECTIONS) + SECTIONS) % SECTIONS;
  if (sec % 2 === 1) return t < -0.2 ? 'farm' : t < 0.05 ? 'farm2' : t < 0.25 ? 'wetland' : 'pasture';
  if (sec === 0) return 'orchard'; // the city's own section, past its park belt
  return Math.abs(t) < 0.12 ? 'meadow' : t < 0 ? 'orchard' : 'forest';
}

// ---------- instancing: one InstancedMesh per mesh of a model, all within one cell (so it bends as one piece)
const partsCache = new WeakMap();
function partsOf(model) {
  let p = partsCache.get(model); if (p) return p;
  model.updateMatrixWorld(true); p = [];
  model.traverse(o => { if (o.isMesh) p.push({ g: o.geometry, m: o.material, mw: o.matrixWorld.clone() }); });
  partsCache.set(model, p); return p;
}
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), YA = new THREE.Vector3(0, 1, 0);
// list: [x, y, z, rotY, scale] in the group's space
export function instances(model, list, shadows = true) {
  const g = new THREE.Group(); if (!model || !list.length) return g;
  for (const part of partsOf(model)) {
    const im = new THREE.InstancedMesh(part.g, part.m, list.length);
    list.forEach(([x, y, z, r, s], i) => { M4.compose(V.set(x, y, z), Q.setFromAxisAngle(YA, r), SC.set(s, s, s)).multiply(part.mw); im.setMatrixAt(i, M4); });
    im.castShadow = shadows; im.receiveShadow = true; im.userData.noOcc = true; im.computeBoundingSphere(); g.add(im);
  }
  return g;
}
export const heightOf = m => (m?.userData.top || 1);

// instances spread over the whole ring: each one is carried onto the ring on its own, so the mesh is marked
// ringNative and the bender leaves it alone. list: flat world [x, y, z, rotY, scale]
export function ringInstances(model, list, frameAt, shadows = true) {
  const g = new THREE.Group(); if (!model || !list.length) return g;
  const F = new THREE.Matrix4();
  for (const part of partsOf(model)) {
    const im = new THREE.InstancedMesh(part.g, part.m, list.length);
    list.forEach(([x, y, z, r, s], i) => { M4.compose(V.set(x, y, z), Q.setFromAxisAngle(YA, r), SC.set(s, s, s)).multiply(part.mw); im.setMatrixAt(i, frameAt(x, F).multiply(M4)); });
    im.castShadow = shadows; im.receiveShadow = true; im.userData.noOcc = true; im.userData.ringNative = true; im.frustumCulled = false; g.add(im);
  }
  g.userData.ringNative = true; return g;
}

// a square of ground with a round hole for the dome; UVs in metres / tile so textures keep their real size
export function yardGeometry(size, hole, tile) {
  const h = size / 2, sh = new THREE.Shape([new THREE.Vector2(-h, -h), new THREE.Vector2(h, -h), new THREE.Vector2(h, h), new THREE.Vector2(-h, h)]);
  sh.holes.push(new THREE.Path().absarc(0, 0, hole, 0, Math.PI * 2, true));
  const g = new THREE.ShapeGeometry(sh, 48).rotateX(-Math.PI / 2);
  const P = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / tile, P.getZ(i) / tile);
  return g;
}
export function plotGeometry(cx, cz, size, tile, y = 0.01, seg = 4) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2).translate(cx, y, cz);
  const P = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / tile, P.getZ(i) / tile);
  return g;
}
