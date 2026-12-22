// Run against an existing server: node tests/judge_check.mjs http://127.0.0.1:8800
// Creates a fresh member, three rooms, and an admin session. Leaves one room approved.
// For loopback only, ADMIN_CODE falls back to the project's .env (read-only).
// For a remote server, supply its ADMIN_CODE in the environment privately.
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import { parseEnv } from 'node:util';
import { crc32, deflateSync } from 'node:zlib';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const TIMEOUT = 15_000;
const secrets = new Set();
let passed = 0;
let failed = 0;

function need(condition, message) {
  if (!condition) throw new Error(message);
}

function remember(value) {
  if (typeof value === 'string' && value) secrets.add(value);
  return value;
}

function safeError(error) {
  let message = String(error?.message || error);
  for (const secret of secrets) message = message.replaceAll(secret, '[redacted]');
  return message.replace(/\b(?:vts|vtk)_[\w-]+\b/g, '[redacted]')
    .replace(/([?&]t=)[^\s"<>]+/g, '$1[redacted]')
    .replace(/[\r\n\x00-\x1f\x7f]+/g, ' ').slice(0, 500);
}

async function check(label, run) {
  try {
    const detail = await run();
    console.log(`PASS ${label}${detail ? `: ${detail}` : ''}`);
    passed++;
    return true;
  } catch (error) {
    console.log(`FAIL ${label}: ${safeError(error)}`);
    failed++;
    return false;
  }
}

function makeTransparentPng() {
  const size = 8;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const offset = y * (size * 4 + 1) + 1 + x * 4;
      raw.set([242, 192, 107, (x + y) % 2 ? 255 : 0], offset);
    }
  }
  const chunk = (type, bytes) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(bytes.length);
    const content = Buffer.concat([Buffer.from(type, 'ascii'), bytes]);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(content));
    return Buffer.concat([length, content, checksum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6; // RGBA, with both fully transparent and opaque pixels above.
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function main() {
  const base = new URL(process.argv[2] || 'http://127.0.0.1:8800');
  need(['http:', 'https:'].includes(base.protocol), 'Base URL must use HTTP or HTTPS.');
  need(!base.username && !base.password && !base.search && !base.hash,
    'Base URL must not contain credentials, a query, or a fragment.');
  need(base.pathname === '/', 'Base URL must be the server origin, without a path.');
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
  let adminCode = process.env.ADMIN_CODE;
  if (!adminCode && loopback) {
    try {
      adminCode = parseEnv(fs.readFileSync(new URL('../.env', import.meta.url), 'utf8')).ADMIN_CODE;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  remember(adminCode);

  const tag = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;
  const drafts = new Map();
  const png = makeTransparentPng();
  let session;
  let member;
  let me;
  let apiKey;
  let mcp;
  let transport;

  async function request(method, route, { token, body, raw, headers = {}, status = 200, publicPdf = false } = {}) {
    const url = new URL(route, base);
    need(['http:', 'https:'].includes(url.protocol) && !url.username && !url.password,
      'Response URL must use HTTP(S) without embedded credentials.');
    const advertisedOrigin = publicPdf ? new URL(me.mcp_url).origin : base.origin;
    need(url.origin === base.origin || (publicPdf && !token && url.origin === advertisedOrigin),
      `Refusing an unexpected response URL origin: ${url.origin}.`);
    const h = { ...headers };
    if (token) h.Authorization = `Bearer ${token}`;
    let payload = raw;
    if (body !== undefined) {
      h['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const response = await fetch(url, {
      method, headers: h, body: payload, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT),
    });
    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    need(response.status === status,
      `${method} ${url.origin}${url.pathname}: expected HTTP ${status}, got ${response.status}` +
      (data?.error ? ` (${data.error}${data.message ? `: ${data.message}` : ''})` : ''));
    return { data, headers: response.headers };
  }

  async function callTool(name, args = {}) {
    need(mcp, 'MCP connection is unavailable.');
    const result = await mcp.callTool({ name, arguments: args }, undefined, { timeout: TIMEOUT });
    const text = result.content?.find(item => item.type === 'text')?.text;
    let data;
    try { data = JSON.parse(text); } catch { throw new Error(`MCP ${name}: expected a JSON text result.`); }
    need(!result.isError, `MCP ${name}: ${data.error || 'tool_error'}${data.message ? `: ${data.message}` : ''}`);
    return data;
  }

  async function privateRoom(room, expectedStatus = 'draft') {
    const { data: world } = await request('GET', '/api/world');
    need(Array.isArray(world.rooms), '/api/world did not return rooms.');
    need(!world.rooms.some(item => item.id === room.id || item.slug === room.slug),
      `${room.name} leaked into /api/world before approval.`);
    await request('GET', `/api/rooms/${encodeURIComponent(room.slug)}`, { status: 404 });
    const { data: own } = await request('GET', `/api/v1/rooms/${room.id}`, { token: session });
    need(own.id === room.id && own.status === expectedStatus, `${room.name}: owner cannot see the expected ${expectedStatus}.`);
  }

  async function recordDraft(label, room, via) {
    need(room?.id && room.slug && room.status === 'draft' && room.via === via,
      `${label}: expected a draft with id, slug and via=${via}.`);
    need(room.owner?.id === member.id, `${label}: draft belongs to a different member.`);
    need(![...drafts.values()].some(item => item.id === room.id), `${label}: did not create a distinct draft.`);
    drafts.set(label, room);
    await privateRoom(room);
  }

  async function pdf(route, token, publicPdf = false) {
    const { data, headers } = await request('GET', route, { token, publicPdf });
    need(headers.get('content-type')?.startsWith('application/pdf'), 'PDF response has the wrong Content-Type.');
    need(Buffer.isBuffer(data) && data.subarray(0, 4).toString('ascii') === '%PDF', 'PDF response is missing its %PDF header.');
    return data.length;
  }

  console.log(`Judge check: ${base.origin}`);
  console.log('Creates three test rooms; one is approved and two remain private. Payments are simulated.');
  try {
    await check('Membership', async () => {
      const { data } = await request('POST', '/api/join', { body: { name: `Judge ${tag}` } });
      session = remember(data.token);
      member = data.member;
      need(session?.startsWith('vts_') && member?.id && member.is_admin === false, 'Join did not return a regular member session.');
      me = (await request('GET', '/api/me', { token: session })).data;
      remember(me.link_code);
      need(me.locked === true && me.member.connected_at === null && me.rooms?.length === 0,
        'Fresh member should have no rooms and remain locked until an agent connects.');
      need(/^[A-Z2-9]{8}$/.test(me.link_code), 'Dashboard did not return an eight-character link code.');
      return 'fresh, simulated free membership';
    });

    await check('MCP route', async () => {
      need(me?.link_code, 'Membership did not provide a link code.');
      mcp = new Client({ name: 'vibe-tribe-judge-check', version: '1.0.0' });
      transport = new StreamableHTTPClientTransport(new URL('/mcp', base), {
        fetch: (url, init = {}) => {
          // Bound POSTs, including notifications/initialized, but keep the SSE stream open.
          const signal = init.method === 'GET' ? init.signal : AbortSignal.any([
            ...(init.signal ? [init.signal] : []), AbortSignal.timeout(TIMEOUT),
          ]);
          return fetch(url, { ...init, signal, redirect: 'error' });
        },
      });
      await mcp.connect(transport, { timeout: TIMEOUT });
      need(transport.sessionId, 'MCP did not establish a Streamable HTTP session.');
      const linked = await callTool('link_account', { code: me.link_code });
      need(linked.linked && linked.member?.id === member.id, 'Link code did not connect this member.');
      const template = await callTool('get_room_template');
      need(template.footprint?.size_m === 16, 'MCP room template is missing its 16 m footprint.');
      const room = await callTool('create_room_draft', { name: `Judge MCP ${tag}` });
      await recordDraft('MCP', room, 'mcp');
      return 'link code connected; private draft created';
    });

    await check('API-key route', async () => {
      need(session, 'Membership did not provide a session.');
      apiKey = remember((await request('POST', '/api/keys', { token: session })).data.key);
      need(apiKey?.startsWith('vtk_'), 'Key creation did not return an API key.');
      const { data: room } = await request('POST', '/api/v1/rooms', {
        token: apiKey, status: 201, body: { name: `Judge API ${tag}` },
      });
      await recordDraft('API', room, 'api');
      return 'API key created; authenticated POST created a private draft';
    });

    await check('PDF download', async () => {
      const genericBytes = await pdf('/api/brief.pdf');
      const room = drafts.get('MCP') || drafts.get('API');
      need(room, 'No room draft is available for a room brief.');
      const roomBytes = await pdf(`/api/v1/rooms/${room.id}/brief.pdf`, session);
      need(drafts.has('MCP'), 'MCP draft is unavailable for the signed PDF link check.');
      const signed = await callTool('get_room_brief_pdf', { id: drafts.get('MCP').id });
      const signedUrl = new URL(signed.url);
      remember(signedUrl.searchParams.get('t'));
      need(signedUrl.searchParams.has('t'), 'MCP PDF link is missing its signed token.');
      need(signedUrl.pathname === `/api/v1/rooms/${drafts.get('MCP').id}/brief.pdf`, 'MCP PDF link points to the wrong room.');
      // Use the returned URL unchanged: a stale PUBLIC_URL must fail, not be hidden.
      // Follow the advertised public origin without sending a member or API credential.
      try { await pdf(signedUrl.href, undefined, true); }
      catch (error) { throw new Error(`Signed PDF at ${signedUrl.origin}${signedUrl.pathname}: ${safeError(error)}`); }
      return `generic (${genericBytes} bytes), room brief (${roomBytes} bytes), and signed MCP link have %PDF headers`;
    });

    await check('Transparent PNG route', async () => {
      need(session, 'Membership did not provide a session.');
      // This is the dashboard's PDF + image build route; downloading a PDF alone creates no room.
      const { data: room } = await request('POST', '/api/pdf-route', {
        token: session, status: 201,
        body: { name: `Judge PNG ${tag}`, png_base64: png.toString('base64') },
      });
      await recordDraft('PDF + PNG', room, 'pdf');
      need(typeof room.art === 'string' && /^\/uploads\/[a-f0-9]{24}\.png$/.test(room.art), 'PNG draft has no stored art.');
      const { data, headers } = await request('GET', room.art);
      need(headers.get('content-type')?.startsWith('image/png') && Buffer.isBuffer(data) && data.equals(png),
        'Stored PNG does not match the generated transparent RGBA image.');
      return 'generated 8x8 RGBA PNG uploaded; private PDF + image draft created';
    });

    await check('Draft privacy', async () => {
      need(drafts.size === 3, `Expected all three route drafts; found ${drafts.size}.`);
      for (const room of drafts.values()) await privateRoom(room);
      return 'all three drafts absent from /api/world and anonymous profiles; owner can read them';
    });

    const paid = await check('Simulated $10 listing payment', async () => {
      const room = drafts.get('API');
      need(room && apiKey, 'API draft or API key is unavailable.');
      const { data } = await request('POST', `/api/v1/rooms/${room.id}/checkout`, {
        token: apiKey, body: { card_number: '4242424242424242' },
      });
      need(data.receipt?.amount_cents === 1000 && data.receipt.currency === 'usd' && data.receipt.simulated === true && data.room?.paid === true,
        'Checkout did not return a simulated USD 10 receipt and paid room.');
      const submitted = (await request('POST', `/api/v1/rooms/${room.id}/submit`, { token: apiKey })).data;
      need(submitted.status === 'submitted', 'Paid draft was not submitted for review.');
      await privateRoom(room, 'submitted');
      return 'test-card checkout and review submission; submitted room remains private';
    });

    await check('Admin approval', async () => {
      need(paid, 'Listing checkout/submission failed.');
      need(adminCode, 'Set ADMIN_CODE privately (or use the local project .env on loopback) to verify approval.');
      const { data: admin } = await request('POST', '/api/join', {
        body: { name: `Judge admin ${tag}`, admin_code: adminCode },
      });
      const adminToken = remember(admin.token);
      need(admin.member?.is_admin === true && adminToken?.startsWith('vts_'), 'Admin join did not grant admin test access.');
      const room = drafts.get('API');
      const queue = (await request('GET', '/api/admin/rooms?status=submitted', { token: adminToken })).data;
      need(queue.rooms?.some(item => item.id === room.id), 'Submitted draft is missing from the admin queue.');
      const approved = (await request('POST', `/api/admin/rooms/${room.id}/approve`, { token: adminToken, body: {} })).data;
      need(approved.status === 'approved' && approved.cell, 'Admin approval did not place the room.');
      const world = (await request('GET', '/api/world')).data;
      need(world.rooms?.some(item => item.id === room.id && item.status === 'approved'), 'Approved room is missing from /api/world.');
      const profile = (await request('GET', `/api/rooms/${room.slug}`)).data;
      need(profile.id === room.id && profile.status === 'approved', 'Approved profile is not public.');
      for (const [label, other] of drafts) if (label !== 'API') await privateRoom(other);
      return `approved room is public at /r/${room.slug}; other drafts stay private`;
    });
  } finally {
    if (mcp) {
      try { await mcp.close(); }
      catch (error) { failed++; console.log(`FAIL MCP connection close: ${safeError(error)}`); }
    }
  }
}

try { await main(); }
catch (error) { failed++; console.log(`FAIL Setup: ${safeError(error)}`); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
