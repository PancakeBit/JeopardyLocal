# DESIGN.md — JeopardyLocal Visual & UX Specification

A complete design spec for rebuilding the four surfaces of JeopardyLocal — Display (`host.html`), Contestant phone (`play.html`), Host controller (`control.html`), and Landing (`index.html`) — as a loud, confident, Jackbox-inspired game show. This document maps to the **actual shipped code**, not the original SPEC.md: it assumes the real state machine (`editing → lobby → intro → playing → finished`, with `active.phase: buzzing | answering` plus `revealed` / `timeExpired` flags), the real judge verdicts (`correct | wrong | format` with one free format pass per team), and the real socket contract (`room:update` full-state sync, `buzz:accepted` fast path, `room:closed`).

**Scope:** design + implementation blueprint only. No code in this document is final implementation; all snippets are normative examples.

---

## 1. Design Direction

### The one-line brief

**A game show set that fits in a browser tab.** The Display is scenery — a stage with lights, depth, and fanfare. The phone is a prop — one giant irresistible button. The controller is backstage — calm, fast, unglamorous. The landing page is the theater door.

### Brand personality (3 words)

**Brassy. Chunky. Theatrical.**

Everything on screen should feel like it was cut from painted plywood by an over-caffeinated set designer: thick outlines, hard offset shadows (no soft blurs), tilted frames, letters with weight. Jackbox Party Pack is the reference energy — *You Don't Know Jack*'s confidence, *Quiplash*'s chunk — without copying any of their assets.

### The governing rule: whimsy in the frame, clarity in the content

Decoration lives in the *chrome*: tilted panels, rotated badges, starburst accents, marquee borders. The *content* — clue text, dollar values, scores, judge buttons — is always axis-aligned, high-contrast, and generously sized. During judging moments (someone buzzed, timer running), the frame goes still and the content owns the screen. Celebration moments (correct answer, winner) are the only times the whole screen is allowed to move.

### Anti-goals

- **Not** a corporate quiz tool. No cards-in-cards, no gray dashboard chrome, no subtle anything.
- **Not** chaotic. Nothing decorative animates during `answering` phase. The timer is the only moving thing when money is on the line.
- **Not** a Jeopardy clone with a fresh coat. We keep the blue-board/gold-money *memory* and modernize everything else.
- **Not** glassmorphism, gradient text, neon-on-black "AI slop." Hard shapes, solid fills, honest shadows.

---

## 2. Recommended Stack

**Svelte 5 + Vite (MPA mode) + Tailwind CSS v4 + `svelte/motion` + `canvas-confetti`.**

Justification: the entire app is a state machine broadcast as full snapshots — `room:update` maps one-to-one onto a single Svelte `$state` store per surface, and every screen becomes a pure function of that store, which is exactly Svelte's compilation model; the compiled output is a few KB of vanilla JS with no framework runtime to download over party-Wi-Fi phones. Svelte's built-in `transition:`/`animate:` directives and spring stores cover the board flips, clue zooms, and score ticks natively, eliminating a framer-motion-sized dependency; `canvas-confetti` (~7 KB, zero network calls) covers particle celebrations. Vite's multi-page build emits one small static bundle per surface (`index`, `host`, `play`, `control`) into `dist/`, which the existing Express server serves unchanged — same routes, same Socket.IO endpoint, fully offline after `npm run build`. Tailwind v4's CSS-first `@theme` block *is* the design-token sheet in section 3, so tokens live in one file and utilities stay consistent across all four surfaces.

Constraints honored: no runtime CDN calls (fonts and confetti bundled), existing Socket.IO event contract untouched, Express static serving untouched (point it at `dist/` instead of `public/`).

---

## 3. Design Tokens

Single source of truth. Written here as CSS custom properties; in the build they live in the Tailwind v4 `@theme` block. All colors OKLCH (perceptually uniform; hex fallbacks listed are approximations for reference only).

### 3.1 Color — core palette

The palette is Jeopardy's deep-blue-and-gold heritage pushed toward saturated stage lighting. Neutrals are tinted toward the brand hue (≈275°) so the whole UI feels lit by the same lamps.

```css
/* Stage (backgrounds, deepest to lightest) */
--stage-950: oklch(0.16 0.05 278);  /* ≈ #0e0b2b — room darkness, page bg */
--stage-900: oklch(0.21 0.07 276);  /* ≈ #171240 — set backdrop, panels */
--stage-800: oklch(0.27 0.09 274);  /* ≈ #221b5a — raised panels, modals */
--stage-700: oklch(0.33 0.11 272);  /* ≈ #2e2673 — hover surfaces */

/* Board blue (the money grid) */
--board-500: oklch(0.44 0.27 267);  /* ≈ #1c1ce0 — live clue cells */
--board-600: oklch(0.38 0.24 268);  /* ≈ #1414bd — cell pressed */
--board-700: oklch(0.30 0.15 270);  /* ≈ #191178 — done/dead cells */

/* Gold (money, wins, brand) */
--gold-300: oklch(0.90 0.14 95);    /* ≈ #ffd970 — highlights, glints */
--gold-400: oklch(0.85 0.17 92);    /* ≈ #ffc933 — dollar values, logo */
--gold-600: oklch(0.68 0.14 85);    /* ≈ #c29222 — gold's own shadow */

/* Pop (the buzzer — hot coral-red, deliberately NOT the wrong-answer red) */
--pop-400: oklch(0.68 0.24 29);     /* ≈ #ff6a4d — buzz button top light */
--pop-500: oklch(0.62 0.25 27);     /* ≈ #f74a34 — buzz button base */
--pop-600: oklch(0.53 0.23 27);     /* ≈ #cc3322 — buzz pressed / rim */

/* Ink (text; tinted toward hue 275, never pure white/black) */
--ink-100: oklch(0.97 0.012 275);   /* ≈ #f7f5ff — primary text on dark */
--ink-300: oklch(0.76 0.045 275);   /* ≈ #b3aed6 — secondary/muted text */
--ink-900: oklch(0.20 0.05 275);    /* ≈ #16113a — text on gold/light */
```

### 3.2 Color — semantic roles

```css
--correct:      oklch(0.72 0.20 150); /* ≈ #2ecc71 — right answer */
--correct-deep: oklch(0.45 0.13 152); /* flash backgrounds, shadows */
--wrong:        oklch(0.55 0.22 25);  /* ≈ #d5382c — wrong answer, −money */
--wrong-deep:   oklch(0.38 0.15 25);
--urgent:       oklch(0.75 0.19 55);  /* ≈ #ff9d2e — timer at ≤2s */
--locked:       oklch(0.45 0.035 275);/* ≈ #59547a — locked-out, disabled, done */
--focus-ring:   var(--gold-300);      /* all focus states are gold */
```

Rules of use:
- `--wrong` and `--pop-*` are different reds on purpose: the buzzer must never read as "error."
- Timer color path: `--gold-400` (5–3s) → `--urgent` (2s) → `--wrong` (1–0s).
- `--locked` is the only desaturated color in the system. Anything locked-out/disabled/done drops to it — chroma removal *is* the disabled language.
- 60/30/10 weighting: stage colors ~60%, board blue + ink ~30%, gold/pop/semantic ~10%. Gold stays rare so money moments land.

### 3.3 Elevation & borders — the "plywood" shadow language

No soft blurs. Depth = hard offset shadows, as if set pieces sit in front of each other under a single key light.

```css
--shadow-flat:  0.25rem 0.25rem 0 var(--stage-950);       /* chips, small btns */
--shadow-set:   0.5rem 0.5rem 0 var(--stage-950);          /* panels, cells */
--shadow-hero:  0.75rem 0.75rem 0 oklch(0.10 0.04 278);    /* clue card, buzzer */
--border-chunk: 3px solid var(--stage-950);                /* outlines everything raised */
--radius-sm: 10px;  --radius-md: 16px;  --radius-lg: 24px; --radius-round: 999px;
```

Pressed state = element translates by its own shadow offset and the shadow collapses to 0 (it physically pushes into the set). This is the universal press affordance across all four surfaces.

### 3.4 Tilt system

The whimsy dial. Content never tilts; frames and badges do.

```css
--tilt-1: -1.2deg;  --tilt-2: 1.8deg;  --tilt-3: -2.5deg;  /* rotate frames, alternate signs */
```

Usage: panel containers, headings' background slabs, badges, team chips get one of the tilts (alternate direction sibling-to-sibling). Text inside gets counter-rotated back to 0 when legibility matters (clue text, scores) or stays tilted when it's pure branding (logo, "SOLD!"-style stamps). During `answering` phase, active-area tilts animate to 0 (see §10 motion).

### 3.5 Spacing, radius, z-index

4pt scale, semantic names:

```css
--space-2xs: 4px; --space-xs: 8px; --space-sm: 12px; --space-md: 16px;
--space-lg: 24px; --space-xl: 32px; --space-2xl: 48px; --space-3xl: 64px; --space-4xl: 96px;

--z-board: 1; --z-overlay: 5; --z-banner: 6; --z-modal: 10; --z-confetti: 20;
```

### 3.6 Motion tokens

```css
--t-micro: 140ms;      /* press feedback, toggles */
--t-quick: 240ms;      /* state swaps, chip moves */
--t-scene: 420ms;      /* screen transitions, clue zoom */
--t-fanfare: 800ms;    /* celebrations */
--ease-out:  cubic-bezier(0.22, 1, 0.36, 1);      /* ease-out-quint: all functional motion */
--ease-pop:  cubic-bezier(0.34, 1.28, 0.64, 1);   /* single ~6% overshoot: celebration entrances ONLY */
```

No bounce, no elastic. `--ease-pop` is the entire whimsy budget for easing and is reserved for: buzz slam, correct stamp, winner banner, board cell "value pop" on reveal.

---

## 4. Typography

Both faces bundled as self-hosted WOFF2 (`src/assets/fonts/`), `@font-face` with `font-display: swap`, subset latin. Zero CDN.

### 4.1 Faces

- **Display — "Alfa Slab One"** (Google Fonts, OFL, single weight 400). A carnival slab with enormous presence: circus poster meets marquee sign. Used for: logo, dollar values, category headers, clue values, scores, the buzz button label, winner banner, big stamps (CORRECT! / TOO SLOW). It is loud at 400 weight so it never needs faux-bold.
- **Workhorse — "Rubik"** (Google Fonts, OFL, variable 300–900 + italic). Slightly rounded geometric sans; friendly without being childish, excellent at UI sizes, holds up bold at distance. Used for: clue text, body copy, buttons, form fields, hints, lists, the spiel.

Why not the obvious picks: the reflex chunky-fun faces (Bungee, Luckiest Guy, Fredoka) read as either signage or children's TV; Alfa Slab's slab serifs echo vintage game-show plywood lettering, which is exactly the set-design metaphor, and Rubik keeps judging moments professional.

### 4.2 Scale

Two scales. The Display surface is a stage viewed from meters away — it scales with the viewport. Phone/controller/landing are apps — fixed rem.

**Display (host.html) — fluid, clamp-based:**

| Token | Size | Use |
|---|---|---|
| `disp-clue` | `clamp(2.4rem, 7vw, 6rem)` | fullscreen clue text (Rubik 700) |
| `disp-answer` | `clamp(2rem, 5.5vw, 4.5rem)` | revealed answer (Alfa Slab) |
| `disp-value` | `clamp(1.4rem, 3.2vw, 2.6rem)` | board cell $ values (Alfa Slab) |
| `disp-cat` | `clamp(0.9rem, 1.7vw, 1.4rem)` | category headers (Rubik 800, caps) |
| `disp-timer` | `clamp(4rem, 12vw, 10rem)` | countdown digit (Alfa Slab) |
| `disp-winner` | `clamp(3rem, 9vw, 8rem)` | winner name (Alfa Slab) |
| `disp-status` | `clamp(1.2rem, 2.4vw, 2rem)` | buzz status line (Rubik 700) |

**App surfaces (play / control / index) — fixed rem, ratio ≥1.25:**

| Token | Size | Use |
|---|---|---|
| `app-hero` | 3rem | buzz label, phone timer |
| `app-h1` | 2rem | screen titles, winner |
| `app-h2` | 1.5rem | panel headings, scores |
| `app-body` | 1.125rem | body, buttons (phone buttons never below this) |
| `app-small` | 0.875rem | hints, meta — never for actions |

Rules: clue text max-width `28ch` on display (big type wants short lines), line-height 1.15 for Alfa Slab at hero sizes, 1.5 for Rubik body, +0.05 on dark backgrounds. ALL-CAPS only for Alfa Slab display strings and short Rubik labels (`letter-spacing: 0.04em`). Tabular numerals (`font-variant-numeric: tabular-nums`) on scores and timer so digits don't jitter.

---

## 5. Core Components (shared visual language)

### 5.1 The board grid

The centerpiece of Display and the map on controller/phone.

- Grid: `grid-template-columns: repeat(var(--cats), 1fr)`, gap `--space-xs` on display, `--space-2xs` compact. The gap color is the page's `--stage-950` showing through — the grid reads as one plywood board with routed grooves.
- **Category header cell:** `--stage-800` fill, `--border-chunk`, Rubik 800 caps, `--ink-100`. Each header slab gets alternating `--tilt-1`/`--tilt-2` rotation (text counter-rotated to 0). Long names auto-shrink (container query or JS fit) down to 2 lines max, then ellipsis.
- **Live clue cell:** `--board-500` fill, `--border-chunk`, `--shadow-set`, radius `--radius-sm`, dollar value in Alfa Slab `--gold-400` with a 2px `--gold-600` offset text-shadow (embossed money). Hover/focus (controller only): lifts — translate −2px, shadow grows, fill `--stage-700`→`--board-500` brightened. Press: pushes in (§3.3).
- **Done cell:** fill drops to `--board-700`, value removed, shadow removed (it sits flush — spent set piece). A faint 12%-opacity Alfa Slab "✓"-free — no icon, just emptiness. Never fully invisible: the board keeps its silhouette.
- **Hole cell** (editor left it empty — `clue === null`): `--stage-900` fill, no border, no shadow. Reads as a gap in the set, present from game start so done ≠ hole.
- **Active cell** (its clue is open): keeps gold value but pulses once then the fullscreen overlay covers it.

### 5.2 Buttons

- **Primary** (`Start lobby`, `Join`, `To the board!`): gold — `--gold-400` fill, `--ink-900` Rubik 800 text, `--border-chunk`, `--shadow-flat`, radius `--radius-md`, padding `--space-sm` `--space-lg`. Hover: fill `--gold-300`. Press: push-in. Disabled: `--locked` fill, `--ink-300` text, no shadow.
- **Judge verdicts** (controller only): oversized, full-width row. `Correct` = `--correct` fill / white text; `Wrong` = `--wrong`; `Bad format` = `--stage-800` with `--gold-400` border (it's a rules call, not a verdict color). Min height 56px — these are pressed under pressure.
- **Secondary/ghost:** transparent fill, `--border-chunk` in `--stage-700`, `--ink-100` text.
- All buttons: `:focus-visible` = 3px `--focus-ring` outline, offset 2px. Never remove outlines.

### 5.3 Team chips & score chips

- Team chip: `--stage-800` slab, chunk border, radius `--radius-md`, small alternating tilt. Team name Rubik 700; score Alfa Slab `--gold-400`, tabular. Negative score: `--wrong` colored digits with a "−" that doesn't get lost (explicit minus, not styling alone).
- "Mine" (contestant's own team): gold chunk border + tiny rotated `YOU` badge (Alfa Slab, `--gold-400` slab, `--tilt-3`) pinned to the top-right corner.
- Leader chip (highest score, playing + finished states): gold border. On ties, all leaders get it.
- Offline contestant chip: `--locked` fill, italic name, small "offline" Rubik label — no opacity tricks (opacity stacks badly on dark).

### 5.4 Room code & join link lockup

Room code is a physical prop: Alfa Slab, `--gold-400`, letter-spacing `0.25em`, on a `--stage-800` tilted slab with chunk border. Rendered identically on all surfaces so people recognize it across screens. On Display lobby it's huge (see §6.3) with a bundled-lib QR code (e.g. `qrcode` npm package, generated client-side — offline-safe) of `shareUrl`.

---

## 6. Surface 1 — Display (`host.html`)

**Context:** projector/TV, ≥720p landscape, viewed 2–6 m away by the whole room. It is also the room's speaker (all `Sound.*` calls fire here). Nobody touches this screen after setup; it renders `room:update` and plays fanfare. It shows the **full state** (answers included) only during `editing`; from lobby onward it must be safe for contestant eyes — the current code already never prints answers outside the reveal.

**Persistent chrome:** slim top bar — logo lockup left (Alfa Slab "JEOPARDY" gold + Rubik "local"), room-code slab right. Top bar hides during fullscreen clue overlay and winner screen (the stage takes over).

### 6.1 State: `editing` (board editor)

The one utilitarian screen on this surface — the host is at the desk, not presenting. Keep the plywood language but dial tilt to 0 and density up.

- Layout: toolbar row (add/remove category, add/remove row, answer-timer seconds input, `Start lobby` primary button, hint text) above the editor grid.
- Editor grid = board grid (§5.1) with category headers as inline text inputs (dashed gold underline, Rubik 800 caps) and clue cells in two visual states: **empty** (`--stage-900` fill, dashed 2px `--stage-700` border, value in `--ink-300` — an unfilled socket) and **filled** (full live-cell treatment — the board literally lights up cell by cell as the host writes, which is the progress indicator; also keep the "N clues filled" hint line).
- Clue edit modal: `--stage-800` slab, chunk border, `--shadow-hero`, no tilt, fields for value/clue/answer. Modal is acceptable here (matches current code, editor-only context). Backdrop `--stage-950` at 80%.
- `Start lobby` disabled until ≥1 clue filled (existing rule).
- Empty state (fresh board): hint line reads "Click any cell to write your first clue. Empty cells stay off the board."

### 6.2 State: `lobby`

The pre-show. Energy up, stakes zero.

- Hero: room code slab, very large (code ≈ `disp-winner` size), with QR + join URL beneath (Rubik, `--ink-100`, ≥1.5rem — must be typeable from across the room). Controller link + copy in smaller secondary row (host-only info, visually quieter).
- Below: two-zone team builder — "Unassigned" pool panel left, team columns right (existing click-chip-then-assign flow). Chips fly between columns with FLIP animation (§10).
- Joins are events: new contestant chip drops in with `--ease-pop` scale-in + `Sound.select`-style blip (add a dedicated join blip to the Sound object — see §11 table).
- `+ Team` replaces `prompt()` with an inline name field revealed in place.
- `Start game` primary button; disabled with reason hint (existing rules).
- Empty state: "No one has joined yet" + arrow-doodle pointing at the QR.

### 6.3 State: `intro` (opening spiel)

A title card, not a bulleted memo. The host reads it aloud like a monologue.

- Fullscreen `--stage-950`, centered `--board-500` slab (tilt `--tilt-1`, chunk border, `--shadow-hero`) titled "WELCOME TO JEOPARDY!" in Alfa Slab gold.
- The six existing rule lines render as large Rubik 600 lines (≥ `disp-status` size), revealed one at a time with a staggered slide-up (600ms apart) so the crowd reads along with the host; `--gold-400` bold on key phrases ("form of a QUESTION", the `answerSeconds` digit, "ONE free pass").
- Footer hint: "Your host starts the game from the controller." (The `host:intro:done` button lives on control.html.)
- Rescue banner (§6.9) if no controller attached.

### 6.4 State: `playing` — board idle (no active clue)

The default set. Score strip across the top (team chips §5.3, ordered by score descending, FLIP-reordering on change), board grid filling the rest. Board cells are non-interactive here (selection happens on controller). Subtle idle life: every ~20s one random live cell's gold value glints (2° skew shimmer, 400ms) — reduced-motion kills this.

First entry into `playing` (from intro): board builds itself — cells cascade in column-by-column with 40ms stagger, `--ease-pop` scale from 0.8 (one-time, ~1.2s total; the classic "reveal the board" moment). Category headers land first, then values.

### 6.5 State: clue open, `phase: 'buzzing'` (buzzers live)

Selecting a clue zooms it out of its cell: the fullscreen overlay's clue card scales up from the cell's position (§10). Overlay = `--board-500` full-bleed, clue card centered: `--stage-900` is *not* used — text sits directly on board blue, Rubik 700, `--ink-100`, `disp-clue` size, max 28ch, centered.

- Category + value badge pinned top-center: tilted gold slab, Alfa Slab (`GEOGRAPHY — $400`).
- Status line bottom: "BUZZERS ARE LIVE" in `--gold-400` `disp-status`, with a slow 1.2s opacity pulse (100%↔70%) — the room's "come on, buzz" heartbeat.
- Locked-out teams (after wrong answers): row of team chips bottom-left in `--locked` with a small padlock glyph. Everyone can see who's out.
- If `revealed` was triggered from here (host gave up on buzzes): jump to §6.7.

### 6.6 State: `phase: 'answering'` — buzzed in + timer drama

The room's tensest moment. **All decorative motion stops.** Frame tilts animate to 0 over `--t-quick`.

- **Buzz slam (entry, ~600ms):** screen flashes `--gold-400` for 80ms; the buzzer's name + team slams in from scale 1.6→1 with `--ease-pop` (Alfa Slab, `disp-answer` size, gold on a `--stage-950` slab); paired with `Sound.buzz`. Clue text shrinks to ~60% size and rises to the top third — still readable, but the buzzer owns the screen.
- **Timer:** giant countdown digit (`disp-timer`, Alfa Slab) center-bottom, driven off `active.answerDeadline`. Each second tick: digit swaps with a 120ms scale pop. Color path per §3.2 (gold→amber at 2, red at 1). Behind the digit, a thin ring sweeps down continuously (conic-gradient arc) for sub-second granularity. At ≤2s the digit gains a 4px shake per tick — the only allowed shake in the system.
- Status line: "{Name} — {Team} — ANSWER!"

### 6.7 State variants inside the overlay

- **Time up** (`timeExpired: true`, still `answering` — host must judge): timer digit replaced by "TIME!" stamp (Alfa Slab, `--urgent`, tilt `--tilt-3`, `--ease-pop` entry) + `Sound.timeUp`. Status: "Time's up for {Name} — host's call." Frame stays frozen; nothing celebratory.
- **Judged CORRECT:** full-screen `--correct-deep` flash (250ms), "CORRECT!" stamp slams in (`--correct` slab, white Alfa Slab text, tilt), the clue's dollar value flies toward the scoring team's chip as the overlay exits, and the score ticks up (§10). `Sound.correct`. Then overlay zooms back into the (now `done`) cell.
- **Judged WRONG:** short 200ms `--wrong-deep` edge vignette (not full flash — wrong is a thud, not a show), "WRONG" stamp in `--wrong`, buzzer's team chip drops to `--locked` in the lockout row, score ticks down, then **back to §6.5 buzzing** (server reopens buzzers). `Sound.wrong`.
- **Bad format (free pass):** "SAY IT AS A QUESTION!" stamp in gold on `--stage-800`, no money moves, back to buzzing. If the pass is spent, it's just WRONG. (Controller shows pass status; display treats spent-pass format calls identically to wrong.)
- **Answer reveal** (`revealed: true`): clue text slides up, the answer punches in below it — Alfa Slab gold `disp-answer` with `--ease-pop` — over a darkened `--stage-950` band. `Sound.reveal`. New buzzes are blocked, but a pending answer stays live: the host can still judge it Correct/Wrong after revealing (status: "{Name} — {Team} — host's call!"). With nobody answering, status reads "Host will close the clue."
- **Dismiss / clue finished:** overlay zoom-back into the cell (§10), cell lands as done with a 150ms `--board-700` settle.

### 6.8 State: `finished` — winner screen

Full fanfare, the only screen allowed to be chaotic.

- `--stage-950` full-bleed. "🏆-free" — no emoji; a gold Alfa Slab "WINNER" eyebrow, then the team name at `disp-winner`, tilt `--tilt-1`, `--ease-pop` slam. Ties: "IT'S A TIE!" eyebrow, all tied team names stacked.
- `canvas-confetti` (z `--z-confetti`): two bursts from bottom corners at entry + a lazy 8s drizzle. Palette: gold-400/gold-300/board-500/pop-400 only (confetti wears the brand). Paired with `Sound.win`.
- Final scoreboard beneath: team chips large, ranked, scores tick up from 0 to final over 900ms staggered (podium roll call).
- `New game` primary button bottom (host clicks on this machine).
- Reduced-motion: no confetti, no ticks — winner name fades in, done.

### 6.9 Rescue banner (no controller attached)

Existing `ctl-hint` behavior: whenever state ∈ {intro, playing, finished} and `controllerConnected` is false, a fixed bottom-center slab (`--stage-800`, gold chunk border, `--z-banner`): "No controller connected — open {link} [Copy]". Rubik, compact, non-tilted — it's a service message, not part of the show. Slides up `--t-quick`; never covered by the clue overlay (z-order above).

---

## 7. Surface 2 — Contestant phone (`play.html`)

**Context:** portrait phone in one hand, drink in the other, glancing between phone and TV. Everything one-thumb reachable, nothing precious. The TV carries the show; the phone carries **your** state: your buzzer, your team, your lockout.

**Persistent chrome:** top strip — player name + team badge left ("ROSA — TEAM BEES" with the `YOU` treatment implicit), room code right. Score strip (§5.3, horizontally scrollable if >3 teams, own team pinned first) directly beneath during play.

### 7.1 State: joined, `lobby` / `intro` (waiting)

- Big friendly headline: "YOU'RE IN!" (Alfa Slab gold, tilt). Below, status line drives off state:
  - Unassigned: "Waiting for the host to put you on a team…" + a gently bobbing (reduced-motion: static) `--stage-800` placeholder chip labeled "?".
  - Assigned: your team chip appears with `--ease-pop` + a one-shot confetti micro-burst (20 particles) — being drafted feels good. "You're on TEAM BEES."
  - `intro`: "Eyes up — your host is explaining the rules. You'll have {answerSeconds}s once you buzz. Answer as a QUESTION!" (gold emphasis).
- Phones never show the spiel text itself — heads should be up at the TV.

### 7.2 State: `playing`, board idle

Read-only mini board (silhouette of the TV board — same grid, no values legible needed; cells ~28px tall, done cells dark) as an orientation map, score strip above. Caption: "Watch the big screen — the host is picking a clue." This screen is deliberately calm; the phone's job here is only "you're still connected."

### 7.3 The buzz overlay — hero of the whole app

When `active` exists, the fullscreen overlay takes over: clue text top (Rubik 700, `1.375rem`, ≤8 lines, scroll if longer), status line middle, **BUZZ BUTTON** bottom half, centered, `min(78vw, 340px)` diameter — thumb-reachable, unmissable.

**Anatomy:** circle, `--pop-500` fill with a `--pop-400` top-edge highlight (painted rim light, not a gradient wash), 6px `--stage-950` outline, `--shadow-hero`, label "BUZZ" in Alfa Slab white `app-hero`. Sits on a `--stage-900` "housing" ring (the button is mounted on the set).

**Button states (exhaustive):**

| State | Trigger | Visual | Haptic/sound |
|---|---|---|---|
| **Live** | `phase:'buzzing'`, on a team, not locked out, not revealed | Full color; slow 1.2s scale pulse 1.00↔1.03 (synced conceptually with display's status pulse); status: "BUZZ IN!" | — |
| **Pressed** | `pointerdown` | Instant (no transition) push-in: translate down by shadow offset, shadow collapses, fill `--pop-600`. Emit `player:buzz` on pointerdown, not click — every ms counts | `navigator.vibrate(30)` |
| **You got it** | `buzz:accepted` with your socketId | Slams to gold: fill `--gold-400`, label "YOU!", ink-900 text, 3 expanding ring strokes; then §7.4 answering view | `vibrate([40,40,80])` + local `Sound.buzz` (existing) |
| **Too slow** | `buzz:accepted` with other socketId | Button deflates to `--locked` over 150ms, label "TOO SLOW", tilt `--tilt-3` stamp "beaten by {Name}" across it; status: "{Name} buzzed first!" | single `vibrate(60)` |
| **Locked out** | your `teamId ∈ lockedOutTeamIds` | `--locked` fill, padlock glyph replaces label, status: "Your team is locked out of this clue." No pulse, no cursor | — |
| **Waiting (spectating an answer)** | `phase:'answering'`, not you | `--locked` at 60% size (shrinks away — not your moment); status: "{Name} is answering…" + your view of the countdown (small, `app-h2`) | — |
| **Time up** | `timeExpired` | If you were answering: "TIME!" stamp over the button in `--urgent`; else status text updates | you: `vibrate(200)` |
| **Revealed** | `active.revealed` | Button hidden entirely; answer shown gold Alfa Slab; status: "Answer's up — next clue soon." | — |
| **Unassigned** | `teamId === null` mid-game | `--locked`, label "NO TEAM", status: "Ask the host to put you on a team." | — |

**Answering view (you buzzed, §7.4):** clue stays top; giant timer digit (`app-hero`×2, Alfa Slab, same color path as display) center; "ANSWER OUT LOUD — as a question!" beneath. The phone timer and TV timer tick from the same `answerDeadline`, so they agree.

**Judge feedback (you were judged):** full-screen 300ms flash — `--correct-deep` + "+$400" flying up into your team chip, or `--wrong-deep` + "−$400" sinking; format-pass shows the gold "AS A QUESTION!" stamp, no money. Then overlay follows game state (back to buzzing locked-out, or board).

### 7.4 State: `finished`

Personal verdict framing: if your team won — "YOU WON!" + confetti + winner treatment; if not — "TEAM BEES WINS" with your team's chip highlighted below in final ranking ("you came 2nd"). Full ranked scoreboard. No buttons (host restarts).

### 7.5 Disconnect / room closed

- Socket drop: thin `--urgent` banner top "Reconnecting…" (socket.io auto-retries; rejoin reclaims the slot). Buzz button forced to `--locked` while disconnected — never let someone hammer a dead buzzer.
- `room:closed`: bounce to landing with the reason in the join-error slot (existing flow).

---

## 8. Surface 3 — Host controller (`control.html`)

**Context:** host's phone or laptop, held while performing. Backstage tool: fast, boring-on-purpose, everything reachable without looking hard. Tilt system OFF entirely on this surface (frames straight); plywood shadows retained so it still feels like the same product. Density high, type `app-body`+.

**Persistent chrome:** top bar "CONTROLLER · {code}", connection dot (gold = attached).

### 8.1 States: `waiting` (editing/lobby) & `intro`

- Waiting: single status card — "Host is still building the board on the main screen…" / "Lobby's open — assign teams on the main screen." (Board building and team assignment stay on the Display machine per current code; controller is view-only until intro.)
- `intro`: spiel *cheat sheet* — the six rules as a compact checklist the host can glance at while performing, then the one big primary button: **"TO THE BOARD!"** (`host:intro:done`), full-width, 64px tall.

### 8.2 State: `playing` — board select

- Score strip with adjusters: each team chip gets −100/+100 ghost buttons (44px min target) → `host:score:adjust`. Long-press = ×5 step (optional enhancement, P3).
- Compact board grid: cells ≥48px tall, live cells tappable → `host:clue:select`. Done cells dark, holes gap. Board disabled (visually muted, `pointer-events:none`) while a clue is active — matches server rule "one clue at a time."
- `End game` in `--wrong` ghost style, bottom, behind a confirm ("End the game now?" inline two-button confirm, replacing `window.confirm`).

### 8.3 State: clue active — judging console

The critical 10 seconds. Layout locked so buttons never move between sub-states (muscle memory):

1. **Clue text** (Rubik, `app-body`, `--ink-100`) + **answer line** always visible: "ANSWER: {answer}" in `--gold-400` Rubik 700 on `--stage-800` slab. The controller is the only surface that shows the answer pre-reveal.
2. **Status row** (one line, fixed height): "Buzzers open — locked out: Bees" / "ROSA (Team Bees) buzzed — judge it." / "TIME'S UP for Rosa — judge it." / "(format pass used)" flag when applicable. Countdown digits inline when `answering`.
3. **Verdict row** (fixed grid, appears in `answering` phase): `CORRECT` (correct green) · `WRONG` (wrong red) · `AS A QUESTION!` (format, gold-bordered; subtitle "free pass" / "pass spent — counts wrong" driven by `team.formatWarned`). 56px+ tall, full width split.
4. **Utility row** (always): `Reveal answer` (disabled after `revealed`, label flips to "Answer revealed") · `Back to board` (dismiss → marks clue done).

Feedback: verdict taps flash their color across the status row for 200ms — confirmation without leaving the screen. All actions get ack-error inline toast (replace `alert()`): `--wrong` slab, top, auto-dismiss 3s.

### 8.4 State: `finished`

Winner line + final scores + (P3) "Play again" affordance mirroring display's new-game.

---

## 9. Surface 4 — Landing (`index.html`)

**Context:** first touch — either the host on the big machine or a guest who just typed the URL/scanned the QR. One decision: host or join. Guests arriving via `?code=XXXX` skip the decision (prefilled, focus on name).

- Full-stage `--stage-950`, logo lockup huge and tilted (`--tilt-1`): "JEOPARDY" Alfa Slab gold with hard `--stage-950`-on-`--gold-600` offset shadow + "local" Rubik `--ink-100`. Faint scattered gold 4-point star sparks (static SVG, 6–8 of them, ≤8% opacity — set dressing, not noise).
- Two slabs (asymmetric, not twin cards — join is the common path so it's larger and first on mobile):
  - **JOIN A GAME** (primary, gold-bordered): room code field (4 chars, auto-uppercase, `0.3em` tracking, Alfa Slab styled input) + name field + gold `JOIN` button. Error slot beneath (`--wrong` text on `--wrong-deep` slab, slide-down entry) fed by `joinError` sessionStorage bounce.
  - **HOST A GAME** (secondary slab): one line "Build a board, run the show." + ghost `HOST` button → host.html.
- With `?code=`: join slab centers alone, code pre-filled shown as a badge ("Joining room KQZT"), single name field + button. Host slab collapses to a text link.
- Both inputs `font-size ≥16px` (iOS zoom guard), `autocomplete=off`, `enterkeyhint="go"`.

---

## 10. Motion Design Spec

Global rules: animate only `transform` + `opacity` (+ `background-color` on flashes). Everything interruptible — a new `room:update` snaps to the new state's target and continues; never queue animations against a live game. All non-feedback motion gated behind `prefers-reduced-motion` (§13).

| # | Moment | Trigger | What moves | Duration / ease |
|---|---|---|---|---|
| M1 | Screen swap (any state change) | `room:update` state differs | Old screen fades out 120ms; new fades+rises 8px in | 240ms `--ease-out` |
| M2 | Board build-in | first entry to `playing` | Cells scale 0.8→1, column stagger 40ms, headers first | ~1.2s total, `--ease-pop` per cell |
| M3 | Clue zoom-out | `host:clue:select` → `active` set | Overlay clue card scales from source cell rect (FLIP) to fullscreen; board dims to 40% behind | 420ms `--ease-out` |
| M4 | Clue zoom-back | `active` → null | Reverse of M3 into the (now done) cell; cell settles to `--board-700` | 380ms `--ease-out` + 150ms settle |
| M5 | Buzz slam (display) | phase → `answering` | 80ms gold flash; name slab scale 1.6→1; clue shrinks/rises; tilts→0 | 600ms total, name uses `--ease-pop` |
| M6 | Buzz press (phone) | pointerdown | Push-in translate = shadow offset, shadow→0. NO transition on down, 100ms release | instant / 100ms |
| M7 | Timer tick | each second boundary | Digit swap w/ scale 1.15→1 pop; ring sweeps continuously; ≤2s adds 4px x-shake | 120ms per tick |
| M8 | Score tick | team score changes | Number counts to target (~16 steps); chip does one scale 1→1.12→1; +gold / −wrong digit color during roll; score-sorted chips FLIP-reorder after | 500ms count, 240ms reorder |
| M9 | Verdict stamps (CORRECT!/WRONG/TIME!/AS A QUESTION!) | judge / timeUp | Stamp scales 1.4→1 with tilt, bg flash per §6.7 | 300ms `--ease-pop`, flash 200–250ms |
| M10 | Value fly | correct verdict | "$400" chip animates along arc from clue card to team chip | 500ms `--ease-out`, starts with M9 |
| M11 | Lobby chip moves | join / assign | FLIP between pool and team columns; joins scale-in | 240ms `--ease-out`; join `--ease-pop` |
| M12 | Winner fanfare | state → `finished` | Name slam (`--ease-pop`, 500ms) → confetti bursts → score roll-up staggered 150ms | ~2.5s orchestration |
| M13 | Buzzers-live pulse | phase `buzzing` | Status line opacity 100↔70%; phone button scale 1.00↔1.03 | 1.2s loop, sine |
| M14 | Idle board glint | every ~20s in idle board | One cell's value skew-shimmers | 400ms; killed by reduced-motion |

Orchestration rule: M5 (buzz slam) preempts everything mid-flight — the buzz is the highest-priority visual interrupt, mirroring `buzz:accepted` beating `room:update` on the wire.

---

## 11. Sound × Visual Pairing

Sounds are synthesized in `shared.js` (`Sound` object) and play **on the Display only** (room speaker), except the contestant's own buzz click. Visuals must land within ~50ms of their sound so the room reads them as one event.

| Sound (existing API) | Fires on | Paired visual | Timing note |
|---|---|---|---|
| `Sound.select` | clue opened (`active` appears) | M3 clue zoom | start together; zoom outlasts the 250ms chirp |
| `Sound.buzz` | phase → `answering` (display); own `buzz:accepted` (phone) | M5 buzz slam / phone gold slam | flash frame = first audio frame |
| `Sound.correct` | clue closes with a score increase | M9 CORRECT stamp + M10 value fly + M8 tick | stamp on note 1, score tick lands on note 3 |
| `Sound.wrong` | lockout count grows | M9 WRONG stamp + M8 down-tick | the 400ms saw drop = stamp + vignette window |
| `Sound.timeUp` | `timeExpired` flips true | M9 TIME! stamp + timer freeze | three beeps; stamp on beep 1 |
| `Sound.reveal` | `revealed` flips true | answer punch-in (§6.7) | rising glide ends as answer lands |
| `Sound.win` | state → `finished` | M12 winner orchestration | confetti bursts on arpeggio notes 2 & 4 |
| *(new)* `Sound.join` — short two-note blip | contestant joins in lobby | M11 chip scale-in | keep ≤200ms; lobby can be chatty |
| *(new)* `Sound.tick` — 40ms 880Hz blip, last 3 timer seconds | timer ≤3s | M7 urgent ticks | optional; must respect a host mute toggle (P3) |

Audio unlock: existing `pointerdown`-once unlock stays; the host's first click (creating the room / any editor click) unlocks the context before the show starts.

---

## 12. Responsive Rules

- **Display (`host.html`):** designed for ≥1280×720 landscape; fluid up to 4K via the clamp scale (§4.2). Board fits without scroll up to 8 categories × 10 rows: grid height budget = `100vh − topbar − scorebar`, cell font shrinks via clamp; beyond comfortable density, category headers may 2-line. Below 720p (someone opens it on a laptop half-window) everything keeps working — the clamps bottom out at readable sizes; no layout swap. Editor screen alone is allowed to scroll vertically.
- **Contestant (`play.html`):** portrait phones 320–480px wide are the target; must survive landscape (buzz button caps at `min(78vw, 45vh)` so it never pushes the clue off). All tap targets ≥48×48px; buzz button dwarfs that on purpose. Score strip horizontal-scrolls; the board map hides below 360px height (keep clue + buzzer). Safe-area insets respected (`env(safe-area-inset-bottom)` padding under the buzzer).
- **Controller (`control.html`):** phone-first single column; on ≥900px (laptop) board and judging console sit side-by-side so the host sees both. Judge buttons stay in the same screen position across sub-states (§8.3).
- **Landing:** single column <720px (join first), asymmetric two-slab above.
- Component-level adaptation uses container queries (score chips, board cells); viewport queries only for page-level layout swaps.

---

## 13. Accessibility

- **Contrast (WCAG AA at minimum, verified against built values):** `--ink-100` on `--stage-950/900/800` ≥ 12:1; `--ink-100` on `--board-500` ≈ 7.5:1; `--gold-400` on `--board-500` ≈ 4.6:1 — acceptable only at Alfa-Slab display sizes (≥24px bold = AA large-text 3:1); for small gold-on-blue text, use `--gold-300`. `--ink-900` on `--gold-400` ≈ 9:1. Never `--ink-300` for text on `--board-500` (fails). Semantic reds/greens pass 3:1 against stage backgrounds for UI components; verdict buttons carry text labels, never color alone.
- **Color independence:** every state colored also gets a word or glyph — lockout has the padlock + label, wrong/correct are stamped words, negative scores print the minus, timer urgency also shakes/announces.
- **Focus:** universal 3px `--focus-ring` gold `:focus-visible` outline, 2px offset. Focus order per surface follows action priority (controller: verdict row before utility row). No keyboard traps in the editor modal (focus trap inside + Esc closes).
- **Keyboard:** controller fully keyboard-operable — `C`/`W`/`F` verdict shortcuts, `R` reveal, `Esc`/`B` back-to-board (host on a laptop judges fastest by key); Space/Enter buzzes on the phone page when a hardware keyboard exists. Shortcuts listed in a small legend on ≥900px controller layout.
- **Screen readers:** `room:update`-driven status lines are `aria-live="polite"`; buzz results and verdicts `aria-live="assertive"` (one region per surface, deduplicated text). Buzz button: `role="button"`, `aria-disabled`, and its label reflects state ("Buzz in", "Locked out", "Too slow — beaten by Rosa"). Timer: `aria-live` announcements at 5s/2s/0 only (not every tick). Board cells: `aria-label="Geography for $400"` / "played".
- **`prefers-reduced-motion: reduce`:** M2/M3/M4 become simple 150ms fades; M5/M9 stamps appear without slam (opacity only); M7 loses shake, M8 sets the number instantly with a color blink, M13/M14 off, M12 confetti off entirely. Feedback still exists — it just stops traveling. Vibration retained (it's not motion on screen); add a phone-side toggle if it ever gets complaints (P3).
- **Touch:** `touch-action: manipulation` everywhere interactive (kills double-tap zoom delay on the buzzer); buzz emits on `pointerdown`.

---

## 14. State → UI Mapping Reference (for the implementing agent)

One store per surface, updated wholesale from `room:update`. Screen router is a pure function:

| `state` | + `active` | Display | Phone | Controller |
|---|---|---|---|---|
| `editing` | — | Editor §6.1 | (bounced to landing until lobby) | Waiting §8.1 |
| `lobby` | — | Lobby §6.2 | Waiting §7.1 | Waiting §8.1 |
| `intro` | — | Spiel §6.3 | Heads-up §7.1 | Cheat sheet + begin §8.1 |
| `playing` | `null` | Board idle §6.4 | Calm map §7.2 | Board select §8.2 |
| `playing` | `phase:'buzzing'` | Clue open §6.5 | Buzz live/locked/too-slow §7.3 | Console: open §8.3 |
| `playing` | `phase:'answering'` | Timer drama §6.6 | You-answer / spectate §7.3–7.4 | Console: verdicts §8.3 |
| `playing` | `+timeExpired` | TIME! §6.7 | TIME! §7.3 | "judge it" §8.3 |
| `playing` | `+revealed` | Answer up §6.7 | Answer up §7.3 | Reveal spent §8.3 |
| `finished` | — | Winner §6.8 | Personal verdict §7.4 | Results §8.4 |

Client→server events: `host:create`, `host:control`, `host:board:set`, `host:lobby:start {answerSeconds}`, `host:team:create {name}`, `host:assign {socketId, teamId}`, `host:contestant:lock {socketId, locked}`, `host:game:start`, `host:intro:done`, `host:clue:select {catIdx, clueIdx}`, `host:judge {verdict: 'correct'|'wrong'|'format'}`, `host:answer:reveal`, `host:clue:dismiss`, `host:score:adjust {teamId, delta}`, `host:game:end`, `player:join {code, name}` (ack), `player:team:create {name}` (ack), `player:team:join {teamId}` (ack), `player:buzz`. Server→client: `room:update`, `buzz:accepted {socketId}`, `room:closed {reason}`.

**Team self-serve (lobby only):** contestants create teams and switch between them from the phone waiting screen (§7.1 picker: existing teams as tappable chips, current one marked YOURS, inline "+ New team"). Team names are deduplicated case-insensitively. The host can still assign anyone (§6.2 flow unchanged) and can **lock** a contestant to their current team — select their chip, then Lock/Unlock in the controls row. Locked contestants see a padlock on their team chip and their picker disappears ("The host locked you to {team}"); `player:team:*` calls are rejected server-side while locked; `host:assign` still works on locked players. The `locked` flag lives on the contestant entry and survives reconnect (name reclaim).

Sound triggering stays diff-based on consecutive `room:update`s (current `playSounds` logic in `host.js` is the model); the motion layer uses the same diffs, so build one `diffState(prev, next) → events[]` utility both consume.

---

## 15. Implementation Checklist (prioritized, hand-off ready)

### P0 — Foundation (nothing ships without these)

1. **Scaffold:** `app/` Vite workspace beside `public/`; MPA entries `index.html`, `host.html`, `play.html`, `control.html`; Svelte 5 + Tailwind v4; `vite build` → `dist/`; Express `static` path switched to `dist/` behind an env flag so `public/` keeps working during migration. Socket.IO client bundled from the npm package (not the `/socket.io/socket.io.js` runtime script) — keeps builds static-analyzable; endpoint unchanged.
2. **Tokens:** §3 palette/spacing/shadow/tilt/motion in Tailwind `@theme`; §4 `@font-face` for self-hosted Alfa Slab One + Rubik WOFF2 (download once, commit to `app/src/assets/fonts/`). Verify contrast numbers from §13 against final OKLCH→sRGB output.
3. **State layer:** one `room.svelte.js` store per surface wrapping the socket (`connect`/rejoin logic ported from current `play.js`/`host.js`/`control.js`), plus the shared `diffState` event utility (§14). Port `Sound` object as an ES module, adding `join` (and optional `tick`).
4. **Screen router + shared components:** screen-per-state layout (§14 table), Board grid, TeamChip/ScoreStrip, Button set, room-code slab (§5).

### P1 — The game loop looks like the spec

5. **Display playing states:** §6.4–6.7 — board build-in (M2), clue zoom (M3/M4), buzz slam + timer drama (M5–M7), verdict stamps + value fly + score ticks (M8–M10), sound pairings (§11).
6. **Phone buzz overlay:** §7.3 full state table including pointerdown emit, haptics, too-slow, lockout, spectate, reveal.
7. **Controller judging console:** §8.3 fixed-layout console, inline confirm/toasts replacing `alert()`/`confirm()`/`prompt()`, keyboard shortcuts.
8. **Reduced-motion variants** for everything in 5–7 (build them alongside, not after).

### P2 — The full show

9. **Lobby experience:** display lobby with giant code + QR (bundled `qrcode` lib), FLIP chip assignment, join blips; phone waiting states with team-drafted moment (§7.1).
10. **Intro spiel** staggered title card (§6.3) + controller cheat sheet.
11. **Winner fanfare:** §6.8 + phone personal verdict (§7.4) + `canvas-confetti` in brand palette.
12. **Landing page** §9 with `?code=` fast path.
13. **Editor restyle** §6.1 (last of the screens — it's host-only and already functional).

### P3 — Polish & extras (post-parity)

14. Rescue banner restyle (§6.9), reconnecting banner (§7.5), idle glints (M14), timer tick sound + host mute toggle, long-press score adjusters, controller "play again", vibration toggle.
15. **A11y audit pass:** §13 checklist — contrast measurements on built CSS, screen-reader run-through of a full game, keyboard-only judging.
16. **Cutover:** manual E2E per SPEC.md §Verification (3 tabs + real phone on LAN, plus reduced-motion run); flip Express default to `dist/`, delete `public/` js/css/html, move `shareUrl`/port docs; update SPEC.md UI section to point at this file.

### Migration invariants (do not break)

- Socket event names/payloads and `room:update` full-state shape are frozen — server code is untouched except the static-dir path.
- `sessionStorage` keys (`joinCode`, `joinName`, `joinError`, `hostCode`, `ctlCode`) keep working across old/new pages during migration.
- Sanitization trust model unchanged: contestants never receive un-played clue text or unrevealed answers; the controller is the only pre-reveal answer surface.
- Everything works with the Wi-Fi router's DNS dead: zero external requests at runtime (fonts, confetti, QR, socket client all bundled).
