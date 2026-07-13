<script>
  /**
   * §7.1 waiting room — lobby / intro (and editing, which the old play.js
   * treated as lobby). Never shows the spiel text: heads up at the TV.
   * team: my team object or null (unassigned).
   */
  let { s, team } = $props();
</script>

<main class="waiting">
  <h1 class="headline tilt-1">YOU'RE IN!</h1>

  {#if team}
    {#key team.name}
      <div class="chip mine pop">
        <span class="chip-name">{team.name}</span>
      </div>
    {/key}
  {:else}
    <div class="chip unknown bob" aria-hidden="true">?</div>
  {/if}

  <div class="status" aria-live="polite">
    {#if s.state === 'intro'}
      <p>
        Eyes up — your host is explaining the rules. You'll have
        <strong class="gold">{s.answerSeconds}s</strong> once you buzz. Answer as a
        <strong class="gold">QUESTION</strong>!
      </p>
    {:else if team}
      <p>You're on <strong>{team.name}</strong>. Waiting for the host to start…</p>
    {:else}
      <p>Waiting for the host to put you on a team…</p>
    {/if}
  </div>
</main>

<style>
  .waiting {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 28px;
    text-align: center;
    padding: 24px 16px;
  }

  .headline {
    font-family: var(--font-display);
    font-weight: 400;
    color: var(--color-gold-400);
    text-shadow: 4px 4px 0 var(--color-gold-600);
    font-size: clamp(2.5rem, 13vw, 3.5rem);
    line-height: 1.15;
    margin: 0;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 64px;
    padding: 12px 28px;
    background: var(--color-stage-800);
    border: var(--border-chunk);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-set);
    rotate: var(--tilt-2);
  }
  .chip-name {
    font-weight: 700;
    font-size: 1.5rem;
  }
  .chip.mine {
    border-color: var(--color-gold-400);
  }
  /* Being drafted feels good: chip pops in with the celebration ease. */
  .chip.pop {
    animation: chip-pop var(--t-quick) var(--ease-pop) backwards;
  }
  .chip.unknown {
    font-family: var(--font-display);
    font-size: 2rem;
    color: var(--color-ink-300);
    min-width: 64px;
    animation: bob 2.4s ease-in-out infinite;
  }

  .status {
    max-width: 34ch;
    font-size: 1.125rem;
    color: var(--color-ink-300);
  }
  .status p {
    margin: 0;
  }
  .status strong {
    color: var(--color-ink-100);
  }
  .status strong.gold {
    color: var(--color-gold-400);
  }

  @keyframes chip-pop {
    from {
      opacity: 0;
      scale: 0.6;
    }
    to {
      opacity: 1;
      scale: 1;
    }
  }
  @keyframes bob {
    0%,
    100% {
      translate: 0 0;
    }
    50% {
      translate: 0 -8px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .headline {
      rotate: none;
    }
    .chip {
      rotate: none;
    }
    .chip.bob {
      animation: none; /* static placeholder (§7.1) */
    }
    .chip.pop {
      animation: fade-in 150ms ease-out backwards; /* feedback stays, travel stops */
    }
    @keyframes fade-in {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }
  }
</style>
