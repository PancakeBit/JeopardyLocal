<script>
  // Contestant phone surface (DESIGN.md §7). Ports public/js/play.js behavior:
  // sessionStorage join flow, rejoin on every connect (reclaims the slot),
  // buzz:accepted fast path, room:closed bounce back to the landing page.
  import { untrack } from 'svelte';
  import { createRoom } from '../../lib/room.svelte.js';
  import { Sound } from '../../lib/sound.js';
  import { microBurst, winnerBurst } from '../../lib/confetti.js';
  import { winningTeamIds } from '../../lib/winner.js';
  import CodeSlab from '../../lib/components/CodeSlab.svelte';
  import ScoreStrip from '../../lib/components/ScoreStrip.svelte';
  import Board from '../../lib/components/Board.svelte';
  import WaitingView from './WaitingView.svelte';
  import BuzzOverlay from './BuzzOverlay.svelte';
  import FinishedView from './FinishedView.svelte';
  import VerdictFlash from './VerdictFlash.svelte';

  const code = sessionStorage.getItem('joinCode');
  const name = sessionStorage.getItem('joinName');
  const bounced = !code || !name;
  if (bounced) location.href = 'index.html';

  function backToLanding(message) {
    sessionStorage.setItem('joinError', message);
    location.href = 'index.html';
  }

  const room = bounced ? null : createRoom();

  const s = $derived(room ? room.state : null);
  const connected = $derived(room ? room.connected : false);
  // socket.id changes on reconnect; deriving via `s` keeps it fresh (a rejoin
  // always triggers a room:update, which recomputes this).
  const myId = $derived.by(() => (s ? room.socket.id : null));
  const me = $derived(s && myId ? s.contestants[myId] : null);
  const myTeamId = $derived(me && me.teamId !== null ? String(me.teamId) : null);
  const myTeam = $derived(myTeamId !== null ? s.teams[myTeamId] : null);

  // --- Ephemeral fast-path + feedback state ---
  let buzzResult = $state(null); // { type: 'you' } | { type: 'beaten', name }
  let slamDone = $state(false); // gold slam played out -> answering view
  let tooSlowFaded = $state(false); // TOO SLOW settled -> spectate view
  let verdictFlash = $state(null); // { kind: 'correct'|'wrong'|'format', amount }
  let announce = $state(''); // aria-live assertive channel (buzz results, verdicts)
  let everConnected = $state(false);

  const vibrate = (pattern) => {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch {
      /* no haptics */
    }
  };

  if (room) {
    // Fires on first connect and every auto-reconnect; rejoining with the same
    // name reclaims our slot (team + score history kept).
    room.socket.on('connect', () => {
      room.socket.emit('player:join', { code, name }, (res) => {
        if (!res || !res.ok) backToLanding(res ? res.error : 'Could not join');
      });
    });

    room.socket.on('room:closed', (p) => backToLanding(p && p.reason ? p.reason : 'Room closed'));

    // Fast path: beat the room:update — the button reacts within a frame.
    room.socket.on('buzz:accepted', ({ socketId }) => {
      if (socketId === room.socket.id) {
        buzzResult = { type: 'you' };
        slamDone = false;
        Sound.buzz(); // your own buzz clicks back at you
        vibrate([40, 40, 80]);
        announce = 'You buzzed in! Answer out loud, as a question.';
        setTimeout(() => (slamDone = true), 650);
      } else {
        const c = room.state && room.state.contestants[socketId];
        const beaten = c ? c.name : 'Someone';
        buzzResult = { type: 'beaten', name: beaten };
        tooSlowFaded = false;
        vibrate(60);
        announce = `Too slow — beaten by ${beaten}.`;
        setTimeout(() => (tooSlowFaded = true), 1600);
      }
    });

    // Judge feedback filtered to my team. correct/wrong ride with a score
    // event in the same diff batch; a lone score event is a host adjustment
    // (no verdict flash for those).
    let batchVerdict = null;
    room.onEvent((ev, next) => {
      const mid = room.socket.id;
      const mine = next.contestants[mid];
      const tid = mine && mine.teamId !== null ? String(mine.teamId) : null;

      if (ev.type === 'correct') batchVerdict = 'correct';
      if (ev.type === 'wrong' && String(ev.teamId) === tid) batchVerdict = 'wrong';
      if (ev.type === 'score' && String(ev.teamId) === tid && batchVerdict) {
        const kind = batchVerdict;
        const amount = Math.abs(ev.delta);
        verdictFlash = { kind, amount };
        announce = kind === 'correct' ? `Correct! Plus $${amount}.` : `Wrong — minus $${amount}.`;
        setTimeout(() => (verdictFlash = null), 900);
      }
      if (ev.type === 'timeup' && next.active && next.active.buzzedSocketId === mid) {
        vibrate(200);
        announce = "Time's up!";
      }
      if (ev.type === 'win' && tid && winningTeamIds(next.teams).includes(tid)) {
        winnerBurst();
      }
      queueMicrotask(() => (batchVerdict = null));
    });
  }

  // Snapshot-to-snapshot transitions diffState doesn't cover: team drafted,
  // format free pass (no score/lockout change), and fast-path result expiry.
  let prevSnap = null;
  $effect(() => {
    const cur = s;
    if (!cur) return;
    const prev = prevSnap;
    prevSnap = cur;
    if (!prev) return;
    untrack(() => {
      const mid = room.socket.id;
      const meNow = cur.contestants[mid];
      const meBefore = prev.contestants[mid];

      // Drafted onto a team while waiting: chip pops in + micro-burst (§7.1).
      if (
        meBefore &&
        meNow &&
        meBefore.teamId === null &&
        meNow.teamId !== null &&
        cur.state !== 'playing' &&
        cur.state !== 'finished'
      ) {
        microBurst();
      }

      const pa = prev.active;
      const ca = cur.active;
      const sameClue = !!(pa && ca && pa.catIdx === ca.catIdx && pa.clueIdx === ca.clueIdx);

      // Format free pass: answering -> buzzing on the same clue with no new
      // lockout and no reveal. Gold "AS A QUESTION!" stamp, no money (§7.3).
      if (
        sameClue &&
        pa.phase === 'answering' &&
        ca.phase === 'buzzing' &&
        !ca.revealed &&
        ca.lockedOutTeamIds.length === pa.lockedOutTeamIds.length
      ) {
        const buzzer = prev.contestants[pa.buzzedSocketId];
        if (buzzer && meNow && meNow.teamId !== null && buzzer.teamId === meNow.teamId) {
          verdictFlash = { kind: 'format' };
          announce = 'As a question! Free pass — buzz in again and rephrase.';
          setTimeout(() => (verdictFlash = null), 1200);
        }
      }

      // Fast-path buzz results expire when the clue moves on.
      if (
        buzzResult &&
        (!sameClue || (pa.phase === 'answering' && ca.phase === 'buzzing') || ca.revealed)
      ) {
        buzzResult = null;
        slamDone = false;
        tooSlowFaded = false;
      }
    });
  });

  $effect(() => {
    if (connected) everConnected = true;
  });
</script>

{#if !bounced}
  {#if everConnected && !connected}
    <div class="reconnect" role="alert">RECONNECTING…</div>
  {/if}

  <div class="page">
    <header class="chrome">
      <span class="identity">
        {(me ? me.name : name).toUpperCase()}{myTeam ? ` — ${myTeam.name.toUpperCase()}` : ''}
      </span>
      <CodeSlab code={s ? s.code : code} />
    </header>

    {#if !s}
      <main class="connecting"><p>Joining room {code}…</p></main>
    {:else if s.state === 'finished'}
      <FinishedView {s} {myTeamId} />
    {:else if s.state === 'playing'}
      <main class="playing">
        <div class="scorewrap">
          <ScoreStrip teams={s.teams} {myTeamId} />
        </div>
        <div class="map">
          <Board board={s.board} compact={true} />
        </div>
        <p class="caption" aria-live="polite">
          Watch the big screen — the host is picking a clue.
        </p>
      </main>
    {:else}
      <WaitingView {s} team={myTeam} />
    {/if}
  </div>

  {#if s && s.state === 'playing' && s.active}
    <BuzzOverlay
      {s}
      {me}
      {myId}
      {connected}
      {buzzResult}
      {slamDone}
      {tooSlowFaded}
      onbuzz={() => {
        vibrate(30);
        room.socket.emit('player:buzz');
      }}
    />
  {/if}

  {#if verdictFlash}
    <VerdictFlash kind={verdictFlash.kind} amount={verdictFlash.amount} />
  {/if}

  <div class="sr-only" aria-live="assertive" role="status">{announce}</div>
{/if}

<style>
  .page {
    min-height: 100vh;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px 16px calc(16px + env(safe-area-inset-bottom));
    box-sizing: border-box;
  }

  .chrome {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .identity {
    font-weight: 700;
    letter-spacing: 0.04em;
    font-size: 0.95rem;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .reconnect {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    z-index: var(--z-banner);
    background: var(--color-urgent);
    color: var(--color-ink-900);
    font-weight: 800;
    font-size: 0.875rem;
    letter-spacing: 0.06em;
    text-align: center;
    padding: 6px 12px;
  }

  .connecting {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--color-ink-300);
  }

  .playing {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
  }

  /* Score strip: horizontal scroll when >3 teams; padding keeps the tilted
     chips + YOU badges from clipping at the scroll edges. */
  .scorewrap {
    overflow-x: auto;
    padding: 16px 6px 12px;
    margin: -8px -6px -4px;
  }
  .scorewrap :global(.strip) {
    flex-wrap: nowrap;
    width: max-content;
  }

  .caption {
    color: var(--color-ink-300);
    text-align: center;
    margin: 4px 0 0;
  }

  /* §12: below 360px height the board map goes — keep clue + buzzer. */
  @media (max-height: 360px) {
    .map {
      display: none;
    }
  }
</style>
