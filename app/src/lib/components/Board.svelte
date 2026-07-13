<script>
  /**
   * The board grid (DESIGN.md §5.1). Shared by all surfaces.
   * board:   sanitized board from room state
   * onCell:  (catIdx, clueIdx) => void — makes live cells tappable (controller)
   * compact: controller/phone density (smaller cells, no tilt)
   * intro:   run the one-time build-in cascade (display, M2)
   */
  let {
    board = [],
    onCell = null,
    compact = false,
    intro = false,
    fill = false,
    glint = null, // "catIdx:clueIdx" — one-shot idle shimmer on that cell (M14)
  } = $props();

  const rows = $derived(board[0] ? board[0].clues.length : 0);
  // Column-by-column cascade delay for the M2 build-in.
  const delay = (ci, ri) => (intro ? `${ci * 40 + ri * 15}ms` : '0ms');
</script>

<div
  class="board"
  class:compact
  class:intro
  class:fill
  style:--cats={board.length}
  role="grid"
  aria-label="Game board"
>
  {#each board as cat, ci}
    <div
      class="cell cat"
      class:tilt-a={!compact && ci % 2 === 0}
      class:tilt-b={!compact && ci % 2 === 1}
      style:animation-delay={delay(ci, 0)}
      role="columnheader"
    >
      <span class="cat-text">{cat.name}</span>
    </div>
  {/each}
  {#each { length: rows } as _, ri}
    {#each board as cat, ci}
      {@const clue = cat.clues[ri]}
      {#if !clue}
        <div class="cell hole" role="gridcell" aria-hidden="true"></div>
      {:else if clue.done}
        <div class="cell done" role="gridcell" aria-label="{cat.name}, played"></div>
      {:else if onCell}
        <button
          class="cell live pressable"
          style:animation-delay={delay(ci, ri + 1)}
          onclick={() => onCell(ci, ri)}
          aria-label="{cat.name} for ${clue.value}"
        >
          <span class="money value">${clue.value}</span>
        </button>
      {:else}
        <div
          class="cell live"
          style:animation-delay={delay(ci, ri + 1)}
          role="gridcell"
          aria-label="{cat.name} for ${clue.value}"
        >
          <span class="money value" class:glint={glint === `${ci}:${ri}`}>${clue.value}</span>
        </div>
      {/if}
    {/each}
  {/each}
</div>

<style>
  .board {
    display: grid;
    /* minmax(0,1fr): columns may shrink below content min-width — a long
       category name must never widen the grid past its container. */
    grid-template-columns: repeat(var(--cats, 5), minmax(0, 1fr));
    gap: 8px;
    /* grooves: page darkness showing through */
  }
  .board.compact {
    gap: 4px;
  }
  /* fill: stretch rows into the container's full height (display stage). */
  .board.fill {
    height: 100%;
    grid-auto-rows: minmax(0, 1fr);
  }

  .cell {
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    min-height: 64px;
    padding: 6px;
    border-radius: var(--radius-sm);
  }
  .compact .cell {
    min-height: 48px;
    padding: 4px;
  }

  .cat {
    background: var(--color-stage-800);
    border: var(--border-chunk);
    color: var(--color-ink-100);
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    font-size: clamp(0.9rem, 1.7vw, 1.4rem);
    line-height: 1.15;
    min-height: 56px;
  }
  .compact .cat {
    font-size: 0.75rem;
    min-height: 40px;
  }
  .tilt-a {
    rotate: var(--tilt-1);
  }
  .tilt-b {
    rotate: var(--tilt-2);
  }
  .tilt-a .cat-text,
  .tilt-b .cat-text {
    rotate: 0deg;
  }
  .cat-text {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
    max-width: 100%;
  }
  /* Compact boards (phone map, controller): never shatter words — one line,
     ellipsis. It's a silhouette, not reading material. */
  .compact .cat-text {
    display: block;
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow-wrap: normal;
  }

  .live {
    background: var(--color-board-500);
    border: var(--border-chunk);
    box-shadow: var(--shadow-set);
    cursor: default;
  }
  button.live {
    cursor: pointer;
  }
  button.live:hover,
  button.live:focus-visible {
    transform: translateY(-2px);
    filter: brightness(1.15);
  }
  button.live:active {
    transform: translate(0.5rem, 0.5rem);
    filter: none;
  }
  .value {
    font-size: clamp(1.4rem, 3.2vw, 2.6rem);
  }
  .compact .value {
    font-size: 1.1rem;
  }

  /* Spent set piece: flush, silhouette kept. */
  .done {
    background: var(--color-board-700);
  }
  /* Gap in the set: present from game start so done ≠ hole. */
  .hole {
    background: var(--color-stage-900);
  }

  /* M2 build-in cascade (one-time; reduced-motion: none) */
  .intro .cell {
    animation: cell-in var(--t-scene) var(--ease-pop) backwards;
  }
  @keyframes cell-in {
    from {
      opacity: 0;
      scale: 0.8;
    }
    to {
      opacity: 1;
      scale: 1;
    }
  }
  /* M14 idle glint: one value catches the light for a beat. */
  .value.glint {
    animation: glint 500ms var(--ease-out);
  }
  @keyframes glint {
    0% {
      transform: skewX(0deg);
      filter: brightness(1);
    }
    35% {
      transform: skewX(-3deg) translateY(-2px);
      filter: brightness(1.5);
    }
    100% {
      transform: skewX(0deg);
      filter: brightness(1);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .intro .cell {
      animation: none;
    }
    .tilt-a,
    .tilt-b {
      rotate: none;
    }
    .value.glint {
      animation: none;
    }
  }
</style>
