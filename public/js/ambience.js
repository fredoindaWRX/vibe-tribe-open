// Original station soundscape, played live with Web Audio: nearby birds, water and
// people, the original Windowlight score, and short interaction cues. No audio downloads.
import { createScore, playCue } from './sound-design.js';

const MAX_VOICES = 40;
const LEVEL_DEFAULTS = Object.freeze({ ambience: 100, music: 34, effects: 60 });
const levelKey = kind => kind === 'ambience' ? 'vt.sound.volume' : 'vt.sound.' + kind;
const percentage = value => Math.max(0, Math.min(100, Math.round(value)));

export function createAmbience() {
  const read = key => { try { return globalThis.localStorage?.getItem(key); } catch { return null; } };
  const save = (key, value) => { try { globalThis.localStorage?.setItem(key, String(value)); } catch { /* private browsing */ } };
  const savedVolume = read('vt.volume');
  let on = read('vt.sound') !== 'off', musicOn = read('vt.music') !== 'off';
  let volume = savedVolume !== null && savedVolume !== undefined && savedVolume !== '' && Number.isFinite(Number(savedVolume))
    ? Math.max(0, Math.min(1, Number(savedVolume))) : 0.55;
  const levels = Object.fromEntries(Object.entries(LEVEL_DEFAULTS).map(([kind, fallback]) => {
    const stored = read(levelKey(kind));
    return [kind, stored?.trim() && Number.isFinite(Number(stored)) ? percentage(Number(stored)) : fallback];
  }));
  let ctx = null, master = null, ambient = null, music = null, effects = null, beds = null, white = null, score = null;
  let walking = false, spatialActive = false, disposed = false, resumePending = false;
  let nextChirp = 0, nextClink = 0, lastUpdate = null, lastMix = -Infinity;
  const targets = new WeakMap();
  const nodes = new Set(), sources = new Set(), voices = new Set(), lastCue = new Map();
  const doc = globalThis.document, browser = globalThis.window || globalThis;
  const hidden = () => doc?.hidden === true;
  const Audio = () => browser.AudioContext || browser.webkitAudioContext;
  const audible = () => !disposed && on && volume > 0 && walking && !hidden();
  const hasChannels = () => levels.ambience > 0 || levels.effects > 0 || (musicOn && levels.music > 0);
  const node = value => { nodes.add(value); return value; };
  const gain = value => { const g = node(ctx.createGain()); g.gain.value = value; return g; };
  const filter = (type, hz, q = 0.7) => { const f = node(ctx.createBiquadFilter()); f.type = type; f.frequency.value = hz; f.Q.value = q; return f; };
  const disconnect = value => { try { value.disconnect(); } catch {} nodes.delete(value); };
  function setGain(g, value, tau = 0.12, immediate = false) {
    if (!g || !ctx) return;
    if (!immediate && targets.get(g) === value) return;
    if (immediate) { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setValueAtTime(value, ctx.currentTime); }
    else if (g === ambient || g === music || g === effects) {
      const t = ctx.currentTime, current = g.gain.value;
      // A zero slider must reach silence, not leave an exponential noise tail.
      // Hold/cancel also lets a quick 0 -> positive change replace this short fade.
      if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(t);
      else { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(current, t); }
      if (value === 0) g.gain.linearRampToValueAtTime(0, t + 0.02);
      else g.gain.setTargetAtTime(value, t, tau);
    }
    else g.gain.setTargetAtTime(value, ctx.currentTime, tau);
    targets.set(g, value);
  }
  function output(immediate = false) {
    setGain(master, audible() ? volume : 0, 0.12, immediate);
    setGain(ambient, spatialActive ? levels.ambience / 100 : 0, 0.18);
    setGain(music, musicOn ? levels.music / 100 : 0, 0.2);
    setGain(effects, levels.effects / 100, 0.1);
  }
  function settled(action) {
    try { const result = action(); if (result?.catch) result.catch(() => {}); } catch { /* unavailable or interrupted audio */ }
  }
  function cleanupVoice(v) {
    if (!voices.delete(v)) return;
    v.source.onended = null; sources.delete(v.source);
    for (const n of v.nodes) disconnect(n);
  }
  function stopVoices(kind) {
    for (const v of [...voices]) if (!kind || v.kind === kind) {
      try { v.source.stop(); } catch {} cleanupVoice(v);
    }
  }
  function resetScore() { score?.reset(); }
  function resetSchedule() {
    resetScore(); nextChirp = nextClink = 0; lastUpdate = null; lastMix = -Infinity; lastCue.clear();
  }
  function silence(suspend = false) {
    setGain(master, 0, 0.12, true); stopVoices(); resetSchedule();
    if (suspend && ctx && ctx.state !== 'closed') settled(() => ctx.suspend());
  }
  function visibility() {
    if (hidden()) silence(true);
    else resetSchedule(); // a new gesture calls start() if the browser suspended audio
  }
  const pagehide = () => silence(true);
  doc?.addEventListener?.('visibilitychange', visibility);
  browser.addEventListener?.('pagehide', pagehide);

  function noiseBuffer(brown) {
    const n = ctx.sampleRate * 3, b = ctx.createBuffer(1, n, ctx.sampleRate), data = b.getChannelData(0); let previous = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { previous = (previous + 0.02 * w) / 1.02; data[i] = previous * 3.5; }
      else data[i] = w;
    }
    return b;
  }
  function continuous(source) { sources.add(source); source.start(); return source; }
  function loop(buffer) { const s = node(ctx.createBufferSource()); s.buffer = buffer; s.loop = true; return continuous(s); }
  function oscillator(hz) { const o = node(ctx.createOscillator()); o.frequency.value = hz; return continuous(o); }
  function bed(source, chain, peak) {
    const g = gain(0); let last = source;
    for (const n of chain) { last.connect(n); last = n; }
    last.connect(g); g.connect(ambient); return { g, peak };
  }
  function build() {
    ctx = new (Audio())(); master = gain(0); master.connect(ctx.destination);
    ambient = gain(0); ambient.connect(master);
    music = gain(0); music.connect(master); effects = gain(0); effects.connect(master);
    white = noiseBuffer(false); const brown = noiseBuffer(true);
    const hum = gain(0.045); hum.connect(ambient);
    for (const hz of [55, 82.6]) { const g = gain(hz < 60 ? 0.5 : 0.18); oscillator(hz).connect(g); g.connect(hum); }
    const air = filter('lowpass', 380), ag = gain(0.35); loop(brown).connect(air); air.connect(ag); ag.connect(hum);
    const speech = filter('bandpass', 520, 1.2), presence = filter('peaking', 1500);
    presence.gain.value = 5;
    const wobble = gain(0.7), wobbleDepth = gain(0.3);
    oscillator(3.1).connect(wobbleDepth); wobbleDepth.connect(wobble.gain);
    const crowd = bed(loop(white), [speech, presence, wobble], 0.14);
    const waterFilter = filter('bandpass', 900, 0.8), waterDepth = gain(500);
    oscillator(0.37).connect(waterDepth); waterDepth.connect(waterFilter.frequency);
    const water = bed(loop(brown), [waterFilter], 0.44);
    const birds = { g: gain(0), peak: 0.16 }, clinks = { g: gain(0), peak: 0.08 };
    birds.g.connect(ambient); clinks.g.connect(ambient); beds = { crowd, water, birds, clinks };
    score = createScore((hz, t, duration, peak, options) => tone(hz, t, duration, peak, music, 'music', options));
  }
  function releaseGraph() {
    stopVoices();
    for (const source of sources) { try { source.stop(); } catch {} }
    sources.clear();
    for (const n of [...nodes]) disconnect(n);
    if (ctx && ctx.state !== 'closed') settled(() => ctx.close());
    ctx = master = ambient = music = effects = beds = white = score = null; resumePending = false;
    resetSchedule();
  }
  function start() {
    if (disposed || !on || volume === 0 || !hasChannels() || hidden() || !Audio()) return false;
    try {
      if (!ctx) build();
      if (ctx.state === 'closed') { releaseGraph(); build(); }
      if (ctx.state !== 'running' && !resumePending) {
        resumePending = true;
        try {
          Promise.resolve(ctx.resume()).catch(() => {}).finally(() => { resumePending = false; });
        } catch { resumePending = false; }
      }
      output(); return true;
    } catch { releaseGraph(); return false; }
  }
  function voice(source, chain, t, duration, peak, attack, bus, kind) {
    if (voices.size >= MAX_VOICES) { disconnect(source); for (const n of chain) disconnect(n); return false; }
    const g = gain(0), end = t + duration;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + Math.min(attack, duration * 0.4));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    let last = source; for (const n of chain) { last.connect(n); last = n; }
    last.connect(g); g.connect(bus);
    const v = { source, nodes: [source, ...chain, g], kind }; voices.add(v); sources.add(source);
    source.onended = () => cleanupVoice(v);
    try { source.start(t); source.stop(end + 0.04); return true; }
    catch { try { source.stop(); } catch {} cleanupVoice(v); return false; }
  }
  function tone(hz, t, duration, peak, bus, kind, { end = hz, attack = 0.012, type = 'sine', pan = 0 } = {}) {
    if (voices.size >= MAX_VOICES) return false;
    const o = node(ctx.createOscillator()); o.type = type; o.frequency.setValueAtTime(hz, t);
    if (end !== hz) o.frequency.exponentialRampToValueAtTime(end, t + duration);
    const chain = [];
    if (pan && ctx.createStereoPanner) { const panner = node(ctx.createStereoPanner()); panner.pan.value = pan; chain.push(panner); }
    return voice(o, chain, t, duration, peak, attack, bus, kind);
  }
  function noise(t, duration, peak, hz = 600) {
    if (voices.size >= MAX_VOICES) return false;
    const source = node(ctx.createBufferSource()); source.buffer = white;
    return voice(source, [filter('lowpass', hz)], t, duration, peak, 0.008, effects, 'effect');
  }
  function chirp(t) {
    const count = 2 + (Math.random() * 3 | 0), base = 2700 + Math.random() * 1400;
    for (let i = 0; i < count; i++) tone(base * (1 + Math.random() * 0.15), t + i * 0.12,
      0.08 + Math.random() * 0.04, 0.32, beds.birds.g, 'ambient', { end: base * (0.8 + Math.random() * 0.35) });
  }
  function clink(t) {
    for (const hz of [3200 + Math.random() * 700, 5200 + Math.random() * 800]) tone(hz, t, 0.22, 0.24, beds.clinks.g, 'ambient');
  }
  function play(cue, variant = 0) {
    if (!ctx || ctx.state !== 'running' || !audible() || levels.effects === 0) return false;
    // World transit events and the Windows departure action share one cue/cooldown.
    const name = cue === 'transit' ? 'depart' : cue;
    const gaps = { step: 0.12, jump: 0.16, land: 0.16, interact: 0.08, greet: 0.6, depart: 0.8,
      arrive: 0.4, success: 0.15, focus: 0.8, join: 0.8, seat: 0.2, kick: 0.16 };
    if (!Object.hasOwn(gaps, name)) return false;
    const now = ctx.currentTime;
    if (now - (lastCue.get(name) ?? -Infinity) < gaps[name]) return false;
    const at = now + 0.012;
    let played = playCue((hz, t, duration, peak, options) => tone(hz, t, duration, peak, effects, 'effect', options), at, name, variant);
    if (name === 'land') played = noise(at, 0.13, 0.11, 450) || played;
    if (name === 'depart') played = noise(at, 0.5, 0.08, 1100) || played;
    if (played) lastCue.set(name, now);
    return played;
  }
  function near(x, z, spots = [], radius) {
    let best = 0;
    for (const spot of spots || []) if (Array.isArray(spot) && spot.length >= 2) {
      const distance = Math.hypot(x - spot[0], z - spot[1]);
      if (Number.isFinite(distance)) best = Math.max(best, 1 - Math.min(1, distance / radius));
    }
    return best;
  }
  return {
    start,
    get on() { return on; },
    get musicOn() { return musicOn; },
    get volume() { return volume; },
    get audible() { return on && volume > 0 && hasChannels(); },
    get supported() { return !!Audio(); },
    get state() { return ctx && master && beds ? `${ctx.state} ${master.gain.value.toFixed(2)} crowd ${beds.crowd.g.gain.value.toFixed(3)}` : 'off'; },
    toggle() {
      if (disposed) return on;
      on = !on; save('vt.sound', on ? 'on' : 'off');
      if (!on) silence(); else output(); return on;
    },
    toggleMusic() {
      if (disposed) return musicOn;
      musicOn = !musicOn; save('vt.music', musicOn ? 'on' : 'off');
      stopVoices('music'); resetScore(); output(); return musicOn;
    },
    setVolume(value, persist = true) {
      if (disposed || !Number.isFinite(Number(value))) return volume;
      volume = Math.max(0, Math.min(1, Number(value))); if (persist) save('vt.volume', volume);
      if (volume === 0) silence(); else output(); return volume;
    },
    level(kind) { return Object.hasOwn(levels, kind) ? levels[kind] : undefined; },
    setLevel(kind, value, persist = true) {
      if (!Object.hasOwn(levels, kind)) return undefined;
      if (disposed || !Number.isFinite(value)) return levels[kind];
      const previous = levels[kind]; levels[kind] = percentage(value);
      if (persist) save(levelKey(kind), levels[kind]);
      if (kind === 'music' && (levels.music === 0 || previous === 0)) { stopVoices('music'); resetScore(); }
      if (levels[kind] === 0) {
        if (kind === 'ambience') stopVoices('ambient');
        if (kind === 'effects') { stopVoices('effect'); lastCue.clear(); }
      }
      output(); return levels[kind];
    },
    play, cue: play,
    // Spatial ambience belongs to the habitat; music and effects also accompany
    // a train/lift ride (spatial=false, active=true). Omitting active preserves callers.
    update(x, z, places = {}, isSpatialActive = false, active = isSpatialActive) {
      if (disposed) return;
      const wasWalking = walking, wasSpatial = spatialActive;
      walking = !!active; spatialActive = !!isSpatialActive && walking;
      if (!walking && wasWalking) silence();
      if (!spatialActive && wasSpatial) stopVoices('ambient');
      if (!ctx || !beds) return;
      output();
      if (!audible() || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      if (lastUpdate !== null && t - lastUpdate > 1) { stopVoices(); resetSchedule(); }
      lastUpdate = t;
      if (wasSpatial !== spatialActive || t - lastMix >= 0.1) {
        lastMix = t;
        const food = spatialActive ? near(x, z, places?.food, 34) : 0, water = spatialActive ? near(x, z, places?.water, 16) : 0;
        const green = spatialActive && places?.green?.length ? Math.max(near(x, z, places.green, 40), 0.15) : 0;
        for (const [key, amount] of [['crowd', food], ['clinks', food], ['water', water], ['birds', green]]) setGain(beds[key].g, amount * beds[key].peak, 0.6);
        if (spatialActive && levels.ambience > 0) {
          if (t >= nextChirp) { nextChirp = t + 0.8 + Math.random() * 3.5 / Math.max(0.3, green); if (green > 0.05) chirp(t + 0.04); }
          if (t >= nextClink) { nextClink = t + 0.5 + Math.random() * 3; if (food > 0.1) clink(t + 0.04); }
        }
      }
      if (musicOn && levels.music > 0) score.tick(t);
    },
    dispose() {
      if (disposed) return;
      disposed = true; walking = spatialActive = false;
      doc?.removeEventListener?.('visibilitychange', visibility);
      browser.removeEventListener?.('pagehide', pagehide);
      releaseGraph(); resetSchedule();
    },
  };
}
