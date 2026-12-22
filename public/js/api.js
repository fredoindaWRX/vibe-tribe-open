// Thin client for the Vibe Tribe server (see SPEC.md).
const KEY = 'vt.token';
export const session = {
  get token() { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } },
  set token(v) { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch {} },
};
export class ApiError extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }

export async function api(path, { method = 'GET', body, raw, auth = true } = {}) {
  const headers = {};
  if (auth && session.token) headers.Authorization = 'Bearer ' + session.token;
  let payload;
  if (raw) { payload = raw; headers['Content-Type'] = 'image/png'; }
  else if (body !== undefined) { payload = JSON.stringify(body); headers['Content-Type'] = 'application/json'; }
  const r = await fetch(path, { method, headers, body: payload });
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json().catch(() => ({})) : null;
  if (!r.ok) throw new ApiError(r.status, data?.error || 'http_' + r.status, data?.message || r.statusText);
  return data;
}

export function events(onWorld) {
  let es, retry = 1000;
  const open = () => {
    es = new EventSource('/api/events');
    es.addEventListener('world', e => { retry = 1000; try { onWorld(JSON.parse(e.data)); } catch {} });
    es.onerror = () => { es.close(); setTimeout(open, retry = Math.min(retry * 2, 15000)); };
  };
  open();
  return () => es && es.close();
}

export function presence(hello, on) {
  let ws, alive = true, retry = 1000, last = 0, pending = null;
  const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  const open = () => {
    ws = new WebSocket(url);
    ws.onopen = () => { retry = 1000; ws.send(JSON.stringify({ t: 'hello', ...hello() })); on({ t: 'open' }); };
    ws.onmessage = e => { try { on(JSON.parse(e.data)); } catch {} };
    ws.onclose = () => { on({ t: 'closed' }); if (alive) setTimeout(open, retry = Math.min(retry * 2, 15000)); };
  };
  open();
  const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  return {
    pos(o) { // throttled to 5/s, last value wins
      const now = performance.now(); pending = o;
      if (now - last > 200) { last = now; send({ t: 'pos', ...pending }); pending = null; }
      else setTimeout(() => { if (pending) { last = performance.now(); send({ t: 'pos', ...pending }); pending = null; } }, 210);
    },
    chat: text => send({ t: 'chat', text }),
    hello: () => send({ t: 'hello', ...hello() }),
    close() { alive = false; ws && ws.close(); },
  };
}
