<script>
  /**
   * Answer countdown (DESIGN.md M7): giant digit + continuous ring sweep.
   * Color path gold → urgent (2s) → wrong (1s); ≤2s digit shakes per tick.
   * deadline: epoch ms (active.answerDeadline); total: answerSeconds.
   */
  let { deadline, total = 5, big = false } = $props();

  let now = $state(Date.now());
  const reduced =
    typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  $effect(() => {
    let raf;
    const loop = () => {
      now = Date.now();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });

  const msLeft = $derived(Math.max(0, deadline - now));
  const seconds = $derived(Math.ceil(msLeft / 1000));
  const frac = $derived(total > 0 ? msLeft / (total * 1000) : 0);
  const tone = $derived(seconds <= 1 ? 'wrong' : seconds <= 2 ? 'urgent' : 'gold');
</script>

<div class="countdown {tone}" class:big class:shake={!reduced && seconds <= 2 && seconds > 0}>
  <div class="ring" style:--frac={frac} aria-hidden="true"></div>
  {#key seconds}
    <span class="digit" class:pop={!reduced}>{seconds}</span>
  {/key}
</div>

<style>
  .countdown {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.2em;
    height: 2.2em;
    font-size: clamp(2.5rem, 8vw, 5rem);
  }
  .countdown.big {
    font-size: clamp(4rem, 12vw, 10rem);
  }
  .ring {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: conic-gradient(currentColor calc(var(--frac) * 360deg), transparent 0);
    -webkit-mask: radial-gradient(closest-side, transparent 88%, black 90%);
    mask: radial-gradient(closest-side, transparent 88%, black 90%);
    opacity: 0.8;
  }
  .digit {
    font-family: var(--font-display);
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }
  .digit.pop {
    animation: tick-pop 120ms var(--ease-out);
  }
  .gold {
    color: var(--color-gold-400);
  }
  .urgent {
    color: var(--color-urgent);
  }
  .wrong {
    color: var(--color-wrong);
  }
  .shake {
    animation: tick-shake 1s steps(2) infinite;
  }
  @keyframes tick-pop {
    from {
      scale: 1.15;
    }
    to {
      scale: 1;
    }
  }
  @keyframes tick-shake {
    0%, 100% {
      translate: 0 0;
    }
    25% {
      translate: 4px 0;
    }
    75% {
      translate: -4px 0;
    }
  }
</style>
