// Brand-palette confetti with a reduced-motion kill switch (DESIGN.md §6.8, §13).

import confetti from 'canvas-confetti';

const BRAND = ['#ffc933', '#ffd970', '#1c1ce0', '#ff6a4d'];

export const reducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Two bursts from the bottom corners — winner entry. */
export function winnerBurst() {
  if (reducedMotion()) return;
  const opts = { colors: BRAND, particleCount: 120, spread: 70, startVelocity: 55, zIndex: 20 };
  confetti({ ...opts, origin: { x: 0.1, y: 1 }, angle: 60 });
  confetti({ ...opts, origin: { x: 0.9, y: 1 }, angle: 120 });
}

/** Lazy drizzle for ~8s after the winner lands. Returns a stop function. */
export function winnerDrizzle() {
  if (reducedMotion()) return () => {};
  const end = Date.now() + 8000;
  let raf;
  (function frame() {
    confetti({
      colors: BRAND,
      particleCount: 2,
      spread: 100,
      startVelocity: 20,
      ticks: 200,
      origin: { x: Math.random(), y: -0.05 },
      zIndex: 20,
    });
    if (Date.now() < end) raf = setTimeout(frame, 250);
  })();
  return () => clearTimeout(raf);
}

/** ~20-particle micro-burst — phone "you got drafted" moment (DESIGN.md §7.1). */
export function microBurst() {
  if (reducedMotion()) return;
  confetti({
    colors: BRAND,
    particleCount: 20,
    spread: 55,
    startVelocity: 30,
    origin: { x: 0.5, y: 0.55 },
    zIndex: 20,
  });
}
