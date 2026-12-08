import { describe, expect, it } from 'vitest';
import { parseDifficulty, type Difficulty } from './difficulty';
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

/** A store that keeps three tables and the difficulty, like the browser does (issue 2b). */
function tablesStore(start: Partial<Record<Difficulty, Entry[]>> = {}) {
  const data = { tables: { easy: [], normal: [], hard: [], ...structuredClone(start) } as Record<Difficulty, Entry[]>, initials: null as string | null, difficulty: null as Difficulty | null };
  const store: ScoreStore = {
    loadScores: (d) => structuredClone(data.tables[d]),
    saveScores: (t, d) => void (data.tables[d] = structuredClone([...t])),
    loadInitials: () => data.initials,
    saveInitials: (i) => void (data.initials = i),
    loadDifficulty: () => parseDifficulty(data.difficulty),
    saveDifficulty: (d) => void (data.difficulty = d),
  };
  return { data, store };
}

const entry = (score: number): Entry => ({ initials: 'AAA', score, level: 0, won: false, date: '' });
const fullTable = (lowest: number) => Array.from({ length: 10 }, (_, i) => entry(lowest + (9 - i) * 100));
const overOn = (difficulty: Difficulty, score: number, status: 'gameOver' | 'won' = 'gameOver') => ({ ...createGameState(0, difficulty), score, status });

describe('difficulty and one table per difficulty (issue 2b)', () => {
  it('first load: Normal; pick Hard, play to game over, reload: Hard pre-selected, the entry on Hard only, the card opens on Hard', () => {
    const { data, store } = tablesStore();
    const k = keys();
    let board = new ScoreBoard(store, () => 'd');
    board.showTitle();
    expect(board.choice).toBe('normal');
    // The start card: → from Normal is Hard; Enter starts and remembers it.
    k.press('ArrowRight');
    expect(board.update(createGameState(), k.input, NONE, 0)).toBe(false);
    expect(board.choice).toBe('hard');
    k.press('Enter');
    expect(board.update(createGameState(), k.input, NONE, 1)).toBe(true);
    expect(board.phase).toBe('idle');
    expect(data.difficulty).toBe('hard');
    // The game (on Hard) ends; the initials are saved.
    const game = overOn('hard', 4321);
    board.update(game, k.input, NONE, 10);
    expect(board.phase).toBe('entering');
    expect(board.view().tab).toBe('hard');
    k.press('Enter');
    board.update(game, k.input, NONE, 10 + ENTRY_LOCK_MS);
    expect(board.phase).toBe('saved');
    expect(data.tables.hard.map((e) => e.score)).toEqual([4321]);
    expect(data.tables.easy).toEqual([]);
    expect(data.tables.normal).toEqual([]);
    // Reload.
    board = new ScoreBoard(store, () => 'd');
    board.showTitle();
    expect(board.choice).toBe('hard');
    expect(board.bestFor('hard')).toBe(4321);
    expect(board.bestFor('normal')).toBe(0);
    k.press('Enter');
    expect(board.update(createGameState(), k.input, NONE, 0)).toBe(true);
    board.update(overOn('hard', 5), k.input, NONE, 1);
    expect(board.view()).toMatchObject({ tab: 'hard', rank: 1 });
    expect(board.view().table.map((e) => e.score)).toEqual([4321, 5]);
  });

  it('a score goes only into the table of its difficulty, and qualifies against that table only', () => {
    const { data, store } = tablesStore({ easy: fullTable(1000), hard: fullTable(100000) });
    const k = keys();
    const board = new ScoreBoard(store, () => 'd');
    // 5000 makes the Easy table (lowest 1000) ...
    board.update(overOn('easy', 5000), k.input, NONE, 0);
    expect(board.phase).toBe('entering');
    k.press('Enter');
    board.update(overOn('easy', 5000), k.input, NONE, ENTRY_LOCK_MS);
    expect(data.tables.easy).toHaveLength(10);
    expect(data.tables.easy.some((e) => e.score === 5000)).toBe(true);
    expect(data.tables.hard.some((e) => e.score === 5000)).toBe(false);
    expect(data.tables.normal).toEqual([]);
    // ... but not the Hard one (lowest 100000).
    k.press('Enter');
    expect(board.update(overOn('easy', 5000), k.input, NONE, ENTRY_LOCK_MS + SAVED_LOCK_MS)).toBe(true);
    board.update(overOn('hard', 5000), k.input, NONE, 5000);
    expect(board.phase).toBe('shown');
    expect(board.best).toBe(100900);
  });

  it('end card: tabs with Tab / Shift+Tab / Q / E and taps; the picker with ←/→, 1/2/3 and taps after the 600 ms guard', () => {
    const { store } = tablesStore();
    const k = keys();
    const board = new ScoreBoard(store, () => 'd');
    const game = overOn('normal', 0);
    board.update(game, k.input, NONE, 0);
    expect(board.phase).toBe('shown');
    expect([board.tab, board.choice]).toEqual(['normal', 'normal']);
    k.press('Tab');
    board.update(game, k.input, NONE, 1);
    expect(board.tab).toBe('hard');
    k.press('KeyE');
    board.update(game, k.input, NONE, 2);
    expect(board.tab).toBe('easy');
    k.press('ShiftTab');
    board.update(game, k.input, NONE, 3);
    expect(board.tab).toBe('hard');
    k.press('KeyQ');
    board.update(game, k.input, ['tabEasy'], 4);
    expect(board.tab).toBe('easy');
    // The picker ignores a last mash of the flipper keys and buttons...
    k.press('ArrowLeft');
    k.press('Digit3');
    expect(board.update(game, k.input, ['pickHard'], 5)).toBe(false);
    expect(board.choice).toBe('normal');
    // ... then works.
    k.press('ArrowLeft');
    board.update(game, k.input, NONE, ENTRY_LOCK_MS);
    expect(board.choice).toBe('easy');
    k.press('Digit3');
    board.update(game, k.input, NONE, ENTRY_LOCK_MS + 1);
    expect(board.choice).toBe('hard');
    expect(board.update(game, k.input, ['pickNormal'], ENTRY_LOCK_MS + 2)).toBe(false);
    expect(board.choice).toBe('normal');
    // A tap on the chosen button starts, on that difficulty.
    expect(board.update(game, k.input, ['pickNormal'], ENTRY_LOCK_MS + 3)).toBe(true);
    expect([board.difficulty, board.tab]).toEqual(['normal', 'normal']);
  });

  it('while initials are typed: Tab and 1/2/3 do nothing, Q and E type, a tapped tab neither saves nor cancels', () => {
    const target = new EventTarget();
    const input = new Input(target as unknown as Window, () => undefined, () => undefined);
    const key = (code: string, shiftKey = false) => target.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code, repeat: false, shiftKey }));
    const { data, store } = tablesStore();
    const board = new ScoreBoard(store, () => 'd');
    const game = overOn('hard', 900);
    board.update(game, input, NONE, 0);
    expect(board.phase).toBe('entering');
    for (const code of ['Tab', 'Digit1', 'Digit2', 'KeyQ', 'KeyE']) key(code);
    key('Tab', true);
    board.update(game, input, ['tabEasy'], ENTRY_LOCK_MS);
    expect(board.phase).toBe('entering');
    expect(board.initials.letters.join('')).toBe('QEA');
    expect(board.choice).toBe('hard');
    expect(board.tab).toBe('easy');
    expect(board.view()).toMatchObject({ tab: 'easy', rank: -1 });
    board.update(game, input, ['tabHard'], ENTRY_LOCK_MS + 1);
    expect(board.view()).toMatchObject({ tab: 'hard', rank: 0 });
    expect(data.tables.hard).toEqual([]);
    // Saving from another tab goes back to the new entry's tab.
    board.update(game, input, ['tabNormal'], ENTRY_LOCK_MS + 2);
    key('Enter');
    board.update(game, input, NONE, ENTRY_LOCK_MS + 3);
    expect(board.phase).toBe('saved');
    expect(data.tables.hard.map((e) => e.initials)).toEqual(['QEA']);
    expect(board.view()).toMatchObject({ tab: 'hard', rank: 0 });
  });

  it('the start card: ←/→ wrap, 1/2/3 pick, a tap on another button picks it, a tap on the chosen one or on the card starts', () => {
    const { data, store } = tablesStore();
    const k = keys();
    const board = new ScoreBoard(store, () => 'd');
    board.showTitle();
    const game = createGameState();
    k.press('ArrowLeft');
    board.update(game, k.input, NONE, 0);
    expect(board.choice).toBe('easy');
    k.press('ArrowLeft');
    board.update(game, k.input, NONE, 0);
    expect(board.choice).toBe('hard');
    k.press('ArrowRight');
    board.update(game, k.input, NONE, 0);
    expect(board.choice).toBe('easy');
    k.press('Digit1');
    board.update(game, k.input, ['left', 'right', 'plunger', 'shot', 'pause', 'mute'], 1);
    expect(board.phase).toBe('title');
    expect(board.choice).toBe('easy');
    expect(board.update(game, k.input, ['pickHard'], 2)).toBe(false);
    expect(board.choice).toBe('hard');
    expect(board.update(game, k.input, ['pickHard'], 3)).toBe(true);
    expect(data.difficulty).toBe('hard');
    board.showTitle();
    expect(board.update(game, k.input, ['none'], 4)).toBe(true);
    // Presses made during play never act on the next card.
    k.press('Digit1');
    k.press('Tab');
    board.update({ ...game, status: 'playing' }, k.input, NONE, 5);
    board.update(overOn('hard', 0), k.input, NONE, 6 + ENTRY_LOCK_MS);
    board.update(overOn('hard', 0), k.input, NONE, 7 + ENTRY_LOCK_MS);
    expect([board.choice, board.tab]).toEqual(['hard', 'hard']);
  });

  it('a tap on the sun / moon icon (issue 4a) neither starts a game nor counts as a card tap', () => {
    const { store } = tablesStore();
    const k = keys();
    const board = new ScoreBoard(store, () => 'd');
    board.showTitle();
    const game = createGameState();
    expect(board.update(game, k.input, ['colorMode'], 0)).toBe(false);
    expect(board.phase).toBe('title');
    expect(board.update(game, k.input, ['none'], 1)).toBe(true);
    // The finished end card waits for a tap on the card, not on the icon.
    board.update(overOn('easy', 0), k.input, NONE, 2);
    board.update(overOn('easy', 0), k.input, NONE, 3 + SAVED_LOCK_MS + ENTRY_LOCK_MS);
    expect(board.update(overOn('easy', 0), k.input, ['colorMode'], 4 + SAVED_LOCK_MS + ENTRY_LOCK_MS)).toBe(false);
    expect(board.update(overOn('easy', 0), k.input, ['none'], 5 + SAVED_LOCK_MS + ENTRY_LOCK_MS)).toBe(true);
  });
});
