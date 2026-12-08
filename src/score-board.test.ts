import { describe, expect, it } from 'vitest';
import { createGameState } from './game-state';
import type { Entry } from './high-scores';
import { ENTRY_LAYOUT } from './initials';
import { Input } from './input';
import { ENTRY_LOCK_MS, SAVED_LOCK_MS, ScoreBoard, type EntryInput, type ScoreStore } from './score-board';
import { ENTRY_ZONES, ZONES, zoneAt, type Zone } from './touch';

function stubStore(table: Entry[] = []) {
  const data = { table, initials: null as string | null };
  const store: ScoreStore = {
    loadScores: () => structuredClone(data.table),
    saveScores: (t) => void (data.table = structuredClone([...t])),
    loadInitials: () => data.initials,
    saveInitials: (i) => void (data.initials = i),
  };
  return { data, store };
}

/** A fake `EntryInput` the test presses keys on. */
function keys() {
  const pressed = new Set<string>();
  const typed: string[] = [];
  const input: EntryInput = {
    textEntry: false,
    takePress: (code) => pressed.delete(code),
    takeTyped: () => typed.splice(0),
  };
  return { input, press: (code: string) => pressed.add(code), type: (l: string) => typed.push(l) };
}

const over = (score: number, status: 'gameOver' | 'won' = 'gameOver') => ({ ...createGameState(), score, status });
const NONE: Zone[] = [];

describe('the score board', () => {
  it('two games in a row: AAA the first time, pre-filled the second, one Enter saves', () => {
    const { data, store } = stubStore();
    const board = new ScoreBoard(store, () => '2026-12-08');
    const k = keys();
    let t = 1000;

    // Game 1: type "ZOE", then Enter saves, and another Enter starts the next game.
    const game1 = over(5000);
    expect(board.update(game1, k.input, NONE, t)).toBe(false);
    expect(board.phase).toBe('entering');
    expect(k.input.textEntry).toBe(true);
    expect(board.initials.letters.join('')).toBe('AAA');
    t += ENTRY_LOCK_MS;
    for (const l of 'ZOE') k.type(l);
    board.update(game1, k.input, NONE, t);
    k.press('Enter');
    expect(board.update(game1, k.input, NONE, ++t)).toBe(false);
    expect(board.phase).toBe('saved');
    expect(k.input.textEntry).toBe(false);
    expect(data.initials).toBe('ZOE');
    expect(data.table).toEqual([{ initials: 'ZOE', score: 5000, level: 0, won: false, date: '2026-12-08' }]);
    expect(board.rank).toBe(0);
    t += SAVED_LOCK_MS;
    k.press('Enter');
    expect(board.update(game1, k.input, NONE, t)).toBe(true);
    expect(board.phase).toBe('idle');

    // Game 2 (a new game state in between).
    expect(board.update({ ...createGameState(), status: 'playing' }, k.input, NONE, ++t)).toBe(false);
    const game2 = over(7000, 'won');
    board.update(game2, k.input, NONE, ++t);
    expect(board.phase).toBe('entering');
    expect(board.initials.letters.join('')).toBe('ZOE');
    t += ENTRY_LOCK_MS;
    k.press('Enter');
    expect(board.update(game2, k.input, NONE, t)).toBe(false);
    expect(board.phase).toBe('saved');
    expect(data.table.map((x) => [x.initials, x.score, x.won])).toEqual([
      ['ZOE', 7000, true],
      ['ZOE', 5000, false],
    ]);
    expect(board.best).toBe(7000);
  });

  it('ignores keys and taps for the first 600 ms, and a tap outside the buttons never restarts while entering', () => {
    const { store } = stubStore();
    const board = new ScoreBoard(store, () => 'd');
    const k = keys();
    const game = over(100);
    board.update(game, k.input, NONE, 0);
    k.press('Enter');
    k.type('Q');
    k.press('ArrowUp');
    expect(board.update(game, k.input, ['initialsOk'], ENTRY_LOCK_MS - 1)).toBe(false);
    expect(board.phase).toBe('entering');
    expect(board.initials.letters.join('')).toBe('AAA');
    expect(board.update(game, k.input, ['none', 'left', 'right'], ENTRY_LOCK_MS)).toBe(false);
    expect(board.phase).toBe('entering');
  });

  it('works the letters with arrows, backspace, space and the touch zones', () => {
    const { store } = stubStore();
    const board = new ScoreBoard(store, () => 'd');
    const k = keys();
    const game = over(100);
    board.update(game, k.input, NONE, 0);
    const now = ENTRY_LOCK_MS;
    k.press('ArrowUp');
    k.press('ArrowRight');
    board.update(game, k.input, NONE, now);
    expect(board.initials.letters.join('')).toBe('BAA');
    expect(board.initials.cursor).toBe(1);
    k.press('Space');
    board.update(game, k.input, NONE, now + 1);
    expect(board.initials.letters.join('')).toBe('B A');
    k.press('Backspace');
    board.update(game, k.input, NONE, now + 2);
    expect(board.initials.letters.join('')).toBe('B  ');
    // Touch: the zones really are where the layout says.
    const L = ENTRY_LAYOUT;
    const withEntry = [...ENTRY_ZONES, ...ZONES];
    const up2 = zoneAt(L.columnX(2), L.upY, withEntry);
    const down0 = zoneAt(L.columnX(0), L.downY, withEntry);
    expect([up2, down0]).toEqual(['initialsUp2', 'initialsDown0']);
    board.update(game, k.input, [up2, down0], now + 3);
    expect(board.initials.letters.join('')).toBe('A A');
    const ok = zoneAt(L.ok.x, L.ok.y, withEntry);
    expect(ok).toBe('initialsOk');
    board.update(game, k.input, [ok], now + 4);
    expect(board.phase).toBe('saved');
  });

  it('skips the entry for a score that does not make the table, and restarts as before', () => {
    const table = Array.from({ length: 10 }, (_, i) => ({ initials: 'AAA', score: (10 - i) * 100, level: 0, won: false, date: '' }));
    const { store } = stubStore(table);
    const board = new ScoreBoard(store, () => 'd');
    const k = keys();
    expect(board.update(over(100), k.input, NONE, 0)).toBe(false);
    expect(board.phase).toBe('shown');
    expect(k.input.textEntry).toBe(false);
    expect(board.update(over(100), k.input, ['none'], 1)).toBe(true);
    // A score of 0 never qualifies on an empty table either.
    const empty = new ScoreBoard(stubStore().store);
    empty.update(over(0), k.input, NONE, 0);
    expect(empty.phase).toBe('shown');
  });

  it('turns text entry off when the game leaves the over state without saving', () => {
    const { store } = stubStore();
    const board = new ScoreBoard(store, () => 'd');
    const k = keys();
    board.update(over(100), k.input, NONE, 0);
    expect(k.input.textEntry).toBe(true);
    board.update({ ...createGameState(), status: 'ready' }, k.input, NONE, 1);
    expect(k.input.textEntry).toBe(false);
    expect(board.phase).toBe('idle');
  });

  it('with the real Input: letters type instead of firing shortcuts, and Enter saves', () => {
    const target = new EventTarget();
    const input = new Input(target as unknown as Window, () => undefined, () => undefined);
    const key = (type: string, code: string) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, repeat: false }));
    const { store } = stubStore();
    const board = new ScoreBoard(store, () => 'd');
    board.update(over(100), input, NONE, 0);
    key('keydown', 'KeyP'); // would pause: it types instead
    expect(input.takePress('KeyP')).toBe(false);
    key('keydown', 'KeyM');
    board.update(over(100), input, NONE, ENTRY_LOCK_MS);
    expect(board.initials.letters.join('')).toBe('PMA');
    key('keydown', 'Enter');
    board.update(over(100), input, NONE, ENTRY_LOCK_MS + 1);
    expect(board.phase).toBe('saved');
    expect(input.textEntry).toBe(false);
  });
});
