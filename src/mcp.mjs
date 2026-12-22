// MCP over Streamable HTTP with stateful sessions (one McpServer + transport per session id).
import { randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { template } from './template.mjs';
import { config } from './env.mjs';
import { ApiError } from './errors.mjs';
import { getMember, publicMember, useLinkCode, memberFromKey, markConnected } from './members.mjs';
import * as rooms from './rooms.mjs';
import { signRoomToken } from './sign.mjs';

const INSTRUCTIONS = `Vibe Tribe: open a room for a business in a shared ring-shaped space station.
1) If you were not given an API key header, call link_account with the 8-character code from the member's dashboard.
2) get_room_template, then create_room_draft with fields from the template lists.
3) upload_room_image (transparent PNG, 'art' and/or 'logo'), optionally get_room_brief_pdf.
4) pay_listing_fee (simulated $10, test card 4242424242424242), then submit_for_review. An admin approves and places it.`;

const propSchema = z.object({
  type: z.enum(template.props).describe('Prop type from the template.'),
  x: z.number().describe('Local x in metres, clamped to [-7, 7].'),
  z: z.number().describe('Local z in metres, clamped to [-7, 7]. +z is the front.'),
  rot: z.number().optional().describe('Rotation in degrees.'),
  scale: z.number().optional().describe('0.5 to 2.'),
  text: z.string().max(40).optional().describe('Text for signs/screens (max 40).'),
});

const fieldShape = {
  tagline: z.string().max(90).optional(),
  description: z.string().max(600).optional(),
  url: z.string().max(300).optional().describe('https:// URL or empty.'),
  icon: z.enum(template.icons).optional(),
  colors: z.object({
    primary: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    accent: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  }).optional(),
  floor: z.enum(template.floors).optional(),
  walls: z.enum(template.walls).optional(),
  props: z.array(propSchema).max(40).optional(),
  sign: z.string().max(40).optional().describe('Text on the room sign.'),
  screen: z.string().max(40).optional().describe('Text on the main screen.'),
  story: z.string().max(1200).optional().describe('Profile: the business story.'),
  audience: z.string().max(200).optional().describe('Profile: who it is for.'),
  problem: z.string().max(300).optional().describe('Profile: the problem it solves.'),
  price: z.string().max(80).optional().describe('Profile: price, e.g. "From $9/month".'),
  location: z.string().max(80).optional().describe('Profile: where the business is based.'),
  traction: z.string().max(80).optional().describe('Profile: a user or sales count, e.g. "1,200 users".'),
  traction_date: z.string().max(10).optional().describe('Profile: the date of that count, YYYY-MM-DD.'),
  featured: z.array(z.object({ title: z.string().max(60), url: z.string().max(300).optional() })).max(4).optional().describe('Profile: up to 4 featured works.'),
  contact: z.string().max(200).optional().describe('Profile: contact email or https:// link.'),
};

const ok = (data) => ({ content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] });
const fail = (code, message) => ({ isError: true, content: [{ type: 'text', text: JSON.stringify({ error: code, message }) }] });

const NOT_LINKED = 'This MCP session is not linked to a Vibe Tribe member. Ask the member for the 8-character link code on their dashboard and call link_account {code}, or reconnect with the header Authorization: Bearer vtk_... (an API key).';

function buildServer(state) {
  const server = new McpServer(
    { name: 'vibe-tribe', version: '1.0.0' },
    { instructions: INSTRUCTIONS },
  );

  const member = () => (state.memberId ? getMember(state.memberId) : null);
  const run = (needsMember, fn) => async (args) => {
    try {
      const m = needsMember ? member() : null;
      if (needsMember && !m) return fail('not_linked', NOT_LINKED);
      return ok(await fn(args || {}, m));
    } catch (e) {
      if (e instanceof ApiError) return fail(e.code, e.message);
      console.error('[mcp]', e);
      return fail('server_error', 'Something went wrong on the server.');
    }
  };

  server.registerTool('link_account', {
    description: 'Link this MCP session to a Vibe Tribe member using the 8-character code from their dashboard.',
    inputSchema: { code: z.string().min(8).max(12).describe('Link code, e.g. K7Q2MZ9A') },
  }, run(false, ({ code }) => {
    const m = useLinkCode(code);
    if (!m) throw new ApiError(400, 'bad_link_code', 'That link code is not valid (codes change after each use). Get the current one from the dashboard.');
    state.memberId = m.id;
    return { linked: true, member: publicMember(m) };
  }));

  server.registerTool('whoami', {
    description: 'Show the linked member and their rooms.',
  }, run(true, (_a, m) => ({ member: publicMember(m), rooms: rooms.listMine(m).map((r) => ({ id: r.id, name: r.name, status: r.status })) })));

  server.registerTool('get_room_template', {
    description: 'The room template: footprint, view, palette, allowed floors/walls/props/icons, limits and rules.',
  }, run(false, () => template));

  server.registerTool('create_room_draft', {
    description: 'Create a private draft room. Only the member and admins can see it until it is approved.',
    inputSchema: { name: z.string().min(1).max(40), ...fieldShape },
  }, run(true, (args, m) => rooms.createRoom(m, args, 'mcp')));

  server.registerTool('update_room_draft', {
    description: 'Update a draft (or rejected) room. On an approved room the edits are saved as pending and need review again.',
    inputSchema: { id: z.string(), name: z.string().min(1).max(40).optional(), ...fieldShape },
  }, run(true, ({ id, ...fields }, m) => rooms.updateRoom(m, id, fields)));

  server.registerTool('list_my_rooms', {
    description: "List the linked member's rooms with status.",
  }, run(true, (_a, m) => ({ rooms: rooms.listMine(m) })));

  server.registerTool('upload_room_image', {
    description: "Upload a transparent PNG (RGBA or tRNS) as the room's 'art' (isometric picture of the room) or 'logo' (square mark). Max 4 MB, 2048 px.",
    inputSchema: {
      id: z.string(),
      kind: z.enum(['logo', 'art']),
      png_base64: z.string().describe('Base64 PNG bytes (a data: URL prefix is accepted).'),
    },
  }, run(true, ({ id, kind, png_base64 }, m) => rooms.setImage(m, id, kind, png_base64)));

  server.registerTool('get_room_brief_pdf', {
    description: "Get a signed URL (valid 1 hour) to the room's art-sheet PDF.",
    inputSchema: { id: z.string() },
  }, run(true, ({ id }, m) => {
    rooms.getRoomFor(m, id);
    const url = `${config.PUBLIC_URL}/api/v1/rooms/${encodeURIComponent(id)}/brief.pdf?t=${signRoomToken(id)}`;
    return { url, expires_in_s: 3600 };
  }));

  server.registerTool('pay_listing_fee', {
    description: 'Simulated $10 listing payment. Only the test card 4242424242424242 succeeds; nothing is charged.',
    inputSchema: { id: z.string(), card_number: z.string() },
  }, run(true, ({ id, card_number }, m) => {
    const r = rooms.checkout(m, id, card_number);
    return { receipt: r.receipt, already_paid: r.already_paid, room: { id: r.room.id, status: r.room.status, paid: r.room.paid } };
  }));

  server.registerTool('submit_for_review', {
    description: 'Submit a paid room (or pending edits on an approved room) for admin review.',
    inputSchema: { id: z.string() },
  }, run(true, ({ id }, m) => rooms.submitRoom(m, id)));

  return server;
}

const sessions = new Map(); // sessionId -> { transport, server, state, lastSeen }

function keyFromHeader(req) {
  const m = /^Bearer\s+(vtk_\S+)/i.exec(req.headers.authorization || '');
  return m ? m[1] : null;
}

// Links a session from an API-key header (first call that uses it connects the member via "mcp").
function linkFromKey(req, state) {
  const key = keyFromHeader(req);
  if (!key || state.memberId) return true;
  const m = memberFromKey(key);
  if (!m) return false;
  markConnected(m.id, 'mcp');
  state.memberId = m.id;
  return true;
}

function rpcError(res, status, message) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }));
}

export async function handleMcp(req, res, body) {
  const sid = req.headers['mcp-session-id'];
  let entry = sid ? sessions.get(sid) : null;

  if (!entry) {
    if (sid) return rpcError(res, 404, 'Session not found. Start a new MCP session.');
    if (req.method !== 'POST' || !isInitializeRequest(body))
      return rpcError(res, 400, 'Bad request: no valid session id. Send an initialize request first.');
    const state = { memberId: null };
    if (!linkFromKey(req, state)) return rpcError(res, 401, 'Invalid API key.');
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (id) => { sessions.set(id, entry); },
    });
    const server = buildServer(state);
    entry = { transport, server, state, lastSeen: Date.now() };
    transport.onclose = () => { if (transport.sessionId) sessions.delete(transport.sessionId); };
    await server.connect(transport);
  } else {
    entry.lastSeen = Date.now();
    if (!linkFromKey(req, entry.state)) return rpcError(res, 401, 'Invalid API key.');
  }
  await entry.transport.handleRequest(req, res, body);
}

// Drop sessions idle for more than 2 hours.
setInterval(() => {
  const cutoff = Date.now() - 2 * 3600_000;
  for (const [id, e] of sessions) {
    if (e.lastSeen < cutoff) {
      sessions.delete(id);
      e.transport.close().catch(() => {});
    }
  }
}, 10 * 60_000).unref();

export function mcpSessionCount() {
  return sessions.size;
}
