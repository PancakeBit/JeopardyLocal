<script>
  /**
   * §7.1 waiting room — lobby / intro (and editing, which the old play.js
   * treated as lobby). Never shows the spiel text: heads up at the TV.
   * team: my team object or null. me: my contestant entry (locked flag).
   * onJoin(teamId) / onCreate(name): ack-promise callbacks for team
   * self-serve; picker renders only in the lobby and hides when locked.
   */
  let { s, team, me = null, myTeamId = null, onJoin = null, onCreate = null } = $props();

  // It's YOUR badge moment — say their name (first word fits the slab).
  const firstName = $derived(me && me.name ? me.name.split(' ')[0].toUpperCase() : null);

  let creating = $state(false);
  let newName = $state('');
  let error = $state('');
  let busy = $state(false);

  const locked = $derived(!!(me && me.locked));
  const pickable = $derived(s.state === 'lobby' && !locked && onJoin && onCreate);
  const teamEntries = $derived(Object.entries(s.teams));

  async function join(teamId) {
    if (busy || teamId === myTeamId) return;
    busy = true;
    error = '';
    const res = await onJoin(teamId);
    if (!res.ok) error = res.error || 'Could not switch teams';
    busy = false;
  }

  async function create() {
    const name = newName.trim();
    if (busy || !name) return;
    busy = true;
    error = '';
    const res = await onCreate(name);
    if (!res.ok) {
      error = res.error || 'Could not create the team';
    } else {
      creating = false;
      newName = '';
    }
    busy = false;
  }
</script>

<main class="waiting">
  <h1 class="headline tilt-1">{firstName ? `YOU'RE IN, ${firstName}!` : "YOU'RE IN!"}</h1>

  {#if team}
    {#key team.name}
      <div class="chip mine pop">
        <span class="chip-name">{team.name}</span>
        {#if locked}
          <svg class="padlock" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
            <path
              d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 0 1 6 0v3H9Z"
            />
          </svg>
        {/if}
      </div>
    {/key}
  {:else}
    <div class="chip unknown bob" aria-hidden="true">?</div>
  {/if}

  {#if pickable}
    <section class="picker" aria-label="Pick a team">
      {#if teamEntries.length}
        <p class="picker-label">{team ? 'SWITCH TEAMS' : 'PICK A TEAM'}</p>
        <div class="team-list">
          {#each teamEntries as [id, t] (id)}
            <button
              class="team-btn pressable"
              class:current={id === myTeamId}
              disabled={busy || id === myTeamId}
              onclick={() => join(id)}
              aria-pressed={id === myTeamId}
            >
              {t.name}
              {#if id === myTeamId}<span class="tag">YOURS</span>{/if}
            </button>
          {/each}
        </div>
      {/if}
      {#if creating}
        <form
          class="create-row"
          onsubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <!-- svelte-ignore a11y_autofocus -->
          <input
            class="field"
            bind:value={newName}
            maxlength="30"
            placeholder="Team name"
            enterkeyhint="done"
            autofocus
            aria-label="New team name"
          />
          <button class="btn btn-primary" type="submit" disabled={busy || !newName.trim()}>
            Add
          </button>
          <button
            class="btn btn-ghost"
            type="button"
            onclick={() => {
              creating = false;
              error = '';
            }}
          >
            Cancel
          </button>
        </form>
      {:else}
        <button class="btn btn-ghost new-team" onclick={() => (creating = true)}>
          + New team
        </button>
      {/if}
      {#if error}
        <p class="error" role="alert">{error}</p>
      {/if}
    </section>
  {/if}

  <div class="status" aria-live="polite">
    {#if s.state === 'intro'}
      <p>
        Eyes up — your host is explaining the rules. You'll have
        <strong class="gold">{s.answerSeconds}s</strong> once you buzz. Answer as a
        <strong class="gold">QUESTION</strong>!
      </p>
    {:else if locked}
      <p>The host locked you to <strong>{team ? team.name : 'a team'}</strong>. Sit tight.</p>
    {:else if team}
      <p>You're on <strong>{team.name}</strong>. Waiting for the host to start…</p>
    {:else if teamEntries.length}
      <p>Pick a team, make one, or wait for the host to place you.</p>
    {:else}
      <p>Make the first team, or wait for the host to set them up.</p>
    {/if}
  </div>
</main>

<style>
  .waiting {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 28px;
    text-align: center;
    padding: 24px 16px;
  }

  .headline {
    font-family: var(--font-display);
    font-weight: 400;
    color: var(--color-gold-400);
    text-shadow: 4px 4px 0 var(--color-gold-600);
    font-size: clamp(2.5rem, 13vw, 3.5rem);
    line-height: 1.15;
    margin: 0;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 64px;
    padding: 12px 28px;
    background: var(--color-stage-800);
    border: var(--border-chunk);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-set);
    rotate: var(--tilt-2);
  }
  .chip-name {
    font-weight: 700;
    font-size: 1.5rem;
  }
  .chip.mine {
    border-color: var(--color-ink-100);
  }
  /* Being drafted feels good: chip pops in with the celebration ease. */
  .chip.pop {
    animation: chip-pop var(--t-quick) var(--ease-pop) backwards;
  }
  .chip.unknown {
    font-family: var(--font-display);
    font-size: 2rem;
    color: var(--color-ink-300);
    min-width: 64px;
    animation: bob 2.4s ease-in-out infinite;
  }

  .padlock {
    width: 22px;
    height: 22px;
    margin-left: 10px;
    color: var(--color-ink-100);
  }

  /* ----- Team picker (lobby self-serve) ----- */
  .picker {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    width: min(100%, 360px);
  }
  .picker-label {
    margin: 0;
    font-family: var(--font-display);
    font-size: 0.9rem;
    letter-spacing: 0.12em;
    color: var(--color-ink-300);
  }
  .team-list {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
    width: 100%;
  }
  .team-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 48px;
    padding: 10px 20px;
    background: var(--color-stage-800);
    border: var(--border-chunk);
    border-color: var(--color-stage-700);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-flat);
    color: var(--color-ink-100);
    font-weight: 700;
    font-size: 1.125rem;
    cursor: pointer;
  }
  .team-btn.current {
    border-color: var(--color-ink-100);
    cursor: default;
    box-shadow: none;
  }
  .team-btn:disabled:not(.current) {
    opacity: 0.6;
  }
  .tag {
    font-family: var(--font-display);
    font-size: 0.65rem;
    background: var(--color-ink-100);
    color: var(--color-ink-900);
    border-radius: 6px;
    padding: 2px 6px;
  }
  .create-row {
    display: flex;
    gap: 8px;
    width: 100%;
  }
  .create-row .field {
    flex: 1;
    min-width: 0;
  }
  .new-team {
    min-height: 48px;
  }
  .error {
    margin: 0;
    color: var(--color-urgent);
    font-weight: 700;
  }

  .status {
    max-width: 34ch;
    font-size: 1.125rem;
    color: var(--color-ink-300);
  }
  .status p {
    margin: 0;
  }
  .status strong {
    color: var(--color-ink-100);
  }
  .status strong.gold {
    color: var(--color-ink-100);
    text-decoration: underline 2px var(--color-stage-700);
    text-underline-offset: 3px;
  }

  @keyframes chip-pop {
    from {
      opacity: 0;
      scale: 0.6;
    }
    to {
      opacity: 1;
      scale: 1;
    }
  }
  @keyframes bob {
    0%,
    100% {
      translate: 0 0;
    }
    50% {
      translate: 0 -8px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .headline {
      rotate: none;
    }
    .chip {
      rotate: none;
    }
    .chip.bob {
      animation: none; /* static placeholder (§7.1) */
    }
    .chip.pop {
      animation: fade-in 150ms ease-out backwards; /* feedback stays, travel stops */
    }
    @keyframes fade-in {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }
  }
</style>
