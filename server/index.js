const os = require('os');
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const rooms = require('./rooms');

const PORT = process.env.PORT || 3210;
const HOST_RECLAIM_MS = 5 * 60 * 1000; // host has 5 min to reclaim after disconnect

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Serves the built frontend from dist/ (npm run build). JL_UI=public falls
// back to the legacy vanilla pages.
const uiDir = process.env.JL_UI === 'public' ? 'public' : 'dist';
app.use(express.static(path.join(__dirname, '..', uiDir)));

// --- State sync ---

// Contestant-facing join URL. Prefer a home-LAN address over docker bridges.
// JL_HOST overrides with a friendly name (e.g. jeopardy.local via
// scripts/lan-name.sh) — the QR and lobby URL then show that instead.
function shareUrl(code) {
  const portPart = String(PORT) === '80' ? '' : `:${PORT}`; // 80 is implicit
  if (process.env.JL_HOST) return `http://${process.env.JL_HOST}${portPart}/?code=${code}`;
  const addrs = lanAddresses();
  const addr =
    addrs.find((a) => a.startsWith('192.168.') || a.startsWith('10.')) ||
    addrs[0] ||
    'localhost';
  return `http://${addr}${portPart}/?code=${code}`;
}

// Host gets full state (answers included); each contestant gets the
// sanitized view. Fired after every mutation — state is tiny.
function broadcast(game) {
  const fullState = {
    ...game.sanitize(true),
    shareUrl: shareUrl(game.code),
    controllerConnected: !!io.sockets.sockets.get(game.controllerSocketId),
  };
  for (const sid of [game.hostSocketId, game.controllerSocketId]) {
    io.sockets.sockets.get(sid)?.emit('room:update', fullState);
  }
  const playerState = game.sanitize(false);
  for (const sid of Object.keys(game.contestants)) {
    const sock = io.sockets.sockets.get(sid);
    if (sock) sock.emit('room:update', playerState);
  }
}

function closeRoom(game, reason) {
  for (const sid of Object.keys(game.contestants)) {
    const sock = io.sockets.sockets.get(sid);
    if (sock) sock.emit('room:closed', { reason });
  }
  rooms.remove(game.code);
}

// --- Socket handlers ---

io.on('connection', (socket) => {
  // Wraps host actions: resolves the socket's room, checks host identity,
  // reports thrown validation errors via ack.
  function hostAction(fn) {
    return (payload, ack) => {
      const game = rooms.get(socket.data.code);
      try {
        const isHost =
          game && (game.hostSocketId === socket.id || game.controllerSocketId === socket.id);
        if (!isHost) throw new Error('Not the host of a room');
        fn(game, payload);
        if (typeof ack === 'function') ack({ ok: true });
        broadcast(game);
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
      }
    };
  }

  socket.on('host:create', (payload, ack) => {
    // Reclaim an existing room (host page reload) if the code is still live.
    const reclaim = payload && payload.code && rooms.get(payload.code);
    let game;
    if (reclaim) {
      game = reclaim;
      game.hostSocketId = socket.id;
      if (game.hostDisconnectTimer) {
        clearTimeout(game.hostDisconnectTimer);
        game.hostDisconnectTimer = null;
      }
      game.touch();
    } else {
      game = rooms.create(socket.id);
    }
    socket.data.code = game.code;
    socket.data.role = 'host';
    if (typeof ack === 'function') ack({ ok: true, code: game.code });
    broadcast(game);
  });

  // Host's controller device attaches with the room code (code is the secret).
  socket.on('host:control', (payload, ack) => {
    const game = rooms.get(payload && payload.code);
    if (!game) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Room not found' });
      return;
    }
    game.controllerSocketId = socket.id;
    socket.data.code = game.code;
    socket.data.role = 'controller';
    game.touch();
    if (typeof ack === 'function') ack({ ok: true, code: game.code });
    broadcast(game);
  });

  socket.on('host:board:set', hostAction((game, board) => game.setBoard(board)));
  socket.on('host:lobby:start', hostAction((game, p) => game.startLobby(p && p.answerSeconds)));
  socket.on('host:team:create', hostAction((game, p) => game.createTeam(p && p.name)));
  socket.on('host:assign', hostAction((game, p) => game.assign(p.socketId, p.teamId)));
  socket.on('host:contestant:lock', hostAction((game, p) => game.setContestantLock(p.socketId, p.locked)));
  socket.on('host:game:start', hostAction((game) => game.startGame()));
  socket.on('host:intro:done', hostAction((game) => game.beginPlay()));
  socket.on('host:clue:select', hostAction((game, p) => game.selectClue(p.catIdx, p.clueIdx)));
  socket.on('host:judge', hostAction((game, p) => {
    // New API: { verdict: 'correct'|'wrong'|'format' }; { correct: bool } still accepted.
    const verdict = p && p.verdict ? p.verdict : p && p.correct ? 'correct' : 'wrong';
    if (!['correct', 'wrong', 'format'].includes(verdict)) throw new Error('Bad verdict');
    game.judge(verdict);
  }));
  socket.on('host:answer:reveal', hostAction((game) => game.revealAnswer()));
  socket.on('host:clue:dismiss', hostAction((game) => game.dismissClue()));
  socket.on('host:score:adjust', hostAction((game, p) => game.adjustScore(p.teamId, p.delta)));
  socket.on('host:game:end', hostAction((game) => game.endGame()));

  socket.on('player:join', (payload, ack) => {
    const game = rooms.get(payload && payload.code);
    try {
      if (!game) throw new Error('Room not found');
      // A stale connected-flag from a dropped socket blocks name reclaim;
      // clear it if that socket is actually gone.
      for (const [sid, c] of Object.entries(game.contestants)) {
        if (c.connected && !io.sockets.sockets.get(sid)) c.connected = false;
      }
      game.addContestant(socket.id, payload && payload.name);
      socket.data.code = game.code;
      socket.data.role = 'player';
      if (typeof ack === 'function') ack({ ok: true, code: game.code });
      broadcast(game);
    } catch (err) {
      if (typeof ack === 'function') ack({ ok: false, error: err.message });
    }
  });

  // Wraps contestant lobby actions: same ack/broadcast contract as hostAction.
  function playerAction(fn) {
    return (payload, ack) => {
      const game = rooms.get(socket.data.code);
      try {
        if (!game || !game.contestants[socket.id]) throw new Error('Not in a room');
        fn(game, payload);
        if (typeof ack === 'function') ack({ ok: true });
        broadcast(game);
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
      }
    };
  }

  socket.on('player:team:create', playerAction((g, p) => g.playerCreateTeam(socket.id, p && p.name)));
  socket.on('player:team:join', playerAction((g, p) => g.playerJoinTeam(socket.id, p && p.teamId)));

  socket.on('player:buzz', () => {
    const game = rooms.get(socket.data.code);
    if (!game) return;
    if (game.buzz(socket.id)) {
      // Fast-path so buzz feedback beats the full-state render.
      io.sockets.sockets.get(game.hostSocketId)?.emit('buzz:accepted', { socketId: socket.id });
      io.sockets.sockets.get(game.controllerSocketId)?.emit('buzz:accepted', { socketId: socket.id });
      for (const sid of Object.keys(game.contestants)) {
        io.sockets.sockets.get(sid)?.emit('buzz:accepted', { socketId: socket.id });
      }
      broadcast(game);
      // Answer clock: expiry only flags time-up — the host still judges.
      clearTimeout(game.answerTimer);
      game.answerTimer = setTimeout(() => {
        if (game.timeUp()) broadcast(game);
      }, game.answerSeconds * 1000);
    }
  });

  socket.on('disconnect', () => {
    const game = rooms.get(socket.data.code);
    if (!game) return;
    if (socket.data.role === 'host' && game.hostSocketId === socket.id) {
      // Room persists 5 min for host reclaim, then closes.
      game.hostDisconnectTimer = setTimeout(() => {
        if (rooms.get(game.code) && !io.sockets.sockets.get(game.hostSocketId)) {
          closeRoom(game, 'Host left the game');
        }
      }, HOST_RECLAIM_MS);
    } else if (socket.data.role === 'controller' && game.controllerSocketId === socket.id) {
      game.controllerSocketId = null;
      broadcast(game); // display shows the "no controller" rescue banner again
    } else if (game.contestants[socket.id]) {
      game.contestants[socket.id].connected = false;
      broadcast(game);
    }
  });
});

// Garbage-collect idle rooms.
setInterval(() => {
  for (const code of rooms.idleCodes()) {
    const game = rooms.get(code);
    if (game) closeRoom(game, 'Room expired');
  }
}, 10 * 60 * 1000).unref();

// --- Startup ---

function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`JeopardyLocal running:`);
  console.log(`  Local:  http://localhost:${PORT}`);
  for (const addr of lanAddresses()) {
    console.log(`  LAN:    http://${addr}:${PORT}`);
  }
});
