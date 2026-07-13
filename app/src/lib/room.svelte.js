// Reactive room state shared by every surface. One store per page, updated
// wholesale from room:update; every screen is a pure function of `state`.
// Also runs diffState on consecutive snapshots and fans events out to
// listeners (sound layer, motion layer) so audio + visuals share one diff.

import { io } from 'socket.io-client';
import { diffState } from './diffState.js';

export function createRoom() {
  const socket = io();

  let state = $state(null);
  let connected = $state(false);
  const listeners = new Set();

  socket.on('connect', () => {
    connected = true;
  });
  socket.on('disconnect', () => {
    connected = false;
  });

  socket.on('room:update', (next) => {
    const events = diffState(state, next);
    state = next;
    for (const fn of listeners) {
      for (const ev of events) fn(ev, next);
    }
  });

  return {
    socket,
    get state() {
      return state;
    },
    get connected() {
      return connected;
    },
    /** Register an event listener for diffState events. Returns unsubscribe. */
    onEvent(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** emit with ack promise: resolves {ok, ...} — never rejects. */
    emitAck(event, payload) {
      return new Promise((resolve) => {
        socket.emit(event, payload, (res) => resolve(res || { ok: true }));
      });
    },
  };
}

/** Countdown seconds derived from active.answerDeadline; null when idle. */
export function createTicker(getActive) {
  let seconds = $state(null);
  const tick = () => {
    const a = getActive();
    if (a && a.phase === 'answering' && a.answerDeadline && !a.timeExpired) {
      seconds = Math.max(0, Math.ceil((a.answerDeadline - Date.now()) / 1000));
    } else {
      seconds = null;
    }
  };
  const id = setInterval(tick, 100);
  return {
    get seconds() {
      return seconds;
    },
    stop() {
      clearInterval(id);
    },
  };
}
