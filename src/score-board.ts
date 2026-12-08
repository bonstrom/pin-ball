/**
 * The high-score table and the initials entry on the game-over and win cards. `src/main.ts` calls
 * `update` once per frame; `src/render/high-scores.ts` draws `board`. No DOM access: the keyboard
 * comes in as an `EntryInput`, the touch taps as zones, storage as a `ScoreStore`.
 */
import type { GameState } from './game-state';
import { insert, qualifies, type Entry } from './high-scores';
import { backspace, createInitials, down, initialsText, left, right, type, up, type InitialsState } from './initials';
import { loadHighScores, loadInitials, saveHighScores, saveInitials } from './storage';
import type { Zone } from './touch';

/** The part of `Input` the entry needs. */
export interface EntryInput {
  textEntry: boolean;
  takePress(code: string): boolean;
  takeTyped(): string[];
}

export interface ScoreStore {
  loadScores(): Entry[];
  saveScores(table: readonly Entry[]): void;
  loadInitials(): string | null;
  saveInitials(initials: string): void;
}

export const defaultStore: ScoreStore = { loadScores: loadHighScores, saveScores: saveHighScores, loadInitials, saveInitials };

/** Input is ignored this long after the card appears, so a last mash of the flippers does nothing. */
export const ENTRY_LOCK_MS = 600;
/** After saving, a restart waits this long, so a double tap on OK does not skip the table. */
export const SAVED_LOCK_MS = 400;

/** `idle`: no game over; `entering`: asking for initials; `saved`: initials saved; `shown`: the score did not qualify. */
export type BoardPhase = 'idle' | 'entering' | 'saved' | 'shown';

const ARROW_ACTIONS: Record<string, (s: InitialsState) => void> = {
  ArrowUp: up,
  ArrowDown: down,
  ArrowLeft: left,
  ArrowRight: right,
  Backspace: backspace,
};

const today = () => new Date().toISOString().slice(0, 10);

export class ScoreBoard {
  table: Entry[];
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
    this.table = store.loadScores();
  }

  /** The best score in the table: what a new game starts its HUD "best" from. */
  get best(): number {
    return this.table[0]?.score ?? 0;
  }

  /** The table to draw and the rank to highlight (while entering: the table as it will be, with the letters so far). */
  view(): { table: Entry[]; rank: number } {
    if (this.phase !== 'entering') return { table: this.table, rank: this.phase === 'saved' ? this.rank : -1 };
    const table = [...this.table];
    const rank = insert(table, this.entry());
    return { table, rank };
  }

  private entry(): Entry {
    return { initials: initialsText(this.initials), score: this.score, level: this.level, won: this.won, date: this.date() };
  }

  /**
   * Call once per frame, before anything else reads Enter or Space. Returns true when a new game
   * should start. Whether the score qualifies is decided from `game.score` on the first frame
   * the game is over (`begin`); issue 3c delays that call until its win bonus is counted.
   */
  update(game: GameState, input: EntryInput, taps: readonly Zone[], now: number): boolean {
    const enter = input.takePress('Enter');
    const over = game.status === 'gameOver' || game.status === 'won';
    if (!over) {
      this.phase = 'idle';
      this.rank = -1;
      input.textEntry = false;
      return false;
    }
    if (this.phase === 'idle') this.begin(game, input, now);

    if (this.phase === 'entering') {
      this.entering(input, taps, now, enter);
      input.textEntry = this.phase === 'entering';
      return false;
    }
    // Saved or not qualified: Enter or a tap on the card starts a new game.
    const tapped = taps.includes('none');
    if (!(enter || tapped)) return false;
    if (this.phase === 'saved' && now - this.savedAt < SAVED_LOCK_MS) return false;
    this.phase = 'idle';
    this.rank = -1;
    return true;
  }

  /** The game just ended: ask for initials when the score makes the table. */
  begin(game: GameState, input: EntryInput, now: number): void {
    this.since = now;
    this.score = game.score;
    this.won = game.status === 'won';
    this.level = game.level;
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
    this.store.saveScores(this.table);
    this.store.saveInitials(entry.initials);
    this.phase = 'saved';
    this.savedAt = now;
  }
}

export const board = new ScoreBoard();
