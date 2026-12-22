import argparse
import json
import os
import re
from pathlib import Path
import socket
import subprocess
import tempfile
import time
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BRAVE = Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "BraveSoftware/Brave-Browser/Application/brave.exe"
BASELINE = os.environ.get("TRIBE_STARTUP_BASELINE_REV")
BROWSER = os.environ.get("TRIBE_BROWSER") or (str(BRAVE) if BRAVE.is_file() else None)

BASELINE_FILES = {"/": ("index.html", "text/html"), "/js/main.js": ("js/main.js", "text/javascript"),
                  "/js/world.js": ("js/world.js", "text/javascript"), "/css/app.css": ("css/app.css", "text/css")}

def check(page, url):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""(() => {
        localStorage.setItem('vt.tier', 'medium');
        window.startup = {};
        function sample() {
            const loader = document.querySelector('#loader');
            const pct = document.querySelector('#lpct')?.textContent;
            const status = document.querySelector('#ltxt')?.textContent;
            if (status === 'Opening the station…') startup.opening ??= performance.now();
            if (pct === '100%') startup.full ??= performance.now();
            if (startup.full && (!loader || getComputedStyle(loader).pointerEvents === 'none'))
                startup.unblocked ??= performance.now();
            if (startup.full && (!loader || Number(getComputedStyle(loader).opacity) <= 0.02))
                startup.revealed ??= performance.now();
            if (startup.revealed) observer.disconnect();
        }
        const observer = new MutationObserver(sample);
        observer.observe(document, {subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:['class']});
        function frame() { sample(); if (!startup.revealed) requestAnimationFrame(frame); }
        requestAnimationFrame(frame);
    })()""")
    page.goto(url + "/?nointro", wait_until="commit")
    try:
        page.wait_for_function("window.startup?.revealed && window.__vt?.walk", timeout=65_000, polling=100)
    except Exception:
        print('startup diagnostic:', page.evaluate("[window.startup, document.querySelector('#ltxt')?.textContent, window.__vt?.world?.backend]"), errors, flush=True)
        raise
    assert page.evaluate("__vt.walk.ambience.state") == "off"
    page.locator("#walkIn").press("Enter")
    page.wait_for_function("__vt.walk.active")
    page.evaluate("startup.start = [__vt.walk.me.x, __vt.walk.me.z]")
    page.keyboard.down("w")
    try:
        page.wait_for_function("""() => {
            const {x, z} = __vt.walk.me;
            if (Math.hypot(x - startup.start[0], z - startup.start[1]) > 0.05)
                return (startup.firstMovement = performance.now());
            return false;
        }""", timeout=15000)
    finally:
        page.keyboard.up("w")
    data = page.evaluate("""() => {
        const assets = performance.getEntriesByType('resource').filter(e =>
            /\\.(gltf|glb|hdr|bin|webp|png|jpe?g)(\\?|$)/i.test(e.name) || e.name.endsWith('/api/world'));
        return {...startup, assetCount: assets.length,
            fetched: Math.max(0, ...assets.filter(e => e.responseEnd <= startup.revealed).map(e => e.responseEnd)),
            marks: Object.fromEntries(performance.getEntriesByType('mark').map(e => [e.name, e.startTime])),
            backend: __vt.world.backend, audio: __vt.walk.ambience.state};
    }""")
    assert not errors, errors
    if not BASELINE:
        marks = data["marks"]
        assert marks["tribe:world-built"] <= marks["tribe:first-station-frame"] <= marks["tribe:station-ready"] <= data["full"], data
        assert data["opening"] < data["full"] <= data["unblocked"] <= data["revealed"] < data["firstMovement"], data
    print(data, flush=True)

def full_world_check():
    with tempfile.TemporaryDirectory(prefix="tribe-startup-") as data:
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        url = f"http://127.0.0.1:{port}"
        env = dict(os.environ, HOST="127.0.0.1", PORT=str(port), PUBLIC_URL=url,
                   DATA_DIR=data, DB_PATH=str(Path(data) / "test.db"),
                   ENV_FILE=str(Path(data) / "test.env"), ADMIN_CODE="STARTUP_TEST",
                   SIGNING_SECRET="local-browser-test-only")
        server = subprocess.Popen(["node", "server.mjs"], cwd=ROOT, env=env)
        try:
            for _ in range(100):
                try:
                    with urlopen(url + "/api/world", timeout=1) as res:
                        assert res.status == 200
                        break
                except OSError:
                    if server.poll() is not None:
                        raise RuntimeError("Test server stopped")
                    time.sleep(.1)
            else:
                raise RuntimeError("Test server did not start")
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=BROWSER, headless=True, args=[
                    "--enable-unsafe-webgpu", "--mute-audio", "--disable-background-networking",
                    "--no-first-run", "--no-default-browser-check"])
                try:
                    for _ in range(int(os.environ.get("TRIBE_STARTUP_RUNS", "1"))):
                        page = browser.new_page(viewport={"width": 1440, "height": 900})
                        def route_request(route):
                            target = route.request.url
                            path = target[len(url):].split("?")[0] if target.startswith(url + "/") else ""
                            if BASELINE and path in BASELINE_FILES:
                                file, content_type = BASELINE_FILES[path]
                                content = subprocess.check_output(["git", "show", f"{BASELINE}:public/{file}"], cwd=ROOT)
                                return route.fulfill(status=200, content_type=content_type, body=content)
                            if target.startswith((url + "/", "https://cdn.jsdelivr.net/npm/")):
                                return route.continue_()
                            return route.abort()
                        page.route("**/*", route_request)
                        check(page, url)
                        page.close()
                finally:
                    browser.close()
        finally:
            server.terminate()
            server.wait(timeout=10)


def lifecycle_check():
    """Run actual readiness/UI code with controlled render completion, without 3D assets.

    This mode verifies startup sequencing and error recovery only. The default
    mode above remains the end-to-end check of the rendered station and movement.
    """
    html = (ROOT / "public/index.html").read_text(encoding="utf-8")
    html = re.sub(r"<script\b[^>]*>[\s\S]*?</script>", "", html, flags=re.I)
    html = re.sub(r"<link\b[^>]*>", "", html, flags=re.I)
    css = (ROOT / "public/css/app.css").read_text(encoding="utf-8")
    world_source = (ROOT / "public/js/world.js").read_text(encoding="utf-8")
    # These self-contained production functions have no geometry dependency.
    signal_source = world_source[world_source.index("export function createFrameSignal("):]
    main_source = (ROOT / "public/js/main.js").read_text(encoding="utf-8")
    readiness_source = main_source[main_source.index("// Wait for the initialized scene to finish rendering") :]
    loading_source = (ROOT / "public/js/syscheck.js").read_text(encoding="utf-8")
    loading_source = "const THREE = { DefaultLoadingManager: {} };\n" + loading_source[loading_source.index("export function trackLoading("):]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=BROWSER, headless=True)
        try:
            def fixture(mode):
                page = browser.new_page(viewport={"width": 1440, "height": 900})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.route("**/*", lambda route: route.abort())
                page.set_content(html)
                page.add_style_tag(content=css)
                assert page.locator("#walkIn").is_disabled(), "Walk in must start disabled"
                page.evaluate("""async ({signalSource, readinessSource, loadingSource, mode}) => {
                    const moduleURL = source => 'data:text/javascript;base64,' + btoa(unescape(encodeURIComponent(source)));
                    const {createFrameSignal} = await import(moduleURL(signalSource));
                    const {trackLoading} = await import(moduleURL(loadingSource));
                    const $ = selector => document.querySelector(selector);
                    const progressTxt = $('#ltxt');
                    const load = trackLoading();
                    performance.mark('tribe:world-built');
                    progressTxt.textContent = 'Opening the station…'; load.stage(95);
                    window.draws = 0; window.renderErrors = [];
                    window.frameSignal = createFrameSignal(() => {
                        draws++;
                        if (mode === 'throw') throw new Error('Test render failure');
                        return new Promise((resolve, reject) => {
                            window.finishDraw = resolve; window.failDraw = reject;
                        });
                    }, error => renderErrors.push(String(error)));
                    const world = frameSignal;
                    eval(readinessSource);
                }""", {"signalSource": signal_source, "readinessSource": readiness_source,
                       "loadingSource": loading_source, "mode": mode})
                return page, errors

            page, errors = fixture("pending")
            page.evaluate("frameSignal.frame(); frameSignal.frame(); frameSignal.frame();")
            assert page.evaluate("draws") == 1, "Async frames must not overlap"
            assert page.locator("#walkIn").is_disabled()
            assert page.locator("#lpct").inner_text() != "100%"
            assert page.locator("#loader").is_visible()
            assert page.evaluate("performance.getEntriesByName('tribe:station-ready').length") == 0
            page.evaluate("finishDraw()")
            page.wait_for_function("performance.getEntriesByName('tribe:station-ready').length === 1")
            page.wait_for_function("!document.querySelector('#loader')")
            assert page.locator("#walkIn").is_enabled()
            marks = page.evaluate("Object.fromEntries(performance.getEntriesByType('mark').map(e => [e.name, e.startTime]))")
            assert marks['tribe:world-built'] <= marks['tribe:first-station-frame'] < marks['tribe:station-ready'], marks
            assert not errors, errors
            page.close()

            for mode in ["throw", "reject", "reject-empty"]:
                page, errors = fixture(mode)
                page.evaluate("void frameSignal.frame()")
                if mode.startswith("reject"):
                    page.evaluate("failDraw()" if mode == "reject-empty" else "failDraw(new Error('Test rejected render'))")
                page.wait_for_function("performance.getEntriesByName('tribe:startup-failed').length === 1")
                assert page.locator("#loader").is_visible()
                assert page.locator("#startupRetry").is_visible()
                assert page.locator("#startupRetry").inner_text() == "Reload station"
                assert page.locator("#walkIn").is_disabled()
                assert page.locator("#lpct").inner_text() != "100%"
                assert page.evaluate("performance.getEntriesByName('tribe:station-ready').length") == 0
                assert page.evaluate("renderErrors.length") == 1
                assert not errors, errors
                page.close()

            page = browser.new_page()
            result = page.evaluate("""async source => {
                const {createFrameSignal} = await import('data:text/javascript;base64,' + btoa(unescape(encodeURIComponent(source))));
                const events = [], reports = []; let complete;
                const gate = createFrameSignal(() => new Promise(resolve => { complete = resolve; }), e => reports.push(e.message));
                gate.afterNextFrame(() => events.push('first'));
                const first = gate.frame();
                gate.afterNextFrame(() => events.push('registered during render'));
                const cancel = gate.afterNextFrame(() => events.push('cancelled')); cancel();
                complete(); await first;
                const afterFirst = [...events];
                const second = gate.frame(); complete(); await second;
                const afterSecond = [...events];
                const sync = createFrameSignal(() => {}, e => reports.push(e.message));
                sync.afterNextFrame(() => { throw new Error('callback failure'); });
                sync.afterNextFrame(() => events.push('healthy callback'));
                sync.frame();
                return {afterFirst, afterSecond, events, reports};
            }""", signal_source)
            assert result["afterFirst"] == ["first"], result
            assert result["afterSecond"] == ["first", "registered during render"], result
            assert result["events"][-1] == "healthy callback", result
            assert result["reports"] == ["callback failure"], result
            page.close()
            print(json.dumps({"mode": "startup lifecycle only", "checks": [
                "Walk in disabled until successful frame plus next animation frame",
                "async frame serialization and completion ordering",
                "sync and async render failures show reload without false Ready",
                "multiple subscribers, cancellation, and callback isolation"
            ], "full_3d_scene_tested": False}), flush=True)
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Verify first-frame startup readiness.")
    parser.add_argument("--lifecycle-only", action="store_true", help="Test readiness and failure UI without 3D assets; does not validate the rendered scene.")
    args = parser.parse_args()
    if args.lifecycle_only:
        lifecycle_check()
    else:
        if not (ROOT / "public/assets").is_dir():
            raise RuntimeError("Full startup check requires this project's public/assets directory. --lifecycle-only checks sequencing without claiming a 3D render.")
        full_world_check()
