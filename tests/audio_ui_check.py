"""Browser checks for the real audio controls, markup, CSS and Web Audio engine.

The isolated page replaces main.js with a tiny walk-state fixture. It does not
load the 3D world, contact a deployed site, or create accounts or database rows.
Run: python tests/audio_ui_check.py [--browser /path/to/chromium]
Requires Playwright and Chromium (or --channel msedge on Windows).
"""
import argparse
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import threading

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HARNESS = """<script type="module">
import { createAmbience } from '/js/ambience.js';
import { bindAudioControls } from '/js/audio-controls.js';
const audio = createAmbience(), places = { food: [[0, 0]], green: [], water: [] };
let walking = false, paused = 0;
const controls = bindAudioControls(audio, { onOpen: () => paused++ });
function leave() {
  walking = false; audio.update(0, 0, places, false); controls.close();
  document.body.classList.remove('walking');
}
document.getElementById('walkIn').onclick = () => {
  audio.start(); walking = true; document.body.classList.add('walking');
  audio.update(0, 0, places, true);
};
document.getElementById('wExit').onclick = leave;
addEventListener('keydown', event => { if (event.key === 'Escape') leave(); });
function tick() { audio.update(0, 0, places, walking); requestAnimationFrame(tick); }
requestAnimationFrame(tick);
document.getElementById('loader').remove();
document.getElementById('walkIn').disabled = false;
window.audioCheck = { audio, controls, get walking() { return walking; }, get paused() { return paused; } };
</script>"""


@contextmanager
def audio_page_server():
    index = (ROOT / 'public/index.html').read_text(encoding='utf-8')
    entry = '<script type="module" src="/js/main.js"></script>'
    if index.count(entry) != 1:
        raise RuntimeError('Expected one main module entry to replace in the audio fixture')
    content = index.replace(entry, HARNESS).encode('utf-8')

    class Handler(SimpleHTTPRequestHandler):
        def do_GET(self):
            if self.path.split('?', 1)[0] == '/':
                self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8')
                self.send_header('Content-Length', str(len(content)))
                self.end_headers()
                self.wfile.write(content)
            else:
                super().do_GET()

        def log_message(self, *_args):
            pass

    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(ROOT / 'public')))
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f'http://127.0.0.1:{server.server_port}'
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)


def check_audio(page, url, screenshot=None):
    page.goto(url)
    page.wait_for_function('window.audioCheck')
    assert page.evaluate('audioCheck.audio.state') == 'off', 'binding must not create audio'
    page.locator('#walkIn').click()
    panel = page.get_by_role('dialog', name='Station sound', exact=True)
    settings = page.get_by_role('button', name='Sound settings', exact=True)
    speaker = page.get_by_role('button', name='Station sound', exact=True)
    music_on = page.get_by_role('checkbox', name='Light music', exact=False)
    master = page.get_by_role('slider', name='Master volume', exact=True)
    ambience = page.get_by_role('slider', name='Ambience', exact=True)
    music = page.get_by_role('slider', name='Music', exact=True)
    effects = page.get_by_role('slider', name='Sound effects', exact=True)
    expect(panel).to_be_hidden()
    settings.click()
    expect(settings).to_have_attribute('aria-expanded', 'true')
    expect(panel).to_be_focused()
    assert page.evaluate('audioCheck.paused') == 1
    for slider, default in [(master, '55'), (ambience, '100'), (music, '34'), (effects, '60')]:
        expect(slider).to_have_value(default)
    expect(music_on).to_be_checked()

    music.press('Home')
    effects.press('End')
    ambience.press('Home')
    for _ in range(3):
        ambience.press('ArrowRight')
    expect(page.locator('#wAmbienceVolumeValue')).to_have_text('3%')
    assert page.evaluate("['vt.sound.volume','vt.sound.music','vt.sound.effects'].map(key => localStorage.getItem(key))") == ['3', '0', '100']
    expect(music_on).to_be_checked()  # A zero music level does not change the on/off preference.
    master.press('Home')
    for _ in range(10):
        master.press('ArrowRight')
    expect(page.locator('#wVolumeValue')).to_have_text('10%')
    assert page.evaluate("localStorage.getItem('vt.volume')") == '0.1'
    page.wait_for_function("audioCheck.audio.state.startsWith('running ') && Number(audioCheck.audio.state.split(' ')[1]) > 0")

    speaker.click()
    expect(speaker).to_have_attribute('aria-pressed', 'false')
    assert page.evaluate("localStorage.getItem('vt.sound')") == 'off'
    page.wait_for_function("audioCheck.audio.state.split(' ')[1] === '0.00'")
    effects.press('Escape')
    expect(panel).to_be_hidden()
    expect(settings).to_be_focused()
    assert page.evaluate('audioCheck.walking'), 'Escape in the mixer must not leave the world'

    page.reload()
    page.wait_for_function('window.audioCheck')
    page.locator('#walkIn').click()
    settings.click()
    for slider, saved in [(master, '10'), (ambience, '3'), (music, '0'), (effects, '100')]:
        expect(slider).to_have_value(saved)
    expect(speaker).to_have_attribute('aria-pressed', 'false')
    assert page.evaluate('audioCheck.audio.state') == 'off', 'saved mute must avoid AudioContext creation'
    music_on.uncheck()
    music.press('ArrowRight')
    expect(music_on).not_to_be_checked()
    assert page.evaluate('audioCheck.audio.state') == 'off', 'channel changes must not unmute'
    music_on.check()
    expect(music).to_have_value('1')

    # A drag previews the bus level without writing storage on every input event.
    box = effects.bounding_box()
    page.mouse.move(box['x'] + box['width'] * .42, box['y'] + box['height'] / 2)
    page.mouse.down()
    page.mouse.move(box['x'] + box['width'] * .58, box['y'] + box['height'] / 2)
    preview = effects.input_value()
    assert preview != '100'
    assert page.evaluate("localStorage.getItem('vt.sound.effects')") == '100'
    assert page.evaluate("audioCheck.audio.level('effects')") == int(preview)
    page.mouse.up()
    assert page.evaluate("localStorage.getItem('vt.sound.effects')") == preview
    assert page.evaluate('audioCheck.audio.state') == 'off'

    speaker.click()
    page.wait_for_function("audioCheck.audio.state.startsWith('running ') && Number(audioCheck.audio.state.split(' ')[1]) > 0")
    expect(music_on).to_be_checked()
    page.locator('#wShop').focus()
    expect(panel).to_be_hidden()
    settings.click()
    page.locator('#wAudioClose').click()
    expect(settings).to_be_focused()
    expect(settings).to_have_attribute('aria-expanded', 'false')

    page.set_viewport_size({'width': 375, 'height': 667})
    settings.scroll_into_view_if_needed()
    settings.click()
    bounds = panel.bounding_box()
    assert bounds and bounds['x'] >= 0 and bounds['x'] + bounds['width'] <= 375
    assert bounds['y'] >= 0 and bounds['y'] + bounds['height'] <= 667
    assert page.locator('.wBar').evaluate('bar => bar.scrollWidth > bar.clientWidth')
    if screenshot:
        screenshot.parent.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(screenshot))
    effects.focus()
    effects.press('Tab')
    expect(panel).to_be_hidden()

    settings.click()
    page.locator('#wExit').click()
    expect(panel).to_be_hidden()
    page.wait_for_function("audioCheck.audio.state.split(' ')[1] === '0.00'")
    assert not page.evaluate('audioCheck.walking')
    print('PASS audio components: four sliders, music toggle, keyboard, mute, saved levels, live gain, mobile layout and exit', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--browser', default=os.environ.get('CHROMIUM_EXECUTABLE_PATH'))
    parser.add_argument('--channel', help='Installed browser channel, for example msedge')
    parser.add_argument('--screenshot', type=Path, help='Optional screenshot of the mobile mixer')
    args = parser.parse_args()
    if args.browser and args.channel:
        parser.error('Choose --browser or --channel, not both')
    with audio_page_server() as url, sync_playwright() as pw:
        options = {'headless': True, 'args': ['--mute-audio', '--disable-background-networking']}
        if args.browser:
            options['executable_path'] = args.browser
        if args.channel:
            options['channel'] = args.channel
        browser = pw.chromium.launch(**options)
        try:
            page = browser.new_page(viewport={'width': 1440, 'height': 900})
            page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(url + '/') else route.abort())
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            check_audio(page, url, args.screenshot)
            assert not errors, errors
        finally:
            browser.close()


if __name__ == '__main__':
    main()
