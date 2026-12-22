// spin up the server on a temp DB and exercise the homes API
import { spawn } from 'node:child_process'; import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vth-')), port = 8871;
const srv = spawn(process.execPath, ['server.mjs'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dir, ADMIN_CODE: 'test-admin', PUBLIC_URL: 'http://127.0.0.1:' + port }, stdio: 'ignore' });
const B = 'http://127.0.0.1:' + port; await new Promise(r => setTimeout(r, 1500));
const j = async (p, o = {}) => { const r = await fetch(B + p, { ...o, headers: { 'content-type': 'application/json', ...(o.headers || {}) } }); return [r.status, await r.json()]; };
let ok = 0, bad = 0; const t = (c, n) => { c ? ok++ : bad++; console.log(c ? 'ok  ' : 'FAIL', n); };
const [s0, pub] = await j('/api/homes'); t(s0 === 200 && pub.homes.length === 96 && pub.wallet === null, 'public market lists 96 homes, no wallet');
const [, a] = await j('/api/join', { method: 'POST', body: JSON.stringify({ name: 'Buyer' }) }); const H = { authorization: 'Bearer ' + a.token };
const [, w] = await j('/api/homes', { headers: H }); t(w.wallet.balance === 200, 'new member has 200 credits');
const cheap = w.homes.find(h => h.price === 120), dear = w.homes.find(h => h.price === 260);
const [sb, r1] = await j(`/api/homes/${cheap.id}/buy`, { method: 'POST', headers: H }); t(sb === 200 && r1.wallet.balance === 80, 'buy a 120 home leaves 80');
const [s2] = await j(`/api/homes/${dear.id}/buy`, { method: 'POST', headers: H }); t(s2 === 402, 'cannot buy beyond balance (402)');
const [, b] = await j('/api/join', { method: 'POST', body: JSON.stringify({ name: 'Other' }) });
const [s3] = await j(`/api/homes/${cheap.id}/buy`, { method: 'POST', headers: { authorization: 'Bearer ' + b.token } }); t(s3 === 409, 'sold home cannot be bought again (409)');
const [s4] = await j(`/api/homes/${cheap.id}/buy`, { method: 'POST' }); t(s4 === 401, 'anonymous buy rejected (401)');
const [, m2] = await j('/api/homes', { headers: { authorization: 'Bearer ' + b.token } }); const h2 = m2.homes.find(h => h.id === cheap.id); t(h2.owner === 'Buyer' && !h2.mine, 'others see the owner name');
srv.kill(); console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
