// The station store and wardrobe, plus every member's station ID card. Everything is paid in Vibe Credits (simulated,
// no real money). Purchases live in the `purchases` table, which the wallet in homes.mjs subtracts from earnings.
import crypto from 'node:crypto';
import { db, tx } from './db.mjs';
import { ApiError } from './errors.mjs';
import { wallet } from './homes.mjs';
import { homesCatalog } from '../public/js/homes-catalog.js';
import { STORE, SLOTS, brandItems, lookCode, parseLook } from '../public/js/store-catalog.js';

db.exec(`CREATE TABLE IF NOT EXISTS looks (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  look TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);`);

const HOME_NAME = new Map(homesCatalog().map(h => [h.id, h.name]));
const q = {
  rooms: db.prepare(`SELECT id, slug, data FROM rooms WHERE status = 'approved' ORDER BY created_at`),
  owned: db.prepare(`SELECT item_id FROM purchases WHERE member_id = ?`),
  has: db.prepare(`SELECT 1 FROM purchases WHERE member_id = ? AND item_id = ?`),
  buy: db.prepare(`INSERT INTO purchases (member_id, item_id, price, bought_at) VALUES (?, ?, ?, ?)`),
  look: db.prepare(`SELECT look FROM looks WHERE member_id = ?`),
  setLook: db.prepare(`INSERT INTO looks (member_id, look, updated_at) VALUES (?, ?, ?) ON CONFLICT(member_id) DO UPDATE SET look = excluded.look, updated_at = excluded.updated_at`),
  member: db.prepare(`SELECT id, name, email, is_admin, created_at FROM members WHERE id = ?`),
  myRooms: db.prepare(`SELECT data FROM rooms WHERE owner_id = ? AND status = 'approved' ORDER BY created_at`),
};

// the full catalog right now: the fixed range plus a brand drop for every approved business
export function catalog() {
  const rooms = q.rooms.all().map(r => { const d = JSON.parse(r.data); return { id: r.id, slug: r.slug, name: d.name, colors: d.colors }; });
  return [...STORE, ...brandItems(rooms)];
}
const byId = id => catalog().find(i => i.id === id);

export function owned(memberId) {
  const out = new Set(STORE.filter(i => i.price === 0).map(i => i.id));
  if (memberId) for (const r of q.owned.all(memberId)) out.add(r.item_id);
  return out;
}
export function getLook(memberId) {
  const row = memberId && q.look.get(memberId);
  return row ? parseLook(row.look) : parseLook('');
}

export function storeView(memberId) {
  return { items: catalog(), owned: memberId ? [...owned(memberId)] : [], look: memberId ? getLook(memberId) : null, wallet: memberId ? wallet(memberId) : null };
}

export function buy(memberId, id) {
  const item = byId(id); if (!item) throw new ApiError(404, 'not_found', 'No item with that id in the store.');
  return tx(() => {
    if (owned(memberId).has(id)) throw new ApiError(409, 'owned', 'You already own that.');
    const w = wallet(memberId);
    if (w.balance < item.price) throw new ApiError(402, 'not_enough_credits', `${item.name} costs ${item.price} credits; you have ${w.balance}.`);
    q.buy.run(memberId, id, item.price, Date.now());
    return { item, owned: [...owned(memberId)], wallet: wallet(memberId) };
  });
}

// wear a look: every slot must be empty or hold an item you own that belongs in that slot
export function setLook(memberId, input) {
  const want = typeof input === 'string' ? parseLook(input) : (input || {});
  const mine = owned(memberId), items = new Map(catalog().map(i => [i.id, i])), look = {};
  for (const s of SLOTS) {
    const id = want[s] ? String(want[s]) : '';
    if (id) {
      const it = items.get(id);
      if (!it || it.slot !== s) throw new ApiError(400, 'invalid_field', `${id} is not a ${s} item.`);
      if (!mine.has(id)) throw new ApiError(403, 'not_owned', `Buy ${it.name} before wearing it.`);
    }
    look[s] = id;
  }
  q.setLook.run(memberId, lookCode(look), Date.now());
  return { look, code: lookCode(look) };
}

// ---------- station ID card. The public card never carries private data: the ID number is half hidden and there
// is no email. The owner's own card has the full number and their email (the client blurs them until tapped).
const tribeId = id => { const h = crypto.createHash('sha256').update('tribe-id:' + id).digest('hex').toUpperCase().replace(/[^0-9A-F]/g, ''); return `VT-${h.slice(0, 4)}-${h.slice(4, 8)}`; };
function card(m, full) {
  const w = wallet(m.id), id = tribeId(m.id);
  const businesses = q.myRooms.all(m.id).map(r => { const d = JSON.parse(r.data); return { name: d.name, slug: d.slug }; });
  return {
    name: m.name,
    tribe_id: full ? id : id.slice(0, 8) + '••••',
    member_since: m.created_at,
    role: m.is_admin ? 'Station admin' : businesses.length ? 'Business owner' : 'Resident',
    businesses, homes: w.owned.map(h => HOME_NAME.get(h) || h),
    look: lookCode(getLook(m.id)), items: owned(m.id).size,
    ...(full ? { email: m.email || '', credits: w.balance } : {}),
  };
}
export function idCard(memberId, viewerId) {
  const m = q.member.get(memberId); if (!m) throw new ApiError(404, 'not_found', 'No member with that id.');
  return card(m, viewerId === memberId);
}
