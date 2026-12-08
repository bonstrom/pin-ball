import { addCharge, type Charge } from './charge';
import { POINTS } from './config';
import { addPoints, type GameState, type ScoreResult } from './game-state';
import { LEVELS } from './levels';

export type Source = 'ball' | 'bullet';
export type ScoreKind = keyof typeof POINTS;

export interface ScoreContext {
  game: GameState;
  charge: Charge;
  /** The meter is not filled (a shot is in flight). */
  chargeLocked?: boolean;
  /** Named extra multipliers (`World.setMultiplier`), e.g. multiball 2 and prism 2. */
  multipliers?: ReadonlyMap<string, number>;
  /** Told about every award: its kind and the points actually added. */
  onAward?: (kind: string, points: number) => void;
}

/**
 * The one place where score multipliers are combined: the level multiplier times the product of
 * every named multiplier. Two named multipliers of 2 give ×4 on top of the level's.
 */
export function scoreMultiplier(game: GameState, multipliers?: ReadonlyMap<string, number>): number {
  let k = LEVELS[game.level]!.multiplier;
  if (multipliers) for (const value of multipliers.values()) k *= value;
  return k;
}

/**
 * Adds `basePoints` (a computed amount: combo steps, bonus counts) with every multiplier. Only the
 * ball fills the charge meter (with the multiplied points). Reports whether this opened the door.
 */
export function awardPoints(ctx: ScoreContext, source: Source, basePoints: number, kind = 'points'): ScoreResult {
  const result = addPoints(ctx.game, basePoints * scoreMultiplier(ctx.game, ctx.multipliers));
  if (source === 'ball' && !ctx.chargeLocked) addCharge(ctx.charge, result.points);
  ctx.onAward?.(kind, result.points);
  return result;
}

/**
 * Adds points for a hit, multiplied by the level multiplier and any named multipliers. Only the
 * ball fills the charge meter (with the multiplied points). Reports whether this hit opened the door.
 */
export function award(ctx: ScoreContext, source: Source, kind: ScoreKind): ScoreResult {
  return awardPoints(ctx, source, POINTS[kind], kind);
}

/** Which drop targets are knocked down. */
export interface TargetBank {
  down: boolean[];
}

export function createTargetBank(size: number): TargetBank {
  return { down: new Array<boolean>(size).fill(false) };
}

export function isBankComplete(bank: TargetBank): boolean {
  return bank.down.every(Boolean);
}

export function resetBank(bank: TargetBank): void {
  bank.down.fill(false);
}

/**
 * Knocks down a target, awarding its points and, if it was the last one, the bank bonus.
 * The caller resets the bank (after a short delay) once it is complete.
 */
export function hitTarget(
  ctx: ScoreContext,
  bank: TargetBank,
  source: Source,
  index: number,
): { scored: boolean; completed: boolean; doorOpened: boolean } {
  if (bank.down[index]) return { scored: false, completed: false, doorOpened: false };
  bank.down[index] = true;
  let doorOpened = award(ctx, source, 'target').doorOpened;
  const completed = isBankComplete(bank);
  if (completed) doorOpened = award(ctx, source, 'bankBonus').doorOpened || doorOpened;
  return { scored: true, completed, doorOpened };
}
