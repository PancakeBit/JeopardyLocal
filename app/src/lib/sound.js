// Synthesized game-show audio via Web Audio — zero assets, zero network.
// Everything routes through a master compressor so layered voices can be
// loud without clipping. AudioContext unlocks on first pointer interaction.
//
// Voice palette:
//   bell(f)   sine + octave partial, fast decay — marimba/bell hybrid
//   stab(f)   two detuned saws through a lowpass — brass-ish chord stab
//   thud(f)   sine pitch-drop — physical impact body
//   noise()   filtered white-noise burst — clicks, sparkle, cymbals

let ctx = null;
let master = null;

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createDynamicsCompressor();
    master.threshold.value = -18;
    master.knee.value = 24;
    master.ratio.value = 6;
    master.attack.value = 0.002;
    master.release.value = 0.12;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    () => {
      try {
        ac();
      } catch {
        /* no audio */
      }
    },
    { once: true }
  );
}

// One oscillator voice with an exponential-decay envelope.
// opts: { type, gain, glideTo, glideIn, attack, filter: {type, freq, sweepTo}, detune, vibrato }
function osc(freq, start, dur, opts = {}) {
  const c = ac();
  const t = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = opts.type || 'sine';
  o.frequency.setValueAtTime(opts.glideIn || freq, t);
  if (opts.glideIn) o.frequency.exponentialRampToValueAtTime(freq, t + Math.min(0.05, dur / 3));
  if (opts.glideTo) o.frequency.exponentialRampToValueAtTime(opts.glideTo, t + dur);
  if (opts.detune) o.detune.value = opts.detune;

  if (opts.vibrato) {
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    lfo.frequency.value = opts.vibrato.rate || 7;
    lfoGain.gain.value = opts.vibrato.depth || 12;
    lfo.connect(lfoGain).connect(o.frequency);
    lfo.start(t);
    lfo.stop(t + dur + 0.05);
  }

  const attack = opts.attack ?? 0.004;
  const peak = opts.gain ?? 0.15;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  let node = o;
  if (opts.filter) {
    const f = c.createBiquadFilter();
    f.type = opts.filter.type || 'lowpass';
    f.frequency.setValueAtTime(opts.filter.freq, t);
    if (opts.filter.sweepTo) f.frequency.exponentialRampToValueAtTime(opts.filter.sweepTo, t + dur);
    f.Q.value = opts.filter.q ?? 1;
    o.connect(f);
    node = f;
  }
  node.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

// Filtered white-noise burst (clicks, sparkle, cymbal wash).
function noise(start, dur, opts = {}) {
  const c = ac();
  const t = c.currentTime + start;
  const len = Math.ceil(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = opts.type || 'bandpass';
  f.frequency.setValueAtTime(opts.freq || 4000, t);
  if (opts.sweepTo) f.frequency.exponentialRampToValueAtTime(opts.sweepTo, t + dur);
  f.Q.value = opts.q ?? 0.8;
  const g = c.createGain();
  g.gain.setValueAtTime(opts.gain ?? 0.08, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
  src.stop(t + dur + 0.02);
}

// Bell voice: fundamental + octave partial, fast decay.
function bell(freq, start, dur, gain = 0.14) {
  osc(freq, start, dur, { type: 'sine', gain });
  osc(freq * 2, start, dur * 0.6, { type: 'sine', gain: gain * 0.35 });
  osc(freq * 3.01, start, dur * 0.3, { type: 'sine', gain: gain * 0.12 });
}

// Brass-ish stab: detuned saw pair through a closing lowpass.
function stab(freq, start, dur, gain = 0.07) {
  const filter = { type: 'lowpass', freq: freq * 6, sweepTo: freq * 2.2, q: 0.7 };
  osc(freq, start, dur, { type: 'sawtooth', gain, detune: -7, filter });
  osc(freq, start, dur, { type: 'sawtooth', gain, detune: 7, filter });
  osc(freq / 2, start, dur, { type: 'triangle', gain: gain * 0.9 });
}

const safe = (fn) => () => {
  try {
    fn();
  } catch {
    /* audio unavailable */
  }
};

export const Sound = {
  // Board blip: bright bell pickup — "a clue is coming."
  select: safe(() => {
    bell(659, 0, 0.14, 0.12);
    bell(988, 0.09, 0.22, 0.14);
  }),

  // The slam: square stab + sub-drop body + contact click.
  buzz: safe(() => {
    noise(0, 0.012, { type: 'highpass', freq: 2500, gain: 0.1 });
    osc(330, 0, 0.16, { type: 'square', gain: 0.11, filter: { type: 'lowpass', freq: 1800 } });
    osc(150, 0, 0.22, { type: 'sine', gain: 0.22, glideTo: 55 });
  }),

  // Right answer: rising bell arpeggio with a sparkle tail.
  correct: safe(() => {
    [523, 659, 784, 1047].forEach((f, i) => bell(f, i * 0.085, i === 3 ? 0.5 : 0.16));
    noise(0.26, 0.35, { type: 'highpass', freq: 6000, gain: 0.035 });
  }),

  // Wrong: the classic double womp — saw glides with a closing filter.
  wrong: safe(() => {
    osc(220, 0, 0.22, {
      type: 'sawtooth',
      gain: 0.1,
      glideTo: 165,
      filter: { type: 'lowpass', freq: 1200, sweepTo: 350 },
    });
    osc(175, 0.24, 0.42, {
      type: 'sawtooth',
      gain: 0.11,
      glideTo: 98,
      filter: { type: 'lowpass', freq: 900, sweepTo: 220 },
      vibrato: { rate: 9, depth: 6 },
    });
  }),

  // Time's up: descending triplet, last note sagging with vibrato.
  timeUp: safe(() => {
    osc(494, 0, 0.15, { type: 'triangle', gain: 0.13 });
    osc(440, 0.19, 0.15, { type: 'triangle', gain: 0.13 });
    osc(349, 0.38, 0.5, { type: 'triangle', gain: 0.14, vibrato: { rate: 6, depth: 10 } });
  }),

  // Reveal: rising gliss lands on a soft bell.
  reveal: safe(() => {
    osc(440, 0, 0.28, { type: 'sine', gain: 0.09, glideTo: 880 });
    bell(880, 0.26, 0.4, 0.12);
  }),

  // Fanfare: three brass stabs, bell run, cymbal wash.
  win: safe(() => {
    stab(262, 0, 0.22);
    stab(330, 0.22, 0.22);
    stab(392, 0.44, 0.55, 0.08);
    [523, 659, 784, 1047, 1319].forEach((f, i) => bell(f, 0.55 + i * 0.07, 0.35, 0.1));
    noise(0.44, 0.9, { type: 'highpass', freq: 5000, gain: 0.05 });
  }),

  // Lobby join: bouncy two-note pop with a pitch bend up.
  join: safe(() => {
    bell(587, 0, 0.1, 0.09);
    osc(880, 0.08, 0.16, { type: 'sine', gain: 0.1, glideIn: 740 });
  }),

  // Countdown tick (last seconds): quiet woodblock.
  tick: safe(() => {
    noise(0, 0.015, { type: 'bandpass', freq: 2200, q: 2, gain: 0.07 });
    osc(1760, 0, 0.045, { type: 'sine', gain: 0.06 });
  }),
};
