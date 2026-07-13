import { describe, it, expect } from 'vitest';
import { winnerText, rankedTeams } from './winner.js';

describe('winnerText', () => {
  it('names the single winner', () => {
    expect(winnerText({ t1: { name: 'Bees', score: 200 }, t2: { name: 'Wasps', score: 100 } })).toBe(
      'Bees wins!'
    );
  });
  it('handles ties', () => {
    expect(winnerText({ t1: { name: 'A', score: 100 }, t2: { name: 'B', score: 100 } })).toBe(
      'Tie: A & B'
    );
  });
  it('handles no teams', () => {
    expect(winnerText({})).toBe('Game over');
  });
});

describe('rankedTeams', () => {
  it('sorts by score descending, keeping ids', () => {
    const ranked = rankedTeams({
      t1: { name: 'A', score: 100 },
      t2: { name: 'B', score: 300 },
    });
    expect(ranked.map((t) => t.id)).toEqual(['t2', 't1']);
  });
});
