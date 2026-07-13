<script>
  /**
   * Landing surface (DESIGN.md §9) — the theater door.
   * One decision: host or join. Guests arriving via ?code=XXXX skip the decision.
   * Behavior ported verbatim from public/index.html:
   *   - submit stashes sessionStorage.joinCode (trimmed, uppercased) + joinName (trimmed) → play.html
   *   - ?code= prefills the room code and moves focus to the name field
   *   - sessionStorage.joinError (set by the play page bounce) surfaces once, then clears
   */
  import Logo from '../../lib/components/Logo.svelte';
  import CodeSlab from '../../lib/components/CodeSlab.svelte';

  const sharedRaw = new URLSearchParams(location.search).get('code');
  const shared = sharedRaw ? sharedRaw.trim().toUpperCase() : '';
  // Fast path only when the shared code is a plausible room code; malformed
  // params fall back to the full form (prefilled) so the pattern check can act.
  const fastPath = /^[A-Z]{4}$/.test(shared);

  let code = $state(shared);
  let name = $state('');
  let error = $state('');
  let nameEl;

  // Surface a join error bounced back from play.html (read once, then clear).
  const bounced = sessionStorage.getItem('joinError');
  if (bounced) {
    sessionStorage.removeItem('joinError');
    error = bounced;
  }

  $effect(() => {
    // Share link prefills the room code; player only types a name.
    if (shared && nameEl) nameEl.focus();
  });

  function submit(e) {
    e.preventDefault();
    sessionStorage.setItem('joinCode', code.trim().toUpperCase());
    sessionStorage.setItem('joinName', name.trim());
    location.href = 'play.html';
  }

  function onCodeInput(e) {
    code = e.currentTarget.value.toUpperCase();
  }

  // For whoever opens the console instead of buzzing:
  console.log(
    '%cJEOPARDY%clocal',
    'font-weight:bold;font-size:20px;color:#ffc933;',
    'font-size:12px;color:#f7f5ff;',
    "\n…and the category is: 'People Who Read Consoles' for $400."
  );

  /* Set dressing: static gold 4-point star sparks, scattered, ≤8% opacity. */
  const sparks = [
    { x: '7%', y: '14%', s: 26, r: 12, o: 0.07 },
    { x: '21%', y: '76%', s: 16, r: -20, o: 0.06 },
    { x: '44%', y: '6%', s: 14, r: 30, o: 0.05 },
    { x: '68%', y: '88%', s: 22, r: 8, o: 0.07 },
    { x: '86%', y: '10%', s: 30, r: -14, o: 0.08 },
    { x: '93%', y: '54%', s: 15, r: 24, o: 0.05 },
    { x: '10%', y: '46%', s: 18, r: -8, o: 0.06 },
    { x: '77%', y: '34%', s: 13, r: 40, o: 0.05 },
  ];
</script>

<main class="landing" class:fast={fastPath}>
  <!-- Star sparks: set dressing, not noise -->
  <div class="sparks" aria-hidden="true">
    {#each sparks as sp}
      <svg
        class="spark"
        style="left: {sp.x}; top: {sp.y}; width: {sp.s}px; height: {sp.s}px; opacity: {sp.o}; rotate: {sp.r}deg; --tw: {sp.r % 5}"
        viewBox="0 0 24 24"
        fill="var(--color-gold-400)"
      >
        <path
          d="M12 0C12.9 6.6 17.4 11.1 24 12C17.4 12.9 12.9 17.4 12 24C11.1 17.4 6.6 12.9 0 12C6.6 11.1 11.1 6.6 12 0Z"
        />
      </svg>
    {/each}
  </div>

  <header class="lockup">
    <Logo big />
  </header>

  <div class="slabs">
    <!-- JOIN — the common path: larger, gold-bordered, first in DOM and on mobile -->
    <section class="join-slab slab" aria-labelledby="join-title">
      <h1 class="join-title" id="join-title">Join a game</h1>

      {#if fastPath}
        <p class="joining-line">
          Joining room <CodeSlab code={shared} />
        </p>
      {/if}

      <form onsubmit={submit}>
        {#if !fastPath}
          <div class="field-group">
            <label class="field-label" for="join-code">Room code</label>
            <input
              id="join-code"
              class="field code-field"
              value={code}
              oninput={onCodeInput}
              placeholder="····"
              maxlength="4"
              pattern={'[A-Za-z]{4}'}
              autocomplete="off"
              autocapitalize="characters"
              spellcheck="false"
              aria-describedby="join-error"
              required
            />
          </div>
        {/if}

        <div class="field-group">
          <label class="field-label" for="join-name">Your name</label>
          <input
            id="join-name"
            class="field name-field"
            bind:this={nameEl}
            bind:value={name}
            placeholder="Your name"
            maxlength="20"
            autocomplete="off"
            spellcheck="false"
            enterkeyhint="go"
            aria-describedby="join-error"
            required
          />
        </div>

        <button class="btn btn-primary join-btn" type="submit">Join</button>
      </form>

      <!-- Error slot: always-mounted live region so bounce messages announce -->
      <div class="error-slot" id="join-error" aria-live="polite">
        {#if error}
          <p class="error-slab">{error}</p>
        {/if}
      </div>
    </section>

    <!-- HOST — secondary. Collapses to a text link on the ?code= fast path. -->
    {#if fastPath}
      <a class="host-link" href="host.html">Want to host a game instead?</a>
    {:else}
      <section class="host-slab slab" aria-labelledby="host-title">
        <h2 class="host-title" id="host-title">Host a game</h2>
        <p class="host-line">Build a board, run the show.</p>
        <a class="btn btn-ghost host-btn" href="host.html">Host</a>
      </section>
    {/if}
  </div>
</main>

<style>
  /* ---------- Stage ---------- */
  .landing {
    position: relative;
    overflow: hidden;
    min-height: 100vh;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: clamp(32px, 6vh, 64px);
    padding: 48px 20px 64px;
    background: var(--color-stage-950);
  }

  .sparks {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .spark {
    position: absolute;
    /* Twinkle: each spark breathes on its own slow cycle. */
    animation: twinkle 6s ease-in-out infinite;
    animation-delay: calc(var(--tw, 0) * 1.3s);
  }
  @keyframes twinkle {
    0%,
    100% {
      filter: brightness(1);
      scale: 1;
    }
    50% {
      filter: brightness(2.2);
      scale: 1.15;
    }
  }

  .lockup {
    rotate: var(--tilt-1);
    animation: rise var(--t-scene) var(--ease-out) both;
    transition: rotate var(--t-quick) var(--ease-pop);
  }
  /* The sign wobbles if you poke it. */
  .lockup:hover {
    rotate: calc(var(--tilt-1) * -1.6);
  }

  /* ---------- Slab layout: asymmetric, not twin cards ---------- */
  .slabs {
    width: 100%;
    max-width: 400px;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 36px;
  }

  @media (min-width: 720px) {
    .slabs {
      max-width: 880px;
      grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
      align-items: start;
      gap: 48px;
    }
    /* Host sits lower and smaller — clearly the side door, not a twin. */
    .host-slab {
      margin-top: 44px;
    }
  }

  /* ---------- Join slab (primary) ---------- */
  .join-slab {
    rotate: var(--tilt-1);
    border-color: var(--color-gold-400);
    padding: 28px 28px 24px;
    animation: rise var(--t-scene) var(--ease-out) both;
  }
  @media (min-width: 720px) {
    .join-slab {
      padding: 36px 36px 28px;
    }
  }

  .join-title {
    margin: 0 0 20px;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 2rem;
    line-height: 1.15;
    text-transform: uppercase;
    color: var(--color-ink-100);
  }

  form {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .field-group {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .field-label {
    font-size: 0.875rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--color-ink-300);
  }

  .field {
    width: 100%;
    box-sizing: border-box;
    min-height: 48px;
  }

  /* Room code as a physical prop: Alfa Slab, tracked, auto-uppercase */
  .code-field {
    font-family: var(--font-display);
    font-size: 1.75rem;
    letter-spacing: 0.3em;
    text-transform: uppercase;
    text-align: center;
    text-indent: 0.3em; /* re-center: letter-spacing trails the last glyph */
    color: var(--color-gold-400);
    padding-top: 8px;
    padding-bottom: 8px;
  }
  .code-field::placeholder {
    color: var(--color-ink-300);
    opacity: 1; /* Firefox dims placeholders by default */
  }

  .name-field {
    font-size: 1.125rem;
  }

  .join-btn {
    margin-top: 4px;
    width: 100%;
    min-height: 56px;
    font-size: 1.25rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  /* ---------- Fast path (?code=) ---------- */
  .fast .slabs {
    max-width: 440px;
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
  }
  .fast .join-slab {
    width: 100%;
  }
  .joining-line {
    margin: 0 0 20px;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 1.125rem;
    color: var(--color-ink-300);
  }
  .host-link {
    display: inline-block;
    padding: 12px 16px; /* ≥48px touch target */
    color: var(--color-ink-300);
    font-size: 1rem;
    text-decoration: underline;
    text-underline-offset: 3px;
    border-radius: var(--radius-sm);
  }
  .host-link:hover {
    color: var(--color-ink-100);
  }

  /* ---------- Error slot ---------- */
  .error-slab {
    margin: 16px 0 0;
    padding: 12px 16px;
    background: var(--color-wrong-deep);
    border: 3px solid var(--color-wrong);
    border-radius: var(--radius-sm);
    color: var(--color-ink-100); /* §13: --wrong on --wrong-deep fails AA */
    font-weight: 700;
    animation: slide-down var(--t-quick) var(--ease-out) both;
  }

  /* ---------- Host slab (secondary) ---------- */
  .host-slab {
    rotate: var(--tilt-2);
    background: var(--color-stage-800);
    padding: 24px;
    animation: rise var(--t-scene) var(--ease-out) 80ms both;
  }
  .host-title {
    margin: 0 0 8px;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 1.375rem;
    line-height: 1.15;
    text-transform: uppercase;
    color: var(--color-ink-100);
  }
  .host-line {
    margin: 0 0 20px;
    color: var(--color-ink-300);
    font-size: 1.125rem;
  }
  .host-btn {
    width: 100%;
    min-height: 48px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  /* ---------- Motion (tokens zero out under reduced motion: appear, don't travel) ---------- */
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
  @keyframes slide-down {
    from {
      opacity: 0;
      transform: translateY(-8px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .lockup,
    .join-slab,
    .host-slab,
    .error-slab,
    .spark {
      animation: none;
    }
    .lockup,
    .lockup:hover {
      rotate: none;
      transition: none;
    }
  }
</style>
