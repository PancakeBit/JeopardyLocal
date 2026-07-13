// Host flow: create/reclaim room -> board editor -> lobby/teams -> game control.

const socket = io();
let state = null; // last room:update from server
let selectedContestant = null; // socketId picked in lobby, awaiting team click

// --- Local editor model (sent to server on "Start lobby") ---

const MAX_CATEGORIES = 8;
const MAX_ROWS = 10;

function blankClue(r) {
  return { value: (r + 1) * 100, clue: '', answer: '' };
}

function blankCategory(rows) {
  return { name: '', clues: Array.from({ length: rows }, (_, r) => blankClue(r)) };
}

let rowCount = 5;
let editorCats = Array.from({ length: 5 }, () => blankCategory(rowCount));
let editingCell = null; // { catIdx, clueIdx }

// --- Room create / reclaim ---

function createRoom() {
  const prior = sessionStorage.getItem('hostCode');
  socket.emit('host:create', prior ? { code: prior } : null, (res) => {
    if (res && res.ok) {
      sessionStorage.setItem('hostCode', res.code);
      $('#room-code').textContent = res.code;
      $('#lobby-code').textContent = res.code;
    }
  });
}

socket.on('connect', createRoom); // also fires on auto-reconnect -> reclaims

// Play crowd-facing audio off state transitions (this screen is the room's speaker).
function playSounds(s, p) {
  if (!p) return;
  if (s.state === 'finished' && p.state !== 'finished') return Sound.win();
  if (s.state !== 'playing' || p.state !== 'playing') return;
  const a = s.active;
  const pa = p.active;
  if (a && !pa) return Sound.select();
  if (a && pa) {
    if (a.phase === 'answering' && pa.phase !== 'answering') return Sound.buzz();
    if (a.timeExpired && !pa.timeExpired) return Sound.timeUp();
    if (a.lockedOutTeamIds.length > pa.lockedOutTeamIds.length) return Sound.wrong();
    if (a.revealed && !pa.revealed) return Sound.reveal();
    return;
  }
  if (!a && pa) {
    // Clue closed — a score bump means somebody got it right.
    const scored = Object.keys(s.teams).some(
      (id) => p.teams[id] && s.teams[id].score > p.teams[id].score
    );
    if (scored) return Sound.correct();
  }
}

let prevState = null;

socket.on('room:update', (s) => {
  playSounds(s, prevState);
  prevState = s;
  state = s;
  $('#room-code').textContent = s.code;
  $('#lobby-code').textContent = s.code;
  // Rescue banner: game running but nothing can drive it.
  const needsController =
    ['intro', 'playing', 'finished'].includes(s.state) && !s.controllerConnected;
  $('#ctl-hint').hidden = !needsController;
  if (needsController && s.shareUrl) {
    const url = s.shareUrl.replace('/?code=', '/control.html?code=');
    const a = $('#ctl-hint-link');
    a.href = url;
    a.textContent = url;
  }

  showScreen(s.state);
  if (s.state === 'editing') renderEditor();
  if (s.state === 'lobby') renderLobby();
  if (s.state === 'intro') $('#spiel-seconds').textContent = s.answerSeconds;
  if (s.state === 'playing') renderGame();
  if (s.state === 'finished') renderFinished();
});

startAnswerTicker(() => state, '#host-timer');

function hostEmit(event, payload) {
  socket.emit(event, payload, (res) => {
    if (res && !res.ok) alert(res.error);
  });
}

// --- Editor ---

function renderEditor() {
  const grid = $('#editor-grid');
  grid.innerHTML = '';
  grid.style.setProperty('--cats', editorCats.length);

  editorCats.forEach((cat, ci) => {
    const header = el('div', 'board-cell cat-header');
    const input = document.createElement('input');
    input.className = 'cat-input';
    input.placeholder = `Category ${ci + 1}`;
    input.maxLength = 30;
    input.value = cat.name;
    input.addEventListener('input', () => { cat.name = input.value; });
    header.appendChild(input);
    grid.appendChild(header);
  });

  for (let ri = 0; ri < rowCount; ri++) {
    editorCats.forEach((cat, ci) => {
      const c = cat.clues[ri];
      const cell = el('div', 'board-cell clue-cell clickable' + (c.clue.trim() ? ' filled' : ' empty'));
      cell.textContent = `$${c.value}`;
      cell.addEventListener('click', () => openModal(ci, ri));
      grid.appendChild(cell);
    });
  }

  const filledCount = editorCats.reduce(
    (n, cat) => n + cat.clues.filter((c) => c.clue.trim()).length, 0
  );
  $('#start-lobby').disabled = filledCount < 1;
  $('#editor-hint').textContent = filledCount
    ? `${filledCount} clue${filledCount === 1 ? '' : 's'} filled — empty cells stay off the board.`
    : 'Click a cell to write a clue. Fill at least one.';
  $('#remove-cat').disabled = editorCats.length <= 1;
  $('#add-cat').disabled = editorCats.length >= MAX_CATEGORIES;
  $('#remove-row').disabled = rowCount <= 1;
  $('#add-row').disabled = rowCount >= MAX_ROWS;
}

function openModal(catIdx, clueIdx) {
  editingCell = { catIdx, clueIdx };
  const c = editorCats[catIdx].clues[clueIdx];
  $('#modal-title').textContent =
    `${editorCats[catIdx].name || `Category ${catIdx + 1}`} — row ${clueIdx + 1}`;
  $('#modal-value').value = c.value;
  $('#modal-clue').value = c.clue;
  $('#modal-answer').value = c.answer;
  $('#clue-modal').hidden = false;
  $('#modal-clue').focus();
}

$('#modal-save').addEventListener('click', () => {
  const c = editorCats[editingCell.catIdx].clues[editingCell.clueIdx];
  c.value = Math.max(1, Math.round(Number($('#modal-value').value) || c.value));
  c.clue = $('#modal-clue').value.trim();
  c.answer = $('#modal-answer').value.trim();
  $('#clue-modal').hidden = true;
  renderEditor();
});
$('#modal-cancel').addEventListener('click', () => { $('#clue-modal').hidden = true; });

$('#add-cat').addEventListener('click', () => {
  if (editorCats.length < MAX_CATEGORIES) editorCats.push(blankCategory(rowCount));
  renderEditor();
});
$('#remove-cat').addEventListener('click', () => {
  if (editorCats.length > 1) editorCats.pop();
  renderEditor();
});
$('#add-row').addEventListener('click', () => {
  if (rowCount >= MAX_ROWS) return;
  rowCount++;
  editorCats.forEach((cat) => cat.clues.push(blankClue(cat.clues.length)));
  renderEditor();
});
$('#remove-row').addEventListener('click', () => {
  if (rowCount <= 1) return;
  rowCount--;
  editorCats.forEach((cat) => cat.clues.pop());
  renderEditor();
});

$('#start-lobby').addEventListener('click', () => {
  socket.emit('host:board:set', editorCats, (res) => {
    if (res && !res.ok) return alert(res.error);
    hostEmit('host:lobby:start', { answerSeconds: Number($('#answer-seconds').value) || 5 });
  });
});

// --- Lobby ---

function renderLobby() {
  if (state.shareUrl) {
    const link = $('#share-link');
    link.href = state.shareUrl;
    link.textContent = state.shareUrl;
    const ctl = $('#control-link');
    const ctlUrl = state.shareUrl.replace('/?code=', '/control.html?code=');
    ctl.href = ctlUrl;
    ctl.textContent = ctlUrl;
  }
  const unassigned = $('#unassigned-list');
  unassigned.innerHTML = '';
  const entries = Object.entries(state.contestants);

  for (const [sid, c] of entries.filter(([, c]) => c.teamId === null)) {
    unassigned.appendChild(contestantChip(sid, c));
  }
  if (!unassigned.children.length) {
    unassigned.appendChild(el('p', 'hint', entries.length ? 'Everyone assigned.' : 'No one has joined yet.'));
  }

  const cols = $('#team-columns');
  cols.innerHTML = '';
  for (const [teamId, team] of Object.entries(state.teams)) {
    const col = el('div', 'panel team-col');
    col.appendChild(el('h3', null, team.name));
    const list = el('div', 'chip-list');
    for (const [sid, c] of entries.filter(([, c]) => c.teamId === teamId)) {
      list.appendChild(contestantChip(sid, c));
    }
    col.appendChild(list);
    const assignBtn = el('button', 'btn btn-small', 'Assign here');
    assignBtn.disabled = !selectedContestant;
    assignBtn.addEventListener('click', () => {
      if (!selectedContestant) return;
      hostEmit('host:assign', { socketId: selectedContestant, teamId });
      selectedContestant = null;
    });
    col.appendChild(assignBtn);
    cols.appendChild(col);
  }

  const ready = entries.length && entries.every(([, c]) => c.teamId !== null);
  $('#start-game').disabled = !ready;
  $('#lobby-hint').textContent = ready
    ? 'Ready to start.'
    : 'Need at least one contestant, everyone on a team.';
}

function contestantChip(sid, c) {
  const chip = el('button', 'chip' + (selectedContestant === sid ? ' selected' : '') + (c.connected ? '' : ' offline'));
  chip.textContent = c.name + (c.connected ? '' : ' (offline)');
  chip.addEventListener('click', () => {
    selectedContestant = selectedContestant === sid ? null : sid;
    renderLobby();
  });
  return chip;
}

function copyText(text, btn) {
  if (!text) return;
  // clipboard API needs a secure context; plain-http LAN gets the fallback.
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text);
  } else {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  btn.textContent = 'Copied!';
  setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
}

$('#copy-link').addEventListener('click', (e) => copyText($('#share-link').textContent, e.target));
$('#copy-control').addEventListener('click', (e) => copyText($('#control-link').textContent, e.target));
$('#ctl-hint-copy').addEventListener('click', (e) => copyText($('#ctl-hint-link').textContent, e.target));

$('#add-team').addEventListener('click', () => {
  const name = prompt('Team name:');
  if (name && name.trim()) hostEmit('host:team:create', { name: name.trim() });
});

$('#start-game').addEventListener('click', () => hostEmit('host:game:start'));

// --- Game ---

// Pure crowd-facing display: no controls here, everything drives from control.html.
function renderGame() {
  renderScores($('#host-scores'), state.teams, null);
  renderBoard($('#host-board'), state.board, null);

  const overlay = $('#host-clue-overlay');
  if (!state.active) {
    overlay.hidden = true;
    return;
  }
  overlay.hidden = false;
  const { catIdx, clueIdx, phase, buzzedSocketId, lockedOutTeamIds, revealed } = state.active;
  const clue = state.board[catIdx].clues[clueIdx];
  $('#clue-text').textContent = clue.clue;

  const ans = $('#clue-answer');
  ans.hidden = !revealed;
  if (revealed) ans.textContent = clue.answer || '(no answer given)';

  if (revealed) {
    $('#buzz-status').textContent = '';
  } else if (phase === 'buzzing') {
    const locked = lockedOutTeamIds.map((t) => state.teams[t] && state.teams[t].name).filter(Boolean);
    $('#buzz-status').textContent =
      'Buzzers open' + (locked.length ? ` — locked out: ${locked.join(', ')}` : '');
  } else {
    const c = state.contestants[buzzedSocketId];
    const team = c && state.teams[c.teamId];
    const who = c ? `${c.name} (${team ? team.name : '?'})` : 'Someone';
    $('#buzz-status').textContent = state.active.timeExpired
      ? `Time's up, ${who}!`
      : `${who} buzzed in!`;
  }
}

// --- Finished ---

function renderFinished() {
  $('#winner-banner').textContent = winnerText(state.teams);
  renderScores($('#final-scores'), state.teams, null);
}

// Starting a fresh game means a fresh room.
$('#new-game').addEventListener('click', () => sessionStorage.removeItem('hostCode'));
