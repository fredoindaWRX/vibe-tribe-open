// Exercise the public audio controls and Web Audio lifecycle without a sound device.
// This graph fake verifies routing, gain envelopes, scheduling, and cleanup; it does
// not judge musical quality or substitute for listening in a real browser.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createAmbience } from '../public/js/ambience.js';

class FakeParam {
  constructor(context, value = 0) { this.context = context; this.base = value; this.events = []; }
  get value() { return this.at(this.context.currentTime); }
  set value(value) { assert.ok(Number.isFinite(value), 'audio parameters must remain finite'); this.base = value; }
  event(kind, value, time, constant) {
    assert.ok(Number.isFinite(value) && Number.isFinite(time) && time >= 0, 'valid audio automation');
    if (constant !== undefined) assert.ok(Number.isFinite(constant) && constant > 0);
    this.events.push({ kind, value, time, constant });
    this.events.sort((a, b) => a.time - b.time);
    return this;
  }
  setValueAtTime(value, time) { return this.event('set', value, time); }
  setTargetAtTime(value, time, constant) { return this.event('target', value, time, constant); }
  linearRampToValueAtTime(value, time) { return this.event('linear', value, time); }
  exponentialRampToValueAtTime(value, time) { assert.ok(value > 0); return this.event('exponential', value, time); }
  cancelScheduledValues(time) { this.events = this.events.filter(e => e.time < time); return this; }
  cancelAndHoldAtTime(time) { const value = this.at(time); this.cancelScheduledValues(time); return this.setValueAtTime(value, time); }
  at(time) {
    let value = this.base, previousTime = 0, target = null;
    const evolve = t => target ? target.value + (value - target.value) * Math.exp(-(t - previousTime) / target.constant) : value;
    for (const event of this.events) {
      if (event.time > time) {
        if ((event.kind === 'linear' || event.kind === 'exponential') && !target) {
          const fraction = Math.max(0, (time - previousTime) / Math.max(1e-12, event.time - previousTime));
          return event.kind === 'linear' ? value + fraction * (event.value - value)
            : value > 0 ? value * (event.value / value) ** fraction : value;
        }
        break;
      }
      value = evolve(event.time);
      previousTime = event.time;
      if (event.kind === 'target') target = event;
      else { value = event.value; target = null; }
    }
    return evolve(time);
  }
}
class FakeNode {
  constructor(context, kind) { this.context = context; this.kind = kind; this.connections = new Set(); context.nodes.push(this); }
  connect(destination) { this.connections.add(destination); return destination; }
  disconnect() { this.connections.clear(); }
}
class FakeSource extends FakeNode {
  constructor(context, kind) {
    super(context, kind); this.frequency = new FakeParam(context, 440); this.detune = new FakeParam(context);
    this.playbackRate = new FakeParam(context, 1); this.loop = false; this.startTime = null; this.stopTime = Infinity; this.ended = false;
  }
  start(time = this.context.currentTime) {
    assert.equal(this.startTime, null, 'a source starts once');
    assert.ok(Number.isFinite(time) && time >= 0, 'source start time is valid');
    this.startTime = time; this.context.starts.push({ source: this, time, requestedAt: this.context.currentTime });
    if (this.kind === 'buffer' && !this.loop && this.buffer) this.stopTime = time + this.buffer.duration;
  }
  stop(time = this.context.currentTime) {
    assert.ok(Number.isFinite(time) && time >= 0, 'source stop time is valid');
    this.stopTime = time;
  }
  addEventListener(type, callback) { if (type === 'ended') this.onended = callback; }
}
export const PLACES = { food: [[0, 0]], green: [[0, 0]], water: [[0, 0]] };
export const EMPTY_PLACES = { food: [], green: [], water: [] };
const tick = () => new Promise(resolve => setImmediate(resolve));

export function environment(options = {}) {
  const saved = new Map(['window', 'document', 'localStorage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const originalRandom = Math.random;
  let seed = 91;
  Math.random = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 2 ** 32; };
  const values = new Map(Object.entries(options.storage || {})), listeners = new Map(), contexts = [], engines = [];
  const document = {
    hidden: false,
    get visibilityState() { return this.hidden ? 'hidden' : 'visible'; },
    addEventListener(type, callback) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(callback); },
    removeEventListener(type, callback) { listeners.get(type)?.delete(callback); },
  };
  class FakeContext {
    constructor() {
      if (options.constructorFails) throw new Error('Audio device unavailable');
      this.state = options.initialState || 'running'; this.currentTime = 0; this.sampleRate = 8000;
      this.nodes = []; this.starts = []; this.resumeCalls = 0; this.suspendCalls = 0; this.closeCalls = 0;
      this.destination = new FakeNode(this, 'destination'); contexts.push(this);
    }
    createGain() { const n = new FakeNode(this, 'gain'); n.gain = new FakeParam(this, 1); return n; }
    createOscillator() { return new FakeSource(this, 'oscillator'); }
    createBufferSource() { return new FakeSource(this, 'buffer'); }
    createBiquadFilter() {
      const n = new FakeNode(this, 'filter'); n.frequency = new FakeParam(this, 350); n.Q = new FakeParam(this, 1); n.gain = new FakeParam(this); return n;
    }
    createDynamicsCompressor() {
      const n = new FakeNode(this, 'compressor');
      for (const key of ['threshold', 'knee', 'ratio', 'attack', 'release']) n[key] = new FakeParam(this);
      return n;
    }
    createStereoPanner() { const n = new FakeNode(this, 'panner'); n.pan = new FakeParam(this); return n; }
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { duration: length / sampleRate, sampleRate, length, numberOfChannels: channels, getChannelData: index => data[index] };
    }
    resume() { this.resumeCalls++; if (options.resumeFails) return Promise.reject(new Error('Autoplay blocked')); this.state = 'running'; return Promise.resolve(); }
    suspend() { this.suspendCalls++; if (options.suspendFails) return Promise.reject(new Error('Suspension denied')); this.state = 'suspended'; return Promise.resolve(); }
    close() { this.closeCalls++; this.state = 'closed'; return options.closeFails ? Promise.reject(new Error('Device already closed')) : Promise.resolve(); }
    advance(seconds) {
      this.currentTime += seconds;
      for (const source of this.nodes) {
        if (source instanceof FakeSource && !source.ended && source.startTime !== null && source.stopTime <= this.currentTime) {
          source.ended = true; source.onended?.();
        }
      }
    }
    liveSources() { return this.nodes.filter(n => n instanceof FakeSource && n.startTime !== null && !n.ended && n.stopTime > this.currentTime); }
    connectedNodes() { return this.nodes.filter(n => n.connections.size > 0); }
    signalFrom(node, time = this.currentTime, seen = new Set()) {
      if (node === this.destination) return 1;
      if (!(node instanceof FakeNode) || seen.has(node)) return 0;
      const next = new Set(seen); next.add(node);
      const gain = node.kind === 'gain' ? Math.abs(node.gain.at(time)) : 1;
      return gain * [...node.connections].reduce((sum, destination) => sum + this.signalFrom(destination, time, next), 0);
    }
    output() {
      if (this.state !== 'running') return 0;
      return this.liveSources().filter(n => n.startTime <= this.currentTime).reduce((sum, source) => sum + this.signalFrom(source), 0);
    }
  }
  const storage = {
    getItem(key) { if (options.storageFails) throw new Error('Storage disabled'); return values.get(key) ?? null; },
    setItem(key, value) { if (options.storageFails) throw new Error('Storage disabled'); values.set(key, String(value)); },
  };
  const window = { document, localStorage: storage, addEventListener: document.addEventListener, removeEventListener: document.removeEventListener };
  if (!options.noAudio) window.AudioContext = FakeContext;
  for (const [key, value] of Object.entries({ window, document, localStorage: storage })) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  return {
    contexts, values, listeners, document,
    create() { const engine = createAmbience(); engines.push(engine); return engine; },
    visibility(hidden) { document.hidden = hidden; for (const callback of [...(listeners.get('visibilitychange') || [])]) callback(); },
    restore() {
      for (const engine of engines) engine.dispose?.();
      for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
      Math.random = originalRandom;
    },
  };
}

export async function runAudioChecks() {
let passed = 0;
async function check(name, options, run) {
  const env = environment(options), rejections = [];
  const onRejection = reason => rejections.push(reason);
  process.on('unhandledRejection', onRejection);
  try {
    await run(env);
    env.restore(); await tick();
    assert.deepEqual(rejections, [], 'audio API promise failures must be handled');
    passed++; console.log(`ok ${name}`);
  } finally {
    env.restore(); await tick(); process.removeListener('unhandledRejection', onRejection);
  }
}

await check('audio stays lazy until a user gesture', {}, env => {
  const engine = env.create();
  engine.update(0, 0, PLACES, true); engine.toggle(); engine.toggle(); engine.toggleMusic(); engine.toggleMusic(); engine.setVolume(0.4);
  assert.equal(engine.play('interact'), false);
  assert.equal(env.contexts.length, 0, 'rendering and settings cannot open an audio device');
  assert.equal(typeof engine.state, 'string');
});

await check('missing audio support remains usable', { noAudio: true }, env => {
  const engine = env.create();
  assert.equal(engine.start(), false); engine.toggle(); engine.toggleMusic(); engine.setVolume(0.2);
  engine.update(0, 0, undefined, true); assert.equal(engine.play('jump'), false);
  assert.equal(typeof engine.state, 'string');
});

await check('blocked storage and unavailable device do not break controls', { storageFails: true, constructorFails: true }, env => {
  const engine = env.create();
  assert.equal(typeof engine.on, 'boolean'); assert.equal(typeof engine.musicOn, 'boolean');
  engine.toggle(); engine.toggleMusic(); engine.setVolume(0.3); assert.equal(engine.volume, 0.3);
  assert.equal(engine.start(), false); engine.update(NaN, Infinity, undefined, true);
  assert.equal(engine.play('interact'), false);
});

await check('saved preferences and volume bounds survive reload', { storage: { 'vt.sound': 'off', 'vt.music': 'off', 'vt.volume': '0.27' } }, env => {
  const engine = env.create(); assert.equal(engine.on, false); assert.equal(engine.musicOn, false); assert.equal(engine.volume, 0.27);
  engine.toggle(); engine.toggleMusic(); engine.setVolume(2); assert.equal(engine.volume, 1);
  engine.setVolume(-1); assert.equal(engine.volume, 0);
  engine.setVolume(0.42); engine.setVolume(NaN); engine.setVolume(Infinity);
  assert.ok(Number.isFinite(engine.volume) && engine.volume >= 0 && engine.volume <= 1);
  engine.setVolume(0.42);
  const restored = env.create(); assert.equal(restored.on, true); assert.equal(restored.musicOn, true); assert.equal(restored.volume, 0.42);
  assert.equal(env.contexts.length, 0);
});

await check('rejected resume and close promises do not escape', { initialState: 'suspended', resumeFails: true, closeFails: true }, async env => {
  const engine = env.create(); engine.update(0, 0, PLACES, true); engine.start();
  await tick(); assert.equal(env.contexts[0].state, 'suspended'); assert.equal(engine.play('interact'), false);
  assert.equal(env.contexts[0].output(), 0); engine.dispose(); await tick();
});

await check('start is idempotent and walking activates sound', {}, env => {
  const engine = env.create(); assert.equal(engine.start(), true);
  const ctx = env.contexts[0]; engine.start(); engine.start();
  assert.equal(env.contexts.length, 1); ctx.advance(2); assert.ok(ctx.output() < 1e-6, 'no sound before entering the habitat');
  engine.update(0, 0, PLACES, true); ctx.advance(2); assert.ok(ctx.output() > 0, 'active habitat has an audible route');
});

await check('a replacement audio device starts with fresh scheduling and releases the old graph', { storage: { 'vt.music': 'off' } }, env => {
  const engine = env.create(); engine.start(); const previous = env.contexts[0];
  previous.advance(120); engine.update(0, 0, PLACES, true);
  previous.state = 'closed'; assert.equal(engine.start(), true);
  const current = env.contexts[1], continuous = current.starts.length;
  engine.update(0, 0, PLACES, true);
  assert.ok(current.starts.length > continuous, 'a fresh context does not inherit future timers from the previous device');
  assert.equal(previous.connectedNodes().length, 0, 'closed-device nodes are released');
});

await check('each interaction cue schedules bounded audible feedback', { storage: { 'vt.music': 'off' } }, env => {
  const engine = env.create(); engine.start(); engine.update(0, 0, EMPTY_PLACES, true);
  const ctx = env.contexts[0]; ctx.advance(2);
  for (const cue of ['step', 'jump', 'land', 'interact', 'greet', 'transit', 'arrive', 'success', 'focus', 'join', 'seat', 'kick', 'depart']) {
    const before = ctx.starts.length; assert.equal(engine.play(cue), true, `${cue} should play`);
    const created = ctx.starts.slice(before); assert.ok(created.length > 0 && created.length <= 12, `${cue} is bounded`);
    const audible = created.some(({ source, time }) => [0.01, 0.05, 0.15].some(offset => source.stopTime > time + offset && ctx.signalFrom(source, time + offset) > 1e-6));
    assert.ok(audible, `${cue} reaches the output during its envelope`);
    ctx.advance(3);
  }
  const before = ctx.starts.length; assert.equal(engine.play('not-a-cue'), false); assert.equal(ctx.starts.length, before);
});

async function scheduledInWalk(music) {
  let total = 0;
  await check(`music ${music ? 'on' : 'off'} scheduling comparison`, { storage: { 'vt.music': music ? 'on' : 'off' } }, env => {
    const engine = env.create(); engine.start(); const ctx = env.contexts[0];
    const initial = ctx.starts.length;
    for (let frame = 0; frame < 720; frame++) { ctx.advance(1 / 60); engine.update(0, 0, EMPTY_PLACES, true); }
    total = ctx.starts.length - initial;
    assert.equal(engine.on, true); assert.equal(engine.musicOn, music);
    assert.equal(engine.play('interact'), true, 'cues work with either music preference');
  });
  return total;
}
const withMusic = await scheduledInWalk(true), withoutMusic = await scheduledInWalk(false);
assert.ok(withMusic > withoutMusic, 'enabling music must add notes beyond the existing ambience');

async function scoreAtCadence(frameSeconds) {
  let scheduled = 0;
  await check(`score stays bounded at ${frameSeconds < 0.1 ? 'normal' : 'slow'} render cadence`, {}, env => {
    const engine = env.create(); engine.start(); const ctx = env.contexts[0], initial = ctx.starts.length;
    for (let time = 0; time < 60; time += frameSeconds) {
      ctx.advance(frameSeconds); engine.update(0, 0, EMPTY_PLACES, true);
    }
    scheduled = ctx.starts.length - initial;
    assert.equal(engine.play('interact'), true, 'background music leaves room for feedback');
  });
  return scheduled;
}
const normalScore = await scoreAtCadence(1 / 60), slowScore = await scoreAtCadence(0.9);
assert.ok(slowScore <= normalScore + 12, 'slow frames cannot repeatedly restart the score or multiply voices');

await check('music mute is independent and remembered across global mute', {}, env => {
  const engine = env.create(); engine.start(); engine.update(0, 0, PLACES, true); const ctx = env.contexts[0]; ctx.advance(2);
  assert.equal(engine.toggleMusic(), false); assert.equal(engine.on, true); assert.equal(engine.play('interact'), true);
  assert.equal(engine.toggle(), false); assert.equal(engine.musicOn, false); ctx.advance(3); assert.ok(ctx.output() < 1e-6);
  const before = ctx.starts.length; engine.update(0, 0, PLACES, true); assert.equal(engine.play('jump'), false); assert.equal(ctx.starts.length, before);
  assert.equal(engine.toggle(), true); assert.equal(engine.musicOn, false); ctx.advance(3); assert.ok(ctx.output() > 0);
});

await check('volume scales output and zero volume prevents scheduling', { storage: { 'vt.music': 'off' } }, env => {
  const engine = env.create(); engine.start(); engine.update(0, 0, PLACES, true); const ctx = env.contexts[0]; ctx.advance(3);
  engine.setVolume(0.1); ctx.advance(3); const quiet = ctx.output();
  engine.setVolume(0.8); ctx.advance(3); const loud = ctx.output(); assert.ok(loud > quiet * 2 && quiet > 0);
  engine.setVolume(0); ctx.advance(3); assert.ok(ctx.output() < 1e-6); assert.equal(engine.on, true);
  const before = ctx.starts.length; engine.update(0, 0, PLACES, true); assert.equal(engine.play('jump'), false); assert.equal(ctx.starts.length, before);
});

await check('leaving walk mode silences and returning cannot replay a backlog', {}, env => {
  const engine = env.create(); engine.start(); engine.update(0, 0, PLACES, true); const ctx = env.contexts[0]; ctx.advance(1);
  engine.update(0, 0, PLACES, false); ctx.advance(3); assert.ok(ctx.output() < 1e-6);
  const before = ctx.starts.length;
  ctx.advance(3600); engine.update(0, 0, PLACES, false); assert.equal(engine.play('interact'), false); assert.equal(ctx.starts.length, before);
  engine.update(0, 0, PLACES, true);
  const resumed = ctx.starts.slice(before); assert.ok(resumed.length <= 20, 'returning schedules current music, not an hour of missed notes');
  assert.ok(resumed.every(event => event.time >= event.requestedAt - 1e-6), 'new notes are not scheduled in the past');
});

await check('hidden tabs hard-mute even if suspension is rejected', { suspendFails: true }, async env => {
  const engine = env.create(); engine.start(); engine.update(0, 0, PLACES, true); const ctx = env.contexts[0]; ctx.advance(1);
  env.visibility(true); await tick(); assert.ok(ctx.output() < 1e-6, 'visibility change mutes without another animation frame');
  const before = ctx.starts.length;
  ctx.advance(3600); engine.update(0, 0, PLACES, true); assert.equal(engine.play('transit'), false); assert.equal(ctx.starts.length, before);
  env.visibility(false); engine.start(); engine.update(0, 0, PLACES, true);
  assert.ok(ctx.starts.length - before <= 20, 'foregrounding cannot create a scheduling burst');
});

await check('a suspended hidden tab resumes through a gesture', {}, async env => {
  const engine = env.create(); engine.start(); engine.update(0, 0, PLACES, true); const ctx = env.contexts[0];
  env.visibility(true); await tick(); assert.equal(ctx.state, 'suspended');
  env.visibility(false); engine.update(0, 0, PLACES, true); assert.equal(ctx.state, 'suspended'); assert.equal(engine.play('jump'), false);
  engine.start(); await tick(); engine.update(0, 0, PLACES, true); assert.equal(ctx.state, 'running'); assert.equal(engine.play('jump'), true);
});

await check('rapid interaction, long sessions, and dispose keep resources bounded', {}, async env => {
  const engine = env.create(); engine.start(); const ctx = env.contexts[0];
  for (let frame = 0; frame < 2400; frame++) {
    ctx.advance(0.05); engine.update(0, 0, PLACES, true);
    engine.play(['step', 'jump', 'land', 'interact', 'greet', 'transit', 'arrive', 'success', 'focus', 'join', 'seat', 'kick', 'depart'][frame % 13]);
    assert.ok(ctx.liveSources().length <= 64, 'voice budget bounds concurrent source nodes');
    assert.ok(ctx.connectedNodes().length <= 220, 'ended voices must release their connected graph');
  }
  engine.dispose(); engine.dispose(); ctx.advance(10); await tick();
  assert.equal(ctx.closeCalls, 1); assert.equal(ctx.state, 'closed'); assert.equal(ctx.liveSources().length, 0);
  assert.equal(ctx.connectedNodes().length, 0); assert.equal(env.listeners.get('visibilitychange')?.size || 0, 0);
  assert.equal(engine.start(), false); assert.equal(engine.play('interact'), false); engine.update(0, 0, PLACES, true);
  assert.equal(env.contexts.length, 1, 'a disposed engine cannot reopen the audio device');
});

console.log(`${passed} audio behavior checks passed.`);

}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runAudioChecks();
