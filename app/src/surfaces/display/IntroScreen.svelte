<script>
  // §6.3 opening spiel — a title card the host reads aloud like a monologue.
  // Six rule lines slide up one at a time, 600ms apart, so the crowd reads along.
  let { answerSeconds = 5 } = $props();
</script>

<div class="intro">
  <div class="card tilt-1">
    <div class="card-inner">
      <h1 class="title">WELCOME TO JEOPARDY!</h1>
      <ol class="rules">
        <li class="rule" style:--i={0}>
          The board is full of categories. Every clue has a dollar value —
          <strong class="key">bigger money, tougher clue</strong>.
        </li>
        <li class="rule" style:--i={1}>
          Here's the twist: clues are phrased as <em>answers</em>. Your response must be in the
          <strong class="key">form of a QUESTION</strong> — “What is…?”, “Who is…?”
        </li>
        <li class="rule" style:--i={2}>
          Your device is your buzzer. <strong class="key">First team to buzz in</strong> gets to
          answer.
        </li>
        <li class="rule" style:--i={3}>
          Once you buzz, you have <strong class="key">{answerSeconds}</strong> seconds to answer.
        </li>
        <li class="rule" style:--i={4}>
          Correct answers win the clue's value. Wrong answers — or running out of time —
          <strong class="key">lose it</strong>, and the other teams get their shot.
        </li>
        <li class="rule" style:--i={5}>
          Forget the question format and it counts as wrong. Each team gets
          <strong class="key">ONE free pass</strong>.
        </li>
      </ol>
    </div>
  </div>
  <p class="footer">Your host starts the game from the controller.</p>
</div>

<style>
  .intro {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 20px;
    padding: 24px;
    /* Reserve room for the rescue banner so rule 6 never hides under it. */
    padding-bottom: 88px;
    overflow-y: auto;
  }
  .card {
    /* margin:auto centers when there's room but stays scrollable-from-top
       when there isn't — flex centering clips overflowing content. */
    margin: auto auto 0;
    background: var(--color-board-500);
    border: var(--border-chunk);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-hero);
    padding: clamp(16px, 3vh, 40px) clamp(24px, 5vw, 64px);
    max-width: 68rem;
  }
  .footer {
    margin-bottom: auto;
  }
  /* Whimsy in the frame, clarity in the content: slab tilts, text doesn't. */
  .card-inner {
    rotate: calc(-1 * var(--tilt-1));
  }
  .title {
    margin: 0 0 clamp(12px, 3vh, 32px);
    font-family: var(--font-display);
    font-weight: 400;
    color: var(--color-gold-400);
    text-shadow: 3px 3px 0 var(--color-gold-600);
    font-size: clamp(1.8rem, 4.2vh, 3.4rem);
    line-height: 1.15;
    text-align: center;
  }
  .rules {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: clamp(10px, 2vh, 20px);
  }
  .rule {
    font-size: clamp(1.1rem, 2.6vh, 1.7rem);
    font-weight: 600;
    line-height: 1.4;
    color: var(--color-ink-100);
    animation: rule-in 420ms var(--ease-out) backwards;
    animation-delay: calc(var(--i) * 600ms + 500ms);
  }
  /* Gold budget: gold is money — emphasis here is weight + white, not color. */
  .key {
    color: var(--color-ink-100);
    font-weight: 800;
    text-decoration: underline 3px var(--color-board-700);
    text-underline-offset: 4px;
  }
  .footer {
    margin: 0;
    color: var(--color-ink-300);
    font-size: clamp(1rem, 1.8vw, 1.4rem);
    font-weight: 600;
    animation: rule-in 420ms var(--ease-out) backwards;
    animation-delay: calc(6 * 600ms + 500ms);
  }
  @keyframes rule-in {
    from {
      opacity: 0;
      transform: translateY(16px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .card {
      rotate: none;
    }
    .card-inner {
      rotate: none;
    }
    .rule,
    .footer {
      animation: none;
    }
  }
</style>
