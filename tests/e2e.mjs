// End-to-end test: starts the server on a spare port with a temp data dir and walks the whole flow.
// Run: node tests/e2e.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ADMIN_CODE = 'TESTADMIN9';

// ---------- tiny harness ----------
let passed = 0, failed = 0;
const results = [];
function check(cond, label, extra) {
  if (cond) { passed++; results.push(`  ok   ${label}`); }
  else { failed++; results.push(`  FAIL ${label}${extra !== undefined ? '  ->  ' + JSON.stringify(extra).slice(0, 400) : ''}`); }
  console.log(results.at(-1));
  return cond;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- PNG writer ----------
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td));
  return Buffer.concat([len, td, crc]);
}
function makePng(w, h, colorType) {
  const bpp = colorType === 6 ? 4 : 3;
  const raw = Buffer.alloc((w * bpp + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * bpp + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (w * bpp + 1) + 1 + x * bpp;
      raw[o] = 0xf2; raw[o + 1] = 0xc0; raw[o + 2] = 0x6b;
      if (bpp === 4) raw[o + 3] = (x + y) % 2 ? 255 : 0;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = colorType; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}
const RGBA_PNG = makePng(8, 8, 6);
const RGB_PNG = makePng(8, 8, 2);

// ---------- server ----------
function freePort() {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lantern-e2e-'));
const port = await freePort();
const BASE = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, [path.join(ROOT, 'server.mjs')], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(port), DATA_DIR: tmp, ENV_FILE: path.join(tmp, '.env'), PUBLIC_URL: BASE, ADMIN_CODE, SIGNING_SECRET: 'test-secret' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });

async function cleanup() {
  child.kill();
  await sleep(300);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* windows file locks */ }
}

async function api(method, p, { token, body, raw, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  let payload;
  if (raw) payload = raw;
  else if (body !== undefined) { h['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(BASE + p, { method, headers: h, body: payload });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, data, headers: res.headers };
}

function mcpJson(result) {
  const text = result.content?.[0]?.text;
  try { return JSON.parse(text); } catch { return text; }
}

async function mcpClient(headers) {
  const client = new Client({ name: 'e2e', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(BASE + '/mcp'), headers ? { requestInit: { headers } } : undefined);
  await client.connect(transport);
  return { client, transport };
}

const touches = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) === 1;
const centerCell = (c) => c.x >= -1 && c.x <= 0 && c.z >= -1 && c.z <= 0;

try {
  // wait for the server
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(BASE + '/api/health'); if (r.ok) break; } catch { /* not yet */ }
    await sleep(100);
  }

  // ---------- public / static ----------
  let r = await api('GET', '/api/world');
  check(r.status === 200 && r.data.rooms.length === 10, 'seed: /api/world has 10 approved demo rooms', r.data.rooms?.length);
  const seedCells = Object.fromEntries(r.data.rooms.map((x) => [x.name, x.cell]));
  check(seedCells.CoLateral?.x === -1 && seedCells.CoLateral?.z === -2 && seedCells.Vestige?.x === 1 && seedCells.Vestige?.z === -2
    && seedCells['YipLabs.be']?.x === -1 && seedCells['YipLabs.be']?.z === 2, 'seed: rooms at their SPEC cells', seedCells);
  check(r.data.rooms.every((x) => x.props.length >= 6 && x.props.length <= 12 && x.props.some((p) => p.type === 'screen')
    && x.props.some((p) => /sign/.test(p.type)) && x.owner.name === 'DollarVibeClub demo' && !x.owner.id && x.via === 'seed'),
    'seed: 6-12 props each incl. screen + sign, owner name only');
  check(r.data.cell === 16 && r.data.center.x0 === -1 && r.data.open_slots.length > 0, 'world: cell/center/open_slots');
  const tommy = r.data.rooms.find((x) => x.name === 'TOMMYYIPXYZ');
  check(['on_air_sign', 'play_sign', 'camera', 'screen'].every((t) => tommy.props.some((p) => p.type === t)), 'seed: TOMMYYIPXYZ has on_air_sign/play_sign/camera/screen');
  r = await api('GET', '/api/v1/template');
  check(r.status === 200 && r.data.palette.canvas === '#10151D' && r.data.props.length === 26, 'template endpoint');
  r = await api('GET', '/api/rooms/breezedeploy');
  check(r.status === 200 && r.data.name === 'breezedeploy', '/api/rooms/:slug public');
  const page = await fetch(BASE + '/r/breezedeploy', { headers: { 'Accept-Encoding': 'gzip' } });
  check(page.status === 200 && (page.headers.get('content-type') || '').startsWith('text/html'), '/r/:slug serves index.html');
  r = await api('OPTIONS', '/api/v1/rooms');
  check(r.status === 204 && r.headers.get('access-control-allow-origin') === '*', 'CORS preflight on /api/v1');

  // ---------- SSE listener ----------
  const sseEvents = [];
  const sseAbort = new AbortController();
  (async () => {
    try {
      const res = await fetch(BASE + '/api/events', { signal: sseAbort.signal });
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = /^event: (.+)$/m.exec(block)?.[1];
          const data = /^data: (.+)$/m.exec(block)?.[1];
          if (ev && data) sseEvents.push({ event: ev, data: JSON.parse(data) });
        }
      }
    } catch { /* aborted */ }
  })();

  // ---------- join + locked ----------
  r = await api('POST', '/api/join', { body: { name: 'Tommy', email: 'tommy@example.com' } });
  check(r.status === 200 && r.data.token.startsWith('vts_') && r.data.member.is_admin === false, 'join returns vts_ token');
  const tommyTok = r.data.token;
  const tommyId = r.data.member.id;
  r = await api('GET', '/api/me', { token: tommyTok });
  check(r.status === 200 && r.data.member.connected_at === null && r.data.locked === true && /^[A-Z2-9]{8}$/.test(r.data.link_code)
    && r.data.mcp_url === BASE + '/mcp', '/api/me shows locked member + link code + mcp_url', r.data);
  r = await api('POST', '/api/v1/rooms', { token: tommyTok, body: { name: 'Too Early' } });
  check(r.status === 403 && r.data.error === 'connect_agent_first', 'session POST /api/v1/rooms before connecting -> 403 connect_agent_first', r);
  r = await api('POST', '/api/pdf-route', { token: tommyTok, body: { name: 'Too Early', png_base64: RGBA_PNG.toString('base64') } });
  check(r.status === 403 && r.data.error === 'connect_agent_first', 'pdf-route before connecting -> 403');

  // ---------- email + password sign-in ----------
  const tommyPassword = 'Legacy-account-password-1';
  r = await api('POST', '/api/me/password', { token: tommyTok, body: { email: 'tommy@example.com', password: 'short' } });
  check(r.status === 400 && r.data.error === 'invalid_field', 'adding a password rejects passwords shorter than 8 characters');
  r = await api('POST', '/api/me/password', { token: tommyTok, body: { email: 'tommy@example.com', password: tommyPassword } });
  check(r.status === 200 && r.data.member.has_password === true && !('pass_hash' in r.data.member), 'existing member can add a password without exposing its hash');
  r = await api('POST', '/api/login', { body: { email: ' TOMMY@EXAMPLE.COM ', password: tommyPassword } });
  const tommyLoginTok = r.data.token;
  check(r.status === 200 && r.data.member.id === tommyId && tommyLoginTok.startsWith('vts_') && !('pass_hash' in r.data.member), 'login normalizes email and returns a session');
  r = await api('GET', '/api/me', { token: tommyLoginTok });
  check(r.status === 200 && r.data.member.id === tommyId, 'login session authenticates /api/me');
  r = await api('POST', '/api/login', { body: { email: 'tommy@example.com', password: 'incorrect-password' } });
  check(r.status === 401 && r.data.error === 'bad_login' && !('token' in r.data), 'wrong password returns a generic sign-in failure');

  const rateEmail = 'CaseLimit@example.com', ratePassword = 'Limit-account-password-1';
  r = await api('POST', '/api/join', { body: { name: 'Email Login', email: rateEmail, password: ratePassword } });
  const rateMemberId = r.data.member?.id;
  check(r.status === 200 && r.data.member.has_password === true && r.data.token.startsWith('vts_'), 'join can create an email-and-password account');
  r = await api('POST', '/api/join', { body: { name: 'Duplicate Email', email: rateEmail.toUpperCase(), password: ratePassword } });
  check(r.status === 409 && r.data.error === 'email_taken', 'duplicate sign-in email is rejected case-insensitively');

  let initialBadLogins = true;
  for (let i = 0; i < 3; i++) {
    r = await api('POST', '/api/login', {
      body: { email: i % 2 ? rateEmail.toUpperCase() : rateEmail, password: 'incorrect-password' },
      headers: { 'x-forwarded-for': `198.51.100.${i + 1}` },
    });
    initialBadLogins &&= r.status === 401 && r.data.error === 'bad_login';
  }
  check(initialBadLogins, 'wrong passwords return a generic failure while rotating X-Forwarded-For');
  r = await api('POST', '/api/login', {
    body: { email: ` ${rateEmail.toLowerCase()} `, password: ratePassword },
    headers: { 'x-forwarded-for': '198.51.100.44' },
  });
  const rateLoginTok = r.data.token;
  check(r.status === 200 && r.data.member.id === rateMemberId && rateLoginTok.startsWith('vts_'), 'successful sign-in clears prior failed attempts');
  let tenBadLogins = true;
  for (let i = 0; i < 10; i++) {
    const password = i === 9 ? 'x'.repeat(201) : 'incorrect-password';
    r = await api('POST', '/api/login', {
      body: { email: i % 2 ? rateEmail.toUpperCase() : rateEmail, password },
      headers: { 'x-forwarded-for': `203.0.113.${i + 1}` },
    });
    tenBadLogins &&= r.status === 401 && r.data.error === 'bad_login';
  }
  check(tenBadLogins, 'first 10 wrong or oversized-password attempts stay generic with rotated X-Forwarded-For');
  r = await api('POST', '/api/login', {
    body: { email: rateEmail, password: ratePassword },
    headers: { 'x-forwarded-for': '192.0.2.200' },
  });
  check(r.status === 429 && r.data.error === 'too_many_tries', 'X-Forwarded-For rotation cannot bypass the per-account login limit');

  // ---------- API key ----------
  r = await api('POST', '/api/keys', { token: tommyTok });
  check(r.status === 200 && r.data.key.startsWith('vtk_'), 'create API key');
  const key = r.data.key;
  r = await api('POST', '/api/v1/rooms', {
    token: key,
    body: { name: 'Tommy Studio', tagline: 'Live AI builds.', url: 'https://example.com', icon: 'camera', floor: 'planks', walls: 'wood',
      colors: { primary: '#E5484D', accent: '#F4F1E9' }, props: [{ type: 'screen', x: -9, z: 3, text: 'LIVE' }, { type: 'on_air_sign', x: 0, z: -6 }],
      story: 'Started streaming builds in a garage.', audience: 'Founders who build in public', problem: 'Shipping alone is slow.', price: 'Free to watch',
      location: 'Online', traction: '1,200 viewers', traction_date: '2026-11-30', featured: [{ title: 'Build log', url: 'https://example.com/log' }, { title: 'Talk' }],
      contact: 'hello@example.com' },
  });
  check(r.data.story === 'Started streaming builds in a garage.' && r.data.traction_date === '2026-11-30' && r.data.featured?.length === 2
    && r.data.featured[1].url === undefined && r.data.contact === 'hello@example.com', 'profile fields saved on create', r.data);
  check(r.status === 201 && r.data.via === 'api' && r.data.status === 'draft' && r.data.props[0].x === -7, 'API-key POST creates draft via api (x clamped)', r.data);
  const apiRoom = r.data;
  r = await api('GET', '/api/me', { token: tommyTok });
  check(r.data.member.connected_via === 'api' && r.data.locked === false && r.data.keys.length === 1 && r.data.keys[0].last_used_at,
    'member connected via api after key call', r.data.member);
  r = await api('POST', '/api/me/password', { token: key, body: { email: 'tommy@example.com', password: 'API-key-reset-password' } });
  check(r.status === 403, 'API key cannot change the member password');
  r = await api('POST', '/api/login', { body: { email: 'tommy@example.com', password: tommyPassword } });
  check(r.status === 200 && r.data.member.id === tommyId, 'API-key password change attempt leaves session sign-in intact');
  r = await api('GET', '/api/world');
  check(!r.data.rooms.some((x) => x.id === apiRoom.id), 'draft not in /api/world');
  r = await api('POST', '/api/v1/rooms', { token: key, body: { name: 'Bad', floor: 'lava' } });
  check(r.status === 400 && r.data.error === 'invalid_field', 'invalid floor rejected');
  r = await api('POST', '/api/v1/rooms', { token: key, body: { name: 'Bad', url: 'http://insecure.example' } });
  check(r.status === 400, 'non-https url rejected');
  r = await api('POST', '/api/v1/rooms', { token: key, body: { name: 'Bad', traction_date: 'last May' } });
  check(r.status === 400 && /traction_date/.test(r.data.message), 'traction_date must be YYYY-MM-DD');
  r = await api('POST', '/api/v1/rooms', { token: key, body: { name: 'Bad', contact: 'call me maybe' } });
  check(r.status === 400 && /contact/.test(r.data.message), 'contact must be an email or https link');
  r = await api('POST', '/api/v1/rooms', { token: key, body: { name: 'Bad', featured: Array.from({ length: 5 }, (_, i) => ({ title: 'W' + i })) } });
  check(r.status === 400 && /featured/.test(r.data.message), 'featured capped at 4');
  r = await api('GET', `/api/rooms/${apiRoom.slug}?token=${key}`);
  check(r.status === 404, 'tokens in the URL are ignored (draft stays hidden)');
  r = await api('GET', '/api/rooms/' + apiRoom.slug);
  check(r.status === 404, 'draft hidden from public /api/rooms/:slug');
  r = await api('GET', '/api/rooms/' + apiRoom.slug, { token: tommyTok });
  check(r.status === 200 && r.data.status === 'draft', 'owner sees own draft with token');

  // ---------- MCP: second member links via code ----------
  r = await api('POST', '/api/join', { body: { name: 'Hunter' } });
  const hunterTok = r.data.token;
  const hunterMe = (await api('GET', '/api/me', { token: hunterTok })).data;
  const { client: mcp, transport: mcpTransport } = await mcpClient();
  check(!!mcpTransport.sessionId, 'MCP session established (Mcp-Session-Id)');
  const tools = (await mcp.listTools()).tools.map((t) => t.name);
  check(['link_account', 'whoami', 'get_room_template', 'create_room_draft', 'update_room_draft', 'list_my_rooms', 'upload_room_image',
    'get_room_brief_pdf', 'pay_listing_fee', 'submit_for_review'].every((t) => tools.includes(t)), 'MCP lists all tools', tools);
  let res = await mcp.callTool({ name: 'whoami', arguments: {} });
  check(res.isError && mcpJson(res).error === 'not_linked', 'unlinked MCP call tells agent to link');
  res = await mcp.callTool({ name: 'get_room_template', arguments: {} });
  check(!res.isError && mcpJson(res).footprint.size_m === 16, 'get_room_template works unlinked');
  res = await mcp.callTool({ name: 'link_account', arguments: { code: 'ZZZZZZZZ' } });
  check(res.isError, 'bad link code rejected');
  res = await mcp.callTool({ name: 'link_account', arguments: { code: hunterMe.link_code } });
  check(!res.isError && mcpJson(res).member.name === 'Hunter', 'link_account with dashboard code', mcpJson(res));
  r = await api('GET', '/api/me', { token: hunterTok });
  check(r.data.member.connected_via === 'mcp' && r.data.link_code !== hunterMe.link_code, 'member connected via mcp, link code regenerated');
  res = await mcp.callTool({ name: 'create_room_draft', arguments: {
    name: 'YipLabs Annex', tagline: 'WordPress, built by hand.', icon: 'laptop', floor: 'oak', walls: 'glass',
    props: [{ type: 'screen', x: 0, z: -6, text: 'WP build' }, { type: 'neon_sign', x: 3, z: -6.5 }, { type: 'desk', x: 0, z: 0 }] } });
  const mcpRoom = mcpJson(res);
  check(!res.isError && mcpRoom.via === 'mcp' && mcpRoom.status === 'draft', 'create_room_draft via mcp', mcpRoom);
  res = await mcp.callTool({ name: 'upload_room_image', arguments: { id: mcpRoom.id, kind: 'art', png_base64: RGBA_PNG.toString('base64') } });
  const withArt = mcpJson(res);
  check(!res.isError && /^\/uploads\/[a-f0-9]{24}\.png$/.test(withArt.art), 'upload_room_image transparent PNG', withArt);
  const img = await fetch(BASE + withArt.art);
  check(img.status === 200 && img.headers.get('content-type') === 'image/png', 'uploaded PNG is served');
  res = await mcp.callTool({ name: 'upload_room_image', arguments: { id: mcpRoom.id, kind: 'logo', png_base64: RGB_PNG.toString('base64') } });
  check(res.isError && mcpJson(res).error === 'png_not_transparent', 'opaque RGB PNG rejected over MCP', mcpJson(res));
  res = await mcp.callTool({ name: 'update_room_draft', arguments: { id: mcpRoom.id, screen: 'Theme build 92%' } });
  check(!res.isError && mcpJson(res).screen === 'Theme build 92%', 'update_room_draft');
  res = await mcp.callTool({ name: 'get_room_brief_pdf', arguments: { id: mcpRoom.id } });
  const pdfUrl = mcpJson(res).url;
  check(!res.isError && pdfUrl.includes('?t='), 'get_room_brief_pdf returns signed URL');
  const pdf = await fetch(pdfUrl);
  const pdfBuf = Buffer.from(await pdf.arrayBuffer());
  check(pdf.status === 200 && pdfBuf.subarray(0, 4).toString() === '%PDF' && pdfBuf.length > 3000, 'signed room PDF downloads as %PDF', pdfBuf.length);
  r = await api('GET', `/api/v1/rooms/${mcpRoom.id}/brief.pdf?t=forged.sig`);
  check(r.status === 403, 'forged PDF token rejected');
  res = await mcp.callTool({ name: 'list_my_rooms', arguments: {} });
  check(mcpJson(res).rooms.length === 1, 'list_my_rooms');

  // API key over MCP links immediately.
  const { client: mcpKey } = await mcpClient({ Authorization: `Bearer ${key}` });
  res = await mcpKey.callTool({ name: 'whoami', arguments: {} });
  check(!res.isError && mcpJson(res).member.name === 'Tommy', 'MCP with API key header is linked at once');
  await mcpKey.close();

  // ---------- REST image routes ----------
  r = await api('PUT', `/api/v1/rooms/${apiRoom.id}/logo`, { token: key, raw: RGB_PNG, headers: { 'Content-Type': 'image/png' } });
  check(r.status === 400 && r.data.error === 'png_not_transparent', 'REST opaque RGB PNG rejected');
  r = await api('PUT', `/api/v1/rooms/${apiRoom.id}/logo`, { token: key, raw: RGBA_PNG, headers: { 'Content-Type': 'image/png' } });
  check(r.status === 200 && r.data.logo, 'REST raw image/png logo upload');
  r = await api('PUT', `/api/v1/rooms/${apiRoom.id}/art`, { token: key, body: { png_base64: RGBA_PNG.toString('base64') } });
  check(r.status === 200 && r.data.art, 'REST JSON png_base64 art upload');
  r = await api('GET', `/api/v1/rooms/${apiRoom.id}/brief.pdf`, { token: key });
  check(r.status === 200 && r.data.subarray(0, 4).toString() === '%PDF', 'room PDF with bearer auth');
  r = await api('GET', '/api/brief.pdf');
  check(r.status === 200 && r.data.subarray(0, 4).toString() === '%PDF', 'generic art sheet PDF');

  // ---------- web PDF route ----------
  r = await api('POST', '/api/pdf-route', { token: hunterTok, body: { name: 'Painted Room', tagline: 'Drawn by hand.', icon: 'easel', png_base64: RGBA_PNG.toString('base64') } });
  check(r.status === 201 && r.data.via === 'pdf' && r.data.art && r.data.status === 'draft', 'web /api/pdf-route creates draft via pdf', r.data);
  r = await api('POST', '/api/pdf-route', { token: hunterTok, body: { name: 'Opaque', png_base64: RGB_PNG.toString('base64') } });
  check(r.status === 400 && r.data.error === 'png_not_transparent', 'pdf-route rejects opaque PNG');

  // ---------- checkout + submit ----------
  r = await api('POST', `/api/v1/rooms/${apiRoom.id}/submit`, { token: key });
  check(r.status === 402, 'submit before paying -> 402');
  r = await api('POST', `/api/v1/rooms/${apiRoom.id}/checkout`, { token: key, body: { card_number: '4000 0000 0000 0002' } });
  check(r.status === 402 && r.data.error === 'card_declined', 'non-test card declined');
  r = await api('POST', `/api/v1/rooms/${apiRoom.id}/checkout`, { token: key, body: { card_number: '4242 4242 4242 4242' } });
  check(r.status === 200 && r.data.receipt.amount_cents === 1000 && r.data.receipt.currency === 'usd' && r.data.receipt.simulated === true, 'checkout with 4242 test card', r.data);
  r = await api('POST', `/api/v1/rooms/${apiRoom.id}/submit`, { token: key });
  check(r.status === 200 && r.data.status === 'submitted', 'submit -> submitted');
  r = await api('PATCH', `/api/v1/rooms/${apiRoom.id}`, { token: key, body: { tagline: 'x' } });
  check(r.status === 409, 'PATCH while submitted -> 409');
  res = await mcp.callTool({ name: 'pay_listing_fee', arguments: { id: mcpRoom.id, card_number: '4242424242424242' } });
  check(!res.isError && mcpJson(res).receipt.amount_cents === 1000, 'MCP pay_listing_fee');
  res = await mcp.callTool({ name: 'submit_for_review', arguments: { id: mcpRoom.id } });
  check(!res.isError && mcpJson(res).status === 'submitted', 'MCP submit_for_review');

  // ---------- admin ----------
  r = await api('POST', '/api/join', { body: { name: 'Admin', admin_code: 'WRONGCODE1' } });
  check(r.status === 403, 'wrong admin code rejected');
  r = await api('POST', '/api/join', { body: { name: 'Admin', admin_code: ADMIN_CODE } });
  check(r.status === 200 && r.data.member.is_admin === true, 'admin join with ADMIN_CODE');
  const adminTok = r.data.token;
  r = await api('GET', '/api/admin/rooms?status=submitted', { token: tommyTok });
  check(r.status === 403, 'non-admin blocked from admin queue');
  r = await api('GET', '/api/admin/rooms?status=submitted', { token: adminTok });
  check(r.status === 200 && r.data.rooms.length === 2, 'admin queue lists 2 submitted rooms', r.data.rooms?.length);

  const before = (await api('GET', '/api/world')).data;
  r = await api('POST', `/api/admin/rooms/${apiRoom.id}/approve`, { token: adminTok, body: {} });
  check(r.status === 200 && r.data.status === 'approved' && r.data.cell, 'admin approve (auto cell)', r.data);
  const placed = r.data.cell;
  check(before.open_slots[0].x === placed.x && before.open_slots[0].z === placed.z, 'placed at the first (nearest) open slot', { placed, first: before.open_slots[0] });
  const approvedCells = before.rooms.map((x) => x.cell);
  check(approvedCells.some((c) => touches(c, placed)) || [[-1, -1], [-1, 0], [0, -1], [0, 0]].some(([x, z]) => touches({ x, z }, placed)),
    'placed cell touches an approved neighbour (or the plaza)');
  r = await api('GET', '/api/world');
  const live = r.data.rooms.find((x) => x.id === apiRoom.id);
  check(!!live && live.cell.x === placed.x && !r.data.open_slots.some((s) => s.x === placed.x && s.z === placed.z), 'approved room in /api/world, slot no longer open');
  check(!centerCell(placed) && !approvedCells.some((c) => c.x === placed.x && c.z === placed.z), 'placed cell was free');

  // admin picks a cell explicitly
  r = await api('POST', `/api/admin/rooms/${mcpRoom.id}/approve`, { token: adminTok, body: { cell: { x: 5, z: 5 } } });
  check(r.status === 409 && r.data.error === 'slot_not_open', 'approve with a non-open cell -> 409');
  const slot = (await api('GET', '/api/world')).data.open_slots.at(-1);
  r = await api('POST', `/api/admin/rooms/${mcpRoom.id}/approve`, { token: adminTok, body: { cell: slot } });
  check(r.status === 200 && r.data.cell.x === slot.x && r.data.cell.z === slot.z, 'approve with an explicit open cell');

  await sleep(300);
  const approvedEvt = sseEvents.find((e) => e.event === 'world' && e.data.type === 'approved' && e.data.room.id === apiRoom.id);
  check(!!approvedEvt && approvedEvt.data.room.owner.name === 'Tommy' && !approvedEvt.data.room.owner.id, 'SSE received the approved event', sseEvents.map((e) => e.data.type));

  // ---------- edit after approval ----------
  r = await api('PATCH', `/api/v1/rooms/${apiRoom.id}`, { token: key, body: { tagline: 'New tagline after approval.' } });
  check(r.status === 200 && r.data.has_pending === true && r.data.pending_paid === true && r.data.pending.tagline === 'New tagline after approval.'
    && r.data.tagline === 'Live AI builds.', 'PATCH approved room -> pending copy, live fields unchanged', r.data);
  r = await api('PUT', `/api/v1/rooms/${apiRoom.id}/art`, { token: key, raw: RGBA_PNG, headers: { 'Content-Type': 'image/png' } });
  const newArt = r.data.pending?.art;
  check(r.status === 200 && newArt && newArt !== live.art && r.data.art === live.art, 'image upload on approved room goes to pending');
  r = await api('GET', '/api/world');
  let pub = r.data.rooms.find((x) => x.id === apiRoom.id);
  check(pub.tagline === 'Live AI builds.' && !('pending' in pub) && !('has_pending' in pub), 'public world keeps the approved version');
  r = await api('GET', '/api/rooms/' + apiRoom.slug);
  check(r.data.tagline === 'Live AI builds.', 'public /api/rooms/:slug keeps approved version');
  r = await api('POST', `/api/v1/rooms/${apiRoom.id}/submit`, { token: key });
  check(r.status === 200 && r.data.pending_status === 'submitted' && r.data.status === 'approved', 'submit pending edits (no new payment)');
  r = await api('GET', '/api/admin/rooms?status=submitted', { token: adminTok });
  check(r.data.rooms.some((x) => x.id === apiRoom.id && x.pending_status === 'submitted'), 'pending edits show in admin queue');
  r = await api('POST', `/api/admin/rooms/${apiRoom.id}/reject`, { token: adminTok, body: { note: 'Tagline typo' } });
  check(r.status === 200 && r.data.pending_status === 'rejected' && r.data.pending_note === 'Tagline typo' && r.data.status === 'approved', 'reject pending keeps live room');
  pub = (await api('GET', '/api/world')).data.rooms.find((x) => x.id === apiRoom.id);
  check(pub.tagline === 'Live AI builds.', 'still old version after reject');
  r = await api('PATCH', `/api/v1/rooms/${apiRoom.id}`, { token: key, body: { tagline: 'Fixed tagline after approval.', audience: 'Founders and their crews' } });
  r = await api('POST', `/api/v1/rooms/${apiRoom.id}/submit`, { token: key });
  r = await api('POST', `/api/admin/rooms/${apiRoom.id}/approve`, { token: adminTok, body: {} });
  check(r.status === 200 && r.data.has_pending === false && r.data.cell.x === placed.x && r.data.cell.z === placed.z, 're-approve applies pending, cell unchanged', r.data);
  pub = (await api('GET', '/api/world')).data.rooms.find((x) => x.id === apiRoom.id);
  check(pub.tagline === 'Fixed tagline after approval.' && pub.art === newArt, 'public world shows the re-approved version');
  check(pub.audience === 'Founders and their crews' && pub.story === 'Started streaming builds in a garage.' && pub.featured?.[0]?.url === 'https://example.com/log',
    'public profile shows the approved profile fields', pub);
  await sleep(300);
  check(sseEvents.some((e) => e.data.type === 'updated' && e.data.room.id === apiRoom.id && e.data.room.tagline === 'Fixed tagline after approval.'), 'SSE received the updated event');

  // ---------- votes ----------
  const voteUrl = `/api/rooms/${apiRoom.slug}/vote`;
  r = await api('POST', voteUrl, { body: { value: 1 } });
  check(r.status === 401, 'vote without a session is rejected', r.data);
  r = await api('POST', voteUrl, { token: key, body: { value: 1 } });
  check(r.status === 403, 'vote with an API key (not a session) is rejected', r.data);
  r = await api('POST', voteUrl, { token: tommyTok, body: { value: 5 } });
  check(r.status === 400, 'vote value must be 1, -1 or 0', r.data);
  const sseBeforeVote = sseEvents.length;
  r = await api('POST', voteUrl, { token: tommyTok, body: { value: 1 } });
  check(r.status === 200 && r.data.votes.up === 1 && r.data.votes.down === 0 && r.data.votes.net === 1 && r.data.votes.tiles === 1 && r.data.my_vote === 1, 'upvote: votes + my_vote', r.data);
  await sleep(300);
  check(sseEvents.slice(sseBeforeVote).some((e) => e.data.type === 'votes' && e.data.room.id === apiRoom.id && e.data.room.votes.net === 1 && e.data.room.my_vote === undefined), 'SSE broadcasts the changed room on vote');
  r = await api('POST', voteUrl, { token: tommyTok, body: { value: -1 } });
  check(r.data.votes.up === 0 && r.data.votes.down === 1 && r.data.votes.net === -1 && r.data.votes.tiles === 1 && r.data.my_vote === -1, 'change vote to down (one vote per member)', r.data);
  r = await api('POST', voteUrl, { token: tommyTok, body: { value: 0 } });
  check(r.data.votes.net === 0 && r.data.votes.down === 0 && r.data.my_vote === 0, 'clear vote', r.data);
  let w = (await api('GET', '/api/world', { token: tommyTok })).data.rooms.find((x) => x.id === apiRoom.id);
  check(w.votes && w.votes.net === 0 && w.my_vote === 0, '/api/world rooms carry votes and my_vote', w);
  w = (await api('GET', '/api/world')).data.rooms.find((x) => x.id === apiRoom.id);
  check(w.votes.tiles === 1 && !('my_vote' in w), 'anonymous /api/world has votes but no my_vote');
  // net/tiles math: 10 voters
  const voters = [];
  for (let i = 0; i < 11; i++) voters.push((await api('POST', '/api/join', { body: { name: `Voter ${i}` } })).data.token);
  for (let i = 0; i < 9; i++) r = await api('POST', voteUrl, { token: voters[i], body: { value: 1 } });
  check(r.data.votes.net === 9 && r.data.votes.tiles === 1, '9 net votes -> 1 tile', r.data.votes);
  r = await api('POST', voteUrl, { token: voters[9], body: { value: 1 } });
  check(r.data.votes.net === 10 && r.data.votes.tiles === 2, '10 net votes -> 2 tiles', r.data.votes);
  r = await api('POST', voteUrl, { token: voters[10], body: { value: 1 } });
  r = await api('POST', voteUrl, { token: voters[10], body: { value: 1 } });
  check(r.data.votes.up === 11 && r.data.votes.net === 11 && r.data.votes.tiles === 2, 'repeating a vote does not double count', r.data.votes);
  r = await api('POST', voteUrl, { token: voters[10], body: { value: -1 } });
  check(r.data.votes.net === 9 && r.data.votes.tiles === 1, 'downvote back to 9 lowers to 1 tile', r.data.votes);
  r = await api('GET', `/api/rooms/${apiRoom.slug}`, { token: voters[0] });
  check(r.data.votes.net === 9 && r.data.my_vote === 1, 'profile endpoint includes votes and my_vote', r.data);
  for (const t of voters) await api('POST', voteUrl, { token: t, body: { value: 0 } });
  r = await api('POST', '/api/v1/rooms', { token: key, body: { name: 'Vote Draft' } });
  const draftRoom = r.data;
  r = await api('POST', `/api/rooms/${draftRoom.slug}/vote`, { token: tommyTok, body: { value: 1 } });
  check(r.status === 404, 'voting on a non-approved room is rejected', r.data);
  r = await api('POST', '/api/rooms/nope-nothing/vote', { token: tommyTok, body: { value: 1 } });
  check(r.status === 404, 'voting on an unknown room is rejected');
  await api('DELETE', `/api/v1/rooms/${draftRoom.id}`, { token: key });

  // ---------- reject flow on a new room ----------
  r = await api('POST', '/api/v1/rooms', { token: key, body: { name: 'Second Try' } });
  const second = r.data;
  await api('POST', `/api/v1/rooms/${second.id}/checkout`, { token: key, body: { card_number: '4242424242424242' } });
  await api('POST', `/api/v1/rooms/${second.id}/submit`, { token: key });
  r = await api('POST', `/api/admin/rooms/${second.id}/reject`, { token: adminTok, body: { note: 'Add props' } });
  check(r.data.status === 'rejected' && r.data.review_note === 'Add props', 'reject submitted room');
  r = await api('PATCH', `/api/v1/rooms/${second.id}`, { token: key, body: { props: [{ type: 'plant', x: 1, z: 1 }] } });
  check(r.status === 200 && r.data.status === 'draft', 'PATCH rejected room -> back to draft');
  r = await api('DELETE', `/api/v1/rooms/${second.id}`, { token: key });
  check(r.status === 200, 'owner deletes non-approved room');
  r = await api('DELETE', `/api/v1/rooms/${apiRoom.id}`, { token: key });
  check(r.status === 409, 'owner cannot delete approved room');

  // ---------- keys ----------
  const keys = (await api('GET', '/api/me', { token: tommyTok })).data.keys;
  r = await api('DELETE', `/api/keys/${keys[0].id}`, { token: tommyTok });
  check(r.status === 200, 'delete API key');
  r = await api('GET', '/api/v1/rooms', { token: key });
  check(r.status === 401, 'deleted key no longer works');

  // ---------- WebSocket presence ----------
  const wsUrl = BASE.replace('http', 'ws') + '/ws';
  const open = (url) => new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const inbox = [];
    ws.on('message', (d) => inbox.push(JSON.parse(d.toString())));
    ws.on('open', () => resolve({ ws, inbox }));
    ws.on('error', reject);
  });
  const waitFor = async (inbox, pred, ms = 2000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { const m = inbox.find(pred); if (m) return m; await sleep(20); }
    return null;
  };
  const A = await open(wsUrl);
  A.ws.send(JSON.stringify({ t: 'hello', n: 'Ana', c: '#F2C06B', k: 'k1', sk: 2, b: 1 }));
  const wA = await waitFor(A.inbox, (m) => m.t === 'welcome');
  check(!!wA && wA.id && Array.isArray(wA.chat), 'ws: welcome with id + chat history');
  const B = await open(wsUrl);
  B.ws.send(JSON.stringify({ t: 'hello', n: 'Ben', c: '#72C6BD' }));
  const peersB = await waitFor(B.inbox, (m) => m.t === 'peers');
  check(!!peersB && peersB.list.some((p) => p.id === wA.id && p.n === 'Ana'), 'ws: peers list on join');
  check(!!(await waitFor(A.inbox, (m) => m.t === 'join' && m.n === 'Ben')), 'ws: join broadcast to others');
  A.ws.send(JSON.stringify({ t: 'pos', x: 3.5, z: -2, y: 0, f: 1, ry: 1.57, mv: 1 }));
  const st = await waitFor(B.inbox, (m) => m.t === 'state' && m.id === wA.id);
  check(!!st && st.x === 3.5 && st.z === -2 && st.n === 'Ana', 'ws: pos round trip as state');
  A.ws.send(JSON.stringify({ t: 'chat', text: 'hello tribe' }));
  const ch = await waitFor(B.inbox, (m) => m.t === 'chat');
  check(!!ch && ch.text === 'hello tribe' && ch.n === 'Ana' && ch.id === wA.id && ch.at, 'ws: chat round trip');
  A.ws.send(JSON.stringify({ t: 'chat', text: 'spam' }));
  await sleep(200);
  check(!B.inbox.some((m) => m.t === 'chat' && m.text === 'spam'), 'ws: chat rate limit (1/s)');
  const C = await open(wsUrl);
  C.ws.send(JSON.stringify({ t: 'hello', n: 'Cy' }));
  const wC = await waitFor(C.inbox, (m) => m.t === 'welcome');
  check(wC?.chat?.some((l) => l.text === 'hello tribe'), 'ws: chat history in welcome');
  A.ws.close();
  check(!!(await waitFor(B.inbox, (m) => m.t === 'leave' && m.id === wA.id)), 'ws: leave broadcast');
  B.ws.close(); C.ws.close();

  // ---------- station store, wardrobe and ID cards ----------
  r = await api('POST', '/api/join', { body: { name: 'Shopper', email: 'shopper@example.com' } });
  const shopTok = r.data.token, shopId = r.data.member.id;
  r = await api('GET', '/api/store', { token: shopTok });
  check(r.status === 200 && r.data.items.some((i) => i.id === 'h_cap') && r.data.items.some((i) => i.brand && i.slot === 'badge')
    && r.data.owned.includes('a_lanyard') && r.data.wallet.balance === 200, 'store lists items, brand drops, free items and the wallet', r.data.wallet);
  const brandBadge = r.data.items.find((i) => i.brand && i.slot === 'badge');
  r = await api('POST', '/api/store/h_halo/buy', { token: shopTok });
  check(r.status === 402 && r.data.error === 'not_enough_credits', 'store: cannot buy beyond your credits');
  r = await api('POST', '/api/store/o_crimson/buy', { token: shopTok });
  check(r.status === 200 && r.data.wallet.balance === 120 && r.data.wallet.spent_store === 80, 'store: buying spends credits', r.data.wallet);
  r = await api('POST', '/api/store/o_crimson/buy', { token: shopTok });
  check(r.status === 409, 'store: cannot buy the same item twice');
  r = await api('POST', `/api/store/${brandBadge.id}/buy`, { token: shopTok });
  check(r.status === 200 && r.data.owned.includes(brandBadge.id), 'store: brand drop can be bought');
  r = await api('PUT', '/api/me/look', { token: shopTok, body: { look: { outfit: 'o_crimson', hat: 'h_top', acc: '', badge: '' } } });
  check(r.status === 403 && r.data.error === 'not_owned', 'look: cannot wear what you do not own');
  r = await api('PUT', '/api/me/look', { token: shopTok, body: { look: { outfit: 'h_cap' } } });
  check(r.status === 400, 'look: item must fit the slot');
  r = await api('PUT', '/api/me/look', { token: shopTok, body: { look: { outfit: 'o_crimson', acc: 'a_lanyard', badge: brandBadge.id } } });
  check(r.status === 200 && r.data.code === `o_crimson||a_lanyard|${brandBadge.id}`, 'look: wear owned items', r.data);
  r = await api('GET', '/api/store', { token: shopTok });
  check(r.data.look.outfit === 'o_crimson' && r.data.look.badge === brandBadge.id, 'look is saved');
  r = await api('GET', '/api/id/' + shopId);
  check(r.status === 200 && r.data.name === 'Shopper' && r.data.tribe_id.endsWith('••••') && !('email' in r.data) && !('credits' in r.data)
    && r.data.look.startsWith('o_crimson'), 'public ID card hides private details', r.data);
  r = await api('GET', '/api/id/' + shopId, { token: shopTok });
  check(r.data.email === 'shopper@example.com' && !r.data.tribe_id.includes('•') && r.data.credits === 90, 'own ID card has the full details', r.data);
  r = await api('POST', '/api/store/h_cap/buy', { token: key });
  check(r.status === 403 || r.status === 401, 'store: API keys cannot spend credits (web session only)', r.status);

  await mcp.close();
  sseAbort.abort();
} catch (e) {
  failed++;
  console.error('  FAIL (exception)', e);
} finally {
  await cleanup();
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) {
  console.log('\n--- server log ---\n' + serverLog.slice(-4000));
  process.exit(1);
}
process.exit(0);
