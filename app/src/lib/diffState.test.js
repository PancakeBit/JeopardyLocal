import { describe, it, expect } from 'vitest';
import { diffState } from './diffState.js';

const base = () => ({
  code: 'ABCD',
  state: 'playing',
  answerSeconds: 5,
  board: [{ name: 'Cat', clues: [{ value: 100, done: false, clue: 'c' }] }],
  contestants: {},
  teams: { t1: { name: 'Bees', score: 0 }, t2: { name: 'Wasps', score: 0 } },
  active: null,
});

const activeBase = () => ({
  catIdx: 0,
  clueIdx: 0,
  phase: 'buzzing',
  buzzedSocketId: null,
  lockedOutTeamIds: [],
  revealed: false,
  timeExpired: false,
});

const types = (events) => events.map((e) => e.type);

describe('diffState', () => {
  it('is silent on the first snapshot', () => {
    expect(diffState(null, base())).toEqual([]);
  });

  it('emits board:intro when intro becomes playing', () => {
    const prev = { ...base(), state: 'intro' };
    expect(types(diffState(prev, base()))).toContain('board:intro');
  });

  it('emits win when the game finishes', () => {
    const next = { ...base(), state: 'finished' };
    expect(types(diffState(base(), next))).toContain('win');
  });

  it('emits clue:open when a clue is selected', () => {
    const next = { ...base(), active: activeBase() };
    expect(types(diffState(base(), next))).toContain('clue:open');
  });

  it('emits buzz when phase moves to answering', () => {
    const prev = { ...base(), active: activeBase() };
    const next = {
      ...base(),
      active: { ...activeBase(), phase: 'answering', buzzedSocketId: 's1' },
    };
    expect(types(diffState(prev, next))).toContain('buzz');
  });

  it('emits timeup when the answer clock expires', () => {
    const prev = {
      ...base(),
      active: { ...activeBase(), phase: 'answering', buzzedSocketId: 's1' },
    };
    const next = {
      ...base(),
      active: { ...activeBase(), phase: 'answering', buzzedSocketId: 's1', timeExpired: true },
    };
    expect(types(diffState(prev, next))).toContain('timeup');
  });

  it('emits wrong (with teamId) when the lockout list grows', () => {
    const prev = {
      ...base(),
      active: { ...activeBase(), phase: 'answering', buzzedSocketId: 's1' },
    };
    const next = { ...base(), active: { ...activeBase(), lockedOutTeamIds: ['t1'] } };
    next.teams = { ...next.teams, t1: { name: 'Bees', score: -100 } };
    const events = diffState(prev, next);
    expect(types(events)).toContain('wrong');
    expect(events.find((e) => e.type === 'wrong').teamId).toBe('t1');
  });

  it('emits reveal when the answer goes public', () => {
    const prev = { ...base(), active: activeBase() };
    const next = { ...base(), active: { ...activeBase(), revealed: true } };
    expect(types(diffState(prev, next))).toContain('reveal');
  });

  it('emits correct when a clue closes with a score increase', () => {
    const prev = {
      ...base(),
      active: { ...activeBase(), phase: 'answering', buzzedSocketId: 's1' },
    };
    const next = { ...base() };
    next.teams = { ...next.teams, t1: { name: 'Bees', score: 100 } };
    const events = diffState(prev, next);
    expect(types(events)).toContain('correct');
    expect(types(events)).not.toContain('clue:close');
  });

  it('emits clue:close (not correct) when a clue closes without scoring', () => {
    const prev = { ...base(), active: activeBase() };
    const events = diffState(prev, base());
    expect(types(events)).toContain('clue:close');
    expect(types(events)).not.toContain('correct');
  });

  it('emits join when a contestant appears in the lobby', () => {
    const prev = { ...base(), state: 'lobby' };
    const next = {
      ...base(),
      state: 'lobby',
      contestants: { s1: { name: 'Rosa', teamId: null, connected: true } },
    };
    expect(types(diffState(prev, next))).toContain('join');
  });

  it('does not emit join for a reconnect (same names, new socket id)', () => {
    const prev = {
      ...base(),
      state: 'lobby',
      contestants: { s1: { name: 'Rosa', teamId: null, connected: false } },
    };
    const next = {
      ...base(),
      state: 'lobby',
      contestants: { s2: { name: 'Rosa', teamId: null, connected: true } },
    };
    expect(types(diffState(prev, next))).not.toContain('join');
  });

  it('emits format when an answer ends with no lockout, no reveal (free pass)', () => {
    const prev = {
      ...base(),
      active: { ...activeBase(), phase: 'answering', buzzedSocketId: 's1' },
    };
    const next = { ...base(), active: activeBase() };
    expect(types(diffState(prev, next))).toContain('format');
  });

  it('does not emit format on a wrong answer (lockout grew)', () => {
    const prev = {
      ...base(),
      active: { ...activeBase(), phase: 'answering', buzzedSocketId: 's1' },
    };
    const next = { ...base(), active: { ...activeBase(), lockedOutTeamIds: ['t1'] } };
    expect(types(diffState(prev, next))).not.toContain('format');
  });

  it('does not emit format on a mid-answer reveal', () => {
    const prev = {
      ...base(),
      active: { ...activeBase(), phase: 'answering', buzzedSocketId: 's1' },
    };
    const next = { ...base(), active: { ...activeBase(), revealed: true } };
    expect(types(diffState(prev, next))).not.toContain('format');
  });

  it('emits score events with per-team deltas', () => {
    const next = { ...base() };
    next.teams = {
      t1: { name: 'Bees', score: 300 },
      t2: { name: 'Wasps', score: -100 },
    };
    const events = diffState(base(), next).filter((e) => e.type === 'score');
    expect(events).toEqual(
      expect.arrayContaining([
        { type: 'score', teamId: 't1', delta: 300, score: 300 },
        { type: 'score', teamId: 't2', delta: -100, score: -100 },
      ])
    );
  });
});
