# JeopardyLocal

A locally hosted Jeopardy-style party game for your LAN. One machine runs the server and shows the game board on a TV; everyone else joins from their phone browser and gets a giant buzzer. No accounts, no cloud, no internet required — once installed, everything runs offline.

Think Jackbox energy with a Jeopardy board: you write the categories and clues in-app, friends join with a 4-letter room code (or a QR code), and the host judges answers from a separate controller screen.

## Features

- **Real-time buzzers** — first buzz wins (server arrival order breaks ties), wrong answers lock that team out and reopen buzzers for the rest
- **In-app board editor** — build up to 6 categories × 5 clues before the game; no files to prepare
- **Three surfaces** — a big-screen Display for the TV, a backstage Controller for the host's phone/laptop, and a one-button Player view for contestants
- **Teams** — host assigns joiners to teams in the lobby; scores, judging (correct / wrong / format pass), and manual score adjustments all live on the controller
- **QR code + friendly URL joining** — guests scan or type a short URL instead of an IP address
- **Reconnect-safe** — a player who drops can rejoin with the same name and reclaim their team and score
- **Fully offline** — fonts, confetti, everything is bundled; the test suite asserts no request ever leaves localhost

## Quick start

Requires Node.js 20+.

```bash
npm install
npm run build     # builds the Svelte frontend into dist/
npm start         # serves on http://0.0.0.0:3210
```

The console prints a LAN URL. Then:

1. Open `/host` on the machine plugged into the TV — this is the **Display**.
2. Open `/control` on your phone or laptop — this is the **host Controller**, where you build the board, manage teams, and judge answers.
3. Guests open the printed LAN URL (or scan the QR code on the Display) and join with the room code and a name.

## Party mode: a nicer URL

Typing `http://192.168.1.23:3210` at a party is no fun. Two extra scripts publish an mDNS alias so guests can use `jeopardy.local` instead:

```bash
npm run start:named   # http://jeopardy.local:3210
npm run start:party   # http://jeopardy.local  (port 80; needs permission to bind it)
```

Both wrap `scripts/lan-name.sh`, which uses `avahi-publish` — so this needs Linux with Avahi installed (default on most desktop distros). Guests' devices must support mDNS (iOS, macOS, and most Androids do). For `start:party`, grant Node the low-port capability or run behind something that can bind port 80.

## Configuration

Set via environment variables:

| Variable  | Default | Effect                                                        |
| --------- | ------- | ------------------------------------------------------------- |
| `PORT`    | `3210`  | HTTP port. `80` is omitted from printed/QR join URLs.         |
| `JL_HOST` | —       | Hostname to use in join URLs (e.g. `jeopardy.local`).         |
| `JL_UI`   | `dist`  | `public` serves the legacy vanilla-JS frontend instead.       |

## How it works

Single Node process: Express serves the static frontend, Socket.IO carries all game state. There is no database — each room is one in-memory `Game` object, and every mutation broadcasts a full sanitized snapshot (`room:update`) to all clients, with answers stripped for contestants. The frontend is a Svelte 5 + Vite multi-page app (one small bundle per surface) styled with Tailwind CSS v4.

```
server/          Express + Socket.IO, game state machine, room registry
app/             Svelte 5 frontend source (index, host, play, control)
dist/            Built frontend (npm run build) — what the server serves
public/          Legacy vanilla-JS frontend (JL_UI=public)
scripts/         lan-name.sh — mDNS alias publisher
test/            Node-based integration tests + Puppeteer UI test
```

`SPEC.md` documents the game rules and socket protocol; `DESIGN.md` is the full visual/UX specification.

## Development

```bash
npm run dev        # Vite dev server for the frontend
npm test           # integration tests (spin up a real server + socket clients)
npm run test:unit  # vitest unit tests
node test/e2e-ui.js  # full browser E2E (needs Chrome at /usr/bin/google-chrome)
```

## Deliberate non-goals

No Daily Doubles, Final Jeopardy, or wagers. No persistence across restarts, no accounts, no HTTPS — this is a LAN party game, not a service.
