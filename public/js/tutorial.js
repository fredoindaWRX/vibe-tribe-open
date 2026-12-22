// First-visit tutorial: a short tour of the walk-mode buttons (with a spotlight on each), how Vibe Credits work,
// then glowing, blinking arrows on the ground that lead from the North Dock to Tribe Center's "Getting around" board.
// Arrows follow the real dock -> bridge -> ramp route, then a shortest walkable path through the streets.
import * as THREE from 'three/webgpu';
import { NORTH_ROUTE } from './transit.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function createTutorial({ S, world, walk, toast }) {
  // ---------- 1. the button tour ----------
  let rates = { welcome: 200, approvedRoom: 50, upvoteReceived: 5, voteCast: 2 };
  fetch('/api/store', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).then(d => { if (d?.wallet?.rates) rates = d.wallet.rates; }).catch(() => {});
  const STEPS = () => [
    { title: 'Welcome aboard', text: 'Quick tour of the controls, about a minute. After that, glowing arrows on the ground walk you to Tribe Center. Skip any time.' },
    { title: 'Moving around', text: '<b>W A S D</b> or the arrow keys to walk, <b>Shift</b> to run, <b>Space</b> to jump or climb. Drag the screen to look around, scroll to zoom, <b>V</b> for first person. On a phone, use the stick in the corner.' },
    { title: 'Using things', text: 'Walk up to anything with a floating icon (seats, computers, shop counters, lifts, info boards, other people) and press <b>E</b>, or tap the button that pops up.' },
    { sel: '#mini', title: 'Your map', text: 'Shows where you are. Press <b>M</b> or tap it for the full map, where you can pick any place and travel there.' },
    { sel: '#wClimate', title: 'Climate control', text: 'The station makes its own weather: temperature, humidity, air and the growing season for the farms. Tap for details.' },
    { sel: '#chatBtn', title: 'Chat', text: 'Talk to everyone on the station. Say hi!' },
    { sel: '#wEmotes', title: 'Emotes', text: 'Wave, cheer, nod or dance. People nearby see it.' },
    { sel: '#wShop', title: 'Vibe Credits', text: `The station's own currency (not real money). You start with <b>${rates.welcome}</b>. You earn <b>${rates.approvedRoom}</b> when your business room is approved, <b>${rates.upvoteReceived}</b> for every upvote it gets and <b>${rates.voteCast}</b> for each vote you cast. Spend them here on clothes and brand drops, or on a terrace home.` },
    { sel: '#wId', title: 'Your station ID', text: 'Your ID card: name, businesses, home and look. Walk up to someone and press E to see theirs. Private details stay blurred.' },
    { sel: '#wLook', title: 'Your look', text: 'Switch your character between a man and a woman. Outfits from the store go on either.' },
    { sel: '#wExit', title: 'Map view', text: 'Back to the big map of the station any time (Esc). Press Walk in to come back.' },
    { title: 'Follow the arrows', text: 'Last thing: follow the blinking arrows on the ground. They take you from the dock to Tribe Center, where the info boards explain everything else.', last: true },
  ];
  let tourEl = null, spot = null, step = 0, steps = [];
  function place() {
    if (!tourEl) return; const s = steps[step], el = s.sel && document.querySelector(s.sel), r = el && el.offsetParent !== null ? el.getBoundingClientRect() : null;
    spot.hidden = !r; const card = tourEl.querySelector('.tourCard');
    if (r) {
      Object.assign(spot.style, { left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px' });
      const cw = card.offsetWidth, ch = card.offsetHeight, above = r.top > ch + 30;
      card.style.left = Math.max(10, Math.min(innerWidth - cw - 10, r.left + r.width / 2 - cw / 2)) + 'px';
      card.style.top = (above ? r.top - ch - 18 : Math.min(innerHeight - ch - 10, r.bottom + 18)) + 'px'; card.classList.remove('mid');
    } else { card.style.left = ''; card.style.top = ''; card.classList.add('mid'); }
  }
  function draw() {
    const s = steps[step];
    tourEl.querySelector('.tourCard').innerHTML = `<small>${step + 1} of ${steps.length}</small><h3>${esc(s.title)}</h3><p>${s.text}</p>
      <div class="tourBtns"><button class="btn" data-t="skip" type="button">Skip tour</button><span></span>${step ? '<button class="btn" data-t="back" type="button">Back</button>' : ''}<button class="btn pri" data-t="next" type="button">${s.last ? 'Show me the way' : 'Next'}</button></div>`;
    requestAnimationFrame(place);
  }
  function startTour() {
    stopTour(); steps = STEPS(); step = 0;
    tourEl = document.createElement('div'); tourEl.className = 'tour'; tourEl.innerHTML = '<div class="tourSpot" hidden></div><div class="tourCard" role="dialog" aria-label="Station tour"></div>';
    document.body.append(tourEl); spot = tourEl.querySelector('.tourSpot');
    tourEl.addEventListener('click', e => { const a = e.target.closest('[data-t]')?.dataset.t; if (!a) return;
      if (a === 'skip') { finishTour(); return; } if (a === 'back') step = Math.max(0, step - 1);
      if (a === 'next') { if (steps[step].last) { finishTour(); guideToCenter(); return; } step++; } draw(); });
    addEventListener('resize', place); draw();
  }
  function stopTour() { if (tourEl) { tourEl.remove(); tourEl = null; removeEventListener('resize', place); } }
  function finishTour() { stopTour(); localStorage.setItem('vt.tour', '1'); }

  // ---------- 2. glowing arrows on the ground ----------
  const ARROWS = 18, GAP = 2.2, AHEAD = 1.6;
  const chevron = (() => { const s = new THREE.Shape(); s.moveTo(-0.42, -0.2); s.lineTo(0, 0.24); s.lineTo(0.42, -0.2); s.lineTo(0.42, -0.02); s.lineTo(0, 0.42); s.lineTo(-0.42, -0.02); s.closePath();
    return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); })(); // points along -z before rotation by heading
  const arrowMat = [], arrows = [];
  for (let i = 0; i < ARROWS; i++) {
    const m = new THREE.MeshBasicMaterial({ color: '#F2C06B', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const o = new THREE.Mesh(chevron, m); o.scale.setScalar(1.6); o.visible = false; o.renderOrder = 5; o.userData.noOcc = true; arrowMat.push(m); arrows.push(o); S.add(o);
  }
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 26, 24, 1, true).translate(0, 13, 0), new THREE.MeshBasicMaterial({ color: '#F2C06B', transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  beacon.userData.bendRigid = true; beacon.userData.noOcc = true; beacon.visible = false; S.add(beacon);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.45, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#F2C06B', transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  ring.userData.noOcc = true; ring.visible = false; S.add(ring);
  let hud = null, guide = null, raf = 0;

  const G = (x, z) => world.surfaceAt?.(x, z) ?? 0;
  // shortest walkable path on the ground (1 m grid, 8 directions), then straightened where the way is clear
  function groundPath(a, b) {
    const ok = (x, z) => Math.abs(G(x, z)) < 0.6 && (walk.canWalk ? walk.canWalk(x, z, 0) : true);
    const x0 = Math.min(a.x, b.x) - 14, z0 = Math.min(a.z, b.z) - 14, W = Math.ceil(Math.abs(a.x - b.x) + 28), H = Math.ceil(Math.abs(a.z - b.z) + 28);
    const id = (i, j) => j * W + i, cost = new Float64Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1), free = new Int8Array(W * H).fill(-1);
    const isFree = k => { if (free[k] < 0) free[k] = ok(x0 + (k % W) + 0.5, z0 + Math.floor(k / W) + 0.5) ? 1 : 0; return free[k] === 1; };
    const si = Math.floor(a.x - x0), sj = Math.floor(a.z - z0), ti = Math.floor(b.x - x0), tj = Math.floor(b.z - z0), start = id(si, sj), goal = id(ti, tj);
    const open = [[0, start]]; cost[start] = 0; let found = false, guard = 0;
    while (open.length && guard++ < 60000) {
      let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
      const [, cur] = open.splice(bi, 1)[0]; if (cur === goal) { found = true; break; }
      const ci = cur % W, cj = Math.floor(cur / W);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue; const n = id(ni, nj);
        if (n !== goal && !isFree(n)) continue; if (di && dj && (!isFree(id(ci + di, cj)) || !isFree(id(ci, cj + dj)))) continue;
        const c = cost[cur] + (di && dj ? 1.414 : 1); if (c < cost[n]) { cost[n] = c; from[n] = cur; open.push([c + Math.hypot(ti - ni, tj - nj), n]); }
      }
    }
    if (!found) return [a, b];
    const pts = []; for (let k = goal; k !== -1; k = from[k]) pts.push({ x: x0 + (k % W) + 0.5, z: z0 + Math.floor(k / W) + 0.5 });
    pts.reverse(); pts[0] = { x: a.x, z: a.z }; pts[pts.length - 1] = { x: b.x, z: b.z };
    const clear = (p, q) => { const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.5); for (let i = 1; i < n; i++) { const t = i / n; if (!ok(p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t)) return false; } return true; };
    const out = [pts[0]]; let i = 0; while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !clear(pts[i], pts[j])) j--; out.push(pts[j]); i = j; }
    return out;
  }
  function centerTarget() {
    const board = (world.interactions?.() || []).find(o => /Getting around/.test(o.label || ''));
    return board ? { x: board.x, z: board.z } : { x: 0, z: 13 };
  }
  function guideToCenter() {
    const r = NORTH_ROUTE, me = walk.me, onDock = me.y > 12;
    const dock = onDock ? [{ x: me.x, z: me.z }, { x: r.bridge.x, z: (r.landing.z0 + r.landing.z1) / 2 }, { x: r.bridge.x, z: r.bridge.z0 }, { x: r.ramp.x, z: r.ramp.z0 - 0.5 }] : [{ x: me.x, z: me.z }];
    const foot = dock[dock.length - 1], goal = centerTarget();
    const street = groundPath(foot, goal);
    startGuide([...dock, ...street.slice(1)], { label: 'Tribe Center', done: () => toast?.('You made it to Tribe Center! The boards around the hub explain everything else. Tour button (?) replays the tour.', 'gold') });
  }
  function startGuide(points, opts = {}) {
    stopGuide(); guide = { pts: points, ...opts, seg: 0, t0: performance.now() };
    hud = document.createElement('div'); hud.className = 'card tourGuide'; hud.innerHTML = `<span class="tgA">➜</span><span>Follow the arrows to <b>${esc(opts.label || 'your goal')}</b> · <i>…</i></span><button class="btn" type="button">Stop</button>`;
    hud.querySelector('button').onclick = () => stopGuide(); document.body.append(hud);
    const g = points[points.length - 1]; beacon.position.set(g.x, G(g.x, g.z), g.z); ring.position.set(g.x, G(g.x, g.z) + 0.16, g.z); beacon.visible = ring.visible = true;
    cancelAnimationFrame(raf); const loop = () => { if (!guide) return; tick(); raf = requestAnimationFrame(loop); }; loop();
  }
  function stopGuide() { guide = null; cancelAnimationFrame(raf); hud?.remove(); hud = null; arrows.forEach(a => a.visible = false); beacon.visible = ring.visible = false; }
  const segLen = (p, q) => Math.hypot(q.x - p.x, q.z - p.z);
  function tick() {
    const P = guide.pts, me = walk.me, now = performance.now();
    if (!walk.active) { arrows.forEach(a => a.visible = false); return; }
    // nearest point on the remaining path (never step backwards past the current segment)
    let best = Infinity, bs = guide.seg, bt = 0;
    for (let s = guide.seg; s < Math.min(P.length - 1, guide.seg + 4); s++) {
      const a = P[s], b = P[s + 1], L = segLen(a, b) || 1, t = Math.max(0, Math.min(1, ((me.x - a.x) * (b.x - a.x) + (me.z - a.z) * (b.z - a.z)) / (L * L)));
      const d = Math.hypot(a.x + (b.x - a.x) * t - me.x, a.z + (b.z - a.z) * t - me.z); if (d < best) { best = d; bs = s; bt = t; }
    }
    guide.seg = bs;
    let remain = segLen(P[bs], P[bs + 1]) * (1 - bt); for (let s = bs + 1; s < P.length - 1; s++) remain += segLen(P[s], P[s + 1]);
    hud.querySelector('i').textContent = `${Math.round(remain + best)} m`;
    const goal = P[P.length - 1];
    if (Math.hypot(goal.x - me.x, goal.z - me.z) < 3 && Math.abs(G(goal.x, goal.z) - me.y) < 2) { const done = guide.done; stopGuide(); done?.(); return; }
    // walk along the path from just ahead of the player, dropping a chevron every GAP metres
    let s = bs, along = segLen(P[bs], P[bs + 1]) * bt + AHEAD;
    for (let i = 0; i < ARROWS; i++) {
      while (s < P.length - 1 && along > segLen(P[s], P[s + 1])) { along -= segLen(P[s], P[s + 1]); s++; }
      const o = arrows[i]; if (s >= P.length - 1) { o.visible = false; continue; }
      const a = P[s], b = P[s + 1], L = segLen(a, b) || 1, x = a.x + (b.x - a.x) * along / L, z = a.z + (b.z - a.z) * along / L;
      o.position.set(x, G(x, z) + 0.16, z); o.rotation.y = Math.atan2(-(b.x - a.x), -(b.z - a.z)); o.visible = true;
      // chase lights: a bright pulse runs forward along the arrows, with a soft blink on all of them
      const phase = ((now / 90 - i * 1.6) % 24 + 24) % 24, chase = Math.max(0, 1 - phase / 5);
      arrowMat[i].opacity = Math.min(1, (0.55 + 0.45 * chase) * (0.8 + 0.2 * Math.sin(now / 180)));
      arrowMat[i].color.setRGB(1, 0.75 + 0.25 * chase, 0.42 + 0.5 * chase); // the running pulse flashes nearly white
      along += GAP;
    }
    const pulse = 1 + Math.sin(now / 260) * 0.12; ring.scale.set(pulse, 1, pulse); beacon.material.opacity = 0.16 + 0.1 * (Math.sin(now / 300) + 1) / 2;
  }

  return { get path() { return guide?.pts; }, startTour, finishTour, guideToCenter, startGuide, stopGuide, get seen() { return !!localStorage.getItem('vt.tour'); } };
}
