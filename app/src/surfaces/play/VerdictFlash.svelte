<script>
  /**
   * Judge feedback on your team (§7.3): 300ms full-screen flash —
   * correct-deep + "+$400" flying up toward your chip, wrong-deep + "−$400"
   * sinking, or the gold "AS A QUESTION!" stamp for a format free pass
   * (no money). Purely decorative; the aria-live region in Play announces.
   */
  import Stamp from '../../lib/components/Stamp.svelte';

  let { kind, amount = 0 } = $props();
</script>

<div class="flash {kind}" aria-hidden="true">
  {#if kind === 'format'}
    <Stamp text="AS A QUESTION!" kind="format" />
  {:else}
    <span class="amount {kind}">{kind === 'correct' ? '+' : '−'}${amount}</span>
  {/if}
</div>

<style>
  .flash {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    animation: flash-bg 900ms var(--ease-out) forwards;
  }
  .flash.correct {
    background: var(--color-correct-deep);
  }
  .flash.wrong {
    background: var(--color-wrong-deep);
  }
  .flash.format {
    background: color-mix(in oklch, var(--color-stage-950) 75%, transparent);
    animation: flash-bg 1200ms var(--ease-out) forwards;
  }

  .amount {
    font-family: var(--font-display);
    font-size: clamp(3rem, 18vw, 5rem);
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  .amount.correct {
    color: var(--color-gold-400);
    text-shadow: 3px 3px 0 var(--color-gold-600);
    animation: fly-up 900ms var(--ease-out) forwards;
  }
  .amount.wrong {
    color: var(--color-ink-100);
    animation: sink 900ms var(--ease-out) forwards;
  }

  /* Full flash for the first ~300ms, then fade out. */
  @keyframes flash-bg {
    0%,
    33% {
      opacity: 1;
    }
    100% {
      opacity: 0;
    }
  }
  @keyframes fly-up {
    0% {
      translate: 0 10vh;
      opacity: 0;
    }
    15% {
      opacity: 1;
    }
    100% {
      translate: 0 -34vh;
      opacity: 0;
    }
  }
  @keyframes sink {
    0% {
      translate: 0 -6vh;
      opacity: 0;
    }
    15% {
      opacity: 1;
    }
    100% {
      translate: 0 26vh;
      opacity: 0;
    }
  }

  /* §13: the flash (feedback) stays; the money stops traveling. */
  @media (prefers-reduced-motion: reduce) {
    .amount.correct,
    .amount.wrong {
      animation: hold-fade 900ms ease-out forwards;
    }
    @keyframes hold-fade {
      0%,
      60% {
        opacity: 1;
      }
      100% {
        opacity: 0;
      }
    }
  }
</style>
