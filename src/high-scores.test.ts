import { afterEach, describe, expect, it } from 'vitest';
import { insert, parse, qualifies, serialize, shownInitials, type Entry } from './high-scores';
import { KEYS, loadHighScores, saveHighScore } from './storage';

const e = (score: number, initials = 'AAA', extra: Partial<Entry> = {}): Entry => ({ initials, score, level: 0, won: false, date: '2026-01-01', ...extra });
const full = () => Array.from({ length: 10 }, (_, i) => e((10 - i) * 100));

describe('qualifies', () => {
  it('needs a score above 0', () => {
    expect(qualifies([], 0)).toBe(false);
    expect(qualifies([], -5)).toBe(false);
    expect(qualifies([], 1)).toBe(true);
  });
  it('takes anything while there is room, and only a better score when full', () => {
    expect(qualifies(full().slice(0, 9), 1)).toBe(true);
    expect(qualifies(full(), 100)).toBe(false); // equal to the 10th
    expect(qualifies(full(), 101)).toBe(true);
  });
});

describe('insert', () => {
  it('sorts best first and returns the rank', () => {
    const t: Entry[] = [];
    expect(insert(t, e(500))).toBe(0);
    expect(insert(t, e(900))).toBe(0);
    expect(insert(t, e(700))).toBe(1);
    expect(t.map((x) => x.score)).toEqual([900, 700, 500]);
  });
  it('puts the newest first among equal scores', () => {
    const t = [e(500, 'OLD')];
    expect(insert(t, e(500, 'NEW'))).toBe(0);
    expect(t.map((x) => x.initials)).toEqual(['NEW', 'OLD']);
  });
  it('cuts to ten and reports -1 for a cut entry', () => {
    const t = full();
    expect(insert(t, e(550))).toBe(5);
    expect(t).toHaveLength(10);
    expect(t[9]!.score).toBe(200);
    expect(insert(t, e(1))).toBe(-1);
    expect(t).toHaveLength(10);
  });
});

describe('parse', () => {
  it('round-trips a table', () => {
    const t = [e(900, 'ZOE', { won: true, level: 5 }), e(500)];
    expect(parse(serialize(t))).toEqual(t);
  });
  it('keeps the stored order of equal scores', () => {
    const t = [e(5, 'NEW'), e(5, 'OLD')];
    expect(parse(serialize(t)).map((x) => x.initials)).toEqual(['NEW', 'OLD']);
  });
  it('gives [] for missing or corrupt data and drops bad entries', () => {
    expect(parse(null)).toEqual([]);
    expect(parse('')).toEqual([]);
    expect(parse('{oops')).toEqual([]);
    expect(parse('{"a":1}')).toEqual([]);
    expect(parse('[1,null,"x",{"score":"9"},{"score":-4},{"score":70,"initials":"a1b2cd"}]')).toEqual([e(70, 'ABC', { level: 0, date: '' })]);
    expect(parse(JSON.stringify(Array.from({ length: 15 }, (_, i) => ({ score: i + 1 }))))).toHaveLength(10);
  });
});

it('shows blank initials as dashes', () => {
  expect(shownInitials(e(1, ''))).toBe('---');
  expect(shownInitials(e(1, '  '))).toBe('---');
  expect(shownInitials(e(1, 'AB'))).toBe('AB ');
});

describe('migration from the old single high score', () => {
  const g = globalThis as Record<string, unknown>;
  const stub = (initial: Record<string, string>, throws = false) => {
    const store = new Map(Object.entries(initial));
    g.localStorage = {
      getItem: (k: string) => {
        if (throws) throw new Error('denied');
        return store.get(k) ?? null;
      },
      setItem: (k: string, v: string) => {
        if (throws) throw new Error('denied');
        store.set(k, v);
      },
    };
    return store;
  };
  afterEach(() => delete g.localStorage);

  it('with nothing stored: an empty table, nothing written', () => {
    const store = stub({});
    expect(loadHighScores()).toEqual([]);
    expect(store.size).toBe(0);
  });
  it('with only the old key: one entry with blank initials, stored, and only once', () => {
    const store = stub({ [KEYS.highScore]: '4200' });
    expect(loadHighScores()).toEqual([e(4200, '', { date: '' })]);
    expect(JSON.parse(store.get(KEYS.highScores)!)).toHaveLength(1);
    expect(loadHighScores()).toHaveLength(1);
    // The table moves on; the old key stays as it was and does not come back.
    store.set(KEYS.highScores, serialize([e(9000, 'ZOE')]));
    expect(loadHighScores().map((x) => x.score)).toEqual([9000]);
  });
  it('with the table present: the old key is ignored', () => {
    stub({ [KEYS.highScore]: '4200', [KEYS.highScores]: serialize([e(300, 'BOB')]) });
    expect(loadHighScores().map((x) => x.score)).toEqual([300]);
  });
  it('with storage unavailable (throws, or missing): an empty table and no error', () => {
    stub({}, true);
    expect(loadHighScores()).toEqual([]);
    expect(() => saveHighScore(5)).not.toThrow();
    delete g.localStorage;
    expect(loadHighScores()).toEqual([]);
  });
});
