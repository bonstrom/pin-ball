import { describe, expect, it } from 'vitest';
import { bonusBase, bonusLines, bonusPoints, countShot, countUp, emptyTally, takeTally } from './bonus';
import { BALL_BONUS } from './config';
import { LEVELS } from './levels';

describe('ball bonus', () => {
  it('counts bumpers, targets and combos; nothing else', () => {
    const tally = emptyTally();
    for (const kind of ['bumper', 'bumper', 'target', 'combo', 'bank', 'rollover', 'slingshot', 'skillShot', 'ramp']) countShot(tally, kind);
    expect(tally).toEqual({ bumpers: 2, targets: 1, combos: 1 });
  });

  it('is bumpers × 10 + targets × 50 + combos × 100, times the multiplier', () => {
    const tally = { bumpers: 12, targets: 3, combos: 2 };
    expect(bonusBase(tally)).toBe(12 * 10 + 3 * 50 + 2 * 100);
    expect(BALL_BONUS).toMatchObject({ bumper: 10, target: 50, combo: 100 });
    for (const level of LEVELS) expect(bonusPoints(tally, level.multiplier)).toBe(470 * level.multiplier);
    expect(bonusBase(emptyTally())).toBe(0);
  });

  it('taking the tally clears it', () => {
    const tally = { bumpers: 1, targets: 2, combos: 3 };
    expect(takeTally(tally)).toEqual({ bumpers: 1, targets: 2, combos: 3 });
    expect(tally).toEqual(emptyTally());
  });

  it('lists only the lines with something counted', () => {
    expect(bonusLines({ bumpers: 4, targets: 0, combos: 1 })).toEqual([
      { label: 'Bumpers', detail: '4 × 10', points: 40 },
      { label: 'Combos', detail: '1 × 100', points: 100 },
    ]);
    expect(bonusLines(emptyTally())).toEqual([]);
  });

  it('counts up in even ticks and stops at the total', () => {
    expect(countUp(800, 0, 1000, 8)).toEqual({ shown: 0, ticks: 0, done: false });
    expect(countUp(800, 500, 1000, 8)).toEqual({ shown: 400, ticks: 4, done: false });
    expect(countUp(800, 999, 1000, 8)).toMatchObject({ ticks: 7, done: false });
    expect(countUp(800, 1000, 1000, 8)).toEqual({ shown: 800, ticks: 8, done: true });
    expect(countUp(800, 5000, 1000, 8)).toEqual({ shown: 800, ticks: 8, done: true });
    // The whole count fits in the serve hold.
    expect(BALL_BONUS.countMs).toBeLessThan(BALL_BONUS.holdMs);
  });
});
