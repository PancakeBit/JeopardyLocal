<script>
  /**
   * Host controller surface (DESIGN.md §8) — backstage judging tool.
   * Calm, fast, fixed-layout under pressure. Tilt system OFF on this surface
   * (frames straight, plywood shadows kept). Behavior ported from
   * public/js/control.js with every prompt()/alert()/confirm() replaced by
   * inline UI.
   */
  import { createRoom } from '../../lib/room.svelte.js';
  import Board from '../../lib/components/Board.svelte';
  import ScoreStrip from '../../lib/components/ScoreStrip.svelte';
  import Logo from '../../lib/components/Logo.svelte';
  import { winnerText } from '../../lib/winner.js';
  import Console from './Console.svelte';

  const room = createRoom();

  // --- Attach flow: ?code= → sessionStorage.ctlCode → inline entry form ---
  const urlCode = (new URLSearchParams(location.search).get('code') || '').trim().toUpperCase();
  let code = $state(urlCode || (sessionStorage.getItem('ctlCode') || '').trim().toUpperCase());
  let attached = $state(false);
  let attaching = $state(false);
  let attachError = $state('');
  let entry = $state('');

  async function attach(c) {
    attaching = true;
    const res = await room.emitAck('host:control', { code: c });
    attaching = false;
    if (res.ok) {
      code = res.code;
      sessionStorage.setItem('ctlCode', res.code);
      attached = true;
      attachError = '';
    } else {
      attached = false;
      attachError = res.error || 'Could not connect';
      entry = c;
    }
  }

  // host:control on every (re)connect so a dropped socket re-attaches.
  room.socket.on('connect', () => {
    if (code) attach(code);
  });
  room.socket.on('room:closed', (p) => {
    attached = false;
    attachError = (p && p.reason) || 'The room was closed.';
  });

  function submitCode(e) {
    e.preventDefault();
    const c = entry.trim().toUpperCase();
    if (!c) return;
    code = c;
    attach(c);
  }

  // --- Ack-checked emit: errors surface as inline toasts, never alert() ---
  let toasts = $state([]);
  let toastSeq = 0;
  async function hostEmit(event, payload) {
    const res = await room.emitAck(event, payload);
    if (res && !res.ok) {
      const id = ++toastSeq;
      toasts.push({ id, text: res.error || 'That didn’t work' });
      setTimeout(() => {
        toasts = toasts.filter((t) => t.id !== id);
      }, 3000);
    }
    return res;
  }

  // --- Screen router: pure function of the snapshot (§14) ---
  const s = $derived(room.state);
  const screen = $derived(
    !attached || !s
      ? 'setup'
      : ['intro', 'playing', 'finished'].includes(s.state)
        ? s.state
        : 'waiting'
  );
  const shownCode = $derived((s && s.code) || code || '····');

  // --- Playing-screen actions ---
  function selectCell(catIdx, clueIdx) {
    hostEmit('host:clue:select', { catIdx, clueIdx });
  }
  const adjustScore = (teamId, delta) => hostEmit('host:score:adjust', { teamId, delta });

  // End game: inline two-button confirm (no window.confirm).
  let confirmEnd = $state(false);
  $effect(() => {
    if (screen !== 'playing') confirmEnd = false;
  });
  const focusNow = (node) => node.focus();
</script>

<div class="page">
  <header class="topbar">
    <Logo />
    <span class="who">
      <span class="dot" class:on={room.connected} title={room.connected ? 'Connected' : 'Disconnected'}></span>
      <span class="sr-only">{room.connected ? 'Connected' : 'Disconnected'}.</span>
      <span class="who-label">Controller</span>
      <span aria-hidden="true">·</span>
      <span class="who-code">{shownCode}</span>
    </span>
  </header>

  <!-- Ack-error toasts: wrong-colored slab, top, auto-dismiss 3s -->
  <div class="toasts" aria-live="assertive">
    {#each toasts as t (t.id)}
      <div class="toast">{t.text}</div>
    {/each}
  </div>

  {#key screen}
    <main class="screen">
      {#if screen === 'setup'}
        <section class="setup">
          <div class="card">
            <h1 class="card-title">Attach controller</h1>
            {#if attached && !s}
              <p class="hint" aria-live="polite">Connected — waiting for the game…</p>
            {:else if code && !attachError}
              <p class="hint" aria-live="polite">Connecting to room {code}…</p>
            {:else}
              <p class="hint">Enter the room code shown on the main screen.</p>
              {#if attachError}
                <p class="err" role="alert">{attachError}</p>
              {/if}
              <form class="code-form" onsubmit={submitCode}>
                <input
                  class="field code-field"
                  bind:value={entry}
                  maxlength="8"
                  autocomplete="off"
                  autocapitalize="characters"
                  spellcheck="false"
                  enterkeyhint="go"
                  placeholder="CODE"
                  aria-label="Room code"
                />
                <button class="btn btn-primary" type="submit" disabled={attaching}>
                  {attaching ? 'Connecting…' : 'Attach'}
                </button>
              </form>
            {/if}
          </div>
        </section>
      {:else if screen === 'waiting'}
        <section class="waiting">
          <div class="card" aria-live="polite">
            <h1 class="card-title">Standing by</h1>
            <p class="hint">
              {s.state === 'editing'
                ? 'Host is still building the board on the main screen…'
                : 'Lobby open — assign teams and start from the main screen.'}
            </p>
          </div>
        </section>
      {:else if screen === 'intro'}
        <section class="intro">
          <h1 class="scr-label">Opening spiel — cheat sheet</h1>
          <ol class="rules">
            <li><strong>The board</strong> — categories full of clues; bigger money, tougher clue.</li>
            <li><strong>The twist</strong> — clues are answers; respond as a question: “What is…?”</li>
            <li><strong>Buzzers</strong> — phones are buzzers; first team in gets to answer.</li>
            <li><strong>The clock</strong> — {s.answerSeconds} seconds to answer once you buzz.</li>
            <li>
              <strong>Money</strong> — correct wins the value; wrong or out of time loses it, and the
              other teams get a shot.
            </li>
            <li><strong>Format</strong> — forget the question format and it counts wrong; one free pass per team.</li>
          </ol>
          <button class="btn btn-primary begin" onclick={() => hostEmit('host:intro:done')}>
            To the board!
          </button>
        </section>
      {:else if screen === 'playing'}
        <section class="playing">
          <!-- Judging focus: while a clue is live, everything but the console
               drops chroma. Adjusters stay functional, just receded. -->
          <div class="scorewrap" class:receded={!!s.active}>
            <ScoreStrip teams={s.teams} adjust={adjustScore} />
          </div>

          <div class="game">
            <div class="console-slot">
              {#if s.active}
                <Console {s} {hostEmit} />
              {:else}
                <div class="console-idle" aria-hidden="true">
                  <p>Pick a clue from the board.</p>
                </div>
              {/if}
            </div>

            <div class="boardwrap" class:muted={!!s.active} inert={s.active ? true : undefined}>
              <Board board={s.board} compact onCell={s.active ? null : selectCell} />
            </div>
          </div>

          <div class="endrow">
            {#if !confirmEnd}
              <button class="btn btn-ghost btn-end" onclick={() => (confirmEnd = true)}>
                End game
              </button>
            {:else}
              <span class="end-q">End the game now?</span>
              <button class="btn btn-ghost keep" use:focusNow onclick={() => (confirmEnd = false)}>
                Keep playing
              </button>
              <button
                class="btn btn-wrong"
                onclick={() => {
                  confirmEnd = false;
                  hostEmit('host:game:end');
                }}
              >
                End it
              </button>
            {/if}
          </div>
        </section>
      {:else if screen === 'finished'}
        <section class="finished">
          <h1 class="winner">{winnerText(s.teams)}</h1>
          <ScoreStrip teams={s.teams} />
        </section>
      {/if}
    </main>
  {/key}
</div>

<style>
  /* Backstage surface: tilt system OFF — zeroing the vars also straightens
     shared components (score chips, code slabs) rendered inside. */
  .page {
    --tilt-1: 0deg;
    --tilt-2: 0deg;
    --tilt-3: 0deg;
    max-width: 1100px;
    margin: 0 auto;
    padding: 12px 16px 40px;
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  /* --- Chrome --- */
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 4px 0;
  }
  .who {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    font-size: 0.875rem;
    color: var(--color-ink-300);
  }
  .who-code {
    font-family: var(--font-display);
    font-size: 1.125rem;
    letter-spacing: 0.25em;
    color: var(--color-gold-400);
  }
  .dot {
    width: 12px;
    height: 12px;
    border-radius: 999px;
    background: var(--color-locked);
    border: 2px solid var(--color-stage-950);
    flex: none;
  }
  .dot.on {
    background: var(--color-gold-400);
  }

  /* --- Toasts (ack errors) --- */
  .toasts {
    position: fixed;
    top: 12px;
    left: 50%;
    translate: -50% 0;
    z-index: var(--z-banner);
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: center;
    pointer-events: none;
    width: min(92vw, 480px);
  }
  .toast {
    background: var(--color-wrong-deep);
    border: var(--border-chunk);
    border-radius: var(--radius-sm);
    box-shadow: var(--shadow-flat);
    color: var(--color-ink-100);
    font-weight: 700;
    padding: 10px 18px;
    text-align: center;
    animation: toast-in var(--t-quick) var(--ease-out) backwards;
  }
  @keyframes toast-in {
    from {
      opacity: 0;
      translate: 0 -8px;
    }
    to {
      opacity: 1;
      translate: 0 0;
    }
  }

  /* --- Screen swap (M1): fade + 8px rise; token zeroes under reduced motion --- */
  .screen {
    animation: screen-in var(--t-quick) var(--ease-out) backwards;
    display: flex;
    flex-direction: column;
    flex: 1;
  }
  @keyframes screen-in {
    from {
      opacity: 0;
      translate: 0 8px;
    }
    to {
      opacity: 1;
      translate: 0 0;
    }
  }

  /* --- Setup / waiting cards --- */
  .setup,
  .waiting {
    display: flex;
    justify-content: center;
    padding-top: 10vh;
  }
  .card {
    background: var(--color-stage-900);
    border: var(--border-chunk);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-set);
    padding: 24px;
    width: min(100%, 440px);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .card-title {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 1.5rem;
    line-height: 1.15;
    color: var(--color-ink-100);
    text-transform: uppercase;
  }
  .hint {
    margin: 0;
    color: var(--color-ink-300);
    font-size: 1.125rem;
  }
  .err {
    margin: 0;
    background: var(--color-wrong-deep);
    border: var(--border-chunk);
    border-radius: var(--radius-sm);
    color: var(--color-ink-100);
    font-weight: 700;
    padding: 8px 14px;
  }
  .code-form {
    display: flex;
    gap: 8px;
  }
  .code-field {
    flex: 1;
    min-width: 0;
    font-family: var(--font-display);
    font-size: 1.25rem;
    letter-spacing: 0.3em;
    text-transform: uppercase;
    text-align: center;
    color: var(--color-gold-400);
  }

  /* --- Intro cheat sheet --- */
  .intro {
    display: flex;
    flex-direction: column;
    gap: 16px;
    width: min(100%, 640px);
    margin: 0 auto;
  }
  .scr-label {
    margin: 0;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    font-size: 0.875rem;
    color: var(--color-ink-300);
  }
  .rules {
    margin: 0;
    padding: 8px 0;
    list-style: none;
    counter-reset: rule;
    background: var(--color-stage-900);
    border: var(--border-chunk);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-set);
  }
  .rules li {
    counter-increment: rule;
    display: flex;
    align-items: baseline;
    gap: 14px;
    padding: 10px 18px;
    font-size: 1.125rem;
    line-height: 1.4;
  }
  .rules li + li {
    border-top: 2px solid var(--color-stage-950);
  }
  .rules li::before {
    content: counter(rule);
    font-family: var(--font-display);
    color: var(--color-gold-400);
    font-size: 1.25rem;
    flex: none;
    width: 1.2em;
    text-align: center;
  }
  .rules strong {
    font-weight: 800;
    color: var(--color-ink-100);
  }
  .begin {
    width: 100%;
    min-height: 64px;
    font-size: 1.375rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  /* --- Playing: phone-first column; ≥900px board + console side-by-side --- */
  .playing {
    display: flex;
    flex-direction: column;
    gap: 16px;
    flex: 1;
  }
  .game {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .console-slot {
    min-width: 0;
  }
  .console-idle {
    display: none;
  }
  .boardwrap {
    min-width: 0;
    transition:
      filter var(--t-quick) var(--ease-out),
      opacity var(--t-quick) var(--ease-out);
  }
  .boardwrap.muted {
    filter: saturate(0.25) brightness(0.55);
    pointer-events: none;
  }
  .scorewrap {
    transition: filter var(--t-quick) var(--ease-out), opacity var(--t-quick) var(--ease-out);
  }
  /* Receded, not disabled: adjusters still work mid-clue, they just stop
     competing with the verdict row for the eye. */
  .scorewrap.receded {
    filter: saturate(0.3) brightness(0.7);
    opacity: 0.8;
  }
  @media (min-width: 900px) {
    .game {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(340px, 420px);
      align-items: start;
    }
    .console-slot {
      order: 1;
      position: sticky;
      top: 12px;
    }
    .console-idle {
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 200px;
      border: 3px solid var(--color-stage-800);
      border-radius: var(--radius-md);
      color: var(--color-ink-300);
      font-weight: 700;
    }
    .console-idle p {
      margin: 0;
    }
  }

  /* --- End game: wrong ghost + inline confirm --- */
  .endrow {
    margin-top: auto;
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding-top: 8px;
  }
  .btn-end {
    border-color: var(--color-wrong);
    color: var(--color-wrong);
    min-height: 48px;
  }
  .btn-end:hover:not(:disabled) {
    background: var(--color-wrong-deep);
    color: var(--color-ink-100);
  }
  .end-q {
    font-weight: 800;
  }
  .endrow .btn {
    min-height: 48px;
  }

  /* --- Finished --- */
  .finished {
    display: flex;
    flex-direction: column;
    gap: 24px;
    align-items: center;
    padding-top: 6vh;
    text-align: center;
  }
  .winner {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 2rem;
    line-height: 1.15;
    color: var(--color-gold-400);
    text-shadow: 2px 2px 0 var(--color-gold-600);
  }
</style>
