// Room service shared by the REST API, MCP tools, the PDF/PNG web route, admin and seed.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { db, tx } from './db.mjs';
import { config, randomCode } from './env.mjs';
import { template } from './template.mjs';
import { ApiError } from './errors.mjs';
import { getMember } from './members.mjs';
import { openSlots, isOpenSlot, CELL, CENTER } from './grid.mjs';
import { validateTransparentPng, decodePngInput } from './png.mjs';

export const worldEvents = new EventEmitter();
worldEvents.setMaxListeners(0);

const now = () => Date.now();
const HEX = /^#[0-9A-Fa-f]{6}$/;
const DEFAULT_COLORS = { primary: template.palette.signs, accent: template.palette.screens };
// the public profile the brief asks for: story, audience, problem, price, location, a dated user or sales count,
// featured work and contact. All optional; a profile shows only what the owner fills in.
const PROFILE = ['story', 'audience', 'problem', 'price', 'location', 'traction', 'traction_date', 'featured', 'contact'];
const EDITABLE = ['name', 'tagline', 'description', 'url', 'icon', 'colors', 'floor', 'walls', 'props', 'sign', 'screen', 'logo', 'art', ...PROFILE];
const profileOf = (f) => Object.fromEntries(PROFILE.filter((k) => k in f).map((k) => [k, f[k]]));
const TEXT_MAX = template.limits.text_max;

// ---------- validation ----------
const bad = (msg) => new ApiError(400, 'invalid_field', msg);

function str(v, field, max, { required = false } = {}) {
  if (v === undefined || v === null) {
    if (required) throw bad(`${field} is required.`);
    return undefined;
  }
  if (typeof v !== 'string') throw bad(`${field} must be a string.`);
  const s = v.trim();
  if (required && !s) throw bad(`${field} is required.`);
  if (s.length > max) throw bad(`${field} must be at most ${max} characters.`);
  return s;
}

function oneOf(v, field, list) {
  if (v === undefined || v === null) return undefined;
  if (!list.includes(v)) throw bad(`${field} must be one of: ${list.join(', ')}.`);
  return v;
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
function num(v, field, dflt) {
  if (v === undefined || v === null) return dflt;
  const n = Number(v);
  if (!Number.isFinite(n)) throw bad(`${field} must be a number.`);
  return n;
}

function validateProps(list) {
  if (!Array.isArray(list)) throw bad('props must be an array.');
  if (list.length > template.limits.props_max) throw bad(`props: at most ${template.limits.props_max}.`);
  const [lo, hi] = template.footprint.local_range;
  return list.map((p, i) => {
    if (!p || typeof p !== 'object') throw bad(`props[${i}] must be an object.`);
    const out = {
      type: oneOf(p.type, `props[${i}].type`, template.props),
      x: Math.round(clamp(num(p.x, `props[${i}].x`, 0), lo, hi) * 100) / 100,
      z: Math.round(clamp(num(p.z, `props[${i}].z`, 0), lo, hi) * 100) / 100,
      rot: Math.round(num(p.rot, `props[${i}].rot`, 0) * 100) / 100,
      scale: Math.round(clamp(num(p.scale, `props[${i}].scale`, 1), 0.5, 2) * 100) / 100,
    };
    if (!out.type) throw bad(`props[${i}].type is required.`);
    const text = str(p.text, `props[${i}].text`, TEXT_MAX);
    if (text) out.text = text;
    return out;
  });
}

// Normalises user-supplied room fields. partial=true for PATCH (only keys present are returned).
export function validateRoomFields(input, { partial = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw bad('Body must be a JSON object.');
  const out = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(input, k) && input[k] !== undefined;
  if (!partial || has('name')) out.name = str(input.name, 'name', 40, { required: true });
  if (has('tagline')) out.tagline = str(input.tagline, 'tagline', 90) ?? '';
  if (has('description')) out.description = str(input.description, 'description', 600) ?? '';
  if (has('url')) {
    const u = str(input.url, 'url', 300) ?? '';
    if (u && !/^https:\/\/[^\s/$.?#][^\s]*$/i.test(u)) throw bad('url must start with https:// (or be empty).');
    out.url = u;
  }
  if (has('icon')) out.icon = oneOf(input.icon, 'icon', template.icons);
  if (has('floor')) out.floor = oneOf(input.floor, 'floor', template.floors);
  if (has('walls')) out.walls = oneOf(input.walls, 'walls', template.walls);
  if (has('colors')) {
    const c = input.colors;
    if (!c || typeof c !== 'object') throw bad('colors must be {primary, accent}.');
    const merged = {};
    for (const k of ['primary', 'accent']) {
      if (c[k] === undefined) continue;
      if (typeof c[k] !== 'string' || !HEX.test(c[k])) throw bad(`colors.${k} must be #RRGGBB.`);
      merged[k] = c[k].toUpperCase();
    }
    out.colors = merged;
  }
  if (has('props')) out.props = validateProps(input.props);
  if (has('sign')) out.sign = str(input.sign, 'sign', TEXT_MAX) ?? '';
  for (const [k, max] of [['story', 1200], ['audience', 200], ['problem', 300], ['price', 80], ['location', 80], ['traction', 80]]) {
    if (has(k)) out[k] = str(input[k], k, max) ?? '';
  }
  if (has('traction_date')) {
    const d = str(input.traction_date, 'traction_date', 10) ?? '';
    if (d && (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)))) throw bad('traction_date must be a date as YYYY-MM-DD.');
    out.traction_date = d;
  }
  if (has('contact')) {
    const c = str(input.contact, 'contact', 200) ?? '';
    if (c && !/^(https:\/\/\S+|[^\s@]+@[^\s@]+\.[^\s@]+)$/i.test(c)) throw bad('contact must be an email address or an https:// link.');
    out.contact = c;
  }
  if (has('featured')) {
    if (!Array.isArray(input.featured)) throw bad('featured must be an array of {title, url}.');
    if (input.featured.length > 4) throw bad('featured: at most 4 items.');
    out.featured = input.featured.map((item, i) => {
      if (!item || typeof item !== 'object') throw bad(`featured[${i}] must be {title, url}.`);
      const title = str(item.title, `featured[${i}].title`, 60, { required: true });
      const link = str(item.url, `featured[${i}].url`, 300) ?? '';
      if (link && !/^https:\/\/\S+$/i.test(link)) throw bad(`featured[${i}].url must start with https://.`);
      return link ? { title, url: link } : { title };
    });
  }
  if (has('screen')) out.screen = str(input.screen, 'screen', TEXT_MAX) ?? '';
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}

// ---------- storage ----------
function slugify(name) {
  const base = name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'room';
  let slug = base;
  for (let i = 2; db.prepare('SELECT 1 FROM rooms WHERE slug = ?').get(slug); i++) slug = `${base}-${i}`;
  return slug;
}

function rowToRecord(row) {
  if (!row) return null;
  return {
    room: JSON.parse(row.data),
    owner_id: row.owner_id,
    pending: row.pending ? JSON.parse(row.pending) : null,
    pending_status: row.pending_status || null,
    pending_note: row.pending_note || '',
  };
}

export function getRecord(id) {
  return rowToRecord(db.prepare('SELECT * FROM rooms WHERE id = ?').get(id));
}
export function getRecordBySlug(slug) {
  return rowToRecord(db.prepare('SELECT * FROM rooms WHERE slug = ?').get(slug));
}

function save(rec) {
  const r = rec.room;
  r.updated_at = r.updated_at || now();
  const room = { ...r };
  delete room.owner; // owner is joined at read time
  db.prepare(`INSERT INTO rooms (id, slug, owner_id, status, via, cell_x, cell_z, data, pending, pending_status, pending_note, receipt, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
              ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, status=excluded.status, cell_x=excluded.cell_x, cell_z=excluded.cell_z,
                data=excluded.data, pending=excluded.pending, pending_status=excluded.pending_status,
                pending_note=excluded.pending_note, updated_at=excluded.updated_at`)
    .run(r.id, r.slug, rec.owner_id, r.status, r.via, r.cell ? r.cell.x : null, r.cell ? r.cell.z : null,
      JSON.stringify(room), rec.pending ? JSON.stringify(rec.pending) : null, rec.pending_status || null,
      rec.pending_note || null, r.created_at, r.updated_at);
}

function ownerOf(rec) {
  const m = getMember(rec.owner_id);
  return { id: rec.owner_id, name: m ? m.name : 'Unknown' };
}

// ---------- votes ----------
// Tiles in a room's tower: 1 base tile + 1 for every 10 net votes (never below 1).
export const tilesFor = (net) => 1 + Math.max(0, Math.floor(net / 10));

export function voteSummary(roomId) {
  const row = db.prepare('SELECT COALESCE(SUM(value = 1), 0) AS up, COALESCE(SUM(value = -1), 0) AS down FROM votes WHERE room_id = ?').get(roomId);
  const up = Number(row.up), down = Number(row.down), net = up - down;
  return { up, down, net, tiles: tilesFor(net) };
}
function myVote(roomId, memberId) {
  const row = db.prepare('SELECT value FROM votes WHERE room_id = ? AND member_id = ?').get(roomId, memberId);
  return row ? Number(row.value) : 0;
}

// Visitors: last approved version, owner name only, no pending data. Pass memberId to add my_vote.
export function publicView(rec, memberId) {
  const { owner, ...room } = rec.room;
  const out = { ...room, owner: { name: ownerOf(rec).name }, votes: voteSummary(room.id) };
  if (memberId) out.my_vote = myVote(room.id, memberId);
  return out;
}

// Signed-in member sets (1 / -1) or clears (0) their vote on an approved room.
export function setVote(member, slug, value) {
  if (value !== 1 && value !== -1 && value !== 0) throw bad('value must be 1, -1 or 0.');
  const rec = getRecordBySlug(slug);
  if (!rec || rec.room.status !== 'approved') throw new ApiError(404, 'not_found', 'No such room.');
  const id = rec.room.id;
  if (value === 0) db.prepare('DELETE FROM votes WHERE room_id = ? AND member_id = ?').run(id, member.id);
  else db.prepare(`INSERT INTO votes (room_id, member_id, value, created_at) VALUES (?, ?, ?, ?)
                   ON CONFLICT(room_id, member_id) DO UPDATE SET value = excluded.value, created_at = excluded.created_at`).run(id, member.id, value, now());
  worldEvents.emit('world', { type: 'votes', room: publicView(rec) });
  return publicView(rec, member.id);
}

// Owner/admin: full record including the pending copy.
export function ownerView(rec) {
  const pending = rec.pending ? { ...rec.pending, owner: ownerOf(rec) } : null;
  return {
    ...rec.room,
    votes: voteSummary(rec.room.id),
    owner: ownerOf(rec),
    has_pending: !!rec.pending,
    pending_status: rec.pending ? rec.pending_status || 'draft' : null,
    pending_paid: rec.room.status === 'approved' ? true : !!rec.room.paid,
    pending_note: rec.pending_note || '',
    pending,
  };
}

function occupiedCells() {
  return db.prepare("SELECT cell_x AS x, cell_z AS z FROM rooms WHERE status = 'approved' AND cell_x IS NOT NULL").all()
    .map((r) => ({ x: r.x, z: r.z }));
}

// ---------- access ----------
function loadOwned(member, id, { allowAdmin = true } = {}) {
  const rec = getRecord(id);
  if (!rec) throw new ApiError(404, 'not_found', 'No such room.');
  if (rec.owner_id !== member.id && !(allowAdmin && member.is_admin))
    throw new ApiError(404, 'not_found', 'No such room.');
  return rec;
}

export function requireConnected(member) {
  if (!member.connected_at)
    throw new ApiError(403, 'connect_agent_first',
      'Connect an agent first: create an API key and call the API with it, or link your MCP client with the link code from your dashboard.');
}

// ---------- operations ----------
export function createRoom(member, input, via, extra = {}) {
  requireConnected(member);
  const f = validateRoomFields(input);
  const t = now();
  const room = {
    id: 'r_' + randomCode(10, 'abcdefghijkmnopqrstuvwxyz23456789'),
    slug: slugify(f.name),
    name: f.name,
    tagline: f.tagline ?? '',
    description: f.description ?? '',
    url: f.url ?? '',
    icon: f.icon ?? 'spark',
    colors: { ...DEFAULT_COLORS, ...(f.colors || {}) },
    floor: f.floor ?? 'oak',
    walls: f.walls ?? 'none',
    props: f.props ?? [],
    sign: f.sign ?? f.name,
    screen: f.screen ?? (f.tagline || '').slice(0, TEXT_MAX),
    ...profileOf(f),
    logo: extra.logo ?? null,
    art: extra.art ?? null,
    status: 'draft',
    paid: false,
    via,
    cell: null,
    created_at: t,
    updated_at: t,
    approved_at: null,
    review_note: '',
  };
  const rec = { room, owner_id: member.id, pending: null, pending_status: null, pending_note: '' };
  save(rec);
  return ownerView(rec);
}

function applyFields(target, f) {
  for (const k of EDITABLE) {
    if (!(k in f)) continue;
    if (k === 'colors') target.colors = { ...(target.colors || DEFAULT_COLORS), ...f.colors };
    else target[k] = f[k];
  }
}

function editableCopy(room) {
  const c = {};
  for (const k of EDITABLE) c[k] = structuredClone(room[k]);
  return c;
}

// Applies validated fields (and/or image urls) to a room following the review rules.
function editRecord(rec, f) {
  const r = rec.room;
  if (r.status === 'submitted')
    throw new ApiError(409, 'not_editable', 'This room is waiting for review; edits are locked until the admin decides.');
  if (r.status === 'approved') {
    if (rec.pending_status === 'submitted')
      throw new ApiError(409, 'not_editable', 'Your edits are waiting for review; wait for the decision.');
    rec.pending = rec.pending || editableCopy(r);
    applyFields(rec.pending, f);
    rec.pending_status = 'draft';
    rec.pending_note = '';
  } else {
    applyFields(r, f);
    if (r.status === 'rejected') r.status = 'draft';
  }
  r.updated_at = now();
  save(rec);
  return ownerView(rec);
}

export function updateRoom(member, id, input) {
  const rec = loadOwned(member, id, { allowAdmin: false });
  const f = validateRoomFields(input, { partial: true });
  return editRecord(rec, f);
}

export function storePng(buf) {
  const file = crypto.randomBytes(12).toString('hex') + '.png';
  fs.writeFileSync(path.join(config.UPLOAD_DIR, file), buf);
  return `/uploads/${file}`;
}

export function setImage(member, id, kind, input) {
  if (kind !== 'logo' && kind !== 'art') throw new ApiError(400, 'invalid_field', "kind must be 'logo' or 'art'.");
  const rec = loadOwned(member, id, { allowAdmin: false });
  const buf = decodePngInput(input);
  validateTransparentPng(buf);
  if (rec.room.status === 'submitted' || rec.pending_status === 'submitted')
    throw new ApiError(409, 'not_editable', 'This room is waiting for review; edits are locked until the admin decides.');
  return editRecord(rec, { [kind]: storePng(buf) });
}

export function checkout(member, id, cardNumber) {
  const rec = loadOwned(member, id, { allowAdmin: false });
  const digits = String(cardNumber ?? '').replace(/[\s-]/g, '');
  if (digits !== '4242424242424242')
    throw new ApiError(402, 'card_declined', 'Card declined. This is a simulated checkout: use the test card 4242 4242 4242 4242.');
  const receipt = { id: 'rcpt_' + randomCode(12, 'abcdefghijkmnopqrstuvwxyz23456789'), amount_cents: 1000, currency: 'usd', simulated: true };
  const alreadyPaid = !!rec.room.paid;
  if (!alreadyPaid) {
    rec.room.paid = true;
    rec.room.updated_at = now();
    save(rec);
  }
  return { receipt, already_paid: alreadyPaid, room: ownerView(rec) };
}

export function submitRoom(member, id) {
  const rec = loadOwned(member, id, { allowAdmin: false });
  const r = rec.room;
  if (r.status === 'approved') {
    if (!rec.pending) throw new ApiError(409, 'nothing_to_submit', 'This room is live and has no pending edits.');
    if (rec.pending_status === 'submitted') throw new ApiError(409, 'already_submitted', 'Your edits are already waiting for review.');
    rec.pending_status = 'submitted';
    rec.pending_note = '';
  } else {
    if (r.status === 'submitted') throw new ApiError(409, 'already_submitted', 'This room is already waiting for review.');
    if (!r.paid) throw new ApiError(402, 'payment_required', 'Pay the $10 listing fee first (checkout).');
    r.status = 'submitted';
    r.review_note = '';
  }
  r.updated_at = now();
  save(rec);
  return ownerView(rec);
}

export function deleteRoom(member, id) {
  const rec = loadOwned(member, id, { allowAdmin: false });
  if (rec.room.status === 'approved') throw new ApiError(409, 'not_deletable', 'Approved rooms cannot be deleted by the owner.');
  db.prepare('DELETE FROM rooms WHERE id = ?').run(id);
  db.prepare('DELETE FROM votes WHERE room_id = ?').run(id);
  return { ok: true, id };
}

export function listMine(member) {
  return db.prepare('SELECT * FROM rooms WHERE owner_id = ? ORDER BY created_at DESC').all(member.id)
    .map((row) => ownerView(rowToRecord(row)));
}

export function getRoomFor(member, id) {
  return ownerView(loadOwned(member, id));
}

// ---------- admin ----------
function requireAdmin(member) {
  if (!member?.is_admin) throw new ApiError(403, 'admin_only', 'Admins only.');
}

export function adminList(member, status = 'submitted') {
  requireAdmin(member);
  const valid = ['submitted', 'draft', 'approved', 'rejected', 'all'];
  if (!valid.includes(status)) throw new ApiError(400, 'invalid_field', `status must be one of: ${valid.join(', ')}.`);
  let rows;
  if (status === 'all') rows = db.prepare('SELECT * FROM rooms ORDER BY updated_at DESC').all();
  else if (status === 'submitted')
    rows = db.prepare("SELECT * FROM rooms WHERE status = 'submitted' OR pending_status = 'submitted' ORDER BY updated_at ASC").all();
  else rows = db.prepare('SELECT * FROM rooms WHERE status = ? ORDER BY updated_at DESC').all(status);
  return rows.map((row) => ownerView(rowToRecord(row)));
}

export function approveRoom(member, id, cell) {
  requireAdmin(member);
  const result = tx(() => {
    const rec = getRecord(id);
    if (!rec) throw new ApiError(404, 'not_found', 'No such room.');
    const r = rec.room;
    const t = now();
    if (r.status === 'approved') {
      if (rec.pending_status !== 'submitted') throw new ApiError(409, 'nothing_to_approve', 'No submitted edits on this room.');
      applyFields(r, rec.pending);
      rec.pending = null;
      rec.pending_status = null;
      rec.pending_note = '';
      r.review_note = '';
      r.updated_at = t;
      save(rec);
      return { rec, type: 'updated' };
    }
    if (r.status !== 'submitted') throw new ApiError(409, 'not_submitted', 'Only submitted rooms can be approved.');
    const occupied = occupiedCells();
    let target;
    if (cell && cell.x !== undefined && cell.z !== undefined) {
      target = { x: Number(cell.x), z: Number(cell.z) };
      if (!Number.isInteger(target.x) || !Number.isInteger(target.z)) throw bad('cell.x and cell.z must be integers.');
      if (!isOpenSlot(occupied, target)) throw new ApiError(409, 'slot_not_open', `Cell (${target.x}, ${target.z}) is not an open slot.`);
    } else {
      target = openSlots(occupied)[0];
    }
    r.status = 'approved';
    r.cell = target;
    r.approved_at = t;
    r.updated_at = t;
    r.review_note = '';
    save(rec);
    return { rec, type: 'approved' };
  });
  const room = publicView(result.rec);
  worldEvents.emit('world', { type: result.type, room });
  return ownerView(result.rec);
}

export function rejectRoom(member, id, note) {
  requireAdmin(member);
  const rec = getRecord(id);
  if (!rec) throw new ApiError(404, 'not_found', 'No such room.');
  const text = String(note ?? '').slice(0, 600);
  const r = rec.room;
  if (r.status === 'approved') {
    if (rec.pending_status !== 'submitted') throw new ApiError(409, 'nothing_to_reject', 'No submitted edits on this room.');
    rec.pending_status = 'rejected';
    rec.pending_note = text;
  } else {
    if (r.status !== 'submitted') throw new ApiError(409, 'not_submitted', 'Only submitted rooms can be rejected.');
    r.status = 'rejected';
    r.review_note = text;
  }
  r.updated_at = now();
  save(rec);
  return ownerView(rec);
}

// Admin removal of a live room (frees its cell).
export function removeRoom(member, id) {
  requireAdmin(member);
  const rec = getRecord(id);
  if (!rec) throw new ApiError(404, 'not_found', 'No such room.');
  db.prepare('DELETE FROM rooms WHERE id = ?').run(id);
  if (rec.room.status === 'approved') worldEvents.emit('world', { type: 'removed', room: publicView(rec) });
  return { ok: true, id };
}

// ---------- public ----------
export function world(memberId) {
  const rows = db.prepare("SELECT * FROM rooms WHERE status = 'approved' ORDER BY created_at").all();
  const recs = rows.map(rowToRecord);
  return {
    cell: CELL,
    center: CENTER,
    rooms: recs.map((r) => publicView(r, memberId)),
    open_slots: openSlots(recs.filter((r) => r.room.cell).map((r) => r.room.cell)),
  };
}

// Seed helper: inserts an already-approved room at a fixed cell.
export function insertSeedRoom(ownerId, input, cell) {
  const f = validateRoomFields(input);
  const t = now();
  const room = {
    id: 'r_' + randomCode(10, 'abcdefghijkmnopqrstuvwxyz23456789'),
    slug: slugify(f.name),
    name: f.name, tagline: f.tagline ?? '', description: f.description ?? '', url: f.url ?? '',
    icon: f.icon ?? 'spark', colors: { ...DEFAULT_COLORS, ...(f.colors || {}) },
    floor: f.floor ?? 'oak', walls: f.walls ?? 'none', props: f.props ?? [],
    sign: f.sign ?? f.name, screen: f.screen ?? '', logo: null, art: null, ...profileOf(f),
    status: 'approved', paid: true, via: 'seed', cell,
    created_at: t, updated_at: t, approved_at: t, review_note: '',
  };
  save({ room, owner_id: ownerId, pending: null, pending_status: null, pending_note: '' });
  return room;
}
