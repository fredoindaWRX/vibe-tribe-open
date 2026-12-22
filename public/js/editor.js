// Developer editor (admins only): click any prop, bench, lamp, plant or sign in Tribe Center, on the lookout or in a
// business room and drag it across the ground. Shift+click takes the whole building. Q/E turn it, R/F raise and lower
// it, H hides it, Ctrl+Z undoes, Save stores the layout on the server so every visitor sees the change.
// Objects are keyed by their container, name and original spot, so a key survives reloads and rebuilds.
import * as THREE from 'three/webgpu';

const STEP_R = Math.PI / 12, STEP_Y = 0.1;

export function createEditor({ world, walk, api, toast, canvas }) {
  let on = false, sel = null, drag = null, overrides = {}, dirty = false, panel = null, marker = null;
  const undo = [], ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();

  const r2 = v => Math.round(v * 10) / 10;
  function origOf(o) { if (!o.userData.edOrig) o.userData.edOrig = { x: o.position.x, y: o.position.y, z: o.position.z, ry: o.rotation.y, visible: o.visible }; return o.userData.edOrig; }
  function keyOf(ck, o, self) { const g = origOf(o); return self ? ck + '|self' : `${ck}|${o.name || o.type}@${r2(g.x)},${r2(g.z)}`; }

  // apply stored overrides to everything currently built (runs on load, after rebuilds, and every few seconds)
  function apply() {
    if (!Object.keys(overrides).length) return;
    let moved = false;
    for (const t of world.editCtx().targets) {
      const self = overrides[keyOf(t.key, t.group, true)];
      if (t.building && self) { origOf(t.group); if (set(t.group, self)) moved = true; }
      for (const c of t.group.children) { if (c === marker) continue; const k = keyOf(t.key, c); if (overrides[k]) set(c, overrides[k]); }
    }
    if (moved) world.editCtx().relayout();
  }
  function set(o, v) {
    const before = o.position.x + ',' + o.position.z;
    if (v.x != null) o.position.x = v.x; if (v.y != null) o.position.y = v.y; if (v.z != null) o.position.z = v.z; if (v.ry != null) o.rotation.y = v.ry;
    o.visible = !v.hidden;
    return before !== o.position.x + ',' + o.position.z;
  }
  async function load() { try { overrides = (await api('/api/layout', { auth: false })).overrides || {}; apply(); } catch {} }
  setInterval(apply, 3000);

  // picking: climb from the mesh hit to the container child that holds it
  function pickAt(px, py, wantBuilding) {
    const ctx = world.editCtx(); ndc.set(px / innerWidth * 2 - 1, -(py / innerHeight) * 2 + 1); ray.setFromCamera(ndc, ctx.pickCam);
    const hits = ray.intersectObjects(ctx.targets.map(t => t.group), true);
    for (const h of hits) {
      if (!h.object.visible) continue;
      let o = h.object;
      for (const t of ctx.targets.slice().reverse()) {
        let a = o; while (a && a.parent !== t.group) a = a.parent;
        if (!a) continue;
        if (wantBuilding && t.building) return { t, o: t.group, self: true };
        if (wantBuilding) continue;
        const size = new THREE.Box3().setFromObject(a).getSize(new THREE.Vector3());
        if (Math.max(size.x, size.z) > 14) break; // floors, slabs and the building shell are not props
        return { t, o: a, self: false };
      }
    }
    return null;
  }
  // a point on the horizontal plane at height y, in the container's flat space
  function groundAt(px, py, y) {
    const ctx = world.editCtx(); ndc.set(px / innerWidth * 2 - 1, -(py / innerHeight) * 2 + 1); ray.setFromCamera(ndc, ctx.flatCam);
    plane.constant = -y; return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null;
  }
  const flatOffset = o => { const v = new THREE.Vector3(); for (let a = o.parent; a && a.parent; a = a.parent) v.add(a.position); return v; };

  function select(s) {
    sel = s; if (marker) { marker.removeFromParent(); marker = null; }
    if (!s) return info();
    marker = new THREE.Mesh(new THREE.TorusGeometry(s.self ? 7 : 0.7, s.self ? 0.12 : 0.05, 6, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf2c06b, toneMapped: false }));
    marker.position.y = 0.08; marker.userData.noOcc = true; s.o.add(marker); info();
  }
  function record() { if (!sel) return; const k = keyOf(sel.t.key, sel.o, sel.self); undo.push([k, overrides[k] ? { ...overrides[k] } : null, sel]); }
  function commit() {
    if (!sel) return; const o = sel.o, k = keyOf(sel.t.key, o, sel.self);
    overrides[k] = { x: +o.position.x.toFixed(3), y: +o.position.y.toFixed(3), z: +o.position.z.toFixed(3), ry: +o.rotation.y.toFixed(4), ...(o.visible ? {} : { hidden: true }) };
    dirty = true; info(); if (sel.self) world.editCtx().relayout();
  }

  function down(e) {
    if (!on || e.button !== 0) return;
    const s = pickAt(e.clientX, e.clientY, e.shiftKey);
    e.stopImmediatePropagation(); e.preventDefault();
    if (!s) return select(null);
    select(s); record();
    const base = flatOffset(s.o), start = groundAt(e.clientX, e.clientY, base.y + s.o.position.y);
    if (start) drag = { base, start, from: s.o.position.clone() };
    canvas.setPointerCapture?.(e.pointerId);
  }
  function move(e) {
    if (!on || !drag || !sel) return;
    const p = groundAt(e.clientX, e.clientY, drag.base.y + drag.from.y); if (!p) return;
    sel.o.position.x = drag.from.x + (p.x - drag.start.x); sel.o.position.z = drag.from.z + (p.z - drag.start.z);
    if (!e.altKey) { sel.o.position.x = Math.round(sel.o.position.x * 20) / 20; sel.o.position.z = Math.round(sel.o.position.z * 20) / 20; }
    e.stopImmediatePropagation();
  }
  function up(e) { if (!on || !drag) return; drag = null; commit(); e.stopImmediatePropagation(); }
  function key(e) {
    if (e.ctrlKey && e.shiftKey && e.code === 'KeyE') { e.preventDefault(); return toggle(); }
    if (!on || /input|textarea/i.test(document.activeElement?.tagName || '')) return;
    const o = sel?.o, k = e.code;
    if (e.ctrlKey && k === 'KeyZ') { e.preventDefault(); return undoLast(); }
    if (k === 'Escape') return select(null);
    if (!o) return;
    const acts = { KeyQ: () => { o.rotation.y += STEP_R; }, KeyE: () => { o.rotation.y -= STEP_R; }, KeyR: () => { o.position.y += STEP_Y; }, KeyF: () => { o.position.y -= STEP_Y; }, KeyH: () => { o.visible = !o.visible; } };
    if (!acts[k]) return; e.preventDefault(); e.stopImmediatePropagation(); record(); acts[k](); commit();
  }
  function undoLast() {
    const u = undo.pop(); if (!u) return toast('Nothing to undo.');
    const [k, prev, s] = u; if (prev) overrides[k] = prev; else delete overrides[k];
    const g = s.o.userData.edOrig; set(s.o, prev || { x: g.x, y: g.y, z: g.z, ry: g.ry }); if (!prev) s.o.visible = g.visible;
    dirty = true; info(); if (s.self) world.editCtx().relayout();
  }
  function resetSel() {
    if (!sel) return; record(); const k = keyOf(sel.t.key, sel.o, sel.self), g = sel.o.userData.edOrig;
    delete overrides[k]; set(sel.o, { x: g.x, y: g.y, z: g.z, ry: g.ry }); sel.o.visible = g.visible; dirty = true; info(); if (sel.self) world.editCtx().relayout();
  }
  async function save() {
    try { const r = await api('/api/admin/layout', { method: 'PUT', body: { overrides } }); dirty = false; info(); toast(`Layout saved: ${r.count} moved object${r.count === 1 ? '' : 's'}.`, 'gold'); }
    catch (err) { toast('Could not save the layout: ' + (err.message || err)); }
  }

  function info() {
    if (!panel) return;
    const n = Object.keys(overrides).length, what = sel ? (sel.self ? 'Building ' + sel.t.key.slice(5) : (sel.o.name || sel.o.type) + ' in ' + sel.t.key) : 'Nothing selected';
    panel.querySelector('.edSel').textContent = what;
    panel.querySelector('.edCount').textContent = `${n} change${n === 1 ? '' : 's'}${dirty ? ' · not saved' : ''}`;
  }
  function makePanel() {
    panel = document.createElement('div'); panel.className = 'edPanel';
    panel.innerHTML = `<b>Editor</b><span class="edSel"></span><span class="edCount"></span>
      <small>Drag to move · Shift+click a building · Q/E turn · R/F up/down · H hide · Alt no snap · Ctrl+Z undo · Esc deselect</small>
      <div class="edBtns"><button data-a="save" class="gold">Save</button><button data-a="undo">Undo</button><button data-a="reset">Reset selected</button><button data-a="exit">Done</button></div>`;
    panel.addEventListener('click', e => { const a = e.target.dataset?.a; if (a === 'save') save(); else if (a === 'undo') undoLast(); else if (a === 'reset') resetSel(); else if (a === 'exit') toggle(false); });
    document.body.appendChild(panel); info();
  }
  function toggle(v = !on) {
    if (v && !isAdmin()) return toast('The editor is for admins. Sign in with the admin account first.');
    on = v; if (on) { if (!panel) makePanel(); panel.hidden = false; toast('Editor on: click something and drag it.', 'gold'); }
    else { if (panel) panel.hidden = true; select(null); drag = null; if (dirty) toast('Editor closed with unsaved changes. Open it again and press Save to keep them.'); }
    document.body.classList.toggle('editing', on);
  }
  let isAdmin = () => false;

  canvas.addEventListener('pointerdown', down, true);
  canvas.addEventListener('pointermove', move, true);
  canvas.addEventListener('pointerup', up, true);
  addEventListener('keydown', key, true);
  load();
  return { toggle, load, apply, setAdminCheck(fn) { isAdmin = fn; }, get on() { return on; } };
}
