<script>
  /** Brand lockup: JEOPARDY (Alfa Slab gold, hard offset shadow) + local (Rubik). */
  let { big = false } = $props();
</script>

<span class="logo" class:big>
  <span class="jeopardy">JEOPARDY</span><span class="local">local</span>
</span>

<style>
  .logo {
    display: inline-block;
    white-space: nowrap;
  }
  .jeopardy {
    font-family: var(--font-display);
    color: var(--color-gold-400);
    letter-spacing: 0.06em;
    font-size: 1.25rem;
    text-shadow: 2px 2px 0 var(--color-gold-600);
  }
  .local {
    font-family: var(--font-sans);
    font-weight: 600;
    color: var(--color-ink-100);
    font-size: 0.8rem;
    margin-left: 0.35em;
    letter-spacing: 0.05em;
  }
  .big .jeopardy {
    font-size: clamp(3rem, 9vw, 6.5rem);
    text-shadow: 5px 5px 0 var(--color-gold-600), 10px 10px 0 var(--color-stage-950);
  }
  .big .local {
    font-size: clamp(1.2rem, 3vw, 2.2rem);
  }
</style>
