// Regression coverage for the merged Windows mixer and original Windowlight score.
// The shared fake follows signal routing instead of relying on gain-node indices.
import assert from 'node:assert/strict';
import { environment, PLACES, EMPTY_PLACES } from './audio_check.mjs';
import { SCORE_NAME, BEAT, SCORE, createScore } from '../public/js/sound-design.js';

let passed = 0;
function check(name, options, run) {
  const env = environment(options);
  try { run(env); passed++; console.log(`ok ${name}`); }
  finally { env.restore(); }
}
const frame = (engine, ctx, duration, spatial = true, active = spatial, places = PLACES) => {
  for (let t = 0; t < duration; t += 0.05) { ctx.advance(0.05); engine.update(0, 0, places, spatial, active); }
};
const signal = (ctx, event) => ctx.signalFrom(event.source, event.time + 0.025);

check('master and legacy channel preferences stay independent and persist', {
  storage: { 'vt.volume': '0.42', 'vt.sound.volume': '30', 'vt.sound.music': '28', 'vt.sound.effects': '19', 'vt.music': 'off' },
}, env => {
  const audio = env.create();
  assert.equal(audio.volume, .42); assert.equal(audio.musicOn, false);
  assert.deepEqual(['ambience', 'music', 'effects'].map(k => audio.level(k)), [30, 28, 19]);
  audio.setLevel('ambience', 73, false);
  assert.equal(audio.level('ambience'), 73); assert.equal(env.values.get('vt.sound.volume'), '30', 'slider preview does not write storage');
  audio.setLevel('ambience', 73); audio.setLevel('music', 37); audio.setLevel('effects', 61);
  assert.equal(audio.volume, .42); assert.equal(audio.musicOn, false, 'a level change cannot enable music');
  audio.setVolume(.25, false); assert.equal(env.values.get('vt.volume'), '0.42'); audio.setVolume(.25);
  const restored = env.create();
  assert.equal(restored.volume, .25);
  assert.deepEqual(['ambience', 'music', 'effects'].map(k => restored.level(k)), [73, 37, 61]);
  assert.equal(restored.musicOn, false); assert.equal(env.contexts.length, 0, 'settings never allocate an audio device');
});

check('channel defaults and numeric boundaries remain valid', { storage: { 'vt.sound.music': 'NaN', 'vt.sound.effects': '  ' } }, env => {
  const audio = env.create();
  assert.deepEqual(['ambience', 'music', 'effects'].map(k => audio.level(k)), [100, 34, 60]);
  assert.equal(audio.setLevel('ambience', 900), 100); assert.equal(audio.setLevel('effects', -1), 0);
  assert.equal(audio.setLevel('music', 31.7), 32); assert.equal(audio.setLevel('music', NaN), 32);
  assert.equal(audio.setLevel('music', Infinity), 32); assert.equal(audio.setLevel('toString', 10), undefined);
  assert.equal(audio.level('constructor'), undefined);
  assert.equal(env.create().level('effects'), 0, 'a zero channel survives reload');
});

check('zero channels and global mute do not auto-start or overwrite preferences', {}, env => {
  const audio = env.create();
  for (const kind of ['ambience', 'music', 'effects']) audio.setLevel(kind, 0);
  assert.equal(audio.start(), false); assert.equal(env.contexts.length, 0);
  audio.toggle(); audio.setLevel('effects', 60); audio.setLevel('music', 34);
  assert.equal(audio.on, false); assert.equal(audio.start(), false); assert.equal(env.contexts.length, 0);
  audio.toggle(); assert.equal(audio.start(), true); audio.update(0, 0, EMPTY_PLACES, false, true);
  const ctx = env.contexts[0]; frame(audio, ctx, 1, false, true, EMPTY_PLACES);
  assert.equal(audio.play('join'), true);
  audio.setVolume(0); const starts = ctx.starts.length;
  frame(audio, ctx, 2, false, true, EMPTY_PLACES);
  assert.equal(audio.play('kick'), false); assert.equal(ctx.starts.length, starts); assert.ok(ctx.output() < 1e-6);
  assert.equal(audio.level('effects'), 60); assert.equal(audio.level('music'), 34); assert.equal(audio.musicOn, true);
});

check('music and effects continue through transit while hum and area ambience stop', { storage: { 'vt.music': 'off' } }, env => {
  const audio = env.create(); audio.start(); const ctx = env.contexts[0];
  frame(audio, ctx, 1); assert.ok(ctx.output() > 0);
  frame(audio, ctx, 3, false, true); assert.ok(ctx.output() < 1e-6, 'spatial=false also silences the life-support hum');
  const before = ctx.starts.length; assert.equal(audio.play('arrive'), true);
  assert.ok(ctx.starts.slice(before).some(e => signal(ctx, e) > 1e-6), 'the effects bus remains audible on a ride');
  audio.setLevel('effects', 0); audio.toggleMusic(); frame(audio, ctx, 1, false, true);
  assert.ok(ctx.output() > 0, 'music alone remains audible on a ride');
  audio.update(0, 0, PLACES, false, false); ctx.advance(.1);
  assert.ok(ctx.output() < 1e-6, 'leaving the station silences every bus immediately');
});

check('effects level controls only effects and clears pending cues at zero', { storage: { 'vt.music': 'off', 'vt.sound.volume': '0' } }, env => {
  const audio = env.create(); audio.start(); audio.update(0, 0, EMPTY_PLACES, false, true);
  const ctx = env.contexts[0]; ctx.advance(2);
  let before = ctx.starts.length; assert.equal(audio.play('kick'), true);
  const loud = signal(ctx, ctx.starts[before]); ctx.advance(2);
  audio.setLevel('effects', 20, false); ctx.advance(2);
  before = ctx.starts.length; assert.equal(audio.play('kick'), true);
  const quiet = signal(ctx, ctx.starts[before]);
  assert.ok(loud > quiet * 2.5 && quiet > 0, 'the effects slider scales the cue path');
  audio.setLevel('effects', 0); ctx.advance(.1);
  assert.ok(ctx.output() < 1e-6, 'a queued effect cannot leak after its channel is disabled');
  assert.equal(audio.play('seat'), false); assert.equal(audio.level('music'), 34); assert.equal(audio.volume, .55);
  assert.equal(env.values.get('vt.sound.effects'), '0');
});

check('zero ambience reaches silence promptly and a rapid slider reversal restores it', {
  storage: { 'vt.music': 'off', 'vt.sound.effects': '0' },
}, env => {
  const audio = env.create(); audio.start(); const ctx = env.contexts[0];
  frame(audio, ctx, 1); assert.ok(ctx.output() > 0, 'continuous hum and water are active');
  audio.setLevel('ambience', 0); ctx.advance(.1);
  assert.equal(ctx.output(), 0, 'continuous beds must reach exact silence within100ms');
  audio.setLevel('ambience', 100); frame(audio, ctx, 1); assert.ok(ctx.output() > 0);
  audio.setLevel('ambience', 0); ctx.advance(.005); audio.setLevel('ambience', 80);
  frame(audio, ctx, 1); assert.ok(ctx.output() > 0, 'a cancelled zero fade cannot later override a positive slider value');
  audio.update(0, 0, PLACES, false, true); ctx.advance(.1);
  assert.equal(ctx.output(), 0, 'spatial deactivation also reaches silence within100ms');
});

check('music level zero clears score voices without changing ambience or effects', {}, env => {
  const audio = env.create(); audio.setLevel('ambience', 0); audio.setLevel('effects', 0); audio.start();
  const ctx = env.contexts[0]; frame(audio, ctx, 1, false, true);
  assert.ok(ctx.output() > 0);
  audio.setLevel('music', 0); const before = ctx.starts.length; frame(audio, ctx, 2, false, true);
  assert.ok(ctx.output() < 1e-6); assert.equal(ctx.starts.length, before); assert.equal(audio.musicOn, true);
  audio.toggleMusic(); audio.setLevel('music', 34); frame(audio, ctx, 1, false, true);
  assert.equal(ctx.starts.length, before, 'restoring a level does not override music-off preference');
  audio.setLevel('effects', 60); ctx.advance(1); assert.equal(audio.play('seat'), true, 'effects remain independently usable');
});

check('spatial mix updates are bounded and unchanged gains are not rescheduled', { storage: { 'vt.music': 'off' } }, env => {
  const audio = env.create(); audio.start(); audio.update(0, 0, PLACES, true); const ctx = env.contexts[0];
  const targets = () => ctx.nodes.reduce((n, node) => n + (node.gain?.events.filter(e => e.kind === 'target').length || 0), 0);
  const initial = targets();
  for (let i = 1; i <= 5; i++) { ctx.advance(.016); audio.update(i, i, PLACES, true); }
  assert.equal(targets(), initial, 'movement does not reschedule the positional mix every animation frame');
  ctx.advance(.04); audio.update(100, 100, PLACES, true);
  assert.ok(targets() > initial && targets() <= initial + 4, 'one mix update adjusts only the four positional beds');
  const settled = targets(); ctx.advance(.11); audio.update(100, 100, PLACES, true);
  assert.equal(targets(), settled, 'unchanged targets are not re-enqueued');
});

check('Windowlight retains its eight voicings and melody with one bounded scheduler', {}, () => {
  assert.equal(SCORE_NAME, 'Windowlight'); assert.equal(BEAT, 60 / 76);
  const expected = [
    [[48, 55, 59, 64, 69], [76, 79, 83]], [[45, 52, 55, 60, 67], [81, 76, 72]],
    [[41, 48, 52, 57, 64], [74, 72, 69]], [[43, 50, 57, 60, 64], [79, 76, 74]],
    [[48, 55, 59, 62, 64], [76, 74, 71]], [[45, 52, 55, 59, 64], [72, 76, 79]],
    [[41, 48, 55, 57, 64], [81, 79, 76]], [[43, 50, 55, 57, 62], [74, 71, null]],
  ];
  assert.deepEqual(SCORE, expected, 'the Windows composition survives the merge exactly');
  const events = [], score = createScore((hz, t, duration, peak, options) => { events.push({ hz, t, duration, peak, options }); return true; });
  for (let t = 0; t < BEAT * 32 - .2; t += 1 / 120) score.tick(t);
  const midi = hz => Math.round(69 + 12 * Math.log2(hz / 440));
  assert.deepEqual(events.filter(e => e.options.attack === .32).map(e => midi(e.hz)), expected.flatMap(bar => bar[0]));
  assert.deepEqual(events.filter(e => e.options.type === 'triangle').map(e => midi(e.hz)), expected.flatMap(bar => bar[1]).filter(n => n !== null));
  const before = events.length; score.tick(3600);
  assert.ok(events.length - before <= 7 && events.slice(before).every(e => e.t >= 3600), 'a stalled score never catches up missed bars');
  score.reset(); const after = events.length; score.tick(3601);
  assert.equal(events.length - after, 5, 'reset starts one pad voicing, without a second scheduler');
});

check('legacy cues, alternating footsteps and shared transit cooldown work', { storage: { 'vt.music': 'off' } }, env => {
  const audio = env.create(); audio.start(); audio.update(0, 0, EMPTY_PLACES, true);
  const ctx = env.contexts[0]; ctx.advance(1);
  for (const cue of ['join', 'seat', 'kick', 'depart']) { assert.equal(audio.play(cue), true); ctx.advance(2); }
  assert.equal(audio.play('transit'), true); assert.equal(audio.play('depart'), false, 'aliases cannot double the departure chime'); ctx.advance(2);
  let before = ctx.starts.length; assert.equal(audio.play('step', 0), true);
  const first = ctx.starts[before].source.frequency.events[0].value; assert.equal(audio.play('step', 1), false); ctx.advance(.2);
  before = ctx.starts.length; assert.equal(audio.play('step', 1), true);
  const second = ctx.starts[before].source.frequency.events[0].value;
  assert.ok(Math.abs(second / first - .89) < 1e-8, 'alternate footsteps use the original lower voicing');
  assert.equal(audio.cue('toString'), false); assert.equal(audio.play('constructor'), false);
});

console.log(`${passed} merged ambience checks passed.`);
