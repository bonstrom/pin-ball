import { afterEach, describe, expect, it } from 'vitest';
import { emptyTables, insert, parse, parseTables, qualifies, serialize, serializeTables, shownInitials, type Entry } from './high-scores';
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

describe('migration to one table per difficulty (issue 2b; the old single high score of issue 1e)', () => {
  const g = globalThis as Record<string, unknown>;
  const stub = (initial: Record<string, string>, throws = false) => {
    const store = new Map(Object.entries(initial));
    const writes: string[] = [];
    g.localStorage = {
      getItem: (k: string) => {
        if (throws) throw new Error('denied');
        return store.get(k) ?? null;
      },
      setItem: (k: string, v: string) => {
        if (throws) throw new Error('denied');
        writes.push(k);
        store.set(k, v);
      },
    };
    return { store, writes };
  };
  const stored = (store: Map<string, string>) => JSON.parse(store.get(KEYS.highScores)!) as Record<string, unknown>;
  afterEach(() => delete g.localStorage);

  it('with nothing stored: three empty tables, stored once so the migration never runs again', () => {
    const { store, writes } = stub({});
    expect(loadHighScores()).toEqual(emptyTables());
    expect(stored(store)).toEqual({ easy: [], normal: [], hard: [] });
    expect(writes).toEqual([KEYS.highScores]);
    // An old best score turning up later (an older build in another tab) is not carried over.
    store.set(KEYS.highScore, '4200');
    expect(loadHighScores()).toEqual(emptyTables());
    expect(writes).toHaveLength(1);
  });

  it('with only the very old key: one blank-initials entry on Normal, stored, and only once', () => {
    const { store, writes } = stub({ [KEYS.highScore]: '4200' });
    const tables = loadHighScores();
    expect(tables).toEqual({ easy: [], normal: [e(4200, '', { date: '' })], hard: [] });
    expect(stored(store)).toEqual(tables);
    expect(loadHighScores()).toEqual(tables);
    expect(writes).toHaveLength(1);
    // The old key stays as it was.
    expect(store.get(KEYS.highScore)).toBe('4200');
  });

  it("with issue 1e's single table: every entry moves to Normal (the migrated --- entry too), the old key is ignored", () => {
    const single = [e(9000, 'ZOE', { won: true, level: 5 }), e(4200, '', { date: '' }), e(4200, 'AVA')];
    const { store, writes } = stub({ [KEYS.highScore]: '9000', [KEYS.highScores]: serialize(single) });
    const tables = loadHighScores();
    expect(tables).toEqual({ easy: [], normal: single, hard: [] });
    expect(stored(store)).toEqual(tables);
    expect(loadHighScores()).toEqual(tables);
    expect(writes).toHaveLength(1);
  });

  it('with the three tables stored: read as they are, nothing written, the old key ignored', () => {
    const tables = { easy: [e(100, 'EZY')], normal: [e(900, 'NRM'), e(800, 'NRM')], hard: [e(5, 'HRD')] };
    const { writes } = stub({ [KEYS.highScore]: '99999', [KEYS.highScores]: serializeTables(tables) });
    expect(loadHighScores()).toEqual(tables);
    expect(writes).toEqual([]);
  });

  it('with storage unavailable (throws, or missing): three empty tables and no error', () => {
    stub({}, true);
    expect(loadHighScores()).toEqual(emptyTables());
    expect(() => saveHighScore(5)).not.toThrow();
    delete g.localStorage;
    expect(loadHighScores()).toEqual(emptyTables());
  });
});

describe('parseTables', () => {
  it('round-trips three tables', () => {
    const tables = { easy: [e(3)], normal: [], hard: [e(9, 'ZOE'), e(2)] };
    expect(parseTables(serializeTables(tables))).toEqual({ tables, format: 'tables' });
  });
  it('moves a single array to Normal', () => {
    expect(parseTables(serialize([e(70)]))).toEqual({ tables: { easy: [], normal: [e(70)], hard: [] }, format: 'single' });
  });
  it('gives three empty tables for missing or corrupt data, and drops bad entries', () => {
    for (const bad of [null, '', '{oops', '5', '{"a":1}', 'null']) expect(parseTables(bad)).toEqual({ tables: emptyTables(), format: 'none' });
    expect(parseTables('{"hard":[{"score":-1},{"score":40}],"easy":"x"}')).toEqual({
      tables: { easy: [], normal: [], hard: [e(40, '', { date: '' })] },
      format: 'tables',
    });
  });
});
