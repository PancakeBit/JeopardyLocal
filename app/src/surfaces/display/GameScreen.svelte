<script>
  // §6.4–6.7: board idle, clue overlay (M3/M4 zoom), buzz slam + timer drama
  // (M5–M7), verdict stamps + value fly + score ticks (M8–M10).
  // Pure crowd-facing display: renders state, never assumes sequences.
  import { onDestroy } from 'svelte';
  import { quintOut } from 'svelte/easing';
  import Board from '../../lib/components/Board.svelte';
  import ScoreStrip from '../../lib/components/ScoreStrip.svelte';
  import Countdown from '../../lib/components/Countdown.svelte';
  import Stamp from '../../lib/components/Stamp.svelte';
  import { rankedTeams } from '../../lib/winner.js';
  import { reducedMotion } from '../../lib/confetti.js';
  import { createTicker } from '../../lib/room.svelte.js';
  import { Sound } from '../../lib/sound.js';

  let { room, intro = false } = $props();
  const s = $derived(room.state);
  const active = $derived(s.active);
  const reduced = reducedMotion();

  const clue = $derived(active ? s.board[active.catIdx]?.clues[active.clueIdx] : null);
  const catName = $derived(active ? s.board[active.catIdx]?.name : '');
  const buzzer = $derived(
    active && active.buzzedSocketId ? s.contestants[active.buzzedSocketId] : null
  );
  const buzzerTeam = $derived(
    buzzer && buzzer.teamId !== null ? s.teams[buzzer.teamId] : null
  );
  const lockedTeams = $derived(
    active ? active.lockedOutTeamIds.map((id) => s.teams[id]).filter(Boolean) : []
  );
  const answering = $derived(!!active && active.phase === 'answering' && !active.revealed);

  // ----- Board auto-fit: 8×10 worst case without scroll (§12) -----
  let boardWrap = $state(null);
  let scaleWrap = $state(null);
  let boardScale = $state(1);
  function measure() {
    if (!boardWrap || !scaleWrap) return;
    const availH = boardWrap.clientHeight;
    const h = scaleWrap.offsetHeight; // transform doesn't affect layout size
    const next = h > 0 ? Math.min(1, availH / h) : 1;
    if (Math.abs(next - boardScale) > 0.01) boardScale = next;
  }
  $effect(() => {
    if (!boardWrap || !scaleWrap) return;
    const ro = new ResizeObserver(measure);
    ro.observe(boardWrap);
    ro.observe(scaleWrap);
    measure();
    return () => ro.disconnect();
  });

  // ----- Cell-rect capture for the M3/M4 zoom (FLIP from the source cell) -----
  let cellRect = null; // plain: read only inside transitions
  function captureRect(catIdx, clueIdx) {
    try {
      const grid = boardWrap?.querySelector('.board');
      if (!grid) return (cellRect = null);
      const cats = room.state.board.length;
      const el = grid.children[cats + clueIdx * cats + catIdx];
      cellRect = el ? el.getBoundingClientRect() : null;
    } catch {
      cellRect = null;
    }
  }

  function zoomIn(node) {
    if (reduced) return { duration: 150, css: (t) => `opacity: ${t};` };
    const rect = cellRect;
    if (!rect)
      return {
        duration: 420,
        easing: quintOut,
        css: (t) => `transform: scale(${0.6 + 0.4 * t}); opacity: ${t};`,
      };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const sx = rect.width / vw;
    const sy = rect.height / vh;
    const dx = rect.left + rect.width / 2 - vw / 2;
    const dy = rect.top + rect.height / 2 - vh / 2;
    return {
      duration: 420,
      easing: quintOut,
      css: (t, u) =>
        `transform: translate(${dx * u}px, ${dy * u}px) scale(${sx + (1 - sx) * t}, ${sy + (1 - sy) * t}); opacity: ${Math.min(1, t * 3)}; border-radius: ${10 * u}px;`,
    };
  }

  function zoomOut(node) {
    if (reduced) return { duration: 150, css: (t) => `opacity: ${t};` };
    const rect = cellRect;
    if (!rect)
      return {
        duration: 380,
        easing: quintOut,
        css: (t) => `transform: scale(${0.6 + 0.4 * t}); opacity: ${t};`,
      };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const sx = rect.width / vw;
    const sy = rect.height / vh;
    const dx = rect.left + rect.width / 2 - vw / 2;
    const dy = rect.top + rect.height / 2 - vh / 2;
    return {
      duration: 380,
      easing: quintOut,
      css: (t, u) =>
        `transform: translate(${dx * u}px, ${dy * u}px) scale(${sx + (1 - sx) * t}, ${sy + (1 - sy) * t}); opacity: ${Math.min(1, t * 3)}; border-radius: ${10 * u}px;`,
    };
  }

  // ----- Transient fanfare driven by diffState events -----
  let flash = $state(null); // 'gold' (buzz, M5) | 'correct' (M9)
  let vignette = $state(false); // wrong-thud edge vignette
  let stamp = $state(null); // { text, kind }
  let flyChip = $state(null); // { value, x0, y0, x1, y1 } (M10)
  let scoreWrap = $state(null);
  let lastValue = 0; // clue value captured at open, for the value fly

  const timers = [];
  function after(ms, fn) {
    timers.push(setTimeout(fn, ms));
  }
  onDestroy(() => timers.forEach(clearTimeout));

  function showStamp(text, kind, ms = 1100) {
    stamp = { text, kind };
    after(ms, () => {
      if (stamp && stamp.text === text) stamp = null;
    });
  }

  // M14 idle glint: every ~18s of dead air, one random live cell catches the
  // light. The set breathes while the party argues about the last ruling.
  let glintKey = $state(null);
  $effect(() => {
    if (reduced) return;
    const id = setInterval(() => {
      const st = room.state;
      if (!st || st.active) return;
      const live = [];
      st.board.forEach((cat, ci) =>
        cat.clues.forEach((c, ri) => {
          if (c && !c.done) live.push(`${ci}:${ri}`);
        })
      );
      if (!live.length) return;
      glintKey = live[Math.floor(Math.random() * live.length)];
      after(600, () => (glintKey = null));
    }, 18000);
    return () => clearInterval(id);
  });

  // Host-booth personality: verdict stamps rotate their copy so the 14th
  // correct answer of the night doesn't sound like the 1st.
  const CORRECT_STAMPS = ['CORRECT!', 'NAILED IT!', "THAT'S IT!", 'MONEY!'];
  const WRONG_STAMPS = ['WRONG', 'NOPE', 'NOT IT'];
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function startFly(teamId) {
    if (reduced || !scoreWrap || !lastValue) return;
    const ranked = rankedTeams(room.state.teams);
    const idx = ranked.findIndex((t) => t.id === teamId);
    const target = scoreWrap.querySelectorAll('.chip')[idx];
    if (!target) return;
    const tr = target.getBoundingClientRect();
    flyChip = {
      value: lastValue,
      x0: window.innerWidth / 2,
      y0: window.innerHeight / 2,
      x1: tr.left + tr.width / 2,
      y1: tr.top + tr.height / 2,
    };
    after(600, () => (flyChip = null));
  }

  $effect(() => {
    const off = room.onEvent((ev, next) => {
      switch (ev.type) {
        case 'clue:open': {
          if (!next.active) break;
          captureRect(next.active.catIdx, next.active.clueIdx);
          const c = next.board[next.active.catIdx]?.clues[next.active.clueIdx];
          lastValue = c ? c.value : 0;
          break;
        }
        case 'buzz':
          // The buzz is the highest-priority interrupt: flash lands with the sound.
          flash = 'gold';
          after(260, () => (flash = null));
          break;
        case 'wrong':
          vignette = true;
          after(450, () => (vignette = false));
          showStamp(pick(WRONG_STAMPS), 'wrong');
          break;
        case 'correct':
          flash = 'correct';
          after(420, () => (flash = null));
          showStamp(pick(CORRECT_STAMPS), 'correct');
          break;
        case 'score':
          if (ev.delta > 0 && stamp && stamp.kind === 'correct') startFly(ev.teamId);
          break;
        case 'format':
          showStamp('SAY IT AS A QUESTION!', 'format');
          break;
      }
    });
    return off;
  });

  // Screen-reader countdown: announce once at 2 seconds (§13 — not every tick).
  const ticker = createTicker(() => room.state?.active);
  onDestroy(() => ticker.stop());
  let tickAnnounce = $state('');
  $effect(() => {
    if (ticker.seconds === 2) tickAnnounce = '2 seconds left';
    else if (ticker.seconds === null) tickAnnounce = '';
    // Room speaker: quiet woodblock on the last three seconds (§11).
    if (ticker.seconds !== null && ticker.seconds <= 3 && ticker.seconds > 0) Sound.tick();
  });
</script>

<div class="game">
  <div class="scorebar" bind:this={scoreWrap}>
    <ScoreStrip teams={s.teams} big />
  </div>

  <div class="boardwrap" class:dim={!!active} bind:this={boardWrap}>
    <div
      class="autoscale"
      bind:this={scaleWrap}
      style:transform="scale({boardScale})"
      style:width={boardScale < 1 ? `${(1 / boardScale) * 100}%` : '100%'}
    >
      <Board board={s.board} {intro} fill glint={glintKey} />
    </div>
  </div>
</div>

<!-- §6.5–6.7 fullscreen clue overlay: zooms out of its cell, back into it -->
{#if active && clue}
  <div class="overlay" in:zoomIn out:zoomOut>
    <div class="badge-row">
      <div class="badge" class:frozen={answering}>
        <span class="badge-text">{catName} — ${clue.value}</span>
      </div>
    </div>

    <div class="clue-zone" class:shrunk={answering}>
      <p class="clue-text">{clue.clue}</p>
    </div>

    {#if active.revealed}
      <!-- Answer reveal: punch-in over a darkened band; buzz UI gone -->
      <div class="reveal-band">
        <p class="answer">{clue.answer || '(no answer given)'}</p>
      </div>
      {#if active.phase === 'answering' && buzzer}
        <p class="status">
          {buzzer.name}{buzzerTeam ? ` — ${buzzerTeam.name}` : ''} — host's call!
        </p>
      {:else}
        <p class="status">Host will close the clue.</p>
      {/if}
    {:else if active.phase === 'buzzing'}
      <div class="bottom-zone">
        <p class="status pulse">BUZZERS ARE LIVE</p>
      </div>
      {#if lockedTeams.length}
        <div class="lockouts">
          {#each lockedTeams as team}
            <span class="lockchip">
              <svg class="padlock" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                <path
                  d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 0 1 6 0v3H9Z"
                />
              </svg>
              {team.name}
              <span class="sr-only">locked out</span>
            </span>
          {/each}
        </div>
      {/if}
    {:else}
      <!-- Answering: decoration frozen, buzzer owns the screen (M5–M7) -->
      <div class="answer-zone">
        <div class="buzzer-slab">
          <span class="buzzer-name">{buzzer ? buzzer.name : 'Someone'}</span>
          {#if buzzerTeam}
            <span class="buzzer-team">{buzzerTeam.name}</span>
          {/if}
        </div>
        {#if active.timeExpired}
          <Stamp text="TIME!" kind="time" />
          <p class="status">Time's up for {buzzer ? buzzer.name : 'them'} — host's call.</p>
        {:else}
          <Countdown big deadline={active.answerDeadline} total={s.answerSeconds} />
          <!-- Name already on the slab above — don't repeat it. -->
          <p class="status">ANSWER!</p>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<!-- Transient fanfare layers (above the overlay) -->
{#if flash === 'gold'}
  <div class="flash gold-flash" aria-hidden="true"></div>
{:else if flash === 'correct'}
  <div class="flash correct-flash" aria-hidden="true"></div>
{/if}
{#if vignette}
  <div class="vignette" aria-hidden="true"></div>
{/if}
{#if stamp}
  <div class="stamp-layer">
    <Stamp text={stamp.text} kind={stamp.kind} />
  </div>
{/if}
{#if flyChip}
  <div class="fly-x" style:--x0="{flyChip.x0}px" style:--x1="{flyChip.x1}px" aria-hidden="true">
    <div class="fly-y" style:--y0="{flyChip.y0}px" style:--y1="{flyChip.y1}px">
      <span class="money fly-value">${flyChip.value}</span>
    </div>
  </div>
{/if}

<p class="sr-only" aria-live="polite">{tickAnnounce}</p>

<style>
  .game {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 0 24px 20px;
    overflow: hidden;
  }
  .scorebar {
    flex: none;
    display: flex;
    justify-content: center;
    padding: 8px 0;
  }
  .boardwrap {
    flex: 1;
    min-height: 0;
    display: flex;
    justify-content: center;
    align-items: flex-start;
    transition: opacity var(--t-scene) var(--ease-out);
  }
  .boardwrap.dim {
    opacity: 0.4;
  }
  .autoscale {
    transform-origin: top center;
    height: 100%; /* board rows stretch into the stage (fill mode) */
  }

  /* ----- Overlay ----- */
  .overlay {
    position: fixed;
    inset: 0;
    z-index: var(--z-overlay);
    background: var(--color-board-500);
    display: flex;
    flex-direction: column;
    align-items: center;
    overflow: hidden;
    padding: clamp(12px, 3vh, 32px);
  }
  .badge-row {
    flex: none;
    padding-top: clamp(4px, 2vh, 24px);
  }
  .badge {
    rotate: var(--tilt-2);
    transition: rotate var(--t-quick) var(--ease-out);
    background: var(--color-gold-400);
    color: var(--color-ink-900);
    border: var(--border-chunk);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-set);
    padding: 8px 28px;
  }
  .badge.frozen {
    rotate: 0deg; /* answering: decorative motion stops (§6.6) */
  }
  .badge-text {
    font-family: var(--font-display);
    font-size: clamp(1.1rem, 2.4vw, 2rem);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    line-height: 1.15;
    white-space: nowrap;
  }

  .clue-zone {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform var(--t-scene) var(--ease-out);
  }
  /* Answering: clue stops flexing (no badge collision) and shrinks in place;
     the answer zone takes the freed space. */
  .clue-zone.shrunk {
    flex: none;
    padding-top: 12px;
    transform: scale(0.62);
    transform-origin: top center;
  }
  .clue-text {
    margin: 0;
    max-width: 28ch;
    text-align: center;
    font-weight: 700;
    font-size: clamp(2.4rem, 7vw, 6rem);
    line-height: 1.2;
    color: var(--color-ink-100);
  }

  .status {
    margin: 0;
    font-weight: 700;
    font-size: clamp(1.2rem, 2.4vw, 2rem);
    color: var(--color-gold-400);
    text-align: center;
  }
  .bottom-zone {
    flex: none;
    padding-bottom: clamp(12px, 4vh, 40px);
  }
  .pulse {
    animation: live-pulse 1.2s ease-in-out infinite;
  }
  @keyframes live-pulse {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.7;
    }
  }

  .lockouts {
    position: absolute;
    left: clamp(12px, 3vw, 32px);
    bottom: clamp(12px, 3vh, 32px);
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    max-width: 40vw;
  }
  .lockchip {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 14px;
    background: var(--color-locked);
    color: var(--color-ink-100);
    border: var(--border-chunk);
    border-radius: var(--radius-round, 999px);
    font-weight: 700;
    font-size: clamp(0.9rem, 1.6vw, 1.25rem);
  }
  .padlock {
    width: 1em;
    height: 1em;
    flex: none;
  }

  /* ----- Answering (M5) ----- */
  .answer-zone {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: clamp(8px, 2vh, 20px);
    padding-bottom: clamp(8px, 3vh, 32px);
  }
  .buzzer-slab {
    display: flex;
    align-items: baseline;
    gap: 20px;
    background: var(--color-stage-950);
    border: var(--border-chunk);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-hero);
    padding: 12px 36px;
    animation: slam-in 400ms var(--ease-pop) backwards;
  }
  .buzzer-name {
    font-family: var(--font-display);
    color: var(--color-gold-400);
    font-size: clamp(2rem, 5.5vw, 4.5rem);
    line-height: 1.15;
  }
  .buzzer-team {
    font-weight: 800;
    color: var(--color-ink-300);
    font-size: clamp(1.2rem, 2.4vw, 2rem);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  @keyframes slam-in {
    from {
      opacity: 0;
      scale: 1.6;
    }
    to {
      opacity: 1;
      scale: 1;
    }
  }

  /* ----- Reveal (§6.7) ----- */
  .reveal-band {
    flex: none;
    align-self: stretch;
    background: color-mix(in oklab, var(--color-stage-950) 88%, transparent);
    border-top: var(--border-chunk);
    border-bottom: var(--border-chunk);
    display: flex;
    justify-content: center;
    padding: clamp(12px, 3vh, 32px);
    margin-bottom: clamp(8px, 2vh, 20px);
  }
  .answer {
    margin: 0;
    font-family: var(--font-display);
    color: var(--color-gold-400);
    font-size: clamp(2rem, 5.5vw, 4.5rem);
    line-height: 1.15;
    text-align: center;
    max-width: 24ch;
    animation: punch-in 300ms var(--ease-pop) backwards;
  }
  @keyframes punch-in {
    from {
      opacity: 0;
      scale: 1.4;
    }
    to {
      opacity: 1;
      scale: 1;
    }
  }

  /* ----- Transient layers ----- */
  .flash {
    position: fixed;
    inset: 0;
    z-index: var(--z-overlay);
    pointer-events: none;
  }
  /* M5: solid gold for ~80ms, then out */
  .gold-flash {
    background: var(--color-gold-400);
    animation: flash-fade 200ms ease-out forwards;
  }
  /* §6.7: 250ms correct-deep flash */
  .correct-flash {
    background: var(--color-correct-deep);
    animation: flash-fade 250ms ease-out forwards;
  }
  @keyframes flash-fade {
    0% {
      opacity: 0.9;
    }
    40% {
      opacity: 0.9;
    }
    100% {
      opacity: 0;
    }
  }
  .vignette {
    position: fixed;
    inset: 0;
    z-index: var(--z-overlay);
    pointer-events: none;
    box-shadow:
      inset 0 0 0 6px var(--color-wrong),
      inset 0 0 0 40px var(--color-wrong-deep);
    animation: vignette-fade 220ms ease-out forwards;
  }
  @keyframes vignette-fade {
    from {
      opacity: 0.85;
    }
    to {
      opacity: 0;
    }
  }
  .stamp-layer {
    position: fixed;
    inset: 0;
    z-index: var(--z-overlay);
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
  }

  /* M10 value fly: x runs linear, y eases in — reads as an arc. */
  .fly-x {
    position: fixed;
    left: 0;
    top: 0;
    z-index: var(--z-overlay);
    pointer-events: none;
    animation: fly-x 500ms linear forwards;
  }
  .fly-y {
    animation: fly-y 500ms cubic-bezier(0.5, 0, 0.9, 0.6) forwards;
  }
  .fly-value {
    display: inline-block;
    translate: -50% -50%;
    font-size: clamp(1.6rem, 3.4vw, 2.8rem);
    animation: fly-shrink 500ms var(--ease-out) forwards;
  }
  @keyframes fly-x {
    from {
      transform: translateX(var(--x0));
    }
    to {
      transform: translateX(var(--x1));
    }
  }
  @keyframes fly-y {
    from {
      transform: translateY(var(--y0));
    }
    to {
      transform: translateY(var(--y1));
    }
  }
  @keyframes fly-shrink {
    from {
      scale: 1.4;
      opacity: 1;
    }
    to {
      scale: 0.5;
      opacity: 0.3;
    }
  }

  /* ----- Reduced motion: feedback stays, travel stops (§13) ----- */
  @media (prefers-reduced-motion: reduce) {
    .boardwrap {
      transition: none;
    }
    .badge {
      rotate: none;
      transition: none;
    }
    .clue-zone {
      transition: none;
    }
    .pulse {
      animation: none;
    }
    .buzzer-slab {
      animation: fade-only 150ms ease-out backwards;
    }
    .answer {
      animation: fade-only 150ms ease-out backwards;
    }
    @keyframes fade-only {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }
  }
</style>
