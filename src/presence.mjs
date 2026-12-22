// WebSocket presence on /ws: avatars' state, positions and chat.
import { WebSocketServer } from 'ws';
import { randomCode } from './env.mjs';

const MAX_CHAT_HISTORY = 30;
const POS_MIN_MS = 100;  // <= 10/s
const CHAT_MIN_MS = 1000; // <= 1/s

// Only small primitive values are kept from client state.
function clean(v) {
  if (v === null || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : undefined;
  if (typeof v === 'string') return v.slice(0, 64);
  return undefined;
}
function pick(msg, keys) {
  const out = {};
  for (const k of keys) {
    if (!(k in msg)) continue;
    const v = clean(msg[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}
const HELLO_KEYS = ['n', 'c', 'k', 'sk', 'b', 'lk', 'u'];
const POS_KEYS = ['x', 'z', 'y', 'f', 'ry', 'mv', 'desk', 'em', 'emT'];

export function attachPresence(httpServer) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });
  const clients = new Map(); // ws -> { id, state, joined, lastPos, lastChat }
  const chat = [];

  const send = (ws, obj) => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); };
  const broadcast = (obj, except) => {
    const s = JSON.stringify(obj);
    for (const [ws, c] of clients) if (ws !== except && c.joined && ws.readyState === 1) ws.send(s);
  };

  httpServer.on('upgrade', (req, socket, head) => {
    const path = (req.url || '').split('?')[0];
    if (path !== '/ws') { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  wss.on('connection', (ws) => {
    const c = { id: 'p_' + randomCode(8, 'abcdefghijkmnopqrstuvwxyz23456789'), state: {}, joined: false, lastPos: 0, lastChat: 0, alive: true };
    clients.set(ws, c);
    ws.on('pong', () => { c.alive = true; });

    ws.on('message', (data) => {
      let msg;
      try { msg = JSON.parse(data.toString()); } catch { return; }
      if (!msg || typeof msg !== 'object') return;
      const t = Date.now();
      if (msg.t === 'hello') {
        Object.assign(c.state, pick(msg, HELLO_KEYS));
        if (typeof c.state.n === 'string') c.state.n = c.state.n.slice(0, 24) || 'Guest';
        else c.state.n = 'Guest';
        if (!c.joined) {
          c.joined = true;
          send(ws, { t: 'welcome', id: c.id, chat });
          const list = [];
          for (const [o, oc] of clients) if (o !== ws && oc.joined) list.push({ id: oc.id, ...oc.state });
          send(ws, { t: 'peers', list });
          broadcast({ t: 'join', id: c.id, ...c.state }, ws);
        } else {
          broadcast({ t: 'state', id: c.id, ...c.state }, ws);
        }
      } else if (msg.t === 'pos') {
        if (!c.joined || t - c.lastPos < POS_MIN_MS) return;
        c.lastPos = t;
        Object.assign(c.state, pick(msg, POS_KEYS));
        broadcast({ t: 'state', id: c.id, ...c.state }, ws);
      } else if (msg.t === 'chat') {
        if (!c.joined || t - c.lastChat < CHAT_MIN_MS) return;
        const text = String(msg.text ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200);
        if (!text) return;
        c.lastChat = t;
        const line = { t: 'chat', id: c.id, n: c.state.n, c: c.state.c, text, at: t };
        chat.push(line);
        if (chat.length > MAX_CHAT_HISTORY) chat.shift();
        broadcast(line); // sender included, so everyone sees the same log
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
      if (c.joined) broadcast({ t: 'leave', id: c.id });
    });
    ws.on('error', () => {});
  });

  // Drop dead sockets.
  const ping = setInterval(() => {
    for (const [ws, c] of clients) {
      if (!c.alive) { ws.terminate(); continue; }
      c.alive = false;
      try { ws.ping(); } catch { /* closed */ }
    }
  }, 30_000);
  ping.unref();

  return { count: () => clients.size, wss };
}
