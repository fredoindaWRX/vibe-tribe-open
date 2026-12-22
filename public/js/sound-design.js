// Original station score: "Windowlight". The composition and cue voicings were
// written for Vibe Tribe; the audio engine supplies the managed voice renderer.
// This module creates no AudioContext, AudioNode, listener, or timer.
export const SCORE_NAME = 'Windowlight';
export const BEAT = 60 / 76;
const MIDI = n => 440 * 2 ** ((n - 69) / 12);
export const SCORE = Object.freeze([
  [[48, 55, 59, 64, 69], [76, 79, 83]],
  [[45, 52, 55, 60, 67], [81, 76, 72]],
  [[41, 48, 52, 57, 64], [74, 72, 69]],
  [[43, 50, 57, 60, 64], [79, 76, 74]],
  [[48, 55, 59, 62, 64], [76, 74, 71]],
  [[45, 52, 55, 59, 64], [72, 76, 79]],
  [[41, 48, 55, 57, 64], [81, 79, 76]],
  [[43, 50, 55, 57, 62], [74, 71, null]],
].map(bar => Object.freeze(bar.map(notes => Object.freeze(notes)))));

// schedule(hz, time, duration, peak, { type, attack, pan, end }) returns whether
// the engine admitted that voice. One scheduler owns the entire eight-bar score.
export function createScore(schedule) {
  let next = null, step = 0;
  return {
    reset() { next = null; step = 0; },
    tick(t) {
      if (!Number.isFinite(t) || t < 0) return;
      if (next === null || next < t - 0.3) next = t + 0.045;
      // At most two half-beats per frame. Missed background beats are discarded.
      for (let count = 0; count < 2 && next < t + 0.19; count++) {
        const at = Math.max(next, t), [voicing, line] = SCORE[Math.floor(step / 8) % SCORE.length], pos = step % 8;
        if (pos === 0) voicing.forEach((n, i) => schedule(MIDI(n), at + i * 0.036, BEAT * 4.23,
          i === 0 ? 0.048 : 0.019, { type: 'sine', attack: 0.32, pan: (i - 2) * 0.22 }));
        const note = line[[1, 4, 6].indexOf(pos)];
        if (note) {
          schedule(MIDI(note), at, BEAT * 1.8, 0.068, { type: 'triangle', attack: 0.028, pan: 0.22 });
          schedule(MIDI(note), at + BEAT * 0.75, BEAT * 1.3, 0.012, { type: 'sine', attack: 0.05, pan: -0.45 });
        }
        step = (step + 1) % (8 * SCORE.length);
        next += BEAT / 2;
      }
    },
  };
}

// Windows build cues are retained, with the additional jump/landing/focus and
// success cues from the continuation. Entries: Hz, offset, seconds, peak, end Hz.
export const CUES = Object.freeze({
  join: [[440, 0, .43, .12], [659.25, .08, .42, .10], [880, .17, .35, .07]],
  interact: [[523.25, 0, .12, .14], [698.46, .048, .16, .08]],
  greet: [[587.33, 0, .18, .12], [783.99, .085, .22, .09]],
  seat: [[235, 0, .12, .15, 130]],
  kick: [[165, 0, .14, .23, 55], [106, .018, .06, .11, 58]],
  depart: [[440, 0, .38, .12], [554.37, .14, .38, .11], [659.25, .28, .44, .09]],
  arrive: [[659.25, 0, .38, .12], [554.37, .13, .36, .10], [440, .26, .40, .09]],
  step: [[360, 0, .055, .09, 95], [1500, 0, .032, .026, 440]],
  jump: [[180, 0, .17, .065, 310]],
  land: [[85, 0, .16, .1, 45]],
  success: [[523.25, 0, .32, .055], [659.25, .1, .32, .055], [783.99, .2, .32, .055]],
  focus: [[261.63, 0, .85, .06], [392, .15, .85, .06]],
});

export function playCue(schedule, t, kind, variant = 0) {
  if (!Object.hasOwn(CUES, kind)) return false;
  const alternating = Math.abs(Math.trunc(Number(variant) || 0)) % 2;
  const pitch = kind === 'step' && alternating ? .89 : 1;
  let played = false;
  for (const [hz, offset, duration, peak, end] of CUES[kind]) {
    const admitted = schedule(hz * pitch, t + offset, duration, peak, {
      type: kind === 'step' ? 'triangle' : 'sine',
      attack: kind === 'step' ? .006 : kind === 'focus' ? .15 : .016,
      pan: kind === 'step' ? (alternating ? -.3 : .3) : 0,
      end: (end ?? hz) * pitch,
    });
    played = !!admitted || played;
  }
  return played;
}
