// Vibe Credits and terrace homes (simulated economy, no real money).
// Credits are derived from what a member has done, so there is no balance to drift out of sync:
//   welcome bonus + each approved room they own + each upvote their rooms received + each vote they cast
//   minus the price of every home they bought.
import { db, tx } from './db.mjs';
import { ApiError } from './errors.mjs';
import { homesCatalog } from '../public/js/homes-catalog.js';

db.exec(`CREATE TABLE IF NOT EXISTS homes (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  bought_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS homes_member ON homes(member_id);
CREATE TABLE IF NOT EXISTS purchases (
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  price INTEGER NOT NULL,
  bought_at INTEGER NOT NULL,
  PRIMARY KEY (member_id, item_id)
);`);

export const EARN = { welcome: 200, approvedRoom: 50, upvoteReceived: 5, voteCast: 2 };
export const MAX_HOMES = 3;
const CATALOG = homesCatalog(), BY_ID = new Map(CATALOG.map(h => [h.id, h]));

const q = {
  rooms: db.prepare(`SELECT COUNT(*) n FROM rooms WHERE owner_id = ? AND status = 'approved'`),
  upvotes: db.prepare(`SELECT COUNT(*) n FROM votes v JOIN rooms r ON r.id = v.room_id WHERE r.owner_id = ? AND v.value = 1 AND v.member_id != r.owner_id`),
  cast: db.prepare(`SELECT COUNT(*) n FROM votes WHERE member_id = ?`),
  mine: db.prepare(`SELECT id FROM homes WHERE member_id = ?`),
  all: db.prepare(`SELECT h.id, h.member_id, m.name FROM homes h JOIN members m ON m.id = h.member_id`),
  owner: db.prepare(`SELECT member_id FROM homes WHERE id = ?`),
  insert: db.prepare(`INSERT INTO homes (id, member_id, bought_at) VALUES (?, ?, ?)`),
  store: db.prepare(`SELECT COALESCE(SUM(price), 0) n FROM purchases WHERE member_id = ?`),
};

export function wallet(memberId) {
  const rooms = q.rooms.get(memberId).n, up = q.upvotes.get(memberId).n, cast = q.cast.get(memberId).n;
  const earned = EARN.welcome + rooms * EARN.approvedRoom + up * EARN.upvoteReceived + cast * EARN.voteCast;
  const owned = q.mine.all(memberId).map(r => r.id), homesSpent = owned.reduce((s, id) => s + (BY_ID.get(id)?.price || 0), 0), storeSpent = q.store.get(memberId).n, spent = homesSpent + storeSpent;
  return { balance: earned - spent, earned, spent, spent_homes: homesSpent, spent_store: storeSpent, owned, breakdown: { welcome: EARN.welcome, approved_rooms: rooms, upvotes_received: up, votes_cast: cast }, rates: EARN, max_homes: MAX_HOMES };
}

// the public market: every home with its owner's display name (if sold); `mine` marks the caller's
export function market(memberId) {
  const sold = new Map(q.all.all().map(r => [r.id, r]));
  return CATALOG.map(h => { const o = sold.get(h.id); return { id: h.id, name: h.name, section: h.section, side: h.side, level: h.level, price: h.price, owner: o ? o.name : null, mine: !!(o && memberId && o.member_id === memberId) }; });
}

export function buy(memberId, id) {
  const h = BY_ID.get(id); if (!h) throw new ApiError(404, 'not_found', 'No home with that id.');
  return tx(() => {
    if (q.owner.get(id)) throw new ApiError(409, 'sold', 'Someone already owns that home.');
    const w = wallet(memberId);
    if (w.owned.length >= MAX_HOMES) throw new ApiError(409, 'limit', `You can own up to ${MAX_HOMES} homes.`);
    if (w.balance < h.price) throw new ApiError(402, 'not_enough_credits', `That home costs ${h.price} credits; you have ${w.balance}.`);
    q.insert.run(id, memberId, Date.now());
    return { home: { ...h, mine: true }, wallet: wallet(memberId) };
  });
}
