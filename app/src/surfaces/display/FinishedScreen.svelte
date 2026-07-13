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
  <!-- The crown: hand-cut plywood, slightly crooked, like everything here. -->
  <svg class="crown" viewBox="0 0 64 40" aria-hidden="true">
    <path
      d="M4 34 L8 12 L20 24 L32 4 L44 24 L56 12 L60 34 Z"
      fill="var(--color-gold-400)"
      stroke="var(--color-stage-950)"
      stroke-width="3"
      stroke-linejoin="round"
    />
    <circle cx="8" cy="10" r="3.4" fill="var(--color-gold-300)" stroke="var(--color-stage-950)" stroke-width="2" />
    <circle cx="32" cy="4" r="3.4" fill="var(--color-gold-300)" stroke="var(--color-stage-950)" stroke-width="2" />
    <circle cx="56" cy="10" r="3.4" fill="var(--color-gold-300)" stroke="var(--color-stage-950)" stroke-width="2" />
  </svg>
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

  <button type="button" class="btn btn-ghost new-game" onclick={newGame}>New game</button>
</div>

<style>
  .finished {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: clamp(12px, 3vh, 32px);
    padding: 24px;
    overflow: hidden;
  }
  /* Scenery: a hard-edged stage floor band under the podium. */
  .finished::before {
    content: '';
    position: absolute;
    left: -10%;
    right: -10%;
    bottom: 8%;
    height: clamp(90px, 22vh, 220px);
    background: var(--color-stage-800);
    border-top: var(--border-chunk);
    border-bottom: var(--border-chunk);
    transform: rotate(var(--tilt-1));
    z-index: -1;
  }
  .crown {
    width: clamp(64px, 9vw, 120px);
    rotate: var(--tilt-3);
    margin-bottom: -8px;
    filter: drop-shadow(5px 5px 0 oklch(0.1 0.04 278));
    animation: crown-drop 500ms var(--ease-pop) backwards;
    animation-delay: 400ms;
  }
  @keyframes crown-drop {
    from {
      opacity: 0;
      transform: translateY(-40px) rotate(12deg);
    }
    to {
      opacity: 1;
      transform: translateY(0) rotate(0);
    }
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
  /* The payoff IS money: full gold, full clamp. */
  .winner-name {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 400;
    color: var(--color-gold-400);
    font-size: clamp(3.5rem, 12vw, 10rem);
    line-height: 1.1;
    text-align: center;
    text-shadow:
      4px 4px 0 var(--color-gold-600),
      9px 9px 0 var(--color-board-500);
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
    font-size: clamp(1.4rem, 2.8vw, 2.4rem);
  }
  .score {
    font-size: clamp(1.8rem, 3.6vw, 3.2rem);
  }
  .score.negative {
    color: var(--color-wrong);
    text-shadow: none;
  }

  /* Utility, not part of the show: quiet, bottom edge. */
  .new-game {
    margin-top: clamp(12px, 4vh, 40px);
    opacity: 0.75;
  }

  @media (prefers-reduced-motion: reduce) {
    .crown {
      rotate: none;
      animation: fade-in 150ms ease-out backwards;
      animation-delay: 0ms;
    }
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
