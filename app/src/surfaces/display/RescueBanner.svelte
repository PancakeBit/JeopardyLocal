<script>
  // §6.9 rescue banner: game running with nothing driving it. A service
  // message, not part of the show — non-tilted, compact, above the overlay.
  import { fly } from 'svelte/transition';
  import { reducedMotion } from '../../lib/confetti.js';
  import CopyButton from './CopyButton.svelte';

  let { shareUrl = '' } = $props();
  const url = $derived(shareUrl ? shareUrl.replace('/?code=', '/control.html?code=') : '');
  const reduced = reducedMotion();
</script>

<div
  class="rescue"
  role="status"
  transition:fly={{ y: reduced ? 0 : 24, duration: reduced ? 0 : 240 }}
>
  <span class="msg">No controller connected — open</span>
  <a class="link" href={url} target="_blank" rel="noopener">{url}</a>
  <CopyButton text={url} />
</div>

<style>
  .rescue {
    position: fixed;
    left: 50%;
    bottom: 16px;
    transform: translateX(-50%);
    z-index: var(--z-banner);
    display: flex;
    align-items: center;
    gap: 12px;
    max-width: min(92vw, 60rem);
    padding: 10px 18px;
    background: var(--color-stage-800);
    border: 3px solid var(--color-gold-400);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-set);
  }
  .msg {
    font-weight: 700;
    white-space: nowrap;
  }
  .link {
    color: var(--color-gold-300);
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
