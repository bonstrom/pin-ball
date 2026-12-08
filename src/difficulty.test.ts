import { describe, expect, it } from 'vitest';
import { DEFAULT_DIFFICULTY, DIFFICULTIES, infoOf, next, parseDifficulty, previous } from './difficulty';

describe('difficulty', () => {
  it('lists Easy, Normal and Hard in that order, with a label and a one-letter tag', () => {
    expect(DIFFICULTIES.map((d) => [d.id, d.label, d.tag])).toEqual([
      ['easy', 'Easy', 'E'],
      ['normal', 'Normal', 'N'],
      ['hard', 'Hard', 'H'],
    ]);
    expect(infoOf('hard').tag).toBe('H');
    expect(DEFAULT_DIFFICULTY).toBe('normal');
  });

  it('parses the three names and gives Normal for anything else', () => {
    expect(parseDifficulty('easy')).toBe('easy');
    expect(parseDifficulty('normal')).toBe('normal');
    expect(parseDifficulty('hard')).toBe('hard');
    for (const bad of [null, undefined, '', 'Hard', 'HARD', 'medium', 3, {}, 'easy ']) expect(parseDifficulty(bad)).toBe('normal');
  });

  it('steps forwards and backwards with wrap-around', () => {
    expect(next('easy')).toBe('normal');
    expect(next('normal')).toBe('hard');
    expect(next('hard')).toBe('easy');
    expect(previous('easy')).toBe('hard');
    expect(previous('normal')).toBe('easy');
    expect(previous('hard')).toBe('normal');
  });
});
