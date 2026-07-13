// E2E for contestant team self-serve: players create/switch teams in the
// lobby; the host can lock a player to a team; locked players can't move.
// Same harness style as smoke.js: spawns the server, drives real sockets.

const { spawn } = require('child_process');
const { io } = require('socket.io-client');

const PORT = process.env.PORT || 3194;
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

const teamByName = (state, name) =>
  Object.entries(state.teams).find(([, t]) => t.name === name) || [null, null];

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
    { name: 'Cat', clues: [{ value: 100, clue: 'c', answer: 'a' }] },
  ]);
  await emit(host, 'host:lobby:start', { answerSeconds: 5 });

  const rosa = await connect();
  const juno = await connect();
  check('rosa joins', (await emit(rosa, 'player:join', { code, name: 'Rosa' })).ok);
  check('juno joins', (await emit(juno, 'player:join', { code, name: 'Juno' })).ok);

  // --- Player creates a team (and lands on it) ---
  const created = await emit(rosa, 'player:team:create', { name: 'Bees' });
  check('rosa creates Bees', created.ok);
  let st = await nextUpdate(rosa, (s) => teamByName(s, 'Bees')[0]);
  const [beesId] = teamByName(st, 'Bees');
  check('rosa is on Bees', st.contestants[rosa.id].teamId === beesId);

  // Duplicate team name rejected (case-insensitive).
  const dup = await emit(juno, 'player:team:create', { name: 'bees' });
  check('duplicate team name rejected', !dup.ok);

  // --- Player switches to an existing team ---
  const created2 = await emit(juno, 'player:team:create', { name: 'Wasps' });
  check('juno creates Wasps', created2.ok);
  st = await nextUpdate(juno, (s) => teamByName(s, 'Wasps')[0]);
  const [waspsId] = teamByName(st, 'Wasps');

  const switched = await emit(rosa, 'player:team:join', { teamId: waspsId });
  check('rosa switches to Wasps', switched.ok);
  st = await nextUpdate(rosa, (s) => s.contestants[rosa.id].teamId === waspsId);
  check('rosa now on Wasps', st.contestants[rosa.id].teamId === waspsId);

  const badJoin = await emit(rosa, 'player:team:join', { teamId: 'nope' });
  check('joining a nonexistent team rejected', !badJoin.ok);

  // --- Host locks rosa to Bees: assign + lock ---
  check('host assigns rosa to Bees', (await emit(host, 'host:assign', { socketId: rosa.id, teamId: beesId })).ok);
  check(
    'host locks rosa',
    (await emit(host, 'host:contestant:lock', { socketId: rosa.id, locked: true })).ok
  );
  st = await nextUpdate(host, (s) => s.contestants[rosa.id].locked);
  check('rosa flagged locked in state', st.contestants[rosa.id].locked === true);

  const lockedSwitch = await emit(rosa, 'player:team:join', { teamId: waspsId });
  check('locked player cannot switch', !lockedSwitch.ok);
  const lockedCreate = await emit(rosa, 'player:team:create', { name: 'Escape' });
  check('locked player cannot create', !lockedCreate.ok);

  // Host can still move a locked player.
  check(
    'host can move locked player',
    (await emit(host, 'host:assign', { socketId: rosa.id, teamId: waspsId })).ok
  );

  // --- Unlock restores self-serve ---
  await emit(host, 'host:contestant:lock', { socketId: rosa.id, locked: false });
  const backAgain = await emit(rosa, 'player:team:join', { teamId: beesId });
  check('unlocked player can switch again', backAgain.ok);

  // --- Lock survives reconnect (name reclaim) ---
  await emit(host, 'host:contestant:lock', { socketId: rosa.id, locked: true });
  await nextUpdate(host, (s) => s.contestants[rosa.id].locked);
  rosa.disconnect();
  await new Promise((r) => setTimeout(r, 300));
  const rosa2 = await connect();
  check('rosa reclaims slot', (await emit(rosa2, 'player:join', { code, name: 'Rosa' })).ok);
  st = await nextUpdate(rosa2, (s) => s.contestants[rosa2.id]);
  check('lock survives reconnect', st.contestants[rosa2.id].locked === true);
  check('team survives reconnect', st.contestants[rosa2.id].teamId === beesId);

  // --- Self-serve closes when the game starts ---
  await emit(host, 'host:assign', { socketId: juno.id, teamId: waspsId });
  check('game starts', (await emit(host, 'host:game:start', null)).ok);
  const lateCreate = await emit(juno, 'player:team:create', { name: 'Latecomers' });
  check('team create rejected after lobby', !lateCreate.ok);
  const lateJoin = await emit(juno, 'player:team:join', { teamId: beesId });
  check('team switch rejected after lobby', !lateJoin.ok);

  [host, juno, rosa2].forEach((s) => s.disconnect());
  server.kill();
  console.log(failures ? `\n${failures} FAILURES` : '\nAll team-flow checks passed.');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error('team-flow crashed:', e);
  process.exit(2);
});
