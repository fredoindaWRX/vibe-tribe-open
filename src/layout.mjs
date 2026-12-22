// Layout overrides from the in-world developer editor: admins drag props, benches, lamps and whole buildings
// around, and the moves are stored here as small offsets keyed by a stable object key. Everyone loads them.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './env.mjs';
import { ApiError } from './errors.mjs';

const FILE = path.join(config.DATA_DIR, 'layout.json');
const MAX = 2000, KEY = /^[\w:|@.,\- ]{1,160}$/;
let cache = null;

export function getLayout() {
  if (cache) return cache;
  try { cache = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { cache = {}; }
  if (!cache || typeof cache !== 'object' || Array.isArray(cache)) cache = {};
  return cache;
}

const num = (v, lo, hi) => { const n = Number(v); if (!Number.isFinite(n)) return null; return Math.max(lo, Math.min(hi, Math.round(n * 1000) / 1000)); };

export function saveLayout(member, body) {
  if (!member?.is_admin) throw new ApiError(403, 'admin_only', 'Admins only.');
  const src = body?.overrides;
  if (!src || typeof src !== 'object' || Array.isArray(src)) throw new ApiError(400, 'invalid_field', 'Send { overrides: { key: { x, y, z, ry, hidden } } }.');
  const out = {};
  for (const [k, v] of Object.entries(src).slice(0, MAX)) {
    if (!KEY.test(k) || !v || typeof v !== 'object') continue;
    const o = { x: num(v.x, -400, 400), y: num(v.y, -20, 60), z: num(v.z, -400, 400), ry: num(v.ry, -100, 100) };
    for (const f of Object.keys(o)) if (o[f] === null) delete o[f];
    if (v.hidden === true) o.hidden = true;
    out[k] = o;
  }
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(out));
  fs.renameSync(FILE + '.tmp', FILE);
  cache = out;
  return { ok: true, count: Object.keys(out).length };
}
