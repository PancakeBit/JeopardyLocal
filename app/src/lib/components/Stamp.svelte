<script>
  /**
   * Verdict stamp (DESIGN.md M9): CORRECT! / WRONG / TIME! / AS A QUESTION!
   * Slams in at 1.4→1 scale with tilt; reduced-motion: fades.
   * kind: correct | wrong | time | format | gold
   */
  let { text, kind = 'gold' } = $props();
</script>

<div class="stamp {kind}" role="status">
  <span class="stamp-text">{text}</span>
</div>

<style>
  .stamp {
    display: inline-block;
    rotate: var(--tilt-3);
    padding: 12px 32px;
    border: var(--border-chunk);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-hero);
    animation: slam 300ms var(--ease-pop) backwards;
  }
  .stamp-text {
    font-family: var(--font-display);
    font-size: clamp(2rem, 5.5vw, 4.5rem);
    line-height: 1.1;
    text-transform: uppercase;
    white-space: nowrap;
  }
  .correct {
    background: var(--color-correct);
    color: white;
  }
  .wrong {
    background: var(--color-wrong);
    color: white;
  }
  .time {
    background: var(--color-stage-800);
    color: var(--color-urgent);
  }
  .format,
  .gold {
    background: var(--color-stage-800);
    color: var(--color-gold-400);
  }
  @keyframes slam {
    from {
      opacity: 0;
      scale: 1.4;
    }
    to {
      opacity: 1;
      scale: 1;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .stamp {
      rotate: none;
      animation: fade 150ms ease-out backwards;
    }
    @keyframes fade {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }
  }
</style>
