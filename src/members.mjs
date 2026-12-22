// Members, web sessions (vts_), API keys (vtk_), link codes and the "connected" flag.
import crypto from 'node:crypto';
import { db } from './db.mjs';
import { randomCode } from './env.mjs';
import { ApiError } from './errors.mjs';

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const now = () => Date.now();
const rid = (prefix, n = 10) => prefix + randomCode(n, 'abcdefghijkmnopqrstuvwxyz23456789');
const LINK_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ23456789';

function freshLinkCode() {
  for (;;) {
    const code = randomCode(8, LINK_ALPHABET);
    if (!db.prepare('SELECT 1 FROM members WHERE link_code = ?').get(code)) return code;
  }
}

// ---------- email + password sign-in. Passwords are salted scrypt hashes; nothing is ever emailed.
try { db.exec('ALTER TABLE members ADD COLUMN pass_hash TEXT'); } catch { /* column already there */ }
export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
export const normEmail = e => String(e || '').trim().toLowerCase();
const SCRYPT = { N: 16384, r: 8, p: 1 };
function hashPass(pw) { const salt = crypto.randomBytes(16); return 's1$' + salt.toString('base64') + '$' + crypto.scryptSync(pw, salt, 32, SCRYPT).toString('base64'); }
function checkPass(pw, stored) {
  const [, s, h] = String(stored).split('$'); if (!s || !h) return false;
  const got = crypto.scryptSync(pw, Buffer.from(s, 'base64'), 32, SCRYPT), want = Buffer.from(h, 'base64');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
const byEmail = db.prepare('SELECT * FROM members WHERE lower(email) = ? AND pass_hash IS NOT NULL');
export function emailTaken(email) { return !!byEmail.get(normEmail(email)); }
export function setPassword(id, email, pw) { db.prepare('UPDATE members SET email = ?, pass_hash = ? WHERE id = ?').run(normEmail(email), hashPass(pw), id); }
export function login(email, pw) {
  const m = byEmail.get(normEmail(email));
  if (!m) { hashPass(pw); return null; } // same work either way, so timing doesn't reveal which emails exist
  return checkPass(pw, m.pass_hash) ? m : null;
}

export function publicMember(m) {
  if (!m) return null;
  return {
    id: m.id,
    name: m.name,
    is_admin: !!m.is_admin,
    connected_at: m.connected_at ?? null,
    connected_via: m.connected_via ?? null,
    has_password: !!m.pass_hash,
  };
}

export function getMember(id) {
  return db.prepare('SELECT * FROM members WHERE id = ?').get(id) || null;
}

export function createMember({ id, name, email = null, isAdmin = false }) {
  const m = {
    id: id || rid('m_'),
    name, email, is_admin: isAdmin ? 1 : 0, created_at: now(),
    connected_at: null, connected_via: null, link_code: freshLinkCode(),
  };
  db.prepare(`INSERT INTO members (id, name, email, is_admin, created_at, connected_at, connected_via, link_code)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(m.id, m.name, m.email, m.is_admin, m.created_at, m.connected_at, m.connected_via, m.link_code);
  return m;
}

export function ensureMember({ id, name }) {
  return getMember(id) || createMember({ id, name });
}

export function createSession(memberId) {
  const token = 'vts_' + crypto.randomBytes(24).toString('base64url');
  db.prepare('INSERT INTO sessions (token_hash, member_id, created_at) VALUES (?, ?, ?)').run(sha256(token), memberId, now());
  return token;
}

export function memberFromSession(token) {
  const row = db.prepare('SELECT member_id FROM sessions WHERE token_hash = ?').get(sha256(token));
  return row ? getMember(row.member_id) : null;
}

export function memberFromKey(key) {
  const row = db.prepare('SELECT id, member_id FROM api_keys WHERE hash = ?').get(sha256(key));
  if (!row) return null;
  db.prepare('UPDATE api_keys SET last_used_at = ? WHERE id = ?').run(now(), row.id);
  return getMember(row.member_id);
}

export function bearerToken(req, url) {
  const h = req.headers.authorization || '';
  const m = /^Bearer\s+(\S+)/i.exec(h);
  if (m) return m[1];
  return null;
}

// Resolves a vts_/vtk_ bearer to { member, kind }. API-key use marks the member connected (via "api").
export function authenticate(token, { connectVia = 'api' } = {}) {
  if (!token) return null;
  if (token.startsWith('vts_')) {
    const member = memberFromSession(token);
    return member ? { member, kind: 'session' } : null;
  }
  if (token.startsWith('vtk_')) {
    const member = memberFromKey(token);
    if (!member) return null;
    return { member: markConnected(member.id, connectVia), kind: 'key' };
  }
  return null;
}

export function markConnected(memberId, via) {
  db.prepare('UPDATE members SET connected_at = ?, connected_via = ? WHERE id = ? AND connected_at IS NULL')
    .run(now(), via, memberId);
  return getMember(memberId);
}

export function createKey(memberId) {
  const key = 'vtk_' + crypto.randomBytes(24).toString('base64url');
  const id = rid('k_');
  db.prepare('INSERT INTO api_keys (id, member_id, prefix, hash, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, NULL)')
    .run(id, memberId, key.slice(0, 12), sha256(key), now());
  return { id, key };
}

export function listKeys(memberId) {
  return db.prepare('SELECT id, prefix, created_at, last_used_at FROM api_keys WHERE member_id = ? ORDER BY created_at')
    .all(memberId).map((r) => ({ ...r }));
}

export function deleteKey(memberId, keyId) {
  const r = db.prepare('DELETE FROM api_keys WHERE id = ? AND member_id = ?').run(keyId, memberId);
  if (!r.changes) throw new ApiError(404, 'not_found', 'No such key.');
}

// Consumes a link code: connects the member (via "mcp") and issues a new code.
export function useLinkCode(code) {
  const c = String(code || '').trim().toUpperCase();
  if (!/^[A-Z2-9]{8}$/.test(c)) return null;
  const m = db.prepare('SELECT * FROM members WHERE link_code = ?').get(c);
  if (!m) return null;
  db.prepare('UPDATE members SET link_code = ? WHERE id = ?').run(freshLinkCode(), m.id);
  return markConnected(m.id, 'mcp');
}
