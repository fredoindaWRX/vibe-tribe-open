// Loads a simple KEY=VALUE .env file (no dotenv dependency) and exposes the runtime config.
// Values already in process.env win over the file.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENV_FILE = process.env.ENV_FILE || path.join(ROOT, '.env');

function parseEnv(text) {
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim().replace(/^export\s+/, '');
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    out[key] = val;
  }
  return out;
}

export function randomCode(len, alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ23456789') {
  const bytes = crypto.randomBytes(len);
  let s = '';
  for (let i = 0; i < len; i++) s += alphabet[bytes[i] % alphabet.length];
  return s;
}

function loadEnv() {
  let text = '';
  try { text = fs.readFileSync(ENV_FILE, 'utf8'); } catch { /* no file yet */ }
  const vals = parseEnv(text);
  for (const [k, v] of Object.entries(vals)) if (process.env[k] === undefined) process.env[k] = v;

  // Generate missing secrets into the .env file so they persist across restarts.
  const missing = {};
  if (!process.env.ADMIN_CODE) missing.ADMIN_CODE = randomCode(10);
  if (!process.env.SIGNING_SECRET) missing.SIGNING_SECRET = crypto.randomBytes(24).toString('hex');
  if (Object.keys(missing).length) {
    const lines = Object.entries(missing).map(([k, v]) => `${k}=${v}`).join('\n');
    const sep = text && !text.endsWith('\n') ? '\n' : '';
    try { fs.writeFileSync(ENV_FILE, text + sep + lines + '\n'); } catch (e) { console.warn('[env] could not write', ENV_FILE, e.message); }
    Object.assign(process.env, missing);
  }
}

loadEnv();

const PORT = Number(process.env.PORT) || 8800;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));

export const config = {
  PORT,
  HOST: process.env.HOST || '127.0.0.1',
  PUBLIC_URL: (process.env.PUBLIC_URL || `http://127.0.0.1:${PORT}`).replace(/\/+$/, ''),
  ADMIN_CODE: process.env.ADMIN_CODE,
  SIGNING_SECRET: process.env.SIGNING_SECRET,
  DATA_DIR,
  DB_PATH: path.resolve(process.env.DB_PATH || path.join(DATA_DIR, 'tribe.db')),
  UPLOAD_DIR: path.join(DATA_DIR, 'uploads'),
  PUBLIC_DIR: path.join(ROOT, 'public'),
};

fs.mkdirSync(config.UPLOAD_DIR, { recursive: true });
