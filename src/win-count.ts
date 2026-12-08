/**
 * The win card's count-up (issue 3c): the three lines of the win bonus tick up one after the
 * other into a running total, then wait for a press. Display only: `game.score` already holds the
 * whole bonus from the moment the star was hit (see `win()` in `src/game-state.ts`), so skipping,
 * or closing the tab, cannot change the result.
 *
 * `main.ts` calls `winCount.update` once per frame before `board.update`; while it returns true
 * the score board is held back (the board decides whether the score qualifies for the table on
 * the first frame it sees, and that must be after the count-up). The drawing is
 * `src/render/win-bonus.ts`. No DOM access.
 *
 * Sound: the victory jingle plays when the star is hit (about 1.7 s). The count-up starts after
 * `delayMs`, so the ticks do not fight it; the ticks then sound at 20 steps, and `bonusDone` at
 * the end (or at once when the count is skipped).
 */
import { countUp } from './bonus';
import type { GameState, WinBonus } from './game-state';
import type { GameEvent } from './world';

export const WIN_COUNT = {
  /** The card is up, still, while the victory jingle plays. */
  delayMs: 1700,
  /** Then the running total counts up over this long, in `ticks` steps. */
  countMs: 2000,
  ticks: 20,
  /** A press before this is ignored (a last mash of the flippers). */
  skipLockMs: 600,
  /** After the count ends, a press to go on waits this long (so the press that skipped is not also "go on"). */
  continueLockMs: 400,
  /** With no press the card goes on by itself after this. */
  restMs: 3500,
} as const;

/** `off`: no win; `counting`; `done`: the whole bonus is shown, waiting; `released`: the board has the card. */
export type WinCountPhase = 'off' | 'counting' | 'done' | 'released';

/** One row of the card. `points` is the part shown so far, null while the row is not reached yet. */
export interface WinRow {
  label: string;
  points: number | null;
  /** The row's full value (what it ends at). */
  full: number;
}

export interface WinCountView {
  /** The part of the total shown so far. */
  shown: number;
  ticks: number;
  done: boolean;
  rows: WinRow[];
}

/**
 * The three rows ("Ball bonus", "Win bonus", "Spare balls × N", the last also with 0 so a player
 * learns that spares pay), filled one after the other as the running total grows.
 */
export function winCountView(bonus: WinBonus, elapsedMs: number): WinCountView {
  const { shown, ticks, done } = countUp(bonus.total, elapsedMs - WIN_COUNT.delayMs, WIN_COUNT.countMs, WIN_COUNT.ticks);
  const parts: [string, number][] = [
    ['Ball bonus', bonus.ball],
    ['Win bonus', bonus.base],
    [`Spare balls × ${bonus.spareBalls}`, bonus.spares],
  ];
  let before = 0;
  const rows = parts.map(([label, full]): WinRow => {
    const start = before;
    before += full;
    // A row appears when the total reaches it; a row worth 0 appears once the rows before it are full.
    const reached = elapsedMs >= WIN_COUNT.delayMs && (full > 0 ? shown > start : shown >= start);
    return { label, full, points: reached ? Math.min(full, Math.max(0, shown - start)) : null };
  });
  return { shown, ticks, done, rows };
}

/** The part of `Input` the count needs. */
export interface CountInput {
  takePress(code: string): boolean;
}

/** The end-card keys the board takes every frame; taken here while it is held back, so none acts later. */
const CARD_KEYS = ['ArrowLeft', 'ArrowRight', 'Digit1', 'Digit2', 'Digit3', 'Tab', 'ShiftTab', 'KeyQ', 'KeyE'];

export class WinCount {
  phase: WinCountPhase = 'off';
  /** ms since the win card appeared. */
  elapsed = 0;
  private startedAt = 0;
  private doneAt = 0;
  private ticks = 0;
  private events: GameEvent[] = [];

  /** Sounds to play (`bonusTick`, `bonusDone`) since the last call. */
  takeEvents(): GameEvent[] {
    return this.events.splice(0);
  }

  /** The display of `game.winBonus` now; null when there is nothing to show. */
  view(game: GameState): WinCountView | null {
    if (this.phase !== 'counting' && this.phase !== 'done') return null;
    return game.winBonus ? winCountView(game.winBonus, this.phase === 'done' ? Infinity : this.elapsed) : null;
  }

  /**
   * Call once per frame, before `board.update`. Returns true while the count-up has the card: the
   * caller must then not call `board.update` and must not pass the taps on. One press does one
   * thing: it skips the count to its end, or (once at its end) goes on to the board's card.
   * `taps` are the touch zones tapped this frame: only a tap on the card (`none`) counts.
   */
  update(game: GameState, input: CountInput, taps: readonly string[], now: number): boolean {
    if (game.status !== 'won' || !game.winBonus) {
      this.phase = 'off';
      return false;
    }
    if (this.phase === 'released') return false;
    if (this.phase === 'off') {
      this.phase = 'counting';
      this.startedAt = now;
      this.ticks = 0;
      this.events.length = 0;
    }
    for (const code of CARD_KEYS) input.takePress(code);
    const pressed = input.takePress('Enter') || taps.includes('none');
    this.elapsed = now - this.startedAt;

    if (this.phase === 'counting') {
      const view = winCountView(game.winBonus, this.elapsed);
      if (pressed && this.elapsed >= WIN_COUNT.skipLockMs) {
        this.finish(now, false);
      } else {
        for (; this.ticks < view.ticks; this.ticks++) this.events.push(this.ticks + 1 >= WIN_COUNT.ticks ? 'bonusDone' : 'bonusTick');
        if (view.done) this.finish(now, true);
      }
      return true;
    }
    // done: wait for a press (or the rest time), then hand the card to the board.
    const waited = now - this.doneAt;
    if ((pressed && waited >= WIN_COUNT.continueLockMs) || waited >= WIN_COUNT.restMs) {
      // The press (or the rest time) is used up here: the board gets the card from the next frame.
      this.phase = 'released';
    }
    return true;
  }

  private finish(now: number, sounded: boolean): void {
    this.phase = 'done';
    this.doneAt = now;
    if (!sounded) this.events.push('bonusDone');
  }
}

export const winCount = new WinCount();
