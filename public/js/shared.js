// Shared helpers: DOM shortcuts + board rendering.

function $(sel) {
  return document.querySelector(sel);
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Show exactly one top-level <section data-screen>.
function showScreen(name) {
  document.querySelectorAll('section[data-screen]').forEach((s) => {
    s.hidden = s.dataset.screen !== name;
  });
}

// Render the game board grid. onCell(catIdx, clueIdx) makes un-played cells
// clickable; pass null for a read-only board.
function renderBoard(container, board, onCell) {
  container.innerHTML = '';
  container.style.setProperty('--cats', board.length);
  for (const cat of board) {
    container.appendChild(el('div', 'board-cell cat-header', cat.name));
  }
  const rows = board[0] ? board[0].clues.length : 0;
  for (let ri = 0; ri < rows; ri++) {
    board.forEach((cat, ci) => {
      const clue = cat.clues[ri];
      if (!clue) {
        // Hole left empty in the editor — permanently blank cell.
        container.appendChild(el('div', 'board-cell clue-cell done'));
        return;
      }
      const cell = el('div', 'board-cell clue-cell' + (clue.done ? ' done' : ''));
      if (!clue.done) {
        cell.textContent = `$${clue.value}`;
        if (onCell) {
          cell.classList.add('clickable');
          cell.addEventListener('click', () => onCell(ci, ri));
        }
      }
      container.appendChild(cell);
    });
  }
}

// Render team score chips into a container.
function renderScores(container, teams, myTeamId) {
  container.innerHTML = '';
  for (const [id, team] of Object.entries(teams)) {
    const chip = el('div', 'team-chip' + (id === myTeamId ? ' mine' : ''));
    chip.appendChild(el('span', 'team-name', team.name));
    chip.appendChild(el('span', 'team-score' + (team.score < 0 ? ' negative' : ''), `$${team.score}`));
    container.appendChild(chip);
  }
}

// Synthesized game-show sounds via Web Audio — no asset files needed.
// AudioContext unlocks on the page's first pointer interaction.
const Sound = (() => {
  let ctx = null;
  function ac() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  document.addEventListener('pointerdown', () => { try { ac(); } catch { /* no audio */ } }, { once: true });

  function tone(freq, start, dur, type = 'sine', gain = 0.15, glideTo = null) {
    const c = ac();
    const t = c.currentTime + start;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  const safe = (fn) => () => { try { fn(); } catch { /* audio unavailable */ } };
  return {
    select: safe(() => { tone(523, 0, 0.1); tone(784, 0.09, 0.16); }),
    buzz: safe(() => tone(330, 0, 0.22, 'square', 0.12)),
    correct: safe(() => { tone(523, 0, 0.11); tone(659, 0.1, 0.11); tone(784, 0.2, 0.28); }),
    wrong: safe(() => tone(200, 0, 0.4, 'sawtooth', 0.12, 120)),
    timeUp: safe(() => { tone(440, 0, 0.14, 'triangle'); tone(440, 0.18, 0.14, 'triangle'); tone(349, 0.36, 0.3, 'triangle'); }),
    reveal: safe(() => tone(587, 0, 0.25, 'sine', 0.12, 880)),
    win: safe(() => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, i === 3 ? 0.5 : 0.14, 'triangle'))),
  };
})();

// Ticks a countdown element from state.active.answerDeadline. Call once per
// page with a getter for the latest state and the element selector.
function startAnswerTicker(getState, sel) {
  setInterval(() => {
    const st = getState();
    const a = st && st.active;
    const node = $(sel);
    if (!node) return;
    if (a && a.phase === 'answering' && a.answerDeadline) {
      node.textContent = `${Math.max(0, Math.ceil((a.answerDeadline - Date.now()) / 1000))}`;
    } else {
      node.textContent = '';
    }
  }, 200);
}

// Winner text for the finished screen (handles ties).
function winnerText(teams) {
  const entries = Object.entries(teams);
  if (!entries.length) return 'Game over';
  const top = Math.max(...entries.map(([, t]) => t.score));
  const winners = entries.filter(([, t]) => t.score === top).map(([, t]) => t.name);
  return winners.length > 1 ? `Tie: ${winners.join(' & ')}` : `${winners[0]} wins!`;
}
