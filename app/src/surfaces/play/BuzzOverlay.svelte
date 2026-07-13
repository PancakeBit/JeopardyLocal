<script>
  /**
   * §7.3 — the buzz overlay, hero of the whole app. Fullscreen while a clue
   * is active: clue text top, status line, and the BUZZ button mounted on its
   * stage-900 housing ring. All nine button states from the DESIGN.md table.
   * Emits player:buzz on pointerdown (via onbuzz) — every ms counts.
   */
  import Countdown from '../../lib/components/Countdown.svelte';
  import Stamp from '../../lib/components/Stamp.svelte';

  let { s, me, myId, connected, buzzResult, slamDone, tooSlowFaded, onbuzz } = $props();

  const active = $derived(s.active);
  const clue = $derived(s.board[active.catIdx].clues[active.clueIdx]);
  const lockedOut = $derived(
    !!me && me.teamId !== null && active.lockedOutTeamIds.includes(me.teamId)
  );
  const amBuzzer = $derived(active.buzzedSocketId === myId);

  // Easter egg: one player in ~10 gets SMASH for the whole night — it's
  // deterministic on their name, so it's THEIR button. Let them discover it.
  const buzzWord = $derived.by(() => {
    const name = me && me.name ? me.name : '';
    let h = 0;
    for (const ch of name) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return h % 10 === 7 ? 'SMASH' : 'BUZZ';
  });
  const buzzerName = $derived.by(() => {
    const c = active.buzzedSocketId ? s.contestants[active.buzzedSocketId] : null;
    return c ? c.name : 'Someone';
  });

  // Disabled logic ported verbatim from public/js/play.js, plus the fast-path
  // lock (buzz:accepted) and the §7.5 disconnected lock.
  const disabled = $derived(
    active.revealed ||
      active.phase !== 'buzzing' ||
      !me ||
      me.teamId === null ||
      lockedOut ||
      !!buzzResult ||
      !connected
  );

  const mode = $derived.by(() => {
    if (active.revealed) return 'revealed';
    if (buzzResult && buzzResult.type === 'you') {
      return slamDone && active.phase === 'answering' && amBuzzer ? 'answering' : 'slam';
    }
    if (active.phase === 'answering' && amBuzzer) return 'answering';
    if (!me || me.teamId === null) return 'noteam';
    if (buzzResult && buzzResult.type === 'beaten' && !tooSlowFaded && !lockedOut)
      return 'tooslow';
    if (active.phase === 'answering') return 'waiting';
    if (lockedOut) return 'locked';
    if (!connected) return 'offline';
    return 'live';
  });

  const status = $derived.by(() => {
    switch (mode) {
      case 'live':
        return 'BUZZ IN!';
      case 'slam':
        return 'You buzzed in!';
      case 'answering':
        return active.timeExpired ? 'Judge’s call…' : '';
      case 'tooslow':
        return `${buzzResult.name} buzzed first!`;
      case 'waiting':
        return active.timeExpired
          ? `Time’s up for ${buzzerName}!`
          : `${buzzerName} is answering…`;
      case 'locked':
        return 'Your team is locked out of this clue.';
      case 'noteam':
        return 'Ask the host to put you on a team.';
      case 'offline':
        return 'Reconnecting…';
      case 'revealed':
        if (active.phase === 'answering' && active.buzzedSocketId === myId) {
          return 'Answer’s up — the host is judging your answer.';
        }
        return 'Answer’s up — next clue soon.';
      default:
        return '';
    }
  });

  const ariaLabel = $derived.by(() => {
    switch (mode) {
      case 'live':
        return 'Buzz in';
      case 'slam':
        return 'You buzzed in';
      case 'tooslow':
        return `Too slow — beaten by ${buzzResult.name}`;
      case 'locked':
        return 'Locked out — your team is locked out of this clue';
      case 'noteam':
        return 'No team — ask the host to put you on a team';
      case 'waiting':
        return `${buzzerName} is answering`;
      case 'offline':
        return 'Reconnecting — buzzer disabled';
      default:
        return 'Buzz';
    }
  });

  let pressed = $state(false);
  function down() {
    if (disabled) return;
    pressed = true;
    onbuzz();
  }
  function up() {
    pressed = false;
  }
  function keyClick(e) {
    // Hardware keyboard Space/Enter (§13): click fires with detail 0.
    if (e.detail === 0 && !disabled) onbuzz();
  }
</script>

<div class="overlay">
  <div class="info">
    <p class="clue">{clue.clue}</p>
  </div>

  <p class="statusline" class:live={mode === 'live'} aria-live="polite">{status}</p>

  <div class="stage">
    {#if mode === 'revealed'}
      <p class="answer">{clue.answer || '(no answer given)'}</p>
    {:else if mode === 'answering'}
      <div class="answering">
        {#if active.timeExpired}
          <Stamp text="TIME!" kind="time" />
        {:else if active.answerDeadline}
          <Countdown deadline={active.answerDeadline} total={s.answerSeconds} big={true} />
        {/if}
        <p class="shout">ANSWER OUT LOUD — <span class="gold">AS A QUESTION!</span></p>
      </div>
    {:else}
      <div class="housing" class:small={mode === 'waiting'}>
        <button
          class="buzz {mode}"
          class:pressed
          aria-disabled={disabled}
          aria-label={ariaLabel}
          onpointerdown={down}
          onpointerup={up}
          onpointercancel={up}
          onpointerleave={up}
          onclick={keyClick}
        >
          {#if mode === 'slam'}
            <span class="ring r1" aria-hidden="true"></span>
            <span class="ring r2" aria-hidden="true"></span>
            <span class="ring r3" aria-hidden="true"></span>
            <span class="label">YOU!</span>
          {:else if mode === 'locked'}
            <svg class="padlock" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M8 10V7a4 4 0 0 1 8 0v3"
                fill="none"
                stroke="currentColor"
                stroke-width="2.6"
                stroke-linecap="round"
              />
              <rect x="4" y="10" width="16" height="11" rx="2.5" fill="currentColor" />
            </svg>
          {:else if mode === 'tooslow'}
            <span class="label small-label">TOO SLOW</span>
          {:else if mode === 'noteam'}
            <span class="label small-label">NO TEAM</span>
          {:else}
            <span class="label">{buzzWord}</span>
          {/if}
        </button>
        {#if mode === 'tooslow'}
          <span class="beaten" aria-hidden="true">beaten by {buzzResult.name}</span>
        {/if}
      </div>
      {#if mode === 'waiting' && active.answerDeadline && !active.timeExpired}
        <div class="spectate-count">
          <Countdown deadline={active.answerDeadline} total={s.answerSeconds} />
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
  .overlay {
    position: fixed;
    inset: 0;
    z-index: var(--z-overlay);
    background: var(--color-stage-950);
    display: grid;
    grid-template-rows: auto auto 1fr;
    grid-template-areas: 'info' 'status' 'stage';
    padding-bottom: calc(12px + env(safe-area-inset-bottom));
  }

  /* Clarity in the content: clue text is axis-aligned, never tilted. */
  .info {
    grid-area: info;
    padding: 20px 20px 8px;
    max-height: 42vh;
    overflow-y: auto;
  }
  .clue {
    margin: 0;
    font-weight: 700;
    font-size: 1.375rem;
    line-height: 1.45;
  }

  .statusline {
    grid-area: status;
    margin: 6px 16px;
    min-height: 1.6em;
    text-align: center;
    font-weight: 700;
    color: var(--color-ink-300);
  }
  .statusline.live {
    color: var(--color-ink-100);
    font-weight: 800;
    font-size: 1.25rem;
    letter-spacing: 0.04em;
    /* M13: synced conceptually with the display's buzzers-live pulse. */
    animation: status-pulse 1.2s ease-in-out infinite;
  }

  .stage {
    grid-area: stage;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    padding: 8px 16px;
  }

  /* §12: landscape keeps clue + buzzer visible side by side. */
  @media (orientation: landscape) and (max-height: 520px) {
    .overlay {
      grid-template-columns: 1fr auto;
      grid-template-rows: 1fr auto;
      grid-template-areas:
        'info stage'
        'status stage';
      align-items: center;
    }
    .info {
      max-height: none;
      align-self: center;
    }
    .stage {
      padding-right: 24px;
    }
  }

  /* --- The button, mounted on its stage-900 housing ring --- */
  .housing {
    --d: min(78vw, 340px);
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: calc(var(--d) + 44px);
    height: calc(var(--d) + 44px);
    border-radius: 999px;
    background: var(--color-stage-900);
    border: var(--border-chunk);
    transition: scale var(--t-quick) var(--ease-out);
    flex: none;
  }
  @media (orientation: landscape) {
    .housing {
      --d: min(78vw, 340px, 45vh);
    }
  }
  /* Waiting/spectate: the dead button gets out of the way — the countdown
     is the useful thing now. */
  .housing.small {
    scale: 0.42;
    margin: calc(var(--d) * -0.28) 0;
  }

  .buzz {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--d);
    height: var(--d);
    border-radius: 999px;
    border: 6px solid var(--color-stage-950);
    background: var(--color-pop-500);
    /* Painted rim light on the top edge — not a gradient wash. */
    box-shadow:
      var(--shadow-hero),
      inset 0 10px 0 0 var(--color-pop-400);
    color: white;
    font-family: var(--font-display);
    font-size: 3rem;
    line-height: 1.15;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
    transition:
      transform 100ms var(--ease-out),
      box-shadow 100ms var(--ease-out),
      background-color 150ms var(--ease-out),
      color 150ms var(--ease-out),
      scale 150ms var(--ease-out);
  }
  .label {
    position: relative;
  }
  .small-label {
    font-size: 1.5rem;
  }

  /* Live: slow 1.2s scale pulse (M13). */
  .buzz.live {
    animation: buzz-pulse 1.2s ease-in-out infinite;
  }

  /* Pressed: instant push-in by the shadow offset — no transition on down. */
  .buzz.pressed {
    transition: none;
    animation: none;
    transform: translate(0.75rem, 0.75rem);
    box-shadow:
      0 0 0 var(--color-stage-950),
      inset 0 6px 0 0 var(--color-pop-600);
    background: var(--color-pop-600);
  }

  /* Chroma removal is the disabled language: locked drops flush, no shadow. */
  .buzz.tooslow,
  .buzz.locked,
  .buzz.waiting,
  .buzz.noteam,
  .buzz.offline {
    background: var(--color-locked);
    box-shadow: none;
    color: var(--color-ink-100);
    cursor: default;
    animation: none;
  }
  /* Too slow: deflate over 150ms (transition above), stamped across. */
  .buzz.tooslow {
    scale: 0.92;
  }

  .padlock {
    width: calc(var(--d) * 0.3);
    height: calc(var(--d) * 0.3);
  }

  /* You got it: gold slam + 3 expanding ring strokes. */
  .buzz.slam {
    background: var(--color-gold-400);
    color: var(--color-ink-900);
    box-shadow: var(--shadow-hero);
    animation: slam-in 300ms var(--ease-pop);
  }
  .ring {
    position: absolute;
    inset: -6px;
    border-radius: 999px;
    border: 4px solid var(--color-gold-300);
    animation: ring-out 700ms var(--ease-out) forwards;
    pointer-events: none;
  }
  .ring.r2 {
    animation-delay: 120ms;
  }
  .ring.r3 {
    animation-delay: 240ms;
  }

  .beaten {
    position: absolute;
    left: 50%;
    top: 50%;
    translate: -50% 40%;
    rotate: var(--tilt-3);
    background: var(--color-stage-950);
    color: var(--color-ink-100);
    border: 3px solid var(--color-ink-300);
    border-radius: var(--radius-sm);
    padding: 6px 14px;
    font-weight: 800;
    font-size: 1rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    white-space: nowrap;
    animation: slam-in 300ms var(--ease-pop) backwards;
  }

  /* --- Answering view (§7.3/7.4): you buzzed --- */
  .answering {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 20px;
    text-align: center;
  }
  .shout {
    margin: 0;
    font-weight: 800;
    font-size: 1.125rem;
    letter-spacing: 0.04em;
  }
  .shout .gold {
    color: var(--color-gold-400);
  }

  /* Spectate countdown: the star while someone else answers. */
  .spectate-count :global(.countdown) {
    font-size: 3rem;
  }

  /* Revealed: button gone, answer up in gold Alfa Slab. */
  .answer {
    margin: 0;
    font-family: var(--font-display);
    color: var(--color-gold-400);
    text-shadow: 3px 3px 0 var(--color-gold-600);
    font-size: clamp(1.8rem, 8vw, 3rem);
    line-height: 1.2;
    text-align: center;
    padding: 0 12px;
  }

  @keyframes buzz-pulse {
    0%,
    100% {
      scale: 1;
    }
    50% {
      scale: 1.03;
    }
  }
  @keyframes status-pulse {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.7;
    }
  }
  @keyframes slam-in {
    from {
      scale: 1.15;
    }
    to {
      scale: 1;
    }
  }
  @keyframes ring-out {
    from {
      scale: 1;
      opacity: 0.9;
    }
    to {
      scale: 1.45;
      opacity: 0;
    }
  }

  /* §13: feedback stays, travel stops. Vibration is retained (not motion). */
  @media (prefers-reduced-motion: reduce) {
    .buzz.live,
    .buzz.slam,
    .statusline.live {
      animation: none;
    }
    .ring {
      display: none;
    }
    .beaten {
      animation: none;
      rotate: none;
    }
    .housing,
    .buzz {
      transition: none;
    }
  }
</style>
