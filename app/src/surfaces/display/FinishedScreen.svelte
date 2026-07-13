<script>
  // §6.8 winner screen — the only screen allowed to be chaotic.
  // Name slam + brand confetti + podium roll call (M12).
  import { onMount, onDestroy } from 'svelte';
  import { winningTeamIds, rankedTeams } from '../../lib/winner.js';
  import { winnerBurst, winnerDrizzle, reducedMotion } from '../../lib/confetti.js';

  let { room } = $props();
  const s = $derived(room.state);
  const reduced = reducedMotion();

  const winnerIds = $derived(winningTeamIds(s.teams));
  const winners = $derived(winnerIds.map((id) => s.teams[id]).filter(Boolean));
  const tie = $derived(winners.length > 1);
  const ranked = $derived(rankedTeams(s.teams));

  // Podium roll call: scores tick 0 -> final over 900ms, staggered 150ms.
  let shown = $state({});
  let stopDrizzle = () => {};
  const timers = [];

  onMount(() => {
    const teams = rankedTeams(room.state.teams);
    if (reduced) {
      for (const t of teams) shown[t.id] = t.score;
      return;
    }
    winnerBurst();
    stopDrizzle = winnerDrizzle();
    teams.forEach((t, i) => {
      shown[t.id] = 0;
      timers.push(
        setTimeout(() => {
          const steps = 18;
          let k = 0;
          const id = setInterval(() => {
            k++;
            shown[t.id] = k >= steps ? t.score : Math.round((t.score * k) / steps);
            if (k >= steps) clearInterval(id);
          }, 900 / steps);
          timers.push(id);
        }, 700 + i * 150)
      );
    });
  });

  onDestroy(() => {
    stopDrizzle();
    timers.forEach((id) => {
      clearTimeout(id);
      clearInterval(id);
    });
  });

  function newGame() {
    // Starting a fresh game means a fresh room (port of host.js).
    sessionStorage.removeItem('hostCode');
    location.reload();
  }
</script>

<div class="finished">
  <p class="eyebrow">{tie ? "IT'S A TIE!" : 'WINNER'}</p>

  <div class="names">
    {#each winners as team, i}
      <h1 class="winner-name tilt" style:--i={i}>{team.name}</h1>
    {:else}
      <h1 class="winner-name">GAME OVER</h1>
    {/each}
  </div>

  <div class="podium" role="list" aria-label="Final scores">
    {#each ranked as team, i (team.id)}
      <div
        class="chip"
        class:leader={winnerIds.includes(team.id)}
        style:--i={i}
        role="listitem"
      >
        <span class="team">{team.name}</span>
        <span class="money score" class:negative={team.score < 0}>
          {(shown[team.id] ?? team.score) < 0 ? '−' : ''}${Math.abs(shown[team.id] ?? team.score)}
        </span>
      </div>
    {/each}
  </div>

  <button type="button" class="btn btn-primary new-game" onclick={newGame}>New game</button>
</div>

<style>
  .finished {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: clamp(12px, 3vh, 32px);
    padding: 24px;
    overflow-y: auto;
    background: var(--color-stage-950);
  }
  .eyebrow {
    margin: 0;
    font-family: var(--font-display);
    color: var(--color-gold-400);
    text-shadow: 3px 3px 0 var(--color-gold-600);
    font-size: clamp(1.4rem, 3.2vw, 2.6rem);
    letter-spacing: 0.12em;
    animation: slam 500ms var(--ease-pop) backwards;
  }
  .names {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }
  .winner-name {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 400;
    color: var(--color-ink-100);
    font-size: clamp(3rem, 9vw, 8rem);
    line-height: 1.15;
    text-align: center;
    text-shadow: 6px 6px 0 var(--color-board-500);
    animation: slam 500ms var(--ease-pop) backwards;
    animation-delay: calc(var(--i, 0) * 120ms + 100ms);
  }
  .winner-name.tilt {
    rotate: var(--tilt-1);
  }
  @keyframes slam {
    from {
      opacity: 0;
      scale: 1.5;
    }
    to {
      opacity: 1;
      scale: 1;
    }
  }

  .podium {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 16px;
    max-width: 80rem;
  }
  .chip {
    display: flex;
    align-items: baseline;
    gap: 16px;
    padding: 14px 28px;
    background: var(--color-stage-800);
    border: var(--border-chunk);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-set);
    animation: chip-in 300ms var(--ease-out) backwards;
    animation-delay: calc(var(--i, 0) * 150ms + 600ms);
  }
  .chip:nth-child(odd) {
    rotate: var(--tilt-1);
  }
  .chip:nth-child(even) {
    rotate: var(--tilt-2);
  }
  .chip.leader {
    border-color: var(--color-gold-400);
  }
  @keyframes chip-in {
    from {
      opacity: 0;
      transform: translateY(12px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  .team {
    font-weight: 700;
    font-size: clamp(1.2rem, 2.2vw, 1.8rem);
  }
  .score {
    font-size: clamp(1.5rem, 2.8vw, 2.4rem);
  }
  .score.negative {
    color: var(--color-wrong);
    text-shadow: none;
  }

  .new-game {
    margin-top: clamp(4px, 2vh, 16px);
  }

  @media (prefers-reduced-motion: reduce) {
    .eyebrow,
    .winner-name,
    .chip {
      animation: fade-in 150ms ease-out backwards;
      animation-delay: 0ms;
    }
    .winner-name.tilt,
    .chip:nth-child(odd),
    .chip:nth-child(even) {
      rotate: none;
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
