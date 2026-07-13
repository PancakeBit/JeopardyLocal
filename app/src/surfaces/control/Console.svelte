<script>
  /**
   * Judging console (DESIGN.md §8.3) — the critical 10 seconds.
   * Fixed layout: every row is always rendered so buttons never move between
   * sub-states (buzzing / answering / time-up / revealed). Rendered only while
   * a clue is active; owns the C/W/F/R/B keyboard shortcuts (§13).
   *
   * s:        full room snapshot (host view — answers included)
   * hostEmit: (event, payload) => Promise — ack-checked emit from the root
   */
  import Countdown from '../../lib/components/Countdown.svelte';

  let { s, hostEmit } = $props();

  const active = $derived(s.active);
  const clue = $derived(s.board[active.catIdx]?.clues[active.clueIdx]);
  const answering = $derived(active.phase === 'answering');
  const buzzed = $derived(active.buzzedSocketId ? s.contestants[active.buzzedSocketId] : null);
  const buzzedTeam = $derived(buzzed && buzzed.teamId ? s.teams[buzzed.teamId] : null);
  const lockedNames = $derived(
    (active.lockedOutTeamIds || []).map((id) => s.teams[id] && s.teams[id].name).filter(Boolean)
  );
  const passSpent = $derived(!!(buzzedTeam && buzzedTeam.formatWarned));

  const statusText = $derived.by(() => {
    if (!answering) {
      const base = active.revealed
        ? 'Answer on screen — back to board when done'
        : 'Buzzers open';
      return base + (lockedNames.length ? ` — locked out: ${lockedNames.join(', ')}` : '');
    }
    const name = buzzed ? buzzed.name : 'Someone';
    const who = buzzedTeam ? `${name} (${buzzedTeam.name})` : name;
    const base = active.timeExpired
      ? `TIME'S UP for ${name} — judge it.`
      : active.revealed
        ? `${who} buzzed — answer's on screen, judge it.`
        : `${who} buzzed — judge it.`;
    return base + (passSpent ? ' (format pass used)' : '');
  });

  // Verdict tap → 200ms color flash across the status row (feedback without
  // leaving the screen; pure color, no travel — kept under reduced motion).
  let flash = $state(null);
  let flashTimer;

  function verdict(v) {
    if (!answering) return;
    hostEmit('host:judge', { verdict: v });
    flash = v;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => (flash = null), 200);
  }
  function reveal() {
    if (!active.revealed) hostEmit('host:answer:reveal');
  }
  function dismiss() {
    hostEmit('host:clue:dismiss');
  }

  $effect(() => () => clearTimeout(flashTimer));

  // Keyboard judging (§13): C/W/F verdicts, R reveal, B/Esc back to board.
  // Ignored while typing and with modifier keys held.
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const t = e.target;
    if (
      t &&
      (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
    )
      return;
    const k = e.key.toLowerCase();
    if (k === 'c') verdict('correct');
    else if (k === 'w') verdict('wrong');
    else if (k === 'f') verdict('format');
    else if (k === 'r') reveal();
    else if (k === 'b' || e.key === 'Escape') dismiss();
    else return;
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={onKey} />

<section class="console" aria-label="Judging console">
  <p class="clue-text">{clue ? clue.clue : ''}</p>

  <p class="answer-line">
    <span class="answer-k">Answer:</span>
    <strong class="answer-v">{clue && clue.answer ? clue.answer : '(none given)'}</strong>
  </p>

  <p
    class="status-row"
    class:flash-correct={flash === 'correct'}
    class:flash-wrong={flash === 'wrong'}
    class:flash-format={flash === 'format'}
    aria-live="polite"
  >
    <span class="status-text">{statusText}</span>
    {#if answering && !active.timeExpired && active.answerDeadline}
      <span class="timer">
        <Countdown deadline={active.answerDeadline} total={s.answerSeconds} />
      </span>
    {/if}
  </p>

  <!-- Verdict row: space always reserved; enabled only while answering -->
  <div class="verdicts">
    <button class="btn btn-correct verdict" disabled={!answering} onclick={() => verdict('correct')}>
      Correct
    </button>
    <button class="btn btn-wrong verdict" disabled={!answering} onclick={() => verdict('wrong')}>
      Wrong
    </button>
    <button class="btn btn-format verdict format" disabled={!answering} onclick={() => verdict('format')}>
      <span class="v-label">As a question!</span>
      <span class="v-sub">{passSpent ? 'pass spent — counts wrong' : 'free pass'}</span>
    </button>
  </div>

  <div class="utility">
    <button class="btn btn-ghost util" disabled={active.revealed} onclick={reveal}>
      {active.revealed ? 'Answer revealed' : 'Reveal answer'}
    </button>
    <button class="btn btn-ghost util" onclick={dismiss}>Back to board</button>
  </div>

  <p class="legend" aria-hidden="true">
    <kbd>C</kbd> correct · <kbd>W</kbd> wrong · <kbd>F</kbd> as a question · <kbd>R</kbd> reveal ·
    <kbd>B</kbd> back
  </p>
</section>

<style>
  /* Backstage panel: straight frames, plywood shadow, high density. */
  .console {
    background: var(--color-stage-900);
    border: var(--border-chunk);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-set);
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .clue-text {
    margin: 0;
    font-size: 1.125rem;
    font-weight: 500;
    color: var(--color-ink-100);
    line-height: 1.45;
  }

  /* The one pre-reveal answer surface: gold on a raised slab. */
  .answer-line {
    margin: 0;
    background: var(--color-stage-800);
    border: var(--border-chunk);
    border-radius: var(--radius-sm);
    box-shadow: var(--shadow-flat);
    padding: 10px 14px;
    display: flex;
    gap: 8px;
    align-items: baseline;
    min-width: 0;
  }
  .answer-k {
    font-size: 0.875rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--color-ink-300);
    flex: none;
  }
  .answer-v {
    font-weight: 700;
    color: var(--color-gold-400);
    font-size: 1.125rem;
    line-height: 1.35;
  }

  /* Status row: fixed height, one line — the console never reflows. */
  .status-row {
    margin: 0;
    height: 56px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 14px;
    background: var(--color-stage-950);
    border-radius: var(--radius-sm);
    font-weight: 700;
    font-size: 1rem;
    overflow: hidden;
  }
  .status-text {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .timer {
    flex: none;
    display: inline-flex;
  }
  .console .status-row :global(.countdown) {
    font-size: 1.25rem;
  }

  /* 200ms verdict flash: pure color feedback, kept under reduced motion. */
  .status-row.flash-correct {
    background: var(--color-correct-deep);
  }
  .status-row.flash-wrong {
    background: var(--color-wrong-deep);
  }
  .status-row.flash-format {
    background: var(--color-gold-600);
    color: var(--color-ink-900);
  }

  /* Verdict grid: fixed positions, ≥56px targets, full-width split. */
  .verdicts {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .verdict {
    min-height: 64px;
    font-size: 1.25rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    border-radius: var(--radius-md);
  }
  .verdict.format {
    grid-column: 1 / -1;
    min-height: 56px;
    flex-direction: column;
    gap: 0;
    padding-top: 8px;
    padding-bottom: 8px;
  }
  .v-label {
    line-height: 1.15;
  }
  .v-sub {
    font-size: 0.875rem;
    font-weight: 600;
    text-transform: none;
    letter-spacing: 0;
    opacity: 0.85;
  }
  .verdict:disabled .v-sub {
    opacity: 0.7;
  }

  .utility {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .util {
    min-height: 48px;
    font-size: 1rem;
  }

  /* Shortcut legend: laptop layouts only (§13). */
  .legend {
    display: none;
    margin: 0;
    font-size: 0.875rem;
    color: var(--color-ink-300);
    text-align: center;
  }
  .legend kbd {
    font-family: var(--font-sans);
    font-weight: 800;
    color: var(--color-ink-100);
    background: var(--color-stage-800);
    border: 2px solid var(--color-stage-950);
    border-radius: 6px;
    padding: 1px 7px;
  }
  @media (min-width: 900px) {
    .legend {
      display: block;
    }
  }
</style>
