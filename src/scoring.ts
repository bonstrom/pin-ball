import { addCharge, type Charge } from './charge';
import { POINTS } from './config';
import { addScore, type GameState, type ScoreResult } from './game-state';

export type Source = 'ball' | 'bullet';
export type ScoreKind = keyof typeof POINTS;

export interface ScoreContext {
  game: GameState;
  charge: Charge;
  /** The meter is not filled (a shot is in flight). */
  chargeLocked?: boolean;
}

/**
 * Adds points for a hit, multiplied by the level multiplier. Only the ball fills the charge meter
 * (with the multiplied points). Reports whether this hit opened the door.
 */
export function award(ctx: ScoreContext, source: Source, kind: ScoreKind): ScoreResult {
  const result = addScore(ctx.game, POINTS[kind]);
  if (source === 'ball' && !ctx.chargeLocked) addCharge(ctx.charge, result.points);
  return result;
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
