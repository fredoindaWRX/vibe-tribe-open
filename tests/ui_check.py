import time, json, urllib.request, urllib.error, re, pathlib, zlib, struct, sys
from playwright.sync_api import sync_playwright
OUT = pathlib.Path(__file__).parent / 'ui_shots'; OUT.mkdir(exist_ok=True)
ADMIN = re.search(r'ADMIN_CODE=(\S+)', (pathlib.Path(__file__).parent.parent / '.env').read_text()).group(1)
B = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8800'
res = []
def ok(c, name, extra=''):
    res.append((bool(c), name)); print(('PASS ' if c else 'FAIL ') + name, '' if c else str(extra)[:300], flush=True)
def call(path, token=None, body=None, method=None):
    h = {'Content-Type': 'application/json'}
    if token: h['Authorization'] = 'Bearer ' + token
    r = urllib.request.Request(B + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method=method or ('POST' if body is not None else 'GET'))
    try:
        with urllib.request.urlopen(r) as f: return f.status, json.loads(f.read() or b'{}')
    except urllib.error.HTTPError as e:
        try: return e.code, json.loads(e.read() or b'{}')
        except Exception: return e.code, {}
def png_rgba(w=64, h=48):
    raw = b''.join(b'\x00' + b''.join(bytes([200, 120, 60, 0 if (x < 8 or y < 8) else 255]) for x in range(w)) for y in range(h))
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw)) + ch(b'IEND', b'')
P = OUT / 'test_art.png'; P.write_bytes(png_rgba())
logs = []
st, w0 = call('/api/world'); ok(st == 200 and len(w0['rooms']) >= 10, f'world loads ({len(w0["rooms"])} rooms, {len(w0.get("open_slots", []))} open lots)')
ids = {}; atok = None
with sync_playwright() as p:
    b = p.chromium.launch(channel='msedge', headless=True, args=['--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU', '--use-angle=d3d11'])
    try:
        pg = b.new_page(viewport={'width': 1600, 'height': 900})
        pg.on('pageerror', lambda e: logs.append('pageerror ' + str(e)))
        pg.on('console', lambda m: logs.append('console ' + m.text) if m.type == 'error' else None)
        pg.goto(B + '/'); pg.wait_for_function('window.__vt', timeout=120000); time.sleep(6)
        ok(pg.evaluate('document.scrollingElement.scrollHeight <= innerHeight + 1'), 'page never scrolls')
        ok(pg.evaluate('__vt.world.rooms().length') >= 10, 'rooms rendered on map')
        pg.click('.lbl:not(.center)'); time.sleep(1.5)
        ok(pg.is_visible('#profile'), 'room label opens its profile')
        pg.click('#pClose'); time.sleep(.8)
        f = pg.evaluate("(()=>{const w=__vt.world,f=w.mainframes().find(m=>m.slug==='novafront')||w.mainframes()[0];w.focus(f.slug);return f})()"); time.sleep(2.5)
        pg.evaluate("document.getElementById('labels').style.display='none'")
        xy = pg.evaluate(f"__vt.world.project({f['x']}, 1.6, {f['z']})"); pg.mouse.click(xy[0], xy[1]); time.sleep(1.5)
        pg.evaluate("document.getElementById('labels').style.display=''")
        ok(pg.is_visible('#profile') and pg.inner_text('#pName') != '', 'room profile opens: ' + pg.inner_text('#pName'))
        ok('/r/' in pg.url, 'profile has its own share URL ' + pg.url)
        pg.click('#pClose'); time.sleep(.5)
        pg.click('#openDash'); pg.fill('input[name=name]', 'QA Owl'); pg.click('#joinForm button[type=submit]'); time.sleep(1.5)
        tok = pg.evaluate("localStorage.getItem('vt.token')")
        if pg.locator('#tabs button[data-t=build]').count(): pg.click('#tabs button[data-t=build]'); time.sleep(.6)
        ok(pg.locator('#pdfForm.locked').count() == 1, 'PDF + PNG route locked before an agent connects')
        st, r = call('/api/v1/rooms', tok, {'name': 'x'}); ok(st in (401, 403), f'API blocked before connecting ({st})')
        pg.click('#tabs button[data-t=connect]'); time.sleep(.8)
        st, me = call('/api/me', tok); ok(st == 200 and me.get('link_code') and me['link_code'] in pg.inner_text('#tabBody'), 'MCP link code shown in dashboard')
        H = {'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream'}
        req = urllib.request.Request(B + '/mcp', data=json.dumps({'jsonrpc': '2.0', 'id': 1, 'method': 'initialize', 'params': {'protocolVersion': '2025-03-26', 'capabilities': {}, 'clientInfo': {'name': 'qa', 'version': '1'}}}).encode(), headers=H)
        with urllib.request.urlopen(req) as f: sid = f.headers.get('Mcp-Session-Id'); body = f.read().decode()
        ok(sid and 'serverInfo' in body, 'MCP initialize works')
        H2 = dict(H, **{'Mcp-Session-Id': sid, 'mcp-protocol-version': '2025-03-26'})
        try: urllib.request.urlopen(urllib.request.Request(B + '/mcp', data=json.dumps({'jsonrpc': '2.0', 'method': 'notifications/initialized'}).encode(), headers=H2))
        except urllib.error.HTTPError: pass
        def mcp(method, params, i):
            rq = urllib.request.Request(B + '/mcp', data=json.dumps({'jsonrpc': '2.0', 'id': i, 'method': method, 'params': params}).encode(), headers=H2)
            with urllib.request.urlopen(rq) as f: t = f.read().decode()
            m = re.search(r'data: (\{.*\})', t); return json.loads(m.group(1) if m else t)
        r = mcp('tools/call', {'name': 'link_account', 'arguments': {'code': me['link_code']}}, 2); ok(not r['result'].get('isError'), 'MCP link_account with dashboard code', r)
        r = mcp('tools/call', {'name': 'create_room_draft', 'arguments': {'name': 'QA Mcp Hall', 'tagline': 'Made by an agent over MCP', 'icon': 'book', 'colors': {'primary': '#7a3fa0', 'accent': '#72C6BD'}, 'props': [{'type': 'desk', 'x': 2, 'z': 1}, {'type': 'office_chair', 'x': 2, 'z': 2.6, 'rot': 180}, {'type': 'sofa', 'x': -3, 'z': 4}]}}, 3)
        mroom = json.loads(r['result']['content'][0]['text']); ok(mroom.get('status') == 'draft' and mroom.get('via') == 'mcp', 'MCP route makes a private draft', mroom)
        st, _ = call('/api/rooms/' + str(mroom.get('slug'))); ok(st == 404, f'draft is private ({st})')
        time.sleep(3.5)
        pg.click('#tabs button[data-t=connect]'); time.sleep(.6); pg.click('#mkKey'); time.sleep(1.2)
        key = pg.locator('code:text-matches("^vtk_")').first.inner_text(); ok(key.startswith('vtk_'), 'API key created in dashboard')
        st, r = call('/api/v1/rooms', key, {'name': 'QA Key Studio', 'tagline': 'Made with an API key', 'icon': 'spark', 'colors': {'primary': '#2f6a3a', 'accent': '#F2C06B'}, 'props': [{'type': 'desk', 'x': 2, 'z': 1}, {'type': 'laptop', 'x': 2, 'z': 1}, {'type': 'office_chair', 'x': 2, 'z': 2.6, 'rot': 180}]})
        kroom = r.get('room', r); ok(st in (200, 201) and kroom.get('status') == 'draft', 'API-key route makes a private draft', r)
        pg.click('#tabs button[data-t=build]'); time.sleep(.8)
        ok(pg.locator('#pdfForm.locked').count() == 0, 'PDF + PNG route unlocked after connecting')
        ok(urllib.request.urlopen(B + '/api/brief.pdf').status == 200, 'art-sheet PDF downloads')
        pg.fill('#pdfForm input[name=name]', 'QA Art Room'); pg.fill('#pdfForm input[name=tagline]', 'Made from the PDF and a PNG')
        pg.set_input_files('#png', str(P)); time.sleep(1.2)
        ok('Transparent PNG' in pg.inner_text('#dropTxt'), 'transparent PNG accepted in browser', pg.inner_text('#dropTxt'))
        pg.click('#pdfGo'); time.sleep(2)
        st, me = call('/api/me', tok); rooms = {r['name']: r for r in me.get('rooms', [])}
        ok('QA Art Room' in rooms and rooms['QA Art Room']['status'] == 'draft', 'PDF + PNG route makes a private draft', list(rooms))
        pg.click('#tabs button[data-t=rooms]'); time.sleep(1)
        for nm in ['QA Mcp Hall', 'QA Key Studio', 'QA Art Room']:
            if nm not in rooms: ok(False, 'room listed ' + nm); continue
            rid = rooms[nm]['id']
            pg.click(f'[data-pay="{rid}"]'); time.sleep(.5); pg.click(f'[data-payform="{rid}"] button[type=submit]'); time.sleep(1.2)
            pg.click(f'[data-submit="{rid}"]'); time.sleep(1.2)
        pg.screenshot(path=str(OUT / 'a_rooms.png'))
        st, me = call('/api/me', tok); sub = [r for r in me['rooms'] if r['name'].startswith('QA ')]
        ids = {r['name']: r['id'] for r in sub}
        ok(len(sub) == 3 and all(r['status'] == 'submitted' for r in sub), '$10 paid (simulated) and submitted: ' + ', '.join(r['status'] for r in sub), json.dumps(sub)[:400])
        ad = b.new_page(viewport={'width': 1600, 'height': 900}); ad.on('pageerror', lambda e: logs.append('admin pageerror ' + str(e)))
        ad.goto(B + '/'); ad.wait_for_function('window.__vt', timeout=120000); time.sleep(5)
        ad.click('#openDash'); ad.fill('input[name=name]', 'QA Judge'); ad.click('#joinForm summary'); ad.fill('input[name=admin_code]', ADMIN); ad.click('#joinForm button[type=submit]'); time.sleep(2.5)
        atok = ad.evaluate("localStorage.getItem('vt.token')")
        ad.click(f'[data-place="{ids["QA Key Studio"]}"]'); time.sleep(2); ad.screenshot(path=str(OUT / 'd_place.png')); ad.click('#placeAuto'); time.sleep(3)
        for nm in ['QA Mcp Hall', 'QA Art Room']:
            st, r = call(f'/api/admin/rooms/{ids[nm]}/approve', atok, {}); ok(st == 200, 'admin approves ' + nm, r)
        time.sleep(2)
        st, w1 = call('/api/world'); names = {r['name'] for r in w1['rooms']}
        ok(all(n in names for n in ids), 'approved rooms are public on the map', names)
        cells = {(r['cell']['x'], r['cell']['z']) for r in w1['rooms']} | {(-1, -1), (-1, 0), (0, -1), (0, 0)}
        ok(all(any((r['cell']['x'] + dx, r['cell']['z'] + dz) in cells for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1))) for r in w1['rooms']), 'every room shares an edge with the plaza or a neighbour')
        ok(pg.evaluate("__vt.world.rooms().filter(r=>r.name.startsWith('QA ')).length") == 3, 'owner browser got the new rooms live (SSE)')
        pg.screenshot(path=str(OUT / 'e_owner_map.png'))
        kid = ids['QA Key Studio']
        st, r = call(f'/api/v1/rooms/{kid}', key, {'name': 'QA Key Studio v2', 'tagline': 'Edited'}, 'PATCH'); ok(st == 200, f'owner edits approved room ({st})', r)
        st, r = call(f'/api/v1/rooms/{kid}/submit', key, {}); print('  edit submit', st, str(r)[:160])
        st, w2 = call('/api/world'); ok(any(r['name'] == 'QA Key Studio' for r in w2['rooms']) and not any(r['name'] == 'QA Key Studio v2' for r in w2['rooms']), 'visitors still see last approved version')
        st, r = call(f'/api/admin/rooms/{kid}/approve', atok, {}); time.sleep(1.5)
        st, w3 = call('/api/world'); ok(any(r['name'] == 'QA Key Studio v2' for r in w3['rooms']), 'edit goes live after admin review', r)
        slug = next((r['slug'] for r in w3['rooms'] if r['name'].startswith('QA Key Studio')), None)
        ph = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page()
        ph.on('pageerror', lambda e: logs.append('phone pageerror ' + str(e)))
        ph.goto(B + '/r/' + slug); ph.wait_for_function('window.__vt', timeout=120000); time.sleep(6)
        ok(ph.is_visible('#profile') and 'QA Key Studio' in ph.inner_text('#pName'), 'share link opens the profile on a phone')
        ph.screenshot(path=str(OUT / 'b_phone_share.png'))
        ph.click('#pActions [data-a=walk]'); time.sleep(5)
        ok(ph.evaluate('__vt.walk.active'), 'walk to this room from its profile (phone)')
        ph.screenshot(path=str(OUT / 'c_phone_walk.png'))
        ok(ph.evaluate('__vt.world.cityCells().size') == len(w3['rooms']) + 4 + len(w3['open_slots']) and ph.evaluate('__vt.world.walkCells().size') > 300, 'rooms, plaza, lots and the whole ring band are walkable')
        pg.keyboard.press('Escape'); ad.keyboard.press('Escape'); time.sleep(.4); pg.click('#chatBtn'); time.sleep(.4)
        if ad.is_hidden('#chat'): ad.click('#chatBtn')
        pg.fill('#chatIn', 'qa hello'); pg.press('#chatIn', 'Enter'); time.sleep(1.5)
        ok('qa hello' in ad.inner_text('#log'), 'chat reaches other browsers')
        ok(int(re.search(r'\d+', pg.inner_text('#active')).group()) >= 3, 'presence count: ' + pg.inner_text('#active'))
    finally:
        if atok is None:
            st, j = call('/api/join', None, {'name': 'QA Cleanup', 'admin_code': ADMIN}); atok = j.get('token')
        st, al = call('/api/admin/rooms?status=all', atok)
        for r in (al.get('rooms') or []):
            if str(r.get('name', '')).startswith('QA '): ids[r['name']] = r['id']
        ids = {i: nm for nm, i in ids.items()}; ids = {nm: i for i, nm in ids.items()}
        for nm, i in ids.items(): st, _ = call(f'/api/admin/rooms/{i}', atok, None, 'DELETE'); ok(st == 200, 'cleanup ' + nm)
        time.sleep(1.5); st, w4 = call('/api/world'); ok(len(w4['rooms']) == len(w0['rooms']), 'map back to the original rooms')
        for l in logs[:20]: print('LOG', l[:240])
        b.close()
print(f"\n{sum(1 for c, _ in res if c)}/{len(res)} passed")
