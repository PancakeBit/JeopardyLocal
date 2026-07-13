// End-to-end smoke test: 1 host + 2 contestants over real sockets.
// Exercises the spec's verification flow: create -> edit -> lobby -> teams ->
// buzz -> judge wrong (lockout + reopen) -> judge correct -> finish.
// Run with the server already up, or let this script spawn it: `npm test`.

const { spawn } = require('child_process');
const { io } = require('socket.io-client');

const PORT = process.env.PORT || 3199;
const URL = `http://localhost:${PORT}`;

let failures = 0;
function check(label, cond) {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${label}`);
  if (!cond) failures++;
}

function emit(sock, event, payload) {
  return new Promise((resolve) => sock.emit(event, payload, resolve));
}

// Resolves with the newest state matching pred. Checks the socket's cached
// last state first so an update that raced ahead of the await still counts.
function nextUpdate(sock, pred = () => true) {
  return new Promise((resolve, reject) => {
    if (sock.lastState && pred(sock.lastState)) return resolve(sock.lastState);
    const timer = setTimeout(() => reject(new Error(`timeout waiting on ${sock.id}`)), 5000);
    const handler = (s) => {
      if (!pred(s)) return;
      clearTimeout(timer);
      sock.off('room:update', handler);
      resolve(s);
    };
    sock.on('room:update', handler);
  });
}

function connect() {
  return new Promise((resolve) => {
    const s = io(URL, { forceNew: true });
    s.on('room:update', (st) => { s.lastState = st; });
    s.on('connect', () => resolve(s));
  });
}

// Sparse board: row 3 (index 2) left empty — becomes a hole.
const board = [
  {
    name: 'Test Cat',
    clues: Array.from({ length: 5 }, (_, i) => ({
      value: (i + 1) * 100,
      clue: i === 2 ? '' : `Clue ${i + 1}`,
      answer: `Answer ${i + 1}`,
    })),
  },
];

async function run() {
  const host = await connect();
  const created = await emit(host, 'host:create', null);
  check('host creates room', created.ok && /^[A-Z]{4}$/.test(created.code));
  const code = created.code;

  check('all-empty board rejected', !(await emit(host, 'host:board:set', [{ name: 'x', clues: board[0].clues.map((c) => ({ ...c, clue: '' })) }])).ok);
  check('sparse board accepted', (await emit(host, 'host:board:set', board)).ok);
  check('lobby starts with custom timer', (await emit(host, 'host:lobby:start', { answerSeconds: 1 })).ok);

  const p1 = await connect();
  const p2 = await connect();
  check('bad room code rejected', !(await emit(p1, 'player:join', { code: 'ZZZZ', name: 'Alice' })).ok);
  check('p1 joins', (await emit(p1, 'player:join', { code, name: 'Alice' })).ok);
  check('p2 joins', (await emit(p2, 'player:join', { code, name: 'Bob' })).ok);

  check('start blocked before teams', !(await emit(host, 'host:game:start', null)).ok);
  const hostView = await emit(host, 'host:team:create', { name: 'Red' }).then(() => nextUpdate(host));
  check('host state carries share url', typeof hostView.shareUrl === 'string' && hostView.shareUrl.includes(code));
  const st = await emit(host, 'host:team:create', { name: 'Blue' }).then(async (r) => {
    check('teams created', r.ok);
    return nextUpdate(host, (s) => Object.keys(s.teams).length === 2);
  });
  const [redId, blueId] = Object.keys(st.teams);

  check('p1 -> Red', (await emit(host, 'host:assign', { socketId: p1.id, teamId: redId })).ok);
  check('p2 -> Blue', (await emit(host, 'host:assign', { socketId: p2.id, teamId: blueId })).ok);
  check('game starts', (await emit(host, 'host:game:start', null)).ok);
  const intro = await nextUpdate(p1, (s) => s.state === 'intro');
  check('intro spiel state first', intro.state === 'intro' && intro.answerSeconds === 1);
  const hostIntro = await emit(host, 'host:score:adjust', { teamId: redId, delta: 0 }).then(() => nextUpdate(host));
  check('no controller yet flagged', hostIntro.controllerConnected === false);
  check('intro done -> playing', (await emit(host, 'host:intro:done', null)).ok);

  // Contestant view must never contain answers; inactive clue text blanked.
  const pView = await nextUpdate(p1, (s) => s.state === 'playing');
  check('answers stripped for players', pView.board.every((c) => c.clues.every((cl) => !cl || !('answer' in cl))));
  check('inactive clue text blanked', pView.board[0].clues.every((cl) => !cl || cl.clue === ''));
  check('empty cell is null hole', pView.board[0].clues[2] === null);
  check('hole not selectable', !(await emit(host, 'host:clue:select', { catIdx: 0, clueIdx: 2 })).ok);

  // Clue 1: p1 buzzes first, judged wrong (lockout), p2 buzzes, judged correct.
  check('clue selected', (await emit(host, 'host:clue:select', { catIdx: 0, clueIdx: 0 })).ok);
  const open = await nextUpdate(p1, (s) => s.active !== null);
  check('buzzers open immediately on select', open.active.phase === 'buzzing');
  check('active clue text visible to players', open.board[0].clues[0].clue === 'Clue 1');

  p1.emit('player:buzz');
  p2.emit('player:buzz');
  const answering = await nextUpdate(host, (s) => s.active && s.active.phase === 'answering');
  check('first buzz locks in (p1)', answering.active.buzzedSocketId === p1.id);
  check('answer deadline set', typeof answering.active.answerDeadline === 'number');

  check('judge wrong ok', (await emit(host, 'host:judge', { verdict: 'wrong' })).ok);
  const reopened = await nextUpdate(host, (s) => s.active && s.active.phase === 'buzzing');
  check('wrong: Red -100', reopened.teams[redId].score === -100);
  check('wrong: Red locked out', reopened.active.lockedOutTeamIds.includes(redId));

  p1.emit('player:buzz'); // locked out -> ignored
  p2.emit('player:buzz');
  const answering2 = await nextUpdate(host, (s) => s.active && s.active.phase === 'answering');
  check('locked-out team cannot buzz; p2 wins', answering2.active.buzzedSocketId === p2.id);

  check('judge correct ok', (await emit(host, 'host:judge', { verdict: 'correct' })).ok);
  const afterClue = await nextUpdate(host, (s) => !s.active);
  check('correct: Blue +100', afterClue.teams[blueId].score === 100);
  check('clue marked done', afterClue.board[0].clues[0].done === true);

  // Manual score adjust.
  await emit(host, 'host:score:adjust', { teamId: redId, delta: 100 });
  const adjusted = await nextUpdate(host, (s) => s.teams[redId].score === 0);
  check('score adjust works', adjusted.teams[redId].score === 0);

  // Rejoin: drop p2, reconnect with same name, team retained.
  p2.disconnect();
  await nextUpdate(host, (s) => Object.values(s.contestants).some((c) => c.name === 'Bob' && !c.connected));
  const p2b = await connect();
  const rejoinUpdate = nextUpdate(host, (s) => s.contestants[p2b.id]); // attach before emit — no race
  check('rejoin same name ok', (await emit(p2b, 'player:join', { code, name: 'Bob' })).ok);
  const rejoined = await rejoinUpdate;
  check('rejoin keeps team', rejoined.contestants[p2b.id].teamId === blueId);
  check('no duplicate entry', Object.values(rejoined.contestants).filter((c) => c.name === 'Bob').length === 1);

  // Controller device: attaches with room code, drives clue 2 + reveal.
  const ctl = await connect();
  check('controller attaches', (await emit(ctl, 'host:control', { code })).ok);
  const ctlView = await nextUpdate(ctl);
  check('controller gets answers', ctlView.board[0].clues[1].answer === 'Answer 2');
  check('controller presence flagged', ctlView.controllerConnected === true);
  check('controller selects clue', (await emit(ctl, 'host:clue:select', { catIdx: 0, clueIdx: 1 })).ok);
  const revealSeen = nextUpdate(p1, (s) => s.active && s.active.revealed);
  check('controller reveals answer', (await emit(ctl, 'host:answer:reveal', null)).ok);
  const revealedState = await revealSeen;
  check('audience sees revealed answer', revealedState.board[0].clues[1].answer === 'Answer 2');
  p1.emit('player:buzz'); // buzzing over once revealed
  await new Promise((r) => setTimeout(r, 150));
  // If the buzz had landed, phase would be 'answering' and judge would succeed.
  check('no buzz after reveal', !(await emit(ctl, 'host:judge', { correct: true })).ok);
  check('controller dismisses', (await emit(ctl, 'host:clue:dismiss', null)).ok);

  // Clue 4 ($400): format rule + no auto-close when everyone is locked out.
  await emit(host, 'host:clue:select', { catIdx: 0, clueIdx: 3 });
  await nextUpdate(p1, (s) => s.active && s.active.phase === 'buzzing' && s.active.clueIdx === 3);
  p1.emit('player:buzz');
  await nextUpdate(host, (s) => s.active && s.active.phase === 'answering' && s.active.clueIdx === 3);
  check('format pass accepted', (await emit(host, 'host:judge', { verdict: 'format' })).ok);
  const afterFormat = await nextUpdate(
    host,
    (s) => s.teams[redId].formatWarned && s.active && s.active.phase === 'buzzing'
  );
  check('format pass: no penalty', afterFormat.teams[redId].score === 0);
  check('format pass: not locked out', !afterFormat.active.lockedOutTeamIds.includes(redId));
  check('format pass recorded', afterFormat.teams[redId].formatWarned === true);

  p1.emit('player:buzz'); // can buzz again after the warning
  await nextUpdate(host, (s) => s.active && s.active.phase === 'answering');
  await emit(host, 'host:judge', { verdict: 'format' }); // pass spent -> counts as wrong
  const secondFormat = await nextUpdate(host, (s) => s.active && s.active.lockedOutTeamIds.includes(redId));
  check('second format offense penalized', secondFormat.teams[redId].score === -400);

  p2b.emit('player:buzz');
  await nextUpdate(host, (s) => s.active && s.active.phase === 'answering');
  await emit(host, 'host:judge', { verdict: 'wrong' });
  const allLocked = await nextUpdate(host, (s) => s.active && s.active.lockedOutTeamIds.length === 2);
  check('all teams locked out: clue stays open', allLocked.active !== null && allLocked.active.phase === 'buzzing');
  check('host reveals after lockout', (await emit(host, 'host:answer:reveal', null)).ok);
  check('host returns to board manually', (await emit(host, 'host:clue:dismiss', null)).ok);

  // Clue 5 ($500): answer clock expiry flags time-up but never auto-judges.
  await emit(host, 'host:clue:select', { catIdx: 0, clueIdx: 4 });
  await nextUpdate(p1, (s) => s.active && s.active.phase === 'buzzing' && s.active.clueIdx === 4);
  const timerExpired = nextUpdate(host, (s) => s.active && s.active.timeExpired);
  p1.emit('player:buzz');
  const expired = await timerExpired;
  check('expiry keeps answering phase (no auto-judge)', expired.active.phase === 'answering');
  check('expiry deducts nothing', expired.teams[redId].score === -400);
  check('host judges wrong after expiry', (await emit(host, 'host:judge', { verdict: 'wrong' })).ok);
  const judged = await nextUpdate(host, (s) => s.teams[redId].score === -900);
  check('manual wrong applies penalty', judged.teams[redId].score === -900);
  await emit(host, 'host:clue:dismiss', null);
  const finished = await nextUpdate(host, (s) => s.state === 'finished');
  check('all clues done -> finished', finished.state === 'finished');
  check('winner is Blue', Object.entries(finished.teams).sort((a, b) => b[1].score - a[1].score)[0][0] === blueId);

  // Solo game: 1 contestant on 1 team is allowed.
  const h2 = await connect();
  const r2 = await emit(h2, 'host:create', null);
  await emit(h2, 'host:board:set', board);
  await emit(h2, 'host:lobby:start', null);
  const solo = await connect();
  check('solo player joins', (await emit(solo, 'player:join', { code: r2.code, name: 'Solo' })).ok);
  await emit(h2, 'host:team:create', { name: 'OnlyTeam' });
  const s2 = await nextUpdate(h2, (s) => Object.keys(s.teams).length === 1);
  await emit(h2, 'host:assign', { socketId: solo.id, teamId: Object.keys(s2.teams)[0] });
  check('solo game starts', (await emit(h2, 'host:game:start', null)).ok);

  [host, p1, p2b, h2, solo].forEach((s) => s.disconnect());
}

const server = spawn('node', ['server/index.js'], {
  cwd: `${__dirname}/..`,
  env: { ...process.env, PORT },
  stdio: 'ignore',
});

setTimeout(() => {
  run()
    .then(() => {
      console.log(failures ? `\n${failures} FAILURE(S)` : '\nAll checks passed.');
      server.kill();
      process.exit(failures ? 1 : 0);
    })
    .catch((err) => {
      console.error('FATAL:', err.message);
      server.kill();
      process.exit(1);
    });
}, 700);
