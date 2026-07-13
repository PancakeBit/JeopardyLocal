<script>
  // Display surface root (DESIGN.md §6): projector/TV stage. Renders room:update,
  // routes screens off state.state (§14), and is the room's speaker (§11).
  import { createRoom } from '../../lib/room.svelte.js';
  import { Sound } from '../../lib/sound.js';
  import { winnerText } from '../../lib/winner.js';
  import { reducedMotion } from '../../lib/confetti.js';
  import Logo from '../../lib/components/Logo.svelte';
  import CodeSlab from '../../lib/components/CodeSlab.svelte';
  import { fade, fly } from 'svelte/transition';
  import EditorScreen from './EditorScreen.svelte';
  import LobbyScreen from './LobbyScreen.svelte';
  import IntroScreen from './IntroScreen.svelte';
  import GameScreen from './GameScreen.svelte';
  import FinishedScreen from './FinishedScreen.svelte';
  import RescueBanner from './RescueBanner.svelte';

  const room = createRoom();
  const reduced = reducedMotion();

  // --- Create / reclaim the room (port of host.js createRoom) ---
  async function claim() {
    const prior = sessionStorage.getItem('hostCode');
    const res = await room.emitAck('host:create', prior ? { code: prior } : null);
    if (res && res.ok && res.code) sessionStorage.setItem('hostCode', res.code);
  }
  room.socket.on('connect', claim); // also fires on auto-reconnect -> reclaims
  if (room.socket.connected) claim();

  // --- Room speaker: all fanfare audio fires here, off diffState events (§11) ---
  let announce = $state(''); // assertive live region (buzz + verdicts)
  room.onEvent((ev, next) => {
    switch (ev.type) {
      case 'clue:open':
        Sound.select();
        break;
      case 'buzz': {
        Sound.buzz();
        const c = next.contestants[ev.socketId];
        const team = c && c.teamId !== null ? next.teams[c.teamId] : null;
        announce = c ? `${c.name}${team ? `, ${team.name},` : ''} buzzed in!` : 'Buzz!';
        break;
      }
      case 'timeup':
        Sound.timeUp();
        announce = "Time's up — host's call.";
        break;
      case 'wrong':
        Sound.wrong();
        announce = 'Wrong!';
        break;
      case 'reveal':
        Sound.reveal();
        break;
      case 'correct':
        Sound.correct();
        announce = 'Correct!';
        break;
      case 'win':
        Sound.win();
        break;
      case 'join':
        if (next.state === 'lobby') Sound.join();
        break;
    }
  });

  // M2 board build-in: once, on the intro -> playing transition.
  let boardIntro = $state(false);
  room.onEvent((ev) => {
    if (ev.type === 'board:intro') {
      boardIntro = true;
      setTimeout(() => (boardIntro = false), 2200);
    }
  });

  const s = $derived(room.state);
  const screen = $derived(s ? s.state : 'connecting');
  // Top bar stays mounted during the clue overlay (the overlay covers it, so the
  // board never reflows mid-zoom); it truly leaves for the winner screen.
  const chromeHidden = $derived(screen === 'finished');
  const needsController = $derived(
    !!s && ['intro', 'playing', 'finished'].includes(s.state) && !s.controllerConnected
  );

  // Polite live region: one status line per state (§13).
  const statusLine = $derived.by(() => {
    if (!s) return 'Connecting…';
    switch (s.state) {
      case 'editing':
        return 'Board editor';
      case 'lobby':
        return 'Lobby open — waiting for contestants';
      case 'intro':
        return 'Your host is reading the rules';
      case 'playing':
        if (!s.active) return 'Pick a clue';
        if (s.active.revealed) return 'Answer revealed';
        if (s.active.phase === 'buzzing') return 'Buzzers are live';
        return 'Answering';
      case 'finished':
        return winnerText(s.teams);
      default:
        return '';
    }
  });

  // M1 screen swap: old fades out 120ms, new fades + rises 8px in 240ms.
  const inParams = reduced ? { duration: 150, y: 0 } : { duration: 240, y: 8 };
  const outParams = { duration: reduced ? 150 : 120 };
</script>

<div class="display">
  {#if !chromeHidden}
    <header class="topbar" transition:fade={{ duration: 120 }}>
      <Logo />
      <CodeSlab code={s ? s.code : '····'} />
    </header>
  {/if}

  <main class="stage">
    {#key screen}
      <div class="screen" in:fly={inParams} out:fade={outParams}>
        {#if !s}
          <div class="connecting">
            <Logo big />
            <p class="connecting-hint">Setting the stage…</p>
          </div>
        {:else if screen === 'editing'}
          <EditorScreen {room} />
        {:else if screen === 'lobby'}
          <LobbyScreen {room} />
        {:else if screen === 'intro'}
          <IntroScreen answerSeconds={s.answerSeconds} />
        {:else if screen === 'playing'}
          <GameScreen {room} intro={boardIntro} />
        {:else if screen === 'finished'}
          <FinishedScreen {room} />
        {/if}
      </div>
    {/key}
  </main>

  {#if needsController && s}
    <RescueBanner shareUrl={s.shareUrl} />
  {/if}

  <p class="sr-only" aria-live="polite">{statusLine}</p>
  <p class="sr-only" aria-live="assertive">{announce}</p>
</div>

<style>
  .display {
    height: 100vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .topbar {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 24px;
  }
  .stage {
    flex: 1;
    min-height: 0;
    display: grid;
  }
  .screen {
    grid-area: 1 / 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .connecting {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 24px;
  }
  .connecting-hint {
    color: var(--color-ink-300);
    font-size: 1.25rem;
    margin: 0;
  }
</style>
