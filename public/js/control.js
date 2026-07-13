// Host controller: second device driving the game while host.html faces the
// crowd. Attaches with the room code, gets the full (answer-included) state.

const socket = io();
let state = null;

const code = (new URLSearchParams(location.search).get('code') ||
  sessionStorage.getItem('ctlCode') ||
  prompt('Room code:') || '').trim().toUpperCase();

socket.on('connect', () => {
  socket.emit('host:control', { code }, (res) => {
    if (!res || !res.ok) {
      alert(res ? res.error : 'Could not connect');
      return;
    }
    sessionStorage.setItem('ctlCode', res.code);
    $('#ctl-code').textContent = res.code;
  });
});

function hostEmit(event, payload) {
  socket.emit(event, payload, (res) => {
    if (res && !res.ok) alert(res.error);
  });
}

socket.on('room:update', (s) => {
  state = s;
  $('#ctl-code').textContent = s.code;
  const screen = ['playing', 'finished', 'intro'].includes(s.state) ? s.state : 'waiting';
  showScreen(screen);

  if (s.state === 'editing' || s.state === 'lobby') {
    $('#waiting-status').textContent =
      s.state === 'editing'
        ? 'Host is still building the board on the main screen…'
        : 'Lobby open — assign teams and start from the main screen.';
  }
  if (s.state === 'playing') renderControl();
  if (s.state === 'finished') {
    $('#ctl-winner').textContent = winnerText(s.teams);
    renderScores($('#ctl-final-scores'), s.teams, null);
  }
});

function renderControl() {
  renderScores($('#ctl-scores'), state.teams, null);
  addScoreAdjusters();
  renderBoard($('#ctl-board'), state.board, state.active ? null : (ci, ri) => {
    hostEmit('host:clue:select', { catIdx: ci, clueIdx: ri });
  });

  const panel = $('#ctl-clue');
  if (!state.active) {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;
  const { catIdx, clueIdx, phase, buzzedSocketId, lockedOutTeamIds, revealed } = state.active;
  const clue = state.board[catIdx].clues[clueIdx];
  $('#ctl-clue-text').textContent = clue.clue;
  $('#ctl-answer').textContent = clue.answer || '(none given)';

  $('#ctl-reveal').disabled = revealed;
  $('#ctl-reveal').textContent = revealed ? 'Answer revealed' : 'Reveal answer';
  $('#ctl-correct').hidden = phase !== 'answering';
  $('#ctl-wrong').hidden = phase !== 'answering';
  $('#ctl-format').hidden = phase !== 'answering';

  if (phase === 'buzzing') {
    const locked = lockedOutTeamIds.map((t) => state.teams[t] && state.teams[t].name).filter(Boolean);
    $('#ctl-status').textContent =
      (revealed ? 'Answer on screen — back to board when done' : 'Buzzers open') +
      (locked.length ? ` — locked out: ${locked.join(', ')}` : '');
  } else {
    const c = state.contestants[buzzedSocketId];
    const team = c && state.teams[c.teamId];
    const who = c ? `${c.name} (${team ? team.name : '?'})` : 'Someone';
    $('#ctl-status').textContent =
      (state.active.timeExpired ? `Time's up for ${who} — judge it.` : `${who} buzzed in — judge it.`) +
      (team && team.formatWarned ? ' (format pass used)' : '');
  }
}

startAnswerTicker(() => state, '#ctl-timer');

function addScoreAdjusters() {
  const bar = $('#ctl-scores');
  const teamIds = Object.keys(state.teams);
  [...bar.children].forEach((chip, i) => {
    const teamId = teamIds[i];
    const controls = el('span', 'adjust');
    const minus = el('button', 'btn btn-small', '−100');
    const plus = el('button', 'btn btn-small', '+100');
    minus.addEventListener('click', () => hostEmit('host:score:adjust', { teamId, delta: -100 }));
    plus.addEventListener('click', () => hostEmit('host:score:adjust', { teamId, delta: 100 }));
    controls.append(minus, plus);
    chip.appendChild(controls);
  });
}

$('#ctl-begin').addEventListener('click', () => hostEmit('host:intro:done'));
$('#ctl-reveal').addEventListener('click', () => hostEmit('host:answer:reveal'));
$('#ctl-correct').addEventListener('click', () => hostEmit('host:judge', { verdict: 'correct' }));
$('#ctl-wrong').addEventListener('click', () => hostEmit('host:judge', { verdict: 'wrong' }));
$('#ctl-format').addEventListener('click', () => hostEmit('host:judge', { verdict: 'format' }));
$('#ctl-dismiss').addEventListener('click', () => hostEmit('host:clue:dismiss'));
$('#ctl-end').addEventListener('click', () => {
  if (confirm('End the game now?')) hostEmit('host:game:end');
});
