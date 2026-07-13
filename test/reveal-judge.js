// Reveal must not lock out judging: host reveals the answer while a
// contestant is mid-answer, then still marks Correct or Wrong.

const { spawn } = require('child_process');
const { io } = require('socket.io-client');

const PORT = process.env.PORT || 3193;
const URL = `http://localhost:${PORT}`;

let failures = 0;
function check(label, cond) {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${label}`);
  if (!cond) failures++;
}
function emit(sock, event, payload) {
  return new Promise((resolve) => sock.emit(event, payload, resolve));
}
function nextUpdate(sock, pred = () => true) {
  return new Promise((resolve, reject) => {
    if (sock.lastState && pred(sock.lastState)) return resolve(sock.lastState);
    const timer = setTimeout(() => reject(new Error('timeout waiting for update')), 5000);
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
    s.lastState = null;
    s.on('room:update', (st) => (s.lastState = st));
    s.on('connect', () => resolve(s));
  });
}

async function main() {
  const server = spawn('node', ['server/index.js'], {
    env: { ...process.env, PORT },
    stdio: 'ignore',
  });
  await new Promise((r) => setTimeout(r, 800));
  // Crashed runs must not leak the spawned server onto the port.
  process.on('exit', () => server.kill());

  const host = await connect();
  const { code } = await emit(host, 'host:create', null);
  await emit(host, 'host:board:set', [
    {
      name: 'Cat',
      clues: [
        { value: 100, clue: 'c1', answer: 'a1' },
        { value: 200, clue: 'c2', answer: 'a2' },
      ],
    },
  ]);
  await emit(host, 'host:lobby:start', { answerSeconds: 30 });

  const rosa = await connect();
  await emit(rosa, 'player:join', { code, name: 'Rosa' });
  const create = await emit(rosa, 'player:team:create', { name: 'Bees' });
  check('setup: rosa on her own team', create.ok);
  await emit(host, 'host:game:start', null);
  await emit(host, 'host:intro:done', null);

  // --- Clue 1: buzz -> reveal -> judge CORRECT still works ---
  await emit(host, 'host:clue:select', { catIdx: 0, clueIdx: 0 });
  rosa.emit('player:buzz');
  let st = await nextUpdate(host, (s) => s.active && s.active.phase === 'answering');

  check('reveal ok mid-answer', (await emit(host, 'host:answer:reveal', null)).ok);
  st = await nextUpdate(host, (s) => s.active && s.active.revealed);
  check('answer still pending after reveal', st.active.phase === 'answering');
  check('buzzer kept after reveal', st.active.buzzedSocketId === rosa.id);

  const verdict = await emit(host, 'host:judge', { verdict: 'correct' });
  check('judge correct after reveal accepted', verdict.ok);
  st = await nextUpdate(host, (s) => !s.active);
  const beesId = Object.keys(st.teams)[0];
  check('score awarded after post-reveal correct', st.teams[beesId].score === 100);

  // --- Clue 2: buzz -> reveal -> judge WRONG still works ---
  await emit(host, 'host:clue:select', { catIdx: 0, clueIdx: 1 });
  rosa.emit('player:buzz');
  await nextUpdate(host, (s) => s.active && s.active.phase === 'answering');
  await emit(host, 'host:answer:reveal', null);
  const wrong = await emit(host, 'host:judge', { verdict: 'wrong' });
  check('judge wrong after reveal accepted', wrong.ok);
  st = await nextUpdate(host, (s) => s.active && s.active.phase === 'buzzing');
  check('wrong after reveal deducts', st.teams[beesId].score === 100 - 200);
  check('wrong after reveal locks the team out', st.active.lockedOutTeamIds.length === 1);
  check('answer stays revealed', st.active.revealed === true);

  // Revealed still blocks new buzzes.
  rosa.emit('player:buzz');
  await new Promise((r) => setTimeout(r, 300));
  st = host.lastState;
  check('no re-buzz once revealed', st.active.phase === 'buzzing' && !st.active.buzzedSocketId);

  // Reveal with nobody answering: judging correctly still rejected.
  const noOne = await emit(host, 'host:judge', { verdict: 'correct' });
  check('judge with no one answering still rejected', !noOne.ok);

  [host, rosa].forEach((s) => s.disconnect());
  server.kill();
  console.log(failures ? `\n${failures} FAILURES` : '\nAll reveal-judge checks passed.');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error('reveal-judge crashed:', e);
  process.exit(2);
});
