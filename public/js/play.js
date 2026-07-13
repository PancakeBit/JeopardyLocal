// Contestant flow: join with code+name from the landing page, then render
// lobby -> game (board + buzz overlay) -> finished from room:update events.

const socket = io();
const code = sessionStorage.getItem('joinCode');
const name = sessionStorage.getItem('joinName');
let state = null;
let joined = false;

if (!code || !name) location.href = 'index.html';

function backToLanding(message) {
  sessionStorage.setItem('joinError', message);
  location.href = 'index.html';
}

// Fires on first connect and every auto-reconnect; rejoining with the same
// name reclaims our slot (team + score history kept).
socket.on('connect', () => {
  socket.emit('player:join', { code, name }, (res) => {
    if (!res || !res.ok) return backToLanding(res ? res.error : 'Could not join');
    joined = true;
  });
});

socket.on('room:closed', (p) => backToLanding(p && p.reason ? p.reason : 'Room closed'));

socket.on('room:update', (s) => {
  state = s;
  const me = s.contestants[socket.id];
  const myTeam = me && me.teamId !== null ? s.teams[me.teamId] : null;
  $('#player-identity').textContent = me
    ? `${me.name}${myTeam ? ` — ${myTeam.name}` : ''} · ${s.code}`
    : s.code;

  showScreen(s.state === 'editing' || s.state === 'intro' ? 'lobby' : s.state);

  if (s.state === 'intro') {
    $('#lobby-status').textContent =
      `Listen up — your host is explaining the rules. Remember: answer in the form of a question! ` +
      `You'll have ${s.answerSeconds} seconds once you buzz.`;
  } else if (s.state === 'lobby') {
    $('#lobby-status').textContent = myTeam
      ? `You're on team ${myTeam.name}. Waiting for the host to start…`
      : 'Waiting for the host to put you on a team…';
  }
  if (s.state === 'playing') renderPlaying(me, myTeam);
  if (s.state === 'finished') {
    $('#clue-overlay').hidden = true;
    $('#play-winner').textContent = winnerText(s.teams);
    renderScores($('#play-final-scores'), s.teams, me && me.teamId);
  }
});

function renderPlaying(me, myTeam) {
  renderScores($('#play-scores'), state.teams, me && me.teamId);
  renderBoard($('#play-board'), state.board, null);

  const overlay = $('#clue-overlay');
  if (!state.active) {
    overlay.hidden = true;
    return;
  }
  overlay.hidden = false;
  const { catIdx, clueIdx, phase, buzzedSocketId, lockedOutTeamIds, revealed } = state.active;
  const clue = state.board[catIdx].clues[clueIdx];
  $('#play-clue-text').textContent = clue.clue;

  const ans = $('#play-answer');
  ans.hidden = !revealed;
  if (revealed) ans.textContent = clue.answer || '(no answer given)';

  const btn = $('#buzz-btn');
  const lockedOut = me && me.teamId !== null && lockedOutTeamIds.includes(me.teamId);
  btn.disabled = revealed || phase !== 'buzzing' || !me || me.teamId === null || lockedOut;
  btn.classList.toggle('buzzed', phase === 'answering' && buzzedSocketId === socket.id);

  if (revealed) {
    $('#play-buzz-status').textContent = '';
  } else if (phase === 'buzzing') {
    $('#play-buzz-status').textContent = lockedOut ? 'Your team is locked out.' : 'Buzz in!';
  } else if (state.active.timeExpired) {
    $('#play-buzz-status').textContent =
      buzzedSocketId === socket.id ? "Time's up!" : "Time's up for them!";
  } else {
    const c = state.contestants[buzzedSocketId];
    $('#play-buzz-status').textContent =
      buzzedSocketId === socket.id ? 'You buzzed in — answer!' : `${c ? c.name : 'Someone'} buzzed in!`;
  }
}

$('#buzz-btn').addEventListener('click', () => socket.emit('player:buzz'));

startAnswerTicker(() => state, '#play-timer');

// Fast-path flash before the full state render arrives.
socket.on('buzz:accepted', ({ socketId }) => {
  $('#buzz-btn').disabled = true;
  if (socketId === socket.id) Sound.buzz(); // your own buzz clicks back at you
  $('#play-buzz-status').textContent = socketId === socket.id ? 'You buzzed in!' : 'Too slow!';
});
