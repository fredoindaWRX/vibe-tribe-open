// Walk mode: step inside the castle as a person. Third-person camera, a minimap so nobody gets lost,
// seats to work or hang out at, a shared focus timer, chat bubbles and other people walking around.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { dress, tick as wearTick } from './wear.js';
import { clayPerson, clothRegions } from './people.js';
import { createAmbience } from './ambience.js';

const WORK = new Set(['office_chair', 'bar_stool']);
const QUIET_PLACES = { food: [], green: [], water: [] };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createWalk(world, ui) {
  const { S, CELL } = world;
  const $ = s => document.querySelector(s);
  const look = new THREE.Vector3();
  const cam = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1800);
  const canvas = $('#world');
  let active = false, yaw = Math.PI * 1.25, pitch = 0.38, dist = 8, fp = false; // fp: first person (scroll all the way in, or V)
  let entryViewRestore = null;
  const setFP = on => { fp = on; if (!on && dist < 3) dist = 8; if (on) dist = 0; ui.toast?.(on ? 'First person · drag to look anywhere · V to step back' : 'Third person'); };
  const me = { x: 0, z: 0, ry: 0, mv: 0, seat: null, em: '', emT: 0, k: localStorage.getItem('vt.k') || (Math.random() < 0.5 ? 'm' : 'f'), focusEnd: 0 };
  localStorage.setItem('vt.k', me.k);

  // ---------- avatars: clay-style people (Quaternius Universal Base Characters + Animation Library, CC0)
  const AV = {};
  const amb = createAmbience(), wake = () => { if (active && amb.on) amb.start(); };
  addEventListener('pointerdown', wake); addEventListener('keydown', wake);
  const audioPlaces = () => world.inTransit || world.nativeWalk ? QUIET_PLACES : world.ambientPlaces?.() || QUIET_PLACES;
  let avReady = null;
  // the Sitting clips put the seat of the trousers about 0.43 m up and the hips 0.3 m behind the feet
  const SIT_H = 0.43, SIT_Z = 0.28;
  function loadAvatars() {
    if (avReady) return avReady;
    const L = new GLTFLoader();
    // a man and a woman on one shared UE-style rig; every clip comes from the animation library on the same skeleton,
    // so clips bind by bone name with no retargeting. Only rotations (plus the pelvis's own movement) are kept, so
    // the library mannequin's proportions never stretch our people.
    const NAMES = { Idle_Loop: 'idle', Walk_Loop: 'walk', Jog_Fwd_Loop: 'run', Sitting_Idle_Loop: 'sit', Sitting_Talking_Loop: 'sitwork', Idle_Talking_Loop: 'agree', Dance_Loop: 'dance' };
    return avReady = Promise.all(['m', 'f', 'anims'].map(k => L.loadAsync(`/assets/avatars/person_${k}.glb`))).then(([gm, gf, ga]) => {
      const clips = ga.animations.filter(c => NAMES[c.name]).map(c => { const k = c.clone(); k.name = NAMES[c.name];
        k.tracks = k.tracks.filter(t => t.name.endsWith('.quaternion') || t.name === 'pelvis.position'); return k; });
      for (const [kind, g, h] of [['m', gm, 1.8], ['f', gf, 1.7]]) {
        const s = g.scene; s.updateMatrixWorld(true);
        s.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (/superhero/i.test(o.name) || /Superhero/.test(o.material?.name || '')) clothRegions(o); } });
        const bb = new THREE.Box3().setFromObject(s), tall = Math.max(0.3, bb.max.y - bb.min.y);
        AV[kind] = { s, k: h / tall, clips };
      }
    });
  }
  function makeAvatar(col, kind) {
    const g = new THREE.Group(); S.add(g);
    const av = { g, col, kind: kind === 'f' ? 'f' : 'm', ready: false, tag: document.createElement('div'), tagKey: '', bubKey: '' };
    av.tag.className = 'tag'; world.labelLayer.append(av.tag);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.38, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, toneMapped: false, depthWrite: false }));
    ring.position.y = 0.03; g.add(ring); av.ring = ring;
    loadAvatars().then(() => build(av)); return av;
  }
  function build(av) {
    const src = AV[av.kind]; if (!src) return; if (av.m) av.g.remove(av.m);
    const m = SkeletonUtils.clone(src.s); m.scale.multiplyScalar(src.k); av.g.add(m); av.m = m;
    av.mixer = new THREE.AnimationMixer(m); av.act = {}; for (const c of src.clips) av.act[c.name] = av.mixer.clipAction(c); av.cur = 'idle'; av.act.idle.play();
    const BN = { RightArm: 'upperarm_r', RightForeArm: 'lowerarm_r', LeftArm: 'upperarm_l', LeftForeArm: 'lowerarm_l', LeftUpLeg: 'thigh_l', RightUpLeg: 'thigh_r', LeftLeg: 'calf_l', RightLeg: 'calf_r', Hips: 'pelvis', Spine: 'spine_01' };
    av.bones = {}; m.traverse(o => { if (o.isBone) for (const k in BN) if (o.name === BN[k]) av.bones[k] = o; });
    // clay people: matte, hand-made colours; the shirt follows the player's colour, skin tone and hair vary per person
    av.base = clayPerson(m, av.col, av.kind);
    dressAv(av);
    av.hips0 = av.bones.Hips ? av.bones.Hips.position.clone() : null; av.ready = true;
  }
  // store items worn on an avatar (see wear.js); itemOf resolves ids against the current catalog
  let itemOf = () => null;
  function dressAv(av) { if (av.m && av.base) dress(av.m, av.look || '', itemOf, av.base, av === mine ? ui.name?.() : av.n); }
  function dropAvatar(av) { S.remove(av.g); av.tag.remove(); }
  function play(av, name, fade = 0.25) { if (!av.ready || av.cur === name || !av.act[name]) return; const a = av.act[name], b = av.act[av.cur]; a.reset().fadeIn(fade).play(); if (b) b.fadeOut(fade); av.cur = name; }
  const RX = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), ax = new THREE.Vector3();
  const WAVE = { up: 2.2, fore: -0.9 }, CHEER = -2.7; // world-axis arm turns (radians) for the wave and cheer emotes
  function rotW(b, a) { b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(qb).invert(); ax.copy(RX).applyQuaternion(qb); b.quaternion.premultiply(qa.setFromAxisAngle(ax, a)); b.updateMatrixWorld(true); }
  function pose(av, t, mv, seated, em, emT, dt) {
    if (!av.ready) return; const e = Date.now() - emT < 3500 ? em : '';
    play(av, seated ? (seated === 2 && av.act.sitwork ? 'sitwork' : 'sit') : mv === 2 ? 'run' : mv === 1 ? 'walk' : e && av.act[e] ? e : 'idle');
    av.mixer.update(dt); wearTick(av.m, t); const B = av.bones;
    av.m.position.z = seated ? SIT_Z : 0; // slide forward so the hips, not the heels, land on the seat
    if ((e === 'wave' || e === 'cheer') && !seated && B.RightArm) {
      av.g.updateMatrixWorld(true); const gq = av.g.getWorldQuaternion(qa).clone();
      if (e === 'wave') { RX.set(0, 0, 1).applyQuaternion(gq); rotW(B.RightArm, WAVE.up); RX.set(1, 0, 0).applyQuaternion(gq); rotW(B.RightForeArm, WAVE.fore + Math.sin(t * 9) * 0.35); }
      else { RX.set(1, 0, 0).applyQuaternion(gq); rotW(B.RightArm, CHEER); rotW(B.LeftArm, CHEER); }
    }
  }
  const v3 = new THREE.Vector3();
  function placeTag(av, n, sub, say, sayT) {
    const key = n + '|' + sub; if (av.tagKey !== key) { av.tagKey = key; av.tag.innerHTML = `<span class="bub" hidden></span><span class="n"><i style="background:${esc(av.col)}"></i>${esc(n)}</span>${sub ? `<span class="s">${esc(sub)}</span>` : ''}`; }
    const b = av.tag.firstChild, live = say && Date.now() - sayT < 9000, bk = live ? say + sayT : ''; if (bk !== av.bubKey) { av.bubKey = bk; b.hidden = !live; b.textContent = live ? say : ''; }
    world.projectFlat(v3.set(av.g.position.x, av.g.position.y + 2.15, av.g.position.z), !!av.g.userData.ringNative);
    const d = cam.position.distanceTo(av.g.position), vis = active && v3.z < 1 && Math.abs(v3.x) < 1.2 && Math.abs(v3.y) < 1.2 && d < 45;
    av.tag.style.display = vis ? '' : 'none';
    if (vis) av.tag.style.transform = `translate(${(v3.x * 0.5 + 0.5) * innerWidth}px,${(-v3.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-100%) scale(${clamp(11 / d, 0.6, 1.05)})`;
  }

  // ---------- where you can walk: the castle's lots, minus walls, towers and furniture
  let blockers = [], cells = new Set(), seats = [], frames = [], signs = [], interactions = [], refreshT = 0;
  function refresh() { blockers = world.blockers(); cells = world.walkCells(); seats = world.seats(); frames = world.mainframes(); signs = world.lotSigns?.() || []; interactions = world.interactions?.() || []; }
  function segDist(px, pz, [ax, az, bx, bz]) { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, t = clamp(((px - ax) * dx + (pz - az) * dz) / l, 0, 1); return Math.hypot(px - ax - t * dx, pz - az - t * dz); }
  // no invisible walls: the only limits are real surfaces. You can step up 0.6 m; anything higher is a wall (jump or
  // climb it with Space); walk off a terrace, the river bank or the lookout and you fall to whatever is below.
  const G = (x, z) => world.surfaceAt ? world.surfaceAt(x, z) : 0;
  const BLOCKER_LEVEL_RANGE = 3.5;
  const onBlockerLevel = (b, y) => Number.isFinite(b.minY) && Number.isFinite(b.maxY)
    ? y + 2.05 > b.minY && y < b.maxY
    : Math.abs(y - (Number.isFinite(b.y) ? b.y : 0)) <= BLOCKER_LEVEL_RANGE;
  function walkable(x, z, y = me.y) {
    const g = G(x, z); if (g > y + 0.6) return false;
    const R = 0.32;
    for (const b of blockers) {
      if (!onBlockerLevel(b, y)) continue;
      if (b.c) { if (Math.hypot(x - b.c[0], z - b.c[1]) < b.r + R) return false; }
      else if (b.s) { if (segDist(x, z, b.s) < b.r + R) return false; }
      else if (b.b) { if (x > b.b[0] - R && x < b.b[1] + R && z > b.b[2] - R && z < b.b[3] + R) return false; }
    }
    return true;
  }
  function camOk(x, z, y) { // the camera stays inside the station's glass and out of columns and planters
    if (G(x, z) > y - 0.15) return false;
    if (world.inShell && !world.inShell(x, y, z)) return false;
    for (const b of blockers) {
      if (!onBlockerLevel(b, y)) continue;
      if (b.c) { if (Math.hypot(x - b.c[0], z - b.c[1]) < b.r) return false; }
      else if (b.s) { if (b.r > 0.6 && segDist(x, z, b.s) < b.r) return false; }
      else if (b.b) { if (x > b.b[0] && x < b.b[1] && z > b.b[2] && z < b.b[3]) return false; }
    }
    return true;
  }
  function moveTo(nx, nz) { if (walkable(nx, nz)) { me.x = nx; me.z = nz; } else if (walkable(nx, me.z)) me.x = nx; else if (walkable(me.x, nz)) me.z = nz; }
  function findFree(x, z) { for (let r = 0; r < 12; r += 0.5) for (let a = 0; a < 6.28; a += 0.5) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (walkable(px, pz)) return [px, pz]; } return [x, z]; }

  // ---------- input
  const keys = new Set(); let joy = { x: 0, y: 0 }, drag = null;
  function pauseInput() { keys.clear(); joy = { x: 0, y: 0 }; drag = null; $('#joy i').style.transform = ''; }
  addEventListener('keydown', e => {
    if (!active || e.target.closest?.('input,textarea,select,dialog,#wAudioPanel,#wSound,#wSoundSettings') || document.querySelector('.term:not([hidden])')) return;
    const k = e.key.toLowerCase(); keys.add(k);
    if (k === ' ') jump(); if (k === 'e') interact(); if (k === 'v') setFP(!fp); if (k === 'm') toggleBigMap(); if (k === 'escape' && bigMap) toggleBigMap();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', pauseInput);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseInput(); });
  canvas.addEventListener('pointerdown', e => { if (!active) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!active || !drag || drag.id !== e.pointerId) return; yaw -= (e.clientX - drag.x) * 0.005; pitch = clamp(pitch + (e.clientY - drag.y) * 0.004, fp ? -1.5 : -1.45, fp ? 1.5 : 1.15); drag.x = e.clientX; drag.y = e.clientY; });
  const endDrag = () => { drag = null; }; canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', e => { if (!active) return; if (fp) { if (e.deltaY > 0) setFP(false); return; } dist = clamp(dist + e.deltaY * 0.01, 2.4, 20); if (dist <= 2.4 && e.deltaY < 0) setFP(true); }, { passive: true });
  { const j = $('#joy'), k = j.querySelector('i'); let id = null;
    j.addEventListener('pointerdown', e => { id = e.pointerId; j.setPointerCapture(id); });
    j.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const r = j.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width * 0.4), y = (e.clientY - r.top - r.height / 2) / (r.height * 0.4); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy = { x, y }; k.style.transform = `translate(${x * 34}px,${y * 34}px)`; });
    const end = () => { id = null; joy = { x: 0, y: 0 }; k.style.transform = ''; }; j.addEventListener('pointerup', end); j.addEventListener('pointercancel', end); }
  $('#wAct').onclick = () => { if (!me.climb && !me.seat && !nearest() && ledge()) jump(); else interact(); };
  $('#wExit').onclick = () => exit();
  $('#wLook').onclick = () => { me.k = me.k === 'm' ? 'f' : 'm'; localStorage.setItem('vt.k', me.k); mine.kind = me.k; build(mine); ui.say?.(); };
  document.querySelectorAll('#wEmotes button').forEach(b => b.onclick = () => { me.em = b.dataset.e; me.emT = Date.now(); });

  // ---------- the moving staircases: ride the flights up to the lookout; wait on a landing and the next flight swings round
  const V = new THREE.Vector3(), V2 = new THREE.Vector3();
  me.y = 0; me.climb = null; me.top = false;
  const st = () => world.stairs?.();
  function stepToward(x, z, y, sp, dt) { const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz), m = sp * dt; if (d > 0.02) me.ry = Math.atan2(dx, dz); if (d <= m) { me.x = x; me.z = z; me.y = y; return true; } me.x += dx / d * m; me.z += dz / d * m; me.y += (y - me.y) * Math.min(1, m / Math.max(d, 0.01)); return false; }
  function climbUpdate(dt) {
    const S2 = st(), c = me.climb; if (!S2) { me.climb = null; return; }
    me.mv = 1;
    if (c.phase === 'walk') { S2.point(0, 0, V); if (stepToward(V.x, V.z, 0, 3.6, dt)) { c.phase = 'flight'; c.u = 0; } S2.hold(0); return; }
    if (c.phase === 'arc') { // along the top gallery to the landing above pillar c.p
      const a = Math.atan2(me.z - S2.z, me.x - S2.x), b = S2.pa(c.p), da = Math.atan2(Math.sin(b - a), Math.cos(b - a)), m = 3.2 * dt / S2.R;
      const na = Math.abs(da) < m ? b : a + Math.sign(da) * m, nx = S2.x + Math.cos(na) * S2.R, nz = S2.z + Math.sin(na) * S2.R; me.ry = Math.atan2(nx - me.x, nz - me.z); me.x = nx; me.z = nz;
      if (na === b) { c.phase = 'wait'; c.i = S2.N - 1; } return;
    }
    if (c.phase === 'wait') {
      me.mv = 0; const i = c.i, want = c.dir > 0 ? S2.mod4(-c.p) : S2.mod4(-c.p - 1), lvl = c.dir > 0 ? i : i + 1;
      const L = S2.landing(c.p, lvl); me.x = L.x; me.z = L.z; me.y = L.y; me.ry = Math.atan2(S2.x - me.x, S2.z - me.z);
      const ok = (c.dir > 0 ? S2.startPillar(i) : S2.endPillar(i)) === c.p && !S2.moving(i);
      if (ok) { c.phase = 'flight'; c.u = c.dir > 0 ? 0 : 1; } else { S2.call(i, want); if (!c.told) { c.told = 1; ui.toast?.('The staircase is moving. Hold on…'); } }
      S2.hold(i); return;
    }
    // riding a flight
    S2.hold(c.i); c.u += c.dir * 2.6 * dt / S2.len; const u = Math.max(0, Math.min(1, c.u));
    S2.point(c.i, u, V); me.ry = Math.atan2(V.x - me.x, V.z - me.z) || me.ry; me.x = V.x; me.z = V.z; me.y = V.y;
    if (c.dir > 0 && c.u >= 1) { c.p = S2.endPillar(c.i); c.i++; if (c.i >= S2.N) { me.climb = null; me.top = true; me.topY = me.y; me.mv = 0; { const q = S2.pa(c.p) + Math.PI / 4, rr = S2.lookOut ? 5.2 : 3.7; me.x = S2.x + Math.cos(q) * rr; me.z = S2.z + Math.sin(q) * rr; yaw = Math.atan2(S2.x - me.x, S2.z - me.z); me.ry = yaw + Math.PI; pitch = 0.22; } ui.toast?.('The lookout. Walk the gallery, E to go back down.'); } else c.phase = 'wait'; }
    else if (c.dir < 0 && c.u <= 0) { c.p = S2.startPillar(c.i); c.i--; if (c.i < 0) { me.climb = null; me.top = false; me.y = 0; const o = V2.set(me.x - S2.x, 0, me.z - S2.z).normalize(); const [x, z] = findFree(me.x + o.x * 1.6, me.z + o.z * 1.6); me.x = x; me.z = z; me.mv = 0; } else c.phase = 'wait'; }
  }
  // jump, or pull yourself up a ledge up to 6.5 m high (a terrace step, a home's roof garden) when you face one
  function ledge() {
    if (me.top || me.mantle || Math.abs(me.y - G(me.x, me.z)) > 0.05) return null;
    const ax = Math.sin(me.ry), az = Math.cos(me.ry);
    for (const r of [0.6, 1, 1.4]) { const g = G(me.x + ax * r, me.z + az * r); if (g > me.y + 0.6 && g < me.y + 6.6) { const x1 = me.x + ax * (r + 0.6), z1 = me.z + az * (r + 0.6), g1 = G(x1, z1); if (Math.abs(g1 - g) < 0.7) return { t: 0, y0: me.y, y1: g1, x0: me.x, z0: me.z, x1, z1 }; } }
    return null;
  }
  function jump() {
    if (me.climb || me.seat || me.mantle || me.vy) return;
    if (me.top) { me.vy = 5.2; amb.play('jump'); return; }
    if (Math.abs(me.y - G(me.x, me.z)) > 0.05) return;
    const m = ledge(); if (m) { me.mantle = m; amb.play('jump'); return; }
    me.vy = 6.4; amb.play('jump');
  }
  function mantleUpdate(dt) {
    const m = me.mantle; m.t += dt / 0.9; const u = Math.min(1, m.t); me.mv = 1;
    if (u < 0.7) { const k = u / 0.7; me.y = m.y0 + (m.y1 + 0.05 - m.y0) * (k * k * (3 - 2 * k)); }
    else { const k = (u - 0.7) / 0.3; me.y = m.y1; me.x = m.x0 + (m.x1 - m.x0) * k; me.z = m.z0 + (m.z1 - m.z0) * k; }
    if (u >= 1) { me.mantle = null; me.vy = 0; me.mv = 0; amb.play('land'); }
  }
  // gravity: whatever you stand on is the real surface below you
  function fall(dt) {
    if (me.climb || me.mantle || me.seat || (me.top && !me.vy)) return;
    const g = me.top ? me.topY : G(me.x, me.z);
    const ceiling = world.ceilingAt?.(me.x, me.z, me.y);
    if (me.vy || me.y > g + 0.35) { me.vy = (me.vy || 0) - 22 * dt; me.y += me.vy * dt; if (ceiling != null && Number.isFinite(ceiling) && me.vy > 0 && me.y + 2.05 > ceiling) { me.y = Math.max(g, ceiling - 2.05); me.vy = 0; } if (me.y <= g) { if (me.vy < -16) ui.toast?.('Oof. Nice landing.'); if (me.vy < -1.5) amb.play('land'); me.y = g; me.vy = 0; } }
    else { me.y = g; me.vy = 0; }
  }
  function nearStairs() { const S2 = st(); return !world.nativeWalk && !world.inTransit && S2 && !me.seat && Math.hypot(me.x - S2.x, me.z - S2.z) < 7.5; }

  // ---------- interact: sit to work or hang out, open a room's profile at its mainframe
  function nearestSeatOrFrame() { return nearest(); }
  // everything usable around you: seats, mainframes, open lots, screens, computers, lifts and trade stations
  function targets(range) {
    const out = []; if (world.inTransit) return out;
    // Room seats and stations live on the ground floor. Pod roofs sit above the terrain surface,
    // so an avatar standing there must come back down before these XY targets can activate.
    const floor = G(me.x, me.z);
    if (Number.isFinite(floor) && me.y > floor + 0.75) return out;
    const ground = !world.nativeWalk && me.y < 3;
    const add = (x, z, y, reach, n, bias = 0) => { const d = Math.hypot(me.x - x, me.z - z); if (d < range) out.push({ ...n, x, z, y, d, reach, score: d - bias }); };
    if (ground) for (const s of seats) if (s !== me.seat) add(s.x, s.z, 0, 1.9, { kind: 'seat', s });
    if (ground) for (const g of signs) add(g.x, g.z, 0, 2.4, { kind: 'lot', g });
    if (ground) for (const f of frames) add(f.x, f.z, 0, 3, { kind: 'frame', f }, 1);
    if (ground) for (const r of residents) if (r.av.g.visible) add(r.x, r.z, 0, 2.2, { kind: 'trade', target: { label: `Say hi to ${r.av.n}`, icon: 'id', sound: 'greet', message: `${r.av.n} waves back.`, activate: () => greet(r) } });
    if (ground) for (const p of others.values()) if (p.u) add(p.x, p.z, 0, 2.2, { kind: 'person', target: { u: p.u, n: p.n, label: `View ${p.n || 'Visitor'}'s ID`, icon: 'id' } });
    for (const target of interactions) {
      if (target.seat?.taken || Math.abs(me.y - (target.y ?? 0)) > 2.5 || (target.seat && target.seat.x === me.seat?.x && target.seat.z === me.seat?.z)) continue;
      add(target.x, target.z, target.y ?? 0, target.radius || 1.6, { kind: target.kind, target, s: target.kind === 'seat' ? target.seat : undefined });
    }
    return out;
  }
  function nearest() { let best = null; for (const c of targets(3.5)) if (c.d < c.reach && (!best || c.score < best.score)) best = c; return best; }
  function interact(pick) {
    if (me.climb || world.inTransit) return;
    if (pick) { if (me.seat) { me.seat = null; me.focusEnd = 0; } return use(pick); }
    if (me.top) { const S2 = st(); const a = Math.atan2(me.z - S2.z, me.x - S2.x); let p = Math.round((a - Math.PI / 4) / (Math.PI / 2)); p = S2.mod4(p); me.climb = { dir: -1, phase: 'arc', p, i: S2.N - 1 }; return; }
    if (nearStairs() && !nearestSeatOrFrame()) { me.climb = { dir: 1, phase: 'walk', i: 0 }; return; }
    if (me.seat) { const s = me.seat; me.seat = null; const [x, z] = findFree(s.x + Math.sin(s.ry) * 1.1, s.z + Math.cos(s.ry) * 1.1); me.x = x; me.z = z; me.focusEnd = 0; amb.play('interact'); return; }
    const n = nearest(); if (n) use(n);
  }
  function use(n) {
    if (n.kind === 'monorail') {
      keys.clear(); joy = { x: 0, y: 0 }; $('#joy i').style.transform = ''; me.seat = null; me.vy = 0; me.mantle = null;
      world.beginMonorail(n.target.stationIndex, () => { refresh(); cam.position.set(me.x, me.y + 3, me.z + 7); amb.play('arrive'); }); return;
    }
    if (n.kind === 'transit') { me.seat = null; me.vy = 0; world.beginTransit(n.target, () => { refresh(); cam.position.set(me.x, me.y + 3, me.z + 7); amb.play('arrive'); }); ui.toast?.(n.target.label); return; }
    if (n.kind === 'frame') { amb.play('interact'); ui.onOpen?.(n.f.slug); return; }
    if (n.kind === 'lot') { amb.play('interact'); ui.onClaim?.(n.g.cell); return; }
    if (n.kind === 'screen') { n.target.activate?.(); amb.play('interact'); if (n.target.slug) ui.onOpen?.(n.target.slug); return; }
    if (n.kind === 'computer') { keys.clear(); amb.play('interact'); ui.onComputer?.(n.target); return; }
    if (n.kind === 'person') { keys.clear(); amb.play('greet'); ui.onPerson?.(n.target.u, n.target.n); return; }
    if (n.kind === 'trade') {
      if (n.target.activate?.() === false) return;
      if (n.target.focus) me.focusEnd = Date.now() + 25 * 60 * 1000;
      amb.play(n.target.focus ? 'focus' : n.target.sound || 'interact');
      ui.toast?.(n.target.message || n.target.label || 'Station ready.'); return;
    }
    if (!n.s) return;
    me.seat = n.s; me.x = n.s.x; me.z = n.s.z; me.ry = n.s.ry; if (Number.isFinite(n.target?.y)) { me.y = n.target.y; me.vy = 0; }
    if (WORK.has(n.s.type)) { me.focusEnd = Date.now() + 25 * 60 * 1000; ui.toast?.('Focus session started: 25 minutes. Press E to stand up.'); }
    else ui.toast?.(n.target?.message || 'Taking a seat. Chat with whoever is around.');
    amb.play(WORK.has(n.s.type) ? 'focus' : 'seat');
  }
  function actLabel() {
    if (me.climb || world.inTransit) return '';
    if (me.top) return 'Go back down';
    if (me.mantle) return '';
    if (nearStairs() && !nearest()) return 'Ride the moving stairs';
    if (me.seat) return WORK.has(me.seat.type) ? 'Stand up' : 'Get up';
    const n = nearest();
    if (!n) return ledge() ? 'Climb up' : '';
    return labelFor(n);
  }
  function labelFor(n) {
    return n.kind === 'computer' || n.kind === 'person' ? (n.target.label || 'Use the computer') : n.kind === 'seat' && n.target?.label ? n.target.label : n.kind === 'lot' ? 'Claim this lot' : n.kind === 'frame' ? 'Open profile'
      : n.kind === 'screen' ? (n.target.label || 'Open business profile')
      : n.kind === 'trade' || n.kind === 'transit' || n.kind === 'monorail' ? (n.target.label || 'Use station')
      : n.s ? (WORK.has(n.s.type) ? 'Sit and work' : 'Sit down') : '';
  }

  // ---------- interaction icons: a small marker floats over everything you can use nearby; the one in reach lights up
  // with its action and the E key. Tap or click a marker to use it.
  const P = d => `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const ICONS = {
    chair: P('M7 3v9h10V3M5 12h14v3H5zM7 15v6M17 15v6'), desk: P('M3 11h18M5 11v9M19 11v9M8 4h8v7H8z'),
    sofa: P('M4 10V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M2 11h20v6H2zM4 17v3M20 17v3'), bed: P('M3 6v14M3 14h18v6M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11.5h.01'),
    computer: P('M3 4h18v12H3zM8 20h8M12 16v4'), info: P('M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 11v6M12 7h.01'),
    book: P('M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z'), flag: P('M5 21V4M5 4h11l-2 4 2 4H5'),
    lift: P('M6 3h12v18H6zM9 10l3-3 3 3M9 14l3 3 3-3'), train: P('M6 4h12v11H6zM6 10h12M8 19l-2 2M16 19l2 2M9 13h.01M15 13h.01'),
    id: P('M3 5h18v14H3zM7 10a2 2 0 1 0 4 0 2 2 0 0 0-4 0M6 16a3 3 0 0 1 6 0M14 9h5M14 13h4'),
    spark: P('M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6'),
  };
  function iconFor(c) {
    if (c.kind === 'seat') return c.target?.icon || (WORK.has(c.s?.type) ? 'desk' : /sofa|bench|couch/.test(c.s?.type || '') ? 'sofa' : 'chair');
    return { person: 'id', computer: 'computer', screen: 'computer', frame: 'info', lot: 'flag', transit: 'lift', monorail: 'train' }[c.kind] || c.target?.icon || 'spark';
  }
  const icoLayer = document.createElement('div'); icoLayer.id = 'icoLayer'; document.body.append(icoLayer);
  const icoPool = [], ip = new THREE.Vector3(), keyOf = c => c.target || c.s || c.f || c.g;
  icoLayer.addEventListener('click', e => {
    const el = e.target.closest('.ico'); if (!el || !el._c) return; e.stopPropagation();
    const c = el._c; if (c.d > Math.max(4.5, c.reach * 2)) { ui.toast?.('Walk a little closer to use that.'); return; }
    interact(c);
  });
  function drawIcons() {
    const show = active && !me.climb && !world.inTransit && !bigMap && !document.querySelector('.term:not([hidden])');
    const list = show ? targets(14).sort((a, b) => a.d - b.d).slice(0, 16) : [], hot = show && !me.seat ? nearest() : null;
    let n = 0;
    for (const c of list) {
      world.projectFlat(ip.set(c.x, (c.y || 0) + (c.kind === 'frame' ? 2.7 : c.kind === 'seat' ? 1.15 : 1.45), c.z));
      if (!(ip.z < 1 && Math.abs(ip.x) < 1.05 && Math.abs(ip.y) < 1.05)) continue;
      let el = icoPool[n]; if (!el) { el = document.createElement('button'); el.type = 'button'; el.className = 'ico'; icoLayer.append(el); icoPool.push(el); }
      n++;
      const isHot = !!hot && keyOf(hot) === keyOf(c), key = iconFor(c) + '|' + (isHot ? labelFor(c) : '');
      if (el._k !== key) { el._k = key; el.innerHTML = `<i>${ICONS[iconFor(c)] || ICONS.spark}</i>${isHot ? `<span><kbd>E</kbd>${esc(labelFor(c))}</span>` : ''}`; el.setAttribute('aria-label', labelFor(c)); }
      el._c = c; el.classList.toggle('hot', isHot); el.style.display = '';
      el.style.transform = `translate(${(ip.x * 0.5 + 0.5) * innerWidth}px,${(-ip.y * 0.5 + 0.5) * innerHeight}px) translate(-20px,-50%) scale(${clamp(7 / Math.max(c.d, 1), 0.85, 1.1)})`;
      el.style.opacity = String(isHot ? 1 : clamp(1.3 - c.d / 20, 0.75, 1));
    }
    for (let i = n; i < icoPool.length; i++) icoPool[i].style.display = 'none';
  }

  // ---------- minimap
  const mini = $('#mini'), mg = mini.getContext('2d'); let bigMap = false;
  function toggleBigMap() { bigMap = !bigMap; mini.classList.toggle('big', bigMap); $('#miniHint').textContent = bigMap ? `${world.habitatLandmarks ? 'Tap a habitat sector or wing' : 'Tap a wing'} to travel · M to close` : 'M · full map'; }
  mini.addEventListener('click', e => {
    if (!bigMap) { toggleBigMap(); return; }
    if (world.nativeWalk || world.inTransit) { ui.toast?.('Use a marked lift to travel between the hub and habitat.'); toggleBigMap(); return; }
    const r = mini.getBoundingClientRect(), { k, kz = k, cx, cz } = mapXform(r.width * devicePixelRatio);
    const wx = (e.clientX - r.left) * devicePixelRatio / k + cx, wz = (e.clientY - r.top) * devicePixelRatio / kz + cz;
    const habitatMap = world.habitatLandmarks?.();
    const habitatTap = !!habitatMap && Math.abs(wz) < 83 && Number.isFinite(G(wx, wz));
    const cell = Math.floor(wx / CELL) + ',' + Math.floor(wz / CELL); if (!cells.has(cell) && !habitatTap) return;
    const tx = habitatTap ? wx : Math.floor(wx / CELL) * CELL + CELL * 0.7, tz = habitatTap ? wz : Math.floor(wz / CELL) * CELL + CELL * 0.7;
    const destinationY = G(tx, tz); if (!Number.isFinite(destinationY)) return; me.y = destinationY;
    const [x, z] = findFree(tx, tz), finalY = G(x, z); if (!Number.isFinite(finalY)) return;
    me.seat = null; me.climb = null; me.mantle = null; me.vy = 0; me.top = false; me.y = finalY; me.x = x; me.z = z; stepDistance = 0; toggleBigMap(); amb.play('arrive'); ui.toast?.('Arrived at the selected location');
  });
  function mapXform(W) {
    if (!bigMap) return { k: W / 110, cx: me.x - 55, cz: me.z - 55 };
    const habitat = world.habitatLandmarks?.(), circumference = world.RING_C;
    if (habitat && Number.isFinite(circumference)) {
      let x0 = -circumference / 2 - 12, x1 = circumference / 2 + 12, z0 = -89, z1 = 89;
      const wrapX = x => ((x + circumference / 2) % circumference + circumference) % circumference - circumference / 2;
      for (const p of [...(habitat.sectors || []), ...(habitat.ramps || [])]) {
        if (Number.isFinite(p.x)) { const x = wrapX(p.x); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
        if (Number.isFinite(p.z)) { z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
      }
      const hg = world.hangarInfo?.();
      if (hg) { x0 = Math.min(x0, hg.x0); x1 = Math.max(x1, hg.x0 + hg.w); z0 = Math.min(z0, hg.z0); z1 = Math.max(z1, hg.z0 + hg.d); }
      const spanX = x1 - x0, spanZ = z1 - z0, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      return { k: W / spanX, kz: W / spanZ, cx: mx - spanX / 2, cz: mz - spanZ / 2 };
    }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const c of world.cityCells()) { const [x, z] = c.split(',').map(Number); x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1); }
    const span = Math.max(x1 - x0, z1 - z0) * CELL + 16; return { k: W / span, cx: (x0 + x1) / 2 * CELL - span / 2, cz: (z0 + z1) / 2 * CELL - span / 2 };
  }
  function drawMini(peers) {
    const W = Math.round(mini.clientWidth * devicePixelRatio); if (mini.width !== W) { mini.width = W; mini.height = W; }
    if (world.nativeWalk) {
      mg.clearRect(0, 0, W, W); mg.fillStyle = '#101b24'; mg.fillRect(0, 0, W, W);
      const k = W / 145, X = x => W / 2 + x * k, Z = z => (z + 30) * k;
      mg.fillStyle = '#637175'; mg.fillRect(X(-11.5), Z(-24), 23 * k, 48 * k); mg.fillRect(X(-4.2), Z(24), 8.4 * k, 76 * k);
      mg.fillStyle = '#f2c06b'; mg.font = 'bold ' + Math.max(10, W / 24) + 'px system-ui'; mg.textAlign = 'center'; mg.fillText('Central hub', W / 2, W - 12);
      mg.fillStyle = '#72c6bd'; mg.beginPath(); mg.arc(X(me.x), Z(me.z), Math.max(4, W / 42), 0, 7); mg.fill(); return;
    }
    const { k, kz = k, cx, cz } = mapXform(W), X = x => (x - cx) * k, Z = z => (z - cz) * kz;
    mg.clearRect(0, 0, W, W); mg.fillStyle = 'rgba(16,21,29,.86)'; mg.fillRect(0, 0, W, W);
    const habitat = bigMap && world.habitatLandmarks?.();
    if (habitat && Number.isFinite(world.RING_C)) {
      const C = world.RING_C, xL = X(-C / 2), xR = X(C / 2), rw = xR - xL;
      const band = (a, b, color) => { const y0 = Z(a), y1 = Z(b); mg.fillStyle = color; mg.fillRect(xL, Math.min(y0, y1), rw, Math.max(1, Math.abs(y1 - y0))); };
      band(-51, 51, 'rgba(105,137,103,.46)');
      for (const side of [-1, 1]) {
        band(side * 51, side * 57, 'rgba(82,151,165,.56)');
        band(side * 57, side * 60, 'rgba(180,168,139,.46)');
        for (let level = 0; level < 4; level++) band(side * (60 + level * 6), side * (66 + level * 6), `rgba(174,166,149,${0.32 + level * 0.045})`);
        const edge = Z(side * 84); mg.strokeStyle = 'rgba(244,241,233,.38)'; mg.lineWidth = 1; mg.beginPath(); mg.moveTo(xL, edge); mg.lineTo(xR, edge); mg.stroke();
      }
      mg.setLineDash([3, 3]); mg.strokeStyle = 'rgba(244,241,233,.3)'; mg.lineWidth = 1;
      for (let i = 0; i < 6; i++) { const x = X(-C / 2 + i * C / 6); mg.beginPath(); mg.moveTo(x, Z(-84)); mg.lineTo(x, Z(84)); mg.stroke(); }
      mg.setLineDash([]);
      const wrapX = x => ((x + C / 2) % C + C) % C - C / 2;
      if (habitat.lake?.length) {
        mg.fillStyle = '#4c9ba4'; mg.beginPath();
        habitat.lake.forEach(([x, z], i) => i ? mg.lineTo(X(wrapX(x)), Z(z)) : mg.moveTo(X(wrapX(x)), Z(z)));
        mg.closePath(); mg.fill();
      }
      if (habitat.monorail?.length) {
        mg.strokeStyle = '#85ded1'; mg.lineWidth = 2; mg.beginPath(); mg.moveTo(xL, Z(-54)); mg.lineTo(xR, Z(-54)); mg.stroke();
        for (const stop of habitat.monorail) { mg.fillStyle = '#17252b'; mg.beginPath(); mg.arc(X(wrapX(stop.x)), Z(-54), Math.max(3, W / 100), 0, Math.PI * 2); mg.fill(); mg.stroke(); }
      }
      mg.font = '600 ' + Math.max(8, W / 34) + 'px Inter, system-ui, sans-serif'; mg.textAlign = 'center'; mg.textBaseline = 'middle';
      for (const s of habitat.sectors || []) {
        if (!Number.isFinite(s.x)) continue;
        const sx = X(wrapX(s.x)), sz = Z(Number.isFinite(s.z) ? s.z : 0);
        mg.fillStyle = 'rgba(16,21,29,.82)'; mg.beginPath(); mg.arc(sx, sz, Math.max(5, W / 52), 0, Math.PI * 2); mg.fill();
        mg.fillStyle = '#F4F1E9'; mg.fillText(s.name || 'Sector', sx, sz, C / 6 * k - 5);
      }
      mg.fillStyle = '#F2C06B';
      for (const ramp of habitat.ramps || []) {
        if (!Number.isFinite(ramp.x) || !Number.isFinite(ramp.z)) continue;
        mg.beginPath(); mg.arc(X(wrapX(ramp.x)), Z(ramp.z), Math.max(2.3, W / 95), 0, Math.PI * 2); mg.fill();
      }
      mg.strokeStyle = '#83bfb1'; mg.lineWidth = 1.2;
      for (const plot of habitat.futurePlots || []) {
        const px = X(wrapX(plot.x)), pz = Z(plot.z), size = Math.max(3, W / 100);
        mg.strokeRect(px - size / 2, pz - size / 2, size, size);
      }
      mg.fillStyle = 'rgba(16,21,29,.84)'; mg.fillRect(4, W - 15, W - 8, 11);
      mg.fillStyle = '#F4F1E9'; mg.font = '600 8px Inter, system-ui, sans-serif'; mg.textAlign = 'center'; mg.fillText('Full ring · expanded cross section · map joins at both ends', W / 2, W - 9);
    }
    for (const s of world.slots()) { mg.setLineDash([4, 4]); mg.strokeStyle = 'rgba(244,241,233,.25)'; mg.strokeRect(X(s.x * CELL) + 2, Z(s.z * CELL) + 2, CELL * k - 4, CELL * kz - 4); }
    mg.setLineDash([]);
    mg.fillStyle = 'rgba(242,192,107,.35)'; mg.fillRect(X(-CELL), Z(-CELL), 2 * CELL * k, 2 * CELL * kz); mg.strokeStyle = '#F2C06B'; mg.lineWidth = 1.5; mg.strokeRect(X(-CELL), Z(-CELL), 2 * CELL * k, 2 * CELL * kz);
    const fs = Math.max(9, k * (bigMap ? 2.2 : 3.2)) | 0;
    mg.font = `600 ${fs}px Inter, system-ui, sans-serif`; mg.textAlign = 'center'; mg.textBaseline = 'middle';
    for (const r of world.rooms()) {
      const x = X(r.cell.x * CELL), z = Z(r.cell.z * CELL), s = CELL * k;
      const sh = CELL * kz; mg.fillStyle = (r.colors?.primary || '#72C6BD') + '55'; mg.fillRect(x + 1, z + 1, s - 2, sh - 2); mg.strokeStyle = 'rgba(244,241,233,.55)'; mg.lineWidth = 1; mg.strokeRect(x + 1, z + 1, s - 2, sh - 2);
      mg.fillStyle = '#F4F1E9'; mg.fillText(r.name.length > 12 && !bigMap ? r.name.slice(0, 10) + '…' : r.name, x + s / 2, z + sh / 2, s - 6);
    }
    mg.fillStyle = '#F2C06B'; mg.fillText('Tribe Center', X(0), Z(0));
    const hg = world.hangarInfo?.(); if (hg) { mg.fillStyle = 'rgba(156,154,148,.35)'; mg.fillRect(X(hg.x0), Z(hg.z0), hg.w * k, hg.d * kz); mg.strokeStyle = 'rgba(244,241,233,.6)'; mg.lineWidth = 1; mg.strokeRect(X(hg.x0), Z(hg.z0), hg.w * k, hg.d * kz); mg.fillStyle = '#F4F1E9'; mg.fillText('Hangar', X(hg.x0 + hg.w / 2), Z(hg.z0 + hg.d / 2));
      mg.fillStyle = '#F2C06B'; mg.beginPath(); mg.arc(X(hg.ship.x), Z(hg.ship.z), Math.max(4, W / 40), 0, 7); mg.fill(); mg.fillText('Your ship', X(hg.ship.x), Z(hg.ship.z) - Math.max(10, W / 18)); }
    for (const p of peers) { mg.fillStyle = p.col; mg.beginPath(); mg.arc(X(p.g.position.x), Z(p.g.position.z), Math.max(3, W / 60), 0, 7); mg.fill(); }
    const px = X(me.x), pz = Z(me.z), a = Math.atan2(Math.sin(me.ry), Math.cos(me.ry)), r = Math.max(6, W / 22);
    mg.save(); mg.translate(px, pz); mg.rotate(-a + Math.PI); mg.fillStyle = '#72C6BD'; mg.strokeStyle = '#10151D'; mg.lineWidth = 2;
    mg.beginPath(); mg.moveTo(0, -r); mg.lineTo(r * 0.7, r * 0.8); mg.lineTo(0, r * 0.4); mg.lineTo(-r * 0.7, r * 0.8); mg.closePath(); mg.fill(); mg.stroke(); mg.restore();
  }

  // ---------- other people
  const others = new Map();
  function setPeer(id, st) {
    let p = others.get(id);
    if (!st || st.f !== 1) { if (p) { dropAvatar(p.av); others.delete(id); } return; }
    if (!p) { p = { av: makeAvatar(st.c || '#72C6BD', st.k), x: +st.x || 0, z: +st.z || 0, ry: +st.ry || 0, say: '', sayT: 0 }; p.av.g.position.set(p.x, p.y, p.z); others.set(id, p); }
    if (st.k && (st.k === 'f' ? 'f' : 'm') !== p.av.kind) { p.av.kind = st.k === 'f' ? 'f' : 'm'; build(p.av); }
    p.u = st.u || ''; p.av.n = st.n || 'Visitor'; if ((st.lk || '') !== (p.av.look || '')) { p.av.look = st.lk || ''; dressAv(p.av); }
    Object.assign(p, { ty: +st.y || 0, tx: +st.x || 0, tz: +st.z || 0, try: +st.ry || 0, mv: st.mv | 0, desk: st.desk | 0, n: st.n || 'Visitor', em: st.em || '', emT: +st.emT || 0, c: st.c });
  }
  function removePeer(id) { const p = others.get(id); if (p) { dropAvatar(p.av); others.delete(id); } }
  function say(id, text) { if (id === 'me') { me.say = text; me.sayT = Date.now(); return; } const p = others.get(id); if (p) { p.say = text; p.sayT = Date.now(); } }

  // ---------- residents: station folk who live here, wander the food court, the rec park and Tribe Center, stop to
  // chat and say hi back. Only the ones near the camera animate; far ones are hidden.
  const RES_NAMES = ['Ada', 'Bo', 'Celia', 'Dev', 'Esme', 'Femi', 'Gus', 'Hana', 'Ivo', 'Juno', 'Kai', 'Lena', 'Milo', 'Nia', 'Oskar', 'Priya', 'Rafa', 'Suki'];
  const RES_COLS = ['#C65E45', '#3C8576', '#D99A3D', '#827AA4', '#B96570', '#64835F', '#5B7FA6', '#AE7859'];
  const RES_LINES = ['Morning! The noodle bar has a short queue right now.', 'Try the sorbet cart by the pitch, the berry one.', 'Monorail runs every few minutes, the covered stops keep you dry.',
    'I just came off a shift on the farm terraces. Wheat looks great this cycle.', 'Have you seen the stars drift past the windows tonight?', 'Fancy a kickabout later? The ball is on the pitch.',
    'My place has the best TV on the ring. Three channels!', 'New rooms keep opening around Tribe Center, I walk past every day.', 'Hey! Welcome to the station.', 'Lovely spin today, nice and steady.'];
  const residents = []; let resInit = false;
  const RES_ZONES = () => [[82, 110, -14, 14, 7], [-110, -82, -14, 14, 6], [-12, 26, -12, 26, 5]].map(([x0, x1, z0, z1, n]) => ({ x0, x1, z0, z1, n }));
  function resPoint(zn) { for (let i = 0; i < 24; i++) { const x = zn.x0 + Math.random() * (zn.x1 - zn.x0), z = zn.z0 + Math.random() * (zn.z1 - zn.z0), y = G(x, z); if (Number.isFinite(y) && y < 2 && walkable(x, z, y)) return [x, z]; } return null; }
  function resClear(ax, az, bx, bz) { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.5); for (let i = 1; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; if (!walkable(x, z, G(x, z))) return false; } return true; }
  function initResidents() {
    if (resInit || !blockers.length) return; resInit = true; let k = 0;
    for (const zn of RES_ZONES()) for (let i = 0; i < zn.n; i++, k++) {
      const p = resPoint(zn); if (!p) continue;
      const av = makeAvatar(RES_COLS[k % RES_COLS.length], k % 2 ? 'f' : 'm'); av.n = RES_NAMES[k % RES_NAMES.length]; av.ring.visible = false;
      residents.push({ av, zn, x: p[0], z: p[1], ry: Math.random() * 6.28, mv: 0, wait: 1 + Math.random() * 6, tx: 0, tz: 0, em: '', emT: 0, say: '', sayT: 0, line: k });
    }
  }
  function resUpdate(dt, t) {
    initResidents();
    for (const r of residents) {
      const d = Math.hypot(r.x - cam.position.x, r.z - cam.position.z), near = active && !world.nativeWalk && d < 70;
      r.av.g.visible = near; if (!near) { r.av.tag.style.display = 'none'; continue; }
      const meD = Math.hypot(r.x - me.x, r.z - me.z);
      if (r.seat) {
        if ((r.wait -= dt) <= 0) { const sd = r.seat; sd.taken = null; r.seat = null; r.x = sd.ax; r.z = sd.az; r.wait = 1 + Math.random() * 3; }
      } else if (r.mv) {
        const dx = r.tx - r.x, dz = r.tz - r.z, l = Math.hypot(dx, dz), sp = 1.25 * dt;
        if (l < 0.15 && r.want && !r.want.seat.taken && !(me.seat && me.seat.x === r.want.seat.x && me.seat.z === r.want.seat.z)) { r.seat = r.want.seat; r.seat.taken = r; r.seat.ax = r.x; r.seat.az = r.z; r.want = null; r.mv = 0; r.wait = 15 + Math.random() * 30; }
        else if (meD < 0.9 || l < 0.15) { r.want = null; r.mv = 0; r.wait = 2 + Math.random() * 8; if (Math.random() < 0.3) { r.em = 'agree'; r.emT = Date.now(); } }
        else { const nx = r.x + dx / l * Math.min(sp, l), nz = r.z + dz / l * Math.min(sp, l); if (walkable(nx, nz, G(nx, nz))) { r.x = nx; r.z = nz; } else { r.mv = 0; r.wait = 1; }
          const a = Math.atan2(dx, dz), da = Math.atan2(Math.sin(a - r.ry), Math.cos(a - r.ry)); r.ry += da * Math.min(1, dt * 6); }
      } else if ((r.wait -= dt) <= 0) {
        const chairs = Math.random() < 0.35 ? interactions.filter(c => c.kind === 'seat' && c.seat && !c.seat.taken && c.x > r.zn.x0 && c.x < r.zn.x1 && c.z > r.zn.z0 && c.z < r.zn.z1 && Math.hypot(c.x - r.x, c.z - r.z) < 16) : [];
        const c = chairs[Math.random() * chairs.length | 0];
        if (c && resClear(r.x, r.z, c.x, c.z)) { r.tx = c.x; r.tz = c.z; r.mv = 1; r.want = c; }
        else { const p = resPoint(r.zn); if (p && Math.hypot(p[0] - r.x, p[1] - r.z) < 18 && resClear(r.x, r.z, p[0], p[1])) { r.tx = p[0]; r.tz = p[1]; r.mv = 1; } else r.wait = 0.5; }
      }
      if (!r.mv && !r.seat && r.greet && meD < 4) { const a = Math.atan2(me.x - r.x, me.z - r.z), da = Math.atan2(Math.sin(a - r.ry), Math.cos(a - r.ry)); r.ry += da * Math.min(1, dt * 5); }
      if (r.seat) { r.x = r.seat.x; r.z = r.seat.z; r.ry = r.seat.ry; }
      r.av.g.position.set(r.x, G(r.x, r.z) + (r.seat ? (+r.seat.y || 0.46) - SIT_H : 0), r.z); r.av.g.rotation.y = r.ry;
      const sat = r.seat ? 1 : 0;
      if (d < 45) pose(r.av, t, r.mv, sat, r.em, r.emT, dt); else if (r.av.ready) { pose(r.av, t, r.mv, sat, '', 0, dt * 0.5); }
      if (d < 16) placeTag(r.av, r.av.n, r.seat ? 'having lunch' : 'resident', r.say, r.sayT); else r.av.tag.style.display = 'none';
    }
  }
  function greet(r) { if (!r.seat) { r.mv = 0; r.wait = 6; } r.greet = true; r.em = 'wave'; r.emT = Date.now(); r.say = RES_LINES[r.line++ % RES_LINES.length]; r.sayT = Date.now(); setTimeout(() => { r.greet = false; }, 6000); }

  // ---------- frame
  let mine = null, miniT = 0, sendT = 0, myLook = '', stepDistance = 0, stepSide = 0;
  const fwd = new THREE.Vector3(), tgt = new THREE.Vector3(), ray = new THREE.Raycaster(); let occT = 0, occD = 99;
  function update(dt, t) {
    const startX = me.x, startZ = me.z;
    if (performance.now() - refreshT > 1000) { refreshT = performance.now(); refresh(); }
    // movement relative to the camera
    let ix = 0, iz = 0;
    if (keys.has('w') || keys.has('arrowup')) iz -= 1; if (keys.has('s') || keys.has('arrowdown')) iz += 1;
    if (keys.has('a') || keys.has('arrowleft')) ix -= 1; if (keys.has('d') || keys.has('arrowright')) ix += 1;
    ix += joy.x; iz += joy.y;
    const mag = Math.min(1, Math.hypot(ix, iz)), run = keys.has('shift') || Math.hypot(joy.x, joy.y) > 0.92;
    if (world.inTransit) me.mv = 0;
    else if (me.climb) climbUpdate(dt);
    else if (me.mantle) mantleUpdate(dt);
    else if (mag > 0.08) {
      if (me.seat) { me.seat = null; me.focusEnd = 0; }
      const a = Math.atan2(ix, iz) + yaw, sp = (run ? 6.2 : 3.2) * mag;
      if (me.top) { const S2 = st(), nx = me.x + Math.sin(a) * sp * dt, nz = me.z + Math.cos(a) * sp * dt, d = Math.hypot(nx - S2.x, nz - S2.z); me.x = nx; me.z = nz; if (d < (S2.lookIn ?? 2.95) || d > (S2.lookOut ?? 4.5)) { me.top = false; me.vy = 0; ui.toast?.('Off the lookout!'); } }
      else moveTo(me.x + Math.sin(a) * sp * dt, me.z + Math.cos(a) * sp * dt);
      const d = Math.atan2(Math.sin(a - me.ry), Math.cos(a - me.ry)); me.ry += d * Math.min(1, dt * 12); me.mv = run ? 2 : 1;
    } else if (!me.climb && !me.mantle) me.mv = 0;
    if (!world.inTransit) fall(dt);
    // Measure actual movement, before ring wrapping, so walls, seats and rides never make footsteps.
    const moved = Math.hypot(me.x - startX, me.z - startZ);
    if (mag > 0.08 && !world.inTransit && !me.seat && !me.climb && !me.mantle && !me.vy && moved > 0.001 && moved < 2) {
      stepDistance += moved;
      const stride = run ? 1.38 : 0.88;
      if (stepDistance >= stride) { amb.play('step', stepSide ^= 1); stepDistance %= stride; }
    } else stepDistance = 0;
    // the Sitting clip places the pelvis about SIT_H above the feet; lift or lower so it meets the seat top
    const avatarY = me.y + (me.seat ? (+me.seat.y || 0.46) - SIT_H : 0);
    const C = world.RING_C; if (!world.nativeWalk && me.x > C / 2) { me.x -= C; cam.position.x -= C; refresh(); } else if (!world.nativeWalk && me.x < -C / 2) { me.x += C; cam.position.x += C; refresh(); }
    mine.g.userData.ringNative = !!world.nativeWalk;
    mine.g.position.set(me.x, avatarY, me.z); mine.g.rotation.y = me.ry;
    pose(mine, t, me.mv, me.seat ? (WORK.has(me.seat.type) ? 2 : 1) : 0, me.em, me.emT, dt);
    const status = me.seat ? (WORK.has(me.seat.type) ? 'working' : 'hanging out') : '';
    placeTag(mine, (ui.name?.() || 'You') + ' (you)', status, me.say, me.sayT);
    // camera follows over the shoulder
    tgt.set(me.x, avatarY + 1.55 * 1.25, me.z);
    fwd.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    if (fp) {
      mine.g.visible = false; const eye = tgt.set(me.x, avatarY + 1.62, me.z);
      cam.position.copy(eye); cam.lookAt(eye.x - fwd.x, eye.y - fwd.y, eye.z - fwd.z); cam.updateMatrixWorld(); world.shadowAt(eye, 45); mine.tag.style.display = "none";
    } else {
    mine.g.visible = true;
    let dd = dist;
    if (performance.now() - occT > 60) { occT = performance.now(); ray.set(tgt, fwd); world.bendRay(ray.ray); ray.far = dist + 0.4; const h = ray.intersectObjects(world.occluders(), false).find(i => i.object.visible && !i.object.material?.transparent); occD = h ? Math.max(2.2, h.distance - 0.4) : dist;
      if (!me.climb && !me.top) for (let s = 0.8; s < occD; s += 0.3) if (!camOk(tgt.x + fwd.x * s, tgt.z + fwd.z * s, tgt.y + fwd.y * s)) { occD = Math.max(2.2, s - 0.3); break; } }
    dd = Math.min(dist, occD);
    const want = tgt.clone().addScaledVector(fwd, dd); want.y = Math.max(me.y + 0.6, want.y) + (dist - dd) * 0.55; // tight spot: rise above the shoulder
    if (world.inShell && world.inShell(tgt.x, tgt.y, tgt.z)) { for (let i = 0; i < 14 && !world.inShell(want.x, want.y, want.z); i++) want.lerp(tgt, 0.2); // never leave the glass
      // pressed against the glass: swing round so the camera looks from inside the pod
      if (want.distanceTo(tgt) < dd * 0.6 && !drag && !me.climb) { const p = world.podAt?.(me.x, me.z); if (p && Math.hypot(p.x - me.x, p.z - me.z) > 1) { const ty = Math.atan2(p.x - me.x, p.z - me.z); yaw += Math.atan2(Math.sin(ty - yaw), Math.cos(ty - yaw)) * (1 - Math.exp(-dt * 3)); } } }
    if (occD < dist - 0.2 || want.distanceTo(tgt) < dd - 0.3) cam.position.copy(want); else cam.position.lerp(want, 1 - Math.exp(-dt * 10));
    // below the horizon the orbit stops at the ground and the view tilts up instead, all the way to straight overhead
    if (pitch < 0) { const hx = tgt.x - cam.position.x, hz = tgt.z - cam.position.z, hd = Math.hypot(hx, hz) || 1, el = Math.max(Math.atan2(tgt.y - cam.position.y, hd), -pitch * 1.08); look.set(cam.position.x + hx / hd * Math.cos(el), cam.position.y + Math.sin(el), cam.position.z + hz / hd * Math.cos(el)); cam.lookAt(look); }
    else cam.lookAt(tgt);
    cam.updateMatrixWorld();
    world.shadowAt(tgt, 45);
    }
    // other people
    let working = 0;
    for (const p of others.values()) {
      const k = 1 - Math.exp(-dt * 8); p.x += (p.tx - p.x) * k; p.z += (p.tz - p.z) * k; p.y = (p.y || 0) + ((p.ty || 0) - (p.y || 0)) * k;
      const d = Math.atan2(Math.sin(p.try - p.ry), Math.cos(p.try - p.ry)); p.ry += d * k;
      p.av.g.userData.ringNative = p.y > 150; p.av.g.position.set(p.x, p.y, p.z); p.av.g.rotation.y = p.ry; pose(p.av, t, p.mv, p.desk | 0, p.em, p.emT, dt);
      placeTag(p.av, p.n, p.desk === 2 ? 'working' : p.desk === 1 ? 'hanging out' : '', p.say, p.sayT);
      if (p.desk === 2) working++;
    }
    resUpdate(dt, t);
    amb.update(me.x, me.z, audioPlaces(), active && !world.inTransit && !world.nativeWalk, active);
    // HUD
    const lab = actLabel(); $('#wAct').hidden = !lab; $('#wAct span').textContent = lab; drawIcons();
    if (me.focusEnd) {
      const left = me.focusEnd - Date.now();
      if (left <= 0) { me.focusEnd = 0; amb.play('success'); ui.toast?.('Focus session done. Take five.'); }
      else { const m = Math.floor(left / 60000), s = Math.floor(left / 1000) % 60; $('#wFocus').hidden = false; $('#wFocus b').textContent = `${m}:${String(s).padStart(2, '0')}`; $('#wFocus span').textContent = working ? `with ${working} other${working > 1 ? 's' : ''} working` : 'deep work'; }
    }
    if (!me.focusEnd) $('#wFocus').hidden = true;
    if (performance.now() - miniT > 100) { miniT = performance.now(); drawMini([...others.values()].map(p => ({ g: p.av.g, col: p.c || '#72C6BD' }))); }
    if (performance.now() - sendT > 120) { sendT = performance.now(); ui.sendPos?.({ x: +me.x.toFixed(2), z: +me.z.toFixed(2), y: +me.y.toFixed(2), f: world.inTransit ? 0 : 1, ry: +me.ry.toFixed(2), mv: me.mv, k: me.k, desk: me.seat ? (WORK.has(me.seat.type) ? 2 : 1) : 0, em: me.em, emT: me.emT }); }
  }

  function enter(at) {
    if (active) return; world.setNativeWalk?.(!!at?.native); refresh();
    if (!mine) { mine = makeAvatar(ui.color?.() || '#72C6BD', me.k); mine.look = myLook; }
    const s = at || world.centerSpawn, spread = s.spread ?? 3, j = () => (Math.random() - 0.5) * spread;
    const spawnY = s.y ?? G(s.x, s.z); me.y = Number.isFinite(spawnY) ? spawnY : 0;
    const explicitPitch = Number.isFinite(s.pitch), explicitFP = typeof s.firstPerson === 'boolean', explicitFOV = Number.isFinite(s.fov);
    if (explicitPitch || explicitFP || explicitFOV) {
      entryViewRestore = { pitch, fp, dist, fov: cam.fov };
      if (explicitFP) { fp = s.firstPerson; if (fp) dist = 0; else if (dist < 3) dist = 8; }
      if (explicitPitch) pitch = clamp(s.pitch, -1.5, 1.15);
      if (explicitFOV) { cam.fov = clamp(s.fov, 45, 85); cam.updateProjectionMatrix(); }
    }
    const [x, z] = findFree(s.x + j(), s.z + j()); me.x = x; me.z = z; me.vy = 0; me.mantle = null; me.seat = null; me.climb = null; me.top = false;
    if (s.lookAt && Number.isFinite(s.lookAt.x) && Number.isFinite(s.lookAt.z)) {
      const dx = me.x - s.lookAt.x, dz = me.z - s.lookAt.z;
      yaw = Math.atan2(dx, dz);
    } else yaw = Math.atan2(me.x, me.z) + 0.25;
    me.ry = yaw + Math.PI;
    cam.position.set(me.x + Math.sin(yaw) * dist, me.y + 4, me.z + Math.cos(yaw) * dist);
    active = true; mine.g.visible = true; document.body.classList.add('walking');
    pauseInput(); stepDistance = stepSide = 0;
    if (navigator.userActivation?.isActive) amb.start();
    amb.update(me.x, me.z, audioPlaces(), !world.inTransit && !world.nativeWalk, true);
    amb.play('join');
    world.setWalk(api);
    refresh();
  }
  function exit() {
    if (!active) return; active = false; document.body.classList.remove('walking'); for (const el of icoPool) el.style.display = 'none';
    if (entryViewRestore) { pitch = entryViewRestore.pitch; fp = entryViewRestore.fp; dist = entryViewRestore.dist; cam.fov = entryViewRestore.fov; cam.updateProjectionMatrix(); entryViewRestore = null; }
    if (mine) { mine.g.visible = false; mine.tag.style.display = 'none'; }
    for (const p of others.values()) p.av.tag.style.display = 'none';
    pauseInput(); stepDistance = stepSide = 0; amb.update(0, 0, QUIET_PLACES, false);
    for (const r of residents) { r.av.g.visible = false; r.av.tag.style.display = 'none'; }
    world.setNativeWalk?.(false); world.setWalk(null); ui.sendPos?.({ x: me.x, z: me.z, f: 0 }); ui.onExit?.();
  }
  function roomSpawn(slug) {
    const r = world.room(slug); if (!r) return null;
    const x = (r.cell.x + 0.5) * CELL, z = (r.cell.z + 0.5) * CELL;
    return { x, z: z + 3.4, spread: 0.25, lookAt: { x, z } };
  }
  const api = { cam, update, enter, exit, setPeer, removePeer, say, roomSpawn,
    setItems(fn) { itemOf = fn; if (mine) dressAv(mine); for (const p of others.values()) dressAv(p.av); },
    setLook(code) { myLook = code || ''; if (mine) { mine.look = myLook; dressAv(mine); } },
    focus(minutes = 25) { me.focusEnd = Date.now() + minutes * 60 * 1000; amb.play('focus'); ui.toast?.(`Focus session started: ${minutes} minutes.`); },
    toggleSound() { const on = amb.toggle(); if (on) amb.start(); ui.onSoundChange?.(); ui.toast?.(on ? 'Station sounds on' : 'Station sounds off'); return on; },
    sound: (cue, variant = 0) => amb.play(cue, variant),
    cue: (name, variant = 0) => amb.play(name, variant), pauseInput,
    lookAlong(heading) { yaw = heading + Math.PI; pitch = 0.08; },
    canWalk: (x, z, y) => { if (!blockers.length) refresh(); return walkable(x, z, y); },
    get active() { return active; }, preload: loadAvatars, me, residents, ambience: amb };
  return api;
}
