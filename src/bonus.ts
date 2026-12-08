/**
 * End-of-ball bonus rules (issue 1d), pure. One tally per turn (in a multiball every ball adds to
 * it): bumper hits, drop targets and combos made. When the ball leaves for good (drain, door or
 * star; never on a ball save) it is worth `bumpers × 10 + targets × 50 + combos × 100` base
 * points, multiplied like any award, and the tally starts again.
 *
 * `countUp` is the timing of the count-up card; issue 3c reuses it for the win card.
 */
import { BALL_BONUS } from './config';

export interface Tally {
  bumpers: number;
  targets: number;
  combos: number;
}

export const emptyTally = (): Tally => ({ bumpers: 0, targets: 0, combos: 0 });

/** Shot kind -> tally field. Only these count. */
const COUNTED: Record<string, keyof Tally> = { bumper: 'bumpers', target: 'targets', combo: 'combos' };

/** Adds a shot of `kind` to the tally if it is one that counts. */
export function countShot(tally: Tally, kind: string): void {
  const field = COUNTED[kind];
  if (field) tally[field] += 1;
}

/** Base points of the tally (before multipliers). */
export function bonusBase(tally: Tally): number {
  return tally.bumpers * BALL_BONUS.bumper + tally.targets * BALL_BONUS.target + tally.combos * BALL_BONUS.combo;
}

/** The bonus actually paid at `multiplier` (the level's times any named ones). */
export function bonusPoints(tally: Tally, multiplier: number): number {
  return bonusBase(tally) * multiplier;
}

/** Returns the tally and starts a new one. */
export function takeTally(tally: Tally): Tally {
  const taken = { ...tally };
  Object.assign(tally, emptyTally());
  return taken;
}

/** One line of a count-up card. */
export interface BonusLine {
  label: string;
  /** e.g. "12 × 10" */
  detail: string;
  points: number;
}

/** The lines of a ball bonus card (lines with nothing counted are left out). */
export function bonusLines(tally: Tally): BonusLine[] {
  const lines: [string, number, number][] = [
    ['Bumpers', tally.bumpers, BALL_BONUS.bumper],
    ['Targets', tally.targets, BALL_BONUS.target],
    ['Combos', tally.combos, BALL_BONUS.combo],
  ];
  return lines.filter(([, n]) => n > 0).map(([label, n, each]) => ({ label, detail: `${n} × ${each}`, points: n * each }));
}

export interface CountUp {
  /** The part of the total shown so far. */
  shown: number;
  /** Steps counted so far, 0..`ticks`: play a tick each time this goes up. */
  ticks: number;
  done: boolean;
}

/**
 * Where a count-up of `total` stands `elapsedMs` after it started: `ticks` even steps over
 * `countMs`. The total is only display: the points are already in the score.
 */
export function countUp(total: number, elapsedMs: number, countMs: number = BALL_BONUS.countMs, ticks: number = BALL_BONUS.ticks): CountUp {
  const done = Math.max(0, Math.min(ticks, Math.floor((elapsedMs / countMs) * ticks)));
  return { shown: Math.round((total * done) / ticks), ticks: done, done: done >= ticks };
}
