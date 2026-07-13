// Room registry: code -> Game. Codes use unambiguous uppercase letters.

const { Game } = require('./game');

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O
const CODE_LENGTH = 4;
const IDLE_MS = 2 * 60 * 60 * 1000; // 2 h

const rooms = new Map();

function generateCode() {
  let code;
  do {
    code = Array.from(
      { length: CODE_LENGTH },
      () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]
    ).join('');
  } while (rooms.has(code));
  return code;
}

function create(hostSocketId) {
  const game = new Game(generateCode(), hostSocketId);
  rooms.set(game.code, game);
  return game;
}

function get(code) {
  return rooms.get(String(code || '').toUpperCase()) || null;
}

function remove(code) {
  const game = rooms.get(code);
  if (game) {
    clearTimeout(game.hostDisconnectTimer);
    clearTimeout(game.answerTimer);
  }
  rooms.delete(code);
}

// Returns codes of rooms idle past the cutoff (caller notifies + removes).
function idleCodes() {
  const now = Date.now();
  return [...rooms.values()]
    .filter((g) => now - g.lastActivity > IDLE_MS)
    .map((g) => g.code);
}

module.exports = { create, get, remove, idleCodes };
