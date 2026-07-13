<script>
  /**
   * Team score chips (DESIGN.md §5.3): ranked by score desc, FLIP reorder,
   * animated count-up ticks, leader border, "YOU" badge, negative handling.
   * adjust: optional (teamId, delta) => void — renders ±100 (controller).
   */
  import { flip } from 'svelte/animate';
  import { untrack } from 'svelte';
  import { rankedTeams } from '../winner.js';

  let { teams = {}, myTeamId = null, adjust = null, big = false, pinMine = false } = $props();

  // pinMine: contestant phones put YOUR team first, rest ranked (§7 chrome).
  const ranked = $derived.by(() => {
    const r = rankedTeams(teams);
    if (!pinMine || !myTeamId) return r;
    return [...r.filter((t) => t.id === myTeamId), ...r.filter((t) => t.id !== myTeamId)];
  });
  const topScore = $derived(
    ranked.length ? Math.max(...ranked.map((t) => t.score)) : 0
  );

  // Animated display values: tick toward the real score (M8).
  let shown = $state({});
  const reduced =
    typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  $effect(() => {
    for (const t of ranked) {
      const target = t.score;
      // untrack: ticking `shown` must not re-trigger this effect.
      const current = untrack(() => shown[t.id]);
      if (current === undefined) {
        shown[t.id] = target;
      } else if (current !== target) {
        if (reduced) {
          shown[t.id] = target;
          continue;
        }
        const steps = 16;
        const step = (target - current) / steps;
        let i = 0;
        const from = current;
        const id = setInterval(() => {
          i++;
          shown[t.id] = i >= steps ? target : Math.round(from + step * i);
          if (i >= steps) clearInterval(id);
        }, 500 / steps);
      }
    }
  });
</script>

<div class="strip" class:big role="list" aria-label="Team scores">
  {#each ranked as team, i (team.id)}
    <div
      class="chip"
      class:leader={team.score === topScore &&
        ranked.length > 1 &&
        ranked.some((t) => t.score !== 0)}
      class:mine={team.id === myTeamId}
      class:tilt-a={i % 2 === 0}
      class:tilt-b={i % 2 === 1}
      animate:flip={{ duration: reduced ? 0 : 240 }}
      role="listitem"
    >
      {#if team.id === myTeamId}
        <span class="you" aria-hidden="true">YOU</span>
      {/if}
      <span class="name">{team.name}</span>
      <span class="money score" class:negative={team.score < 0}>
        {shown[team.id] < 0 ? '−' : ''}${Math.abs(shown[team.id] ?? team.score)}
      </span>
      {#if adjust}
        <span class="adjust">
          <button class="btn btn-ghost mini" onclick={() => adjust(team.id, -100)} aria-label="Subtract 100 from {team.name}">−100</button>
          <button class="btn btn-ghost mini" onclick={() => adjust(team.id, 100)} aria-label="Add 100 to {team.name}">+100</button>
        </span>
      {/if}
    </div>
  {/each}
</div>

<style>
  .strip {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    align-items: center;
  }
  .chip {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 16px;
    background: var(--color-stage-800);
    border: var(--border-chunk);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-flat);
  }
  .big .chip {
    padding: 12px 24px;
  }
  .tilt-a {
    rotate: var(--tilt-1);
  }
  .tilt-b {
    rotate: var(--tilt-2);
  }
  /* Gold budget: gold is money. Leader/YOU are white devices. */
  .leader {
    border-color: var(--color-ink-100);
  }
  .mine {
    border-color: var(--color-ink-100);
  }
  .you {
    position: absolute;
    top: -12px;
    right: -10px;
    rotate: var(--tilt-3);
    background: var(--color-ink-100);
    color: var(--color-ink-900);
    font-family: var(--font-display);
    font-size: 0.7rem;
    padding: 2px 8px;
    border: 2px solid var(--color-stage-950);
    border-radius: 6px;
  }
  .name {
    font-weight: 700;
  }
  .big .name {
    font-size: 1.5rem;
  }
  .score {
    font-size: 1.25rem;
  }
  .big .score {
    font-size: 2rem;
  }
  .score.negative {
    color: var(--color-wrong);
    text-shadow: none;
  }
  .adjust {
    display: flex;
    gap: 4px;
  }
  .mini {
    padding: 6px 10px;
    font-size: 0.875rem;
    min-height: 44px;
    box-shadow: none;
  }
  @media (prefers-reduced-motion: reduce) {
    .tilt-a,
    .tilt-b {
      rotate: none;
    }
  }
</style>
