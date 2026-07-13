<script>
  // §6.1 board editor — the one utilitarian screen on this surface.
  // Tilt dialed to 0, density up; the board lights up cell by cell as the
  // host writes (that IS the progress indicator). Local model ported from
  // public/js/host.js; sent to the server on "Start lobby".
  import ClueModal from './ClueModal.svelte';

  let { room } = $props();

  const MAX_CATEGORIES = 8;
  const MAX_ROWS = 10;
  const blankClue = (r) => ({ value: (r + 1) * 100, clue: '', answer: '' });
  const blankCategory = (rows) =>
    ({ name: '', clues: Array.from({ length: rows }, (_, r) => blankClue(r)) });

  let rowCount = $state(5);
  let cats = $state(Array.from({ length: 5 }, () => blankCategory(5)));
  let editing = $state(null); // { catIdx, clueIdx }
  let answerSeconds = $state(5);
  let error = $state('');
  let starting = $state(false);

  const filled = $derived(
    cats.reduce((n, cat) => n + cat.clues.filter((c) => c.clue.trim()).length, 0)
  );
  const hint = $derived(
    filled
      ? `${filled} clue${filled === 1 ? '' : 's'} filled — empty cells stay off the board.`
      : 'Click any cell to write your first clue. Empty cells stay off the board.'
  );

  function addCat() {
    if (cats.length < MAX_CATEGORIES) cats.push(blankCategory(rowCount));
  }
  function removeCat() {
    if (cats.length > 1) cats.pop();
  }
  function addRow() {
    if (rowCount >= MAX_ROWS) return;
    rowCount++;
    for (const cat of cats) cat.clues.push(blankClue(cat.clues.length));
  }
  function removeRow() {
    if (rowCount <= 1) return;
    rowCount--;
    for (const cat of cats) cat.clues.pop();
  }

  function saveCell(next) {
    const c = cats[editing.catIdx].clues[editing.clueIdx];
    c.value = next.value;
    c.clue = next.clue;
    c.answer = next.answer;
    editing = null;
  }

  async function startLobby() {
    if (starting) return;
    starting = true;
    error = '';
    const res = await room.emitAck('host:board:set', $state.snapshot(cats));
    if (res && !res.ok) {
      error = res.error || 'Could not save the board.';
      starting = false;
      return;
    }
    const secs = Math.min(120, Math.max(1, Math.round(Number(answerSeconds) || 5)));
    const res2 = await room.emitAck('host:lobby:start', { answerSeconds: secs });
    if (res2 && !res2.ok) error = res2.error || 'Could not start the lobby.';
    starting = false;
  }
</script>

<div class="editor">
  <h2 class="title">Build your board</h2>

  <div class="toolbar">
    <button type="button" class="btn tool" onclick={addCat} disabled={cats.length >= MAX_CATEGORIES}>
      + Category
    </button>
    <button type="button" class="btn tool" onclick={removeCat} disabled={cats.length <= 1}>
      − Category
    </button>
    <button type="button" class="btn tool" onclick={addRow} disabled={rowCount >= MAX_ROWS}>
      + Row
    </button>
    <button type="button" class="btn tool" onclick={removeRow} disabled={rowCount <= 1}>
      − Row
    </button>
    <label class="seconds">
      Answer timer (s)
      <input class="field num" type="number" min="1" max="120" bind:value={answerSeconds} />
    </label>
    <button
      type="button"
      class="btn btn-primary"
      onclick={startLobby}
      disabled={filled < 1 || starting}
    >
      Start lobby
    </button>
    <span class="hint">{hint}</span>
    {#if error}
      <span class="error" role="alert">{error}</span>
    {/if}
  </div>

  <div class="egrid" style:--cats={cats.length}>
    {#each cats as cat, ci}
      <div class="ehead">
        <input
          class="cat-input"
          maxlength="30"
          placeholder="Category {ci + 1}"
          aria-label="Category {ci + 1} name"
          bind:value={cat.name}
        />
      </div>
    {/each}
    {#each { length: rowCount } as _, ri}
      {#each cats as cat, ci}
        {@const c = cat.clues[ri]}
        <button
          type="button"
          class="ecell pressable"
          class:filled={c.clue.trim()}
          class:empty={!c.clue.trim()}
          onclick={() => (editing = { catIdx: ci, clueIdx: ri })}
          aria-label="{cat.name || `Category ${ci + 1}`} row {ri + 1}, ${c.value}, {c.clue.trim()
            ? 'filled'
            : 'empty'}"
        >
          {#if c.clue.trim()}
            <span class="money val">${c.value}</span>
          {:else}
            <span class="val-empty">${c.value}</span>
          {/if}
        </button>
      {/each}
    {/each}
  </div>
</div>

{#if editing}
  <ClueModal
    title="{cats[editing.catIdx].name || `Category ${editing.catIdx + 1}`} — row {editing.clueIdx + 1}"
    clue={cats[editing.catIdx].clues[editing.clueIdx]}
    onSave={saveCell}
    onCancel={() => (editing = null)}
  />
{/if}

<style>
  .editor {
    flex: 1;
    min-height: 0;
    overflow-y: auto; /* the editor alone may scroll (§12) */
    padding: 8px 24px 32px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .title {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 1.6rem;
    color: var(--color-ink-100);
    line-height: 1.15;
  }
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
  }
  .tool {
    padding: 8px 16px;
    font-size: 1rem;
  }
  .seconds {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-weight: 700;
    color: var(--color-ink-300);
  }
  .num {
    width: 5.5rem;
    padding: 8px 10px;
  }
  .hint {
    color: var(--color-ink-300);
    font-size: 0.95rem;
  }
  .error {
    color: var(--color-wrong);
    font-weight: 700;
  }

  .egrid {
    display: grid;
    grid-template-columns: repeat(var(--cats, 5), 1fr);
    gap: 8px;
  }
  .ehead {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 56px;
    padding: 6px;
    background: var(--color-stage-800);
    border: var(--border-chunk);
    border-radius: var(--radius-sm);
  }
  .cat-input {
    width: 100%;
    background: transparent;
    border: none;
    border-bottom: 2px dashed var(--color-gold-400);
    color: var(--color-ink-100);
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    text-align: center;
    padding: 4px 2px;
  }
  .cat-input::placeholder {
    color: var(--color-ink-300);
    text-transform: none;
    letter-spacing: normal;
    font-weight: 600;
  }

  .ecell {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 64px;
    padding: 6px;
    border-radius: var(--radius-sm);
    cursor: pointer;
  }
  /* Unfilled socket */
  .ecell.empty {
    background: var(--color-stage-900);
    border: 2px dashed var(--color-stage-700);
    box-shadow: none;
  }
  .val-empty {
    font-family: var(--font-display);
    color: var(--color-ink-300);
    font-size: 1.4rem;
  }
  /* Lit cell: full live treatment — the board lights up as the host writes */
  .ecell.filled {
    background: var(--color-board-500);
    border: var(--border-chunk);
    box-shadow: var(--shadow-set);
  }
  .val {
    font-size: 1.6rem;
  }
  .ecell:hover:not(:active) {
    filter: brightness(1.15);
  }
</style>
