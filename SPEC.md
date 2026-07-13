# Spec: JeopardyLocal — Locally Hosted Jeopardy Web App

## Context

Greenfield project at `~/Applications/JeopardyLocal` (empty dir). Goal: minimal locally hosted Jeopardy game for in-person play. One person hosts on their machine; contestants connect from devices on the same LAN via browser. No accounts, no persistence beyond a running game, no user customization other than entering a name.

Decisions locked in with user:
- **Content**: in-app board editor (host builds categories/clues in UI before game)
- **Answering**: real-time buzzer (first buzz locks in, host judges)
- **Stack**: Node + Express + Socket.IO, vanilla HTML/CSS/JS frontend
- **Teams**: host assigns contestants to teams in lobby

## Architecture

Single Node process. Express serves static frontend; Socket.IO handles all realtime game state. All game state lives in server memory (one `Game` object per room). No database, no auth, no build step.

```
JeopardyLocal/
├── package.json          # deps: express, socket.io
├── server/
│   ├── index.js          # Express + Socket.IO setup, static serving
│   ├── game.js           # Game state class + reducer-style mutations
│   └── rooms.js          # room registry: code → Game
└── public/
    ├── index.html        # landing: "Host a game" / "Join a game"
    ├── host.html         # host flow: editor → lobby → game control
    ├── play.html         # contestant flow: join → lobby → game view
    ├── css/style.css
    └── js/
        ├── host.js
        ├── play.js
        └── shared.js     # socket helpers, board render
```

## Roles

- **Host**: creates room, builds board, assigns teams, controls game (select clue, reveal, judge answers, adjust scores). Identified by socket only — first socket to create the room is host. No name entry needed.
- **Contestant**: joins room with 4-letter room code + display name. Assigned to a team by host. Can buzz when buzzing is open.

## Game Flow

1. **Create**: Host opens `/host.html`, server generates 4-char room code (A–Z, unambiguous chars), room enters `editing` state.
2. **Edit board**: Host builds board in-app: N categories (default 5, min 1, max 6) × 5 clues each. Each clue = point value (auto: 100–500, editable), clue text, correct answer text (shown only to host during play). "Start lobby" enabled once every cell has clue text.
3. **Lobby**: Room state → `lobby`. Contestants join at `/` with code + name (name required, 1–20 chars, trimmed; duplicate names get suffix "(2)"). Host sees joiner list, creates teams (name only, 2+ teams), drags/clicks contestants onto teams. "Start game" enabled when every contestant is on a team and ≥2 teams are non-empty.
4. **Play** (state `playing`), repeating loop:
   - Host clicks a board cell → clue shown to everyone, state `clue-reading`.
   - Host clicks "Open buzzers" → state `buzzing`. Contestant buzz buttons go live.
   - First buzz (server arrival order wins ties) locks buzzers → state `answering`. Everyone sees who buzzed + their team.
   - Host judges: **Correct** → team +value, clue marked done, back to board. **Wrong** → team −value, buzzers reopen for remaining teams (buzzed-wrong teams locked out for this clue). If all teams exhausted or host clicks "No one / dismiss" → clue marked done, no further score change, back to board.
   - Host can also dismiss a clue at any point without opening buzzers.
5. **End**: All clues done → state `finished`, final scores + winner banner on all screens. Host also has manual "End game" button.

## State Model (server memory)

```js
Game {
  code: string,
  state: 'editing' | 'lobby' | 'playing' | 'finished',
  hostSocketId: string,
  board: [{ name, clues: [{ value, clue, answer, done }] }],
  contestants: { [socketId]: { name, teamId | null, connected } },
  teams: { [teamId]: { name, score } },
  active: {                      // null when no clue open
    catIdx, clueIdx,
    phase: 'reading' | 'buzzing' | 'answering',
    buzzedSocketId | null,
    lockedOutTeamIds: []
  }
}
```

## Socket Events (min set)

Client → server:
- `host:create` → `{ code }`
- `host:board:set` (full board on start-lobby; no live sync during editing)
- `host:lobby:start`, `host:team:create { name }`, `host:assign { socketId, teamId }`
- `host:game:start`, `host:clue:select { catIdx, clueIdx }`, `host:buzzers:open`, `host:judge { correct: bool }`, `host:clue:dismiss`, `host:score:adjust { teamId, delta }`, `host:game:end`
- `player:join { code, name }` → ack success/error
- `player:buzz`

Server → clients:
- `room:update` — single event carrying the full sanitized game state (answers stripped for contestants; host gets full state). Fire on every mutation. Simplest sync model; state is tiny.
- `buzz:accepted { socketId }` — optional fast-path so buzz feedback beats full-state render.

## Reconnect / Disconnect (minimum viable)

- Contestant disconnect: mark `connected: false`, keep name/team/score contribution. Rejoin with same room code + same name → reclaims slot.
- Host disconnect: room persists 5 min; reopening host page with room code reclaims host (store code in host's `sessionStorage`). If not reclaimed, room deleted.
- Rooms garbage-collected after 2 h idle.

## UI Screens

> **Superseded:** the frontend is now a Svelte 5 + Vite app (`app/` → built to
> `dist/`, served by default; `JL_UI=public` falls back to the legacy pages).
> The authoritative screen/state/motion spec is `DESIGN.md`. The list below
> describes the original vanilla pages kept in `public/`.

1. **Landing** (`/`): two buttons — Host / Join. Join: code + name inputs.
2. **Host — editor**: grid of category name inputs + clue cells; click cell → modal with value/clue/answer fields.
3. **Host — lobby**: unassigned contestant list, team columns, add-team button, start button.
4. **Host — game**: board grid (done cells grayed), clue panel with answer visible, buzzer status, judge buttons, per-team score row with ± adjust.
5. **Contestant — lobby**: "Waiting for host…", team assignment shown when made.
6. **Contestant — game**: board view (read-only), full-screen clue when active, giant buzz button (disabled unless `buzzing` phase and team not locked out), team scores.
7. Classic Jeopardy look: dark blue board, gold values, white clue text. Keep CSS minimal.

## Non-Goals (explicit)

- No Daily Doubles, no Final Jeopardy, no wagers
- No board save/load or persistence across server restarts
- No accounts, no auth, no HTTPS (LAN only)
- No spectator role
- No mobile app — responsive browser pages only (buzz page must work on phones)

## Verification

1. `npm install && node server/index.js` → serves on `http://0.0.0.0:3000`; console prints LAN URL.
2. Manual E2E in 3 browser tabs (1 host, 2 contestants): create room → build 1-category board → both join → make 2 teams, assign → start → select clue → open buzzers → both buzz (only first registers) → judge wrong (−score, reopen, other team buzzes) → judge correct (+score) → board returns → finish game → winner shown.
3. Phone on same LAN joins via printed URL, buzz button works.
4. Kill/reload contestant tab mid-game → rejoin with same name reclaims team + no duplicate entry.
