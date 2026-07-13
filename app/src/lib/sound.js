// Synthesized game-show sounds via Web Audio — no asset files, no network.
// Port of public/js/shared.js Sound, plus the approved `join` blip.
// AudioContext unlocks on the page's first pointer interaction.

let ctx = null;

function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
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

function tone(freq, start, dur, type = 'sine', gain = 0.15, glideTo = null) {
  const c = ac();
  const t = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

const safe = (fn) => () => {
  try {
    fn();
  } catch {
    /* audio unavailable */
  }
};

export const Sound = {
  select: safe(() => {
    tone(523, 0, 0.1);
    tone(784, 0.09, 0.16);
  }),
  buzz: safe(() => tone(330, 0, 0.22, 'square', 0.12)),
  correct: safe(() => {
    tone(523, 0, 0.11);
    tone(659, 0.1, 0.11);
    tone(784, 0.2, 0.28);
  }),
  wrong: safe(() => tone(200, 0, 0.4, 'sawtooth', 0.12, 120)),
  timeUp: safe(() => {
    tone(440, 0, 0.14, 'triangle');
    tone(440, 0.18, 0.14, 'triangle');
    tone(349, 0.36, 0.3, 'triangle');
  }),
  reveal: safe(() => tone(587, 0, 0.25, 'sine', 0.12, 880)),
  win: safe(() => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, i === 3 ? 0.5 : 0.14, 'triangle'))),
  // New: lobby join blip — short and cheap, lobbies get chatty (DESIGN.md §11).
  join: safe(() => {
    tone(660, 0, 0.07, 'triangle', 0.1);
    tone(880, 0.07, 0.1, 'triangle', 0.1);
  }),
};
