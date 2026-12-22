import { createWorld, setHardwareTier } from './world.js';
import { detect, showCheck, trackLoading } from './syscheck.js';
import { createWalk } from './walk.js';
import { bindAudioControls } from './audio-controls.js';
import { createTutorial } from './tutorial.js';
import { createEditor } from './editor.js';
import { api, session, events, presence, ApiError } from './api.js';
import { svg, ICONS } from './icons.js';
import { sectorOf } from './eco.js';
import { slotFor } from './districts.js';
import { SLOTS, SLOT_LABEL, lookCode, parseLook } from './store-catalog.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COLS = ['#72C6BD', '#F2C06B', '#ff8a7a', '#9db4ff', '#e59bff', '#7fd8a6', '#F4F1E9'];
const ORIGIN = location.origin;
let me = null;          // { member, rooms, keys, mcp_url, link_code }
let worldData = null;   // last /api/world
let openSlug = null;
let myColor = localStorage.getItem('vt.c') || COLS[Math.floor(Math.random() * COLS.length)]; localStorage.setItem('vt.c', myColor);

function toast(text, cls = '') {
  // compact one-line pill with a status dot, a close button and a cyan rail that runs down until it dismisses itself
  const d = document.createElement('div'); d.className = 'toast ' + cls; d.innerHTML = '<i class="tDot"></i><span></span><button class="tX" aria-label="Dismiss">×</button><b class="tRail"></b>';
  d.querySelector('span').textContent = text; $('#toasts').append(d);
  while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
  const gone = () => { d.style.opacity = 0; d.style.transform = 'translateY(-6px)'; setTimeout(() => d.remove(), 400); };
  d.querySelector('.tX').onclick = gone; setTimeout(gone, 3800);
}
async function copy(text, what = 'Copied') { try { await navigator.clipboard.writeText(text); toast(what + ' to clipboard'); } catch { prompt('Copy this:', text); } }
const errText = e => e instanceof ApiError ? (e.code === 'connect_agent_first' ? 'Connect your agent first: MCP or an API key unlocks the routes.' : e.message) : 'Network error, try again.';

// ---------------------------------------------------------------- world
const progressTxt = $('#ltxt');
progressTxt.textContent = 'Checking this computer…';
const load = trackLoading(); load.stage(4);
const hw = await detect(); setHardwareTier(hw.tier); window.__hw = hw;
showCheck(hw, (localStorage.getItem('vt.tier') || 'auto') === 'auto' ? hw.tier : localStorage.getItem('vt.tier'));
load.stage(12); progressTxt.textContent = 'Building the station…';
const world = await createWorld($('#world'), {
  labels: $('#labels'),
  onOpen: slug => openProfile(slug),
  onLabel: () => {},
  onRoom: () => {},
  onSlot: () => toast('Open lot: an approved room can grow here. Tap “Open a room” to claim one.'),
  onEmpty: () => {},
  onInteract: () => $('#hint').classList.add('gone'),
  onMonorail: chooseMonorail,
  closeMonorail: () => document.querySelector('.rail-dialog')?.close(),
  toast,
}).catch(error => { showStartupFailure(); throw error; });
progressTxt.textContent = 'Placing rooms…'; load.stage(70);
window.__vt = { world };

function chooseMonorail(stations, fromIndex) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog'); dialog.className = 'rail-dialog';
    dialog.setAttribute('aria-labelledby', 'rail-title');
    dialog.innerHTML = `<p class="rail-kicker">Ring line · ${esc(stations[fromIndex].name)}</p><h2 id="rail-title">Where would you like to go?</h2><p>Ride along the river and step off at a neighborhood promenade.</p><div class="rail-stops">${stations.map((s, i) => i === fromIndex ? '' : `<button type="button" class="btn" data-stop="${i}"><span>${esc(s.name)}</span><span aria-hidden="true">→</span></button>`).join('')}</div><button type="button" class="btn rail-cancel">Stay here</button>`;
    let selected = null;
    dialog.addEventListener('click', event => {
      const stop = event.target.closest('[data-stop]');
      if (stop) { selected = +stop.dataset.stop; dialog.close(); }
      else if (event.target.closest('.rail-cancel') || event.target === dialog) dialog.close();
    });
    for (const type of ['keydown', 'keyup']) dialog.addEventListener(type, event => event.stopPropagation());
    dialog.addEventListener('close', () => { dialog.remove(); resolve(selected); }, { once: true });
    document.body.append(dialog); dialog.showModal();
  });
}

const myVotes = new Map(); // slug -> 1 | -1 (signed-in member's own votes)
async function loadWorld() {
  worldData = await api('/api/world');
  if (me || session.token) for (const r of worldData.rooms) { if (r.my_vote) myVotes.set(r.slug, r.my_vote); else myVotes.delete(r.slug); }
  return worldData;
}
async function streetSlot(trade) {
  await loadWorld();
  world.setSlots(worldData.open_slots);
  return slotFor(trade, worldData.open_slots);
}
try {
  await loadWorld();
  await world.setRooms(worldData.rooms);
  world.setSlots(worldData.open_slots);
} catch (e) { toast('Could not load the world. Is the server running?'); console.error(e); }
performance.mark('tribe:world-built');
progressTxt.textContent = 'Opening the station…'; load.stage(95);
$('#gfxInfo').textContent = `${world.backend} · ${hw.gpu || 'graphics'} · auto picked ${hw.tier}`;

// deep link: /r/:slug
const deep = location.pathname.match(/^\/r\/([a-z0-9-]+)/i);
if (deep) setTimeout(() => openProfile(deep[1], { replace: true }), 300);
addEventListener('popstate', () => { const m = location.pathname.match(/^\/r\/([a-z0-9-]+)/i); if (m) openProfile(m[1], { nohist: true }); else closeProfile({ nohist: true }); });

// Vibe Credits and terrace homes
let homesData = null;
async function loadHomes() { try { homesData = await api('/api/homes'); world.setHomes?.(homesData.homes, me?.member?.color); } catch {} return homesData; }
loadHomes();

// live updates
events(async ev => {
  if (ev.type === 'homes') { await loadHomes(); if (tab === 'homes' && !$('#dash').hidden) renderDash(); return; }
  const r = ev.room; if (!r) return;
  if (ev.type === 'removed') { world.removeRoom(r.slug); if (openSlug === r.slug) closeProfile(); }
  else {
    const isNew = !world.room(r.slug);
    await world.upsertRoom(r, isNew);
    if (isNew) toast(`${r.name} just opened on the map`, 'gold');
    if (openSlug === r.slug) fillProfile(r);
  }
  try { await loadWorld(); world.setSlots(worldData.open_slots); } catch {}
  if (me) refreshMe();
});

// zoom + graphics
$('#zIn').onclick = () => world.zoom(0.75);
$('#zOut').onclick = () => world.zoom(1.33);
$('#zFit').onclick = () => world.fitAll();
$('#gfx').onclick = () => { $('#gfxMenu').hidden = !$('#gfxMenu').hidden; drawTiers(); };
function drawTiers() {
  $('#tiers').innerHTML = ['auto', 'low', 'medium', 'high', 'ultra'].map(t => `<button type="button" data-t="${t}" class="${world.tierName === t ? 'on' : ''}">${t}</button>`).join('');
  $('#tiers').onclick = e => { const b = e.target.closest('button'); if (!b) return; world.setTier(b.dataset.t); drawTiers(); };
  $('#gfxInfo').textContent = `${world.backend} · running ${world.tier} · ${Math.round(world.fps)} fps`;
}

// ---------------------------------------------------------------- profile
const CENTER = { slug: 'center', name: 'Tribe Center', icon: 'arch', tagline: 'The plaza every room grows from.', description: 'Rooms that an admin approves attach to an open edge of the plaza or of an approved neighbour, so the city grows outward from this arch. Any business can open one: connect an agent through MCP or an API key, or hand it the art-sheet PDF and upload its transparent PNG.', colors: { primary: '#F2C06B', accent: '#72C6BD' } };
function heroHTML(r) {
  const onAir = (r.props || []).some(p => p.type === 'on_air_sign');
  if (r.art) return `<img class="art" src="${esc(r.art)}" alt="${esc(r.name)} room art">`;
  const em = r.logo ? `<img src="${esc(r.logo)}" alt="">` : svg(r.icon, 46, 1.4);
  return `<div class="emblem" style="--c:${esc(r.colors?.primary || '#F2C06B')}">${em}</div>${onAir ? '<span class="onair">ON AIR</span>' : ''}
  <svg class="signal" viewBox="0 0 420 80" preserveAspectRatio="none"><path class="bg" d="${sigPath()}"/><path d="${sigPath()}"/></svg>
  <span class="live"><i></i>${r.slug === 'center' ? 'Plaza open' : 'Room open'}</span>`;
}
function sigPath() { let d = 'M0 40'; for (let x = 0; x <= 420; x += 6) { const u = x / 420, y = 40 - 18 * Math.sin(u * 20) * 0.6 - (Math.abs(((u * 5 + 0.5) % 1) - 0.5) < 0.03 ? 26 * Math.sin(u * 180) : 0) - 6 * Math.sin(u * 53); d += ` L${x} ${y.toFixed(1)}`; } return d; }
function fillProfile(r) {
  $('#pHero').innerHTML = heroHTML(r);
  $('#pName').textContent = r.name; $('#pTag').textContent = r.tagline || '';
  $('#pDesc').textContent = r.description || '';
  // the profile the brief asks for: only what the owner filled in shows
  const fact = (k, v) => v ? `<div class="fact"><small>${k}</small><p>${esc(v)}</p></div>` : '';
  const when = r.traction_date ? new Date(r.traction_date + 'T12:00:00').toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' }) : '';
  const contact = r.contact ? (/^https:/i.test(r.contact) ? `<a href="${esc(r.contact)}" target="_blank" rel="noopener">${esc(r.contact.replace(/^https:\/\/(www\.)?/, ''))} ↗</a>` : `<a href="mailto:${esc(r.contact)}">${esc(r.contact)}</a>`) : '';
  const facts = r.slug === 'center' ? '' : [
    r.story ? `<div class="fact wide"><small>Our story</small><p>${esc(r.story)}</p></div>` : '',
    fact('Who it is for', r.audience), fact('Problem we solve', r.problem), fact('Price', r.price), fact('Location', r.location),
    r.traction ? `<div class="fact"><small>Traction</small><p><b>${esc(r.traction)}</b>${when ? ` <span class="tiny">as of ${esc(when)}</span>` : ''}</p></div>` : '',
    r.featured?.length ? `<div class="fact wide"><small>Featured work</small><ul>${r.featured.map(f => `<li>${f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.title)} ↗</a>` : esc(f.title)}</li>`).join('')}</ul></div>` : '',
    contact ? `<div class="fact"><small>Contact</small><p>${contact}</p></div>` : '',
  ].join('');
  $('#pFacts').innerHTML = facts; $('#pFacts').hidden = !facts;
  const chips = [];
  if (r.slug === 'center') chips.push(['gold', `${worldData?.rooms?.length || 0} rooms`], ['teal', `${worldData?.open_slots?.length || 0} open lots`]);
  else {
    chips.push(['gold', svg(r.icon, 13) + ' ' + esc(r.icon)]);
    if (r.cell) chips.push(['', `Lot ${r.cell.x}, ${r.cell.z}`]);
    chips.push(['teal', { mcp: 'Built over MCP', api: 'Built with an API key', pdf: 'Built from PDF + PNG', seed: 'Founding room' }[r.via] || r.via]);
    if (r.owner?.name) chips.push(['', 'by ' + esc(r.owner.name)]);
  }
  $('#pChips').innerHTML = chips.map(([c, t]) => `<span class="chip ${c}">${t}</span>`).join('');
  const a = [];
  if (r.slug === 'center') a.push(`<button class="btn pri" data-a="walk">Walk inside</button>`, `<button class="btn" data-a="dash">Open a room</button>`, `<a class="btn" href="/api/brief.pdf" download>Art-sheet PDF</a>`);
  else {
    if (r.url) a.push(`<a class="btn pri" href="${esc(r.url)}" target="_blank" rel="noopener">Visit ${esc(new URL(r.url).hostname.replace(/^www\./, ''))} ↗</a>`);
    const v = r.votes || { up: 0, down: 0, net: 0, tiles: 1 }, mine = myVotes.get(r.slug) || 0;
    a.push(`<span class="votes" role="group" aria-label="Vote on this room"><button class="btn vote up${mine === 1 ? ' on' : ''}" data-a="up" aria-pressed="${mine === 1}">↑ Upvote</button><span class="net" title="${v.up} up · ${v.down} down · ${v.tiles} tile${v.tiles === 1 ? '' : 's'} high"><b>${v.net}</b> net</span><button class="btn vote down${mine === -1 ? ' on' : ''}" data-a="down" aria-pressed="${mine === -1}">↓ Downvote</button></span>`);
    a.push(`<button class="btn" data-a="walk">Walk to this room</button>`, `<button class="btn" data-a="share">Copy share link</button>`);
  }
  a.push(`<button class="btn ghost" data-a="close">Back to map</button>`);
  $('#pActions').innerHTML = a.join('');
  $('#pActions').onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'share') { const url = `${ORIGIN}/r/${r.slug}`; if (navigator.share && matchMedia('(pointer:coarse)').matches) navigator.share({ title: r.name + ' on Vibe Tribe', url }).catch(() => {}); else copy(url, 'Share link copied'); }
    if (b.dataset.a === 'close') closeProfile();
    if (b.dataset.a === 'walk') walkIn(r.slug);
    if (b.dataset.a === 'dash') { closeProfile(); openDash(); }
    if (b.dataset.a === 'up' || b.dataset.a === 'down') castVote(r, b.dataset.a === 'up' ? 1 : -1);
  };
}
let voting = false;
async function castVote(r, v) {
  if (!session.token || !me) { toast('Join the tribe to vote on rooms.'); closeProfile(); openDash('join'); return; }
  if (voting) return; voting = true;
  const value = myVotes.get(r.slug) === v ? 0 : v; // tapping the same vote again clears it
  try {
    const u = await api('/api/rooms/' + encodeURIComponent(r.slug) + '/vote', { method: 'POST', body: { value } });
    if (u.my_vote) myVotes.set(r.slug, u.my_vote); else myVotes.delete(r.slug);
    if (world.room(r.slug)) await world.upsertRoom(u, false);
    if (openSlug === r.slug) fillProfile(u);
    const n = u.votes.net, t = u.votes.tiles;
    toast(`${n} net vote${Math.abs(n) === 1 ? '' : 's'} · ${t} tile${t === 1 ? '' : 's'} high`, 'gold');
    walk.sound('success');
  } catch (e) { toast(errText(e)); }
  voting = false;
}
async function openProfile(slug, o = {}) {
  let r = slug === 'center' ? CENTER : world.room(slug);
  if (!r) { try { r = await api('/api/rooms/' + encodeURIComponent(slug)); } catch { toast('That room is not on the map (yet).'); closeProfile({ nohist: true }); return; } }
  openSlug = slug; fillProfile(r); $('#profile').hidden = false;
  if (world.room(slug) || slug === 'center') world.focus(slug, { sheet: true });
  const path = slug === 'center' ? '/' : '/r/' + slug;
  if (!o.nohist && location.pathname !== path) history[o.replace ? 'replaceState' : 'pushState']({}, '', path);
  document.title = slug === 'center' ? 'Vibe Tribe' : `${r.name} · Vibe Tribe`;
  sendPos();
}
function closeProfile(o = {}) {
  if ($('#profile').hidden) return;
  $('#profile').hidden = true; openSlug = null; document.title = 'Vibe Tribe — a world where any business can open a room';
  if (!o.nohist && location.pathname !== '/') history.pushState({}, '', '/');
}
$('#pClose').onclick = () => closeProfile();
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#dash').hidden) closeDash(); else if (!$('#profile').hidden) closeProfile(); else if (walk?.active && !document.querySelector('#mini.big')) walk.exit(); } });

// ---------------------------------------------------------------- presence + chat
const peers = new Set();
function line(n, c, text, sys) { const d = document.createElement('div'); d.className = sys ? 'sys' : 'm'; if (sys) d.textContent = text; else { const b = document.createElement('b'); b.textContent = n + ':'; b.style.color = c || '#F2C06B'; d.append(b, document.createTextNode(text)); } $('#log').append(d); while ($('#log').children.length > 60) $('#log').firstChild.remove(); $('#log').scrollTop = 1e9; }
const myName = () => me?.member?.name || localStorage.getItem('vt.n') || 'Visitor';
let myId = null, myLook = '', shopReady = false; // myLook: what I wear, as outfit|hat|acc|badge
const pres = presence(() => ({ n: myName(), c: myColor, k: localStorage.getItem('vt.k') || 'm', lk: myLook, u: me?.member?.id || '' }), m => {
  if (m.t === 'welcome') { myId = m.id; (m.chat || []).forEach(c => line(c.n, c.c, c.text)); }
  else if (m.t === 'peers') { for (const p of m.list || []) if (p.id !== myId) { peers.add(p.id); world.setPeer(p.id, p); walk.setPeer(p.id, p); } }
  else if (m.t === 'join' || m.t === 'state') { if (m.id === myId) return; peers.add(m.id); world.setPeer(m.id, m); walk.setPeer(m.id, m); }
  else if (m.t === 'leave') { peers.delete(m.id); world.removePeer(m.id); walk.removePeer(m.id); }
  else if (m.t === 'chat') { line(m.n, m.c, m.text); walk.say(m.id === myId ? 'me' : m.id, m.text); }
  else if (m.t === 'closed') { for (const id of peers) { world.removePeer(id); walk.removePeer(id); } peers.clear(); }
  $('#active span').textContent = `${peers.size + 1} active`;
});
function sendPos() { if (walk.active) return; const c = world.center(); pres.pos({ x: c.x, z: c.z, y: 0, f: 0, ry: 0, mv: 0 }); }
setInterval(sendPos, 1500);
$('#chatBtn').onclick = () => { const h = !$('#chat').hidden; $('#chat').hidden = h; $('#chatBtn').setAttribute('aria-expanded', String(!h)); if (!h) $('#chatIn').focus(); };
$('#chatForm').onsubmit = e => { e.preventDefault(); const t = $('#chatIn').value.trim(); if (!t) return; pres.chat(t); $('#chatIn').value = ''; };

// every member with a room keeps a ship in the hangar; yours is parked in the first bay
function setFleet() {
  if (!worldData) return; const seen = new Set(), list = [{ name: (myName?.() || 'You') + ' · Starter', color: myColor, seed: 7 }];
  for (const r of worldData.rooms) { if (seen.has(r.name)) continue; seen.add(r.name); list.push({ name: r.name, color: r.colors?.primary || '#72C6BD' }); }
  world.setFleet(list);
}
// ---------------------------------------------------------------- walk inside
let soundControls = null;
const walk = createWalk(world, {
  onOpen: slug => openProfile(slug), toast, name: myName, color: () => myColor,
  sendPos: o => pres.pos(o), onExit: () => { soundControls?.close(); sendPos(); world.fitAll?.(); },
  onSoundChange: () => soundControls?.sync(),
  say: () => pres.hello(),
  onClaim: () => { walk.exit(); openDash(); toast('Open lot: connect an agent or upload your art, then an admin places your room.', 'gold'); },
  onComputer: () => openTerminal(),
  onPerson: (u, n) => openId(u, n),
});
soundControls = bindAudioControls(walk.ambience, { onOpen: () => walk.pauseInput() });
setFleet();
let arrived = false;
function walkIn(slug) {
  // Unlock from the click before the asynchronous docking sequence starts.
  if (navigator.userActivation?.isActive) walk.ambience.start();
  closeProfile({ nohist: true }); closeDash?.();
  // the first time in, you fly your own ship in and dock; after that you step straight out in the hangar
  if (!slug && !arrived && !/[?&]nointro/.test(location.search)) { arrived = true; world.arrive(myColor, () => { walk.enter(world.hangarSpawn()); setTimeout(() => { if (!tutorial.seen) tutorial.startTour(); else { toast('North Dock terminal. Follow the arrows to Tribe Center.', 'gold'); tutorial.guideToCenter(); } }, 1800); }); }
  else if (slug === 'center') walk.enter(world.centerSpawn);
  else if (slug) walk.enter(walk.roomSpawn(slug));
  else walk.enter(world.hangarSpawn());
  if (!matchMedia('(pointer:coarse)').matches) { $('#chat').hidden = false; $('#chatBtn').setAttribute('aria-expanded', 'true'); }
  if (!localStorage.getItem('vt.walked')) { localStorage.setItem('vt.walked', '1'); toast(matchMedia('(pointer:coarse)').matches ? 'Joystick to walk, drag to look. Tap the map to travel.' : 'WASD to walk, Shift to run, Space to jump or climb, drag to look. E to sit or open a profile. M for the map.', 'gold'); }
}
$('#walkIn').onclick = () => walk.active ? walk.exit() : walkIn();
$('#exploreHabitat').onclick = async () => {
  walk.ambience.start();
  stopDemo(true); if (demoTask) await demoTask;
  closeProfile({ nohist: true }); closeDash();
  walk.enter(world.habitatSpawn());
  toast('Garden overlook · follow the paths and ramps around the ring. WASD to walk, Shift to run, V to switch view, M for the map.', 'gold');
};
new MutationObserver(() => { $('#walkIn span').textContent = walk.active ? 'Leave' : 'Walk in'; }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
walk.preload?.(); window.__vt.walk = walk;
// first-visit tour of the buttons and credits, then glowing arrows from the dock to Tribe Center; ? replays it
const tutorial = createTutorial({ S: world.S, world, walk, toast }); window.__vt.tutorial = tutorial;
$('#wTour').onclick = () => tutorial.startTour();
// developer editor for admins: drag props and buildings around, save the layout for everyone (Ctrl+Shift+E)
const editor = createEditor({ world, walk, api, toast, canvas: $('#world') }); window.__vt.editor = editor;
editor.setAdminCheck(() => !!me?.member?.is_admin);
$('#mEdit').onclick = () => editor.toggle();

// ---------------------------------------------------------------- account
async function refreshMe() {
  if (!session.token) { me = null; paintAcct(); return null; }
  try { me = await api('/api/me'); } catch (e) { if (e.status === 401) { session.token = ''; me = null; } }
  if (me && !homesData?.wallet) loadHomes();
  if (shopReady) loadShop(); paintAcct(); return me;
}
function paintAcct() {
  $('#acct').hidden = !me; if (me) { $('#acctI').textContent = (me.member.name || '?').trim()[0].toUpperCase(); $('#acct').title = me.member.name + (me.member.is_admin ? ' · admin' : ''); }
  $('#openDash').textContent = me?.member?.is_admin ? 'Dashboard' : me ? 'My rooms' : 'Open a room';
  $('#mEdit').hidden = !me?.member?.is_admin;
}
await refreshMe();
pres.hello();

// ---------------------------------------------------------------- dashboard
let tab = 'join', poll = null, adminFilter = 'submitted', newKey = null, payOpen = null, profOpen = null;
// the owner's profile editor: the brief's profile fields. On a live room the change goes to review like any edit.
function profForm(r) {
  const v = r.pending || r, f = v.featured || [];
  const inp = (n, label, max, ph = '', type = 'text') => `<label class="f"><span>${label}</span><input name="${n}" type="${type}" maxlength="${max}" placeholder="${esc(ph)}" value="${esc(v[n] || '')}"></label>`;
  return `<form class="pay prof" data-profform="${esc(r.id)}"><b>Public profile</b><p class="tiny">Everything is optional. ${r.status === 'approved' ? 'On a live room, changes go to the admins and visitors keep seeing the approved profile until then.' : 'Saved to your draft.'}</p>
    <label class="f"><span>Our story</span><textarea name="story" maxlength="1200" rows="3" placeholder="How the business started and what drives it">${esc(v.story || '')}</textarea></label>
    <div class="grid2">${inp('audience', 'Who it is for', 200, 'e.g. Independent coffee shops')}${inp('problem', 'Problem you solve', 300, 'e.g. Ordering stock takes hours')}</div>
    <div class="grid2">${inp('price', 'Price', 80, 'e.g. From $9 a month')}${inp('location', 'Location', 80, 'e.g. Austin, Texas')}</div>
    <div class="grid2">${inp('traction', 'Users or sales count', 80, 'e.g. 1,200 users')}${inp('traction_date', 'As of (date)', 10, '', 'date')}</div>
    ${[0, 1, 2].map(i => `<div class="grid2"><label class="f"><span>Featured work ${i + 1}</span><input name="ft${i}" maxlength="60" placeholder="Title" value="${esc(f[i]?.title || '')}"></label><label class="f"><span>Link (https://)</span><input name="fu${i}" type="url" maxlength="300" placeholder="https://" value="${esc(f[i]?.url || '')}"></label></div>`).join('')}
    ${inp('contact', 'Contact (email or https:// link)', 200, 'hello@yourbusiness.com')}
    <div class="row"><button class="btn pri small" type="submit">Save profile</button><button class="btn small ghost" type="button" data-prof="${esc(r.id)}">Cancel</button></div></form>`;
}
const connected = () => !!me?.member?.connected_at;
function tabsFor() {
  const t = [['join', me ? 'Membership' : 'Join']];
  t.push(['connect', 'Connect agent', !me]);
  t.push(['build', 'Build a room', !connected()]);
  t.push(['rooms', 'My rooms', !me, me?.rooms?.length]);
  t.push(['homes', 'Homes & credits', !me]);
  if (me?.member?.is_admin) t.push(['admin', 'Admin', false, me?.admin_count]);
  return t;
}
function openDash(which) {
  tab = which || (!me ? 'join' : !connected() ? 'connect' : me.rooms?.length ? 'rooms' : 'build');
  $('#dash').hidden = false; $('#scrim').hidden = false; renderDash();
  clearInterval(poll);
  poll = setInterval(async () => { if (!me || $('#dash').hidden) return; const was = connected(); await refreshMe(); if (!was && connected()) { toast('Agent connected — all three routes are unlocked', 'gold'); if (tab === 'connect') renderDash(); } else if (tab === 'rooms') renderRoomsSoft(); }, 3000);
}
function closeDash() { $('#dash').hidden = true; $('#scrim').hidden = true; clearInterval(poll); }
$('#openDash').onclick = () => openDash();
$('#acct').onclick = () => openDash('join');
$('#dClose').onclick = closeDash; $('#scrim').onclick = closeDash;

function stepper() {
  const s = [['Join', !!me], ['Connect', connected()], ['Draft', !!me?.rooms?.length], ['Pay $10', me?.rooms?.some(r => r.paid)], ['Review', me?.rooms?.some(r => r.status === 'submitted' || r.status === 'approved')]];
  const now = s.findIndex(x => !x[1]);
  return `<div class="steps">${s.map(([n, d], i) => `<div class="${d ? 'done' : i === now ? 'now' : ''}">${d ? '✓ ' : ''}${n}</div>`).join('')}</div>`;
}
async function renderDash() {
  if (me?.member?.is_admin) { try { const q = await api('/api/admin/rooms?status=submitted'); me.admin_count = q.rooms?.length || 0; } catch {} }
  $('#tabs').innerHTML = tabsFor().map(([id, name, lock, n]) => `<button role="tab" type="button" data-t="${id}" class="${tab === id ? 'on' : ''}" aria-selected="${tab === id}">${lock ? `<span class="lock">${svg('lock', 13)}</span>` : ''}${esc(name)}${n ? `<span class="n">${n}</span>` : ''}</button>`).join('');
  $('#tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; tab = b.dataset.t; renderDash(); };
  const body = $('#tabBody');
  body.innerHTML = stepper() + (TABS[tab] || TABS.join)();
  (WIRE[tab] || (() => {}))(body);
}
const lockView = (msg, btn) => `<div class="lockv"><div style="color:var(--sign)">${svg('lock', 26)}</div><b style="color:var(--ink)">Locked</b><span>${msg}</span>${btn || ''}</div>`;

const TABS = {
  homes() {
    if (!me) return `<div class="box locked" style="min-height:200px">${lockView('Join first: every member starts with 200 Vibe Credits.', '<button class="btn pri" data-go="join">Join free</button>')}</div>`;
    const H = homesData; if (!H || !H.wallet) return `<div class="box"><p class="muted">Loading the market…</p></div>`;
    const w = H.wallet, mine = H.homes.filter(h => h.mine), secs = [[0, 'Tribe Center'], [2, 'Lakeside'], [4, 'Orchard Hill']];
    const card = h => `<div class="home ${h.mine ? 'mine' : h.owner ? 'sold' : ''}"><div><b>${esc(h.side > 0 ? 'North' : 'South')} terrace ${h.level} · home ${h.id.slice(-1)}</b><span class="tiny">${h.mine ? 'Yours' : h.owner ? 'Owned by ' + esc(h.owner) : h.price + ' credits'}</span></div><button class="btn small" data-visit-home="${h.id}">Visit</button>${!h.owner ? `<button class="btn small ${w.balance >= h.price && w.owned.length < w.max_homes ? 'pri' : ''}" data-buy="${h.id}" ${w.balance >= h.price && w.owned.length < w.max_homes ? '' : 'disabled'}>Buy</button>` : ''}</div>`;
    return `<div class="box hl"><div class="row sb"><div><h3>${w.balance} Vibe Credits</h3><p class="muted">Simulated currency, no real money. Earn it by taking part, spend it on a terrace home on the ring.</p></div><div class="wallet">◈</div></div>
      <div class="earn"><span>Welcome <b>+${w.rates.welcome}</b></span><span>Each approved room <b>+${w.rates.approvedRoom}</b> <i>(${w.breakdown.approved_rooms})</i></span><span>Each upvote your rooms get <b>+${w.rates.upvoteReceived}</b> <i>(${w.breakdown.upvotes_received})</i></span><span>Each vote you cast <b>+${w.rates.voteCast}</b> <i>(${w.breakdown.votes_cast})</i></span>${w.spent ? `<span>Spent on homes <b>−${w.spent}</b></span>` : ''}</div></div>
      ${mine.length ? `<div class="box"><h3>Your homes</h3><p class="muted">Your homes glow in your colour on the terraces. Each comes furnished. Visit the entrance, then walk through the open doorway to explore.</p><div class="homes">${mine.map(card).join('')}</div></div>` : ''}
      ${secs.map(([sec, n]) => `<div class="box"><h3>${n}</h3><p class="muted tiny">${sec === 0 ? 'Above Tribe Center, closest to every room.' : sec === 2 ? 'Over the fish ponds and the lake.' : 'Over the fruit orchards and the park woods.'} Higher terraces cost more and see further.</p><div class="homes">${H.homes.filter(h => h.section === sec && !h.mine).map(card).join('')}</div></div>`).join('')}`;
  },
  join() {
    if (me) return `<div class="box"><div class="row sb"><div><h3>${esc(me.member.name)}</h3><p class="muted">Member${me.member.is_admin ? ' · <span style="color:var(--sign)">Admin</span>' : ''} · membership is simulated and free</p></div><button class="btn" id="signOut">Sign out</button></div>
      <div class="status ${connected() ? 'on' : ''}"><div class="si">${svg(connected() ? 'spark' : 'lock', 20)}</div><div><b>${connected() ? 'Agent connected via ' + (me.member.connected_via === 'mcp' ? 'MCP' : 'API key') : 'No agent connected yet'}</b><p class="muted">${connected() ? 'All three routes are unlocked.' : 'Connect over MCP or with an API key to unlock the routes.'}</p></div></div></div>${me.member.has_password ? '<p class="tiny" style="margin-top:10px">Email sign-in is on for this account.</p>' : `<form class="box" id="pwForm" style="margin-top:12px"><div><h3>Sign in from any device</h3><p class="muted">Add an email and password to this account.</p></div><div class="grid2"><label class="f"><span>Email</span><input name="email" type="email" required maxlength="120" autocomplete="username" value="${esc(localStorage.getItem('vt.email') || '')}"></label><label class="f"><span>Password (8+ characters)</span><input name="password" type="password" required minlength="8" maxlength="200" autocomplete="new-password"></label></div><div class="row"><button class="btn" type="submit">Turn on email sign-in</button><span class="tiny" id="pwMsg"></span></div></form>`}`;
    return `<form class="box hl" id="joinForm">
      <div><h3>Join the tribe</h3><p class="muted">Membership is simulated and free. Your rooms stay private drafts until you pay the one-time $10 listing (simulated) and an admin approves them.</p></div>
      <div class="grid2"><label class="f"><span>Your name or business</span><input name="name" required maxlength="40" autocomplete="name" placeholder="Tommy"></label>
      <label class="f"><span>Email (to sign back in)</span><input name="email" type="email" maxlength="120" autocomplete="email" placeholder="you@studio.com" value="${esc(localStorage.getItem('vt.email') || '')}"></label></div>
      <label class="f"><span>Password (8+ characters, optional: lets you sign in on any device)</span><input name="password" type="password" minlength="8" maxlength="200" autocomplete="new-password"></label>
      <details><summary class="tiny" style="cursor:pointer">Judge or admin? Add the admin code</summary><label class="f" style="margin-top:8px"><span>Admin code</span><input name="admin_code" maxlength="40" autocomplete="off"></label></details>
      <div class="row"><button class="btn pri" type="submit">Join free</button><span class="tiny" id="joinMsg"></span></div></form>
    <form class="box" id="loginForm"><div><h3>Already a member?</h3><p class="muted">Sign in with your email and password.</p></div>
      <div class="grid2"><label class="f"><span>Email</span><input name="email" type="email" required maxlength="120" autocomplete="username" value="${esc(localStorage.getItem('vt.email') || '')}"></label>
      <label class="f"><span>Password</span><input name="password" type="password" required maxlength="200" autocomplete="current-password"></label></div>
      <div class="row"><button class="btn" type="submit">Sign in</button><span class="tiny" id="loginMsg"></span></div></form>`;
  },
  connect() {
    if (!me) return `<div class="box locked" style="min-height:200px">${lockView('Join first, then connect an agent.', '<button class="btn pri" data-go="join">Join free</button>')}</div>`;
    const mcp = me.mcp_url, code = me.link_code;
    const keys = (me.keys || []).map(k => `<div class="row sb"><code>${esc(k.prefix)}…</code><span class="tiny">${k.last_used_at ? 'used ' + ago(k.last_used_at) : 'never used'}</span><button class="btn small danger" data-revoke="${esc(k.id)}">Revoke</button></div>`).join('') || '<p class="tiny">No keys yet.</p>';
    return `<div class="status ${connected() ? 'on' : ''}"><div class="si">${svg(connected() ? 'spark' : 'lock', 20)}</div><div><b>${connected() ? 'Connected via ' + (me.member.connected_via === 'mcp' ? 'MCP' : 'API key') + ' — routes unlocked' : 'Waiting for your agent…'}</b><p class="muted">${connected() ? 'Your agent can now create private drafts. You can also use the PDF + PNG route.' : 'Pick one: link over MCP, or give your agent an API key. This page updates the moment it connects.'}</p></div></div>
    <div class="grid2">
      <div class="route"><div class="ri">${svg('chat', 22)}</div><h3>MCP</h3><p class="muted">Copy the server URL into your agent, then ask it to link your account with this code.</p>
        <div class="copy"><code>${esc(mcp)}</code><button class="btn small" data-copy="${esc(mcp)}">Copy</button></div>
        <div class="row sb"><span class="linkcode">${esc(code)}</span><button class="btn small" data-copy="${esc(code)}">Copy code</button></div>
        <div class="code-wrap"><pre class="code">claude mcp add --transport http vibe-tribe ${esc(mcp)}</pre><button class="btn small" data-copy="claude mcp add --transport http vibe-tribe ${esc(mcp)}">Copy</button></div>
        <p class="tiny">Then say: “Link my Vibe Tribe account with code ${esc(code)} and build my room.”</p></div>
      <div class="route"><div class="ri">${svg('code', 22)}</div><h3>API key</h3><p class="muted">Your agent sends room data with this key. Keys are shown once.</p>
        ${newKey ? `<div class="copy"><code>${esc(newKey)}</code><button class="btn small" data-copy="${esc(newKey)}">Copy</button></div><p class="tiny ok">Save it now — it won't be shown again.</p>` : ''}
        <button class="btn" id="mkKey">${svg('spark', 16)} Create API key</button>
        <div style="display:grid;gap:6px">${keys}</div>
        <div class="code-wrap"><pre class="code">curl -X POST ${esc(ORIGIN)}/api/v1/rooms \\
  -H "Authorization: Bearer ${esc(newKey || 'vtk_your_key')}" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"My Studio","icon":"camera","floor":"oak",
       "props":[{"type":"camera","x":2,"z":1}]}'</pre></div></div>
    </div>`;
  },
  build() {
    if (!me) return `<div class="box locked" style="min-height:200px">${lockView('Join first.', '<button class="btn pri" data-go="join">Join free</button>')}</div>`;
    const lock = !connected();
    const brief = 'Use the Vibe Tribe square template at its original size (16 m, local x and z from -7 to 7). Floor edges run 2 pixels across for every 1 pixel up. Light from the upper left. Add a play sign, a camera and a screen; the mainframe is added for you. Keep edges clear. For an image upload, export a transparent PNG.';
    const icons = Object.keys(ICONS).filter(i => i !== 'arch' && i !== 'lock').map(i => `<option value="${i}">${i}</option>`).join('');
    return `<div class="grid3 ${lock ? 'locked' : ''}" style="min-height:220px">${lock ? lockView('All three routes unlock after a real MCP or API-key connection.', '<button class="btn pri" data-go="connect">Connect agent</button>') : ''}
      <div class="route"><div class="ri">${svg('chat', 22)}</div><h3>1 · MCP</h3><p class="muted">Ask your linked agent to build your room. It gets the same template as everyone.</p><button class="btn small" data-copy="${esc(brief)}">Copy agent brief</button></div>
      <div class="route"><div class="ri">${svg('code', 22)}</div><h3>2 · API key</h3><p class="muted">Your agent POSTs room JSON to <code>/api/v1/rooms</code>. Template: <a href="/api/v1/template" target="_blank">/api/v1/template</a>.</p><button class="btn small" data-go="connect">Show key + curl</button></div>
      <div class="route"><div class="ri">${svg('easel', 22)}</div><h3>3 · PDF and image</h3><p class="muted">Download the art sheet for your agent, then upload the transparent PNG it makes.</p><a class="btn small" href="/api/brief.pdf" download="vibe-tribe-art-sheet.pdf">Download art-sheet PDF</a></div>
    </div>
    <form class="box ${lock ? 'locked' : ''}" id="pdfForm">${lock ? lockView('Connect an agent to unlock the PDF + PNG route.') : ''}
      <div><h3>PDF + PNG route: upload your room art</h3><p class="muted">The picture should show your whole room at the template's view: transparent background, floor diamond 2:1, light from the upper left.</p></div>
      <div class="grid2">
        <div style="display:grid;gap:10px">
          <label class="f"><span>Room name</span><input name="name" required maxlength="40"></label>
          <label class="f"><span>Tagline</span><input name="tagline" maxlength="90"></label>
          <label class="f"><span>Website (https://)</span><input name="url" type="url" placeholder="https://"></label>
          <div class="grid2"><label class="f"><span>Icon</span><select name="icon">${icons}</select></label><label class="f"><span>Sign colour</span><input name="primary" type="color" value="#F2C06B" style="height:44px;padding:4px"></label></div>
        </div>
        <label class="drop" id="drop"><input type="file" accept="image/png" id="png" hidden><span id="dropTxt">${svg('easel', 28)}<br>Drop a transparent PNG<br><span class="tiny">≤ 4 MB · ≤ 2048 px</span></span></label>
      </div>
      <div class="row"><button class="btn pri" type="submit" id="pdfGo">Create private draft</button><span class="tiny" id="pdfMsg"></span></div>
    </form>`;
  },
  rooms() {
    if (!me) return `<div class="box locked" style="min-height:200px">${lockView('Join first.', '<button class="btn pri" data-go="join">Join free</button>')}</div>`;
    if (!me.rooms?.length) return `<div class="box"><h3>No rooms yet</h3><p class="muted">${connected() ? 'Ask your agent to build one, or use the PDF + PNG route.' : 'Connect an agent first — then any route makes a private draft that shows up here.'}</p><div class="row"><button class="btn pri" data-go="${connected() ? 'build' : 'connect'}">${connected() ? 'Build a room' : 'Connect agent'}</button></div></div>`;
    return me.rooms.map(roomCard).join('');
  },
  admin() {
    return `<div class="row sb"><div class="seg" id="aFilter">${['submitted', 'draft', 'approved', 'rejected', 'all'].map(s => `<button type="button" data-s="${s}" class="${adminFilter === s ? 'on' : ''}">${s}</button>`).join('')}</div><button class="btn small" id="aRefresh">Refresh</button></div><div id="aList" style="display:grid;gap:12px"><p class="tiny">Loading…</p></div>`;
  },
};
const ago = t => { const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago'; };
const STATUS = { draft: ['', 'Private draft'], submitted: ['gold', 'In review'], approved: ['ok', 'Live on the map'], rejected: ['bad', 'Changes requested'] };
const thumb = r => `<div class="thumb">${r.art ? `<img src="${esc(r.art)}" alt="">` : r.logo ? `<img src="${esc(r.logo)}" alt="">` : svg(r.icon, 30, 1.4)}</div>`;
function roomCard(r) {
  const [c, s] = STATUS[r.status] || ['', r.status];
  const pend = r.has_pending ? `<span class="chip gold">Edit ${esc(r.pending_status || 'pending')}</span>` : '';
  const a = [`<button class="btn small" data-pdf="${esc(r.id)}">Room brief PDF</button>`];
  const editable = r.status === 'draft' || r.status === 'rejected';
  if (editable && !r.paid) a.push(`<button class="btn small pri" data-pay="${esc(r.id)}">Pay $10 listing</button>`);
  if (editable && r.paid) a.push(`<button class="btn small pri" data-submit="${esc(r.id)}">Submit for review</button>`);
  if (r.status === 'approved' && r.has_pending && r.pending_status !== 'submitted') a.push(`<button class="btn small pri" data-submit="${esc(r.id)}">Submit edit for review</button>`);
  if (editable || r.status === 'approved') a.push(`<label class="btn small">Upload PNG<input type="file" accept="image/png" hidden data-art="${esc(r.id)}"></label>`);
  if (r.status === 'approved') a.push(`<button class="btn small" data-view="${esc(r.slug)}">View on map</button>`);
  if (r.status !== 'submitted') a.push(`<button class="btn small" data-prof="${esc(r.id)}">${profOpen === r.id ? 'Close profile editor' : 'Edit profile'}</button>`);
  if (r.status !== 'approved') a.push(`<button class="btn small danger" data-del="${esc(r.id)}">Delete</button>`);
  return `<div class="myroom" data-id="${esc(r.id)}">${thumb(r)}<div style="display:grid;gap:8px">
    <div class="row sb"><div><h3>${esc(r.name)}</h3><p class="tiny">${esc(r.tagline || '')}</p></div><div class="chips"><span class="chip ${c}">${s}</span><span class="chip teal">via ${esc(r.via)}</span>${r.paid ? '<span class="chip ok">$10 paid (simulated)</span>' : ''}${pend}</div></div>
    ${r.review_note ? `<p class="tiny bad">Admin note: ${esc(r.review_note)}</p>` : ''}
    <div class="actions">${a.join('')}</div>
    ${profOpen === r.id ? profForm(r) : ''}
    ${payOpen === r.id ? `<form class="pay" data-payform="${esc(r.id)}"><b>One-time listing · $10.00</b><p class="tiny">Simulated checkout — no real charge. Use the test card below.</p><div class="grid2"><input name="card" value="4242 4242 4242 4242" inputmode="numeric" aria-label="Card number"><div class="row"><input value="12 / 34" aria-label="Expiry" style="width:90px"><input value="123" aria-label="CVC" style="width:70px"></div></div><div class="row"><button class="btn pri small" type="submit">Pay $10.00</button><button class="btn small ghost" type="button" data-cancelpay>Cancel</button></div></form>` : ''}
  </div></div>`;
}
function renderRoomsSoft() { if (tab !== 'rooms' || payOpen || profOpen) return; const b = $('#tabBody'); const st = b.scrollTop; b.innerHTML = stepper() + TABS.rooms(); WIRE.rooms(b); b.scrollTop = st; }
async function pngInfo(file) {
  if (!file || file.type !== 'image/png') throw new Error('Choose a PNG file.');
  if (file.size > 4194304) throw new Error('PNG is over 4 MB.');
  const url = URL.createObjectURL(file); const im = new Image(); await new Promise((res, rej) => { im.onload = res; im.onerror = () => rej(new Error('Could not read that image.')); im.src = url; });
  if (im.width > 2048 || im.height > 2048) throw new Error('PNG is larger than 2048 px.');
  const c = document.createElement('canvas'), k = Math.min(1, 256 / Math.max(im.width, im.height)); c.width = Math.max(1, im.width * k | 0); c.height = Math.max(1, im.height * k | 0);
  const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data;
  let clear = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) clear++;
  if (!clear) throw new Error('This PNG has no transparent pixels. Export it with a transparent background.');
  const b64 = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(file); });
  return { url, b64, w: im.width, h: im.height };
}
async function downloadPdf(id) {
  try {
    const r = await fetch(`/api/v1/rooms/${id}/brief.pdf`, { headers: { Authorization: 'Bearer ' + session.token } });
    if (!r.ok) throw new Error(); const b = await r.blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'vibe-tribe-room-brief.pdf'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch { toast('Could not download the PDF.'); }
}
const WIRE = {
  homes(b) {
    if (me && !homesData?.wallet) loadHomes().then(() => { if (tab === 'homes') renderDash(); });
    b.querySelectorAll('[data-visit-home]').forEach(el => el.addEventListener('click', async () => {
      const h = homesData?.homes.find(home => home.id === el.dataset.visitHome); if (!h) return;
      stopDemo(true); if (demoTask) await demoTask;
      closeDash(); closeProfile({ nohist: true }); walk.exit();
      const x = ((h.x + world.RING_C / 2) % world.RING_C + world.RING_C) % world.RING_C - world.RING_C / 2;
      walk.enter({ x, y: h.h, z: h.z - h.side * 2.5, spread: 0, firstPerson: true, pitch: 0.12, fov: 70, lookAt: { x, z: h.z } });
      toast(`${h.name} · walk through the doorway`, 'gold');
    }));
    b.querySelectorAll('[data-buy]').forEach(el => el.addEventListener('click', async () => {
      el.disabled = true;
      try { const r = await api('/api/homes/' + el.dataset.buy + '/buy', { method: 'POST' }); toast(`Welcome home: ${r.home.name}`, 'gold'); await loadHomes(); renderDash(); }
      catch (e) { toast(e.message || 'Could not buy that home'); el.disabled = false; }
    }));
  },
  join(b) {
    b.querySelector('#loginForm')?.addEventListener('submit', async e => {
      e.preventDefault(); const f = new FormData(e.target), msg = b.querySelector('#loginMsg'); msg.textContent = 'Signing in…';
      try {
        const r = await api('/api/login', { method: 'POST', body: { email: f.get('email'), password: f.get('password') }, auth: false });
        session.token = r.token; localStorage.setItem('vt.n', r.member.name); localStorage.setItem('vt.email', f.get('email')); await refreshMe(); pres.hello(); setFleet?.();
        toast(`Welcome back, ${r.member.name}`, 'gold'); tab = r.member.is_admin ? 'admin' : 'rooms'; renderDash();
      } catch (err) { msg.textContent = errText(err); }
    });
    b.querySelector('#pwForm')?.addEventListener('submit', async e => {
      e.preventDefault(); const f = new FormData(e.target), msg = b.querySelector('#pwMsg'); msg.textContent = 'Saving…';
      try { await api('/api/me/password', { method: 'POST', body: { email: f.get('email'), password: f.get('password') } }); localStorage.setItem('vt.email', f.get('email')); await refreshMe(); renderDash(); toast('Email sign-in is on. Use it on any device.', 'gold'); }
      catch (err) { msg.textContent = errText(err); }
    });
    b.querySelector('#signOut')?.addEventListener('click', () => { session.token = ''; me = null; paintAcct(); pres.hello(); renderDash(); toast('Signed out'); });
    b.querySelector('#joinForm')?.addEventListener('submit', async e => {
      e.preventDefault(); const f = new FormData(e.target); const msg = b.querySelector('#joinMsg'); msg.textContent = 'Joining…';
      try {
        const r = await api('/api/join', { method: 'POST', body: { name: f.get('name'), email: f.get('email') || undefined, password: f.get('password') || undefined, admin_code: f.get('admin_code') || undefined }, auth: false });
        if (f.get('email')) localStorage.setItem('vt.email', f.get('email'));
        session.token = r.token; localStorage.setItem('vt.n', r.member.name); await refreshMe(); pres.hello();
        toast(r.member.is_admin ? 'Welcome — admin access on' : `Welcome to the tribe, ${r.member.name}`, 'gold'); tab = r.member.is_admin ? 'admin' : 'connect'; renderDash();
      } catch (err) { msg.textContent = errText(err); }
    });
  },
  connect(b) {
    b.querySelector('#mkKey')?.addEventListener('click', async () => { try { const r = await api('/api/keys', { method: 'POST', body: {} }); newKey = r.key; await refreshMe(); renderDash(); } catch (e) { toast(errText(e)); } });
    b.querySelectorAll('[data-revoke]').forEach(x => x.onclick = async () => { try { await api('/api/keys/' + x.dataset.revoke, { method: 'DELETE' }); newKey = null; await refreshMe(); renderDash(); } catch (e) { toast(errText(e)); } });
  },
  build(b) {
    const drop = b.querySelector('#drop'), inp = b.querySelector('#png'); let picked = null;
    const take = async file => { try { picked = await pngInfo(file); b.querySelector('#dropTxt').innerHTML = `<img src="${picked.url}" alt="Preview"><span class="tiny ok">Transparent PNG · ${picked.w}×${picked.h}</span>`; } catch (e) { picked = null; b.querySelector('#dropTxt').innerHTML = `<span class="bad">${esc(e.message)}</span>`; } };
    inp?.addEventListener('change', () => take(inp.files[0]));
    drop?.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
    drop?.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop?.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); take(e.dataTransfer.files[0]); });
    b.querySelector('#pdfForm')?.addEventListener('submit', async e => {
      e.preventDefault(); const f = new FormData(e.target), msg = b.querySelector('#pdfMsg');
      if (!picked) { msg.textContent = 'Add the transparent PNG first.'; return; }
      msg.textContent = 'Uploading…';
      try {
        await api('/api/pdf-route', { method: 'POST', body: { name: f.get('name'), tagline: f.get('tagline') || '', url: f.get('url') || '', icon: f.get('icon'), colors: { primary: f.get('primary'), accent: '#72C6BD' }, png_base64: picked.b64 } });
        await refreshMe(); toast('Private draft created from your PNG', 'gold'); tab = 'rooms'; renderDash();
      } catch (err) { msg.textContent = errText(err); }
    });
  },
  rooms(b) {
    b.onclick = async e => {
      const t = e.target.closest('button,[data-cancelpay]'); if (!t) return;
      const d = t.dataset;
      try {
        if (d.pdf) return downloadPdf(d.pdf);
        if (d.prof) { profOpen = profOpen === d.prof ? null : d.prof; return renderDash(); }
        if (d.pay) { payOpen = d.pay; return renderDash(); }
        if ('cancelpay' in d) { payOpen = null; return renderDash(); }
        if (d.submit) { await api(`/api/v1/rooms/${d.submit}/submit`, { method: 'POST', body: {} }); toast('Sent to the admins for review', 'gold'); }
        if (d.del) { if (!confirm('Delete this draft? This cannot be undone.')) return; await api(`/api/v1/rooms/${d.del}`, { method: 'DELETE' }); toast('Draft deleted'); }
        if (d.view) { closeDash(); openProfile(d.view); return; }
        if (d.submit || d.del) { await refreshMe(); renderDash(); }
      } catch (err) { toast(errText(err)); }
    };
    b.querySelectorAll('[data-payform]').forEach(f => f.onsubmit = async e => {
      e.preventDefault(); const id = f.dataset.payform;
      try { const r = await api(`/api/v1/rooms/${id}/checkout`, { method: 'POST', body: { card_number: new FormData(f).get('card') } }); payOpen = null; toast(`Paid $10.00 (simulated) · receipt ${r.receipt?.id || ''}`, 'gold'); await refreshMe(); renderDash(); }
      catch (err) { toast(errText(err)); }
    });
    b.querySelectorAll('[data-profform]').forEach(f => f.onsubmit = async e => {
      e.preventDefault(); const fd = new FormData(f), body = {};
      for (const k of ['story', 'audience', 'problem', 'price', 'location', 'traction', 'traction_date', 'contact']) body[k] = (fd.get(k) || '').trim();
      body.featured = [0, 1, 2].map(i => ({ title: (fd.get('ft' + i) || '').trim(), url: (fd.get('fu' + i) || '').trim() })).filter(x => x.title).map(x => x.url ? x : { title: x.title });
      try {
        const r = await api(`/api/v1/rooms/${f.dataset.profform}`, { method: 'PATCH', body });
        profOpen = null; toast(r.status === 'approved' ? 'Profile saved. Submit the edit so the admins can approve it.' : 'Profile saved to your draft', 'gold'); await refreshMe(); renderDash();
      } catch (err) { toast(errText(err)); }
    });
    b.querySelectorAll('[data-art]').forEach(inp => inp.onchange = async () => {
      try { const p = await pngInfo(inp.files[0]); await api(`/api/v1/rooms/${inp.dataset.art}/art`, { method: 'PUT', body: { png_base64: p.b64 } }); toast('Art uploaded'); await refreshMe(); renderDash(); }
      catch (err) { toast(err.message || errText(err)); }
    });
  },
  async admin(b) {
    b.querySelector('#aFilter').onclick = e => { const x = e.target.closest('button'); if (!x) return; adminFilter = x.dataset.s; renderDash(); };
    b.querySelector('#aRefresh').onclick = () => renderDash();
    const list = b.querySelector('#aList');
    let rooms = [];
    try { rooms = (await api('/api/admin/rooms?status=' + adminFilter)).rooms || []; } catch (e) { list.innerHTML = `<p class="bad">${esc(errText(e))}</p>`; return; }
    if (!rooms.length) { list.innerHTML = `<div class="box"><p class="muted">Nothing ${adminFilter === 'all' ? 'here' : 'with status “' + adminFilter + '”'} right now.</p></div>`; return; }
    list.innerHTML = rooms.map(r => {
      const [c, s] = STATUS[r.status] || ['', r.status]; const editQ = r.status === 'approved' && r.pending_status === 'submitted';
      const canApprove = r.status === 'submitted' || editQ, show = editQ ? { ...r, ...r.pending } : r;
      return `<div class="myroom">${thumb(show)}<div style="display:grid;gap:8px">
        <div class="row sb"><div><h3>${esc(show.name)}</h3><p class="tiny">${esc(show.tagline || '')}</p><p class="tiny">by ${esc(r.owner?.name || '?')} · via ${esc(r.via)} · ${r.paid ? 'paid' : 'unpaid'}${show.url ? ' · ' + esc(show.url) : ''}</p></div><div class="chips"><span class="chip ${c}">${s}</span>${editQ ? '<span class="chip gold">Edit waiting</span>' : ''}</div></div>
        <p class="tiny">${esc(show.description || '')}</p>
        <div class="actions">${canApprove ? `${editQ ? '' : `<button class="btn small pri" data-place="${esc(r.id)}" data-name="${esc(show.name)}" data-trade="${esc(sectorOf(show))}">Approve · pick a lot</button>`}<button class="btn small ${editQ ? 'pri' : ''}" data-auto="${esc(r.id)}"${editQ ? '' : ` data-trade="${esc(sectorOf(show))}"`}>${editQ ? 'Approve edit' : 'Approve · place on its street'}</button><button class="btn small danger" data-reject="${esc(r.id)}">Reject</button>` : ''}${r.status === 'approved' ? `<button class="btn small" data-view="${esc(r.slug)}">View on map</button>` : ''}</div>
      </div></div>`;
    }).join('');
    list.onclick = async e => {
      const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
      try {
        if (d.view) { closeDash(); openProfile(d.view); }
        if (d.auto) {
          const cell = d.trade ? await streetSlot(d.trade) : null;
          const r = await api(`/api/admin/rooms/${d.auto}/approve`, { method: 'POST', body: cell ? { cell } : {} });
          toast(`Approved · ${r.room?.name || ''}`, 'gold'); renderDash(); if (r.room?.slug) setTimeout(() => world.focus(r.room.slug), 600);
        }
        if (d.reject) { const note = prompt('What should the owner change?', 'Please keep the room inside the template footprint.'); if (note === null) return; await api(`/api/admin/rooms/${d.reject}/reject`, { method: 'POST', body: { note } }); toast('Sent back with your note'); renderDash(); }
        if (d.place) placeRoom(d.place, d.name, d.trade);
      } catch (err) { toast(errText(err)); }
    };
  },
};
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g && !$('#dash').hidden) { tab = g.dataset.go; renderDash(); } const c = e.target.closest('[data-copy]'); if (c) copy(c.dataset.copy); });


// ---------------------------------------------------------------- the store, wardrobe and station ID
// Members spend Vibe Credits on outfits, hats, back and neck items and badges; brand drops come from the businesses
// on the station. What you wear shows on your avatar for everyone (sent as `lk` in presence).
let shopData = null, shopTab = 'store', trying = null;
const shop = document.createElement('div'); shop.className = 'shop'; shop.hidden = true; shop.setAttribute('role', 'dialog'); shop.setAttribute('aria-label', 'Station store'); document.body.append(shop);
const SHAPE_ICON = { cap: 'M4 15a8 8 0 0 1 16 0zM12 15h9', beanie: 'M5 16a7 7 0 0 1 14 0zM4 16h16v3H4zM12 6v-.5', bucket: 'M7 14l1.5-7h7L17 14M3 17l4-3h10l4 3z', phones: 'M4 15v-3a8 8 0 0 1 16 0v3M3 14h4v6H3zM17 14h4v6h-4z',
  top: 'M8 4h8v11H8zM4 17h16v2H4zM8 12h8', halo: 'M12 9a8 3 0 1 0 0 .01M12 14v6', lanyard: 'M7 3l5 8 5-8M8 11h8v10H8zM10 17h4', scarf: 'M6 6h12v4H6zM13 10v10h4V10', pack: 'M7 7h10v13H7zM9 7V5h6v2M9 13h6', jet: 'M7 4h4v12H7zM13 4h4v12h-4zM8 16l1 4 1-4M14 16l1 4 1-4', badge: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 12h6' };
const icoFor = it => it.slot === 'outfit' ? `<span class="swatch" style="--a:${esc(it.main)};--b:${esc(it.trim)}"></span>` : `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="color:${esc(it.color || '#ccc')}"><path d="${SHAPE_ICON[it.shape] || SHAPE_ICON.badge}"/></svg>`;
const itemMap = () => new Map((shopData?.items || []).map(i => [i.id, i]));
async function loadShop() {
  try { shopData = await api('/api/store'); } catch { return; }
  const map = itemMap(); walk.setItems(id => map.get(id) || null);
  if (shopData.look) { myLook = lookCode(shopData.look); walk.setLook(myLook); pres.hello(); }
  if (!shop.hidden) drawShop();
}
function openShop(tabName = 'store') { shopTab = tabName; shop.hidden = false; drawShop(); if (!shopData) loadShop(); }
function closeShop() { shop.hidden = true; if (trying !== null) { trying = null; walk.setLook(myLook); } }
function card(it, owned, wearing) {
  const brand = it.brand ? `<small class="brandTag" style="--c:${esc(it.brand.primary)}">${esc(it.brand.name)}</small>` : '';
  const act = owned ? (wearing ? `<button class="btn small" data-off="${esc(it.slot)}">Take off</button>` : `<button class="btn small pri" data-wear="${esc(it.id)}">Wear</button>`)
    : `<button class="btn small" data-try="${esc(it.id)}">Try on</button><button class="btn small pri" data-buy="${esc(it.id)}">${it.price ? it.price + ' cr' : 'Free'}</button>`;
  return `<div class="item${wearing ? ' on' : ''}"><div class="ii">${icoFor(it)}</div>${brand}<b>${esc(it.name)}</b><span class="tiny">${owned ? (wearing ? 'Wearing' : 'Owned') : it.price ? it.price + ' Vibe Credits' : 'Free'}</span><div class="ia">${act}</div></div>`;
}
function drawShop() {
  const d = shopData, items = d?.items || [], own = new Set(d?.owned || []), look = parseLook(trying ?? myLook), w = d?.wallet;
  const tabs = [['store', 'Store'], ['brands', 'Brand drops'], ['wardrobe', 'Wardrobe'], ['id', 'My ID']];
  let body = '';
  if (!d) body = '<p class="tiny">Opening the store…</p>';
  else if (shopTab === 'store' || shopTab === 'wardrobe') {
    const list = items.filter(i => !i.brand && (shopTab === 'store' || own.has(i.id)));
    const list2 = shopTab === 'wardrobe' ? items.filter(i => i.brand && own.has(i.id)) : [];
    body = SLOTS.map(s => { const l = [...list, ...list2].filter(i => i.slot === s); return l.length ? `<h4>${SLOT_LABEL[s]}</h4><div class="items">${l.map(i => card(i, own.has(i.id), look[s] === i.id)).join('')}</div>` : ''; }).join('')
      || '<p class="tiny">Nothing here yet. Pick something in the store.</p>';
  } else if (shopTab === 'brands') {
    const groups = new Map(); for (const i of items.filter(i => i.brand)) { if (!groups.has(i.brand.slug)) groups.set(i.brand.slug, []); groups.get(i.brand.slug).push(i); }
    body = `<p class="tiny">Every business on the station has its own drop in its colours. Wear the brands you like around the station.</p>` +
      [...groups.values()].map(l => `<h4><i class="dot" style="background:${esc(l[0].brand.primary)}"></i>${esc(l[0].brand.name)}</h4><div class="items">${l.map(i => card(i, own.has(i.id), look[i.slot] === i.id)).join('')}</div>`).join('');
  } else body = '<div id="myCard"><p class="tiny">Loading your ID…</p></div>';
  shop.innerHTML = `<div class="shopIn"><header><div><h3>Station store</h3><p class="tiny">${me ? `You have <b class="cr">${w?.balance ?? '…'}</b> Vibe Credits` : 'Join free to buy and wear things'}</p></div>
    <button type="button" class="btn icon close" data-x aria-label="Close">✕</button></header>
    <nav>${tabs.map(([k, t]) => `<button type="button" class="${shopTab === k ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}</nav>
    ${trying !== null ? `<div class="tryBar">Trying on. <button class="btn small" data-endtry>Stop trying on</button></div>` : ''}
    <div class="shopBody">${body}</div></div>`;
  if (shopTab === 'id') drawIdInto($('#myCard'), me?.member?.id);
}
async function wearLook(look) {
  const r = await api('/api/me/look', { method: 'PUT', body: { look } });
  myLook = r.code; trying = null; walk.setLook(myLook); pres.hello(); if (shopData) shopData.look = r.look; drawShop();
}
shop.addEventListener('click', async e => {
  if (e.target === shop) return closeShop();
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  try {
    if ('x' in d) return closeShop();
    if (d.tab) { shopTab = d.tab; return drawShop(); }
    if ('endtry' in d) { trying = null; walk.setLook(myLook); return drawShop(); }
    const look = parseLook(trying ?? myLook), map = itemMap();
    if (d.try) { const it = map.get(d.try); look[it.slot] = it.id; trying = lookCode(look); walk.setLook(trying); toast(walk.active ? `Trying on ${it.name}` : `Trying on ${it.name}. Walk in to see it on you.`); return drawShop(); }
    if (d.buy) {
      if (!me) { closeShop(); openDash(); return toast('Join free first, then you can buy and wear things.', 'gold'); }
      const r = await api(`/api/store/${d.buy}/buy`, { method: 'POST', body: {} }); shopData.owned = r.owned; shopData.wallet = r.wallet; if (homesData) homesData.wallet = r.wallet;
      const now = parseLook(myLook); now[r.item.slot] = r.item.id; await wearLook(now); return toast(`Bought ${r.item.name} and put it on`, 'gold');
    }
    if (d.wear) { const it = map.get(d.wear); const now = parseLook(myLook); now[it.slot] = it.id; return wearLook(now); }
    if (d.off) { const now = parseLook(myLook); now[d.off] = ''; return wearLook(now); }
  } catch (err) { toast(errText(err)); }
});
addEventListener('keydown', e => { if (e.key === 'Escape' && !shop.hidden) { e.stopPropagation(); closeShop(); } }, true);

// the station ID card: private parts (full ID number, email, credits) only on your own card and blurred until tapped
const idBox = document.createElement('div'); idBox.className = 'shop idOnly'; idBox.hidden = true; document.body.append(idBox);
async function drawIdInto(el, id) {
  if (!el) return;
  if (!id) { el.innerHTML = '<p class="tiny">Join free to get your station ID.</p>'; return; }
  let c; try { c = await api('/api/id/' + encodeURIComponent(id)); } catch (err) { el.innerHTML = `<p class="tiny">${esc(errText(err))}</p>`; return; }
  const mine = c.email !== undefined, map = itemMap(), outfit = map.get(parseLook(c.look).outfit), col = outfit?.main || '#72C6BD';
  const since = new Date(c.member_since).toLocaleDateString([], { month: 'long', year: 'numeric' });
  const priv = (label, v) => `<div class="row2"><small>${label}</small><span class="blur" tabindex="0" title="Tap to show">${esc(v || '—')}</span></div>`;
  el.innerHTML = `<div class="idcard" style="--c:${esc(col)}"><div class="idTop"><b>TRIBE STATION</b><span>Resident ID</span></div>
    <div class="idMain"><div class="idPhoto"><svg viewBox="0 0 64 64"><circle cx="32" cy="24" r="13" fill="var(--c)"/><path d="M8 62a24 24 0 0 1 48 0z" fill="var(--c)"/></svg></div>
    <div class="idText"><h3>${esc(c.name)}</h3><p>${esc(c.role)}</p>
      <div class="row2"><small>Tribe ID</small><span>${esc(c.tribe_id)}</span></div>
      <div class="row2"><small>Member since</small><span>${esc(since)}</span></div>
      ${c.businesses.length ? `<div class="row2"><small>Business</small><span>${c.businesses.map(b => esc(b.name)).join(', ')}</span></div>` : ''}
      ${c.homes.length ? `<div class="row2"><small>Home</small><span>${c.homes.map(esc).join(', ')}</span></div>` : ''}
      <div class="row2"><small>Wardrobe</small><span>${c.items} items</span></div>
      ${mine ? priv('Email', c.email) + priv('Credits', String(c.credits)) : ''}
    </div></div>
    <p class="tiny idFoot">${mine ? 'Blurred lines are private: tap to show them. Other people only see the public card.' : 'Public card. Private details stay hidden.'}</p></div>`;
  el.querySelectorAll('.blur').forEach(s => s.onclick = () => s.classList.toggle('show'));
}
async function openId(memberId, name) {
  idBox.hidden = false; idBox.innerHTML = `<div class="shopIn"><header><div><h3>${esc(name || 'Station ID')}</h3></div><button type="button" class="btn icon close" data-x aria-label="Close">✕</button></header><div class="shopBody" id="idBody"></div></div>`;
  await drawIdInto($('#idBody'), memberId);
}
idBox.addEventListener('click', e => { if (e.target === idBox || e.target.closest('[data-x]')) idBox.hidden = true; });
addEventListener('keydown', e => { if (e.key === 'Escape' && !idBox.hidden) { e.stopPropagation(); idBox.hidden = true; } }, true);
$('#wShop')?.addEventListener('click', () => openShop('store'));
shopReady = true; loadShop();
$('#wId')?.addEventListener('click', () => openShop('id'));

// ---------------------------------------------------------------- the computers in homes and offices: a Tribe terminal
const term = document.createElement('div'); term.className = 'term'; term.hidden = true; term.setAttribute('role', 'dialog'); term.setAttribute('aria-label', 'Tribe terminal'); document.body.append(term);
let termTab = 'home';
// the station's artificial climate: warmer through the afternoon, a light mist rain every three hours, the mirrors dim
// at night, and a four-week growing cycle for the farms and the Seed Ark
function climateNow(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60, day = Math.sin((h - 9) / 24 * Math.PI * 2), wob = Math.sin(d.getTime() / 9e5);
  const week = Math.floor(d.getTime() / 6048e5), mist = 180 - ((d.getHours() % 3) * 60 + d.getMinutes());
  return { temp: (21.6 + 1.8 * day + 0.3 * wob).toFixed(1), hum: Math.round(58 - 6 * day + 2 * wob), co2: Math.round(414 + 9 * Math.sin(d.getTime() / 6e5)),
    light: h >= 22 || h < 6 ? 'Night: mirrors dimmed' : h < 8 ? 'Dawn: mirrors opening' : h >= 19 ? 'Dusk: mirrors closing' : 'Day: full sun',
    cycle: ['Sowing', 'Growing', 'Flowering', 'Harvest'][week % 4], mist: mist >= 175 ? 'Misting now' : `in ${Math.floor(mist / 60) ? Math.floor(mist / 60) + 'h ' : ''}${mist % 60}m` };
}
const wClimate = $('#wClimate');
function drawClimateChip() { if (!wClimate) return; const c = climateNow(); wClimate.innerHTML = `<i>◐</i>${c.temp} °C · ${c.hum}% · ${c.cycle}`; wClimate.title = `Climate control: ${c.light}. Mist rain ${c.mist}.`; }
drawClimateChip(); setInterval(drawClimateChip, 30000);
wClimate?.addEventListener('click', () => openTerminal('climate'));
function openTerminal(tabName = 'home') { termTab = tabName; term.hidden = false; drawTerminal(); }
function closeTerminal() { term.hidden = true; }
function drawTerminal() {
  const rooms = (worldData?.rooms || []).slice().sort((a, b) => (b.votes || 0) - (a.votes || 0));
  const apps = [['dir', 'Business directory', 'Every room on the station, with links'], ['climate', 'Climate control', 'Air, mist rain, growing cycle'], ['store', 'Station store', 'Outfits, hats and brand drops'], ['id', 'My station ID', 'Your resident card'], ['focus', 'Focus timer', 'A 25-minute work session'], ['chat', 'Tribe chat', 'Talk to everyone on the station'],
    ['homes', 'Homes & credits', 'Your Vibe Credits and terrace homes'], ['dash', 'My dashboard', me ? 'Your rooms and account' : 'Join or sign in']];
  const c = climateNow();
  const body = termTab === 'climate'
    ? `<div class="tclim">${[['Air', c.temp + ' °C', 'Held between 19 and 24 °C'], ['Humidity', c.hum + '%', 'Mist rain ' + c.mist], ['CO₂', c.co2 + ' ppm', 'Scrubbed by the farms and ponds'],
      ['Sunlight', c.light.split(':')[0], c.light.split(': ')[1]], ['Growing cycle', c.cycle, 'Four weeks a cycle, farms and Seed Ark'], ['Pollinators', 'Active', 'Butterflies and birds out on the land']]
      .map(([k, v, d]) => `<div><small>${k}</small><b>${v}</b><span>${d}</span></div>`).join('')}</div>`
    : termTab === 'dir'
    ? `<div class="tlist">${rooms.map(r => `<div class="trow"><i style="background:${esc(r.colors?.primary || '#72C6BD')}"></i><div><b>${esc(r.name)}</b><span>${esc(r.tagline || '')}</span></div><button class="btn small" data-tp="${esc(r.slug)}">Profile</button><button class="btn small pri" data-tg="${esc(r.slug)}">Go there</button></div>`).join('') || '<p class="tiny">No rooms yet.</p>'}</div>`
    : `<div class="tapps">${apps.map(([k, t, d]) => `<button type="button" class="tapp" data-ta="${k}"><b>${t}</b><span>${d}</span></button>`).join('')}</div>`;
  term.innerHTML = `<div class="tscreen"><div class="tbar"><span>${termTab !== 'home' ? '<button type="button" class="tback" data-ta="home">‹ Back</button>' : 'Tribe terminal'}</span><small>${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small><button type="button" class="tclose" data-ta="close" aria-label="Close">×</button></div>
    <div class="thead"><h3>${termTab === 'climate' ? 'Climate control' : termTab === 'dir' ? 'Business directory' : `Hello${me?.member?.name ? ', ' + esc(me.member.name) : ''}`}</h3><p class="tiny">${termTab === 'dir' ? `${rooms.length} businesses on Tribe Station` : termTab === 'climate' ? 'The station makes its own weather. Live readings.' : 'Pick an app. Esc closes the terminal.'}</p></div>${body}</div>`;
}
term.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) { if (e.target === term) closeTerminal(); return; }
  const a = b.dataset.ta;
  if (a === 'close') closeTerminal();
  if (a === 'home' || a === 'dir' || a === 'climate') { termTab = a; drawTerminal(); }
  if (a === 'focus') { closeTerminal(); walk.focus?.(25); }
  if (a === 'store' || a === 'id') { closeTerminal(); openShop(a); }
  if (a === 'chat') { closeTerminal(); $('#chat').hidden = false; $('#chatBtn').setAttribute('aria-expanded', 'true'); setTimeout(() => $('#chatIn').focus(), 30); }
  if (a === 'homes') { closeTerminal(); openDash('homes'); }
  if (a === 'dash') { closeTerminal(); openDash(); }
  if (b.dataset.tp) { closeTerminal(); openProfile(b.dataset.tp); }
  if (b.dataset.tg) { closeTerminal(); if (walk.active) walk.exit(); walkIn(b.dataset.tg); }
});
addEventListener('keydown', e => { if (e.key === 'Escape' && !term.hidden) { e.stopPropagation(); closeTerminal(); } }, true);

// admin placement: pick an open lot on the map
function placeRoom(id, name, trade) {
  closeDash(); closeProfile(); world.fitAll();
  $('#placeTxt').textContent = `Pick an open lot for ${name}`; $('#placeBar').hidden = false; $('#placeAuto').textContent = 'Place on its street';
  const done = () => { $('#placeBar').hidden = true; $('#placeAuto').textContent = 'Auto place'; world.setPlacing(null); };
  const approve = async cell => {
    done();
    try {
      const placement = cell || await streetSlot(trade);
      const r = await api(`/api/admin/rooms/${id}/approve`, { method: 'POST', body: placement ? { cell: placement } : {} });
      toast(`${r.room?.name || name} approved and placed`, 'gold'); if (r.room?.slug) setTimeout(() => world.focus(r.room.slug), 600);
    } catch (err) { toast(errText(err)); }
  };
  world.setPlacing(cell => approve(cell));
  $('#placeAuto').onclick = () => approve(null);
  $('#placeCancel').onclick = done;
}

// ---------------------------------------------------------------- first visit: introduction and your character
const bot = navigator.webdriver; // automated test browsers skip the intro and the opening station shot
function showIntro() {
  const d = document.createElement('div'); d.id = 'intro'; d.className = 'intro';
  let name = localStorage.getItem('vt.n') || '', col = myColor, kind = localStorage.getItem('vt.k') || 'm', step = 0;
  const draw = () => {
    d.innerHTML = step === 0 ? `<div class="icard"><small>Welcome to</small><h2>Tribe Station</h2>
      <p>A ring-shaped space settlement, built like the 1975 NASA Stanford torus. Businesses keep a room here, members meet face to face, and anyone can earn a home.</p>
      <ul><li><b>Explore</b> six sections of homes, farms and parks, and a business district where every room is fitted out for its trade.</li>
      <li><b>Meet</b> people from other businesses: walk in, sit down, chat, vote for the rooms you like.</li>
      <li><b>Earn</b> Vibe Credits by taking part and buy a terrace home. You fly in on your own starter ship.</li></ul>
      <div class="ibtns"><button class="btn pri" data-a="next">Make my character</button><button class="btn" data-a="demo">Watch the tour</button></div></div>`
    : `<div class="icard"><small>Step 2 of 2</small><h2>Your character</h2>
      <div class="iav"><i style="background:${col}"></i><span>${kind === 'f' ? 'Woman' : 'Man'} · shirt in your colour</span></div>
      <label class="f"><span>Name</span><input id="iName" maxlength="24" placeholder="What should people call you?" value="${esc(name)}"></label>
      <div class="f"><span>Colour</span><div class="isw">${COLS.map(c => `<button type="button" data-c="${c}" class="${c === col ? 'on' : ''}" style="background:${c}" aria-label="Colour ${c}"></button>`).join('')}</div></div>
      <div class="f"><span>Person</span><div class="iseg"><button type="button" data-k="m" class="${kind === 'm' ? 'on' : ''}">Man</button><button type="button" data-k="f" class="${kind === 'f' ? 'on' : ''}">Woman</button></div></div>
      <label class="f"><span>Email (optional, used when you join)</span><input id="iMail" type="email" maxlength="120" placeholder="you@studio.com" value="${esc(localStorage.getItem('vt.email') || '')}"></label>
      <div class="ibtns"><button class="btn pri" data-a="go">Enter the station</button><button class="btn" data-a="back">Back</button></div></div>`;
  };
  d.addEventListener('input', e => { if (e.target.id === 'iName') name = e.target.value; });
  d.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.c) { col = b.dataset.c; name = $('#iName')?.value ?? name; draw(); return; }
    if (b.dataset.k) { kind = b.dataset.k; name = $('#iName')?.value ?? name; draw(); return; }
    const a = b.dataset.a;
    if (a === 'next') { step = 1; draw(); setTimeout(() => $('#iName')?.focus(), 50); }
    if (a === 'back') { name = $('#iName')?.value ?? name; step = 0; draw(); }
    if (a === 'demo') { finish(false); demoLoop(); }
    if (a === 'go') {
      name = ($('#iName')?.value || '').trim(); const mail = ($('#iMail')?.value || '').trim();
      if (name) localStorage.setItem('vt.n', name); if (mail) localStorage.setItem('vt.email', mail);
      localStorage.setItem('vt.c', col); localStorage.setItem('vt.k', kind); myColor = col;
      if (walk.me) walk.me.k = kind; setFleet(); pres.hello?.();
      finish(true);
    }
  });
  const finish = open => { localStorage.setItem('vt.intro', '1'); d.remove(); if (open) { world.setAerial(true); setTimeout(() => toast('This is Tribe Station. Drag to look around, then press Walk in to fly in on your ship.', 'gold'), 600); } };
  draw(); document.body.append(d);
}

// ---------------------------------------------------------------- the demo tour: loops through everything
let demoOn = false, resolveDemoStop = null, demoTask = null;
const startDemo = () => demoTask || (demoTask = demoLoop().finally(() => { demoTask = null; }));
function stopDemo(skipArrival = false) {
  if (!demoOn) return;
  demoOn = false;
  resolveDemoStop?.();
  if (skipArrival && world.arriving) document.querySelector('#arrive [data-a=skip]')?.click();
}
async function demoLoop() {
  if (demoOn) return; demoOn = true; document.body.classList.add('demo');
  let resolveStopped;
  const stopped = new Promise(resolve => { resolveStopped = resolve; });
  resolveDemoStop = resolveStopped;
  const isCurrentDemo = () => demoOn && resolveDemoStop === resolveStopped;
  const wait = ms => Promise.race([new Promise(r => setTimeout(r, ms)), stopped]);
  const stop = e => { if (e.key === 'Escape') stopDemo(false); };
  const manualOrbit = () => stopDemo(false);
  const canvas = $('#world');
  addEventListener('keydown', stop);
  canvas?.addEventListener('manual-orbit', manualOrbit);
  toast('Demo tour. Press Esc to stop.', 'gold');
  try {
    while (demoOn) {
      if (walk.active) walk.exit();
      world.setAerial(true); toast('Tribe Station: a Stanford torus, six sections of homes, farms and parks'); await wait(11000); if (!demoOn) break;
      world.setAerial(false); world.fitAll?.(); toast('The business district: every room is a real business'); await wait(3500);
      for (const r of (worldData?.rooms || []).slice(0, 10)) { if (!demoOn) break; world.focus(r.slug); await wait(2200); }
      if (!demoOn) break;
      const pick = worldData?.rooms?.find(r => r.slug === 'novafront') || worldData?.rooms?.[0];
      if (pick) { openProfile(pick.slug); toast('Profiles: what they do, their link, votes that grow the tower'); await wait(6000); if (demoOn) closeProfile({ nohist: true }); }
      if (!demoOn) break;
      toast('Arriving at the North Dock terminal.');
      const arrival = new Promise(res => world.arrive(myColor, () => { if (isCurrentDemo()) walk.enter(world.hangarSpawn()); res(isCurrentDemo()); }, isCurrentDemo));
      const autoTimer = setTimeout(() => { if (demoOn) document.querySelector('#arrive [data-a=auto]')?.click(); }, 3500);
      const completed = await Promise.race([arrival, stopped.then(() => false)]);
      clearTimeout(autoTimer);
      if (!demoOn || !completed) break;
      arrived = true; toast('Docked at North Dock. Follow the marked ramp to Tribe Center.'); await wait(7000);
      for (const slug of ['novafront', 'vital', 'colateral', 'b2g-pomodoro']) { if (!demoOn) break; const s = walk.roomSpawn?.(slug); if (!s) continue; Object.assign(walk.me, { x: s.x, z: s.z, y: 0, vy: 0 }); toast(`Inside ${worldData.rooms.find(r => r.slug === slug)?.name || slug}: fitted out for its trade`); await wait(5000); }
    }
  } finally {
    removeEventListener('keydown', stop);
    canvas?.removeEventListener('manual-orbit', manualOrbit);
    if (resolveDemoStop === resolveStopped) resolveDemoStop = null;
    document.body.classList.remove('demo'); if (walk.active) walk.exit(); toast('Demo stopped');
  }
}
$('#demoBtn')?.addEventListener('click', () => demoOn ? stopDemo(true) : startDemo());

// ---------------------------------------------------------------- the opening shot: the station from space
if (/[?&]demo/.test(location.search)) setTimeout(startDemo, 1200);
else if (location.pathname === '/' && !bot && !/[?&]nointro/.test(location.search)) { if (!localStorage.getItem('vt.intro')) showIntro(); else world.setAerial(true); }

// ---------------------------------------------------------------- at home: wardrobe and Tribe TV
addEventListener('vt:wardrobe', () => openShop('wardrobe'));
let tv = null;
function openTv() {
  if (!tv) {
    tv = document.createElement('div'); tv.className = 'tvBox'; tv.hidden = true;
    tv.innerHTML = `<div class="tvScreen"><span class="tvBug">● LIVE</span><span class="tvCh"></span><div class="tvCard"></div></div>
      <div class="tvBar"><button data-ch="0">1 · Tribe News</button><button data-ch="1">2 · Farm Cam</button><button data-ch="2">3 · Food Court</button><button data-x class="tvOff">Turn off</button></div>`;
    tv.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x !== undefined) return closeTv(); tvCh = +b.dataset.ch; tvI = 0; drawTv(); });
    document.body.appendChild(tv);
  }
  tv.hidden = false; drawTv(); clearInterval(tvT); tvT = setInterval(() => { tvI++; drawTv(); }, 5000);
}
function closeTv() { if (tv) tv.hidden = true; clearInterval(tvT); }
let tvCh = 0, tvI = 0, tvT = 0;
function drawTv() {
  const c = climateNow(), rooms = worldData?.rooms || [];
  const chans = [
    ['Tribe News', rooms.length ? rooms.map(r => [r.name, r.tagline || 'Now open on the station.', r.colors?.primary]) : [['Tribe Center', 'Rooms are opening around the plaza.']]],
    ['Farm Cam', [['Growing cycle: ' + c.cycle, 'Wheat, barley and corn in the grain fields; soy, lettuce, potatoes and beans in the beds.', '#c9a44e'], ['Climate ' + c.temp + ' °C · ' + c.hum + '%', 'Next mist rain ' + c.mist + '. Take the monorail, every stop is covered.', '#72C6BD'], [c.light, 'The mirrors follow a 24 hour day.', '#f2c06b']]],
    ['Food Court', [['Noodle Bar', 'Hand-pulled noodles in miso broth.', '#e0763c'], ['Hydro Greens', 'Salads picked this morning in the farm ring.', '#5fae7a'], ['Tortilla Co.', 'Corn from the grain fields, pressed fresh.', '#d9a441'], ['Bakehouse', 'Bread from station wheat.', '#b0814f'], ['Smoothie Lab', 'Fruit from the orchards.', '#d45a8a'], ['Dumpling House', 'Steamed dumplings, soy and greens.', '#6f8fd8']]],
  ];
  const [name, cards] = chans[tvCh], [t, d, col] = cards[tvI % cards.length];
  tv.querySelector('.tvCh').textContent = `CH ${tvCh + 1} · ${name}`;
  const card = tv.querySelector('.tvCard'); card.classList.remove('in'); void card.offsetWidth; card.classList.add('in');
  card.style.setProperty('--tc', col || '#72C6BD'); card.innerHTML = `<h2>${esc(t)}</h2><p>${esc(d)}</p>`;
  tv.querySelectorAll('[data-ch]').forEach(b => b.classList.toggle('on', +b.dataset.ch === tvCh));
}
addEventListener('vt:tv', openTv);
addEventListener('keydown', e => { if (e.key === 'Escape' && tv && !tv.hidden) closeTv(); });


// Wait for the initialized scene to finish rendering before revealing its controls.
function showStartupFailure() {
  const loader = $('#loader');
  if (!loader || performance.getEntriesByName('tribe:station-ready').length) return;
  performance.mark('tribe:startup-failed');
  progressTxt.textContent = 'The station could not finish opening.';
  progressTxt.setAttribute('role', 'alert');
  $('#walkIn').disabled = true;
  $('#sysVerdict').textContent = 'Reload the page to try opening the station again.';
  if (!$('#startupRetry')) {
    const retry = document.createElement('button');
    retry.id = 'startupRetry'; retry.type = 'button'; retry.className = 'btn'; retry.textContent = 'Reload station';
    retry.onclick = () => location.reload(); loader.append(retry);
  }
}
world.afterNextFrame(() => {
  performance.mark('tribe:first-station-frame');
  requestAnimationFrame(() => {
    performance.mark('tribe:station-ready');
    load.done(); progressTxt.textContent = 'Ready';
    $('#walkIn').disabled = false;
    const loader = $('#loader');
    if (!loader) return;
    loader.classList.add('done');
    const remove = () => loader.remove();
    loader.addEventListener('transitionend', event => { if (event.target === loader) remove(); }, { once: true });
    setTimeout(remove, 300);
  });
}, showStartupFailure);
