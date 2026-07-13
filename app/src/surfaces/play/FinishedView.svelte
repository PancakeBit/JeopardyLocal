<script>
  /**
   * §7.4 finished — personal verdict framing. Your team won: "YOU WON!"
   * (confetti fires from Play's win event). Otherwise the winner + your
   * placement. Full ranked scoreboard below; no buttons (host restarts).
   */
  import ScoreStrip from '../../lib/components/ScoreStrip.svelte';
  import { winningTeamIds } from '../../lib/winner.js';

  let { s, myTeamId } = $props();

  const winners = $derived(winningTeamIds(s.teams));
  const won = $derived(myTeamId !== null && winners.includes(myTeamId));
  const winnerNames = $derived(winners.map((id) => s.teams[id].name.toUpperCase()));
  const headline = $derived(
    won
      ? 'YOU WON!'
      : winners.length > 1
        ? `TIE: ${winnerNames.join(' & ')}`
        : `${winnerNames[0] ?? 'NOBODY'} WINS`
  );

  function ordinal(n) {
    const v = n % 100;
    if (v >= 11 && v <= 13) return `${n}th`;
    return `${n}${['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
  }
  const placement = $derived.by(() => {
    if (won || myTeamId === null) return '';
    const mine = s.teams[myTeamId];
    if (!mine) return '';
    const better = Object.values(s.teams).filter((t) => t.score > mine.score).length;
    return `you came ${ordinal(better + 1)}`;
  });
</script>

<main class="finished">
  <h1 class="headline tilt-1" class:won>{headline}</h1>
  {#if placement}
    <p class="placement" aria-live="polite">({placement})</p>
  {/if}
  <div class="scores">
    <ScoreStrip teams={s.teams} {myTeamId} />
  </div>
</main>

<style>
  .finished {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 20px;
    text-align: center;
    padding: 24px 8px;
  }

  .headline {
    font-family: var(--font-display);
    font-weight: 400;
    color: var(--color-ink-100);
    font-size: clamp(2rem, 11vw, 3rem);
    line-height: 1.15;
    margin: 0;
    animation: slam-in 500ms var(--ease-pop) backwards;
  }
  .headline.won {
    color: var(--color-gold-400);
    text-shadow: 4px 4px 0 var(--color-gold-600);
    font-size: clamp(2.5rem, 14vw, 3.5rem);
  }

  .placement {
    margin: -8px 0 0;
    color: var(--color-ink-300);
    font-size: 1.125rem;
  }

  .scores {
    display: flex;
    justify-content: center;
    max-width: 100%;
    overflow-x: auto;
    padding: 16px 6px 12px;
  }
  .scores :global(.strip) {
    justify-content: center;
  }

  @keyframes slam-in {
    from {
      opacity: 0;
      scale: 1.4;
    }
    to {
      opacity: 1;
      scale: 1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .headline {
      rotate: none;
      animation: fade-in 150ms ease-out backwards;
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
