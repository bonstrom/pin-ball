/**
 * The cards around a game: the start card with the difficulty picker (issue 2b), and the
 * high-score tables with the initials entry on the game-over and win cards (issue 1e), one table
 * per difficulty shown as tabs. `src/main.ts` calls `update` once per frame;
 * `src/render/high-scores.ts` and `src/render/difficulty.ts` draw `board`. No DOM access: the
 * keyboard comes in as an `EntryInput`, the touch taps as zones, storage as a `ScoreStore`.
 */
import { DEFAULT_DIFFICULTY, DIFFICULTY_IDS, next, previous, type Difficulty } from './difficulty';
import type { GameState } from './game-state';
import { emptyTables, insert, qualifies, type Entry, type ScoreTables } from './high-scores';
import { backspace, createInitials, down, initialsText, left, right, type, up, type InitialsState } from './initials';
import { loadDifficulty, loadHighScores, loadInitials, saveDifficulty, saveHighScores, saveInitials } from './storage';
import { PICK_ZONES, TAB_ZONES, type Zone } from './touch';

/** The part of `Input` the entry needs. */
export interface EntryInput {
  textEntry: boolean;
  takePress(code: string): boolean;
  takeTyped(): string[];
}

export interface ScoreStore {
  /** The table of `difficulty`. */
  loadScores(difficulty: Difficulty): Entry[];
  saveScores(table: readonly Entry[], difficulty: Difficulty): void;
  loadInitials(): string | null;
  saveInitials(initials: string): void;
  /** The difficulty last picked (Normal when missing). */
  loadDifficulty?(): Difficulty;
  /** Remembers the difficulty a game starts on. */
  saveDifficulty?(difficulty: Difficulty): void;
}

/** The three tables are read (and migrated) once, on first use, and always stored together. */
let stored: ScoreTables | null = null;
const storedTables = () => (stored ??= loadHighScores());

export const defaultStore: ScoreStore = {
  loadScores: (difficulty) => [...storedTables()[difficulty]],
  saveScores: (table, difficulty) => {
    storedTables()[difficulty] = [...table];
    saveHighScores(storedTables());
  },
  loadInitials,
  saveInitials,
  loadDifficulty,
  saveDifficulty,
};

/** Input is ignored this long after the card appears, so a last mash of the flippers does nothing. */
export const ENTRY_LOCK_MS = 600;
/** After saving, a restart waits this long, so a double tap on OK does not skip the table. */
export const SAVED_LOCK_MS = 400;

/**
 * `title`: the start card, before the first game; `idle`: a game is on; `entering`: asking for
 * initials; `saved`: initials saved; `shown`: the score did not qualify.
 */
export type BoardPhase = 'title' | 'idle' | 'entering' | 'saved' | 'shown';

const ARROW_ACTIONS: Record<string, (s: InitialsState) => void> = {
  ArrowUp: up,
  ArrowDown: down,
  ArrowLeft: left,
  ArrowRight: right,
  Backspace: backspace,
};

/** The picker's and the tabs' keys. ←/→ are left to the entry while initials are typed. */
const TAB_KEYS = ['Tab', 'ShiftTab', 'KeyQ', 'KeyE'] as const;
const CARD_KEYS = ['ArrowLeft', 'ArrowRight', 'Digit1', 'Digit2', 'Digit3', ...TAB_KEYS] as const;
type CardKey = (typeof CARD_KEYS)[number];
const NONE = new Set<CardKey>();

/** Takes the presses of `codes`: taken every frame, so a press made during play never acts on a card later. */
const takeKeys = (input: EntryInput, codes: readonly CardKey[]) => new Set(codes.filter((code) => input.takePress(code)));
const isPick = (zone: Zone) => zone.startsWith('pick');

const today = () => new Date().toISOString().slice(0, 10);

export class ScoreBoard {
  /** One top-10 table per difficulty. */
  tables: ScoreTables = emptyTables();
  /** The difficulty of the game being played or just played: its table is the one a score goes into. */
  difficulty: Difficulty;
  /** The table shown on the end card (its tab). */
  tab: Difficulty;
  /** The picker's choice: the difficulty of the next game. */
  choice: Difficulty;
  phase: BoardPhase = 'idle';
  initials: InitialsState = createInitials();
  /** Rank (0-based) of the entry just saved, or -1. */
  rank = -1;
  private since = 0;
  private savedAt = 0;
  /** The score and result that entry started with. */
  private score = 0;
  private won = false;
  private level = 0;

  constructor(
    private store: ScoreStore = defaultStore,
    private date: () => string = today,
  ) {
    for (const d of DIFFICULTY_IDS) this.tables[d] = store.loadScores(d);
    this.difficulty = this.tab = this.choice = store.loadDifficulty?.() ?? DEFAULT_DIFFICULTY;
  }

  /** The table of the difficulty being played. */
  get table(): Entry[] {
    return this.tables[this.difficulty];
  }

  set table(table: Entry[]) {
    this.tables[this.difficulty] = table;
  }

  /** The best score of the difficulty being played: what a new game starts its HUD "best" from. */
  get best(): number {
    return this.bestFor(this.difficulty);
  }

  bestFor(difficulty: Difficulty): number {
    return this.tables[difficulty][0]?.score ?? 0;
  }

  /** Puts up the start card (the page just loaded). */
  showTitle(): void {
    this.phase = 'title';
  }

  /**
   * The table to draw (the tab's) and the rank to highlight: the new entry, on its own tab only.
   * While entering, the played difficulty's table is shown as it will be, with the letters so far.
   */
  view(): { table: Entry[]; rank: number; tab: Difficulty } {
    const tab = this.tab;
    const own = tab === this.difficulty;
    if (this.phase !== 'entering' || !own) return { table: this.tables[tab], rank: own && this.phase === 'saved' ? this.rank : -1, tab };
    const table = [...this.tables[tab]];
    const rank = insert(table, this.entry());
    return { table, rank, tab };
  }

  private entry(): Entry {
    return { initials: initialsText(this.initials), score: this.score, level: this.level, won: this.won, date: this.date() };
  }

  /**
   * Call once per frame, before anything else reads Enter or Space. Returns true when a new game
   * should start, on `choice`. Whether the score qualifies is decided from `game.score` on the
   * first frame the game is over (`begin`); issue 3c delays that call until its win bonus is counted.
   */
  update(game: GameState, input: EntryInput, taps: readonly Zone[], now: number): boolean {
    const enter = input.takePress('Enter');
    if (this.phase === 'title') {
      // The start card: src/main.ts does not step the game behind it.
      input.textEntry = false;
      return this.pick(takeKeys(input, CARD_KEYS), taps, enter) && this.start();
    }
    const over = game.status === 'gameOver' || game.status === 'won';
    if (!over) {
      takeKeys(input, CARD_KEYS);
      this.phase = 'idle';
      this.rank = -1;
      input.textEntry = false;
      return false;
    }
    if (this.phase === 'idle') this.begin(game, input, now);

    if (this.phase === 'entering') {
      // Q and E type letters here; Tab, Shift+Tab and 1/2/3 do nothing. A tapped tab only changes
      // the table shown: it never confirms or cancels the initials.
      takeKeys(input, TAB_KEYS);
      takeKeys(input, ['Digit1', 'Digit2', 'Digit3']);
      this.switchTab(NONE, taps);
      this.entering(input, taps, now, enter);
      input.textEntry = this.phase === 'entering';
      return false;
    }
    // Saved or not qualified: tabs, and the picker; Enter, a tap on the card or on the chosen
    // button starts a new game. The picker ignores keys and buttons while the card is new.
    const keys = takeKeys(input, CARD_KEYS);
    this.switchTab(keys, taps);
    const locked = now - this.since < ENTRY_LOCK_MS || (this.phase === 'saved' && now - this.savedAt < SAVED_LOCK_MS);
    const go = this.pick(locked ? NONE : keys, locked ? taps.filter((z) => !isPick(z)) : taps, enter);
    if (!go) return false;
    if (this.phase === 'saved' && now - this.savedAt < SAVED_LOCK_MS) return false;
    return this.start();
  }

  /**
   * The difficulty picker: ←/→ (wrapping) and 1/2/3 change the choice, a tap on a button picks it.
   * Returns true to start: Enter, a tap on the card outside the buttons (`none`) or on the chosen button.
   */
  private pick(keys: ReadonlySet<CardKey>, taps: readonly Zone[], enter: boolean): boolean {
    if (keys.has('ArrowLeft')) this.choice = previous(this.choice);
    if (keys.has('ArrowRight')) this.choice = next(this.choice);
    (['Digit1', 'Digit2', 'Digit3'] as const).forEach((code, i) => {
      if (keys.has(code)) this.choice = DIFFICULTY_IDS[i]!;
    });
    let go = enter;
    for (const zone of taps) {
      const i = (PICK_ZONES as readonly Zone[]).indexOf(zone);
      if (i >= 0) {
        if (DIFFICULTY_IDS[i] === this.choice) go = true;
        else this.choice = DIFFICULTY_IDS[i]!;
      } else if (zone === 'none') {
        go = true;
      }
    }
    return go;
  }

  /** Tab / Shift+Tab and E / Q step through the tabs (wrapping); a tap on a tab shows it. */
  private switchTab(keys: ReadonlySet<CardKey>, taps: readonly Zone[]): void {
    if (keys.has('Tab') || keys.has('KeyE')) this.tab = next(this.tab);
    if (keys.has('ShiftTab') || keys.has('KeyQ')) this.tab = previous(this.tab);
    for (const zone of taps) {
      const i = (TAB_ZONES as readonly Zone[]).indexOf(zone);
      if (i >= 0) this.tab = DIFFICULTY_IDS[i]!;
    }
  }

  /** A new game starts on `choice`, which is remembered in this browser. */
  private start(): true {
    this.phase = 'idle';
    this.rank = -1;
    this.difficulty = this.tab = this.choice;
    this.store.saveDifficulty?.(this.choice);
    return true;
  }

  /** The game just ended: ask for initials when the score makes its difficulty's table. */
  begin(game: GameState, input: EntryInput, now: number): void {
    this.since = now;
    this.score = game.score;
    this.won = game.status === 'won';
    this.level = game.level;
    // The card opens on the tab of the difficulty just played, and the picker offers it again.
    this.difficulty = this.tab = this.choice = game.difficulty;
    if (qualifies(this.table, game.score)) {
      this.phase = 'entering';
      this.initials = createInitials(this.store.loadInitials());
      input.textEntry = true; // also drops letters typed before
      for (const code of Object.keys(ARROW_ACTIONS)) input.takePress(code);
      input.takePress('Space');
    } else {
      this.phase = 'shown';
    }
  }

  private entering(input: EntryInput, taps: readonly Zone[], now: number, enter: boolean): void {
    const typed = input.takeTyped();
    const presses = Object.keys(ARROW_ACTIONS).filter((code) => input.takePress(code));
    const space = input.takePress('Space');
    if (now - this.since < ENTRY_LOCK_MS) return;
    for (const letter of typed) type(this.initials, letter);
    if (space) type(this.initials, ' ');
    for (const code of presses) ARROW_ACTIONS[code]!(this.initials);
    let save = enter;
    for (const zone of taps) {
      const m = /^initials(Up|Down)([012])$/.exec(zone);
      if (m) {
        this.initials.cursor = Number(m[2]);
        (m[1] === 'Up' ? up : down)(this.initials);
      } else if (zone === 'initialsOk') {
        save = true;
      }
    }
    if (save) this.save(now);
  }

  private save(now: number): void {
    const entry = this.entry();
    this.rank = insert(this.table, entry);
    this.store.saveScores(this.table, this.difficulty);
    this.store.saveInitials(entry.initials);
    this.phase = 'saved';
    this.savedAt = now;
    // Back to the new entry's tab, so the highlighted row is in view.
    this.tab = this.difficulty;
  }
}

export const board = new ScoreBoard();
