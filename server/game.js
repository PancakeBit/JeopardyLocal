// Game state class. All mutations validate current state and throw Error on
// invalid operations; callers catch and report via socket acks.

const MAX_CATEGORIES = 8;
const MAX_ROWS = 10;

class Game {
  constructor(code, hostSocketId) {
    this.code = code;
    this.state = 'editing'; // editing | lobby | intro | playing | finished
    this.hostSocketId = hostSocketId;
    this.controllerSocketId = null; // host's second device driving the game
    this.board = []; // [{ name, clues: [{ value, clue, answer, done }] }]
    this.contestants = {}; // socketId -> { name, teamId|null, connected }
    this.teams = {}; // teamId -> { name, score }
    this.active = null; // { catIdx, clueIdx, phase, buzzedSocketId, lockedOutTeamIds }
    this.lastActivity = Date.now();
    this.hostDisconnectTimer = null;
    this.answerTimer = null; // fires auto-wrong when the answer clock runs out
    this.answerSeconds = 5;
    this.nextTeamId = 1;
  }

  touch() {
    this.lastActivity = Date.now();
  }

  // --- Editing ---

  setBoard(board) {
    if (this.state !== 'editing') throw new Error('Board can only be set while editing');
    if (!Array.isArray(board) || board.length < 1 || board.length > MAX_CATEGORIES) {
      throw new Error(`Board must have 1-${MAX_CATEGORIES} categories`);
    }
    const rows = board[0] && Array.isArray(board[0].clues) ? board[0].clues.length : 0;
    if (rows < 1 || rows > MAX_ROWS) throw new Error(`Categories need 1-${MAX_ROWS} clue rows`);
    let filled = 0;
    this.board = board.map((cat, ci) => {
      if (!Array.isArray(cat.clues) || cat.clues.length !== rows) {
        throw new Error('All categories need the same number of rows');
      }
      return {
        name: String(cat.name || '').trim() || `Category ${ci + 1}`,
        clues: cat.clues.map((c, ri) => {
          // Empty clue text = intentional hole; cell stays off the board.
          const clueText = String((c && c.clue) || '').trim();
          if (!clueText) return null;
          filled++;
          const value = Number(c.value);
          return {
            value: Number.isFinite(value) && value > 0 ? Math.round(value) : (ri + 1) * 100,
            clue: clueText,
            answer: String(c.answer || '').trim(),
            done: false,
          };
        }),
      };
    });
    if (!filled) throw new Error('Fill in at least one clue');
    this.touch();
  }

  startLobby(answerSeconds) {
    if (this.state !== 'editing') throw new Error('Not in editing state');
    if (!this.board.length) throw new Error('Set the board first');
    const s = Number(answerSeconds);
    if (Number.isFinite(s) && s >= 1 && s <= 120) this.answerSeconds = Math.round(s);
    this.state = 'lobby';
    this.touch();
  }

  // --- Lobby ---

  addContestant(socketId, rawName) {
    if (!['lobby', 'intro', 'playing'].includes(this.state)) {
      throw new Error(this.state === 'editing' ? 'Room not open yet' : 'Game is over');
    }
    let name = String(rawName || '').trim().slice(0, 20);
    if (!name) throw new Error('Name required');

    // Rejoin: same name on a disconnected slot reclaims it (team + history kept).
    const existing = Object.entries(this.contestants).find(
      ([, c]) => c.name === name && !c.connected
    );
    if (existing) {
      const [oldId, c] = existing;
      delete this.contestants[oldId];
      c.connected = true;
      this.contestants[socketId] = c;
      if (this.active && this.active.buzzedSocketId === oldId) {
        this.active.buzzedSocketId = socketId;
      }
      this.touch();
      return;
    }

    if (this.state !== 'lobby') throw new Error('Game already started');

    // Duplicate name among connected players gets a numeric suffix.
    let finalName = name;
    let n = 2;
    while (Object.values(this.contestants).some((c) => c.name === finalName)) {
      finalName = `${name} (${n++})`;
    }
    this.contestants[socketId] = { name: finalName, teamId: null, connected: true, locked: false };
    this.touch();
  }

  createTeam(rawName) {
    if (this.state !== 'lobby') throw new Error('Teams can only be created in the lobby');
    const name = String(rawName || '').trim().slice(0, 30);
    if (!name) throw new Error('Team name required');
    if (Object.values(this.teams).some((t) => t.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('Team name taken');
    }
    const id = `t${this.nextTeamId++}`;
    this.teams[id] = { name, score: 0, formatWarned: false };
    this.touch();
    return id;
  }

  assign(socketId, teamId) {
    if (this.state !== 'lobby') throw new Error('Assignments only in the lobby');
    const c = this.contestants[socketId];
    if (!c) throw new Error('No such contestant');
    if (teamId !== null && !this.teams[teamId]) throw new Error('No such team');
    c.teamId = teamId;
    this.touch();
  }

  // --- Contestant team self-serve (lobby only; host lock overrides) ---

  playerCreateTeam(socketId, rawName) {
    if (this.state !== 'lobby') throw new Error('Teams can only change in the lobby');
    const c = this.contestants[socketId];
    if (!c) throw new Error('Not in this room');
    if (c.locked) throw new Error('The host has locked your team');
    const id = this.createTeam(rawName); // validates state, name, duplicates
    c.teamId = id;
    this.touch();
    return id;
  }

  playerJoinTeam(socketId, teamId) {
    if (this.state !== 'lobby') throw new Error('Teams can only change in the lobby');
    const c = this.contestants[socketId];
    if (!c) throw new Error('Not in this room');
    if (c.locked) throw new Error('The host has locked your team');
    if (!this.teams[teamId]) throw new Error('No such team');
    c.teamId = teamId;
    this.touch();
  }

  // Host pins a contestant to their current team; player:team:* calls are
  // rejected while locked. host:assign still works on locked contestants.
  setContestantLock(socketId, locked) {
    if (this.state !== 'lobby') throw new Error('Locking only applies in the lobby');
    const c = this.contestants[socketId];
    if (!c) throw new Error('No such contestant');
    c.locked = !!locked;
    this.touch();
  }

  startGame() {
    if (this.state !== 'lobby') throw new Error('Not in lobby');
    const players = Object.values(this.contestants);
    if (!players.length) throw new Error('No contestants have joined');
    if (players.some((c) => c.teamId === null)) throw new Error('All contestants must be on a team');
    this.state = 'intro'; // host reads the opening spiel, then begins play
    this.touch();
  }

  beginPlay() {
    if (this.state !== 'intro') throw new Error('Not in the intro');
    this.state = 'playing';
    this.touch();
  }

  // --- Playing ---

  selectClue(catIdx, clueIdx) {
    if (this.state !== 'playing') throw new Error('Game not in progress');
    if (this.active) throw new Error('A clue is already open');
    const clue = this.board[catIdx] && this.board[catIdx].clues[clueIdx];
    if (!clue) throw new Error('No such clue');
    if (clue.done) throw new Error('Clue already played');
    this.active = {
      catIdx,
      clueIdx,
      phase: 'buzzing', // buzzing | answering — buzzers open the moment a clue shows
      buzzedSocketId: null,
      lockedOutTeamIds: [],
      revealed: false, // answer shown to the whole audience
      timeExpired: false, // answer clock ran out — host still judges
    };
    this.touch();
  }

  // Answer clock ran out: flag it for the UIs, but never auto-judge —
  // right/wrong is always the host's call.
  timeUp() {
    if (!this.active || this.active.phase !== 'answering') return false;
    this.active.timeExpired = true;
    this.touch();
    return true;
  }

  revealAnswer() {
    if (!this.active) throw new Error('No clue open');
    clearTimeout(this.answerTimer);
    this.active.revealed = true;
    // Revealing mid-answer cancels the pending answer without penalty.
    if (this.active.phase === 'answering') {
      this.active.phase = 'buzzing';
      this.active.buzzedSocketId = null;
    }
    this.active.answerDeadline = null;
    this.active.timeExpired = false;
    this.touch();
  }

  // Returns true if this buzz won the lock (server arrival order wins ties).
  buzz(socketId) {
    if (this.state !== 'playing' || !this.active || this.active.phase !== 'buzzing') return false;
    if (this.active.revealed) return false; // answer is on screen — buzzing over
    const c = this.contestants[socketId];
    if (!c || c.teamId === null) return false;
    if (this.active.lockedOutTeamIds.includes(c.teamId)) return false;
    this.active.phase = 'answering';
    this.active.buzzedSocketId = socketId;
    this.active.answerDeadline = Date.now() + this.answerSeconds * 1000;
    this.active.timeExpired = false;
    this.touch();
    return true;
  }

  // verdict: 'correct' | 'wrong' | 'format' (answer not phrased as a question)
  judge(verdict) {
    if (!this.active || this.active.phase !== 'answering') throw new Error('No one is answering');
    clearTimeout(this.answerTimer);
    const { catIdx, clueIdx, buzzedSocketId } = this.active;
    const clue = this.board[catIdx].clues[clueIdx];
    const c = this.contestants[buzzedSocketId];
    const teamId = c && c.teamId;
    if (teamId === null || teamId === undefined) throw new Error('Buzzer has no team');
    const team = this.teams[teamId];

    if (verdict === 'format' && !team.formatWarned) {
      // One free pass per team for forgetting question format — no penalty,
      // no lockout, they can buzz again and rephrase.
      team.formatWarned = true;
      this.active.phase = 'buzzing';
      this.active.buzzedSocketId = null;
      this.active.answerDeadline = null;
      this.active.timeExpired = false;
      this.touch();
      return;
    }

    if (verdict === 'correct') {
      team.score += clue.value;
      this.finishClue();
      return;
    }

    // 'wrong', or 'format' with the pass already spent.
    team.score -= clue.value;
    this.active.lockedOutTeamIds.push(teamId);
    this.active.buzzedSocketId = null;
    this.active.answerDeadline = null;
    this.active.timeExpired = false;
    // Never auto-close — even with every team locked out, the host decides
    // when to reveal the answer and return to the board.
    this.active.phase = 'buzzing';
    this.touch();
  }

  dismissClue() {
    if (!this.active) throw new Error('No clue open');
    this.finishClue();
  }

  finishClue() {
    clearTimeout(this.answerTimer);
    const { catIdx, clueIdx } = this.active;
    this.board[catIdx].clues[clueIdx].done = true;
    this.active = null;
    const allDone = this.board.every((cat) => cat.clues.every((cl) => !cl || cl.done));
    if (allDone) this.state = 'finished';
    this.touch();
  }

  adjustScore(teamId, delta) {
    const team = this.teams[teamId];
    if (!team) throw new Error('No such team');
    const d = Number(delta);
    if (!Number.isFinite(d)) throw new Error('Bad delta');
    team.score += Math.round(d);
    this.touch();
  }

  endGame() {
    this.state = 'finished';
    this.active = null;
    this.touch();
  }

  // --- Views ---

  // Full state for the host; contestants get answers stripped and un-played
  // clue text blanked so the client can't peek ahead.
  sanitize(isHost) {
    const activeKey = this.active ? `${this.active.catIdx}:${this.active.clueIdx}` : null;
    // Once revealed, the active clue's answer goes to the whole audience.
    const revealKey = this.active && this.active.revealed ? activeKey : null;
    return {
      code: this.code,
      state: this.state,
      answerSeconds: this.answerSeconds,
      board: this.board.map((cat, ci) => ({
        name: cat.name,
        clues: cat.clues.map((c, ri) =>
          c === null
            ? null
            : {
                value: c.value,
                done: c.done,
                clue: isHost || c.done || activeKey === `${ci}:${ri}` ? c.clue : '',
                ...(isHost || revealKey === `${ci}:${ri}` ? { answer: c.answer } : {}),
              }
        ),
      })),
      contestants: this.contestants,
      teams: this.teams,
      active: this.active,
    };
  }
}

module.exports = { Game, MAX_CATEGORIES, MAX_ROWS };
