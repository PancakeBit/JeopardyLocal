<script>
  /** Room code as a physical prop (DESIGN.md §5.4) — identical on every surface. */
  let { code = '····', big = false } = $props();
</script>

<span class="code-slab" class:big aria-label="Room code {code}">
  <span class="code">{code}</span>
</span>

<style>
  .code-slab {
    display: inline-block;
    rotate: var(--tilt-2);
    background: var(--color-stage-800);
    border: var(--border-chunk);
    border-radius: var(--radius-sm);
    box-shadow: var(--shadow-flat);
    padding: 4px 14px 4px 18px;
  }
  .code-slab.big {
    padding: 12px 32px 12px 44px;
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-set);
  }
  .code {
    font-family: var(--font-display);
    color: var(--color-gold-400);
    letter-spacing: 0.25em;
    font-size: 1.25rem;
  }
  .big .code {
    font-size: clamp(3rem, 9vw, 8rem);
  }
  @media (prefers-reduced-motion: reduce) {
    .code-slab {
      rotate: none;
    }
  }
</style>
