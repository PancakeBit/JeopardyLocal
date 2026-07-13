<script>
  // §6.2 lobby — the pre-show. Huge code + QR, click-chip-then-assign team
  // builder with FLIP moves (M11), inline +Team (no prompt()).
  import { crossfade } from 'svelte/transition';
  import { flip } from 'svelte/animate';
  import { quintOut, backOut } from 'svelte/easing';
  import CodeSlab from '../../lib/components/CodeSlab.svelte';
  import CopyButton from './CopyButton.svelte';
  import { qrDataUrl } from '../../lib/qr.js';
  import { reducedMotion } from '../../lib/confetti.js';

  let { room } = $props();
  const s = $derived(room.state);
  const reduced = reducedMotion();

  const [send, receive] = crossfade({
    duration: reduced ? 0 : 240,
    easing: quintOut,
    // New joins (no counterpart): pop in with the celebration ease (M11).
    fallback(node) {
      if (reduced) return { duration: 0 };
      return {
        duration: 240,
        easing: backOut,
        css: (t) => `transform: scale(${0.5 + 0.5 * t}); opacity: ${t};`,
      };
    },
  });

  let selected = $state(null); // socketId awaiting a team click
  let addingTeam = $state(false);
  let teamName = $state('');
  let teamField = $state(null);
  let error = $state('');

  const entries = $derived(Object.entries(s.contestants));
  const unassigned = $derived(entries.filter(([, c]) => c.teamId === null));
  const teams = $derived(Object.entries(s.teams));
  const ready = $derived(entries.length > 0 && entries.every(([, c]) => c.teamId !== null));
  const lobbyHint = $derived(
    ready ? 'Ready to start.' : 'Need at least one contestant, everyone on a team.'
  );
  const shareUrl = $derived(s.shareUrl || '');
  const controlUrl = $derived(shareUrl ? shareUrl.replace('/?code=', '/control.html?code=') : '');

  // QR regenerates only when the share URL actually changes.
  let qrPromise = $state(null);
  let lastQrUrl = '';
  $effect(() => {
    if (shareUrl && shareUrl !== lastQrUrl) {
      lastQrUrl = shareUrl;
      qrPromise = qrDataUrl(shareUrl);
    }
  });

  $effect(() => {
    if (addingTeam) teamField?.focus();
  });

  async function emit(event, payload) {
    error = '';
    const res = await room.emitAck(event, payload);
    if (res && !res.ok) error = res.error || 'Something went wrong.';
  }

  function assign(teamId) {
    if (!selected) return;
    emit('host:assign', { socketId: selected, teamId });
    selected = null;
  }

  function createTeam() {
    const name = teamName.trim();
    if (!name) return;
    emit('host:team:create', { name });
    teamName = '';
    addingTeam = false;
  }

  // Lock/unlock the selected contestant to their current team. Players pick
  // and switch teams themselves in the lobby; a lock pins them where they are.
  const selectedEntry = $derived(selected ? s.contestants[selected] : null);
  const lockable = $derived(!!(selectedEntry && selectedEntry.teamId !== null));
  function toggleLock() {
    if (!selected || !selectedEntry) return;
    emit('host:contestant:lock', { socketId: selected, locked: !selectedEntry.locked });
  }
</script>

<div class="lobby">
  <!-- Hero: one fused join lockup — code, QR, URL. Nothing else competes. -->
  <div class="hero slab">
    <div class="join-lockup">
      <p class="join-eyebrow">JOIN THE GAME</p>
      <CodeSlab code={s.code} big />
      <p class="join-url">
        <a class="share-link" href={shareUrl} target="_blank" rel="noopener">{shareUrl}</a>
        <CopyButton text={shareUrl} />
      </p>
    </div>
    {#if qrPromise}
      {#await qrPromise then qr}
        <div class="qr-slab tilt-1">
          <img class="qr" src={qr} alt="QR code — scan to join at {shareUrl}" />
        </div>
      {/await}
    {/if}
  </div>

  <!-- Team builder -->
  <p class="builder-hint">Click a contestant, then a team.</p>
  <div class="builder">
    <div class="pool slab">
      <h3 class="panel-title">Unassigned</h3>
      <div class="chip-list">
        {#each unassigned as [sid, c] (sid)}
          <button
            type="button"
            class="chip pressable"
            class:selected={selected === sid}
            class:offline={!c.connected}
            animate:flip={{ duration: reduced ? 0 : 240 }}
            in:receive={{ key: sid }}
            out:send={{ key: sid }}
            onclick={() => (selected = selected === sid ? null : sid)}
            aria-pressed={selected === sid}
          >
            {c.name}{c.connected ? '' : ' (offline)'}
          </button>
        {/each}
        {#if !unassigned.length}
          <div class="empty">
            {#if entries.length}
              <p class="hint">Everyone assigned.</p>
            {:else}
              <p class="hint">No one has joined yet</p>
              <svg
                class="doodle"
                viewBox="0 0 100 60"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                stroke-width="4"
                stroke-linecap="round"
              >
                <path d="M10 52 C 40 48, 70 34, 88 12" />
                <path d="M74 12 L 88 12 L 86 27" />
              </svg>
            {/if}
          </div>
        {/if}
      </div>
    </div>

    <div class="team-cols">
      {#each teams as [teamId, team] (teamId)}
        <div class="team-col slab" class:target={!!selected}>
          <h3 class="panel-title">{team.name}</h3>
          <div class="chip-list">
            {#each entries.filter(([, c]) => c.teamId === teamId) as [sid, c] (sid)}
              <button
                type="button"
                class="chip pressable"
                class:selected={selected === sid}
                class:offline={!c.connected}
                animate:flip={{ duration: reduced ? 0 : 240 }}
                in:receive={{ key: sid }}
                out:send={{ key: sid }}
                onclick={() => (selected = selected === sid ? null : sid)}
                aria-pressed={selected === sid}
              >
                {#if c.locked}
                  <svg class="padlock" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                    <path
                      d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 0 1 6 0v3H9Z"
                    />
                  </svg>
                  <span class="sr-only">locked by host</span>
                {/if}
                {c.name}{c.connected ? '' : ' (offline)'}
              </button>
            {/each}
          </div>
          <button
            type="button"
            class="btn assign"
            disabled={!selected}
            onclick={() => assign(teamId)}
          >
            Assign here
          </button>
        </div>
      {/each}
    </div>
  </div>

  <!-- Controls -->
  <div class="controls">
    {#if addingTeam}
      <form
        class="team-form"
        onsubmit={(e) => {
          e.preventDefault();
          createTeam();
        }}
      >
        <input
          class="field"
          placeholder="Team name"
          maxlength="30"
          bind:value={teamName}
          bind:this={teamField}
          onkeydown={(e) => {
            if (e.key === 'Escape') {
              addingTeam = false;
              teamName = '';
            }
          }}
        />
        <button type="submit" class="btn btn-primary" disabled={!teamName.trim()}>Add</button>
        <button
          type="button"
          class="btn"
          onclick={() => {
            addingTeam = false;
            teamName = '';
          }}
        >
          Cancel
        </button>
      </form>
    {:else}
      <button type="button" class="btn" onclick={() => (addingTeam = true)}>+ Team</button>
    {/if}
    {#if lockable}
      <button type="button" class="btn" onclick={toggleLock}>
        {selectedEntry.locked ? `Unlock ${selectedEntry.name}` : `Lock ${selectedEntry.name}`}
      </button>
    {/if}
    <button
      type="button"
      class="btn btn-primary"
      disabled={!ready}
      onclick={() => emit('host:game:start')}
    >
      Start game
    </button>
    <span class="hint">{lobbyHint}</span>
    {#if error}
      <span class="error" role="alert">{error}</span>
    {/if}
  </div>

  <!-- Host plumbing: off the show, corner footnote (this screen faces the crowd) -->
  <p class="ctl-footnote">
    Controller:
    <a class="ctl-link" href={controlUrl} target="_blank" rel="noopener">{controlUrl}</a>
    <CopyButton text={controlUrl} />
  </p>
</div>

<style>
  .lobby {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 8px 32px 32px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .hero {
    align-self: center;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: clamp(24px, 5vw, 64px);
    flex-wrap: wrap;
    padding: clamp(16px, 3vh, 32px) clamp(24px, 4vw, 56px);
    background: var(--color-stage-900);
  }
  .join-eyebrow {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(1rem, 1.8vw, 1.5rem);
    letter-spacing: 0.14em;
    color: var(--color-ink-300);
  }
  .join-lockup {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    text-align: center;
  }
  .join-url {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    justify-content: center;
  }
  .share-link {
    color: var(--color-ink-100);
    font-size: clamp(1.5rem, 2.6vw, 2.2rem);
    font-weight: 700;
  }
  /* Host-only plumbing: corner footnote, off the show. */
  .ctl-footnote {
    margin: 0;
    align-self: flex-end;
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--color-ink-300);
    font-size: 0.85rem;
  }
  .ctl-link {
    color: var(--color-ink-300);
    text-decoration: underline;
  }
  .qr-slab {
    padding: 12px;
    background: var(--color-ink-100);
    border: var(--border-chunk);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-set);
  }
  .qr {
    display: block;
    width: clamp(160px, 22vh, 260px);
    height: auto;
  }

  .builder-hint {
    margin: 0;
    color: var(--color-ink-300);
    font-weight: 600;
  }
  .builder {
    display: grid;
    grid-template-columns: minmax(14rem, 1fr) 3fr;
    gap: 20px;
    align-items: start;
  }
  .pool,
  .team-col {
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .team-col.target {
    border-color: var(--color-gold-400);
    border-style: dashed;
  }
  .team-cols {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
    gap: 20px;
  }
  .panel-title {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 1.15rem;
    color: var(--color-gold-400);
    line-height: 1.15;
  }
  .chip-list {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    min-height: 52px;
    align-content: flex-start;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 10px 18px;
    background: var(--color-stage-700);
    border: var(--border-chunk);
    border-radius: var(--radius-round, 999px);
    box-shadow: var(--shadow-flat);
    color: var(--color-ink-100);
    font-weight: 700;
    cursor: pointer;
    min-height: 48px;
  }
  .chip .padlock {
    width: 16px;
    height: 16px;
    color: var(--color-ink-300);
    flex: none;
  }
  /* Gold budget: selection is a white device, gold stays on money. */
  .chip.selected {
    border-color: var(--color-ink-100);
    background: var(--color-stage-800);
    color: var(--color-ink-100);
  }
  /* Chroma removal is the disabled language — no opacity tricks */
  .chip.offline {
    background: var(--color-locked);
    font-style: italic;
    box-shadow: none;
  }
  .assign {
    align-self: flex-start;
    padding: 8px 16px;
    font-size: 1rem;
  }

  .empty {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .hint {
    margin: 0;
    color: var(--color-ink-300);
    font-size: 0.95rem;
  }
  .doodle {
    width: 72px;
    height: 44px;
    color: var(--color-gold-400);
    flex: none;
  }

  .controls {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
  }
  .team-form {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .error {
    color: var(--color-wrong);
    font-weight: 700;
  }

  @media (max-width: 900px) {
    .builder {
      grid-template-columns: 1fr;
    }
  }
</style>
