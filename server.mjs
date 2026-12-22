// Vibe Tribe server: plain node:http, static client, REST, admin, SSE, MCP and WebSocket presence.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { config } from './src/env.mjs';
import './src/db.mjs';
import { template } from './src/template.mjs';
import { ApiError } from './src/errors.mjs';
import * as members from './src/members.mjs';
import * as rooms from './src/rooms.mjs';
import * as homes from './src/homes.mjs';
import * as store from './src/store.mjs';
import * as layout from './src/layout.mjs';
import { buildArtSheet } from './src/pdf.mjs';
import { verifyRoomToken } from './src/sign.mjs';
import { handleMcp } from './src/mcp.mjs';
import { attachPresence } from './src/presence.mjs';
import { seedIfEmpty } from './src/seed.mjs';
import { decodePngInput, validateTransparentPng } from './src/png.mjs';

const BODY_LIMIT = 6 * 1024 * 1024;

// ---------------- helpers ----------------

const loginTries = new Map(), authSources = new Map();
const AUTH_WINDOW = 10 * 60000, AUTH_BUCKET_LIMIT = 4096;
function limitAuth(bucket, key, max) {
  const time = Date.now();
  let entry = bucket.get(key);
  if (!entry || time - entry.since >= AUTH_WINDOW) {
    if (bucket.size >= AUTH_BUCKET_LIMIT) {
      for (const [k, v] of bucket) if (time - v.since >= AUTH_WINDOW) bucket.delete(k);
      if (bucket.size >= AUTH_BUCKET_LIMIT) bucket.delete(bucket.keys().next().value);
    }
    entry = { count: 0, since: time }; bucket.set(key, entry);
  }
  if (++entry.count > max) throw new ApiError(429, 'too_many_tries', 'Too many sign-in attempts. Try again in a few minutes.');
}
function checkCreds(email, password, selfId) {
  if (!members.EMAIL_RE.test(String(email || '').trim())) throw new ApiError(400, 'invalid_field', 'Enter a valid email to sign in with.');
  if (password.length < 8 || password.length > 200) throw new ApiError(400, 'invalid_field', 'Pick a password of at least 8 characters.');
  const taken = members.emailTaken(email); if (taken && !(selfId && members.getMember(selfId)?.pass_hash && members.normEmail(members.getMember(selfId).email) === members.normEmail(email))) throw new ApiError(409, 'email_taken', 'That email already has an account. Sign in instead.');
}

function sendJson(res, status, obj, headers = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}
const sendError = (res, status, code, message) => sendJson(res, status, { error: code, message });

function readBody(req) {
  return new Promise((resolve, reject) => {
    const len = Number(req.headers['content-length'] || 0);
    if (len > BODY_LIMIT) return reject(new ApiError(413, 'too_large', `Body is larger than ${BODY_LIMIT} bytes.`));
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > BODY_LIMIT) {
        reject(new ApiError(413, 'too_large', `Body is larger than ${BODY_LIMIT} bytes.`));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const buf = await readBody(req);
  if (!buf.length) return {};
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch {
    throw new ApiError(400, 'invalid_json', 'Body must be valid JSON.');
  }
}

// tokens only ever come from the Authorization header, never the URL (URLs end up in logs and history)
function auth(req, url) {
  return members.authenticate(members.bearerToken(req));
}
function requireAuth(req, url, kinds = ['session', 'key']) {
  const a = auth(req, url);
  if (!a) throw new ApiError(401, 'unauthorized', 'Send Authorization: Bearer vts_... (session) or vtk_... (API key).');
  if (!kinds.includes(a.kind)) throw new ApiError(403, 'session_required', 'This endpoint needs a web session token (vts_...).');
  return a.member;
}

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID, Accept');
  res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id, Mcp-Protocol-Version');
  res.setHeader('Access-Control-Max-Age', '86400');
}
const corsPath = (p) => p === '/mcp' || p.startsWith('/api/v1/') || p === '/api/v1' ||
  p === '/api/brief.pdf' || p === '/api/world' || p === '/api/events' || p.startsWith('/api/rooms/');

function sendPdf(res, buf, filename) {
  res.writeHead(200, {
    'Content-Type': 'application/pdf',
    'Content-Length': buf.length,
    'Content-Disposition': `inline; filename="${filename}"`,
    'Cache-Control': 'no-store',
  });
  res.end(buf);
}

let genericPdf = null;

// ---------------- static ----------------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.hdr': 'image/vnd.radiance', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
  '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf', '.wasm': 'application/wasm',
  '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream', '.map': 'application/json; charset=utf-8',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.txt', '.svg', '.gltf', '.map', '.hdr']);
const gzCache = new Map(); // path -> { tag, gz }

function serveFile(req, res, file, { cache = 'asset' } = {}) {
  let st;
  try { st = fs.statSync(file); } catch { return false; }
  if (st.isDirectory()) return serveFile(req, res, path.join(file, 'index.html'), { cache: 'html' });
  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  const headers = {
    'Content-Type': type,
    ETag: etag,
    'Last-Modified': st.mtime.toUTCString(),
    'Cache-Control': ['.html', '.js', '.mjs', '.css', '.json'].includes(ext) || cache === 'html' ? 'no-cache'
      : cache === 'immutable' ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return true; }
  const wantsGz = COMPRESSIBLE.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && st.size > 1024;
  if (wantsGz) {
    let c = gzCache.get(file);
    if (!c || c.tag !== etag) {
      c = { tag: etag, gz: zlib.gzipSync(fs.readFileSync(file), { level: 6 }) };
      gzCache.set(file, c);
    }
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = c.gz.length;
    headers.Vary = 'Accept-Encoding';
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : c.gz);
    return true;
  }
  headers['Content-Length'] = st.size;
  if (COMPRESSIBLE.has(ext)) headers.Vary = 'Accept-Encoding';
  res.writeHead(200, headers);
  if (req.method === 'HEAD') res.end();
  else fs.createReadStream(file).pipe(res);
  return true;
}

function safeJoin(root, rel) {
  let decoded;
  try { decoded = decodeURIComponent(rel); } catch { return null; }
  if (decoded.includes('\0')) return null;
  const full = path.resolve(root, '.' + path.posix.normalize('/' + decoded));
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  return full;
}

// ---------------- SSE ----------------
const sseClients = new Set();
rooms.worldEvents.on('world', (evt) => {
  const msg = `event: world\ndata: ${JSON.stringify(evt)}\n\n`;
  for (const res of sseClients) res.write(msg);
});
setInterval(() => { for (const res of sseClients) res.write(`: ping ${Date.now()}\n\n`); }, 20_000).unref();

function openSse(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(`retry: 3000\n: connected\n\n`);
  sseClients.add(res);
  req.on('close', () => sseClients.delete(res));
}

// ---------------- API ----------------
async function handleApi(req, res, url) {
  const p = url.pathname;
  const m = req.method;
  let match;

  // ---- membership ----
  if (p === '/api/join' && m === 'POST') {
    limitAuth(authSources, 'join:' + (req.socket.remoteAddress || 'unknown'), 100);
    const b = await readJson(req);
    const name = typeof b.name === 'string' ? b.name.trim() : '';
    if (!name || name.length > 40) throw new ApiError(400, 'invalid_field', 'name is required (1–40 characters).');
    const email = typeof b.email === 'string' && b.email.trim() ? b.email.trim().slice(0, 200) : null;
    let isAdmin = false;
    if (b.admin_code !== undefined && b.admin_code !== null && String(b.admin_code).trim() !== '') {
      limitAuth(authSources, 'admin:' + (req.socket.remoteAddress || 'unknown'), 10);
      if (String(b.admin_code).trim() !== config.ADMIN_CODE) throw new ApiError(403, 'bad_admin_code', 'That admin code is not right.');
      isAdmin = true;
    }
    const password = typeof b.password === 'string' ? b.password : '';
    if (password) checkCreds(email, password);
    const mem = members.createMember({ name, email: password ? members.normEmail(email) : email, isAdmin });
    if (password) members.setPassword(mem.id, email, password);
    const token = members.createSession(mem.id);
    return sendJson(res, 200, { member: { ...members.publicMember(mem), has_password: !!password }, token });
  }
  // sign back in on any device with the email and password set when joining
  if (p === '/api/login' && m === 'POST') {
    // The account limit survives forged forwarding headers. The socket limit is
    // deliberately broader because a hosted reverse proxy can share one address.
    limitAuth(authSources, 'login:' + (req.socket.remoteAddress || 'unknown'), 300);
    const b = await readJson(req), email = members.normEmail(b.email), password = typeof b.password === 'string' ? b.password : '';
    const key = members.sha256(email); limitAuth(loginTries, key, 10);
    if (email.length > 254 || password.length < 8 || password.length > 200) throw new ApiError(401, 'bad_login', 'That email and password don’t match a member.');
    const mem = members.login(email, password);
    if (!mem) throw new ApiError(401, 'bad_login', 'That email and password don’t match a member.');
    loginTries.delete(key); return sendJson(res, 200, { member: members.publicMember(mem), token: members.createSession(mem.id) });
  }
  // members who joined without one can add an email and password later
  if (p === '/api/me/password' && m === 'POST') {
    const mem = requireAuth(req, url, ['session']), b = await readJson(req), email = String(b.email || '').trim(), password = String(b.password || '');
    checkCreds(email, password, mem.id); members.setPassword(mem.id, email, password);
    return sendJson(res, 200, { ok: true, member: members.publicMember(members.getMember(mem.id)) });
  }
  if (p === '/api/me' && m === 'GET') {
    const mem = requireAuth(req, url);
    return sendJson(res, 200, {
      member: members.publicMember(mem),
      locked: !mem.connected_at,
      rooms: rooms.listMine(mem),
      keys: members.listKeys(mem.id),
      mcp_url: `${config.PUBLIC_URL}/mcp`,
      api_url: `${config.PUBLIC_URL}/api/v1`,
      link_code: mem.link_code,
    });
  }
  if (p === '/api/keys' && m === 'POST') {
    const mem = requireAuth(req, url, ['session']);
    return sendJson(res, 200, members.createKey(mem.id));
  }
  if ((match = p.match(/^\/api\/keys\/([^/]+)$/)) && m === 'DELETE') {
    const mem = requireAuth(req, url, ['session']);
    members.deleteKey(mem.id, match[1]);
    return sendJson(res, 200, { ok: true });
  }

  // ---- REST v1 ----
  if (p === '/api/v1/template' && m === 'GET') return sendJson(res, 200, template, { 'Cache-Control': 'public, max-age=300' });
  if (p === '/api/v1/rooms') {
    if (m === 'GET') return sendJson(res, 200, { rooms: rooms.listMine(requireAuth(req, url)) });
    if (m === 'POST') {
      const mem = requireAuth(req, url);
      rooms.requireConnected(mem); // before reading the body, so locked members get 403 straight away
      return sendJson(res, 201, rooms.createRoom(mem, await readJson(req), 'api'));
    }
  }
  if ((match = p.match(/^\/api\/v1\/rooms\/([^/]+)\/brief\.pdf$/)) && m === 'GET') {
    const id = decodeURIComponent(match[1]);
    let room;
    const t = url.searchParams.get('t');
    if (t && verifyRoomToken(t, id)) {
      const rec = rooms.getRecord(id);
      if (!rec) throw new ApiError(404, 'not_found', 'No such room.');
      room = rooms.ownerView(rec);
    } else if (t && !members.bearerToken(req)) {
      throw new ApiError(403, 'bad_token', 'This PDF link has expired or is not valid. Ask for a new one.');
    } else {
      room = rooms.getRoomFor(requireAuth(req, url), id);
    }
    return sendPdf(res, await buildArtSheet(room), `vibe-tribe-${room.slug}.pdf`);
  }
  if ((match = p.match(/^\/api\/v1\/rooms\/([^/]+)\/(logo|art)$/)) && (m === 'PUT' || m === 'POST')) {
    const mem = requireAuth(req, url);
    const buf = await readBody(req);
    let input = buf;
    if (/json/i.test(req.headers['content-type'] || '')) {
      let j;
      try { j = JSON.parse(buf.toString('utf8')); } catch { throw new ApiError(400, 'invalid_json', 'Body must be valid JSON.'); }
      input = j.png_base64;
    }
    return sendJson(res, 200, rooms.setImage(mem, decodeURIComponent(match[1]), match[2], input));
  }
  if ((match = p.match(/^\/api\/v1\/rooms\/([^/]+)\/checkout$/)) && m === 'POST') {
    const mem = requireAuth(req, url);
    const b = await readJson(req);
    const r = rooms.checkout(mem, decodeURIComponent(match[1]), b.card_number);
    return sendJson(res, 200, r);
  }
  if ((match = p.match(/^\/api\/v1\/rooms\/([^/]+)\/submit$/)) && m === 'POST') {
    const mem = requireAuth(req, url);
    return sendJson(res, 200, rooms.submitRoom(mem, decodeURIComponent(match[1])));
  }
  if ((match = p.match(/^\/api\/v1\/rooms\/([^/]+)$/))) {
    const id = decodeURIComponent(match[1]);
    if (m === 'GET') return sendJson(res, 200, rooms.getRoomFor(requireAuth(req, url), id));
    if (m === 'PATCH') {
      const mem = requireAuth(req, url);
      return sendJson(res, 200, rooms.updateRoom(mem, id, await readJson(req)));
    }
    if (m === 'DELETE') return sendJson(res, 200, rooms.deleteRoom(requireAuth(req, url), id));
  }

  // ---- PDF + PNG web route ----
  if (p === '/api/brief.pdf' && m === 'GET') {
    genericPdf = genericPdf || (await buildArtSheet(null));
    return sendPdf(res, genericPdf, 'vibe-tribe-art-sheet.pdf');
  }
  if (p === '/api/pdf-route' && m === 'POST') {
    const mem = requireAuth(req, url, ['session']);
    rooms.requireConnected(mem);
    const b = await readJson(req);
    const buf = decodePngInput(b.png_base64);
    validateTransparentPng(buf);
    const { png_base64, ...fields } = b;
    const fieldsOk = rooms.validateRoomFields(fields); // validate before writing the file
    const art = rooms.storePng(buf);
    return sendJson(res, 201, rooms.createRoom(mem, fieldsOk, 'pdf', { art }));
  }

  // ---- admin ----
  if (p === '/api/admin/rooms' && m === 'GET') {
    const mem = requireAuth(req, url, ['session']);
    return sendJson(res, 200, { rooms: rooms.adminList(mem, url.searchParams.get('status') || 'submitted') });
  }
  if ((match = p.match(/^\/api\/admin\/rooms\/([^/]+)\/(approve|reject)$/)) && m === 'POST') {
    const mem = requireAuth(req, url, ['session']);
    const b = await readJson(req);
    const id = decodeURIComponent(match[1]);
    const out = match[2] === 'approve' ? rooms.approveRoom(mem, id, b.cell) : rooms.rejectRoom(mem, id, b.note);
    return sendJson(res, 200, out);
  }
  if ((match = p.match(/^\/api\/admin\/rooms\/([^/]+)$/)) && m === 'DELETE') {
    const mem = requireAuth(req, url, ['session']);
    return sendJson(res, 200, rooms.removeRoom(mem, decodeURIComponent(match[1])));
  }

  // ---- public ----
  if (p === '/api/world' && m === 'GET') return sendJson(res, 200, rooms.world(auth(req, url)?.member.id));
  if ((match = p.match(/^\/api\/rooms\/([^/]+)\/vote$/)) && m === 'POST') {
    const mem = requireAuth(req, url, ['session']);
    const b = await readJson(req);
    return sendJson(res, 200, rooms.setVote(mem, decodeURIComponent(match[1]), b.value));
  }
  // ---- Vibe Credits and terrace homes (simulated economy) ----
  if (p === '/api/homes' && m === 'GET') {
    const a = auth(req, url);
    return sendJson(res, 200, { homes: homes.market(a?.member.id), wallet: a ? homes.wallet(a.member.id) : null });
  }
  if ((match = p.match(/^\/api\/homes\/([^/]+)\/buy$/)) && m === 'POST') {
    const mem = requireAuth(req, url, ['session']);
    const r = homes.buy(mem.id, decodeURIComponent(match[1]));
    rooms.worldEvents.emit('world', { type: 'homes' });
    return sendJson(res, 200, r);
  }
  // ---- the station store, wardrobe and ID cards (Vibe Credits) ----
  if (p === '/api/store' && m === 'GET') return sendJson(res, 200, store.storeView(auth(req, url)?.member.id));
  if ((match = p.match(/^\/api\/store\/([^/]+)\/buy$/)) && m === 'POST') {
    const mem = requireAuth(req, url, ['session']);
    return sendJson(res, 200, store.buy(mem.id, decodeURIComponent(match[1])));
  }
  if (p === '/api/me/look' && m === 'PUT') {
    const mem = requireAuth(req, url, ['session']), b = await readJson(req);
    return sendJson(res, 200, store.setLook(mem.id, b.look ?? b.code ?? ''));
  }
  if ((match = p.match(/^\/api\/id\/([^/]+)$/)) && m === 'GET') {
    return sendJson(res, 200, store.idCard(decodeURIComponent(match[1]), auth(req, url)?.member.id));
  }
  if (p === '/api/events' && m === 'GET') return openSse(req, res);
  if ((match = p.match(/^\/api\/rooms\/([^/]+)$/)) && m === 'GET') {
    const rec = rooms.getRecordBySlug(decodeURIComponent(match[1]));
    const a = auth(req, url);
    const canSee = rec && a && (a.member.is_admin || a.member.id === rec.owner_id);
    if (!rec || (rec.room.status !== 'approved' && !canSee)) throw new ApiError(404, 'not_found', 'No such room.');
    const mine = a && rec.room.status === 'approved' ? rooms.publicView(rec, a.member.id).my_vote : undefined;
    return sendJson(res, 200, canSee ? { ...rooms.ownerView(rec), ...(mine !== undefined ? { my_vote: mine } : {}) } : rooms.publicView(rec, a?.member.id));
  }
  if (p === '/api/health') return sendJson(res, 200, { ok: true, time: Date.now() });
  if (p === '/api/layout' && m === 'GET') return sendJson(res, 200, { overrides: layout.getLayout() });
  if (p === '/api/admin/layout' && m === 'PUT') {
    const out = layout.saveLayout(requireAuth(req, url, ['session']), await readJson(req));
    for (const r of sseClients) r.write(`event: layout
data: ${JSON.stringify({ count: out.count })}

`);
    return sendJson(res, 200, out);
  }

  throw new ApiError(404, 'not_found', `No route for ${m} ${p}.`);
}

// ---------------- server ----------------
const server = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch { return sendError(res, 400, 'bad_url', 'Bad URL.'); }
  const p = url.pathname;
  try {
    if (corsPath(p)) setCors(res);
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

    if (p === '/mcp') {
      const body = req.method === 'POST' ? await readJson(req) : undefined;
      return await handleMcp(req, res, body);
    }
    if (p.startsWith('/api/')) return await handleApi(req, res, url);

    if (req.method !== 'GET' && req.method !== 'HEAD') return sendError(res, 405, 'method_not_allowed', 'Method not allowed.');

    if (p.startsWith('/uploads/')) {
      const name = p.slice('/uploads/'.length);
      if (!/^[a-f0-9]{24}\.png$/.test(name)) return sendError(res, 404, 'not_found', 'Not found.');
      if (serveFile(req, res, path.join(config.UPLOAD_DIR, name), { cache: 'immutable' })) return;
      return sendError(res, 404, 'not_found', 'Not found.');
    }
    if (p === '/r' || p.startsWith('/r/')) {
      if (serveFile(req, res, path.join(config.PUBLIC_DIR, 'index.html'), { cache: 'html' })) return;
      return sendError(res, 404, 'not_found', 'Client not built yet.');
    }
    const file = safeJoin(config.PUBLIC_DIR, p);
    if (file && serveFile(req, res, file)) return;
    // the optional HD texture list only exists after `npm run build`; a fresh clone gets an empty list, not a 404
    if (p === '/assets/hd.json') { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' }); return res.end('[]'); }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  } catch (e) {
    if (e instanceof ApiError) {
      if (!res.headersSent) return sendError(res, e.status, e.code, e.message);
    } else {
      console.error('[http]', req.method, p, e);
      if (!res.headersSent) return sendError(res, 500, 'server_error', 'Something went wrong on the server.');
    }
    try { res.end(); } catch { /* already closed */ }
  }
});
server.requestTimeout = 120_000;
server.headersTimeout = 30_000;

attachPresence(server);

const seeded = seedIfEmpty();
if (seeded) console.log(`[seed] inserted ${seeded} demo rooms`);

server.listen(config.PORT, config.HOST, () => {
  console.log(`[vibe-tribe] listening on http://${config.HOST}:${config.PORT}  public ${config.PUBLIC_URL}  pid ${process.pid}`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    for (const r of sseClients) r.end();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  });
}
